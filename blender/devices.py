"""Start-room radio and CRT. Run Blender -b --factory-startup --python-exit-code 1
--python blender/devices.py, then python3 scripts/optimize-models.py --devices.
Requires python3 with Pillow on PATH. Game axes are X right, Y up, Z forward.
"""
from pathlib import Path
import math
import subprocess
import sys
import tempfile
import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from level0_furniture import ROOT, box, cylinder, rod, ball, tube_glass, reset, material, xyz
from device_textures import TILES

OUT = ROOT / 'artwork-src' / 'level0' / 'devices'


def atlas(name, folder):
    subprocess.run(['python3', Path(__file__).with_name('device_textures.py'), name, folder], check=True)
    mat = bpy.data.materials.new(name + ' case')
    mat.use_nodes = True
    mat.use_backface_culling = True
    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')

    def texture(suffix):
        node = nodes.new('ShaderNodeTexImage')
        node.image = bpy.data.images.load(str(folder / (name + suffix + '.png')))
        if suffix:
            node.image.colorspace_settings.name = 'Non-Color'
        return node.outputs['Color']

    link(texture(''), shader.inputs['Base Color'])
    split = nodes.new('ShaderNodeSeparateColor')
    link(texture('-mr'), split.inputs[0])
    link(split.outputs['Green'], shader.inputs['Roughness'])
    link(split.outputs['Blue'], shader.inputs['Metallic'])
    return mat


def unwrap(obj, name):
    """Box projection per part after bevels, including padding against mip bleed."""
    mesh = obj.data
    uv = mesh.uv_layers.active or mesh.uv_layers.new()
    if name in ('outlet', 'switch'):
        # Front project the original wall-plate art across the raised parts.
        width, height = (.12, .17) if name == 'outlet' else (.09, .15)
        for loop in mesh.loops:
            p = obj.matrix_world @ mesh.vertices[loop.vertex_index].co
            uv.data[loop.index].uv = (.5 + p.x / width, .5 + p.z / height)
        return
    key = obj.active_material.name
    live = key == 'screen'
    x, y, w, h = (0, 0, 1024, 1024) if live else TILES[key][:4]
    pad = 0 if live else 8
    low, high = obj.bound_box[0], obj.bound_box[6]
    for face in mesh.polygons:
        side = max(range(3), key=lambda i: abs(face.normal[i]))
        a, b = ((1, 2), (0, 2), (0, 1))[side]
        for j in face.loop_indices:
            p = mesh.vertices[mesh.loops[j].vertex_index].co
            u = (p[a] - low[a]) / max(high[a] - low[a], .00001)
            v = (p[b] - low[b]) / max(high[b] - low[b], .00001)
            uv.data[j].uv = ((x + pad + u * (w - 2*pad)) / 1024,
                             1 - (y + pad + (1-v) * (h - 2*pad)) / 1024)


def export(name, folder):
    body = atlas(name, folder)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.convert(target='MESH')
    for obj in bpy.context.selected_objects:
        unwrap(obj, name)
        if obj.active_material.name != 'screen':
            obj.active_material = body
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / (name + '.glb')), export_format='GLB', export_yup=True,
        export_animations=False, export_texcoords=True, export_materials='EXPORT',
    )
    print(name, sum(len(p.vertices)-2 for p in obj.data.polygons), 'triangles')


