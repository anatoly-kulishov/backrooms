"""Build optimized desktop and mobile GLBs from artwork-src originals.

Desktop keeps original texture resolution for chairs, story props and devices;
set-piece models use per-asset WebP caps and quality in SETPIECE_MODELS.
Chairs use near-lossless WebP for PNGs. Drawn story and device textures use
WebP quality 92. Mobile caps textures at 512 px and uses WebP quality 85 (set
pieces use 256-512 px caps). Geometry uses lossless-visual meshopt quantization
with int16 positions/normals/UVs, which keeps world-space bounds within 1 mm of
the source meshes.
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
ROOT_MODELS = {*MODELS, *STORY}
DEVICES = [f'devices/{name}.glb' for name in ('radio', 'crt', 'stockroom_cabinet', 'outlet', 'switch', 'vhs')]
DINNER_MODELS = {
    'models/dinner_head.glb': ((1024, 1024), 84, (512, 512), 80),
    'models/dinner_suit.glb': ((1024, 1024), 84, (512, 512), 80),
    'models/dinner_knit.glb': ((1024, 1024), 84, (512, 512), 80),
    'models/dinner_dress.glb': ((1024, 1024), 84, (512, 512), 80),
}
PROPS = SRC / 'props'
SETPIECES = SRC / 'setpieces'
# name -> (desktop cap or None, desktop quality, mobile cap, mobile quality)
SETPIECE_MODELS = {
    'ladder': ((512, 512), 84, (256, 256), 80),
    'furniture_pile': ((1024, 1024), 82, (512, 512), 80),
    'hazmat': ((1024, 1024), 85, (512, 512), 80),
    'hazmat_case': ((512, 512), 84, (256, 256), 80),
}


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


def optimize_setpieces(desktop=True, mobile=True, names=()):
    """Rebuild the authored Level 0 set-piece models with compact WebP textures."""
    (DESKTOP / 'setpieces').mkdir(parents=True, exist_ok=True)
    (MOBILE / 'setpieces').mkdir(parents=True, exist_ok=True)
    selected = set(names)
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        for name, (desktop_cap, desktop_quality, mobile_cap, mobile_quality) in SETPIECE_MODELS.items():
            if selected and name not in selected:
                continue
            source = SETPIECES / f'{name}.glb'
            if not source.exists():
                raise SystemExit(f'Missing source model: {source}')
            if desktop:
                resized = work / f'{name}.desktop-resized.glb'
                if desktop_cap:
                    run('resize', source, resized, '--width', desktop_cap[0], '--height', desktop_cap[1])
                else:
                    resized = source
                textures = work / f'{name}.desktop-textures.glb'
                run('webp', resized, textures, '--formats', '*', '--quality', desktop_quality, '--effort', '100')
                run('meshopt', textures, DESKTOP / 'setpieces' / f'{name}.glb', '--level', 'high')
            if mobile:
                resized = work / f'{name}.mobile-resized.glb'
                run('resize', source, resized, '--width', mobile_cap[0], '--height', mobile_cap[1])
                textures = work / f'{name}.mobile-textures.glb'
                run('webp', resized, textures, '--formats', '*', '--quality', mobile_quality, '--effort', '100')
                run('meshopt', textures, MOBILE / 'setpieces' / f'{name}.glb', '--level', 'high')



def optimize_dinner(desktop=True, mobile=True):
    """Rebuild the Rocketbox seated dinner figures with WebP textures."""
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        for name, (desktop_cap, desktop_quality, mobile_cap, mobile_quality) in DINNER_MODELS.items():
            source = SRC / name
            if not source.exists():
                raise SystemExit(f'Missing source model: {source}')
            if desktop:
                (DESKTOP / name).parent.mkdir(parents=True, exist_ok=True)
                resized = work / f'{source.stem}.desktop-resized.glb'
                run('resize', source, resized, '--width', desktop_cap[0], '--height', desktop_cap[1])
                textures = work / f'{source.stem}.desktop-textures.glb'
                run('webp', resized, textures, '--formats', '*', '--quality', desktop_quality, '--effort', '100')
                run('meshopt', textures, DESKTOP / name, '--level', 'high')
            if mobile:
                (MOBILE / name).parent.mkdir(parents=True, exist_ok=True)
                resized = work / f'{source.stem}.mobile-resized.glb'
                run('resize', source, resized, '--width', mobile_cap[0], '--height', mobile_cap[1])
                textures = work / f'{source.stem}.mobile-textures.glb'
                run('webp', resized, textures, '--formats', '*', '--quality', mobile_quality, '--effort', '100')
                run('meshopt', textures, MOBILE / name, '--level', 'high')


def optimize(desktop=True, mobile=True, models=None):
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        for name in models or MODELS + STORY + DEVICES:
            source = SRC / name
            if not source.exists():
                raise SystemExit(f'Missing source model: {source}')
            dest = ('models/' if name in ROOT_MODELS else '') + name
            if desktop:
                (DESKTOP / dest).parent.mkdir(parents=True, exist_ok=True)
                textures = work / (source.name + '.desktop-textures.glb')
                settings = ['--near-lossless', 'true', '--quality', '95'] if name in MODELS else ['--quality', '92']
                run('webp', source, textures, '--formats', 'png', *settings, '--effort', '100')
                run('meshopt', textures, DESKTOP / dest, '--level', 'high')
            if mobile:
                (MOBILE / dest).parent.mkdir(parents=True, exist_ok=True)
                resized = work / (source.name + '.mobile-resized.glb')
                run('resize', source, resized, '--width', '512', '--height', '512')
                textures = work / (source.name + '.mobile-textures.glb')
                run('webp', resized, textures, '--formats', '*', '--quality', '85', '--effort', '100')
                run('meshopt', textures, MOBILE / dest, '--level', 'high')
    if not models:
        optimize_props(desktop=desktop, mobile=mobile)
        optimize_setpieces(desktop=desktop, mobile=mobile)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--mobile', action='store_true', help='write only mobile variants')
    parser.add_argument('--desktop', action='store_true', help='write only desktop models')
    parser.add_argument('--story', action='store_true', help='select greeter and almond water')
    parser.add_argument('--devices', action='store_true', help='select radio, CRT, stockroom cabinet, wall plates and VHS')
    parser.add_argument('--setpieces', nargs='*', metavar='NAME', help='select Level 0 set-piece models, optionally by name')
    parser.add_argument('--dinner', action='store_true', help='select the Rocketbox dinner figures')
    args = parser.parse_args()
    desktop = not args.mobile or args.desktop
    mobile = not args.desktop or args.mobile
    if args.setpieces is not None:
        optimize_setpieces(desktop=desktop, mobile=mobile, names=args.setpieces)
    elif args.dinner:
        optimize_dinner(desktop=desktop, mobile=mobile)
    else:
        selected = (STORY if args.story else []) + (DEVICES if args.devices else [])
        optimize(desktop=desktop, mobile=mobile, models=selected)
