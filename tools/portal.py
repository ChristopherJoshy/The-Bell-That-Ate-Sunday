"""Build the two-season gate. Run blender -b --factory-startup -P tools/portal.py."""

from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import json
import struct

import bmesh
import bpy
from mathutils import Vector

if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError("Run in a fresh background Blender session")
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = Random(9423)
out = Path(__file__).resolve().parents[1] / "public/models/portal.glb"


def material(name, metallic, rough):
    mat = bpy.data.materials.new(name)
    mat.use_backface_culling = True
    nodes = mat.node_tree.nodes
    shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = rough
    pigment = nodes.new('ShaderNodeVertexColor')
    pigment.layer_name = 'Tint'
    mat.node_tree.links.new(pigment.outputs['Color'], shader.inputs['Base Color'])
    return mat


def xyz(v):
    # Author in orthographic game space, with +Z pointing toward the player.
    return Vector((v[0], -v[2], v[1]))


def tint(rgb, scale=1):
    return tuple(min(1, scale * (((rgb >> i) & 255) / 255) ** 2.2) for i in (16, 8, 0)) + (1,)


class Batch:
    """Separate, closed carvings combined into one mesh per material and pivot."""

    def __init__(self, name, mat, pivot=(0, 0, 0)):
        self.name, self.mat, self.pivot = name, mat, xyz(pivot)
        self.points, self.faces, self.colors, self.smooth = [], [], [], []

    def vertex(self, v, c):
        self.points.append(xyz(v) - self.pivot)
        self.colors.append(c)
        return len(self.points) - 1

    def sections(self, rows, smooth=False, closed=False):
        rings = [[self.vertex(v, c) for v, c in row] for row in rows]
        for a, b in zip(rings, rings[1:] + rings[:int(closed)]):
            for i in range(len(a)):
                self.faces.append((a[i - 1], a[i], b[i], b[i - 1]))
                self.smooth.append(smooth)
        if not closed:
            for rim in (rings[0], rings[-1]):
                center = len(self.points)
                self.points.append(sum((self.points[k] for k in rim), Vector()) / len(rim))
                self.colors.append(self.colors[rim[0]])
                self.faces.extend((rim[i - 1], rim[i], center) for i in range(len(rim)))
                self.smooth.extend([False] * len(rim))

    def stone(self, left, right, bottom, top, back, front, c, bevel=.023):
        rows = []
        cut = min((top-bottom)*.38, .024 + .016*sin(bottom*71 + left*33))
        for z, d, value in [(back, cut, .42), (front - bevel, 0, .66), (front, bevel, 1.13)]:
            rows.append([((x, y, z), tint(c, value * rng.uniform(.84, 1.05))) for x, y in (
                (left + d, bottom + d), (right - d, bottom + d),
                (right - d, top - d), (left + d, top - d))])
        self.sections(rows)

    def lathe(self, x, y, z, profile, n=6):
        self.sections([[((x + r * cos(tau * i / n), y + h, z + r * sin(tau * i / n)), tint(c))
                        for i in range(n)] for h, r, c in profile], True)

    def boss(self, x, y, z, size, c, depth=1):
        a = (x * 63 + y * 114) % tau
        if c in (0x677F24, 0x396042, 0xAEAA47):
            self.sections([[((x + size * cos(a+i*tau/5), y + size * sin(a+i*tau/5),
                              z + size*.32*sin(i*tau/5)), tint(c)) for i in range(5)]])
            self.points[-1] += xyz((0, 0, .97*size*depth))
            self.points[-2] -= xyz((0, 0, 1.18*size*depth))
            return
        n = 10 if size > .1 else 5
        self.sections([[((x + size * r * cos(a+i*tau/n), y + size * r * sin(a+i*tau/n),
                          z + size*h*depth),
                         tint(c, v)) for i in range(n)] for h, r, v in (
                             (-.85, .36, .41), (0, 1, .8), (.79, .59, 1.16))], True)

    def mould(self, path, radius, c, closed=False, n=5):
        if radius < .026:
            n = 4
        rows = []
        for j, (x, y, z) in enumerate(path):
            previous = path[j - 1] if j or closed else path[0]
            after = path[(j + 1) % len(path)] if j < len(path)-1 or closed else path[-1]
            side = Vector((previous[1] - after[1], after[0] - previous[0])).normalized()
            rows.append([((x + side.x * radius * cos(a), y + side.y * radius * cos(a),
                           z + radius * sin(a)), tint(c, .86 + .28 * sin(a)))
                         for a in (tau*i/n for i in range(n))])
        self.sections(rows, True, closed)

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.polygons.foreach_set('use_smooth', self.smooth)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        assert all(e.is_manifold and e.is_contiguous for e in bm.edges), self.name
        assert all(f.calc_area() > 1e-10 for f in bm.faces), self.name
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        attr = mesh.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT')
        attr.data.foreach_set('color', [v for c in self.colors for v in c])
        mesh.materials.append(self.mat)
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = self.pivot
        print(self.name, len(mesh.loop_triangles), 'triangles')


