"""Exercise the built site locally with Chromium. No ARD or other remote requests."""
import hashlib
import io
import json
import os
import shutil
import sqlite3
import tempfile
import threading
import traceback
import wave
import zipfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

DOCS = Path(__file__).resolve().parents[1] / "docs"


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def archive(page):
    page.goto("/archive.html")
    page.locator("h1").wait_for()
    items = json.loads(page.locator("#dd-data").text_content())["items"]
    if not items:
        expect(page.locator("main li")).to_have_count(0)
        return
    latest = items[0]
    page.get_by_role("searchbox").fill(latest["date"])
    button(page, "Favorit · " + latest["date"]).click()
    button(page, "Favoriten").click()
    page.reload()
    expect(page.locator("main li")).to_have_count(1)
    if latest["titles"] and latest.get("indices"):
        page.get_by_role("searchbox").fill(latest["titles"][0])
        href = latest["slug"] + ".html#s=" + str(latest["indices"][0])
        expect(page.locator("main li a")).to_have_attribute("href", href)
    page.locator("main li a").click()
    page.locator(".dd-word").first.wait_for()
    if latest["mp4"]:
        button(page, "Erneut laden").wait_for()
    assert not page.evaluate("localStorage.getItem('dd-progress-v1')")
    button(page, "Als gelernt markieren").click()
    page.goto("/archive.html?filter=Abgeschlossen")
    expect(page.locator("main li")).to_have_count(1)
    for route in ["archive", "index", "stats", "notebook", "studio", "open", "about"]:
        page.set_viewport_size({"width": 375, "height": 800})
        page.goto("/" + route + ".html")
        page.locator("h1").first.wait_for()
        page.evaluate("document.fonts.ready")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), route
        expect(page.locator(".dd-nav a")).to_have_text(["Heute", "Archiv", "Merkliste"])
        assert page.locator(".dd-nav").bounding_box()["y"] >= 725, route


def audio():
    buf = io.BytesIO()
    with wave.open(buf, "wb") as stream:
        stream.setparams((1, 2, 8000, 0, "NONE", ""))
        stream.writeframes(bytes(16000 * 20))
    return {"name": "sample.wav", "mimeType": "audio/wav", "buffer": buf.getvalue()}


def studio(page):
    page.set_viewport_size({"width": 1280, "height": 860})
    page.goto("/studio.html")
    page.evaluate("""localStorage.setItem('dd-prefs-v3', JSON.stringify({state:{rate:0.9},version:0}))""")
    page.reload()
    page.fill("#course-title", "Test")
    page.set_input_files("#media-file", audio())
    srt = ("1\n00:00:00,000 --> 00:00:01,000\nEs geht um Macht.\n\n"
           "2\n00:00:01,010 --> 00:00:15,000\nEine wichtige Entscheidung.")
    page.set_input_files("#subtitle-de", {"name": "test.srt", "mimeType": "text/plain", "buffer": srt.encode()})
    page.set_input_files("#subtitle-zh", {"name": "test.txt", "mimeType": "text/plain",
                                         "buffer": "这涉及权力问题。\n一个重要的决定。".encode()})
    page.check("#rights")
    button(page, "Vorschau").click()
    page.click("#save-course")
    page.wait_for_function("document.querySelector('video')?.readyState >= 1")
    page.get_by_title("Aus (T)", exact=True).click()
    reveal = page.locator('[data-reveal="1"]')
    reveal.click()
    expect(reveal).to_have_attribute("aria-pressed", "true")
    page.get_by_title("Alle (T)", exact=True).click()
    page.get_by_title("Aus (T)", exact=True).click()
    expect(reveal).to_have_attribute("aria-pressed", "false")

    for surface, expected in [("geht", "涉及，关于，谈的是…"), ("Macht", "权力；势力")]:
        page.locator('[data-i="0"]').get_by_text(surface, exact=True).click()
        expect(page.get_by_role("dialog")).to_contain_text(expected)
        page.keyboard.press("Escape")
    tempo = page.get_by_label("Tempo", exact=True)
    expect(tempo).to_have_value("1")
    assert tempo.locator("option").all_text_contents() == ["0.75×", "1×", "1.25×", "1.5×"]
    for speed in ("0.75", "1.25", "1.5", "1"):
        tempo.select_option(speed)
        page.wait_for_function("rate => document.querySelector('video').playbackRate === rate", arg=float(speed))
    page.get_by_label("Modus", exact=True).select_option("stop")
    page.click('[data-seek="0"]')
    page.wait_for_function("document.querySelector('video').currentTime > 0.3")
    page.wait_for_function("document.querySelector('video').paused")
    video = page.locator("video")
    assert 0.9 <= video.evaluate("v => v.currentTime") <= 1.01
    page.get_by_label("Modus", exact=True).select_option("flow")
    page.click('[data-seek="1"]')
    page.wait_for_function("document.querySelector('video').currentTime > 1.4")
    page.locator(".dd-word").last.click()
    expect(page.get_by_role("dialog")).to_be_visible()
    assert video.evaluate("v => v.paused")
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_have_count(0)
    page.wait_for_function("!document.querySelector('video').paused")
    button(page, "Pause").click()
    assert video.evaluate("v => v.paused"), "Pause button did not stop playback"
    position = video.evaluate("v => v.currentTime")
    page.set_viewport_size({"width": 820, "height": 390})
    page.locator("[data-dock]").wait_for()
    page.wait_for_function("document.querySelector('video').currentTime > 1")
    assert abs(video.evaluate("v => v.currentTime") - position) < 0.2
    assert video.evaluate("v => v.paused")
    button(page, "Wiedergabe").click()
    tempo.select_option("1.5")
    page.wait_for_function("document.querySelector('video').playbackRate === 1.5")
    page.reload()
    button(page, "Datei wählen").wait_for()
    page.set_input_files('[aria-label="Lokales Medium"]', audio())
    page.wait_for_function("document.querySelector('video')?.currentTime > 1")
    assert abs(video.evaluate("v => v.currentTime") - position) < 0.2
    button(page, "Weiter").wait_for()
    assert video.evaluate("v => v.playbackRate") == 1.5
    course = page.evaluate("JSON.parse(localStorage['dd-local-lessons-v1'])[0]")
    assert not course["mediaUrl"] and len(course["cues"]) == 2
    library = [dict(course, id=str(i)) for i in range(20)]
    page.evaluate("list => localStorage.setItem('dd-local-lessons-v1', JSON.stringify(list))", library)
    page.goto("/studio.html")
    page.set_input_files("#import-course", {"name": "import.json", "mimeType": "application/json",
                                           "buffer": json.dumps(course).encode()})
    expect(page.locator("#save-course")).to_be_disabled()
    assert page.evaluate("JSON.parse(localStorage['dd-local-lessons-v1'])") == library


