#!/bin/sh
# Build lighter furniture models for phones: simplified geometry and quantized attributes.
set -e
for f in public/artwork/level0/furniture/*.glb; do
  name=$(basename "$f")
  npx --yes @gltf-transform/cli optimize "$f" "public/mobile/artwork/level0/furniture/$name" \
    --simplify true --simplify-ratio 0.45 --simplify-error 0.004 \
    --compress quantize --texture-compress false \
    --flatten false --join false --palette false >/dev/null 2>&1
done
