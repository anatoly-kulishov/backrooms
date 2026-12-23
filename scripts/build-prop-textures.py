"""Generate crisp wall plate and carpet stain decals without external art.

Outputs:
  public/artwork/level0/decals/outlet-detail.webp
  public/artwork/level0/decals/switch-detail.webp
  public/artwork/level0/decals/stain.webp
"""
from pathlib import Path
import math
import random
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'artwork' / 'level0' / 'decals'


def vertical_gradient(size, top, bottom):
    width, height = size
    image = Image.new('RGB', size)
    draw = ImageDraw.Draw(image)
    for y in range(height):
        t = y / max(1, height - 1)
        color = tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        draw.line([(0, y), (width, y)], fill=color)
    return image


def rounded_mask(size, box, radius):
    mask = Image.new('L', size, 0)
    ImageDraw.Draw(mask).rounded_rectangle(box, radius=radius, fill=255)
    return mask


def add_grime(image, mask, rng, amount=900):
    overlay = Image.new('RGBA', image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    width, height = image.size
    for _ in range(amount):
        x = rng.randrange(width)
        y = rng.randrange(height)
        r = rng.choice((1, 1, 2, 2, 3))
        shade = rng.choice(((78, 66, 44), (96, 82, 54), (55, 48, 34), (130, 116, 86)))
        alpha = rng.randrange(12, 48)
        draw.ellipse((x - r, y - r, x + r, y + r), fill=(*shade, alpha))
    # Dirt gathers near the bottom edge and screw holes.
    for y in range(int(height * 0.65), height):
        t = (y - height * 0.65) / (height * 0.35)
        draw.line([(0, y), (width, y)], fill=(72, 61, 40, round(28 * t)))
    image.paste(overlay, (0, 0), Image.composite(overlay.getchannel('A'), Image.new('L', image.size, 0), mask))


def screw(draw, cx, cy, radius):
    draw.ellipse((cx - radius - 2, cy - radius - 2, cx + radius + 2, cy + radius + 2), fill=(70, 63, 46, 180))
    draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=(142, 135, 112, 255))
    draw.ellipse((cx - radius + 3, cy - radius + 3, cx + radius - 3, cy + radius - 3), fill=(176, 169, 143, 255))
    draw.line([(cx - radius * 0.62, cy), (cx + radius * 0.62, cy)], fill=(66, 60, 45, 255), width=max(2, radius // 4))
    draw.line([(cx - radius * 0.4, cy - 1), (cx + radius * 0.4, cy - 1)], fill=(214, 207, 182, 120), width=1)


def outlet_plate():
    scale = 2
    width, height = 512 * scale, 704 * scale
    size = (width, height)
    rng = random.Random(4127)
    plate = Image.new('RGBA', size, (0, 0, 0, 0))
    box = (22 * scale, 18 * scale, width - 22 * scale, height - 18 * scale)
    radius = 30 * scale
    mask = rounded_mask(size, box, radius)
    gradient = vertical_gradient(size, (222, 216, 192), (174, 166, 138)).convert('RGBA')
    plate.paste(gradient, (0, 0), mask)
    add_grime(plate, mask, rng, 1100)

    draw = ImageDraw.Draw(plate)
    # Soft edge bevel.
    draw.rounded_rectangle(box, radius=radius, outline=(72, 65, 46, 220), width=3 * scale)
    inset = (27 * scale, 23 * scale, width - 27 * scale, height - 23 * scale)
    draw.rounded_rectangle(inset, radius=25 * scale, outline=(250, 246, 224, 170), width=2 * scale)
    inner = (34 * scale, 30 * scale, width - 34 * scale, height - 30 * scale)
    draw.rounded_rectangle(inner, radius=22 * scale, outline=(107, 96, 68, 130), width=2 * scale)

    screw(draw, width // 2, 74 * scale, 17 * scale)
    screw(draw, width // 2, height - 72 * scale, 17 * scale)

    # Duplex receptacles: two recessed faces with slots and ground holes.
    for cy in (246 * scale, 458 * scale):
        face = (128 * scale, cy - 116 * scale, 384 * scale, cy + 116 * scale)
        draw.rounded_rectangle((face[0] - 6, face[1] - 6, face[2] + 6, face[3] + 6),
                               radius=20 * scale, fill=(118, 108, 80, 110))
        draw.rounded_rectangle(face, radius=16 * scale, fill=(188, 181, 156, 255),
                               outline=(86, 78, 56, 210), width=2 * scale)
        draw.rounded_rectangle((face[0] + 5 * scale, face[1] + 5 * scale, face[2] - 5 * scale, face[3] - 5 * scale),
                               radius=12 * scale, outline=(236, 231, 210, 145), width=2 * scale)
        for sx in (-34, 34):
            x = width // 2 + sx * scale
            slot = (x - 7 * scale, cy - 39 * scale, x + 7 * scale, cy + 17 * scale)
            draw.rounded_rectangle(slot, radius=5 * scale, fill=(28, 26, 20, 255))
            draw.line((slot[0], slot[1] + 2, slot[2], slot[1] + 2), fill=(94, 86, 66, 160), width=1 * scale)
        ground = (width // 2 - 13 * scale, cy + 48 * scale, width // 2 + 13 * scale, cy + 76 * scale)
        draw.rounded_rectangle(ground, radius=8 * scale, fill=(28, 26, 20, 255))
        draw.arc((ground[0] - 4, ground[1] - 2, ground[2] + 4, ground[3] + 4), 195, 345,
                 fill=(104, 94, 70, 140), width=2 * scale)
        draw.text((width // 2 - 18 * scale, cy + 88 * scale), '15A 125V',
                  fill=(106, 97, 72, 160))

    # Small stamp under the top screw.
    draw.text((width // 2 - 24 * scale, 112 * scale), 'TR', fill=(111, 102, 76, 140))
    plate = plate.resize((512, 704), Image.Resampling.LANCZOS)
    plate.save(OUT / 'outlet-detail.webp', quality=94, method=6)


def switch_plate():
    scale = 2
    width, height = 384 * scale, 640 * scale
    size = (width, height)
    rng = random.Random(991)
    plate = Image.new('RGBA', size, (0, 0, 0, 0))
    box = (18 * scale, 16 * scale, width - 18 * scale, height - 16 * scale)
    radius = 26 * scale
    mask = rounded_mask(size, box, radius)
    gradient = vertical_gradient(size, (219, 212, 187), (173, 165, 137)).convert('RGBA')
    plate.paste(gradient, (0, 0), mask)
    add_grime(plate, mask, rng, 800)

    draw = ImageDraw.Draw(plate)
    draw.rounded_rectangle(box, radius=radius, outline=(72, 65, 46, 220), width=3 * scale)
    draw.rounded_rectangle((23 * scale, 21 * scale, width - 23 * scale, height - 21 * scale),
                           radius=22 * scale, outline=(250, 246, 224, 170), width=2 * scale)
    screw(draw, width // 2, 68 * scale, 16 * scale)
    screw(draw, width // 2, height - 64 * scale, 16 * scale)

    cy = height // 2 + 8 * scale
    opening = (width // 2 - 72 * scale, cy - 122 * scale, width // 2 + 72 * scale, cy + 122 * scale)
    draw.rounded_rectangle((opening[0] - 6, opening[1] - 6, opening[2] + 6, opening[3] + 6),
                           radius=16 * scale, fill=(106, 97, 72, 130))
    draw.rounded_rectangle(opening, radius=12 * scale, fill=(43, 39, 29, 255),
                           outline=(86, 78, 56, 230), width=2 * scale)
    rocker = (opening[0] + 12 * scale, opening[1] + 12 * scale, opening[2] - 12 * scale, opening[3] - 12 * scale)
    draw.rounded_rectangle(rocker, radius=8 * scale, fill=(205, 198, 173, 255),
                           outline=(94, 85, 61, 230), width=2 * scale)
    draw.polygon([
        (rocker[0] + 4 * scale, rocker[1] + 6 * scale),
        (rocker[2] - 4 * scale, rocker[1] + 6 * scale),
        (rocker[2] - 10 * scale, (rocker[1] + rocker[3]) // 2 - 4 * scale),
        (rocker[0] + 10 * scale, (rocker[1] + rocker[3]) // 2 - 4 * scale),
    ], fill=(232, 226, 203, 210))
    draw.line((rocker[0] + 6 * scale, (rocker[1] + rocker[3]) // 2, rocker[2] - 6 * scale, (rocker[1] + rocker[3]) // 2),
              fill=(112, 102, 76, 150), width=2 * scale)
    draw.line((rocker[0] + 12 * scale, (rocker[1] + rocker[3]) // 2 + 4 * scale,
               rocker[2] - 12 * scale, (rocker[1] + rocker[3]) // 2 + 4 * scale),
              fill=(246, 241, 220, 150), width=2 * scale)
    draw.text((width // 2 - 21 * scale, cy + 142 * scale), 'ON / OFF', fill=(100, 91, 68, 150))
    plate = plate.resize((384, 640), Image.Resampling.LANCZOS)
    plate.save(OUT / 'switch-detail.webp', quality=94, method=6)


def stain_decal():
    size = 512
    rng = random.Random(7331)
    mask = Image.new('L', (size, size), 0)
    draw = ImageDraw.Draw(mask)
    # Irregular carpet blot composed of overlapping soft lobes.
    lobes = [
        (256, 260, 175, 135, 0),
        (165, 225, 104, 84, 18),
        (350, 240, 112, 90, -14),
        (210, 365, 96, 68, 8),
        (325, 350, 84, 60, -20),
        (255, 155, 78, 56, 0),
    ]
    for cx, cy, rx, ry, angle in lobes:
        points = []
        for i in range(48):
            theta = i / 48 * math.tau
            wobble = 1 + 0.08 * math.sin(theta * 5 + cx) + 0.05 * math.sin(theta * 9 + cy)
            x = rx * wobble * math.cos(theta)
            y = ry * wobble * math.sin(theta)
            rad = math.radians(angle)
            points.append((cx + x * math.cos(rad) - y * math.sin(rad),
                           cy + x * math.sin(rad) + y * math.cos(rad)))
        draw.polygon(points, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(14))
    # Dark rim and soft interior falloff.
    rim = mask.filter(ImageFilter.GaussianBlur(8))
    alpha = Image.new('L', (size, size), 0)
    alpha_pixels = alpha.load()
    mask_pixels = mask.load()
    rim_pixels = rim.load()
    for y in range(size):
        for x in range(size):
            a = mask_pixels[x, y] / 255
            r = rim_pixels[x, y] / 255
            edge = max(0.0, r - a)
            val = int(max(0, min(255, (a * 0.68 + edge * 0.8) * 230)))
            alpha_pixels[x, y] = val
    image = Image.new('RGBA', (size, size), (40, 31, 18, 255))
    pixels = image.load()
    # Mottled fibers and darker damp patches.
    for y in range(size):
        for x in range(size):
            a = alpha_pixels[x, y]
            if a == 0:
                pixels[x, y] = (40, 31, 18, 0)
                continue
            n = (rng.random() - 0.5) * 26
            shade = 56 + n + 18 * math.sin(x * 0.07) * math.sin(y * 0.05)
            pixels[x, y] = (int(shade + 10), int(shade - 2), int(shade - 18), a)
    image.save(OUT / 'stain.webp', quality=92, method=6)


outlet_plate()
switch_plate()
stain_decal()
print('wrote outlet-detail.webp, switch-detail.webp, stain.webp')
