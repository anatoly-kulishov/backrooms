"""Build Level 0 set-piece source GLBs from archived CC0 / CC BY downloads.

Sources live in artwork-src/level0/setpieces/source/. Output intermediates go to
artwork-src/level0/setpieces/*.glb and are then optimized into public/ by
scripts/optimize-models.py --setpieces.
"""
import json
import math
import os
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'artwork-src' / 'level0' / 'setpieces' / 'source'
OUT = ROOT / 'artwork-src' / 'level0' / 'setpieces'
BLENDER = os.environ.get('BLENDER', '/Applications/Blender.app/Contents/MacOS/Blender')
GLTF_CLI = ['npx', '--yes', '@gltf-transform/cli']

ATLAS_SIZE = 1024
# Mipmaps and bilinear filtering read past the UV cell, so every prop texture
# is inset inside a replicated edge gutter instead of touching its neighbours.
ATLAS_PAD = 16
PILE_ITEMS = [
    # id, decimate ratio, x, y, floor z, (rx, ry, rz), scale, atlas rect (x, y, size)
    # Film-style mound: warm wooden chests stacked under a tilted CRT in the
    # centre, two pale sofas and a chair piled on the left, one pale cabinet
    # and chair behind-right, an armchair and wooden chair on the floor in front.
    # Touching bounding boxes, no overlaps.
    ('vintage_wooden_drawer_01', 0.23, 0.02, 0.34, 0.000, (0.00, 0.00, 3.08159265), 0.62, (0, 384, 384)),
    ('vintage_wooden_drawer_01', 0.23, 0.02, 0.34, 0.676, (-0.03, 0.05, 3.29159265), 0.56, (0, 384, 384)),
    ('television_02', 0.4, 0.03, 0.35, 1.350, (0.04, -0.12, 3.16159265), 1.18, (0, 0, 384)),
    ('vintage_wooden_drawer_01', 0.23, -0.56, -0.42, 0.000, (0.00, 0.00, 3.30159265), 0.58, (0, 384, 384)),
    ('painted_wooden_cabinet', 0.35, -0.56, -0.42, 0.632, (0.00, 0.00, 3.04159265), 0.64, (768, 0, 256)),
    ('painted_wooden_chair_02', 0.42, -0.56, -0.42, 1.388, (-0.04, 0.08, 3.46159265), 0.68, (0, 768, 256)),
    ('sofa_02', 0.32, 0.91, -0.26, 0.000, (0.00, 0.00, 1.65079633), 0.62, (768, 384, 256)),
    ('Sofa_01', 0.28, 0.91, -0.26, 0.440, (0.00, 0.00, 1.49079633), 0.62, (384, 0, 384)),
    ('Sofa_01', 0.28, 0.90, -0.24, 0.935, (0.06, 0.00, 1.67079633), 0.58, (384, 0, 384)),
    ('painted_wooden_chair_02', 0.42, 0.80, -0.18, 1.168, (-0.06, 0.12, -0.35000000), 0.64, (0, 768, 256)),
    ('painted_wooden_chair_02', 0.42, 0.88, 0.67, 0.000, (0.00, 0.00, 0.25000000), 0.72, (0, 768, 256)),
    ('GreenChair_01', 0.28, -0.84, 0.50, 0.000, (0.00, 0.00, 2.84159265), 0.72, (384, 384, 384)),
    ('WoodenTable_02', 0.25, -0.12, 0.83, 0.000, (0.00, 0.00, 0.00000000), 0.72, (256, 768, 192)),
]

PILE_TINTS = {
    # Poly Haven painted pieces ship cool grey-blue; warm them to match the film pile.
    'painted_wooden_chair_02': (1.28, 0.92, 0.62),
    'painted_wooden_cabinet': (1.15, 1.0, 0.78),
}


TEXTURE_FILES = {
    'television_02': 'television_02',
    'Sofa_01': 'Sofa_01',
    'painted_wooden_cabinet': 'painted_wooden_cabinet',
    'vintage_wooden_drawer_01': 'vintage_wooden_drawer_01',
    'GreenChair_01': 'GreenChair_01',
    'sofa_02': 'sofa_02',
    'painted_wooden_chair_02': 'painted_wooden_chair_02',
    'WoodenTable_02': 'WoodenTable_02',
}
ATLAS_CHANNELS = {'diff': 'diff', 'nor': 'nor_gl', 'arm': 'arm'}


def run(*args):
    result = subprocess.run([*map(str, args)], capture_output=True, text=True)
    if result.returncode != 0:
        sys.stderr.write(result.stdout + result.stderr)
        raise SystemExit(result.returncode)
    return result.stdout


def gltf(*args):
    return run(*GLTF_CLI, *args)


def read_glb(path):
    data = Path(path).read_bytes()
    offset = 12
    length, _type = struct.unpack('<II', data[offset:offset + 8])
    offset += 8
    doc = json.loads(data[offset:offset + length])
    offset += length
    blob = data[offset + 8:]
    return doc, blob


