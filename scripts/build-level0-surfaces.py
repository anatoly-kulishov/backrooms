"""Build detailed Level 0 wall, carpet and ceiling maps from source textures.

Sources are kept in artwork-src/level0/surfaces/ so public/ stays rebuildable.
The script adds subtle periodic wear, roughness maps for carpet and ceiling,
and a height-derived normal map for the ceiling tiles.
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageEnhance, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'artwork-src' / 'level0' / 'surfaces'
OUT = ROOT / 'public' / 'artwork' / 'level0' / 'surfaces'


def periodic_noise(size: int, cells: int, seed: int) -> Image.Image:
    rnd = random.Random(seed)
    grid = [[rnd.random() for _ in range(cells + 1)] for _ in range(cells + 1)]
    for y in range(cells):
        grid[y][cells] = grid[y][0]
    for x in range(cells + 1):
        grid[cells][x] = grid[0][x]
    small = Image.new('L', (cells + 1, cells + 1))
    small.putdata([round(v * 255) for row in grid for v in row])
    cell = size // cells
    scaled = small.resize((size + cell, size + cell), Image.Resampling.BICUBIC)
    return scaled.crop((0, 0, size, size))


def fbm(size: int, cells: int, seed: int, octaves: int = 2) -> Image.Image:
    result = periodic_noise(size, cells, seed)
    for i in range(1, octaves):
        layer = periodic_noise(size, cells * (2 ** i), seed + i * 37)
        result = ImageChops.blend(result, layer, 0.42)
    return result


def scale_range(image: Image.Image, low: int, high: int) -> Image.Image:
    return image.point(lambda p: round(low + (high - low) * p / 255))


def gray_rgb(image: Image.Image) -> Image.Image:
    return ImageChops.multiply(Image.new('RGB', image.size, (255, 255, 255)), Image.merge('RGB', (image, image, image)))


def height_normal(height: Image.Image, strength: float) -> Image.Image:
    size = height.width
    h = height.load()
    out = Image.new('RGB', (size, size))
    o = out.load()
    for y in range(size):
        yu = (y - 1) % size
        yd = (y + 1) % size
        for x in range(size):
            xl = (x - 1) % size
            xr = (x + 1) % size
            dx = (h[xr, y] - h[xl, y]) / 255.0 * strength
            dy = (h[x, yd] - h[x, yu]) / 255.0 * strength
            length = math.sqrt(dx * dx + dy * dy + 1.0)
            o[x, y] = (
                round((-dx / length * 0.5 + 0.5) * 255),
                round((-dy / length * 0.5 + 0.5) * 255),
                round((1.0 / length * 0.5 + 0.5) * 255),
            )
    return out


def build_wall():
    size = 2048
    diffuse = Image.open(SRC / 'yasu-wall-diffuse.webp').convert('RGB')
    normal = Image.open(SRC / 'yasu-wall-normal.webp').convert('RGB')
    roughness = Image.open(SRC / 'yasu-wall-roughness.webp').convert('L')

    # Low-frequency age mottling plus fine paper fibres, kept subtle and seamless.
    mottle = scale_range(fbm(size, 6, 1101, 3), 236, 255)
    fibres = scale_range(periodic_noise(size, 512, 1102), 244, 255)
    wear = gray_rgb(ImageChops.multiply(mottle, fibres))
    aged = ImageEnhance.Brightness(diffuse).enhance(1.03)
    aged = ImageChops.multiply(aged, wear)
    aged.save(OUT / 'backrooms-wall-diffuse.webp', quality=88, method=6)

    # Add a faint paper grain to the Yasu normal map without flattening its embossing.
    grain = height_normal(scale_range(periodic_noise(size, 512, 1103), 118, 138), 0.8)
    blended = ImageChops.blend(normal, grain, 0.16)
    blended.save(OUT / 'backrooms-wall-normal.webp', quality=90, method=6)

    smudge = scale_range(fbm(size, 14, 1104, 2), 218, 252)
    rough = ImageChops.blend(roughness, smudge, 0.24)
    rough = ImageEnhance.Contrast(rough).enhance(1.12)
    rough.save(OUT / 'backrooms-wall-roughness.webp', quality=88, method=6)


def build_carpet():
    size = 1024
    color = Image.open(SRC / 'ambientcg-carpet011-color.jpg').convert('RGB')
    normal = Image.open(SRC / 'ambientcg-carpet011-normal.jpg').convert('RGB')

    wear = scale_range(fbm(size, 5, 2101, 3), 232, 255)
    fine = scale_range(periodic_noise(size, 256, 2102), 244, 255)
    graded = ImageChops.multiply(color, gray_rgb(ImageChops.multiply(wear, fine)))
    graded = ImageEnhance.Contrast(graded).enhance(1.05)
    graded = ImageEnhance.Color(graded).enhance(1.04)
    graded.save(OUT / 'carpet011-color.webp', quality=84, method=6)
    normal.save(OUT / 'carpet011-normal.webp', quality=88, method=6)

    # Pile height follows colour luminance and fibre noise: darker low spots are rougher.
    luminance = ImageOps.autocontrast(color.convert('L'))
    fibres = periodic_noise(size, 256, 2103)
    height = ImageChops.blend(luminance, fibres, 0.42)
    rough = ImageOps.invert(height)
    rough = scale_range(rough, 214, 250)
    rough.save(OUT / 'carpet011-roughness.webp', quality=88, method=6)


def build_ceiling():
    size = 1024
    diffuse = Image.open(SRC / 'amini-ceiling-tile-diffuse.png').convert('RGB')

    stain = scale_range(fbm(size, 7, 3101, 3), 236, 255)
    fibre = scale_range(periodic_noise(size, 256, 3102), 242, 255)
    aged = ImageChops.multiply(diffuse, gray_rgb(ImageChops.multiply(stain, fibre)))
    aged = ImageEnhance.Contrast(aged).enhance(1.04)
    aged.save(OUT / 'backrooms-ceiling-tile-diffuse.webp', quality=86, method=6)

    # Acoustic fissures and dark flakes become recessed cavities; the tile frame stays raised.
    luminance = ImageOps.autocontrast(diffuse.convert('L'))
    fissure = periodic_noise(size, 250, 3103)
    height = ImageChops.blend(fissure, luminance, 0.5)
    height = ImageEnhance.Contrast(height).enhance(1.35)
    normal = height_normal(height, 2.4)
    normal.save(OUT / 'backrooms-ceiling-tile-normal.webp', quality=90, method=6)

    rough = ImageChops.blend(ImageOps.invert(height), fbm(size, 12, 3104, 2), 0.3)
    rough = scale_range(rough, 205, 246)
    rough.save(OUT / 'backrooms-ceiling-tile-roughness.webp', quality=88, method=6)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    build_wall()
    build_carpet()
    build_ceiling()
    print('wrote wall, carpet and ceiling maps to', OUT.relative_to(ROOT))
