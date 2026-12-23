"""Print the stockroom safety poster in English and Russian as deterministic WebP textures."""

from pathlib import Path
from random import Random

from PIL import Image, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
FONTS = ROOT / 'node_modules' / '@fontsource'
OUT = ROOT / 'public' / 'artwork' / 'level0' / 'decals'
SIZE = (480, 640)
PAPER = '#e5d6ad'
INK = '#242f31'
BLUE = '#223f50'
AMBER = '#c58437'
CREAM = '#f5e5bb'


def font(family, pixels, weight=700, alphabet='latin'):
    source = FONTS / family / 'files' / f'{family}-{alphabet}-{weight}-normal.woff'
    return ImageFont.truetype(source, pixels)


def mixed_font(pixels, weight, char):
    alphabet = 'cyrillic' if 'А' <= char <= 'я' or char in 'ёЁ' else 'latin'
    return font('ibm-plex-mono', pixels, weight, alphabet)


def draw_mixed(draw, x, y, text, pixels, weight, fill):
    """Draw a left-baseline line with Latin digits/punctuation and Cyrillic letters."""
    for char in text:
        face = mixed_font(pixels, weight, char)
        draw.text((x, y), char, font=face, fill=fill, anchor='lm')
        x += face.getlength(char)


def poster(lang='en'):
    if lang == 'en':
        header = font('barlow-condensed', 76)
        subtitle = font('ibm-plex-mono', 23)
        rules = font('ibm-plex-mono', 23, 500)
        header_text = 'SAFETY FIRST'
        subtitle_text = 'NIGHT CREW'
        rule_text = (
            '1. KEEP AISLES CLEAR',
            '2. LOCK THE SERVICE DOOR',
            '3. REPORT ALL NOISES',
            '4. DO NOT STAY AFTER 00:00',
        )
    elif lang == 'ru':
        # Barlow Condensed has no Cyrillic subset; the mono face keeps the same
        # printed-sign layout and covers every Russian glyph in this poster.
        header = font('ibm-plex-mono', 54, 700, 'cyrillic')
        subtitle = font('ibm-plex-mono', 23, 700, 'cyrillic')
        header_text = 'БЕЗОПАСНОСТЬ'
        subtitle_text = 'НОЧНАЯ СМЕНА'
        rule_text = (
            '1. ДЕРЖИТЕ ПРОХОДЫ СВОБОДНЫМИ',
            '2. ЗАПИРАЙТЕ СЛУЖЕБНУЮ ДВЕРЬ',
            '3. СООБЩАЙТЕ О ЛЮБОМ ШУМЕ',
            '4. НЕ ОСТАВАЙТЕСЬ ПОСЛЕ 00:00',
        )
    else:
        raise ValueError(f'unsupported poster language: {lang}')

    image = Image.new('RGB', SIZE, PAPER)
    draw = ImageDraw.Draw(image)

    draw.rounded_rectangle((14, 14, 465, 625), radius=3, outline=INK, width=3)
    draw.rectangle((22, 22, 457, 168), fill=BLUE)
    draw.line((30, 151, 449, 151), fill=CREAM, width=2)
    draw.text((240, 77), header_text, font=header, fill=CREAM, anchor='mm')
    draw.rectangle((132, 125, 348, 162), fill=AMBER)
    draw.text((240, 142), subtitle_text, font=subtitle, fill=INK, anchor='mm')

    for x in range(34, 439, 17):
        draw.line((x, 200, x, 350), fill='#d4c394')
    for y in range(202, 351, 17):
        draw.line((34, y, 446, y), fill='#d4c394')
    draw.polygon(((240, 192), (321, 275), (240, 358), (159, 275)), fill=AMBER)
    draw.polygon(((240, 204), (309, 275), (240, 346), (171, 275)), outline=INK, width=3)
    draw.ellipse((193, 228, 287, 322), fill=INK)
    draw.polygon(((240, 241), (260, 282), (247, 282), (247, 305),
                  (233, 305), (233, 282), (220, 282)), fill=CREAM)
    draw.line((34, 369, 446, 369), fill=BLUE, width=3)

    for row, text in enumerate(rule_text):
        y = 392 + row * 52
        if row == 3:
            draw.rectangle((31, y - 6, 449, y + 34), fill='#d6a960')
        if lang == 'ru':
            draw_mixed(draw, 43, y + 12, text, 21, 500, INK)
        else:
            draw.text((43, y + 12), text, font=rules, fill=INK, anchor='lm')
        draw.line((32, y + 40, 448, y + 40), fill=BLUE, width=1)
    for x in (43, 61, 419, 437):
        draw.line((x, 608, x + 7, 597), fill=AMBER, width=5)

    rng = Random(1996)
    wear = Image.new('RGBA', SIZE)
    distress = ImageDraw.Draw(wear)
    for x, y, radius in ((24, 589, 50), (456, 21, 64), (448, 460, 36)):
        distress.ellipse((x - radius, y - radius, x + radius, y + radius),
                         fill=(102, 69, 37, 45))
    image = Image.alpha_composite(image.convert('RGBA'), wear.filter(ImageFilter.GaussianBlur(25)))
    specks = Image.new('RGBA', SIZE)
    grain = ImageDraw.Draw(specks)
    for _ in range(7400):
        x, y = rng.randrange(SIZE[0]), rng.randrange(SIZE[1])
        tint = (250, 233, 190) if rng.random() < 0.56 else (63, 45, 28)
        grain.line((x, y, x + rng.randrange(3), y), fill=(*tint, rng.randrange(9, 50)))
    return Image.alpha_composite(image, specks).convert('RGB')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    poster('en').save(OUT / 'safety-poster.webp', 'WEBP', quality=82, method=6)
    poster('ru').save(OUT / 'safety-poster-ru.webp', 'WEBP', quality=82, method=6)
