"""Build Level 0 set-piece source GLBs from archived CC0 / CC BY downloads.

Sources live in artwork-src/level0/setpieces/source/. Output intermediates go to
artwork-src/level0/setpieces/*.glb and are then optimized into public/ by
scripts/optimize-models.py --setpieces.
"""
import json
import os
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'artwork-src' / 'level0' / 'setpieces' / 'source'
OUT = ROOT / 'artwork-src' / 'level0' / 'setpieces'
BLENDER = os.environ.get('BLENDER', '/Applications/Blender.app/Contents/MacOS/Blender')
GLTF_CLI = ['npx', '--yes', '@gltf-transform/cli']

ATLAS_SIZE = 1024
PILE_ITEMS = [
    # id, decimate ratio, x, y, floor z, (rx, ry, rz), scale, atlas rect (x, y, size)
    ('sofa_02', 0.46, -0.25, -0.25, 0.0, (0.0, 0.04, 3.14159265 + 0.08), 0.82, (768, 384, 256)),
    ('painted_wooden_cabinet', 0.50, 0.55, -0.15, 0.0, (0.0, -0.16, 3.14159265 - 0.18), 0.72, (768, 0, 256)),
    ('GreenChair_01', 0.36, -0.55, 0.15, 0.0, (-0.10, 0.16, 3.14159265 + 0.28), 0.92, (384, 384, 384)),
    ('Sofa_01', 0.36, 0.20, 0.16, 0.0, (0.45, 0.50, 3.14159265 - 0.08), 0.72, (384, 0, 384)),
    ('vintage_wooden_drawer_01', 0.38, -0.04, -0.10, 0.62, (0.0, -0.14, 3.14159265 + 0.22), 0.68, (0, 384, 384)),
    ('WoodenTable_02', 0.55, 0.60, 0.22, 0.62, (0.8, 1.0, 0.5), 1.05, (256, 768, 192)),
    ('painted_wooden_chair_02', 0.62, 0.68, 0.36, 0.0, (0.25, 0.12, 3.14159265 + 0.45), 0.90, (0, 768, 256)),
    ('television_02', 0.72, -0.04, 0.00, 1.28, (0.05, 0.06, 3.14159265 + 0.10), 1.42, (0, 0, 384)),
]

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
            image = Image.open(path).convert('RGB').resize((rect[2], rect[2]), Image.LANCZOS)
            atlas.paste(image, (rect[0], rect[1]))
        atlas.save(atlas_dir / f'pile_{channel}.png')

    job = {
        'source_root': str(SOURCE / 'polyhaven'),
        'atlas_size': ATLAS_SIZE,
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


def build_hatch(work):
    raw = SOURCE / 'cc0' / 'tevy-rooftop-access-hatch.glb'
    copy_glb = work / 'hatch-copy.glb'
    gltf('copy', raw, copy_glb)
    doc, blob = read_glb(copy_glb)
    blob = bytearray(blob)
    for index, image in enumerate(doc['images']):
        view = doc['bufferViews'][image['bufferView']]
        start = view.get('byteOffset', 0)
        ktx = blob[start:start + view['byteLength']]
        ktx_path = work / f'hatch-{index}.ktx2'
        raw_path = work / f'hatch-{index}.rgba'
        png_path = work / f'hatch-{index}.png'
        ktx_path.write_bytes(ktx)
        run('node', ROOT / 'scripts' / 'decode-ktx2.cjs', ktx_path, raw_path)
        # KTX2 header: identifier[12], vkFormat, typeSize, width, height.
        width, height = struct.unpack('<II', ktx[20:28])
        # Runtime materials generate mipmaps, so ship power-of-two textures.
        Image.frombytes('RGBA', (width, height), raw_path.read_bytes()).resize(
            (512, 512), Image.LANCZOS
        ).save(png_path)
        png = png_path.read_bytes()
        while len(blob) % 4:
            blob.append(0)
        view['byteOffset'] = len(blob)
        view['byteLength'] = len(png)
        blob.extend(png)
        image['mimeType'] = 'image/png'
        image.pop('name', None)
    for texture in doc.get('textures', []):
        extensions = texture.get('extensions', {})
        basis = extensions.pop('KHR_texture_basisu', None)
        if basis is not None:
            texture['source'] = basis['source']
        if not extensions:
            texture.pop('extensions', None)
    for key in ('extensionsUsed', 'extensionsRequired'):
        if key in doc:
            doc[key] = [ext for ext in doc[key] if ext != 'KHR_texture_basisu']
            if not doc[key]:
                del doc[key]
    doc['buffers'] = [{'byteLength': len(blob)}]
    write_glb(OUT / 'hatch.glb', doc, bytes(blob))


def build_ladder(work):
    source = SOURCE / 'polyhaven' / 'ladder_sectioned_01' / 'ladder_sectioned_01.gltf'
    welded = work / 'ladder-weld.glb'
    gltf('weld', source, welded)
    gltf('simplify', welded, OUT / 'ladder.glb', '--ratio', 0.12, '--error', 0.02)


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
    with tempfile.TemporaryDirectory(prefix='setpieces-') as tmp:
        work = Path(tmp)
        print('Building pile...')
        build_pile(work)
        print('Building hatch...')
        build_hatch(work)
        print('Building ladder...')
        build_ladder(work)
        print('Building hazmat...')
        build_hazmat(work)
        print('Copying flight case...')
        shutil.copyfile(SOURCE / 'sketchfab' / 'async-flight-case.glb', OUT / 'hazmat_case.glb')
    for name in ('hatch', 'ladder', 'furniture_pile', 'hazmat', 'hazmat_case'):
        print(f'{name}.glb: {(OUT / (name + ".glb")).stat().st_size / 1024:.0f} KiB')


if __name__ == '__main__':
    main()
