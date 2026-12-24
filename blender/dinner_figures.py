"""Build the seated Level 0 dinner figures from Microsoft Rocketbox avatars.

Source: Microsoft Rocketbox Avatar Library (MIT License), together with the
sit_table idle animations from the same repository. Inputs are downloaded into
a local cache on first run; source GLBs are written to artwork-src/level0/models.
"""
import os
import subprocess
import sys
import urllib.request
from pathlib import Path

import bmesh
import bpy

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'artwork-src' / 'level0' / 'models'
CACHE = Path(os.environ.get('DINNER_CACHE', ROOT / '.cache' / 'rocketbox'))
BASE = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master'

FIGURES = [
    {
        'out': 'dinner_suit.glb',
        'avatar': 'Male_Adult_03',
        'prefix': 'm004',
        'anim': 'm_sit_table_idle_neutral_01',
        'frame': 200,
    },
    {
        'out': 'dinner_knit.glb',
        'avatar': 'Male_Adult_02',
        'prefix': 'm003',
        'anim': 'm_sit_table_gestic_thoughtful',
        'frame': 240,
    },
    {
        'out': 'dinner_dress.glb',
        'avatar': 'Female_Adult_02',
        'prefix': 'f002',
        'anim': 'f_sit_table_idle_look_around',
        'frame': 240,
    },
]
HEADS = [
    {
        'out': 'dinner_head.glb',
        'avatar': 'Male_Adult_03',
        'prefix': 'm004',
        'anim': None,
        'cut_z': 1.52,
    },
]
TEXTURES = ['body_color', 'head_color', 'opacity_color', 'body_normal', 'head_normal']


def fetch(url: str, dest: Path):
    if dest.exists() and dest.stat().st_size > 0:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    print('download', url)
    urllib.request.urlretrieve(url, dest)


def source_paths(cfg):
    folder = cfg['avatar']
    prefix = cfg['prefix']
    avatar = CACHE / f'{folder}.fbx'
    fetch(f'{BASE}/Assets/Avatars/Adults/{folder}/Export/{folder}.fbx', avatar)
    anim = None
    if cfg.get('anim'):
        anim = CACHE / f"{cfg['anim']}.max.fbx"
        fetch(f'{BASE}/Assets/Animations/all_animations_max_motextr_static/{cfg["anim"]}.max.fbx', anim)
    textures = {}
    for part in TEXTURES:
        tga = CACHE / f'{prefix}_{part}.tga'
        fetch(f'{BASE}/Assets/Avatars/Adults/{folder}/Textures/{prefix}_{part}.tga', tga)
        png = CACHE / f'{prefix}_{part}.png'
        if not png.exists():
            mode = 'RGBA' if 'opacity' in part else 'RGB'
            subprocess.run([
                'python3', '-c',
                'from PIL import Image; import sys; '
                f'im=Image.open(sys.argv[1]).convert("{mode}"); '
                'im.thumbnail((1024,1024), Image.LANCZOS); im.save(sys.argv[2])',
                str(tga), str(png),
            ], check=True)
        textures[part] = png
    return avatar, anim, textures


def material(name, color_png, normal_png=None, alpha=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = 0.78
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(str(color_png))
    links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    if normal_png and Path(normal_png).exists():
        ntex = nodes.new('ShaderNodeTexImage')
        ntex.image = bpy.data.images.load(str(normal_png))
        nm = nodes.new('ShaderNodeNormalMap')
        links.new(ntex.outputs['Color'], nm.inputs['Color'])
        links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    if alpha:
        links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
        for attr, value in (('surface_render_method', 'DITHERED'), ('blend_method', 'HASHED')):
            try:
                setattr(mat, attr, value)
            except Exception:
                pass
    return mat


def plain_material(name, rgba):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = rgba
    bsdf.inputs['Roughness'].default_value = 0.72
    return mat


def assign_avatar_materials(baked_mesh, textures, keep_slots=0):
    body = material('body', textures['body_color'], textures['body_normal'])
    head = material('head', textures['head_color'], textures['head_normal'])
    opacity = material('opacity', textures['opacity_color'], alpha=True)
    buckets = {'body': body, 'head': head, 'opacity': opacity}
    for index, old in enumerate(list(baked_mesh.materials)[:keep_slots]):
        name = old.name.lower() if old else ''
        baked_mesh.materials[index] = (
            buckets['head'] if 'head' in name else buckets['opacity'] if 'opacity' in name else body
        )
    return buckets


def bake_rest_mesh():
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh_obj = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
    evaluated = mesh_obj.evaluated_get(depsgraph)
    baked_mesh = bpy.data.meshes.new_from_object(
        evaluated,
        preserve_all_data_layers=True,
        depsgraph=depsgraph,
    )
    baked_mesh.transform(mesh_obj.matrix_world)
    return baked_mesh


def export_object(result, mesh, out_name):
    scene = bpy.context.scene
    scene.collection.objects.link(result)
    for obj in list(scene.objects):
        if obj is not result:
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.ops.object.select_all(action='DESELECT')
    result.select_set(True)
    bpy.context.view_layer.objects.active = result
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / out_name
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
    )
    print('wrote', path, 'verts', len(mesh.vertices), 'polys', len(mesh.polygons))


