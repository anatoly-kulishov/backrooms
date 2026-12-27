"""Build the worn wooden ladder for the wall hatch.

Reads a JSON job with a base-colour wood texture path and the output GLB path.
Dimensions follow the previous ladder template: 0.66 m wide, 2.13 m tall, shallow depth.
"""
from pathlib import Path
import json
import random
import sys

import bpy

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

argv = sys.argv[sys.argv.index("--") + 1 :]
job = json.loads(Path(argv[0]).read_text())
texture = Path(job["texture"])
out_path = Path(job["out"])

bpy.ops.wm.read_factory_settings(use_empty=True)

material = bpy.data.materials.new("wooden_ladder_wood")
material.use_nodes = True
nodes = material.node_tree.nodes
links = material.node_tree.links
principled = nodes.get("Principled BSDF")
image_node = nodes.new("ShaderNodeTexImage")
image_node.image = bpy.data.images.load(str(texture))
image_node.image.colorspace_settings.name = "sRGB"
links.new(image_node.outputs["Color"], principled.inputs["Base Color"])
principled.inputs["Roughness"].default_value = 0.86
principled.inputs["Metallic"].default_value = 0.0


def finish(obj, bevel):
    obj.data.materials.append(material)
    if bevel > 0:
        mod = obj.modifiers.new("wear", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def add_box(name, size, location, rotation=(0.0, 0.0, 0.0), bevel=0.007):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler = rotation
    return finish(obj, bevel)


HEIGHT = 2.13
RAIL_X = 0.30
RAIL_W = 0.058
RAIL_D = 0.075
RAIL_H = HEIGHT
rng = random.Random(1961)
parts = []

# Two straight dark wooden side rails, slightly worn at the corners.
for side in (-1, 1):
    parts.append(add_box(
        f"rail_{'l' if side < 0 else 'r'}",
        (RAIL_W, RAIL_D, RAIL_H),
        (side * RAIL_X, 0.0, HEIGHT / 2),
        (0.0, side * 0.004, 0.0),
        0.008,
    ))

# Flat wooden rungs, mostly even with the small irregularity of a hand-built ladder.
RUNG_COUNT = 10
RUNG_START = 0.21
RUNG_STEP = 0.199
for index in range(RUNG_COUNT):
    z = RUNG_START + index * RUNG_STEP + rng.uniform(-0.008, 0.008)
    tilt = rng.uniform(-0.022, 0.022)
    length = 0.60 + rng.uniform(-0.025, 0.0)
    y = rng.uniform(-0.004, 0.006)
    parts.append(add_box(
        f"rung_{index}",
        (length, 0.045, 0.042 + rng.uniform(-0.003, 0.004)),
        (rng.uniform(-0.012, 0.012), y, z),
        (rng.uniform(-0.035, 0.035), tilt, rng.uniform(-0.03, 0.03)),
        0.006,
    ))

bpy.ops.object.select_all(action="DESELECT")
for part in parts:
    part.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
ladder = bpy.context.active_object
ladder.name = "wooden_ladder"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

out_path.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=str(out_path),
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_yup=True,
    export_texcoords=True,
    export_normals=True,
    export_materials="EXPORT",
)
print("WOODEN_LADDER_TRIS", sum(len(p.vertices) - 2 for p in ladder.data.polygons))
