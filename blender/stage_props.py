"""Build small Freight Depot props with background Blender.

Game metres: X width, Y up, Z front. Every model is centred on its floor
footprint at Y = 0. Run through blender/stages.sh.
"""
from pathlib import Path
import math
import sys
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
    "paper": ("#d5cab0", 0.93, 0.0),
    "ink": ("#2e302a", 0.93, 0.0),
    "strap": ("#383f35", 0.78, 0.0),
    "upright": ("#394e4a", 0.8, 0.35),
    "beam": ("#a66532", 0.73, 0.28),
    "galvanized": ("#737978", 0.5, 0.78),
    "red": ("#9e2f24", 0.56, 0.2),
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


def carton(name, center, size, key="cardboard"):
    x, y, z = center
    w, h, d = size
    box(name, center, size, key, bevel=0.012, segments=1)
    box("Kraft sealing tape", (x, y + h / 2 + 0.002, z), (0.055, 0.004, d - 0.012), "tape", bevel=0)
    for side in (-1, 1):
        face = z + side * (d / 2 + 0.001)
        label_x = x + w * 0.21
        label_y = y + h * 0.06
        box("Stock label", (label_x, label_y, face), (0.12, 0.066, 0.002), "paper", bevel=0)
        box("Label heading", (label_x, label_y + 0.02, face + side * 0.0012),
            (0.087, 0.006, 0.001), "ink", bevel=0)
        for offset, width in ((-0.037, 0.004), (-0.026, 0.007), (-0.013, 0.003),
                              (0, 0.005), (0.011, 0.004), (0.024, 0.006), (0.037, 0.003)):
            box("Barcode", (label_x + offset, label_y - 0.013, face + side * 0.0012),
                (width, 0.023, 0.001), "ink", bevel=0)


def build_pallet_stack():
    reset()
    for x in (-0.55, 0, 0.55):
        box("Pallet runner", (x, 0.06, 0), (0.1, 0.12, 0.86), "woodDark", bevel=0.01)
    for z in (-0.355, -0.117, 0.117, 0.355):
        box("Pallet cross", (0, 0.139, z), (1.3, 0.038, 0.14), "wood", bevel=0.008)
    for z in (-0.365, -0.122, 0.122, 0.365):
        box("Pallet deck", (0, 0.179, z), (1.32, 0.042, 0.13), "wood", bevel=0.008)
    carton("Lower carton", (-0.327, 0.47, 0), (0.61, 0.54, 0.78))
    carton("Lower carton", (0.327, 0.47, 0), (0.61, 0.54, 0.78), "cardboardDark")
    carton("Top carton", (0.04, 0.965, -0.01), (0.7, 0.45, 0.76))
    for x in (-0.22, 0.27):
        for z in (-0.3925, 0.3925):
            box("Pallet band", (x, 0.69, z), (0.022, 0.998, 0.004), "strap", bevel=0)
        box("Band over lid", (x, 1.192, 0), (0.022, 0.004, 0.789), "strap", bevel=0)
    export("pallet_stack")


def build_storage_rack():
    reset()
    # Reference footprint matches one 1.6 x 0.82 m rack solid.
    for x in (-0.747, 0.747):
        for z in (-0.354, 0.354):
            box("Folded steel upright", (x, 1.225, z), (0.072, 2.45, 0.074), "upright", bevel=0.004, segments=1)
            box("Floor anchor plate", (x, 0.01, z), (0.102, 0.02, 0.11), "galvanized", bevel=0.004, segments=1)
            box("End cap", (x, 2.442, z), (0.074, 0.015, 0.075), "metalDark", bevel=0.002, segments=1)
            side = math.copysign(1, z)
            for row in range(13):
                box("Adjustable shelf slot", (x, 0.24 + row * 0.164, side * 0.392),
                    (0.013, 0.025, 0.002), "metalDark", bevel=0)
    for x in (-0.747, 0.747):
        for y in (0.24, 1.18, 2.26):
            box("End frame tie", (x, y, 0), (0.032, 0.032, 0.665), "upright", bevel=0.002, segments=1)
        for start_y, end_y, side in [(0.24, 1.18, 1), (1.18, 2.26, -1)]:
            rod("End frame brace", (x, start_y, 0.3 * side), (x, end_y, -0.3 * side),
                0.018, "galvanized", 4)
    for y in (0.18, 0.83, 1.48, 2.14):
        for z in (-0.375, 0.375):
            box("Rolled load beam", (0, y, z), (1.43, 0.068, 0.055), "beam", bevel=0.004, segments=1)
            box("Load beam return", (0, y - 0.029, z), (1.43, 0.012, 0.065), "woodDark", bevel=0)
            for x in (-0.699, 0.699):
                box("Beam end plate", (x, y, z), (0.054, 0.1, 0.067), "galvanized", bevel=0.003, segments=1)
        for z in (-0.255, -0.085, 0.085, 0.255):
            box("Plywood deck strip", (0, y + 0.038, z), (1.41, 0.021, 0.166), "wood", bevel=0.003, segments=1)
    carton("Picked carton", (-0.32, 0.436, 0.02), (0.49, 0.414, 0.54))
    carton("Spare carton", (0.29, 0.398, -0.06), (0.45, 0.336, 0.52), "cardboardDark")
    carton("Returned stock", (0.34, 1.05, 0.037), (0.45, 0.344, 0.53))
    export("storage_rack")


