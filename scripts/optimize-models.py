"""Build optimized desktop and mobile GLBs from artwork-src originals.

Desktop keeps original texture resolution. Chairs use near-lossless WebP
for PNGs. Drawn story and device textures use WebP quality 92.
Mobile caps textures at 512 px and uses WebP quality 85. Geometry uses
lossless-visual meshopt quantization with int16 positions/normals/UVs, which
keeps world-space bounds within 1 mm of the source meshes.
"""
import argparse
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'artwork-src' / 'level0'
DESKTOP = ROOT / 'public' / 'artwork' / 'level0'
MOBILE = ROOT / 'public' / 'mobile' / 'artwork' / 'level0'
MODELS = ['armchair.glb', 'ladderback_chair.glb', 'sunk_chair.glb']
STORY = ['greeter.glb', 'almond.glb']
DEVICES = [f'devices/{name}.glb' for name in ('radio', 'crt', 'stockroom_cabinet', 'outlet', 'switch', 'vhs')]
PROPS = SRC / 'props'


def cli():
    override = os.environ.get('GLTF_TRANSFORM')
    if override:
        return [override]
    executable = shutil.which('gltf-transform')
    if executable:
        return [executable]
    return ['npx', '--yes', '@gltf-transform/cli']


def run(*args):
    result = subprocess.run([*cli(), *map(str, args)], capture_output=True, text=True)
    if result.returncode != 0:
        sys.stderr.write(result.stdout + result.stderr)
        raise SystemExit(result.returncode)


def optimize_props(desktop=True, mobile=True):
    """Extracted pack props are already WebP; compress geometry and build mobile textures."""
    (DESKTOP / 'props').mkdir(parents=True, exist_ok=True)
    (MOBILE / 'props').mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        for source in sorted(PROPS.glob('*.glb')):
            name = source.name
            if desktop:
                run('meshopt', source, DESKTOP / 'props' / name, '--level', 'high')
            if mobile:
                resized = work / (name + '.mobile-resized.glb')
                run('resize', source, resized, '--width', '512', '--height', '512')
                textures = work / (name + '.mobile-textures.glb')
                run('webp', resized, textures, '--formats', '*', '--quality', '85', '--effort', '100')
                run('meshopt', textures, MOBILE / 'props' / name, '--level', 'high')


def optimize(desktop=True, mobile=True, models=None):
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        for name in models or MODELS + STORY + DEVICES:
            source = SRC / name
            if not source.exists():
                raise SystemExit(f'Missing source model: {source}')
            if desktop:
                (DESKTOP / name).parent.mkdir(parents=True, exist_ok=True)
                textures = work / (source.name + '.desktop-textures.glb')
                settings = ['--near-lossless', 'true', '--quality', '95'] if name in MODELS else ['--quality', '92']
                run('webp', source, textures, '--formats', 'png', *settings, '--effort', '100')
                run('meshopt', textures, DESKTOP / name, '--level', 'high')
            if mobile:
                (MOBILE / name).parent.mkdir(parents=True, exist_ok=True)
                resized = work / (source.name + '.mobile-resized.glb')
                run('resize', source, resized, '--width', '512', '--height', '512')
                textures = work / (source.name + '.mobile-textures.glb')
                run('webp', resized, textures, '--formats', '*', '--quality', '85', '--effort', '100')
                run('meshopt', textures, MOBILE / name, '--level', 'high')
    if not models:
        optimize_props(desktop=desktop, mobile=mobile)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--mobile', action='store_true', help='write only mobile variants')
    parser.add_argument('--desktop', action='store_true', help='write only desktop models')
    parser.add_argument('--story', action='store_true', help='select greeter and almond water')
    parser.add_argument('--devices', action='store_true', help='select radio, CRT, stockroom cabinet, wall plates and VHS')
    args = parser.parse_args()
    selected = (STORY if args.story else []) + (DEVICES if args.devices else [])
    optimize(desktop=not args.mobile or args.desktop, mobile=not args.desktop or args.mobile,
             models=selected)