def power_cord(x, start, edge):
    # Transform the upper socket of the duplex plate into the rotated crate frame.
    angle = math.atan2(-x, 1.55)
    dx = math.copysign(.48, x)
    c, s = math.cos(angle), math.sin(angle)
    def plug(z):
        return (dx*c - z*s, .446, dx*s + z*c)

    box('Plug', plug(-.95), (.046, .044, .058), 'rubber', .008, yaw=-angle)
    rod('Strain relief', plug(-.93), plug(-.893), .012, 'rubber')
    px, _, pz = plug(-.893)
    path = [start, (start[0], .49, -edge), (start[0], .45, -edge-.045),
            (start[0], .1, -edge-.10), (start[0]*1.4, .009, -edge-.18),
            (px*.72, .009, pz+.24), (px, .06, pz+.13), (px, .37, pz+.065),
            (px, .446, pz)]
    curve = bpy.data.curves.new('Mains lead', 'CURVE')
    curve.dimensions = '3D'
    curve.resolution_u = 4
    curve.bevel_depth = .006
    curve.bevel_resolution = 1
    spline = curve.splines.new('BEZIER')
    spline.bezier_points.add(len(path)-1)
    for point, position in zip(spline.bezier_points, path):
        point.co = xyz(*position)
        point.handle_left_type = point.handle_right_type = 'AUTO'
    # Keep the slack on the carpet. Automatic handles dip under the floor.
    for i in (4, 5):
        point = spline.bezier_points[i]
        tangent = (xyz(*path[i+1]) - xyz(*path[i-1])) * .15
        tangent.z = 0
        point.handle_left_type = point.handle_right_type = 'FREE'
        point.handle_left = point.co - tangent
        point.handle_right = point.co + tangent
    obj = bpy.data.objects.new('Power cord', curve)
    bpy.context.collection.objects.link(obj)
    curve.materials.append(material('rubber'))


def knob(x, y, z, r):
    for offset, size, depth, key in [
        (0, 1.38, .006, 'metalDark'), (.011, 1, .022, 'rubber'),
        (.023, .88, .006, 'metal'), (.026, .69, .004, 'plasticDark'),
    ]:
        cylinder('Dial', (x, y, z+offset), r*size, depth, key, 'z', 24, .0015, segments=1)
    box('Index', (x, y+r*.59, z+.028), (.003, r*.56, .002), 'metal', 0)


def radio():
    box('Pine chest', (0, .24, 0), (.69, .47, .49), 'wood', .008)
    for side in (-1, 1):
        for i in range(1, 4):
            box('Board seam', (0, i*.12, side*.245), (.64, .004, .002), 'woodDark', 0)
        for y in (.043, .437):
            box('Rail', (0, y, side*.248), (.72, .086, .024), 'woodDark', .004, 1)
            box('Rail', (side*.348, y, 0), (.024, .086, .49), 'woodDark', .004, 1)
        for end in (-1, 1):
            box('Upright', (side*.316, .24, end*.248), (.079, .31, .024), 'woodDark', .003, 1)
            for y in (.045, .436):
                cylinder('Nail', (side*.316, y, end*.261), .009, .004, 'metal', 'z', 8, 0)
            cylinder('Rubber foot', (side*.154, .491, end*.069), .017, .024, 'rubber', vertices=10)
        box('Grip', (side*.346, .29, 0), (.005, .044, .166), 'rubber', .002)
    box('Consignment slip', (.087, .245, .247), (.246, .164, .003), 'paper', .001)
    box('Body', (0, .605, -.009), (.425, .215, .185), 'plastic', .024, 3)
    box('Front trim', (0, .605, .084), (.416, .209, .029), 'metal', .013)
    box('Fascia', (0, .605, .096), (.407, .199, .018), 'plasticDark', .008)
    for side in (-1, 1):
        box('Handle bracket', (side*.135, .737, -.009), (.019, .067, .029), 'metal', .005)
        for y in (.524, .685):
            cylinder('Fastener', (side*.185, y, .106), .0035, .003, 'metal', 'z', 8, 0)
    box('Handle', (0, .769, -.009), (.29, .022, .033), 'rubber', .008)
    for radius, z, key in [(.087, .106, 'brass'), (.082, .11, 'rubber'), (.078, .113, 'fabricDark')]:
        cylinder('Speaker', (-.096, .606, z), radius, .006, key, 'z', 36, .001, segments=1)
    for i in range(-5, 6):
        width = 2 * math.sqrt(.078**2 - (i*.013)**2)
        box('Louvre', (-.096, .606+i*.013, .118), (width, .004, .007), 'metal', .001, 1)
    box('Dial trim', (.08, .64, .111), (.151, .058, .015), 'brass', .005)
    box('Frequency scale', (.08, .64, .119), (.141, .045, .003), 'glass', .001)
    cylinder('LED seat', (.175, .64, .11), .013, .014, 'rubber', 'z', 12)
    ball('Pilot lamp', (.175, .64, .117), (.009, .009, .008), 'screen', 12, 6)
    knob(.15, .562, .109, .032)
    knob(.071, .563, .109, .021)
    box('Badge', (.019, .563, .108), (.038, .023, .005), 'ink', .001)
    for i in range(5):
        box('Preset key', (-.078 + .039*i, .716, .049), (.034, .012, .023),
            'brass' if i == 0 else 'plasticDark', .002, 1)
    cylinder('Aerial pivot', (.173, .72, -.057), .015, .034, 'metal', vertices=12)
    mid, tip = (.228, .949, -.079), (.276, 1.15, -.099)
    rod('Aerial lower', (.173, .724, -.057), mid, .006, 'metal', 8)
    rod('Aerial upper', mid, tip, .0035, 'metal', 8)
    ball('Cap', tip, (.008, .008, .008), 'metal', 8, 4)
    power_cord(-1.9, (.107, .564, -.095), .269)


