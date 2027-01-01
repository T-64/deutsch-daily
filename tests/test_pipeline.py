import argparse
import contextlib
import io
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

import build
import update_readings as updates
from retention import read_policy


def payload(path):
    body = path.read_text().split('<script id="dd-data" type="application/json">')[1]
    return json.loads(body.split('</script>')[0])


class CatalogPolicyTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.site = self.root / "docs"
        self.content = self.root / "data/content"
        self.config = self.root / "config/retention.json"
        self.changes = self.root / "changes"
        for path in (self.site, self.content, self.config.parent):
            path.mkdir(parents=True)
        self.day = "2026-10-19"
        self.lesson = self.site / f"{self.day}.html"
        self.src = self.content / f"{self.day}.json"
        self.src.write_text(json.dumps({
            "content_kind": "broadcast", "date": self.day, "source": "einfach",
            "sentences": [{"de": "Es hat begonnen.", "zh": "开始了。", "start": 10, "end": 11}],
            "stories": [{"title": "Start", "from": 0, "to": 0, "vocab": []}],
        }))
        # Keep the application shell from the checkout, generate all other files in isolation.
        paths = patch.multiple(build, BASE=self.root, SITE=self.site, CONTENT=self.content,
                               META=self.root / "data/meta", CACHE=self.root / "cache.json")
        paths.start()
        self.addCleanup(paths.stop)

    def test_preview_removal_repeat_and_restore_via_catalog_only(self):
        build.build()
        original = self.lesson.read_bytes()
        manual = self.site / "2026-08-03.html"
        manual.write_bytes(original)
        self.config.write_text(json.dumps({"unpublished": [self.day]}))
        with contextlib.redirect_stdout(io.StringIO()) as output:
            build.preview_cleanup()
        self.assertIn(self.day, output.getvalue())
        self.assertEqual(self.lesson.read_bytes(), original)
        with self.assertRaises(SystemExit):
            build.build(self.day)
        build.build(catalog_only=True, changes_file=self.changes)
        self.assertEqual(self.changes.read_text(), f"docs/{self.day}.html\n")
        self.assertFalse(self.lesson.exists())
        self.assertTrue(self.src.exists())
        self.assertEqual(manual.read_bytes(), original)
        for route in ["index", "open", "archive", "stats", "notebook"]:
            self.assertEqual(payload(self.site / f"{route}.html")["items"], [])
        build.build(catalog_only=True, changes_file=self.changes)
        self.assertEqual(self.changes.read_text(), "")
        self.config.write_text('{"unpublished": []}')
        build.build(catalog_only=True, changes_file=self.changes)
        self.assertEqual(self.changes.read_text(), f"docs/{self.day}.html\n")
        self.assertEqual(self.lesson.read_bytes(), original)
        self.assertEqual(payload(self.site / "index.html")["items"][0]["slug"], self.day)

    def test_missing_source_cleanup_ignores_unmanaged_pages(self):
        build.build()
        self.src.rename(self.root / "archive.json")
        manual = self.site / "2026-10-18.html"
        manual.write_text("manual HTML")
        build.build()
        self.assertFalse(self.lesson.exists())
        self.assertEqual(manual.read_text(), "manual HTML")

    def test_policy_cutoff_and_validation(self):
        self.config.write_text('{"unpublish_after_days": 30}')
        policy = read_policy(self.root, today=date(2026, 12, 31))
        self.assertEqual(policy.reason("2026-12-01"), "expired")
        self.assertEqual(policy.reason("2026-12-02"), "")
        self.assertEqual(policy.reason("2026-08-03"), "frozen")
        for bad in [{"unpublish_after_days": 0}, {"unpublish_after_days": True},
                    {"unpublished": ["../path"]}, {"unpublished": ["2026-02-31"]}]:
            self.config.write_text(json.dumps(bad))
            with self.assertRaises(ValueError):
                read_policy(self.root)

    def test_no_new_show_still_publishes_policy_change(self):
        (self.config.parent / "reading-sources.json").write_text(
            '{"sources":[{"id":"einfach","enabled":true}]}')
        build.build()
        self.config.write_text(json.dumps({"unpublished": [self.day]}))
        args = argparse.Namespace(env_file=None, since=None, until=None, publish=True, fetch_only=False)
        with patch.object(updates, "ROOT", self.root), patch.object(updates, "discover", return_value=[]), \
                patch.object(updates.subprocess, "run") as publish:
            self.assertEqual(updates.update(args), [])
            publish.assert_called_once_with(["bash", str(self.root / "scripts/publish.sh")],
                                            cwd=self.root, check=True)

    def test_dictionary_update_visits_short_words_and_legacy_paragraphs(self):
        (self.content / "2026-10-18.json").write_text(json.dumps({
            "news": [{"paragraphs": ["Ein Wort."]}]
        }))
        build.CACHE.write_text('{"alt": {"word": "alt", "zh": "老", "pos": ""}}')
        with patch.object(build, "local_lookup", side_effect=lambda w: dict(word=w, zh="词", pos="")):
            build.update_dict_cache()
        out = json.loads(build.CACHE.read_text())
        self.assertTrue({"alt", "es", "hat", "wort"} <= set(out))
        with patch.object(build, "local_lookup", return_value=None), self.assertRaises(SystemExit):
            build.update_dict_cache()
        self.assertEqual(out, json.loads(build.CACHE.read_text()))