def write_glb(path, doc, blob):
    blob = blob + b'\0' * (-len(blob) % 4)
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    out = struct.pack('<III', 0x46546C67, 2, total)
    out += struct.pack('<II', len(js), 0x4E4F534A) + js
    out += struct.pack('<II', len(blob), 0x004E4942) + blob
    Path(path).write_bytes(out)


def build_pile(work):
    atlas_dir = work / 'atlas'
    atlas_dir.mkdir(parents=True)
    for channel, suffix in ATLAS_CHANNELS.items():
        atlas = Image.new('RGB', (ATLAS_SIZE, ATLAS_SIZE), (0, 0, 0))
        for item in PILE_ITEMS:
            asset_id, rect = item[0], item[7]
            base = TEXTURE_FILES[asset_id]
            path = SOURCE / 'polyhaven' / asset_id / 'textures' / f'{base}_{suffix}_1k.jpg'
            if not path.exists():
                candidates = sorted((SOURCE / 'polyhaven' / asset_id / 'textures').glob(f'*_{suffix}_1k.jpg'))
                if not candidates:
                    raise SystemExit(f'Missing {suffix} texture for {asset_id}')
                path = candidates[0]
            cell = rect[2]
            inner = cell - ATLAS_PAD * 2
            image = Image.open(path).convert('RGB')
            tint = PILE_TINTS.get(asset_id) if channel == 'diff' else None
            if tint:
                image = Image.merge('RGB', [
                    band.point(lambda v, k=k: min(255, int(v * k)))
                    for band, k in zip(image.split(), tint)
                ])
            image = image.resize((inner, inner), Image.LANCZOS)
            padded = Image.new('RGB', (cell, cell))
            padded.paste(image, (ATLAS_PAD, ATLAS_PAD))
            # Replicate the edge texels into the gutter so mipmaps cannot bleed.
            top = image.crop((0, 0, inner, 1)).resize((inner, ATLAS_PAD), Image.NEAREST)
            bottom = image.crop((0, inner - 1, inner, inner)).resize((inner, ATLAS_PAD), Image.NEAREST)
            left = image.crop((0, 0, 1, inner)).resize((ATLAS_PAD, inner), Image.NEAREST)
            right = image.crop((inner - 1, 0, inner, inner)).resize((ATLAS_PAD, inner), Image.NEAREST)
            padded.paste(top, (ATLAS_PAD, 0))
            padded.paste(bottom, (ATLAS_PAD, ATLAS_PAD + inner))
            padded.paste(left, (0, ATLAS_PAD))
            padded.paste(right, (ATLAS_PAD + inner, ATLAS_PAD))
            for cx, cy, sx, sy in (
                (0, 0, 0, 0), (ATLAS_PAD + inner, 0, inner - 1, 0),
                (0, ATLAS_PAD + inner, 0, inner - 1), (ATLAS_PAD + inner, ATLAS_PAD + inner, inner - 1, inner - 1),
            ):
                padded.paste(image.getpixel((sx, sy)), (cx, cy, cx + ATLAS_PAD, cy + ATLAS_PAD))
            atlas.paste(padded, (rect[0], rect[1]))
        atlas.save(atlas_dir / f'pile_{channel}.png')

    job = {
        'source_root': str(SOURCE / 'polyhaven'),
        'atlas_size': ATLAS_SIZE,
        'padding': ATLAS_PAD,
        'items': [
            {
                'id': item[0], 'ratio': item[1], 'position': item[2:5],
                'rotation': item[5], 'scale': item[6], 'rect': item[7],
            }
            for item in PILE_ITEMS
        ],
    }
    job_path = work / 'pile-job.json'
    geom_path = work / 'pile-geom.glb'
    job_path.write_text(json.dumps(job, indent=2))
    print(run(BLENDER, '--background', '--factory-startup', '--python-exit-code', '1',
              '--python', ROOT / 'blender' / 'setpieces.py', '--', job_path, geom_path))

    doc, blob = read_glb(geom_path)
    blob = bytearray(blob)

    def add_view(data):
        while len(blob) % 4:
            blob.append(0)
        offset = len(blob)
        blob.extend(data)
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(data)})
        return len(doc['bufferViews']) - 1

    doc.setdefault('images', [])
    doc.setdefault('textures', [])
    doc.setdefault('samplers', [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}])
    for index, channel in enumerate(('diff', 'nor', 'arm')):
        data = (atlas_dir / f'pile_{channel}.png').read_bytes()
        view = add_view(data)
        doc['images'].append({'bufferView': view, 'mimeType': 'image/png', 'name': f'pile_{channel}'})
        doc['textures'].append({'sampler': 0, 'source': index})
    doc['materials'] = [{
        'name': 'furniture_pile',
        'doubleSided': False,
        'pbrMetallicRoughness': {
            'baseColorTexture': {'index': 0},
            'metallicRoughnessTexture': {'index': 2},
            'metallicFactor': 1.0,
            'roughnessFactor': 1.0,
        },
        'normalTexture': {'index': 1},
        'occlusionTexture': {'index': 2},
    }]
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']:
            primitive['material'] = 0
    doc['buffers'] = [{'byteLength': len(blob)}]
    write_glb(OUT / 'furniture_pile.glb', doc, bytes(blob))


