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
    "red": ("#9e2f24", 0.56, 0.2),
    "ring": ("#d8d3c2", 0.6, 0.0),
    "enamel": ("#d9d6c4", 0.35, 0.02),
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


def ball(name, center, radius, key, segments=16, rings=10):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments, ring_count=rings, radius=radius, location=xyz(*center),
    )
    obj = bpy.context.object
    obj.name = name
    return finish(obj, key, 0.0)


def torus(name, center, major, minor, key, facing="wall", segments=24, rings=8):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=segments, minor_segments=rings,
        major_radius=major, minor_radius=minor, location=xyz(*center),
    )
    obj = bpy.context.object
    obj.name = name
    # Default torus lies flat in the game XZ plane. "wall" turns it to face +Z.
    if facing == "wall":
        obj.rotation_euler.x = math.pi / 2
    return finish(obj, key, 0.0)


def bar(name, center, size, key, angle, bevel=0.01):
    obj = box(name, center, size, key, bevel=bevel)
    obj.rotation_euler.y = -angle
    return obj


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


def build_breaker_box():
    reset()
    # Wall-mounted service panel. Origin sits on the wall plane at the centre.
    box("Back plate", (0, 0, 0.02), (0.54, 0.7, 0.04), "metalDark", bevel=0.014)
    box("Cabinet frame", (0, 0, 0.06), (0.47, 0.63, 0.045), "metal", bevel=0.014)
    box("Door recess", (0, 0, 0.088), (0.39, 0.54, 0.02), "grime", bevel=0.008)
    box("Header plate", (0, 0.19, 0.102), (0.29, 0.115, 0.014), "hazard", bevel=0.004)
    box("Warning strip", (0, 0.145, 0.104), (0.22, 0.018, 0.01), "metalDark", bevel=0.002)
    for i in (-1, 0, 1):
        box("Breaker", (i * 0.105, -0.025, 0.102), (0.06, 0.13, 0.025), "metalDark", bevel=0.006)
        box("Breaker lever", (i * 0.105, 0.02, 0.121), (0.022, 0.06, 0.032), "hazard", bevel=0.004)
        box("Breaker slot", (i * 0.105, -0.1, 0.104), (0.07, 0.016, 0.012), "metal", bevel=0.002)
    box("Latch", (0.255, 0, 0.075), (0.04, 0.2, 0.055), "metalDark", bevel=0.008)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cylinder("Screw", (sx * 0.225, sy * 0.315, 0.088), 0.015, 0.018, "rust", axis="z", vertices=10)
    for sx in (-1, 1):
        cylinder("Conduit", (sx * 0.11, -0.49, 0.04), 0.024, 0.38, "metalDark", vertices=10)
        cylinder("Conduit collar", (sx * 0.11, -0.345, 0.04), 0.036, 0.045, "rust", vertices=10)
    export("breaker_box")


def build_pressure_gauge():
    reset()
    box("Mount plate", (0, 0.06, 0.018), (0.3, 0.3, 0.036), "metalDark", bevel=0.01)
    cylinder("Gauge body", (0, 0.06, 0.065), 0.108, 0.075, "metal", axis="z", vertices=24)
    cylinder("Dial face", (0, 0.06, 0.108), 0.086, 0.02, "enamel", axis="z", vertices=24)
    torus("Bezel", (0, 0.06, 0.116), 0.092, 0.014, "metal")
    box("Needle", (0.028, 0.09, 0.122), (0.014, 0.105, 0.012), "red", bevel=0.003)
    cylinder("Needle hub", (0, 0.06, 0.125), 0.018, 0.02, "metalDark", axis="z", vertices=10)
    for i in range(5):
        a = -1.05 + i * 0.525
        cylinder("Tick", (math.sin(a) * 0.066, 0.06 + math.cos(a) * 0.066, 0.12),
                 0.006, 0.022, "metalDark", axis="z", vertices=6)
    cylinder("Stem", (0, -0.17, 0.052), 0.032, 0.17, "metal", vertices=12)
    cylinder("Stem nut", (0, -0.105, 0.052), 0.05, 0.035, "metalDark", vertices=6)
    cylinder("Bracket guard", (0, 0.06, 0.042), 0.16, 0.03, "metalDark", axis="z", vertices=20)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cylinder("Bolt", (sx * 0.13, 0.06 + sy * 0.13, 0.044), 0.014, 0.03, "rust", axis="z", vertices=8)
    export("pressure_gauge")


