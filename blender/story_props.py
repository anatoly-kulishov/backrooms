"""Build the two reusable Level 0 story props with Blender in background mode."""
from math import cos, sin, pi, tau
from pathlib import Path
import json
import os
import subprocess
import tempfile

import bpy
import bmesh

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

OUT = Path(__file__).resolve().parents[1] / "artwork-src/level0"
OUT.mkdir(exist_ok=True, parents=True)


def material(name, color, rough=.75, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = True
    inputs = m.node_tree.nodes.get('Principled BSDF').inputs
    inputs['Base Color'].default_value = (*color, 1)
    inputs['Roughness'].default_value = rough
    inputs['Metallic'].default_value = metal
    return m


def printed_stock(name, directory):
    m = material(name, (1,1,1))
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = nodes.get('Principled BSDF').inputs
    ink = nodes.new('ShaderNodeTexImage')
    ink.image = bpy.data.images.load(str(directory / f'{name}.png'))
    links.new(ink.outputs['Color'], bsdf['Base Color'])
    mr = nodes.new('ShaderNodeTexImage')
    mr.image = bpy.data.images.load(str(directory / f'{name}_mr.png'))
    mr.image.colorspace_settings.name = 'Non-Color'
    channels = nodes.new('ShaderNodeSeparateColor')
    links.new(mr.outputs['Color'],channels.inputs[0])
    links.new(channels.outputs['Green'],bsdf['Roughness'])
    links.new(channels.outputs['Blue'],bsdf['Metallic'])
    return m


def finish(obj, mat):
    obj.data.materials.append(mat)
    return obj


def box(mat, x, y, z, w, d, h, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
    obj = bpy.context.object
    obj.dimensions = w, d, h
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        edge = obj.modifiers.new("rolled edge", "BEVEL")
        edge.width, edge.segments = bevel, 2
        bpy.ops.object.modifier_apply(modifier=edge.name)
    return finish(obj, mat)


def cylinder(mat, x, y, z, radius, length, front=False, sides=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=length,
        location=(x, y, z), rotation=(pi/2 if front else 0, 0, 0))
    return finish(bpy.context.object, mat)


def shape(mat, vertices, faces):
    mesh = bpy.data.meshes.new(mat.name)
    mesh.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(mat.name, mesh)
    bpy.context.collection.objects.link(obj)
    return finish(obj, mat)


def export(name):
    bpy.ops.object.select_all(action='SELECT')
    bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.name = name
    obj.data.uv_layers.active_index = 0
    obj.data.uv_layers[0].active_render = True
    bpy.ops.export_scene.gltf(filepath=str(OUT / (name + '.glb')), export_format='GLB',
                              export_texcoords=True, export_animations=False, export_yup=True)
    bpy.ops.object.delete()


def die_cut(directory):
    outline = json.loads((directory / 'outline.json').read_text())
    points = [((x-256)*.0021, .058+(995-y)*.0021) for x,y in outline]
    n = len(points)
    # Both sides follow the same cut. Drive the UVs from the artwork, including
    # the outer cream registration margin. A darker core shows at grazing angles.
    front = printed_stock('greeter', directory)
    back = printed_stock('kraft', directory)
    card = shape(front, [(x,y,z) for y in (-.013,.003) for x,z in points],
                 [list(range(n)), list(range(n,2*n))] +
                 [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)])
    mesh = card.data
    mesh.materials.append(back)
    mesh.materials.append(edge)
    uv = mesh.uv_layers.new(name='UVMap')
    for face in mesh.polygons:
        face.material_index = 0 if face.normal.y < -.9 else 1 if face.normal.y > .9 else 2
        for loop in face.loop_indices:
            x,y = outline[mesh.loops[loop].vertex_index % n]
            uv.data[loop].uv = (x/512,1-y/1024)
    return back


def greeter(directory):
    board = die_cut(directory)
    box(edge,0,0,.025,.92,.416,.05,.009)
    box(steel,0,0,.055,.78,.073,.018,.004)
    box(edge,0,.17,.029,.16,.41,.035,.006)
    box(board,0,.175,.716,.118,.023,1.36,.005).rotation_euler.x=.224
    for z,y in ((1.38,.022),(.065,.326)):
        box(steel,0,y,z,.156,.036,.047,.005)
        for x in (-.056,.056):
            cylinder(black,x,y+.019,z,.007,.005,True,8)
    # Rear rails, slotted screws and the folded clamp across the shoes.
    for z in (.83,1.455):
        box(edge,0,.007,z,.58,.008,.036,.003)
        for x in (-.259,.259):
            cylinder(steel,x,.013,z,.009,.006,True,12)
            box(black,x,.016,z,.012,.001,.002)
    box(steel,0,-.018,.068,.708,.012,.028,.002)
    for x in (-.28,-.107,.107,.28):
        cylinder(black,x,-.025,.068,.006,.003,True,10)
    # Two-piece loudspeaker enclosure with a recessed driver and slotted grille.
    box(plastic,.563,-.114,.14,.208,.16,.27,.013)
    box(black,.57,-.195,.14,.192,.013,.252,.005)
    cylinder(steel,.57,-.203,.135,.083,.008,True,32)
    cylinder(black,.57,-.208,.135,.076,.008,True,32)
    for i in range(-6,7):
        box(plastic,.57,-.214,.135+i*.011,2*(.076**2-(i*.011)**2)**.5,.005,.005)
    for x in (.49,.65):
        for z in (.032,.245):
            cylinder(steel,x,-.203,z,.004,.006,True,8)
    cylinder(red,.622,-.206,.241,.009,.009,True,12)
    box(steel,.548,-.204,.241,.068,.004,.012)
    for i in range(5):
        box(black,.668,-.116,.162+i*.015,.002,.091,.005)
    for x in (.508,.634):
        box(black,x,-.115,.005,.027,.12,.01)
    curve = bpy.data.curves.new('Speaker cable', 'CURVE')
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution = '3D', .006, 1
    curve.resolution_u = 5
    line = curve.splines.new('BEZIER')
    points = [(.135,-.034,.06),(.17,-.125,.056),(.332,-.173,.056),
              (.376,-.092,.056),(.31,-.085,.06),(.352,-.143,.073),(.475,-.134,.09)]
    line.bezier_points.add(len(points)-1)
    for p, co in zip(line.bezier_points, points):
        p.co = co
        p.handle_left_type = p.handle_right_type = 'AUTO'
    wire = bpy.data.objects.new('Speaker cable',curve)
    bpy.context.collection.objects.link(wire)
    bpy.ops.object.select_all(action='DESELECT')
    wire.select_set(True)
    bpy.context.view_layer.objects.active = wire
    bpy.ops.object.convert(target='MESH')
    finish(wire,black)
    export('greeter')


def lathe(mat, rings, sides=32, wrap=False):
    # The UV seam faces the rear. Angle zero faces -Y in Blender, +Z in the game.
    vertices = [(r*sin(i*tau/sides-pi),-r*cos(i*tau/sides-pi),z)
                for z,r in rings for i in range(sides)]
    faces = [(j+i,j+(i+1)%sides,j+sides+(i+1)%sides,j+sides+i)
             for j in range(0,len(vertices)-sides,sides) for i in range(sides)]
    if not wrap:
        faces.extend([list(range(sides)),list(range(len(vertices)-sides,len(vertices)))])
    mesh = shape(mat,vertices,faces).data
    for face in mesh.polygons:
        face.use_smooth = len(face.vertices) == 4
    if wrap:
        uv = mesh.uv_layers.new(name='UVMap')
        for face in mesh.polygons:
            for loop in face.loop_indices:
                row,col = divmod(mesh.loops[loop].vertex_index,sides)
                u = 1 if col == 0 and face.index == sides-1 else col/sides
                uv.data[loop].uv = (u, row)
    return mesh


def almond(directory):
    # Bake the liquid tint and meniscus into the moulded glass. An opaque shell
    # avoids a transmission pass and sorting artefacts on small mobile screens.
    glass = material('Amber glaze',(1,1,1),.18)
    profile = [(0,.054),(.004,.064),(.01,.066),(.021,.066),(.025,.064),
               (.035,.064),(.04,.066),(.047,.066),(.05,.064),(.18,.064),
               (.183,.066),(.19,.066),(.194,.064),(.207,.063),(.212,.062),
               (.214,.0615),(.215,.0612),(.218,.0605),(.223,.058),(.231,.051),
               (.24,.034),(.246,.031),(.249,.031),(.25,.034),(.253,.034),(.255,.031),(.265,.031)]
    mesh = lathe(glass,profile)
    color = mesh.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT')
    node = glass.node_tree.nodes.new('ShaderNodeVertexColor')
    node.layer_name = 'Tint'
    glass.node_tree.links.new(node.outputs['Color'],glass.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
    for i in range(len(mesh.vertices)):
        z = profile[i//32][0]
        if z in (.004,.025,.05,.194,.212,.253):
            tint = (.09,.018,.005)
        elif z == .214:
            tint = (.78,.315,.048)
        elif z < .214:
            tint = (.37,.096,.012)
        else:
            tint = (.57,.248,.055)
        color.data[i].color = (*tint,1)
    lathe(printed_stock('almond',directory),[(.0575,.065),(.1745,.065)],wrap=True)
    # Rolled safety band, tamper bridges and knurled steel cap.
    lathe(red,[(.254,.034),(.255,.035),(.26,.035),(.261,.034)])
    for i in range(8):
        a = i*tau/8
        box(red,.033*cos(a),.033*sin(a),.262,.003,.005,.004).rotation_euler.z = a
    lathe(red,[(.263,.034),(.264,.035),(.284,.035),(.287,.033),(.288,.031)])
    for i in range(36):
        a = i*tau/36
        box(red,.035*cos(a),.035*sin(a),.274,.003,.002,.018).rotation_euler.z = a
    export('almond')


bpy.ops.wm.read_factory_settings(use_empty=True)
edge = material('Hardboard', (.18,.091,.038))
black = material('Rubber', (.008,.007,.006))
plastic = material('Graphite', (.034,.031,.026), .47)
steel = material('Galvanized strip', (.33,.29,.21), .42, .62)
red = material('Vermilion', (.55,.039,.012), .39, .16)
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run([os.environ.get('PYTHON','python3'), str(Path(__file__).with_name('story_print.py')), tmp], check=True)
    greeter(Path(tmp))
    almond(Path(tmp))