def build_ladder(work):
    texture = work / 'wooden-ladder-wood.jpg'
    width = 512
    height = 512
    image = Image.new('RGB', (width, height))
    pixels = image.load()
    seed = 1961
    for y in range(height):
        for x in range(width):
            seed = (seed * 1103515245 + 12345) & 0x7fffffff
            noise = (seed / 0x7fffffff) - 0.5
            wobble = int(10 * math.sin(y * 0.045 + x * 0.008))
            grain = math.sin((x + wobble) * 0.17) * 0.5 + math.sin((x + wobble) * 0.61 + y * 0.006) * 0.25
            streak = math.sin(y * 0.021 + x * 0.004) * 0.18
            shade = 0.55 + grain * 0.22 + streak + noise * 0.14
            r = max(0, min(255, int(104 * shade)))
            g = max(0, min(255, int(76 * shade)))
            b = max(0, min(255, int(46 * shade)))
            pixels[x, y] = (r, g, b)
    # A few darker knots and worn pale scratches.
    draw = ImageDraw.Draw(image)
    for kx, ky in ((118, 148), (356, 322), (414, 92)):
        for radius in range(18, 0, -2):
            tone = int(52 - radius * 0.7)
            draw.ellipse((kx - radius, ky - radius * 1.8, kx + radius, ky + radius * 1.8), outline=(tone, int(tone * 0.72), int(tone * 0.45)))
        draw.ellipse((kx - 4, ky - 7, kx + 4, ky + 7), fill=(42, 29, 17))
    for _ in range(70):
        sx = int((seed := (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff * width)
        sy = int((seed := (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff * height)
        length = 8 + (seed % 42)
        draw.line((sx, sy, sx + 2, sy + length), fill=(132, 103, 68), width=1)
    image = image.filter(ImageFilter.GaussianBlur(0.45))
    image.save(texture, quality=92)
    job = work / 'wooden-ladder-job.json'
    job.write_text(json.dumps({'texture': str(texture), 'out': str(OUT / 'ladder.glb')}))
    run(BLENDER, '-b', '--python', ROOT / 'blender' / 'wooden_ladder.py', '--', job)


def build_hazmat(work):
    source = SOURCE / 'sketchfab' / 'backrooms-movie-hazmat.glb'
    welded = work / 'hazmat-weld.glb'
    simplified = work / 'hazmat-simplified.glb'
    gltf('weld', source, welded)
    gltf('simplify', welded, simplified, '--ratio', 0.06, '--error', 0.02)
    doc, blob = read_glb(simplified)
    for mesh in doc.get('meshes', []):
        for primitive in mesh.get('primitives', []):
            for attribute in ('TEXCOORD_1', 'TEXCOORD_2', 'TEXCOORD_3', 'TANGENT', 'COLOR_0'):
                primitive['attributes'].pop(attribute, None)
    for material in doc.get('materials', []):
        name = material.get('name', '')
        if name == 'MI_ClassAVisor':
            material.pop('extensions', None)
            material.pop('alphaMode', None)
            material.pop('alphaCutoff', None)
            material['doubleSided'] = False
            material['pbrMetallicRoughness'] = {
                'baseColorFactor': [0.035, 0.045, 0.04, 1.0],
                'metallicFactor': 0.25,
                'roughnessFactor': 0.16,
            }
        elif name == 'MI_ClassASuit':
            material.pop('extensions', None)
    for key in ('extensionsUsed', 'extensionsRequired'):
        if key in doc:
            doc[key] = [ext for ext in doc[key] if ext not in ('KHR_materials_transmission', 'KHR_materials_specular')]
            if not doc[key]:
                del doc[key]
    cleaned = work / 'hazmat-clean.glb'
    write_glb(cleaned, doc, blob)
    gltf('prune', cleaned, OUT / 'hazmat.glb')


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    only = set(sys.argv[1:])
    with tempfile.TemporaryDirectory(prefix='setpieces-') as tmp:
        work = Path(tmp)
        if not only or 'furniture_pile' in only:
            print('Building pile...')
            build_pile(work)
        if not only or 'ladder' in only:
            print('Building ladder...')
            build_ladder(work)
        if not only or 'hazmat' in only:
            print('Building hazmat...')
            build_hazmat(work)
        if not only or 'hazmat_case' in only:
            print('Copying flight case...')
            shutil.copyfile(SOURCE / 'sketchfab' / 'async-flight-case.glb', OUT / 'hazmat_case.glb')
    for name in ('ladder', 'furniture_pile', 'hazmat', 'hazmat_case'):
        path = OUT / (name + '.glb')
        if path.exists():
            print(f'{name}.glb: {path.stat().st_size / 1024:.0f} KiB')


if __name__ == '__main__':
    main()
