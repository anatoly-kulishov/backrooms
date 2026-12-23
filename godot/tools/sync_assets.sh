#!/bin/sh
# Copy shared web assets into the Godot project.
# GLB models in public/artwork use EXT_meshopt_compression and KHR_mesh_quantization,
# which Godot cannot import, so every model is re-exported through Blender.
set -eu
cd "$(dirname "$0")/../.."

BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
SRC=public/artwork/level0
DEST=godot/assets/artwork/level0
TMP="${TMPDIR:-/tmp}/backrooms-glb"
mkdir -p "$DEST/surfaces" "$DEST/decals" "$DEST/models" "$DEST/devices" "$DEST/furniture" "$DEST/setpieces" "$DEST/props" "$DEST/licenses" "$TMP"
mkdir -p godot/assets/artwork/level1/models godot/assets/audio
cp src/app/audio/sounds.json src/app/audio/greeter.json godot/assets/audio/
cp public/mobile/audio/sounds.mp3 public/mobile/audio/greeter.mp3 public/mobile/audio/title.mp3 godot/assets/audio/

cp "$SRC"/surfaces/*.webp "$DEST/surfaces/"
cp "$SRC"/decals/*.webp "$DEST/decals/"
cp "$SRC"/licenses/*.txt "$DEST/licenses/"

args=""
list=""
for folder in models devices furniture setpieces props; do
  for f in "$SRC/$folder"/*.glb; do
    [ -f "$f" ] || continue
    name="$(basename "$f")"
    mkdir -p "$TMP/$folder"
    args="$args $f $TMP/$folder/$name"
    list="$list $folder/$name"
  done
done
for f in public/artwork/level1/models/*.glb; do
  [ -f "$f" ] || continue
  name="$(basename "$f")"
  mkdir -p "$TMP/level1"
  args="$args $f $TMP/level1/$name"
  list="$list level1/$name"
done

# shellcheck disable=SC2086
"$BLENDER" --background --factory-startup --python-exit-code 1 \
  --python godot/tools/convert_glb.py -- $args >/dev/null

for rel in $list; do
  case "$rel" in
    level1/*) cp "$TMP/level1/$(basename "$rel")" godot/assets/artwork/level1/models/ ;;
    *) cp "$TMP/$rel" "$DEST/$rel" ;;
  esac
done
echo "Assets synced to $DEST"