bronze = material('OiledBronze', .47, .34)
rock = Batch('PortalArch', material('OrchardStone', 0, .81))
trim = Batch('PortalBronze', bronze)
bell = Batch('PortalBell', bronze, (0, 2.84, .22))
gold, copper, dark, green, brass = 0xFFCD64, 0xAD642F, 0x24313B, 0x337474, 0xE59832
stone = [0x828081, 0x65717B, 0x888F8C, 0x6A7074, 0x939287]


def curve(side, a, offset, z):
    # A shallow cusp crowns each half arch. A 1.86-unit void is left at the spring line.
    return (side * (.93 + offset) * cos(a), 2.05 + (.917 + offset) * sin(a)
            + .108 * (1-cos(a)) ** 3, z)


for s in [-1, 1]:
    def block(a, b, low, high, back, front, c, bevel=.022):
        rock.stone(*sorted((s*a, s*b)), low, high, back, front, c, bevel)

    block(.971, 1.518, .086, 2.102, -.381, .038, dark)
    for j in range(7):
        block(.93, 1.503, .12 + .273*j, .388 + .273*j, -.268, .098 + .006*j, rng.choice(stone))
    block(.931, 1.66, 0, .188, -.407, .367, 0x636367, .038)
    block(.948, 1.598, .134, .563, -.338, .294, 0x737D7B, .036)
    block(.981, 1.618, .545, .626, -.298, .34, 0xA1997C, .019)
    # Recessed lancets and a trefoil in each pier.
    block(1.175, 1.49, .58, 1.957, .079, .174, 0x164041)
    path = [(1.202, .612), (1.202, 1.53), (1.238, 1.652), (1.336, 1.792),
            (1.43, 1.652), (1.468, 1.53), (1.468, .612)]
    trim.mould([(s*x, y, .184) for x, y in path], .029, copper)
    trim.mould([(s*1.335, .605, .18), (s*1.335, 1.39, .18)], .019, gold)
    trim.mould([(s*1.335+x, y, .195) for x, y in [
        (0, 1.337), (.03, 1.415), (.089, 1.495), (.082, 1.55), (0, 1.667),
        (-.082, 1.55), (-.089, 1.495), (-.03, 1.415)]], .014, gold, True)
    for x, r, z in [(1.026, .08, .225), (1.177, .054, .198), (1.502, .051, .136)]:
        offset = .008 if x == 1.177 else 0
        rock.lathe(s*x, offset, z, [(.574, r, dark), (.682, r, 0xB7AA8A), (1.238, r, 0x99917E),
                    (1.247, r*.92, 0x544C41), (1.267, r, 0xB1AE9E), (1.995, r, 0xB3AB9A)])
        for h in [.612 + offset, 1.854 + offset]:
            trim.lathe(s*x, h, z, [(-.012, r+.004, copper), (.012, r*1.18, gold), (.06, r+.005, green),
                       (.087, r+.005, copper), (.101, r*1.2, gold), (.124, r+.005, copper)])
    block(.959, 1.55, 1.948, 2.085, -.305, .282, 0x757777, .032)
    trim.stone(*sorted((s*.937, s*1.581)), 2.01, 2.054, .223, .315, gold, .014)
    trim.lathe(s*1.465, 2.042, .047, [(0, .151, copper), (.087, .164, gold),
               (.145, .1, dark), (.357, .087, green), (.405, .108, gold),
               (.448, .059, copper), (.512, .078, gold), (.636, .012, copper)])

    # Separate dressed voussoirs, each with a warmer cut face, around a continuous vault.
    rock.sections([[(curve(s, i*(pi/2-.007)/18, offset, z), tint(dark)) for offset, z in [
        (.008, -.365), (.389, -.365), (.389, .012), (.008, .012)]] for i in range(19)])
    for j in range(9):
        a, b = j*pi/18 + .003, (j+1)*pi/18 - .003
        c = rng.choice(stone)
        rows = []
        front = rng.uniform(.178, .209)
        for angle, d in [(a, .02), (a+.019, 0), (b-.019, 0), (b, .02)]:
            rows.append([(curve(s, angle, offset, z), tint(c, value)) for offset, z, value in [
                (0, -.276, .39), (.426, -.276, .34), (.426, front-.047-d, .66),
                (.396, front-d, 1.12), (.035, front-d, 1.29), (0, front-.047-d, .82)]])
        rock.sections(rows)
    for i in range(8):
        trim.boss(*curve(s, (i+.5)*pi/18, .113, .249), .024, gold)
    trim.mould([(x*s, y, .215) for x, y in [
        (.908, 2.338), (.785, 2.564), (.593, 2.695), (.439, 2.718),
        (.302, 2.691), (.223, 2.643), (.188, 2.776), (.128, 2.844), (.012, 2.862)]], .035, copper)
    trim.mould([(x*s, y, .198) for x, y in [
        (.232, 2.624), (.239, 2.798), (.144, 2.94), (.013, 3.091)]], .019, gold)

