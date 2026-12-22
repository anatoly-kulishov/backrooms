"""Generate the eight authored wall stencils for Level 0 with Python and Pillow."""
from pathlib import Path
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
# Original 64 x 100 sign lettering. Breaks in the strokes leave the paper
# bridges that hold the enclosed counters of the cut stencil in place.
STROKES = {
    'A': [[(7,99),(7,32),(22,7),(27,7)],[(37,7),(42,7),(57,32),(57,99)],[(8,60),(56,60)]],
    'B': [[(7,0),(7,100)],[(7,7),(27,7)],[(37,7),(45,7),(57,19),(57,37),(45,49),(7,49)],
          [(45,49),(57,61),(57,81),(45,93),(37,93)],[(27,93),(7,93)]],
    'C': [[(57,30),(57,19),(45,7),(19,7),(7,19),(7,81),(19,93),(45,93),(57,81),(57,70)]],
    'D': [[(7,7),(7,93)],[(0,7),(27,7)],[(37,7),(42,7),(57,22),(57,78),(42,93),(37,93)],[(27,93),(0,93)]],
    'E': [[(62,7),(7,7),(7,93),(62,93)],[(7,48),(50,48)]],
    'G': [[(57,29),(57,19),(45,7),(19,7),(7,19),(7,81),(19,93),(45,93),(57,81),(57,55),(33,55)]],
    'H': [[(7,0),(7,100)],[(7,50),(57,50)],[(57,0),(57,100)]],
    'I': [[(9,0),(9,100)]],
    'L': [[(7,0),(7,93),(61,93)]],
    'M': [[(7,100),(7,7),(10,7),(40,62),(70,7),(73,7),(73,100)]],
    'N': [[(7,100),(7,6),(9,6),(55,94),(57,94),(57,0)]],
    'O': [[(27,7),(19,7),(7,19),(7,81),(19,93),(27,93)],[(37,7),(45,7),(57,19),(57,81),(45,93),(37,93)]],
    'P': [[(7,7),(7,100)],[(0,7),(27,7)],[(37,7),(45,7),(57,19),(57,42),(45,54),(7,54)]],
    'R': [[(7,7),(7,100)],[(0,7),(27,7)],[(37,7),(45,7),(57,19),(57,42),(45,54),(7,54)],[(31,54),(57,97)]],
    'S': [[(57,27),(57,19),(45,7),(19,7),(7,19),(7,37),(19,49),(45,49),(57,61),(57,81),(45,93),(19,93),(7,81),(7,73)]],
    'T': [[(0,7),(64,7)],[(32,7),(32,100)]],
    'U': [[(7,0),(7,81),(19,93),(45,93),(57,81),(57,0)]],
    'W': [[(7,0),(7,93),(10,93),(42,39),(74,93),(77,93),(77,0)]],
    'Y': [[(6,3),(32,50),(58,3)],[(32,50),(32,100)]],
    '0': [[(27,7),(19,7),(7,19),(7,81),(19,93),(27,93)],[(37,7),(45,7),(57,19),(57,81),(45,93),(37,93)]],
    '4': [[(37,4),(7,56),(7,62),(65,62)],[(48,24),(48,100)]],
    '9': [[(7,76),(7,81),(19,93),(45,93),(57,81),(57,19),(45,7),(37,7)],
          [(27,7),(19,7),(7,19),(7,44),(19,56),(57,56)]],
    '.': [[(8,83),(8,100)]],
    ' ': [],
}
ADVANCE = {'I': 18, 'M': 80, 'W': 84, ' ': 28, '.': 16}


def letters(draw, caption, rect, weight=15):
    left, top, width, height = rect
    units = sum(ADVANCE.get(ch, 64) + 17 for ch in caption) - 17
    scale = width / units
    x = left
    for ch in caption:
        for path in STROKES[ch]:
            points = [(round(x+u*scale), round(top+v*height/100)) for u, v in path]
            draw.line(points, fill=255, width=round(weight * min(scale, height/100)), joint='curve')
        x += scale * (ADVANCE.get(ch, 64) + 17)


