"""Convert meshopt/quantized GLB assets to plain GLB that Godot can import."""
import sys
import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
for src, dst in zip(argv[0::2], argv[1::2]):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    bpy.ops.export_scene.gltf(
        filepath=dst,
        export_format='GLB',
        export_image_format='AUTO',
        export_materials='EXPORT',
        export_yup=True,
        export_apply=True,
    )
    print(f"converted {src} -> {dst}")