def build_freight_lift():
    reset()
    # Door leaves face -Z into the loading bay. The portal fits in front of the rear wall.
    box("Recessed hoistway", (0, 1.28, 0.0), (2.43, 2.56, 0.085), "metalDark", bevel=0.012, segments=1)
    for side in (-1, 1):
        x = side * 0.525
        box("Steel sliding leaf", (x, 1.2, -0.047), (1.038, 2.32, 0.08), "metal", bevel=0.015)
        for i in range(18):
            y = 0.17 + i * 0.117
            box("Pressed reinforcement", (x, y, -0.099), (0.958, 0.022, 0.02), "galvanized", bevel=0.003, segments=1)
            box("Door slat seam", (x, y - 0.016, -0.089), (0.947, 0.009, 0.011), "metalDark", bevel=0)
        box("Center stile", (side * 0.04, 1.19, -0.128), (0.064, 2.304, 0.044), "metalDark", bevel=0.006, segments=1)
        box("Pull pocket", (side * 0.14, 1.02, -0.125), (0.09, 0.18, 0.028), "metalDark", bevel=0.009, segments=1)
        box("Pull pocket tab", (side * 0.14, 0.975, -0.151), (0.07, 0.017, 0.026), "galvanized", bevel=0.003, segments=1)
        box("Portal jamb", (side * 1.133, 1.27, -0.087), (0.166, 2.54, 0.2), "galvanized", bevel=0.012)
        box("Rubber jamb bumper", (side * 1.166, 0.51, -0.19), (0.112, 0.96, 0.063), "metalDark", bevel=0.007, segments=1)
        for i in range(5):
            stripe = box("Jamb warning stripe", (side * 1.166, 0.16 + i * 0.169, -0.224),
                         (0.095, 0.053, 0.004), "hazard", bevel=0)
            stripe.rotation_euler.y = side * 0.34
    box("Portal header", (0, 2.49, -0.082), (2.43, 0.176, 0.222), "galvanized", bevel=0.01)
    box("Header rail", (0, 2.385, -0.205), (2.2, 0.035, 0.032), "metalDark", bevel=0.003, segments=1)
    box("Landing sill", (0, 0.028, -0.214), (2.37, 0.056, 0.23), "galvanized", bevel=0.006, segments=1)
    for z in (-0.293, -0.254, -0.215, -0.176):
        box("Anti-slip sill groove", (0, 0.057, z), (2.23, 0.004, 0.009), "metalDark", bevel=0)
    box("Call station cabinet", (1.35, 1.18, -0.056), (0.16, 0.33, 0.15), "metalDark", bevel=0.006, segments=1)
    box("Call station face", (1.35, 1.18, -0.137), (0.127, 0.285, 0.018), "galvanized", bevel=0.003, segments=1)
    cylinder("Call button", (1.35, 1.147, -0.154), 0.026, 0.024, "hazard", axis="z", vertices=12)
    box("Status window", (1.35, 1.251, -0.155), (0.073, 0.035, 0.021), "metalDark", bevel=0.003, segments=1)
    rod("Call station conduit", (1.35, 1.34, -0.056), (1.35, 2.47, -0.056), 0.017, "metal", 8)
    export("freight_lift")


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


builders = {
    "drain": build_drain,
    "leak_pipe": build_leak_pipe,
    "pallet_stack": build_pallet_stack,
    "storage_rack": build_storage_rack,
    "freight_lift": build_freight_lift,
    "breaker_box": build_breaker_box,
    "barrel": build_barrel,
    "pallet_jack": build_pallet_jack,
}
selected = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
for name in selected or builders:
    builders[name]()