def crt():
    box('Carton', (0, .24, 0), (.798, .478, .577), 'wood', .012)
    for side in (-1, 1):
        box('Flap', (0, .478, side*.145), (.788, .004, .284), 'woodDark', .002)
        box('Tape', (0, .24, side*.289), (.106, .474, .004), 'tape', .001)
        box('Handle', (side*.399, .28, 0), (.004, .043, .17), 'rubber', .002)
        for end in (-1, 1):
            box('Foot', (side*.248, .495, end*.131), (.07, .029, .072), 'rubber', .005, 1)
    box('Sealing strip', (0, .48, 0), (.106, .002, .58), 'tape', 0)
    box('Consignment slip', (-.215, .238, .29), (.246, .164, .003), 'paper', .001)
    box('Shell', (0, .775, -.019), (.666, .54, .38), 'plastic', .035, 3)
    box('Back', (0, .784, -.22), (.45, .343, .181), 'plasticDark', .048, 3)
    box('Trim seam', (0, .775, .124), (.676, .543, .021), 'plasticDark', .01)
    box('Fascia', (0, .775, .158), (.696, .554, .062), 'plastic', .022, 3)
    box('Bezel', (0, .851, .191), (.513, .386, .032), 'plasticDark', .016, 3)
    box('Seal', (0, .851, .206), (.465, .351, .012), 'rubber', .006)
    tube_glass((0, .851, .215), .447, .329, 'screen')
    for side in (-1, 1):
        box('Speaker', (side*.295, .847, .19), (.055, .315, .005), 'fabricDark', .002)
        for i in range(-8, 9):
            box('Louvre', (side*.295, .847+i*.018, .195), (.057, .006, .009), 'plastic', .001, 1)
        for i in range(9):
            box('Vent', (side*(.053+i*.026), 1.045, -.035), (.012, .002, .212), 'rubber', 0)
    box('Control inset', (0, .584, .189), (.65, .115, .018), 'plasticDark', .008)
    box('Badge', (-.238, .584, .2), (.123, .064, .006), 'ink', .002)
    for i in range(6):
        box('Key', (-.132+i*.035, .589, .203), (.029, .029, .017),
            'brass' if i == 0 else 'metal', .003, 1)
    knob(.143, .584, .202, .032)
    knob(.254, .584, .202, .036)
    for side in (-1, 1):
        base, mid = (side*.084, 1.05, -.126), (side*.175, 1.194, -.143)
        tip = (side*.29, 1.36 if side < 0 else 1.296, -.165)
        ball('Pivot', base, (.023, .02, .023), 'plasticDark', 10, 5)
        rod('Aerial lower', base, mid, .007, 'metal', 8)
        rod('Aerial upper', mid, tip, .004, 'metal', 8)
        ball('Cap', tip, (.009, .009, .009), 'rubber', 8, 4)
    power_cord(1.85, (-.149, .652, -.3), .316)