def notebook(page):
    page.goto("/notebook.html")
    button(page, "Wort").click()
    for field, value in [("word", "wichtig"), ("zh", "重要"), ("example", "Eine wichtige Entscheidung."),
                         ("exampleZh", "一个重要的决定。")]:
        page.fill(f"[name={field}]", value)
    button(page, "Speichern").click()
    def exported():
        with page.expect_download() as package:
            button(page, "Anki exportieren").click()
        with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(package.value.path()) as archive:
            db = Path(tmp) / "notes.db"
            db.write_bytes(archive.read("collection.anki2"))
            connection = sqlite3.connect(db)
            try:
                fields, check = connection.execute("SELECT flds, csum FROM notes").fetchone()
                front, back = fields.split(chr(31))
                assert check == int.from_bytes(hashlib.sha1(front.encode()).digest()[:4], "big")
                assert connection.execute("SELECT due FROM cards").fetchone()[0] == 1
                return front, back
            finally:
                connection.close()
    front, back = exported()
    assert front == "wichtig" and "一个重要的决定。" in back
    page.evaluate("""localStorage.setItem('dd-sentences-v1', JSON.stringify([{
        slug:'test', index:0, date:'', de:'Guten Tag.', zh:'你好。', createdAt:1
    }]))""")
    page.reload()
    page.set_viewport_size({"width": 375, "height": 800})
    page.locator('a[href="#sentences"]').click()
    expect(page.locator('main li')).to_contain_text("Guten Tag.")
    assert exported() == ("Guten Tag.", "你好。")
    page.locator('a[href="#words"]').click()
    page.evaluate("""() => {
        const save = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (key === 'dd-user-gloss') throw new DOMException('Full','QuotaExceededError');
            save.call(this, key, value);
        };
    }""")
    button(page, "Wort").click()
    page.fill("[name=word]", "Politik")
    page.fill("[name=zh]", "政治")
    button(page, "Speichern").click()
    page.get_by_text("Nicht gespeichert").first.wait_for()
    assert page.evaluate("JSON.parse(localStorage['dd-basket']).length") == 1


def main():
    handler = partial(QuietHandler, directory=DOCS)
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        host = f"http://127.0.0.1:{server.server_port}"
        bundled = Path(pw.chromium.executable_path).exists()
        executable = os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE") or (None if bundled else shutil.which("chromium"))
        browser = pw.chromium.launch(executable_path=executable)
        try:
            for check in [studio, notebook, archive]:
                page = browser.new_page(base_url=host, reduced_motion="reduce")
                page.set_default_timeout(10000)
                page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(host + "/") else r.abort())
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                check(page)
                assert not errors, errors
                page.close()
                print(check.__name__, "OK", flush=True)
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    try:
        main()
    except Exception:
        if os.getenv("GITHUB_ACTIONS"):
            details = traceback.format_exc()[-2500:].replace("%", "%25").replace("\n", "%0A").replace("\r", "%0D")
            print(f"::error file=tests/browser_smoke.py::{details}")
        raise