for radius, z, thickness, c in [(.035, .185, .032, gold), (.113, .199, .052, green),
                                 (.174, .192, .022, gold), (.391, .193, .033, copper)]:
    trim.mould([curve(1, i*pi/36, radius, z) for i in range(19)] +
               [curve(-1, i*pi/36, radius, z) for i in range(17, -1, -1)], thickness, c)

rock.stone(-1.018, 1.018, 0, .12, -.321, .326, 0x837D70)
trim.stone(-.961, .961, .071, .111, .286, .348, copper, .012)


def hoop(mesh, x, y, z, r, tube, color, n=20):
    mesh.mould([(x + r*cos(tau*i/n), y + r*sin(tau*i/n), z)
                for i in range(n)], tube, color, True)


# The gate still carries three teeth from the Warden's clock.
trim.lathe(0, 3.376, -.022, [(0, .17, dark), (.134, .132, green), (.19, .141, copper),
           (.24, .054, gold), (.31, .089, gold), (.424, .009, copper)])
trim.boss(0, 3.333, .156, .228, dark, .61)
hoop(trim, 0, 3.333, .261, .188, .028, gold)
for i in range(3):
    a = i*tau/3 + pi/2
    trim.boss(.071*cos(a), 3.333+.071*sin(a), .272, .067, gold, .45)
hoop(trim, 0, 2.861, .22, .055, .016, gold, 12)
hoop(bell, 0, 2.774, .225, .061, .016, gold, 14)
bell.lathe(0, 2.363, .223, [(.018, .14, 0x422721), (.003, .176, copper), (.028, .186, gold),
           (.054, .158, copper), (.108, .139, gold), (.124, .13, copper), (.257, .1, brass),
           (.28, .108, gold), (.313, .094, copper), (.355, .041, gold), (.381, .033, brass)], 16)
