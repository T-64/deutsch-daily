"""Small, optional sentence-specific lexicon attached to official text."""
import re

TOKEN = re.compile(r"[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß-]*")
FIELDS = ("form", "word", "pos", "zh")


def valid_senses(sentence):
    senses = sentence.get("senses", [])
    if not isinstance(senses, list) or len(senses) > 5:
        return False
    tokens = TOKEN.findall(str(sentence.get("de", "")))
    seen = set()
    for entry in senses:
        if not isinstance(entry, dict) or set(entry) != set(FIELDS):
            return False
        if not all(isinstance(v, str) and 0 < len(v.strip()) <= 96 and v.isprintable()
                   for v in entry.values()):
            return False
        form = entry["form"]
        if form in seen or tokens.count(form) != 1 or not re.search(r"[一-鿿]", entry["zh"]):
            return False
        seen.add(form)
    return True


def enrich(sentences, raw):
    """Discard ambiguous/malformed hints without losing valid subtitles or translations."""
    if not isinstance(raw, list):
        return
    for item in raw[:30]:
        if not isinstance(item, dict):
            continue
        i = item.get("i")
        if type(i) is not int or not 0 <= i < len(sentences):
            continue
        sentence = sentences[i]
        candidate = {k: item.get(k) for k in FIELDS}
        senses = [*sentence.get("senses", []), candidate]
        if valid_senses({"de": sentence["de"], "senses": senses}):
            sentence["senses"] = senses