def build_head(cfg):
    avatar_fbx, _, textures = source_paths(cfg)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(avatar_fbx))
    baked_mesh = bake_rest_mesh()

    original_slots = len(baked_mesh.materials)
    baked_mesh.materials.append(plain_material('neck_cut', (0.2, 0.045, 0.035, 1.0)))
    cut_index = original_slots
    bm = bmesh.new()
    bm.from_mesh(baked_mesh)
    geometry = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(
        bm,
        geom=geometry,
        dist=0.0001,
        plane_co=(0.0, 0.0, cfg['cut_z']),
        plane_no=(0.0, 0.0, 1.0),
        clear_inner=True,
    )
    boundary = [edge for edge in bm.edges if edge.is_boundary]
    if boundary:
        capped = bmesh.ops.holes_fill(bm, edges=boundary, sides=0)
        for face in capped.get('faces', []):
            face.material_index = cut_index
            face.smooth = False
    bm.to_mesh(baked_mesh)
    bm.free()

    # Bottom-centre the severed neck so the fridge plate can seat it directly.
    min_z = min(v.co.z for v in baked_mesh.vertices)
    bottom = [v for v in baked_mesh.vertices if v.co.z <= min_z + 0.035]
    cx = (min(v.co.x for v in bottom) + max(v.co.x for v in bottom)) / 2
    cy = (min(v.co.y for v in bottom) + max(v.co.y for v in bottom)) / 2
    for vert in baked_mesh.vertices:
        vert.co.x -= cx
        vert.co.y -= cy
        vert.co.z -= min_z
    baked_mesh.update()
    assign_avatar_materials(baked_mesh, textures, keep_slots=original_slots)

    result = bpy.data.objects.new('DinnerHead', baked_mesh)
    export_object(result, baked_mesh, cfg['out'])


def build(cfg):
    avatar_fbx, anim_fbx, textures = source_paths(cfg)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(avatar_fbx))
    avatar = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE'][0]
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.fbx(filepath=str(anim_fbx))
    anim_arm = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE' and o not in before][0]
    scene = bpy.context.scene
    scene.frame_set(cfg['frame'])
    bpy.context.view_layer.update()

    def depth(bone):
        value = 0
        while bone.parent:
            value += 1
            bone = bone.parent
        return value

    # The Rocketbox animation armature carries the seated rest pose and subtle
    # idle offsets. Copy posed world matrices onto the avatar skeleton.
    posed = [bone for bone in avatar.pose.bones if bone.name in anim_arm.pose.bones]
    posed.sort(key=depth)
    inverse_avatar = avatar.matrix_world.inverted()
    anim_world = anim_arm.matrix_world
    for bone in posed:
        source = anim_arm.pose.bones[bone.name]
        bone.matrix = inverse_avatar @ (anim_world @ source.matrix)
        bpy.context.view_layer.update()

    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh_obj = meshes[0]
    evaluated = mesh_obj.evaluated_get(depsgraph)
    baked_mesh = bpy.data.meshes.new_from_object(
        evaluated,
        preserve_all_data_layers=True,
        depsgraph=depsgraph,
    )
    baked_mesh.transform(mesh_obj.matrix_world)
    # Rest the feet on the floor; the pelvis already sits on the chair origin.
    min_z = min(v.co.z for v in baked_mesh.vertices)
    for vert in baked_mesh.vertices:
        vert.co.z -= min_z
    baked_mesh.update()

    body = material('body', textures['body_color'], textures['body_normal'])
    head = material('head', textures['head_color'], textures['head_normal'])
    opacity = material('opacity', textures['opacity_color'], alpha=True)
    buckets = {'body': body, 'head': head, 'opacity': opacity}
    for index, old in enumerate(list(baked_mesh.materials)):
        name = old.name.lower() if old else ''
        baked_mesh.materials[index] = (
            buckets['head'] if 'head' in name else buckets['opacity'] if 'opacity' in name else body
        )

    result = bpy.data.objects.new('DinnerFigure', baked_mesh)
    scene.collection.objects.link(result)
    for obj in list(bpy.context.scene.objects):
        if obj is not result:
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.ops.object.select_all(action='DESELECT')
    result.select_set(True)
    bpy.context.view_layer.objects.active = result
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / cfg['out']
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
    )
    print('wrote', path, 'verts', len(baked_mesh.vertices), 'polys', len(baked_mesh.polygons))


if __name__ == '__main__':
    selected = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for cfg in FIGURES:
        if selected and cfg['out'] not in selected:
            continue
        build(cfg)
    for cfg in HEADS:
        if selected and cfg['out'] not in selected:
            continue
        build_head(cfg)
