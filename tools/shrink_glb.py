"""Shrink a heavy meshopt-compressed GLB (as exported by Hi3D) into a small plain GLB.

    python3 tools/shrink_glb.py in.glb out.glb [grid]

Standard library only. It decodes the compressed buffers, merges all vertices that fall in
the same cell of a 3D grid (vertex clustering), computes smooth normals and writes an
ordinary GLB that GLTFLoader reads with no extra decoder. A larger `grid` keeps more detail.
"""
import json
import math
import os
import struct
import subprocess
import sys
import tempfile
from array import array


# ---------------------------------------------------------------- EXT_meshopt_compression
def decode_vertices(src, count, stride):
    assert src[0] == 0xA0, 'unsupported vertex codec'
    out = bytearray(count * stride)
    block_max = min((8192 // stride) & ~15, 256)
    last = bytearray(src[-stride:])
    pos, done = 1, 0
    while done < count:
        n = min(block_max, count - done)
        groups = (n + 15) // 16
        for k in range(stride):
            header = src[pos:pos + (groups + 3) // 4]
            pos += len(header)
            values = bytearray()
            for g in range(groups):
                mode = (header[g >> 2] >> ((g & 3) * 2)) & 3
                if mode == 0:
                    values += bytes(16)
                elif mode == 3:
                    values += src[pos:pos + 16]
                    pos += 16
                else:
                    bits = 2 if mode == 1 else 4
                    sentinel = (1 << bits) - 1
                    packed = src[pos:pos + 2 * bits]
                    pos += 2 * bits
                    for byte in packed:
                        for shift in range(8 - bits, -1, -bits):
                            v = (byte >> shift) & sentinel
                            if v == sentinel:
                                v = src[pos]
                                pos += 1
                            values.append(v)
            prev = last[k]
            at = done * stride + k
            for i in range(n):
                v = values[i]
                prev = (prev + ((v >> 1) ^ -(v & 1))) & 255
                out[at] = prev
                at += stride
            last[k] = prev
        done += n
    return out


def decode_triangles(src, count):
    assert src[0] & 0xF0 == 0xE0, 'unsupported index codec'
    fecmax = 13 if (src[0] & 0x0F) >= 1 else 15
    out = array('I', bytes(4 * count))
    edges = [(0, 0)] * 16
    verts = [0] * 16
    eo = vo = nxt = last = 0
    code = 1
    data = 1 + count // 3
    table = len(src) - 16

    def varint_index():
        nonlocal data
        v = shift = 0
        while True:
            b = src[data]
            data += 1
            v |= (b & 127) << shift
            shift += 7
            if b < 128:
                break
        return (last + ((v >> 1) ^ -(v & 1))) & 0xFFFFFFFF

    for i in range(0, count, 3):
        tri = src[code]
        code += 1
        if tri < 0xF0:
            a, b = edges[(eo - 1 - (tri >> 4)) & 15]
            fec = tri & 15
            if fec < fecmax:
                if fec == 0:
                    c, new = nxt, 1
                    nxt += 1
                else:
                    c, new = verts[(vo - 1 - fec) & 15], 0
            else:
                c = last + (fec - (fec ^ 3)) if fec != 15 else varint_index()
                last, new = c, 1
            verts[vo] = c
            vo = (vo + new) & 15
            edges[eo] = (c, b)
            eo = (eo + 1) & 15
            edges[eo] = (a, c)
            eo = (eo + 1) & 15
        else:
            if tri < 0xFE:
                aux = src[table + (tri & 15)]
                feb, fec = aux >> 4, aux & 15
                a = nxt
                nxt += 1
                if feb == 0:
                    b = nxt
                    nxt += 1
                else:
                    b = verts[(vo - feb) & 15]
                if fec == 0:
                    c = nxt
                    nxt += 1
                else:
                    c = verts[(vo - fec) & 15]
                newb, newc = feb == 0, fec == 0
            else:
                aux = src[data]
                data += 1
                fea = 0 if tri == 0xFE else 15
                feb, fec = aux >> 4, aux & 15
                if aux == 0:
                    nxt = 0
                a = b = c = 0
                if fea == 0:
                    a = nxt
                    nxt += 1
                if feb == 0:
                    b = nxt
                    nxt += 1
                elif feb != 15:
                    b = verts[(vo - feb) & 15]
                if fec == 0:
                    c = nxt
                    nxt += 1
                elif fec != 15:
                    c = verts[(vo - fec) & 15]
                if fea == 15:
                    last = a = varint_index()
                if feb == 15:
                    last = b = varint_index()
                if fec == 15:
                    last = c = varint_index()
                newb, newc = feb in (0, 15), fec in (0, 15)
            verts[vo] = a
            vo = (vo + 1) & 15
            verts[vo] = b
            vo = (vo + newb) & 15
            verts[vo] = c
            vo = (vo + newc) & 15
            edges[eo] = (b, a)
            eo = (eo + 1) & 15
            edges[eo] = (c, b)
            eo = (eo + 1) & 15
            edges[eo] = (a, c)
            eo = (eo + 1) & 15
        out[i], out[i + 1], out[i + 2] = a, b, c
    return out


# ---------------------------------------------------------------- GLB in / out
def read_glb(path):
    blob = open(path, 'rb').read()
    assert blob[:4] == b'glTF', 'not a GLB file'
    n = struct.unpack('<I', blob[12:16])[0]
    doc = json.loads(blob[20:20 + n])
    return doc, memoryview(blob)[20 + n + 8:]


def compressed(doc, binary, accessor_index):
    acc = doc['accessors'][accessor_index]
    ext = doc['bufferViews'][acc['bufferView']]['extensions']['EXT_meshopt_compression']
    start = ext.get('byteOffset', 0)
    return acc, ext, bytes(binary[start:start + ext['byteLength']])


def load(path):
    doc, binary = read_glb(path)
    assert len(doc['meshes']) == 1 and len(doc['meshes'][0]['primitives']) == 1
    prim = doc['meshes'][0]['primitives'][0]
    node = doc['nodes'][0]
    scale, move = node.get('scale', [1, 1, 1]), node.get('translation', [0, 0, 0])

    acc, ext, src = compressed(doc, binary, prim['attributes']['POSITION'])
    raw = array('H', bytes(decode_vertices(src, ext['count'], ext['byteStride'])))
    step = ext['byteStride'] // 2
    pos = [[raw[i * step + k] * scale[k] + move[k] for i in range(acc['count'])] for k in range(3)]

    acc, ext, src = compressed(doc, binary, prim['attributes']['TEXCOORD_0'])
    words = array('i', bytes(decode_vertices(src, ext['count'], ext['byteStride'])))
    if ext.get('filter') == 'EXPONENTIAL':
        flat = [math.ldexp(((w & 0xFFFFFF) ^ 0x800000) - 0x800000, w >> 24) for w in words]
    else:
        flat = array('f', words.tobytes())
    uv = (flat[0::2], flat[1::2])

    acc, ext, src = compressed(doc, binary, prim['indices'])
    index = decode_triangles(src, ext['count'])
    assert max(index) < len(pos[0]), 'index decode failed'

    images = []
    for image in doc.get('images', []):
        view = doc['bufferViews'][image['bufferView']]
        start = view.get('byteOffset', 0)
        images.append((image['mimeType'], bytes(binary[start:start + view['byteLength']])))
    return doc, pos, uv, index, images


def cap_texture(data, size=2048):
    """Hi3D ships 8192px textures (~350 MB of graphics memory each). Resize with macOS sips."""
    with tempfile.TemporaryDirectory() as tmp:
        src, dst = os.path.join(tmp, 'in.jpg'), os.path.join(tmp, 'out.jpg')
        with open(src, 'wb') as f:
            f.write(data)
        try:
            subprocess.run(['sips', '-Z', str(size), '-s', 'formatOptions', '88', src, '--out', dst],
                           check=True, capture_output=True)
        except (OSError, subprocess.CalledProcessError):
            print('warning: could not resize the texture (needs macOS sips); kept as is')
            return data
        with open(dst, 'rb') as f:
            return f.read()


# ---------------------------------------------------------------- simplify
def cluster(pos, uv, index, grid):
    xs, ys, zs = pos
    us, vs = uv
    lo = [min(xs), min(ys), min(zs)]
    cell = max(max(a) - m for a, m in zip(pos, lo)) / grid
    cells, corners = {}, {}
    cell_sum, vert = [], []
    remap = array('I', bytes(4 * len(xs)))
    for i in range(len(xs)):
        key = (int((xs[i] - lo[0]) / cell), int((ys[i] - lo[1]) / cell), int((zs[i] - lo[2]) / cell))
        c = cells.get(key)
        if c is None:
            c = cells[key] = len(cell_sum)
            cell_sum.append([0.0, 0.0, 0.0, 0])
        s = cell_sum[c]
        s[0] += xs[i]
        s[1] += ys[i]
        s[2] += zs[i]
        s[3] += 1
        # one output vertex per cell AND texture region, so colours do not bleed across seams
        ck = (c, int(us[i] * 48), int(vs[i] * 48))
        j = corners.get(ck)
        if j is None:
            j = corners[ck] = len(vert)
            vert.append([c, 0.0, 0.0, 0])
        t = vert[j]
        t[1] += us[i]
        t[2] += vs[i]
        t[3] += 1
        remap[i] = j
    points = [(s[0] / s[3], s[1] / s[3], s[2] / s[3]) for s in cell_sum]

    tris, seen = array('I'), set()
    normals = [[0.0, 0.0, 0.0] for _ in points]
    for i in range(0, len(index), 3):
        a, b, c = remap[index[i]], remap[index[i + 1]], remap[index[i + 2]]
        ca, cb, cc = vert[a][0], vert[b][0], vert[c][0]
        if ca == cb or cb == cc or ca == cc:
            continue
        key = tuple(sorted((ca, cb, cc)))
        if key in seen:
            continue
        seen.add(key)
        tris.extend((a, b, c))
        p, q, r = points[ca], points[cb], points[cc]
        ux, uy, uz = q[0] - p[0], q[1] - p[1], q[2] - p[2]
        vx, vy, vz = r[0] - p[0], r[1] - p[1], r[2] - p[2]
        n = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
        for k in (ca, cb, cc):
            for d in range(3):
                normals[k][d] += n[d]

    out_pos, out_nrm, out_uv = array('f'), array('f'), array('f')
    for c, su, sv, count in vert:
        out_pos.extend(points[c])
        n = normals[c]
        length = math.sqrt(sum(v * v for v in n)) or 1.0
        out_nrm.extend(v / length for v in n)
        out_uv.extend((su / count, sv / count))
    return out_pos, out_nrm, out_uv, tris


def write_glb(path, doc, mesh, images):
    pos, nrm, uv, tris = mesh
    chunks, views = bytearray(), []

    # keep only the colour map: the app sets its own roughness, and this halves the textures
    colour = doc['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']
    mime, data = images[doc['textures'][colour].get('source', 0)]
    images = [(mime, cap_texture(data))]

    def add(data, target=None):
        while len(chunks) % 4:
            chunks.append(0)
        view = {'buffer': 0, 'byteOffset': len(chunks), 'byteLength': len(data)}
        if target:
            view['target'] = target
        views.append(view)
        chunks.extend(data)
        return len(views) - 1

    count = len(pos) // 3
    accessors = [
        {'bufferView': add(pos.tobytes(), 34962), 'componentType': 5126, 'count': count, 'type': 'VEC3',
         'min': [min(pos[k::3]) for k in range(3)], 'max': [max(pos[k::3]) for k in range(3)]},
        {'bufferView': add(nrm.tobytes(), 34962), 'componentType': 5126, 'count': count, 'type': 'VEC3'},
        {'bufferView': add(uv.tobytes(), 34962), 'componentType': 5126, 'count': count, 'type': 'VEC2'},
        {'bufferView': add(tris.tobytes(), 34963), 'componentType': 5125, 'count': len(tris), 'type': 'SCALAR'},
    ]
    out = {
        'asset': {'version': '2.0', 'generator': 'shrink_glb.py'},
        'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2},
                                    'indices': 3, 'material': 0}]}],
        'accessors': accessors,
        'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0},
                                                'metallicFactor': 0, 'roughnessFactor': 0.55}}],
        'textures': [{'source': 0}],
        'images': [{'mimeType': mime, 'bufferView': add(data)} for mime, data in images],
        'bufferViews': views,
    }
    while len(chunks) % 4:
        chunks.append(0)
    out['buffers'] = [{'byteLength': len(chunks)}]
    text = json.dumps(out, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(text) + 8 + len(chunks)))
        f.write(struct.pack('<I4s', len(text), b'JSON') + text)
        f.write(struct.pack('<I4s', len(chunks), b'BIN\0') + chunks)


if __name__ == '__main__':
    source, target = sys.argv[1], sys.argv[2]
    grid = int(sys.argv[3]) if len(sys.argv) > 3 else 260
    doc, pos, uv, index, images = load(source)
    mesh = cluster(pos, uv, index, grid)
    write_glb(target, doc, mesh, images)
    print(f'{len(index) // 3} -> {len(mesh[3]) // 3} triangles, {len(mesh[0]) // 3} vertices')