def stencil(index):
    image = Image.new('L', (1024, 512))
    d = ImageDraw.Draw(image)
    if index == 0:
        letters(d, 'M.E.G. RULE', (202, 71, 620, 109))
        d.line((75, 213, 949, 213), 255, 7)
        letters(d, 'DO NOT RUN', (76, 254, 872, 168), 18)
        for x in (100, 854):
            d.rectangle((x, 84, x+70, 154), outline=255, width=11)
            d.line((x, 154, x+70, 84), 255, 12)
    elif index == 1:
        for x in (63, 961):
            step = 1 if x == 63 else -1
            d.line([(x+147*step, 52), (x, 52), (x, 460), (x+147*step, 460)], 255, 10)
        letters(d, 'ASYNC', (207, 89, 610, 164), 19)
        letters(d, 'THRESHOLD 04', (121, 299, 782, 113))
    elif index == 2:
        for start in (104, 593):
            for i, tilt in enumerate([20, -8, 9, -17]):
                x = start + i*105
                d.line((x, 48+i*4, x+tilt, 288-i*7), 255, 23)
        d.line((68, 238, 468, 101), 255, 23)
        letters(d, 'DAY 9', (242, 329, 540, 126), 16)
    elif index == 3:
        letters(d, 'IT HEARS', (190, 53, 644, 128))
        letters(d, 'YOUR STEPS', (67, 225, 890, 163), 18)
        d.polygon([(318, 427), (756, 416), (751, 432), (310, 442)], 255)
    elif index == 4:
        letters(d, 'STAY LOW', (67, 68, 890, 171), 18)
        d.polygon([(484,275),(543,275),(543,380),(721,303),(721,352),
                   (512,456),(303,352),(303,303),(484,380)], 255)
    elif index == 5:
        d.arc((54, 118, 376, 380), 0, 300, 255, 27)
        d.polygon([(260,185),(378,196),(333,97)], 255)
        letters(d, 'ROOMS', (421, 71, 532, 137))
        letters(d, 'REPEAT', (418, 266, 536, 153), 17)
    elif index == 6:
        letters(d, 'BLUE TAPE', (85, 60, 854, 151), 18)
        letters(d, 'IS A DOOR', (112, 256, 800, 142))
        d.line((143, 441, 911, 431), 255, 13)
    else:
        letters(d, 'WHITE DOOR', (133, 69, 758, 143))
        letters(d, 'THREE TRUTHS', (55, 269, 914, 139))
        for x in (438, 502, 566):
            d.line((x, 428, x+25, 454), 255, 13)
    return image


def weather(mask, seed):
    rng = random.Random(seed)
    wear = Image.new('L', mask.size, 235)
    d = ImageDraw.Draw(wear)
    for _ in range(4900):
        x, y = rng.randrange(1024), rng.randrange(512)
        r = 1 + int(rng.expovariate(.9))
        d.ellipse((x, y, x+r, y+r), rng.choice((12, 72, 136, 188)))
    for _ in range(97):
        x, y = rng.randrange(1024), rng.randrange(512)
        d.line((x, y, x+rng.randint(-6, 6), y+rng.randint(10, 78)), rng.randint(55, 213), rng.randint(1, 4))
    # Along the lower edge of the letters, a few runs escaped the stencil.
    drops = ImageDraw.Draw(mask)
    for _ in range(74):
        x, y = rng.randrange(64, 960), rng.randrange(60, 420)
        if not mask.getpixel((x, y)):
            continue
        while mask.getpixel((x, y)):
            y += 1
        end = min(481, y+rng.randint(7, 42))
        drops.polygon([(x-3, y), (x+2, y), (x, end)], 185)
    mist = mask.filter(ImageFilter.GaussianBlur(7)).point(lambda n: n*.44)
    ink = ImageChops.lighter(mask.filter(ImageFilter.GaussianBlur(.9)), mist)
    return ImageChops.multiply(ink, wear).point(lambda n: round(n / 12)*12)


def main():
    # Match the 2 x 4 UV order in graffiti.ts. Keep at least 30px of clear
    # margin per tile so adjacent lines never bleed into a reduced mip.
    alpha = Image.new('L', (2048, 2048))
    for i in range(8):
        alpha.paste(weather(stencil(i), 107+i), ((i % 2)*1024, (i // 2)*512))
    for root, size in [('public', 2048), ('public/mobile', 1024)]:
        image = Image.new('RGBA', (size, size), (49, 33, 22, 0))
        opacity = alpha if size == 2048 else alpha.resize(image.size, Image.Resampling.BOX).point(
            lambda n: round(n / 16)*16)
        image.putalpha(opacity)
        output = ROOT / root / 'artwork' / 'level0' / 'wall-marks.webp'
        image.save(output, exact=True, method=4, quality=91)
        print(output, output.stat().st_size)


if __name__ == '__main__':
    main()
