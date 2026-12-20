"""Build small Freight Depot props with background Blender.

Game metres: X width, Y up, Z front. Every model is centred on its floor
footprint at Y = 0. Run through blender/stages.sh.
"""
from pathlib import Path
import math
import bpy
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "artwork" / "level1"
OUT.mkdir(parents=True, exist_ok=True)

PALETTE = {
    "metal": ("#596164", 0.62, 0.55),
    "metalDark": ("#252b2d", 0.7, 0.5),
    "grime": ("#2f3433", 0.95, 0.0),
    "rust": ("#8d4d2f", 0.9, 0.15),
    "hazard": ("#c27a32", 0.7, 0.1),
    "wood": ("#8d6d46", 0.82, 0.0),
    "woodDark": ("#5f482d", 0.88, 0.0),
    "cardboard": ("#9c8151", 0.94, 0.0),
    "cardboardDark": ("#7d653e", 0.96, 0.0),
    "tape": ("#c2a977", 0.78, 0.0),
    "wrap": ("#b8c2be", 0.34, 0.04),
}
MATS = {}


def srgb(hex_value):
    value = hex_value.lstrip("#")
    channels = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    return (*linear, 1.0)


def material(key):
    if key in MATS:
        return MATS[key]
    hex_value, roughness, metallic = PALETTE[key]
    color = srgb(hex_value)
    mat = bpy.data.materials.new(key)
    mat.use_nodes = True
    node = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Base Color"].default_value = color
    node.inputs["Roughness"].default_value = roughness
    node.inputs["Metallic"].default_value = metallic
    mat.diffuse_color = color
    MATS[key] = mat
    return mat


def xyz(x, y, z):
    return Vector((x, -z, y))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


def finish(obj, key, bevel=0.0, segments=2):
    obj.data.materials.append(material(key))
    if bevel > 0:
        soft = obj.modifiers.new("Soft edges", "BEVEL")
        soft.width = bevel
        soft.segments = segments
        soft.limit_method = "ANGLE"
        soft.angle_limit = math.radians(35)
        if hasattr(soft, "harden_normals"):
            soft.harden_normals = True
        obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def box(name, center, size, key, bevel=0.006, segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(*center))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (size[0], size[2], size[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    cap = min(size[0], size[1], size[2]) * 0.45
    return finish(obj, key, min(bevel, cap), segments)


def cylinder(name, center, radius, depth, key, axis="y", vertices=14):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices, radius1=radius, radius2=radius, depth=depth,
        location=xyz(*center),
    )
    obj = bpy.context.object
    obj.name = name
    if axis == "x":
        obj.rotation_euler.y = math.pi / 2
    elif axis == "z":
        obj.rotation_euler.x = math.pi / 2
    return finish(obj, key, min(radius * 0.3, depth * 0.2), 1)


def rod(name, a, b, radius, key, vertices=10):
    va, vb = xyz(*a), xyz(*b)
    delta = vb - va
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices, radius1=radius, radius2=radius,
        depth=delta.length, location=(va + vb) / 2,
    )
    obj = bpy.context.object
    obj.name = name
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = delta.to_track_quat("Z", "Y")
    return finish(obj, key, min(radius * 0.3, delta.length * 0.1), 1)


def export(name):
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    tris = sum(len(poly.vertices) - 2 for poly in obj.data.polygons)
    path = OUT / f"{name}.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(path), use_selection=True, export_format="GLB",
        export_apply=True, export_yup=True, export_animations=False,
        export_materials="EXPORT",
    )
    print(f"wrote {path.relative_to(ROOT)}: {tris} tris")


