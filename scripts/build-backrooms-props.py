"""Extract selected props from GAME READY BACKROOMS ASSET PACK VOL. 2.

Each prop gets its own compact GLB with a cropped WebP atlas, Y-up game axes,
centered XZ footprint and base at Y = 0. Source stays in artwork-src/level0/.
"""
from array import array
import base64
import io
import json
import math
from pathlib import Path
import struct

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'artwork-src' / 'level0' / 'backrooms_pack_vol2.glb'
OUT = ROOT / 'artwork-src' / 'level0' / 'props'

PROPS = {
    'boxes': 'Box_1',
    'broken_office_chair_1': 'Broken_Office_Chair_1',
    'broken_crt_monitor': 'Broken_CRT_Monitor',
    'computer_case': 'Computer_Case',
    'computer_mouse': 'Computer_Mouse',
    'damaged_boxes': 'Damaged_Box_1',
    'damaged_cardboard_pile': 'Damaged_Cardboard_Pile',
    'filing_cabinet': 'Filing_Cabinet',
    'keyboard': 'Keyboard',
    'office_chair': 'Office_Chair',
    'office_table': 'Office_Table',
    'on_crt_monitor': 'ON_CRT_Monitor',
    'printer': 'Printer',
    'recorder': 'Recorder',
    'stack_of_paper': 'Stack_Of_Paper',
    'standing_mannequin': 'Standing_Mannequin',
    'telephone': 'Telephone',
    'trash_can': 'Trash_Can',
    'vhs_tape': 'VHS_Tape',
    'wall_cctv_camera': 'Wall_CCTV_Camera',
    'warning_sign_1': 'Warning_Sign_1',
    'warning_sign_2': 'Warning_Sign_2',
    'water_cooler': 'Water_Cooler',
}

SCENE_PROPS = {
    'worm_dossier': ROOT / 'artwork-src' / 'level0' / 'worm_dossier.glb',
    'kiosk_machine': ROOT / 'artwork-src' / 'level0' / 'kiosk_machine.glb',
}

COMPONENT = {5120: 'b', 5121: 'B', 5122: 'h', 5123: 'H', 5125: 'I', 5126: 'f'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path: Path):
    data = path.read_bytes()
    magic, version, total = struct.unpack_from('<4sII', data, 0)
    assert magic == b'glTF' and version == 2 and total == len(data)
    length = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20 + length])
    body = data[28 + length:]
    return doc, body


def mat_mul(a, b):
    # Column-major 4x4 matrices.
    out = [0.0] * 16
    for col in range(4):
        for row in range(4):
            out[col * 4 + row] = sum(a[k * 4 + row] * b[col * 4 + k] for k in range(4))
    return out


def node_matrix(node):
    if 'matrix' in node:
        return [float(v) for v in node['matrix']]
    m = [1.0, 0, 0, 0, 0, 1.0, 0, 0, 0, 0, 1.0, 0, 0, 0, 0, 1.0]
    t = node.get('translation', [0, 0, 0])
    r = node.get('rotation', [0, 0, 0, 1])
    s = node.get('scale', [1, 1, 1])
    x, y, z, w = r
    rot = [
        1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
        2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
        2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
        0, 0, 0, 1,
    ]
    for col in range(3):
        for row in range(3):
            m[col * 4 + row] = rot[col * 4 + row] * s[col]
    m[12], m[13], m[14] = t
    return m


def read_accessor(doc, body, index):
    accessor = doc['accessors'][index]
    view = doc['bufferViews'][accessor['bufferView']]
    comp = accessor['componentType']
    width = WIDTH[accessor['type']]
    fmt = COMPONENT[comp]
    item = struct.calcsize('<' + fmt * width)
    stride = view.get('byteStride', item)
    start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
    values = []
    for i in range(accessor['count']):
        off = start + i * stride
        values.append(struct.unpack_from('<' + fmt * width, body, off))
    return values, accessor.get('normalized', False), comp


def transform_point(m, p):
    x, y, z = p
    return [
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    ]


def transform_vector(m, p):
    x, y, z = p
    return [
        m[0] * x + m[4] * y + m[8] * z,
        m[1] * x + m[5] * y + m[9] * z,
        m[2] * x + m[6] * y + m[10] * z,
    ]


def normalize(v):
    length = math.sqrt(sum(c * c for c in v))
    return [c / length for c in v] if length > 1e-10 else [0.0, 1.0, 0.0]


