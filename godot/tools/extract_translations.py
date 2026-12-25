#!/usr/bin/env python3
"""Collect literal Loc.T("en", "ru") pairs into assets/i18n/translations.csv."""
from pathlib import Path
import csv
import re

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"
OUT = ROOT / "assets" / "i18n" / "translations.csv"


def parse_cs_string(text, index):
    if index >= len(text) or text[index] != '"':
        return None
    index += 1
    out = []
    escapes = {"n": "\n", "t": "\t", "r": "\r", '"': '"', "\\": "\\", "0": "\0", "'": "'"}
    while index < len(text):
        ch = text[index]
        if ch == "\\":
            if index + 1 >= len(text):
                return None
            nxt = text[index + 1]
            if nxt in escapes:
                out.append(escapes[nxt])
                index += 2
                continue
            if nxt == "u" and index + 6 <= len(text):
                out.append(chr(int(text[index + 2:index + 6], 16)))
                index += 6
                continue
            out.append(nxt)
            index += 2
            continue
        if ch == '"':
            return "".join(out), index + 1
        if ch == "\n":
            return None
        out.append(ch)
        index += 1
    return None


def main():
    pairs = {}
    for path in sorted(SCRIPTS.rglob("*.cs")):
        src = path.read_text()
        for match in re.finditer(r"Loc\.T\s*\(", src):
            i = match.end()
            while i < len(src) and src[i] in " \t\r\n":
                i += 1
            en = parse_cs_string(src, i)
            if not en:
                continue
            en_text, j = en
            while j < len(src) and src[j] in " \t\r\n":
                j += 1
            if j >= len(src) or src[j] != ",":
                continue
            j += 1
            while j < len(src) and src[j] in " \t\r\n":
                j += 1
            ru = parse_cs_string(src, j)
            if not ru:
                continue
            ru_text, k = ru
            while k < len(src) and src[k] in " \t\r\n":
                k += 1
            if k < len(src) and src[k] == ")":
                pairs.setdefault(en_text, ru_text)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle, quoting=csv.QUOTE_ALL, lineterminator="\n")
        writer.writerow(["keys", "en", "ru"])
        for en, ru in sorted(pairs.items()):
            writer.writerow([en, en, ru])
    print(f"wrote {len(pairs)} pairs to {OUT}")


if __name__ == "__main__":
    main()
