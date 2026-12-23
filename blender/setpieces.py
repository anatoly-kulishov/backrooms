"""Assemble the Level 0 furniture pile source GLB with background Blender.

Reads a JSON job produced by scripts/build-setpieces.py, imports Poly Haven
furniture, decimates each prop, remaps its UVs into the shared atlas and joins
everything into one mesh. Textures are attached afterwards by the build script.
"""
from pathlib import Path
import json
import sys

import bpy
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

argv = sys.argv[sys.argv.index("--") + 1 :]
job_path, out_path = Path(argv[0]), Path(argv[1])
job = json.loads(job_path.read_text())
source_root = Path(job["source_root"])
items = job["items"]
atlas_size = job["atlas_size"]
atlas_pad = job.get("padding", 0)


def import_asset(asset_id):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(source_root / asset_id / f"{asset_id}.gltf"))
    meshes = [obj for obj in bpy.data.objects if obj not in before and obj.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No mesh in {asset_id}")
    if len(meshes) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for obj in meshes:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.join()
        meshes = [meshes[0]]
    return meshes[0]


bpy.ops.wm.read_factory_settings(use_empty=True)
pieces = []
tv_box = None

for item in items:
    asset_id = item["id"]
    obj = import_asset(asset_id)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    ratio = item.get("ratio", 1.0)
    if ratio < 0.999:
        mod = obj.modifiers.new("decimate", "DECIMATE")
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    x, y, floor_z = item["position"]
    rx, ry, rz = item["rotation"]
    scale = item.get("scale", 1.0)
    obj.location = (x, y, 0.0)
    obj.rotation_mode = "XYZ"
    obj.rotation_euler = (rx, ry, rz)
    obj.scale = (scale, scale, scale)
    bpy.context.view_layer.update()
    matrix = obj.matrix_world
    min_z = min((matrix @ v.co).z for v in obj.data.vertices)
    obj.location.z += floor_z - min_z
    bpy.context.view_layer.update()
    world = obj.matrix_world
    pts = [world @ v.co for v in obj.data.vertices]
    print("PIECE_BBOX", asset_id,
          [round(min(p[i] for p in pts), 2) for i in range(3)],
          [round(max(p[i] for p in pts), 2) for i in range(3)])

    # Remap UVs into the padded inner area of this prop's atlas cell.
    x0, y0, cell = item["rect"]
    inner = cell - atlas_pad * 2
    u0 = (x0 + atlas_pad) / atlas_size
    v0 = 1.0 - (y0 + atlas_pad + inner) / atlas_size
    u_scale = inner / atlas_size
    uv_layer = obj.data.uv_layers.active or obj.data.uv_layers.new(name="UVMap")
    for loop in obj.data.loops:
        uv = uv_layer.data[loop.index].uv
        uv.x = u0 + uv.x * u_scale
        uv.y = v0 + uv.y * u_scale

    if asset_id == "television_02":
        matrix = obj.matrix_world.copy()
        corners = [matrix @ v.co for v in obj.data.vertices]
        tv_box = {
            "min": [min(p[i] for p in corners) for i in range(3)],
            "max": [max(p[i] for p in corners) for i in range(3)],
            "matrix": matrix.copy(),
        }

    triangles = sum(len(poly.vertices) - 2 for poly in obj.data.polygons)
    pieces.append(obj)
    print(f"PIECE {asset_id} triangles={triangles}")

bpy.ops.object.select_all(action="DESELECT")
for obj in pieces:
    obj.select_set(True)
bpy.context.view_layer.objects.active = pieces[0]
bpy.ops.object.join()
pile = pieces[0]
pile.name = "furniture_pile"
dummy = bpy.data.materials.new("furniture_pile_dummy")
pile.data.materials.clear()
pile.data.materials.append(dummy)
for poly in pile.data.polygons:
    poly.material_index = 0
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# Export corners of the combined mesh for placement checks.
corners = [pile.matrix_world @ v.co for v in pile.data.vertices]
mn = Vector((min(p.x for p in corners), min(p.y for p in corners), min(p.z for p in corners)))
mx = Vector((max(p.x for p in corners), max(p.y for p in corners), max(p.z for p in corners)))
print("PILE_TRIS", sum(len(p.vertices) - 2 for p in pile.data.polygons))
print("PILE_BBOX_THREE", [round(mn.x, 3), round(mn.z, 3), round(-mx.y, 3)],
      [round(mx.x, 3), round(mx.z, 3), round(-mn.y, 3)])
if tv_box:
    # Blender (x, y, z) -> glTF/Three (x, z, -y)
    tmin, tmax = tv_box["min"], tv_box["max"]
    print("TV_BBOX_THREE",
          [round(tmin[0], 3), round(tmin[2], 3), round(-tmax[1], 3)],
          [round(tmax[0], 3), round(tmax[2], 3), round(-tmin[1], 3)])
    m = tv_box["matrix"]
    local_point = Vector((-0.003, -0.123, 0.285))
    p = m @ local_point
    normal = (m.to_3x3() @ Vector((0.0, -1.0, 0.0))).normalized()
    print("TV_SCREEN_THREE", [round(p.x, 4), round(p.z, 4), round(-p.y, 4)],
          "NORMAL", [round(normal.x, 4), round(normal.z, 4), round(-normal.y, 4)])
    m3 = m.to_3x3()
    for label, axis in (("RIGHT", (1, 0, 0)), ("UP", (0, 0, 1)), ("FRONT", (0, -1, 0))):
        v = (m3 @ Vector(axis)).normalized()
        print("TV_" + label + "_THREE", [round(v.x, 4), round(v.z, 4), round(-v.y, 4)])

out_path.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=str(out_path),
    export_format="GLB",
    export_apply=True,
    export_tangents=False,
    export_texcoords=True,
    export_normals=True,
    use_selection=True,
)
print("EXPORTED", out_path)