def stockroom_cabinet():
    box('Plinth', (0, .057, 0), (1.49, .086, .526), 'rubber', .006)
    box('Case', (0, .43, -.01), (1.56, .698, .584), 'plasticDark', .012)
    box('Counter edge', (0, .793, 0), (1.64, .036, .64), 'woodDark', .009)
    box('Counter', (0, .815, 0), (1.64, .015, .64), 'wood', .006)
    for sign in (-1, 1):
        x = sign*.383
        for side in (-1, 1):
            cylinder('Glide', (sign*.71, .019, side*.24), .031, .038, 'rubber', vertices=10)
        box('Door', (x, .433, .294), (.752, .657, .029), 'plastic', .009)
        for y in (.212, .651):
            cylinder('Hinge', (sign*.76, y, .306), .009, .083, 'metal', vertices=10)
        for i in range(5):
            y = .173 + i*.027
            box('Louvre recess', (x, y, .31), (.353, .013, .005), 'rubber', .002, 1)
            box('Louvre hood', (x, y+.005, .316), (.357, .01, .012), 'plastic', .003, 1, tilt=.36)
        box('Card frame', (x, .63, .312), (.174, .068, .009), 'metal', .003)
        box('Card', (x, .63, .318), (.157, .052, .004), 'paper', .001)
        for y in (.403, .557):
            rod('Standoff', (sign*.087, y, .308), (sign*.087, y, .354), .01, 'metal')
        cylinder('Grip', (sign*.087, .48, .354), .012, .18, 'metal', vertices=12)
    cylinder('Lock', (.044, .628, .312), .018, .013, 'metal', 'z')
    box('Keyhole', (.044, .628, .32), (.004, .018, .003), 'rubber', 0)


def outlet():
    box('Plate', (0, 0, -.013), (.109, .161, .016), 'plastic', .006)
    for sign in (-1, 1):
        y = sign*.0255
        box('Socket', (0, y, -.004), (.058, .049, .01), 'plastic', .005)
        cylinder('Screw', (0, sign*.0673, -.005), .0038, .002, 'metal', 'z', 12, .0005)


def switch():
    box('Plate', (0, 0, -.013), (.081, .142, .016), 'plastic', .005)
    box('Rocker', (0, -.002, 0), (.027, .05, .016), 'plastic', .003, tilt=.17)
    for sign in (-1, 1):
        cylinder('Screw', (0, sign*.0595, -.005), .0036, .002, 'metal', 'z', 12, .0005)


def vhs():
    # Label and spine face the approach from the south. The reels sit
    # below the rim so they remain legible without an extra alpha pass.
    box('Shell', (0, .009, 0), (.317, .018, .17), 'plasticDark', .003)
    box('Spine', (0, .014, -.069), (.316, .028, .031), 'plastic', .002)
    box('Spine label', (0, .014, -.0848), (.123, .02, .0008), 'glass', .0003, yaw=math.pi)
    box('Guard', (0, .014, .069), (.316, .028, .032), 'plastic', .002)
    box('Thumb grip', (0, .024, 0), (.126, .008, .108), 'plastic', .002)
    box('Label recess', (0, .028, 0), (.116, .0006, .078), 'rubber', .0002)
    box('Log label', (0, .0284, 0), (.108, .0005, .072), 'paper', .0002, yaw=math.pi-.018)
    for side in (-1, 1):
        x = side*.101
        box('End cap', (side*.149, .022, 0), (.018, .012, .109), 'plastic', .002)
        for i in range(-8, 9):
            box('Grip', (side*.149, .028, i*.005), (.014, .001, .0014), 'plasticDark', 0)
        for end in (-1, 1):
            box('Window lip', (x, .022, end*.044), (.079, .012, .02), 'plastic', .002)
            cylinder('Screw', (side*.146, .028, end*.07), .003, .001, 'metal', vertices=8, bevel=0)
            box('Slot', (side*.146, .0285, end*.07), (.005, .0004, .0008), 'rubber', 0, yaw=.6)
        box('Window well', (x, .019, 0), (.077, .003, .071), 'rubber', .001)
        for radius, y, key in [
            (.034, .021, 'brass'), (.032 if side < 0 else .024, .022, 'rubber'),
            (.019, .023, 'brass'), (.013, .024, 'plasticDark'), (.009, .025, 'brass'),
        ]:
            cylinder('Reel', (x, y, 0), radius, .0015, key, vertices=28, bevel=.0003, segments=1)
        for i in range(6):
            a = i * math.pi / 3 + side*.2
            cylinder('Hub perforation', (x+.016*math.cos(a), .0238, .016*math.sin(a)),
                     .0023, .0005, 'plasticDark', vertices=8, bevel=0)


OUT.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as work:
    for build in (radio, crt, stockroom_cabinet, outlet, switch, vhs):
        reset()
        build()
        export(build.__name__, Path(work))