def build_fire_extinguisher():
    reset()
    box("Wall bracket", (0, 0.04, 0.018), (0.17, 0.075, 0.036), "metalDark", bevel=0.008)
    box("Lower cup", (0, -0.24, 0.12), (0.17, 0.05, 0.19), "metalDark", bevel=0.012)
    cylinder("Tank", (0, -0.03, 0.135), 0.078, 0.44, "red", vertices=20)
    ball("Tank shoulder", (0, 0.19, 0.135), 0.078, "red", segments=18, rings=10)
    cylinder("Valve neck", (0, 0.255, 0.135), 0.032, 0.075, "metal", vertices=12)
    box("Valve handle", (0.02, 0.305, 0.135), (0.18, 0.032, 0.06), "metalDark", bevel=0.006)
    box("Handle grip", (-0.065, 0.33, 0.135), (0.055, 0.04, 0.062), "grime", bevel=0.008)
    cylinder("Gauge", (0.035, 0.26, 0.185), 0.028, 0.042, "enamel", axis="z", vertices=12)
    torus("Gauge rim", (0.035, 0.26, 0.208), 0.027, 0.007, "metal", segments=14, rings=6)
    rod("Hose", (0.075, 0.24, 0.14), (0.155, -0.09, 0.16), 0.016, "metalDark", 10)
    rod("Hose tip", (0.155, -0.09, 0.16), (0.145, -0.18, 0.17), 0.02, "metalDark", 10)
    cylinder("Nozzle", (0.143, -0.2, 0.17), 0.026, 0.075, "metalDark", vertices=10)
    box("Label", (0, -0.035, 0.214), (0.095, 0.16, 0.008), "hazard", bevel=0.003)
    box("Label line", (0, -0.005, 0.219), (0.07, 0.018, 0.006), "metalDark", bevel=0.002)
    box("Label line", (0, -0.045, 0.219), (0.055, 0.014, 0.006), "metalDark", bevel=0.002)
    for sx in (-1, 1):
        cylinder("Bolt", (sx * 0.066, 0.04, 0.038), 0.012, 0.016, "rust", axis="z", vertices=8)
    export("fire_extinguisher")


def build_lifebuoy():
    reset()
    box("Back plate", (0, 0, 0.014), (0.66, 0.66, 0.028), "metalDark", bevel=0.012)
    for sx in (-1, 1):
        box("Cradle", (sx * 0.24, 0, 0.055), (0.07, 0.3, 0.06), "metal", bevel=0.01)
    torus("Ring white", (0, 0, 0.1), 0.24, 0.068, "ring", segments=28, rings=10)
    for i in range(4):
        angle = i * math.pi / 2 + math.pi / 4
        cx = math.cos(angle) * 0.24
        cy = math.sin(angle) * 0.24
        bar("Ring red band", (cx, cy, 0.105), (0.145, 0.17, 0.15), "red", angle, bevel=0.03)
    torus("Grab rope", (0, 0, 0.12), 0.325, 0.012, "tape", segments=28, rings=6)
    for i in range(6):
        angle = i * math.pi / 3 + 0.3
        cx = math.cos(angle) * 0.325
        cy = math.sin(angle) * 0.325
        bar("Rope clip", (cx, cy, 0.125), (0.035, 0.05, 0.03), "metalDark", angle, bevel=0.006)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cylinder("Bolt", (sx * 0.285, sy * 0.285, 0.032), 0.016, 0.018, "rust", axis="z", vertices=10)
    export("lifebuoy")