bell.boss(0, 2.354, .223, .051, gold)
bell.mould([(0, 2.493, .344), (.049, 2.544, .344), (0, 2.609, .344),
            (-.049, 2.544, .344)], .009, gold, True)


def leaf(x, y, z, a, r, red):
    # Fold seven pointed lobes up around a central vein, then close the underside.
    hue = rng.choice([0xDA2E18, 0xAC1720, 0xF4491C] if red else [0x407234, 0x829633, 0x226451])
    row = []
    for i, length in enumerate([1, .49, .85, .36, .72, .32, .34, .236, .34, .32, .72, .36, .85, .49]):
        u = a + tau*i/14
        row.append(((x + cos(u)*r*length, y + sin(u)*r*length,
                     z - .026*length), tint(hue, .97 + .31*cos(u))))
    rock.sections([row])
    rock.points[-1] += xyz((0, 0, .035))
    rock.points[-2] -= xyz((0, 0, .045))
    rock.colors[-1] = tint(hue, 1.44)


# Winter clings to the orchard side. Autumn has already crept over the eastern pier.
for s in [-1, 1]:
    vines = [[(.373, 3.327), (.615, 3.207), (.798, 3.175), (.975, 3.021), (1.121, 2.901),
              (1.184, 2.731), (1.23, 2.528), (1.27, 2.388)],
             [(1.491, 1.711), (1.395, 1.52), (1.404, 1.347), (1.332, 1.183),
              (1.328, .945), (1.242, .772), (1.098, .621), (1.165, .412), (1.195, .206)]]
    for k, vine in enumerate(vines):
        z = .27 + .056*k
        rock.mould([(x*s, y, z-.045) for x, y in vine], .032, 0x47442B)
        for j, (x, y) in enumerate(vine):
            if k and s == -1 and j in (0, 2, 3, 4):
                continue
            for l in [-1, 1]:
                r = rng.uniform(.112, .213) * (.75 if j in (0, len(vine)-1) else 1)
                top = z + l*.036 + .025*sin(j*1.3)
                if l == 1:
                    rock.mould([(x*s, y-.01, z-.045), (x*s+.039, y+.008, top+.014)], .013, 0x657D26)
                leaf(x*s + l*.039, y, top,
                     -pi/2 + l*rng.uniform(.48, 1.35), r, s > 0 or (k and j > 6))
    for x, y, z in [(1.456, .184, .337), (1.242, .553, .312), (1.47, .599, .323),
                    (1.116, 2.078, .278), (1.264, 2.09, .262), (1.312, .102, .366)]:
        for j in range(5):
            rock.boss((x + rng.uniform(-.107, .107))*s, y + rng.uniform(-.034, .034), z + .009*cos(2.37*j),
                      rng.uniform(.035, .069), rng.choice([0x677F24, 0x396042, 0xAEAA47]), .68)

for part in (rock, trim, bell):
    part.finish()
bpy.context.view_layer.update()
points = [o.matrix_world @ v.co for o in bpy.context.scene.objects for v in o.data.vertices]
low, high = ([op(p[i] for p in points) for i in range(3)] for op in (min, max))
print("Portal bounds in Blender axes", low, high)
assert abs(low[0]+1.66) < .001 and abs(high[0]-1.66) < .001
assert abs(low[2]) < .001 and abs(high[2]-3.8) < .001
assert high[1]-low[1] < .9
out.parent.mkdir(exist_ok=True, parents=True)
result = bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True,
                                    export_animations=False, export_vertex_color='MATERIAL')
assert result == {'FINISHED'}
data = out.read_bytes()
doc = json.loads(data[20:20+struct.unpack_from('<I', data, 12)[0]])
assert len(doc['meshes']) == 3 and len(doc['materials']) == 2
assert all(len(m['primitives']) == 1 for m in doc['meshes'])
print("Verified three GLB primitives", out, len(data), 'bytes')
