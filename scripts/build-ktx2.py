"""Encode Level 0 surface maps as GPU-compressed KTX2/Basis textures.

Requires the KTX-Software CLI (`ktx`, v4.4+) and Pillow. The WebP sources stay
in public/ as the readable source and runtime fallback; the game loads the
.ktx2 files for desktop and mobile profiles, so GPU memory stays compressed.
"""
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
OUT_LEVEL = PUBLIC / 'artwork' / 'level0' / 'surfaces'
OUT_MOBILE = PUBLIC / 'mobile' / 'artwork' / 'level0' / 'surfaces'

SURFACES = {
    'backrooms-wall-diffuse': 'srgb',
    'backrooms-wall-normal': 'normal',
    'backrooms-wall-roughness': 'rough',
    'carpet011-color': 'srgb',
    'carpet011-normal': 'normal',
    'carpet011-roughness': 'rough',
    'backrooms-ceiling-tile-diffuse': 'srgb',
    'backrooms-ceiling-tile-normal': 'normal',
    'backrooms-ceiling-tile-roughness': 'rough',
}


def ktx_cli():
    override = os.environ.get('KTX_BIN')
    executable = override or shutil.which('ktx')
    if not executable:
        raise SystemExit(
            'Command "ktx" not found. Install KTX-Software 4.4+ or set KTX_BIN to its ktx binary.'
        )
    return executable


def args_for(kind: str):
    if kind == 'srgb':
        return [
            '--format', 'R8G8B8_SRGB',
            '--encode', 'basis-lz',
            '--qlevel', '160',
            '--assign-tf', 'srgb',
            '--assign-primaries', 'bt709',
        ]
    if kind == 'normal':
        # UASTC keeps tangent-space normal detail; RDO and Zstd keep the download small.
        return [
            '--format', 'R8G8B8_UNORM',
            '--encode', 'uastc',
            '--uastc-quality', '0',
            '--uastc-rdo',
            '--uastc-rdo-l', '2.5',
            '--zstd', '18',
            '--assign-tf', 'linear',
            '--assign-primaries', 'none',
        ]
    return [
        '--format', 'R8_UNORM',
        '--encode', 'basis-lz',
        '--qlevel', '128',
        '--assign-tf', 'linear',
        '--assign-primaries', 'none',
    ]


def encode(ktx: str, source: Path, output: Path, kind: str, temp: Path):
    image = Image.open(source)
    if kind == 'rough':
        image = image.convert('L')
    else:
        image = image.convert('RGB')
    png = temp / (output.stem + '.png')
    image.save(png)
    output.parent.mkdir(parents=True, exist_ok=True)
    command = [
        ktx, 'create',
        *args_for(kind),
        '--generate-mipmap',
        '--testrun',
        str(png),
        str(output),
    ]
    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode != 0:
        raise SystemExit(f'ktx failed for {source}:\n{result.stdout}{result.stderr}')


def main():
    ktx = ktx_cli()
    with tempfile.TemporaryDirectory() as tmp:
        temp = Path(tmp)
        for name, kind in SURFACES.items():
            for folder, source_dir in [('desktop', OUT_LEVEL), ('mobile', OUT_MOBILE)]:
                source = source_dir / f'{name}.webp'
                if not source.exists():
                    raise SystemExit(f'Missing source texture: {source}')
                output = source_dir / f'{name}.ktx2'
                encode(ktx, source, output, kind, temp)
                print(f'{folder:7} {name}.ktx2 {output.stat().st_size / 1024:.0f} KiB')


if __name__ == '__main__':
    main()