def build_drain():
    reset()
    # Dark sump tray and bolted frame.
    box("Drain recess", (0, 0.008, 0), (0.58, 0.016, 0.58), "grime", bevel=0.004)
    # Frame border bars.
    for sx in (-1, 1):
        box("Frame side", (sx * 0.31, 0.022, 0), (0.042, 0.034, 0.64), "metal", bevel=0.006)
    for sz in (-1, 1):
        box("Frame edge", (0, 0.022, sz * 0.31), (0.64, 0.034, 0.042), "metal", bevel=0.006)
    # Grate bars and crossbars.
    for i in range(-4, 5):
        box("Grate bar", (i * 0.058, 0.03, 0), (0.022, 0.02, 0.52), "metal", bevel=0.004)
    for dz in (-0.17, 0, 0.17):
        box("Grate brace", (0, 0.036, dz), (0.56, 0.012, 0.022), "metalDark", bevel=0.003)
    # Small rusted corners and bolts.
    for sx in (-1, 1):
        for sz in (-1, 1):
            cylinder("Bolt", (sx * 0.275, 0.042, sz * 0.275), 0.016, 0.012, "rust", vertices=10)
    export("drain")


def build_leak_pipe():
    reset()
    # Ceiling riser, elbow and short drip lip at Y=2.55.
    cylinder("Riser", (0, 2.78, 0.18), 0.055, 0.54, "metal", vertices=16)
    cylinder("Collar", (0, 3.02, 0.18), 0.095, 0.05, "metalDark", vertices=16)
    cylinder("Elbow", (0, 2.52, 0.12), 0.065, 0.18, "metal", axis="z", vertices=16)
    rod("Drip arm", (0, 2.52, 0.06), (0, 2.52, -0.22), 0.045, "metal", 14)
    cylinder("Drip lip", (0, 2.47, -0.22), 0.05, 0.1, "rust", vertices=14)
    box("Bracket", (0, 2.92, 0.18), (0.36, 0.045, 0.08), "metalDark", bevel=0.008)
    for sx in (-1, 1):
        cylinder("Bracket bolt", (sx * 0.14, 2.9, 0.18), 0.018, 0.1, "rust", axis="z", vertices=10)
    export("leak_pipe")


def build_pallet_stack():
    reset()
    # Pallet: three runners, cross boards and top deck.
    for x in (-0.58, 0, 0.58):
        box("Pallet runner", (x, 0.06, 0), (0.1, 0.12, 0.9), "woodDark", bevel=0.01)
    for z in (-0.38, -0.13, 0.13, 0.38):
        box("Pallet cross", (0, 0.145, z), (1.3, 0.035, 0.15), "wood", bevel=0.008)
    for z in (-0.39, -0.13, 0.13, 0.39):
        box("Pallet deck", (0, 0.19, z), (1.34, 0.045, 0.14), "wood", bevel=0.008)
    # Cartons stacked on the pallet.
    for x in (-0.33, 0.33):
        box("Carton", (x, 0.48, 0), (0.61, 0.54, 0.78), "cardboard", bevel=0.02)
        box("Carton tape", (x, 0.755, 0), (0.07, 0.008, 0.79), "tape", bevel=0.002)
        for sx in (-1, 1):
            box("Carton flap", (x + sx * 0.15, 0.755, 0), (0.29, 0.012, 0.77),
                "cardboardDark", bevel=0.004)
    box("Top carton", (0.04, 0.99, -0.02), (0.7, 0.42, 0.7), "cardboard", bevel=0.02)
    box("Top carton tape", (0.04, 1.205, -0.02), (0.075, 0.008, 0.71), "tape", bevel=0.002)
    for sx in (-1, 1):
        box("Top flap", (0.04 + sx * 0.17, 1.205, -0.02), (0.34, 0.012, 0.69),
            "cardboardDark", bevel=0.004)
    # Shrink wrap bands curled over the stack.
    for z in (-0.37, 0.37):
        box("Wrap band", (0, 0.69, z), (1.29, 0.96, 0.018), "wrap", bevel=0.004)
    box("Wrap top", (0, 1.22, -0.02), (0.74, 0.012, 0.75), "wrap", bevel=0.004)
    export("pallet_stack")


build_drain()
build_leak_pipe()
build_pallet_stack()
