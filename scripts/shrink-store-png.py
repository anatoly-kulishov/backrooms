"""Keep store screenshots under the 3 MB upload limit.

Usage: python3 scripts/shrink-store-png.py docs/media/store
Files at or below MAX_BYTES are left untouched. Larger PNGs are quantized to a
256-color palette, which keeps the grain and grade but cuts size by about half.
"""
from pathlib import Path
import sys

from PIL import Image

MAX_BYTES = 3_000_000


def shrink(path: Path) -> bool:
    before = path.stat().st_size
    if before <= MAX_BYTES:
        return False
    with Image.open(path) as image:
        quantized = image.convert('RGB').quantize(
            colors=256,
            method=Image.Quantize.MEDIANCUT,
            dither=Image.Dither.FLOYDSTEINBERG,
        )
        quantized.save(path, 'PNG', optimize=True, compress_level=9)
    after = path.stat().st_size
    if after > MAX_BYTES:
        raise SystemExit(f'{path}: still {after} bytes after quantization')
    print(f'shrunk {path}: {before} -> {after} bytes')
    return True


def collect(targets: list[str]) -> list[Path]:
    files: list[Path] = []
    for target in targets:
        path = Path(target)
        if path.is_dir():
            files.extend(sorted(path.glob('*.png')))
        elif path.is_file():
            files.append(path)
        else:
            raise SystemExit(f'not found: {target}')
    return files


def main() -> int:
    targets = sys.argv[1:]
    if not targets:
        print(__doc__)
        return 1
    for path in collect(targets):
        shrink(path)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