def build(prop_name: str, node_name: str, doc, body, image: Image.Image):
    nodes = doc['nodes']
    roots = doc['scenes'][doc.get('scene', 0)]['nodes']
    world = {}
    parent = {}
    def walk(index, matrix):
        current = mat_mul(matrix, node_matrix(nodes[index]))
        world[index] = current
        for child in nodes[index].get('children', []):
            parent[child] = index
            walk(child, current)
    for root in roots:
        walk(root, node_matrix({}))
    target = next(i for i, node in enumerate(nodes) if node.get('name') == node_name)
    # Collect mesh-bearing descendants, carrying the full scene transform
    # (Sketchfab wraps the FBX in a Y-up / unit-scale parent).
    meshes = []
    def collect(index, current):
        if 'mesh' in nodes[index]:
            meshes.append((nodes[index]['mesh'], current))
        for child in nodes[index].get('children', []):
            collect(child, mat_mul(current, node_matrix(nodes[child])))
    collect(target, world[target])
    if not meshes:
        raise RuntimeError(f'{node_name} has no mesh')

    primitives = []
    uv_min = [float('inf'), float('inf')]
    uv_max = [float('-inf'), float('-inf')]
    for mesh_index, matrix in meshes:
        mesh = doc['meshes'][mesh_index]
        # Drop translation, keep orientation/scale from the prop in scene world.
        linear = [matrix[0], matrix[1], matrix[2], 0,
                  matrix[4], matrix[5], matrix[6], 0,
                  matrix[8], matrix[9], matrix[10], 0,
                  0, 0, 0, 1]
        for prim in mesh['primitives']:
            pos_raw, _, _ = read_accessor(doc, body, prim['attributes']['POSITION'])
            nrm_raw, _, _ = read_accessor(doc, body, prim['attributes']['NORMAL'])
            uv_raw, _, _ = read_accessor(doc, body, prim['attributes']['TEXCOORD_0'])
            positions = [transform_point(linear, p) for p in pos_raw]
            normals = [normalize(transform_vector(linear, n)) for n in nrm_raw]
            uvs = [[u, v] for u, v in uv_raw]
            for u, v in uvs:
                uv_min[0] = min(uv_min[0], u); uv_min[1] = min(uv_min[1], v)
                uv_max[0] = max(uv_max[0], u); uv_max[1] = max(uv_max[1], v)
            if 'indices' in prim:
                idx_raw, _, comp = read_accessor(doc, body, prim['indices'])
                indices = [int(i[0]) for i in idx_raw]
            else:
                indices = list(range(len(positions)))
                comp = 5125
            primitives.append({
                'positions': positions, 'normals': normals, 'uvs': uvs,
                'indices': indices, 'material': prim.get('material', 0),
            })

    all_positions = [p for prim in primitives for p in prim['positions']]
    min_x = min(p[0] for p in all_positions); max_x = max(p[0] for p in all_positions)
    min_y = min(p[1] for p in all_positions); max_y = max(p[1] for p in all_positions)
    min_z = min(p[2] for p in all_positions); max_z = max(p[2] for p in all_positions)
    cx, cz = (min_x + max_x) / 2, (min_z + max_z) / 2
    for prim in primitives:
        prim['positions'] = [[p[0] - cx, p[1] - min_y, p[2] - cz] for p in prim['positions']]

    # Crop atlas to the UV bounds with padding and remap UVs.
    width, height = image.size
    pad = 4 / max(width, height)
    u0 = max(0.0, uv_min[0] - pad); v0 = max(0.0, uv_min[1] - pad)
    u1 = min(1.0, uv_max[0] + pad); v1 = min(1.0, uv_max[1] + pad)
    x0 = max(0, int(math.floor(u0 * width))); y0 = max(0, int(math.floor(v0 * height)))
    x1 = min(width, int(math.ceil(u1 * width))); y1 = min(height, int(math.ceil(v1 * height)))
    crop = image.crop((x0, y0, x1, y1))
    if max(crop.size) > 512:
        scale = 512 / max(crop.size)
        crop = crop.resize((max(1, round(crop.width * scale)), max(1, round(crop.height * scale))), Image.Resampling.LANCZOS)
    encoded = io.BytesIO()
    crop.save(encoded, 'WEBP', quality=92, method=6)
    image_bytes = encoded.getvalue()
    crop_u0, crop_v0 = x0 / width, y0 / height
    crop_u1, crop_v1 = x1 / width, y1 / height
    for prim in primitives:
        prim['uvs'] = [[(u - crop_u0) / (crop_u1 - crop_u0), (v - crop_v0) / (crop_v1 - crop_v0)]
                       for u, v in prim['uvs']]

    # Build compact glTF with one cropped WebP texture and original material settings.
    source_materials = doc.get('materials', [])
    used_materials = sorted({prim['material'] for prim in primitives})
    mat_map = {old: new for new, old in enumerate(used_materials)}
    out_materials = []
    for old in used_materials:
        material = json.loads(json.dumps(source_materials[old]))
        pbr = material.get('pbrMetallicRoughness', {})
        if 'baseColorTexture' in pbr:
            pbr['baseColorTexture'] = {'index': 0}
        out_materials.append(material)

    blob = bytearray()
    views = []
    accessors = []
    def add_accessor(values, comp_type, type_name, count_width=None):
        if comp_type == 5125:
            data = array('I', values)
        elif comp_type == 5123:
            data = array('H', values)
        else:
            data = array('f', values)
        while len(blob) % 4:
            blob.append(0)
        offset = len(blob)
        raw = data.tobytes()
        blob.extend(raw)
        views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(raw)})
        acc = {'bufferView': len(views) - 1, 'componentType': comp_type,
               'count': len(values) // WIDTH[type_name], 'type': type_name}
        return len(accessors), acc

    out_primitives = []
    for prim in primitives:
        count = len(prim['positions'])
        flat_pos = [c for p in prim['positions'] for c in p]
        idx_pos, acc_pos = add_accessor(flat_pos, 5126, 'VEC3')
        acc_pos['min'] = [min(p[i] for p in prim['positions']) for i in range(3)]
        acc_pos['max'] = [max(p[i] for p in prim['positions']) for i in range(3)]
        accessors.append(acc_pos)
        idx_nrm, acc_nrm = add_accessor([c for n in prim['normals'] for c in n], 5126, 'VEC3')
        accessors.append(acc_nrm)
        idx_uv, acc_uv = add_accessor([c for uv in prim['uvs'] for c in uv], 5126, 'VEC2')
        accessors.append(acc_uv)
        max_idx = max(prim['indices']) if prim['indices'] else 0
        idx_indices, acc_idx = add_accessor(prim['indices'], 5123 if max_idx < 65535 else 5125, 'SCALAR')
        accessors.append(acc_idx)
        out_primitives.append({
            'attributes': {'POSITION': idx_pos, 'NORMAL': idx_nrm, 'TEXCOORD_0': idx_uv},
            'indices': idx_indices,
            'material': mat_map[prim['material']],
            'mode': 4,
        })

    while len(blob) % 4:
        blob.append(0)
    image_offset = len(blob)
    blob.extend(image_bytes)
    views.append({'buffer': 0, 'byteOffset': image_offset, 'byteLength': len(image_bytes)})

    out_doc = {
        'asset': {
            'version': '2.0',
            'generator': 'backrooms-prop-extract',
            'extras': doc.get('asset', {}).get('extras'),
        },
        'extensionsUsed': ['EXT_texture_webp', 'KHR_materials_specular'],
        'extensionsRequired': ['EXT_texture_webp'],
        'scene': 0,
        'scenes': [{'nodes': [0]}],
        'nodes': [{'name': prop_name, 'mesh': 0}],
        'meshes': [{'name': prop_name, 'primitives': out_primitives}],
        'materials': out_materials,
        'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': 0}}}],
        'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
        'images': [{'mimeType': 'image/webp', 'bufferView': len(views) - 1}],
        'accessors': accessors,
        'bufferViews': views,
        'buffers': [{'byteLength': len(blob)}],
    }
    # trim extension lists if source materials lack specular
    if not any('KHR_materials_specular' in json.dumps(m) for m in out_materials):
        out_doc['extensionsUsed'].remove('KHR_materials_specular')
    json_bytes = json.dumps(out_doc, separators=(',', ':')).encode()
    while len(json_bytes) % 4:
        json_bytes += b' '
    total = 12 + 8 + len(json_bytes) + 8 + len(blob)
    out = bytearray()
    out.extend(struct.pack('<4sII', b'glTF', 2, total))
    out.extend(struct.pack('<I4s', len(json_bytes), b'JSON'))
    out.extend(json_bytes)
    out.extend(struct.pack('<I4s', len(blob), b'BIN\0'))
    out.extend(blob)
    target_path = OUT / f'{prop_name}.glb'
    target_path.write_bytes(out)
    print(f'wrote {target_path.relative_to(ROOT)}: {len(out) // 1024} KB, {len(out_primitives)} prims, '
          f'{sum(len(p["indices"]) // 3 for p in primitives)} tris, texture {crop.width}x{crop.height}')