class ResilienceTests(unittest.TestCase):
    def test_rejects_malformed_ai_objects(self):
        for stories in [[None], [{"vocab": [None]}], [{"grammar_points": ["text"]}],
                        [{"vocab": [{"forms": "word"}]}]]:
            with self.assertRaises(ValueError):
                updates.clean_stories(stories)
        for envelope in [{"choices": []}, {"choices": [None]}, {"choices": [{"message": []}]}]:
            with patch.dict(updates.os.environ, {"GLM_API_KEY": "test"}), \
                    patch.object(updates.urllib.request, "urlopen", return_value=io.BytesIO(json.dumps(envelope).encode())), \
                    self.assertRaises(ValueError):
                updates.ai_json("", {}, 100)

    def test_failed_generation_does_not_change_live_evidence(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(updates, "ROOT", Path(tmp)), \
                patch.object(updates, "ebu_to_cues", return_value=[]), \
                patch.object(updates, "generate", side_effect=ValueError("incomplete")):
            day = "2026-10-19"
            updates.save_edition({"date": day}, [], b"<original/>", {"date": day})
            before = {p: p.read_bytes() for p in Path(tmp).rglob("*") if p.is_file()}
            with self.assertRaises(ValueError):
                updates.refresh({"date": day, "text_sha256": "new"}, b"<new/>", False)
            self.assertEqual(before, {p: p.read_bytes() for p in Path(tmp).rglob("*") if p.is_file()})

    def test_alignment_does_not_skip_to_later_repetition(self):
        lines = [dict(de=s, start=None, end=None) for s in ("Hallo.", "Ein Test.", "Hallo wieder.")]
        cues = [dict(norm=s, start=i, end=i+1) for i, s in enumerate(("hallo", "ein test", "hallo wieder"))]
        build.align_sentences(lines, cues)
        self.assertEqual([x["start"] for x in lines], [0, 1, 2])


class DeploymentTests(unittest.TestCase):
    def test_summary_keeps_only_status_and_date(self):
        import check_pages

        self.assertEqual(check_pages.summary(
            "generate: 2026-12-01\nfailed: 2026-12-01 · untrusted text\npending: 2026-12-02\nignored"),
            ["- 2026-12-01 · failed", "- 2026-12-02 · pending"])

    def test_removed_page_must_return_not_found(self):
        from urllib.error import HTTPError
        import check_pages

        with patch.object(check_pages, "urlopen", side_effect=HTTPError("url", 404, "", None, None)):
            self.assertTrue(check_pages.matches("url", None))
            self.assertFalse(check_pages.matches("url", b"page"))
        with patch.object(check_pages, "urlopen", return_value=io.BytesIO(b"old")):
            self.assertFalse(check_pages.matches("url", b"new"))
        with patch.object(check_pages, "urlopen", return_value=io.BytesIO(b"new")):
            self.assertTrue(check_pages.matches("url", b"new"))


if __name__ == "__main__":
    unittest.main()
