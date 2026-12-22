"""UV tiles shared with devices.py. Run by the system Python with Pillow."""
from pathlib import Path
import math
import random
import sys

# Top-left pixel, width, height, base colour, roughness and metallic.
TILES = {
    'wood':        (0, 0, 512, 512, '#977446', 213, 0),
    'plastic':     (512, 0, 512, 256, '#67533b', 141, 0),
    'plasticDark': (512, 256, 256, 256, '#352f28', 170, 0),
    'metal':       (768, 256, 256, 256, '#beb49b', 90, 211),
    'fabricDark':  (0, 512, 256, 256, '#282522', 140, 80),
    'paper':       (256, 512, 384, 256, '#d6c9a8', 215, 0),
    'woodDark':    (640, 512, 384, 256, '#715431', 224, 0),
    'glass':       (0, 768, 512, 128, '#142920', 64, 15),
    'rubber':      (0, 896, 256, 128, '#191816', 185, 0),
    'brass':       (256, 896, 256, 128, '#bb8d53', 109, 165),
    'tape':        (512, 768, 256, 128, '#a68555', 101, 0),
    'ink':         (512, 896, 256, 128, '#25221b', 159, 0),
    'metalDark':   (768, 768, 256, 256, '#464640', 128, 132),
}


def paint(model, folder):
    from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

    if model in ('outlet', 'switch'):
        source = Path(__file__).resolve().parents[1] / 'public' / 'artwork' / 'level0'
        face = Image.open(source / (model + '-detail.webp'))
        base = Image.new('RGB', face.size, '#8c846c')
        base.paste(face, mask=face.getchannel('A'))
        base.save(folder / (model + '.png'))
        packed = Image.new('RGB', face.size, (255, 164, 0))
        draw = ImageDraw.Draw(packed)
        cx = face.width // 2
        for cy in ((74, 632) if model == 'outlet' else (68, 576)):
            draw.ellipse((cx-17, cy-17, cx+17, cy+17), (255, 81, 197))
        packed.resize((128, 160), Image.Resampling.BOX).save(folder / (model + '-mr.png'))
        return

    radio = model == 'radio'
    cabinet = model == 'stockroom_cabinet'
    tape = model == 'vhs'
    rng = random.Random(23 if radio else 57)
    base = Image.new('RGB', (1024, 1024))
    packed = Image.new('RGB', (1024, 1024))
    ink, sand, red = '#332f27', '#dfcd99', '#a53b22'
    for key, (x, y, w, h, color, rough, metal) in TILES.items():
        if tape:
            if key not in ('plastic', 'plasticDark', 'paper', 'glass', 'rubber', 'brass', 'metal'):
                continue
            color = {
                'plastic': '#31302f', 'plasticDark': '#20201e', 'paper': '#e5d7af',
                'glass': '#d6c9a8', 'brass': '#c5bda3', 'rubber': '#161310',
            }.get(key, color)
            if key in ('glass', 'brass'):
                metal, rough = 0, 170
        elif cabinet:
            if key in ('glass', 'ink', 'tape', 'brass', 'fabricDark', 'metalDark'):
                continue
            color = {'plastic': '#657576', 'plasticDark': '#3b4548'}.get(key, color)
            if key.startswith('plastic'):
                metal = 60
        elif not radio:
            color = {'plastic': '#b3a784', 'wood': '#9e8058', 'woodDark': '#82653d'}.get(key, color)
        tile = Image.new('RGB', (w, h), color)
        draw = ImageDraw.Draw(tile, 'RGBA')

        def text(pos, caption, size, fill=ink):
            draw.text(pos, caption, font=ImageFont.load_default(size), fill=fill, anchor='mm')

        if key in ('wood', 'woodDark'):
            if radio or cabinet:
                for _ in range(h * 2):
                    a, b = rng.randrange(w), rng.randrange(h)
                    width = rng.randrange(25, 300)
                    wave = rng.randrange(2, 9)
                    path = [(a + i, b + wave * math.sin(i / 90)) for i in range(-width, width, 10)]
                    draw.line(path, rng.choice(['#39230c1f', '#e7aa600f']), rng.randrange(1, 4))
            else:
                for i in range(0, w, 4):
                    draw.line((i, 0, i, h), '#34251c0f')
        if key == 'fabricDark':
            for j in range(2, h, 7):
                for i in range(3 if j % 2 else 0, w, 7):
                    draw.ellipse((i - 2, j - 1, i + 2, j + 3), '#5a554a')
                    draw.ellipse((i - 2, j - 2, i + 2, j + 2), '#100f0d')
        if key == 'paper' and tape:
            draw.rectangle((0, 0, w, 75), '#273947')
            text((98, 42), 'VHS', 56, sand)
            text((289, 43), 'T-120', 33, sand)
            for i, fill in enumerate(['#a13e25', '#cb6f30', '#d4a044']):
                draw.rectangle((0, 75+i*8, w, 82+i*8), fill)
            text((192, 154), '10  09  08', 65)
            draw.line((28, 196, 356, 196), ink, 3)
            text((192, 221), '07  /  06  /  05  /  04', 28)
        elif key == 'paper' and cabinet:
            draw.rectangle((17, 18, 365, 237), outline=ink, width=5)
            draw.line((28, 132, 352, 132), red, 6)
            for j in (65, 98, 168, 201):
                draw.line((34, j, rng.randint(212, 337), j), ink, 11)
        elif key == 'paper':
            draw.rectangle((16, 16, 367, 239), outline=ink, width=3)
            draw.rectangle((16, 16, 367, 80), ink)
            text((192, 49), 'FIELD  RECEIVER' if radio else 'VIDEO  MONITOR', 35, sand)
            text((104, 119), 'RX-803' if radio else 'VM-416', 36)
            text((103, 158), 'S/N  009875' if radio else 'S/N  018433', 20)
            draw.line((195, 81, 195, 184), ink, 3)
            for i in (236, 312):
                draw.polygon([(i, 94), (i-24, 122), (i-9, 122), (i-9, 154),
                              (i+9, 154), (i+9, 122), (i+24, 122)], red)
            draw.line((211, 165, 344, 165), red, 7)
            for i in range(31, 354, 7):
                draw.line((i, 189, i, 223), ink, rng.randint(1, 6))
        if key == 'glass' and tape:
            draw.rectangle((0, 0, 132, h), '#273947')
            text((68, 64), 'VHS', 50, sand)
            draw.line((141, 0, 141, h), red, 12)
            text((322, 65), '10  09  08', 51)
        elif key == 'glass':
            for i in range(101):
                u = 36 + i * 4.4
                draw.line((u, 42, u, 63 if i % 5 == 0 else 52), sand, 2)
            for i in range(6):
                text((36 + i * 88, 25), str(88 + i * 4), 22, sand)
            draw.line((33, 71, 478, 71), sand, 2)
            text((256, 97), 'F M     /     M H z', 22, sand)
            draw.line((168, 10, 168, 95), '#f26b39', 5)
        if key == 'ink':
            text((128, 40), 'RX - 803' if radio else 'VM - 416', 36, sand)
            text((128, 87), 'FM  /  AM' if radio else 'VHF  /  UHF', 24, sand)
        if key == 'metalDark':
            for i in range(24):
                a = math.radians(120 + i * 12)
                c, s = math.cos(a), math.sin(a)
                draw.line((128 + c*89, 128 + s*89, 128 + c*106, 128 + s*106), sand, 5 if i % 4 == 0 else 2)

        # Soft handling dirt, chipped edges and long sparse scratches.
        dirt = Image.new('L', (w, h))
        spots = ImageDraw.Draw(dirt)
        for _ in range(w * h // 650):
            i, j = rng.randrange(w), rng.randrange(h)
            r = rng.randrange(1, 18)
            spots.ellipse((i-r, j-r, i+r, j+r), rng.randrange(6, 48))
        dirt = dirt.filter(ImageFilter.GaussianBlur(6))
        tile.paste('#231709', mask=dirt)
        for i in range(8, 24):
            draw.rectangle((i, i, w-i-1, h-i-1), outline=(43, 26, 13, 30-i))
        for _ in range(w * h // (1150 if tape else 315)):
            i, j = rng.randrange(w), rng.randrange(h)
            draw.line((i, j, i + int(rng.expovariate(.25)), j + rng.randint(-2, 2)),
                      rng.choice(['#e6d9bd60', '#20140944']))
        base.paste(tile, (x, y))
        roughness = ImageChops.add(Image.new('L', tile.size, rough), dirt)
        packed.paste(Image.merge('RGB', (Image.new('L', tile.size, 255), roughness,
                                         Image.new('L', tile.size, metal))), (x, y))

    base.save(folder / (model + '.png'))
    packed.resize((256, 256), Image.Resampling.BOX).save(folder / (model + '-mr.png'))


if __name__ == '__main__':
    paint(sys.argv[1], Path(sys.argv[2]))