def build_scene_prop(prop_name: str, source: Path, image_limit=1024):
    """Extract a whole single-prop GLB, preserving all materials and textures."""
    doc, body = read_glb(source)
    nodes = doc['nodes']
    roots = doc['scenes'][doc.get('scene', 0)]['nodes']
    world = {}

    def walk(index, matrix):
        current = mat_mul(matrix, node_matrix(nodes[index]))
        world[index] = current
        for child in nodes[index].get('children', []):
            walk(child, current)

    for root in roots:
        walk(root, node_matrix({}))

    primitives = []
    for index, node in enumerate(nodes):
        if 'mesh' not in node:
            continue
        matrix = world[index]
        mesh = doc['meshes'][node['mesh']]
        for prim in mesh['primitives']:
            if 'TEXCOORD_0' not in prim['attributes']:
                raise RuntimeError(f'{prop_name} primitive has no UVs')
            pos_raw, _, _ = read_accessor(doc, body, prim['attributes']['POSITION'])
            nrm_raw, _, _ = read_accessor(doc, body, prim['attributes']['NORMAL'])
            uv_raw, _, _ = read_accessor(doc, body, prim['attributes']['TEXCOORD_0'])
            positions = [transform_point(matrix, p) for p in pos_raw]
            normals = [normalize(transform_vector(matrix, n)) for n in nrm_raw]
            uvs = [[u, v] for u, v in uv_raw]
            if 'indices' in prim:
                idx_raw, _, _ = read_accessor(doc, body, prim['indices'])
                indices = [int(i[0]) for i in idx_raw]
            else:
                indices = list(range(len(positions)))
            primitives.append({
                'positions': positions, 'normals': normals, 'uvs': uvs, 'indices': indices,
                'material': prim.get('material', 0),
            })
    if not primitives:
        raise RuntimeError(f'{prop_name} has no primitives')

    all_positions = [p for prim in primitives for p in prim['positions']]
    min_x = min(p[0] for p in all_positions); max_x = max(p[0] for p in all_positions)
    min_y = min(p[1] for p in all_positions); max_y = max(p[1] for p in all_positions)
    min_z = min(p[2] for p in all_positions); max_z = max(p[2] for p in all_positions)
    cx, cz = (min_x + max_x) / 2, (min_z + max_z) / 2
    for prim in primitives:
        prim['positions'] = [[p[0] - cx, p[1] - min_y, p[2] - cz] for p in prim['positions']]

    blob = bytearray()
    views = []
    accessors = []

    def add_accessor(values, comp_type, type_name):
        if comp_type == 5125:
            data = array('I', values)
        elif comp_type == 5123:
            data = array('H', values)
        else:
            data = array('f', values)
        while len(blob) % 4:
            blob.append(0)
        offset = len(blob)
        raw = data.tobytes()
        blob.extend(raw)
        views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(raw)})
        acc = {'bufferView': len(views) - 1, 'componentType': comp_type,
               'count': len(values) // WIDTH[type_name], 'type': type_name}
        accessors.append(acc)
        return len(accessors) - 1

    out_primitives = []
    for prim in primitives:
        idx_pos = add_accessor([c for p in prim['positions'] for c in p], 5126, 'VEC3')
        accessors[idx_pos]['min'] = [min(p[i] for p in prim['positions']) for i in range(3)]
        accessors[idx_pos]['max'] = [max(p[i] for p in prim['positions']) for i in range(3)]
        idx_nrm = add_accessor([c for n in prim['normals'] for c in n], 5126, 'VEC3')
        idx_uv = add_accessor([c for uv in prim['uvs'] for c in uv], 5126, 'VEC2')
        max_idx = max(prim['indices']) if prim['indices'] else 0
        idx_idx = add_accessor(prim['indices'], 5123 if max_idx < 65535 else 5125, 'SCALAR')
        out_primitives.append({
            'attributes': {'POSITION': idx_pos, 'NORMAL': idx_nrm, 'TEXCOORD_0': idx_uv},
            'indices': idx_idx,
            'material': prim['material'],
            'mode': 4,
        })

    out_images = []
    for image_index, im in enumerate(doc.get('images', [])):
        view = doc['bufferViews'][im['bufferView']]
        raw = body[view.get('byteOffset', 0):view.get('byteOffset', 0) + view['byteLength']]
        image = Image.open(io.BytesIO(raw))
        if max(image.size) > image_limit:
            scale = image_limit / max(image.size)
            image = image.resize((max(1, round(image.width * scale)), max(1, round(image.height * scale))), Image.Resampling.LANCZOS)
        encoded = io.BytesIO()
        if image.mode not in ('RGB', 'RGBA'):
            image = image.convert('RGBA' if 'A' in image.getbands() else 'RGB')
        # Keep normal maps at higher fidelity; colour maps can use a cheaper pass.
        quality = 94 if image_index != 1 or len(doc.get('images', [])) != 3 else 92
        image.save(encoded, 'WEBP', quality=quality, method=6)
        image_bytes = encoded.getvalue()
        while len(blob) % 4:
            blob.append(0)
        offset = len(blob)
        blob.extend(image_bytes)
        views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(image_bytes)})
        out_images.append({'mimeType': 'image/webp', 'bufferView': len(views) - 1})

    extensions = list(doc.get('extensionsUsed', []))
    if 'EXT_texture_webp' not in extensions:
        extensions.append('EXT_texture_webp')
    out_textures = []
    for texture in doc.get('textures', []):
        item = {'sampler': texture.get('sampler', 0), 'source': texture.get('source', 0)}
        item['extensions'] = {'EXT_texture_webp': {'source': texture.get('source', 0)}}
        out_textures.append(item)

    out_doc = {
        'asset': {
            'version': '2.0',
            'generator': 'backrooms-scene-prop-extract',
            'extras': doc.get('asset', {}).get('extras'),
        },
        'extensionsUsed': extensions,
        'extensionsRequired': ['EXT_texture_webp'],
        'scene': 0,
        'scenes': [{'nodes': [0]}],
        'nodes': [{'name': prop_name, 'mesh': 0}],
        'meshes': [{'name': prop_name, 'primitives': out_primitives}],
        'materials': doc.get('materials', []),
        'textures': out_textures,
        'samplers': doc.get('samplers', [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]),
        'images': out_images,
        'accessors': accessors,
        'bufferViews': views,
        'buffers': [{'byteLength': len(blob)}],
    }
    if not any('KHR_materials_specular' in json.dumps(m) for m in out_doc['materials']):
        if 'KHR_materials_specular' in out_doc['extensionsUsed']:
            out_doc['extensionsUsed'].remove('KHR_materials_specular')
    json_bytes = json.dumps(out_doc, separators=(',', ':')).encode()
    while len(json_bytes) % 4:
        json_bytes += b' '
    total = 12 + 8 + len(json_bytes) + 8 + len(blob)
    out = bytearray()
    out.extend(struct.pack('<4sII', b'glTF', 2, total))
    out.extend(struct.pack('<I4s', len(json_bytes), b'JSON'))
    out.extend(json_bytes)
    out.extend(struct.pack('<I4s', len(blob), b'BIN\0'))
    out.extend(blob)
    target_path = OUT / f'{prop_name}.glb'
    target_path.write_bytes(out)
    print(f'wrote {target_path.relative_to(ROOT)}: {len(out) // 1024} KB, {len(out_primitives)} prims, '
          f'{sum(len(p["indices"]) // 3 for p in primitives)} tris, size '
          f'{max_x - min_x:.2f} x {max_y - min_y:.2f} x {max_z - min_z:.2f} m')


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    doc, body = read_glb(SOURCE)
    image_info = doc['images'][0]
    view = doc['bufferViews'][image_info['bufferView']]
    raw = body[view.get('byteOffset', 0):view.get('byteOffset', 0) + view['byteLength']]
    image = Image.open(io.BytesIO(raw)).convert('RGB')
    for prop_name, node_name in PROPS.items():
        build(prop_name, node_name, doc, body, image)
    for prop_name, source in SCENE_PROPS.items():
        build_scene_prop(prop_name, source)


if __name__ == '__main__':
    main()
