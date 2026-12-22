"""Build the two reusable Level 0 story props with Blender in background mode."""
from math import cos, sin, pi, tau
from pathlib import Path
import bpy
import bmesh

OUT = Path(__file__).resolve().parents[1] / "public/artwork/level0"


def material(name, color, rough=.75, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    inputs = m.node_tree.nodes.get('Principled BSDF').inputs
    inputs['Base Color'].default_value = (*color, 1)
    inputs['Roughness'].default_value = rough
    inputs['Metallic'].default_value = metal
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
    bpy.ops.export_scene.gltf(filepath=str(OUT / (name + '.glb')), export_format='GLB',
                              export_texcoords=False, export_animations=False)
    bpy.ops.object.delete()


bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()
board = material('Kraft board', (.38,.245,.116))
edge = material('Hardboard', (.18,.091,.038))
black = material('Rubber', (.008,.007,.006))
plastic = material('Graphite', (.034,.031,.026), .47)
steel = material('Galvanized strip', (.33,.29,.21), .42, .62)
red = material('Vermilion', (.55,.039,.012), .39)

# Match the printed canvas in standee.ts. The rear easel reaches the floor.
side = [(.025,.058),(.35,.058),(.35,.163),(.31,.18),(.31,.77),
        (.355,.77),(.36,.6),(.495,.6),(.498,.77),(.517,.77),
        (.517,1.59),(.39,1.59),(.39,1.67),(.125,1.67)]
side += [(.235*cos(a),1.87+.273*sin(a)) for a in (-.83,-.57,-.3,0,.3,.57,.83,1.08,1.34)]
outline = side + [(-x,z) for x,z in reversed(side)] + [(-.025,.77),(.025,.77)]
n = len(outline)
shape(board, [(x,y,z) for y in (-.024,.012) for x,z in outline],
      [list(range(n)), list(range(n,2*n))] +
      [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)])
box(edge,0,0,.025,.92,.416,.05,.009)
box(steel,0,0,.055,.78,.073,.018,.004)
box(edge,0,.17,.029,.16,.41,.035,.006)
box(board,0,.174,.716,.118,.027,1.36,.006).rotation_euler.x=.231
for z,y in ((1.38,.022),(.065,.326)):
    box(steel,0,y,z,.156,.036,.047,.005)
    for x in (-.056,.056):
        cylinder(black,x,y+.019,z,.007,.005,True,8)
for z in (.82,1.52):
    box(edge,0,.013,z,.76,.004,.03)
# Two-piece loudspeaker enclosure with a recessed driver and slotted grille.
box(plastic,.57,-.114,.14,.208,.16,.27,.013)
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

# Spun amber flask, rolled base, neck seal and fluted cap.
glass = material('Amber glaze', (.32,.106,.019), .2)
cream = material('Linen stock', (.81,.716,.48))
ink = material('Evergreen', (.015,.078,.046))
profile = [(0,.054),(.004,.064),(.01,.066),(.021,.066),(.025,.064),
           (.035,.064),(.04,.066),(.047,.066),(.05,.064),(.18,.064),
           (.183,.066),(.19,.066),(.194,.064),(.207,.063),(.221,.059),
           (.231,.051),(.24,.034),(.246,.031),(.265,.031)]
n = 32
vertices = [(r*cos(i*tau/n),r*sin(i*tau/n),z) for z,r in profile for i in range(n)]
faces = [(j+i,j+(i+1)%n,j+n+(i+1)%n,j+n+i)
         for j in range(0,len(vertices)-n,n) for i in range(n)]
body = shape(glass,vertices,faces+[list(range(n)),list(range(len(vertices)-n,len(vertices)))])
for face in body.data.polygons:
    face.use_smooth = len(face.vertices)==4
cylinder(cream,0,0,.116,.065,.117,sides=32)
for z in (.066,.166):
    cylinder(ink,0,0,z,.0655,.006,sides=32)
cylinder(red,0,0,.258,.035,.009)
cylinder(red,0,0,.276,.035,.024)
for i in range(28):
    a = i*tau/28
    box(red,.035*cos(a),.035*sin(a),.276,.003,.002,.021).rotation_euler.z=a
for word,size,z in [('ALMOND',.022,.127),('W A T E R',.014,.101)]:
    bpy.ops.object.text_add()
    obj = bpy.context.object
    obj.data.body, obj.data.size = word,size
    obj.data.align_x, obj.data.align_y = 'CENTER','CENTER'
    obj.data.resolution_u = 2
    bpy.ops.object.convert(target='MESH')
    for v in obj.data.vertices:
        x,y,_ = v.co
        v.co = (.067*sin(x/.067),-.067*cos(x/.067),z+y)
    finish(obj,ink)
export('almond')
