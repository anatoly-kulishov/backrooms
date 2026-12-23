"""Print the Level 0 pole-room missing-person flyer in English and Russian as WebP textures."""

from pathlib import Path
from random import Random

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
FONTS = ROOT / 'node_modules' / '@fontsource'
SOURCES = ROOT / 'artwork-src' / 'level0' / 'missing'
OUT = ROOT / 'public' / 'artwork' / 'level0' / 'decals'
SIZE = (768, 1024)
PAPER = '#ddd8c7'
INK = '#191713'
PHOTO_BOXES = (
    (66, 224, 338, 532),
    (430, 224, 702, 532),
)


def font(family, pixels, weight=700):
    source = FONTS / family / 'files' / f'{family}-latin-{weight}-normal.woff'
    return ImageFont.truetype(source, pixels)


def mixed_font(pixels, weight, char):
    alphabet = 'cyrillic' if 'А' <= char <= 'я' or char in 'ёЁ' else 'latin'
    source = FONTS / 'ibm-plex-mono' / 'files' / f'ibm-plex-mono-{alphabet}-{weight}-normal.woff'
    return ImageFont.truetype(source, pixels)


def mixed_width(text, pixels, weight):
    return sum(mixed_font(pixels, weight, char).getlength(char) for char in text)


def draw_mixed(draw, x, y, text, pixels, weight, fill, align='left'):
    width = mixed_width(text, pixels, weight)
    if align == 'center':
        x -= width / 2
    elif align == 'right':
        x -= width
    for char in text:
        face = mixed_font(pixels, weight, char)
        draw.text((x, y), char, font=face, fill=fill, anchor='lm')
        x += face.getlength(char)


