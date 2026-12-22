"""Build detailed Level 0 furniture GLBs with background Blender.

Game metres: X width, Y up, Z front. Every model is centred on its footprint,
base at Y = 0, front toward +Z. Run through blender/furniture.sh.
"""
from pathlib import Path
import math
import sys
import bpy
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "artwork" / "level0" / "furniture"
OUT.mkdir(parents=True, exist_ok=True)

# name -> (sRGB hex, roughness, metallic)
PALETTE = {
    "wood": ("#7a5d3b", 0.72, 0.0),
    "woodLight": ("#92734c", 0.68, 0.0),
    "woodDark": ("#533e29", 0.78, 0.0),
    "fabric": ("#7a7258", 0.94, 0.0),
    "fabricDark": ("#5e5743", 0.96, 0.0),
    "fabricMoss": ("#407252", 0.94, 0.0),
    "fabricMossDark": ("#22412d", 0.96, 0.0),
    "glass": ("#162a24", 0.22, 0.1),
    "velvet": ("#4d2f52", 0.88, 0.0),
    "velvetDark": ("#352037", 0.91, 0.0),
    "cardboard": ("#8d7449", 0.95, 0.0),
    "cardboardDark": ("#735c39", 0.96, 0.0),
    "tape": ("#b59d6b", 0.8, 0.0),
    "paper": ("#d5caab", 0.9, 0.0),
    "metal": ("#414138", 0.55, 0.45),
    "metalDark": ("#292922", 0.62, 0.4),
    "plastic": ("#b6ab89", 0.58, 0.03),
    "plasticDark": ("#504c40", 0.7, 0.04),
    "screen": ("#111916", 0.16, 0.12),
    "brass": ("#9d8751", 0.4, 0.62),
    "rubber": ("#1e1d18", 0.95, 0.0),
    "ink": ("#2a241b", 0.86, 0.0),
    "leather": ("#4d3024", 0.76, 0.0),
    "ceramic": ("#cfc7ae", 0.52, 0.0),
    "coffee": ("#2b1e12", 0.42, 0.0),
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


def finish(obj, key, bevel=0.0, segments=2, smooth=True):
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
    if smooth:
        for poly in obj.data.polygons:
            poly.use_smooth = True
    return obj


def box(name, center, size, key, bevel=0.012, segments=2, yaw=0.0, tilt=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(*center))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (size[0], size[2], size[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler = (tilt, 0.0, yaw)
    cap = min(size[0], size[1], size[2]) * 0.46
    return finish(obj, key, min(bevel, cap), segments)


def cylinder(name, center, radius, depth, key, axis="y", vertices=16,
             bevel=0.004, top_radius=None, segments=2, yaw=0.0):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices,
        radius1=radius,
        radius2=radius if top_radius is None else top_radius,
        depth=depth,
        location=xyz(*center),
    )
    obj = bpy.context.object
    obj.name = name
    if axis == "x":
        obj.rotation_euler.y = math.pi / 2
    elif axis == "z":
        obj.rotation_euler.x = math.pi / 2
    elif yaw:
        obj.rotation_euler.z = yaw
    cap = min(radius * 2, depth) * 0.42
    return finish(obj, key, min(bevel, cap), segments)


def rod(name, a, b, radius, key, vertices=10, bevel=0.002):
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
    cap = min(radius * 2, delta.length) * 0.4
    return finish(obj, key, min(bevel, cap), 1)


def ball(name, center, size, key, segments=16, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings,
                                        radius=1, location=xyz(*center))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (size[0], size[2], size[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, key, 0.0, smooth=True)


def rotated_point(origin, yaw, local):
    c, s = math.cos(yaw), math.sin(yaw)
    return (
        origin[0] + local[0] * c + local[2] * s,
        origin[1] + local[1],
        origin[2] - local[0] * s + local[2] * c,
    )


def box_at(name, origin, yaw, local, size, key, bevel=0.01, segments=2, tilt=0.0):
    return box(name, rotated_point(origin, yaw, local), size, key, bevel, segments, yaw, tilt)


def cable(name, points, radius, key, vertices=8):
    for i in range(len(points) - 1):
        rod(f"{name} {i}", points[i], points[i + 1], radius, key, vertices, 0.0)
    for i in range(1, len(points) - 1):
        ball(f"{name} joint {i}", points[i], (radius * 1.12,) * 3, key, 8, 6)


def label_lines(name, center, face_z, width, yaw=0.0, rows=2, barcode=0):
    """Ink rows and optional barcode lying on a +Z-facing label."""
    origin = center
    row_gap = 0.015
    for i in range(rows):
        box_at(name, origin, yaw, (0, 0.007 - i * row_gap, face_z + 0.003),
               (width * (0.62 + 0.22 * ((i + 1) % 2)), 0.0035, 0.003),
               "ink", bevel=0.001)
    for i in range(barcode):
        x = (i - (barcode - 1) / 2) * (width * 0.78 / max(1, barcode - 1))
        box_at(name, origin, yaw, (x, -0.018, face_z + 0.003),
               (0.003 + 0.004 * (i % 3), 0.022, 0.003), "ink", bevel=0.001)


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
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    path = OUT / f"{name}.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(path), use_selection=True, export_format="GLB",
        export_apply=True, export_yup=True, export_animations=False,
        export_materials="EXPORT",
    )
    print(f"wrote {path.relative_to(ROOT)}: {tris} tris, {len(obj.data.vertices)} verts")


def build_chair():
    reset()
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * .22, sz * .22
            cylinder("Leg", (x, .21, z), .024, .42, "woodDark",
                     top_radius=.034, vertices=12, bevel=.003)
            cylinder("Leg collar low", (x, .045, z), .033, .025, "wood",
                     vertices=12, bevel=.004)
            cylinder("Leg collar high", (x, .385, z), .038, .028, "wood",
                     vertices=12, bevel=.004)
            ball("Floor glide", (x, .008, z), (.03, .008, .03), "rubber", 10, 6)
    for sz in (-1, 1):
        rod("Stretcher", (-.22, .14, sz * .22), (.22, .14, sz * .22), .012, "woodDark", 8)
        ball("Stretcher bead", (0, .14, sz * .22), (.019, .019, .019), "wood", 10, 6)
    for sx in (-1, 1):
        rod("Stretcher", (sx * .22, .14, -.22), (sx * .22, .14, .22), .012, "woodDark", 8)
        ball("Stretcher bead", (sx * .22, .14, 0), (.019, .019, .019), "wood", 10, 6)
    box("Seat frame", (0, .425, 0), (.56, .07, .56), "woodDark", bevel=.025, segments=3)
    box("Front apron", (0, .422, .262), (.48, .055, .018), "wood", bevel=.008)
    for sx in (-1, 1):
        box("Side apron", (sx * .262, .422, 0), (.018, .055, .48), "wood", bevel=.008)
    seat = box("Seat cushion", (0, .478, 0), (.51, .085, .51), "fabricMoss", bevel=.035, segments=3)
    box("Seat piping front", (0, .495, .252), (.53, .016, .016), "fabricMossDark", bevel=.006)
    box("Seat piping back", (0, .495, -.252), (.53, .016, .016), "fabricMossDark", bevel=.006)
    for sx in (-1, 1):
        box("Seat piping side", (sx * .252, .495, 0), (.016, .016, .53), "fabricMossDark", bevel=.006)
    for index in range(9):
        ball("Seat nail", (-.24 + index * .06, .402, .276), (.009, .009, .009),
             "brass", 8, 6)
    for sx in (-1, 1):
        for index in range(7):
            ball("Seat nail", (sx * .286, .402, -.21 + index * .07),
                 (.009, .009, .009), "brass", 8, 6)
    ball("Seat button", (0, .528, 0), (.015, .008, .015), "fabricMossDark", 10, 6)
    for sx in (-1, 1):
        cylinder("Back stile", (sx * .245, .86, -.245), .024, .86, "woodDark",
                 top_radius=.028, vertices=12, bevel=.003)
        ball("Top finial", (sx * .265, 1.345, -.245), (.032, .036, .032), "wood", 12, 8)
    box("Top rail", (0, 1.27, -.245), (.55, .13, .065), "wood", bevel=.025, segments=3)
    cylinder("Crest roll", (0, 1.335, -.245), .045, .5, "woodLight",
             axis="x", vertices=14, bevel=.012)
    box("Lower rail", (0, .67, -.245), (.5, .055, .055), "wood", bevel=.018)
    pad = box("Back cushion", (0, .97, -.205), (.44, .5, .06), "fabricMoss",
        bevel=.028, segments=3, tilt=-0.02)
    # Wrapped upholstery with shallow button pulls and a piped perimeter.
    for cushion in (seat, pad):
        bpy.context.view_layer.objects.active = cushion
        bpy.ops.object.modifier_apply(modifier="Soft edges")
        bpy.ops.object.modifier_apply(modifier="Weighted normals")
        modifier = cushion.modifiers.new("Upholstery", "SUBSURF")
        modifier.levels = modifier.render_levels = 1
    for sign in (-1, 1):
        rod("Back piping", (sign*.204, .745, -.187), (sign*.204, 1.195, -.187),
            .006, "fabricMossDark", 8, 0)
        rod("Side piping", (sign*.246, .493, -.244), (sign*.246, .493, .244),
            .006, "fabricMossDark", 8, 0)
    for bx in (-.11, .11):
        for by in (.88, 1.04):
            ball("Back tuft", (bx, by, -.171), (.018, .018, .009), "fabricMossDark", 10, 6)
            ball("Brass button", (bx, by, -.163), (.009, .009, .004), "brass", 8, 5)
    export("chair")


def build_sofa():
    reset()
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * .68, sz * .29
            ball("Bun foot", (x, .05, z), (.055, .05, .055), "woodDark", 12, 8)
            cylinder("Foot cup", (x, .115, z), .052, .025, "woodDark",
                     vertices=12, bevel=.004)
            cylinder("Foot pad", (x, .012, z), .034, .024, "rubber",
                     vertices=12, bevel=.003)
    box("Sofa base", (0, .29, 0), (1.68, .38, .78), "velvetDark", bevel=.06, segments=3)
    box("Seat cushion L", (-.41, .52, .02), (.77, .17, .64), "velvet", bevel=.055, segments=3)
    box("Seat cushion R", (.41, .52, .02), (.77, .17, .64), "velvet", bevel=.055, segments=3)
    for sx in (-1, 1):
        box("Seat piping", (sx * .41, .515, .342), (.75, .016, .016), "velvetDark", bevel=.006)
        box("Seat piping back", (sx * .41, .515, -.302), (.75, .016, .016),
            "velvetDark", bevel=.006)
    box("Base piping", (0, .235, .395), (1.42, .018, .018), "velvetDark", bevel=.007)
    box("Back frame", (0, .64, -.32), (1.7, .56, .18), "velvetDark", bevel=.05, segments=3)
    box("Back cushion L", (-.41, .69, -.225), (.75, .48, .17), "velvet",
        bevel=.05, segments=3, tilt=-0.03)
    box("Back cushion R", (.41, .69, -.225), (.75, .48, .17), "velvet",
        bevel=.05, segments=3, tilt=-0.03)
    for sx in (-1, 1):
        box("Arm", (sx * .79, .36, 0), (.14, .72, .8), "velvetDark", bevel=.045, segments=3)
        cylinder("Rolled arm", (sx * .79, .735, 0), .075, .78, "velvet",
                 axis="z", vertices=16, bevel=.012)
        box("Arm front trim", (sx * .79, .38, .405), (.11, .56, .018), "velvet", bevel=.008)
        for index in range(7):
            ball("Arm nail", (sx * .835, .17 + index * .075, .416),
                 (.011, .011, .011), "brass", 8, 6)
    for sx in (-1, 1):
        for bx in (-.18, 0, .18):
            for by in (.64, .77):
                ball("Tuft", (sx * .41 + bx, by, -.135), (.018, .018, .012),
                     "velvetDark", segments=10, rings=6)
    box("Throw pillow", (-.42, .735, -.07), (.38, .38, .13), "fabric",
        bevel=.05, segments=3, yaw=.16, tilt=-.22)
    ball("Pillow button", (-.43, .72, -.015), (.015, .015, .01), "fabricDark", 10, 6)
    export("sofa")


def tube_glass(center, width, height, key):
    """Convex tube face with rounded corners and a recessed perimeter."""
    vertices, faces = [], []
    steps = 12
    for row in range(steps + 1):
        v = 2 * row / steps - 1
        for col in range(steps + 1):
            u = 2 * col / steps - 1
            x = center[0] + width * .5 * u * (1 - .055 * v**8)
            y = center[1] + height * .5 * v * (1 - .08 * u**8)
            z = center[2] + .017 * (1 - u*u) * (1 - v*v)
            vertices.append(xyz(x, y, z))
            if row and col:
                i = len(vertices) - 1
                faces.append((i - steps - 2, i - steps - 1, i, i - 1))
    mesh = bpy.data.meshes.new("Convex glass")
    mesh.from_pydata(vertices, [], faces)
    obj = bpy.data.objects.new("Tube face", mesh)
    bpy.context.collection.objects.link(obj)
    finish(obj, key)


def desk_monitor():
    # Stand and stepped rear housing stay inside the existing desk collider.
    box("Swivel foot", (.31, .787, -.08), (.31, .034, .24), "plasticDark", .014)
    cylinder("Turntable", (.31, .827, -.08), .103, .054, "plastic", vertices=16)
    box("Tube shell", (.31, 1.036, -.115), (.435, .343, .26), "plastic", .035, 3)
    box("Rear cap", (.31, 1.04, -.246), (.304, .254, .044), "plasticDark", .018)
    box("Front casing", (.31, 1.04, .026), (.5, .38, .126), "plastic", .025, 3)
    box("Recess", (.31, 1.062, .087), (.439, .292, .022), "plasticDark", .01)
    tube_glass((.31, 1.062, .0985), .408, .265, "glass")
    for i in range(10):
        x = .175 + i * .03
        box("Top vent", (x, 1.208, -.135), (.012, .002, .119), "metalDark", 0)
    for side in (-1, 1):
        for j in range(6):
            box("Side vent", (.31 + side*.218, 1.075 + .014*j, -.131),
                (.003, .006, .129), "plasticDark", 0)
    for i in range(3):
        box("Adjustment key", (.378 + i*.034, .886, .093), (.025, .012, .011),
            "plasticDark", .003, 1)
    box("Switch", (.504, .886, .093), (.032, .023, .014), "metalDark", .005)
    box("Badge", (.151, .885, .09), (.087, .017, .004), "brass", .001)
    cable("Power lead", [(.21, .967, -.267), (.168, .815, -.297), (.105, .78, -.311),
          (-.032, .777, -.347), (-.04, .745, -.378), (-.056, .52, -.379),
          (-.02, .416, -.363), (.08, .365, -.317), (.53, .315, -.305)], .006, "rubber")
    box("Keyboard", (.25, .786, .204), (.437, .027, .147), "plastic", .009)
    for row in range(4):
        for col in range(13):
            if row == 0 and 4 <= col <= 8:
                continue
            box("Key", (.064 + col*.031, .804, .25-row*.031), (.027, .012, .025),
                "plasticDark" if col in (0, 12) else "paper", .002, 1)
    box("Space bar", (.25, .804, .25), (.15, .013, .025), "paper", .003, 1)


def build_table():
    reset()
    box("Top", (0, .74, 0), (1.24, .06, .74), "woodLight", bevel=.025, segments=3)
    for sz in (-1, 1):
        box("Top inlay", (0, .771, sz * .3), (1.08, .006, .02), "woodDark", bevel=.002)
    for sx in (-1, 1):
        box("Top inlay side", (sx * .49, .771, 0), (.02, .006, .58), "woodDark", bevel=.002)
    for sz in (-1, 1):
        box("Apron", (0, .66, sz * .27), (1.04, .1, .045), "woodDark", bevel=.015)
    for sx in (-1, 1):
        box("Apron side", (sx * .52, .66, 0), (.045, .1, .5), "woodDark", bevel=.015)
    box("Drawer face", (0, .655, .295), (.44, .075, .024), "wood", bevel=.01)
    box("Drawer inset", (0, .655, .308), (.36, .048, .008), "woodDark", bevel=.004)
    cylinder("Drawer knob", (0, .655, .332), .02, .035, "brass",
             axis="z", vertices=12, bevel=.004)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * .53, sz * .3
            cylinder("Leg", (x, .36, z), .026, .72, "wood",
                     vertices=4, yaw=math.pi / 4, top_radius=.044, bevel=.004)
            box("Leg block", (x, .675, z), (.085, .07, .085), "woodDark", bevel=.012)
            box("Leg foot", (x, .012, z), (.062, .024, .062), "woodDark", bevel=.008)
            cylinder("Leg collar", (x, .6, z), .046, .026, "woodDark",
                     vertices=12, bevel=.003)
    for sz in (-1, 1):
        box("Stretcher", (0, .16, sz * .3), (1.0, .04, .035), "woodDark", bevel=.01)
        ball("Stretcher knob", (0, .16, sz * .3), (.03, .026, .03), "wood", 10, 6)
    for sx in (-1, 1):
        box("Stretcher", (sx * .53, .18, 0), (.035, .04, .56), "woodDark", bevel=.01)
    box("Paper 1", (-.28, .775, .06), (.28, .006, .21), "paper", bevel=.002, yaw=.06)
    box("Paper 2", (-.26, .782, .07), (.27, .005, .2), "paper", bevel=.002, yaw=-.04)
    desk_monitor()
    box("Book back", (-.32, .774, -.194), (.22, .012, .192), "leather", bevel=.006, yaw=-.07)
    box("Book pages", (-.32, .787, -.194), (.195, .022, .17), "paper", bevel=.003, yaw=-.07)
    box("Book cover", (-.32, .803, -.194), (.22, .01, .192), "leather", bevel=.006, yaw=-.07)
    cylinder("Saucer", (-.079, .777, -.04), .065, .01, "ceramic",
             vertices=16, bevel=.003)
    cylinder("Mug body", (-.079, .825, -.04), .038, .085, "ceramic",
             vertices=16, bevel=.006)
    cylinder("Mug rim", (-.079, .869, -.04), .042, .012, "ceramic",
             vertices=16, bevel=.003)
    cylinder("Coffee", (-.079, .872, -.04), .033, .006, "coffee",
             vertices=16, bevel=.002)
    cable("Mug handle", [
        (-.041, .85, -.04), (-.004, .85, -.04), (.009, .825, -.04),
        (-.004, .80, -.04), (-.041, .80, -.04),
    ], .007, "ceramic", 8)
    rod("Pencil", (-.42, .783, .23), (-.13, .783, .17), .006, "wood", 8, 0)
    ball("Pencil ferrule", (-.42, .783, .23), (.009, .009, .009), "brass", 8, 6)
    rod("Pencil tip", (-.13, .783, .17), (-.11, .783, .166), .004, "ink", 8, 0)
    export("table")


def build_cabinet():
    reset()
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * .3, sz * .19
            box("Caster plate", (x, .055, z), (.075, .025, .075), "metalDark", bevel=.006)
            cylinder("Caster wheel", (x, .03, z), .028, .038, "rubber",
                     axis="x", vertices=12, bevel=.003)
    box("Base trim", (0, .085, 0), (.75, .05, .51), "metalDark", bevel=.012)
    box("Body", (0, .66, 0), (.74, 1.2, .5), "metal", bevel=.02, segments=2)
    box("Top cap", (0, 1.285, 0), (.78, .05, .54), "metalDark", bevel=.014)
    for index, y in enumerate((.32, .68, 1.04)):
        box(f"Drawer {index + 1}", (0, y, .264), (.65, .32, .036), "metalDark",
            bevel=.012, segments=2)
        box(f"Drawer inset {index + 1}", (0, y, .285), (.57, .24, .014), "metal",
            bevel=.008)
        rod(f"Handle {index + 1}", (-.17, y + .045, .33), (.17, y + .045, .33),
            .011, "brass", vertices=10)
        for sx in (-1, 1):
            cylinder("Handle post", (sx * .14, y + .045, .31), .01, .045, "brass",
                     axis="z", vertices=8, bevel=.002)
            cylinder("Handle rosette", (sx * .14, y + .045, .297), .018, .012, "brass",
                     axis="z", vertices=12, bevel=.003)
            ball("Handle cap", (sx * .17, y + .045, .33), (.014, .014, .014),
                 "brass", 10, 6)
        label = (.19, y + .1, .297)
        box(f"Label {index + 1}", label, (.12, .055, .006), "paper", bevel=.002)
        label_lines("Label ink", label, .003, .1, rows=2, barcode=5)
    cylinder("Lock", (.22, 1.12, .297), .018, .02, "brass",
             axis="z", vertices=12, bevel=.003)
    box("Keyhole", (.22, 1.12, .31), (.006, .018, .004), "ink", bevel=.001)
    for sx in (-1, 1):
        box("Side grip", (sx * .373, .82, 0), (.008, .05, .2), "metalDark", bevel=.004)
        rod("Side handle", (sx * .39, .82, -.1), (sx * .39, .82, .1), .011, "brass", 10)
        for sz in (-1, 1):
            cylinder("Side post", (sx * .38, .82, sz * .08), .009, .03, "brass",
                     axis="x", vertices=8, bevel=.002)
        for y in (1.12, 1.16, 1.2):
            box("Vent", (sx * .372, y, 0), (.008, .02, .26), "metalDark", bevel=.002)
    box("Top folder", (-.17, 1.322, -.02), (.34, .02, .26), "cardboard",
        bevel=.006, yaw=.04)
    box("Top papers", (-.15, 1.337, -.01), (.29, .012, .21), "paper",
        bevel=.003, yaw=-.04)
    box("Top envelope", (.16, 1.317, .04), (.23, .012, .17), "paper",
        bevel=.003, yaw=-.08)
    export("cabinet")


def build_dresser():
    reset()
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * .42, sz * .18
            ball("Bun foot", (x, .055, z), (.06, .055, .06), "woodDark", 12, 8)
            cylinder("Foot collar", (x, .108, z), .05, .025, "woodDark",
                     vertices=12, bevel=.004)
    box("Body", (0, .53, 0), (1.04, .86, .48), "wood", bevel=.022, segments=2)
    box("Top", (0, .97, 0), (1.12, .05, .54), "woodLight", bevel=.018, segments=3)
    box("Top trim", (0, .935, .252), (1.08, .032, .03), "woodDark", bevel=.008)
    for sx in (-1, 1):
        box("Side trim", (sx * .53, .935, 0), (.03, .032, .5), "woodDark", bevel=.008)
    for row, y in enumerate((.37, .7)):
        for col, x in enumerate((-.33, 0, .33)):
            box("Drawer", (x, y, .254), (.3, .255, .034), "woodLight", bevel=.014)
            box("Drawer panel", (x, y, .276), (.24, .195, .012), "wood", bevel=.008)
            for kx in (-.07, .07):
                cylinder("Knob plate", (x + kx, y, .288), .022, .009, "brass",
                         axis="z", vertices=12, bevel=.003)
                cylinder("Knob", (x + kx, y, .305), .015, .032, "brass",
                         axis="z", vertices=12, bevel=.004)
    box("Paper stack", (-.25, 1.0, .03), (.28, .016, .22), "paper", bevel=.003, yaw=.05)
    box("Loose sheet", (-.18, 1.026, .04), (.23, .004, .16), "paper",
        bevel=.001, yaw=.12)
    box("Manila folder", (-.23, 1.016, .02), (.31, .012, .24), "cardboard",
        bevel=.004, yaw=-.06)
    box("Small carton", (.27, 1.045, -.03), (.26, .1, .2), "cardboardDark",
        bevel=.015, yaw=.04)
    box("Carton tape", (.27, 1.097, -.03), (.055, .005, .205), "tape",
        bevel=.002, yaw=.04)
    box("Frame back", (.02, 1.085, -.052), (.16, .18, .01), "woodDark", bevel=.008)
    box("Photo", (.02, 1.085, -.038), (.13, .15, .006), "paper", bevel=.002)
    box("Portrait head", (.02, 1.106, -.032), (.036, .044, .004), "woodDark",
        bevel=.006, segments=3)
    box("Portrait body", (.02, 1.064, -.032), (.068, .04, .004), "woodDark",
        bevel=.006, segments=3)
    for sx in (-1, 1):
        box("Frame side", (.02 + sx * .069, 1.085, -.03), (.022, .18, .024),
            "woodDark", bevel=.008)
    for sy in (-1, 1):
        box("Frame rail", (.02, 1.085 + sy * .079, -.03), (.16, .022, .024),
            "woodDark", bevel=.008)
    export("dresser")


def build_crt():
    reset()
    box("Crate", (0, .22, 0), (.84, .44, .56), "cardboard", bevel=.02, segments=2)
    box("Crate front flap", (0, .447, .24), (.82, .014, .1), "cardboardDark", bevel=.005)
    box("Crate back flap", (0, .447, -.24), (.82, .014, .1), "cardboardDark", bevel=.005)
    box("Crate tape top", (0, .457, 0), (.09, .006, .57), "tape", bevel=.002)
    for sz in (-1, 1):
        box("Crate tape side", (0, .22, sz * .283), (.09, .44, .006), "tape", bevel=.002)
    for sx in (-1, 1):
        box("Crate handle rim", (sx * .421, .27, 0), (.01, .085, .215),
            "cardboardDark", bevel=.012)
        box("Crate handle hole", (sx * .425, .27, 0), (.008, .045, .16),
            "ink", bevel=.012)
    label = (.235, .19, .284)
    box("Label", label, (.17, .11, .006), "paper", bevel=.002)
    label_lines("Label ink", label, .003, .14, rows=2, barcode=5)
    box("TV body", (0, .69, -.05), (.68, .5, .36), "plastic", bevel=.045, segments=3)
    box("TV back", (0, .69, -.265), (.46, .34, .16), "plasticDark", bevel=.04, segments=3)
    box("Bezel", (0, .70, .145), (.74, .54, .08), "plastic", bevel=.025, segments=3)
    box("Screen frame", (0, .78, .192), (.5, .35, .03), "metalDark", bevel=.018)
    tube_glass((0, .78, .2075), .455, .306, "screen")
    for side in (-1, 1):
        for slot in range(10):
            box("Speaker grille", (side*.299, .665+slot*.025, .186),
                (.069, .008, .004), "metalDark", .001, 1)
    for tick in range(9):
        angle = math.radians(40 + tick*32)
        box("Dial marking", (.27+.05*math.cos(angle), .53+.05*math.sin(angle), .186),
            (.006, .006, .004), "ink", 0)
    box("Tuning pointer", (.27, .543, .237), (.004, .018, .003), "paper", 0)
    cylinder("Dial plate", (.27, .53, .188), .042, .012, "metalDark",
             axis="z", vertices=16, bevel=.003)
    cylinder("Dial", (.27, .53, .205), .032, .035, "plasticDark",
             axis="z", vertices=16, bevel=.004)
    cylinder("Dial cap", (.27, .53, .227), .023, .02, "metalDark",
             axis="z", vertices=12, bevel=.003)
    cylinder("Small knob", (.175, .53, .2), .018, .035, "plasticDark",
             axis="z", vertices=12, bevel=.003)
    box("Power button", (.315, .59, .188), (.03, .018, .008), "screen", bevel=.003)
    box("Badge", (-.12, .605, .187), (.12, .02, .006), "brass", bevel=.002)
    for index in range(5):
        box("Speaker slot", (-.12, .472 + index * .027, .186),
            (.22, .011, .006), "metalDark", bevel=.002)
    for x in (-.18, -.108, -.036, .036, .108, .18):
        box("Vent", (x, .943, -.05), (.05, .006, .24), "metalDark", bevel=.002)
    for name, base, mid, tip in (
        ("Antenna L", (-.12, .94, -.16), (-.24, 1.14, -.2), (-.34, 1.29, -.22)),
        ("Antenna R", (.12, .94, -.16), (.21, 1.09, -.14), (.29, 1.21, -.12)),
    ):
        rod(name + " base", base, mid, .011, "metalDark", 8)
        ball(name + " joint", mid, (.015, .015, .015), "metalDark", 8, 6)
        rod(name + " tip", mid, tip, .007, "metalDark", 8)
        ball(name + " cap", tip, (.012, .012, .012), "metalDark", 8, 6)
    cable("Power cable", [
        (.16, .52, -.3), (.26, .34, -.365), (.31, .06, -.35),
        (.39, .015, -.28), (.45, .015, -.12),
    ], .009, "rubber", 8)
    export("crt")


def build_boxes():
    reset()
    box("Bottom box", (0, .26, 0), (.66, .52, .56), "cardboard", bevel=.018)
    for sz in (-1, 1):
        box("Bottom flap", (0, .523, sz * .18), (.65, .008, .19),
            "cardboardDark", bevel=.003)
    box("Tape top", (0, .53, 0), (.08, .006, .57), "tape", bevel=.002)
    for sz in (-1, 1):
        box("Tape side", (0, .26, sz * .283), (.08, .52, .006), "tape", bevel=.002)
    for sx in (-1, 1):
        box("Handle rim", (sx * .331, .32, 0), (.01, .085, .18),
            "cardboardDark", bevel=.012)
        box("Handle hole", (sx * .335, .32, 0), (.008, .045, .13), "ink", bevel=.01)
    label = (-.18, .3, .284)
    box("Label", label, (.16, .1, .006), "paper", bevel=.002, yaw=.02)
    label_lines("Label ink", label, .003, .13, yaw=.02, rows=2, barcode=5)
    box("Stamp", (.14, .34, .284), (.09, .07, .005), "cardboardDark", bevel=.002)
    top_origin = (.04, 0, -.04)
    top_yaw = .05
    box("Top box", (.04, .71, -.04), (.52, .38, .44), "cardboardDark",
        bevel=.015, yaw=top_yaw)
    box_at("Top flap", top_origin, top_yaw, (0, .902, 0), (.48, .008, .19),
           "cardboard", bevel=.003)
    box_at("Top tape", top_origin, top_yaw, (0, .91, 0), (.07, .006, .45),
           "tape", bevel=.002)
    for sz in (-1, 1):
        box_at("Top tape side", top_origin, top_yaw, (0, .71, sz * .223),
               (.07, .38, .006), "tape", bevel=.002)
    top_label = rotated_point(top_origin, top_yaw, (-.12, .74, .224))
    box("Top label", top_label, (.14, .085, .006), "paper", bevel=.002, yaw=top_yaw)
    label_lines("Top label ink", top_label, .003, .11, yaw=top_yaw, rows=2, barcode=4)
    box("Top envelope", rotated_point(top_origin, top_yaw, (.14, .907, .06)),
        (.2, .012, .16), "paper", bevel=.003, yaw=top_yaw + .25)
    export("boxes")


def build_carton():
    reset()
    box("Carton", (0, .27, 0), (.68, .54, .54), "cardboard", bevel=.02, segments=2)
    for sx in (-1, 1):
        box("Top flap", (sx * .172, .545, 0), (.33, .012, .54),
            "cardboardDark", bevel=.004)
    box("Tape top", (0, .554, 0), (.085, .006, .55), "tape", bevel=.002)
    for sz in (-1, 1):
        box("Tape side", (0, .27, sz * .273), (.085, .54, .006), "tape", bevel=.002)
        box("Bottom fold", (0, .012, sz * .273), (.66, .014, .008),
            "cardboardDark", bevel=.002)
    for sx in (-1, 1):
        box("Handle rim", (sx * .341, .33, 0), (.01, .08, .17),
            "cardboardDark", bevel=.012)
        box("Handle hole", (sx * .345, .33, 0), (.008, .042, .125),
            "ink", bevel=.01)
    label = (.16, .32, .274)
    box("Label", label, (.18, .11, .006), "paper", bevel=.002, yaw=-.04)
    label_lines("Label ink", label, .003, .14, yaw=-.04, rows=2, barcode=5)
    box("Stamp", (-.18, .34, .274), (.1, .06, .005), "cardboardDark", bevel=.002)
    export("carton")


BUILDERS = (
    build_chair, build_sofa, build_table, build_cabinet,
    build_dresser, build_crt, build_boxes, build_carton,
)

if __name__ == "__main__":
    requested = set(sys.argv[sys.argv.index("--") + 1:]) if "--" in sys.argv else set()
    for builder in BUILDERS:
        if not requested or builder.__name__.removeprefix("build_") in requested:
            builder()