def build_barrel():
    reset()
    cylinder("Drum body", (0, 0.43, 0), 0.29, 0.86, "metal", vertices=24)
    cylinder("Drum base", (0, 0.025, 0), 0.3, 0.05, "grime", vertices=24)
    for y in (0.27, 0.45, 0.63):
        torus("Drum rib", (0, y, 0), 0.293, 0.018, "metalDark", facing="floor", segments=24, rings=6)
    cylinder("Drum top", (0, 0.865, 0), 0.265, 0.025, "metalDark", vertices=24)
    torus("Drum rim", (0, 0.876, 0), 0.272, 0.016, "metal", facing="floor", segments=24, rings=6)
    cylinder("Bung", (0.13, 0.884, 0.06), 0.032, 0.022, "rust", vertices=10)
    cylinder("Bung small", (-0.11, 0.884, -0.08), 0.022, 0.02, "metalDark", vertices=10)
    box("Stencil plate", (0, 0.5, 0.286), (0.24, 0.18, 0.02), "hazard", bevel=0.005)
    export("barrel")


def build_pallet_jack():
    reset()
    for sz in (-1, 1):
        box("Fork", (-0.15, 0.075, sz * 0.17), (1.15, 0.1, 0.13), "metalDark", bevel=0.018)
        box("Fork tip", (-0.74, 0.07, sz * 0.17), (0.08, 0.07, 0.115), "metal", bevel=0.02)
        cylinder("Load wheel", (-0.6, 0.07, sz * 0.17), 0.06, 0.1, "grime", axis="z", vertices=12)
    box("Hydraulic body", (0.5, 0.2, 0), (0.36, 0.34, 0.52), "red", bevel=0.03)
    box("Body skirt", (0.5, 0.07, 0), (0.42, 0.12, 0.56), "metalDark", bevel=0.02)
    cylinder("Pump", (0.52, 0.32, 0), 0.075, 0.42, "metal", vertices=16)
    cylinder("Pump cap", (0.52, 0.54, 0), 0.09, 0.045, "metalDark", vertices=16)
    for sz in (-1, 1):
        cylinder("Drive wheel", (0.44, 0.11, sz * 0.29), 0.11, 0.075, "grime", axis="z", vertices=16)
        rod("Handle arm", (0.64, 0.38, sz * 0.16), (0.79, 1.08, sz * 0.16), 0.024, "metalDark", 10)
    rod("Handle grip", (0.79, 1.08, -0.19), (0.79, 1.08, 0.19), 0.032, "metalDark", 10)
    box("Control lever", (0.72, 0.94, 0.2), (0.14, 0.025, 0.03), "hazard", bevel=0.006)
    box("Label", (0.5, 0.2, 0.262), (0.18, 0.1, 0.012), "hazard", bevel=0.004)
    export("pallet_jack")


def build_lockers():
    reset()
    box("Locker shell", (0, 0.9, 0), (1.8, 1.8, 0.45), "metalDark", bevel=0.025)
    box("Locker plinth", (0, 0.06, 0), (1.72, 0.12, 0.42), "grime", bevel=0.012)
    box("Locker top", (0, 1.81, 0), (1.82, 0.06, 0.47), "metal", bevel=0.015)
    for x in (-0.59, 0, 0.59):
        box("Door frame", (x, 0.96, 0.218), (0.56, 1.65, 0.02), "metalDark", bevel=0.008)
        box("Door", (x, 0.96, 0.235), (0.52, 1.6, 0.03), "metal", bevel=0.012)
        box("Door inset", (x, 0.96, 0.253), (0.41, 1.42, 0.012), "grime", bevel=0.004)
        box("Door handle", (x + 0.17, 0.98, 0.266), (0.032, 0.14, 0.03), "hazard", bevel=0.006)
        box("Number plate", (x, 1.68, 0.264), (0.14, 0.065, 0.014), "hazard", bevel=0.004)
        for sy in (-1, 1):
            for j in range(3):
                box("Locker vent", (x, 1.54 + sy * (0.1 + j * 0.052), 0.262),
                    (0.3, 0.022, 0.012), "metalDark", bevel=0.003)
        for sy in (-0.5, 0, 0.5):
            box("Hinge", (x - 0.27, 0.96 + sy, 0.252), (0.025, 0.09, 0.025), "metalDark", bevel=0.004)
    export("lockers")


build_drain()
build_leak_pipe()
build_pallet_stack()
build_breaker_box()
build_pressure_gauge()
build_fire_extinguisher()
build_lifebuoy()
build_barrel()
build_pallet_jack()
build_lockers()