def print_photo(path, box, crop, seed):
    """Turn a CC0-style snapshot into a warm laser-printed flyer portrait."""
    source = Image.open(path).convert('RGB').crop(crop)
    width, height = box[2] - box[0], box[3] - box[1]
    fitted = ImageOps.fit(source, (width, height), method=Image.Resampling.LANCZOS)
    gray = ImageOps.grayscale(fitted)
    gray = ImageOps.autocontrast(gray, cutoff=1.2)
    gray = gray.point(lambda v: min(255, max(0, int(18 + v * 86 / 100))))
    rng = Random(seed)
    grain = Image.new('L', (width // 2, height // 2))
    grain.putdata([128 + rng.randrange(-18, 19) for _ in range(grain.width * grain.height)])
    grain = grain.resize((width, height), Image.Resampling.BILINEAR)
    gray = ImageChops.add(gray, grain, offset=-128).filter(ImageFilter.GaussianBlur(0.25))
    return ImageOps.colorize(gray, black='#2c2923', white='#e7e2d2', mid='#8c877a')


def poster(lang='en'):
    if lang == 'en':
        heading = 'MISSING'
        names = ('KATHRINE TAYLOR', 'ROBERT FRANKLIN')
        city = 'San Jose, California'
        left = ('AGE: 23', 'HEIGHT: 5\'6"', 'WEIGHT: 115 LBS', 'HAIR: BROWN', 'EYES: BROWN')
        right = ('AGE: 27', 'HEIGHT: 6\'0"', 'WEIGHT: 185 LBS', 'HAIR: BROWN', 'EYES: GREEN')
        seen = 'LAST SEEN JULY 3rd, 1990 - EAST SAN JOSE'
        contact = ('IF YOU HAVE ANY INFORMATION, PLEASE CONTACT', 'THE SAN JOSE POLICE DEPT.')
    elif lang == 'ru':
        heading = 'РАЗЫСКИВАЮТСЯ'
        names = ('КАТРИН ТЕЙЛОР', 'РОБЕРТ ФРАНКЛИН')
        city = 'Сан-Хосе, Калифорния'
        left = ('ВОЗРАСТ: 23', 'РОСТ: 168 СМ', 'ВЕС: 52 КГ', 'ВОЛОСЫ: КАШТАНОВЫЕ', 'ГЛАЗА: КАРИЕ')
        right = ('ВОЗРАСТ: 27', 'РОСТ: 183 СМ', 'ВЕС: 84 КГ', 'ВОЛОСЫ: КАШТАНОВЫЕ', 'ГЛАЗА: ЗЕЛЁНЫЕ')
        seen = 'ПОСЛЕДНИЙ РАЗ ВИДЕЛИ 3 ИЮЛЯ 1990 - ВОСТОЧНЫЙ САН-ХОСЕ'
        contact = ('ЕСЛИ У ВАС ЕСТЬ ИНФОРМАЦИЯ, ПОЗВОНИТЕ В ПОЛИЦИЮ', 'ПОЛИЦИЯ САН-ХОСЕ')
    else:
        raise ValueError(f'unsupported poster language: {lang}')

    image = Image.new('RGB', SIZE, PAPER)
    draw = ImageDraw.Draw(image)

    rng = Random(1990)
    for i in range(90):
        y = rng.randrange(SIZE[1])
        x = rng.randrange(SIZE[0])
        draw.line((x, y, min(SIZE[0], x + rng.randrange(20, 90)), y), fill=(190, 184, 166), width=1)

    draw.rectangle((20, 20, 747, 1003), outline=INK, width=4)
    if lang == 'en':
        draw.text((384, 116), heading, font=font('barlow-condensed', 132), fill=INK, anchor='mm')
    else:
        draw_mixed(draw, 384, 116, heading, 86, 700, INK, align='center')
    draw.rectangle((48, 188, 719, 194), fill=INK)

    woman = print_photo(SOURCES / 'portrait-woman.jpg', PHOTO_BOXES[0], (245, 20, 750, 592), 11)
    man = print_photo(SOURCES / 'portrait-man.jpg', PHOTO_BOXES[1], (300, 0, 820, 590), 29)
    for photo, box in ((woman, PHOTO_BOXES[0]), (man, PHOTO_BOXES[1])):
        image.paste(photo, (box[0], box[1]))
        draw.rectangle(box, outline='#454039', width=3)

    if lang == 'en':
        names_font = font('barlow-condensed', 32)
        city_font = font('ibm-plex-mono', 17, 500)
        detail_font = font('ibm-plex-mono', 16, 500)
        draw.text((202, 570), names[0], font=names_font, fill='#211f1b', anchor='mm')
        draw.text((566, 570), names[1], font=names_font, fill='#211f1b', anchor='mm')
        draw.text((202, 600), city, font=city_font, fill='#211f1b', anchor='mm')
        draw.text((566, 600), city, font=city_font, fill='#211f1b', anchor='mm')
        for i, (l, r) in enumerate(zip(left, right)):
            y = 636 + i * 36
            draw.text((202, y), l, font=detail_font, fill='#211f1b', anchor='mm')
            draw.text((566, y), r, font=detail_font, fill='#211f1b', anchor='mm')
    else:
        draw_mixed(draw, 202, 570, names[0], 26, 700, '#211f1b', align='center')
        draw_mixed(draw, 566, 570, names[1], 26, 700, '#211f1b', align='center')
        draw_mixed(draw, 202, 600, city, 17, 500, '#211f1b', align='center')
        draw_mixed(draw, 566, 600, city, 17, 500, '#211f1b', align='center')
        for i, (l, r) in enumerate(zip(left, right)):
            y = 636 + i * 36
            draw_mixed(draw, 202, y, l, 16, 500, '#211f1b', align='center')
            draw_mixed(draw, 566, y, r, 16, 500, '#211f1b', align='center')

    draw.rectangle((48, 824, 719, 828), fill=INK)
    if lang == 'en':
        draw.text((384, 862), seen, font=font('barlow-condensed', 36), fill='#211f1b', anchor='mm')
        small = font('ibm-plex-mono', 15, 500)
        draw.text((384, 908), contact[0], font=small, fill='#211f1b', anchor='mm')
        draw.text((384, 932), contact[1], font=small, fill='#211f1b', anchor='mm')
    else:
        draw_mixed(draw, 384, 862, seen, 22, 500, '#211f1b', align='center')
        draw_mixed(draw, 384, 908, contact[0], 15, 500, '#211f1b', align='center')
        draw_mixed(draw, 384, 932, contact[1], 15, 500, '#211f1b', align='center')

    wear = Image.new('RGBA', SIZE)
    distress = ImageDraw.Draw(wear)
    for x, y, radius in ((40, 986, 80), (750, 44, 110), (736, 910, 64), (120, 60, 46)):
        distress.ellipse((x - radius, y - radius, x + radius, y + radius),
                         fill=(102, 69, 37, 36))
    image = Image.alpha_composite(image.convert('RGBA'), wear.filter(ImageFilter.GaussianBlur(42)))
    specks = Image.new('RGBA', SIZE)
    grain = ImageDraw.Draw(specks)
    for _ in range(4200):
        x, y = rng.randrange(SIZE[0]), rng.randrange(SIZE[1])
        tint = (250, 238, 208) if rng.random() < 0.56 else (63, 45, 28)
        grain.line((x, y, x + rng.randrange(3), y), fill=(*tint, rng.randrange(7, 40)))
    for fold in (338, 700):
        grain.line((0, fold, SIZE[0], fold - 7), fill=(74, 55, 34, 42), width=3)
        grain.line((0, fold + 4, SIZE[0], fold - 3), fill=(255, 250, 230, 62), width=2)
    return Image.alpha_composite(image, specks).convert('RGB')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    poster('en').save(OUT / 'missing-poster.webp', 'WEBP', quality=88, method=6)
    poster('ru').save(OUT / 'missing-poster-ru.webp', 'WEBP', quality=88, method=6)
