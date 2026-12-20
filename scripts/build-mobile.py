"""Generate mobile variants without modifying source assets. Requires Pillow and FFmpeg."""
from io import BytesIO
import json
from math import sqrt
from pathlib import Path
import struct
import subprocess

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


def chunk(tag, data, padding):
    data += padding * (-len(data) % 4)
    return struct.pack('<I4s', len(data), tag) + data


def model(name):
    data = (PUBLIC / LEVEL / name).read_bytes()
    magic, version, size, length, tag = struct.unpack_from('<4sIII4s', data)
    assert (magic, version, size, tag) == (b'glTF', 2, len(data), b'JSON')
    gltf = json.loads(data[20:20+length])
    body = data[28+length:]
    normals = {gltf['textures'][mat['normalTexture']['index']]['source']
               for mat in gltf['materials'] if 'normalTexture' in mat}
    images = {item['bufferView']: index for index, item in enumerate(gltf['images'])}
    # These four exports contain a single embedded buffer. Keep the view indices
    # and copy mesh data verbatim, aligning each repacked view to four bytes.
    assert len(gltf['buffers']) == 1
    packed = bytearray()
    for index, view in enumerate(gltf['bufferViews']):
        start = view.get('byteOffset', 0)
        raw = body[start:start+view['byteLength']]
        if index in images:
            image_idx = images[index]
            with Image.open(BytesIO(raw)) as image:
                normal = image_idx in normals
                alpha = 'A' in image.getbands() or 'transparency' in image.info
                limit = 512 if image.width != image.height or normal else 384
                result = thumbnail(image, limit, normal)
                encoded = BytesIO()
                if alpha:
                    result.save(encoded, 'PNG', optimize=True)
                    mime = 'image/png'
                else:
                    result.save(encoded, 'JPEG', quality=86 if normal else 76,
                                subsampling=0 if normal else 2, optimize=True)
                    mime = 'image/jpeg'
                raw = encoded.getvalue()
                gltf['images'][image_idx]['mimeType'] = mime
        packed.extend(bytes(-len(packed) % 4))
        view.update(byteOffset=len(packed), byteLength=len(raw))
        packed.extend(raw)
    gltf['buffers'][0]['byteLength'] = len(packed)
    chunks = chunk(b'JSON', json.dumps(gltf, separators=(',', ':')).encode(), b' ')
    chunks += chunk(b'BIN\0', bytes(packed), b'\0')
    (OUT / LEVEL / name).write_bytes(struct.pack('<4sII', magic, version, 12+len(chunks)) + chunks)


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
    for still in ['armchair', 'depth']:
        texture(Path(f'loading/{still}.webp'), 1280, 72)
    for poster in ['freight', 'poolrooms', 'engine']:
        texture(Path(f'loading/{poster}.webp'), 720, 75)
    for material in ['backrooms-wall-diffuse', 'backrooms-wall-normal', 'backrooms-wall-roughness',
                     'backrooms-ceiling-tile-diffuse', 'carpet011-color', 'carpet011-normal']:
        texture(LEVEL / (material + '.webp'), 768 if material.startswith('backrooms-wall') else 512,
                86 if material.endswith('-normal') else 75)
    for glb in ['armchair.glb', 'ladderback_chair.glb', 'movie_chair.glb', 'caveman_cutout.glb']:
        model(glb)
    for bank in ['sounds', 'greeter', 'title']:
        audio(bank)
