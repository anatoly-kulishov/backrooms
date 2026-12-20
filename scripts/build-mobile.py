"""Generate mobile variants without modifying source assets. Requires Pillow, FFmpeg and gltf-transform."""
from math import sqrt
from pathlib import Path
import subprocess
import sys

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
OUT = PUBLIC / 'mobile'
LEVEL = Path('artwork/level0')


def thumbnail(image, limit, normal=False):
    image.thumbnail((limit, limit), Image.Resampling.LANCZOS)
    if not normal:
        return image
    # Filtering averages unit vectors. Project the average back onto the sphere.
    def normalize(pixel):
        x, y, z = (channel - 127.5 for channel in pixel)
        scale = 127.5 / sqrt(x*x + y*y + z*z)
        return tuple(round(127.5 + component * scale) for component in (x, y, z))

    image = image.convert('RGB')
    pixels = image.load()
    for y in range(image.height):
        for x in range(image.width):
            pixels[x, y] = normalize(pixels[x, y])
    return image


def texture(name, limit, quality):
    with Image.open(PUBLIC / name) as image:
        result = thumbnail(image, limit, name.stem.endswith('-normal'))
        result.save(OUT / name, quality=quality, method=6)


def audio(name):
    source = ROOT / 'src/app' / (name + '.ogg')
    # Preserve the timeline of both cue banks. Only the title is trimmed.
    filters = ['-t', '12', '-af', 'afade=t=in:d=0.4,afade=t=out:st=11:d=1'] if name == 'title' else []
    for extension, codec, rate in [('ogg', 'libopus', '32k'), ('mp3', 'libmp3lame', '56k')]:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(source), *filters,
                        '-ac', '1', '-ar', '24000', '-c:a', codec, '-b:a', rate,
                        '-map_metadata', '-1', '-fflags', '+bitexact',
                        str(OUT / 'audio' / f'{name}.{extension}')], check=True)


if __name__ == '__main__':
    for folder in [LEVEL, 'loading', 'audio']:
        (OUT / folder).mkdir(parents=True, exist_ok=True)
    texture(Path('loading/doorway.webp'), 1280, 72)
    for still in ['stockroom', 'armchair', 'depth']:
        texture(Path(f'loading/{still}.webp'), 1280, 72)
    for poster in ['freight', 'poolrooms', 'engine']:
        texture(Path(f'loading/{poster}.webp'), 720, 75)
    for material in ['backrooms-wall-diffuse', 'backrooms-wall-normal', 'backrooms-wall-roughness',
                     'backrooms-ceiling-tile-diffuse', 'backrooms-ceiling-tile-normal',
                     'backrooms-ceiling-tile-roughness', 'carpet011-color', 'carpet011-normal',
                     'carpet011-roughness']:
        texture(LEVEL / (material + '.webp'), 768 if material.startswith('backrooms-wall') else 512,
                86 if material.endswith('-normal') else 75)
    subprocess.run([sys.executable, str(ROOT / 'scripts' / 'optimize-models.py'), '--mobile'], check=True)
    for bank in ['sounds', 'greeter', 'title']:
        audio(bank)
