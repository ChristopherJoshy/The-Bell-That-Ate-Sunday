"""Rebuild Pip from the bell concept sheets. Run with blender -b --factory-startup -P tools/pip.py."""

from math import cos, sin, tau
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError("Use a new background Blender session.")

out = Path(__file__).resolve().parents[1] / "public/models/pip.glb"
out.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def surface(name, metal, rough, glow=False):
    mat = bpy.data.materials.new(name)
    tree = mat.node_tree
    mat.use_backface_culling = True
    shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = rough
    if glow:
        shader.inputs['Base Color'].default_value = (1, .82, .5, 1)
        shader.inputs['Emission Color'].default_value = (1, .68, .28, 1)
        shader.inputs['Emission Strength'].default_value = 2.1
    else:
        pigment = tree.nodes.new('ShaderNodeVertexColor')
        pigment.layer_name = 'Tint'
        tree.links.new(pigment.outputs['Color'], shader.inputs['Base Color'])
    return mat


brass = surface('HammeredBrass', .36, .34)
wool = surface('DyedWool', 0, .82)
glow = surface('Candlelight', 0, .3, True)


def xyz(p):
    # Design in the side-scroller's coordinates. glTF does the inverse at export.
    return Vector((p[0], -p[2], p[1]))


def front(x, y, z):
    return (.8*x + .6*z, y, -.6*x + .8*z)


def tint(color, gain=1):
    return tuple(min(1., ((int(color[i:i+2], 16)/255)**2.2)*gain) for i in (0, 2, 4)) + (1.,)


class Part:
    """One pivot and one draw call. Each ring carries its own painted color."""

    def __init__(self, name, pivot, mat=wool, parent=None):
        self.name, self.pivot, self.mat, self.parent = name, xyz(pivot), mat, parent
        self.points, self.faces, self.colors = [], [], []

    def rings(self, rows, closed=False):
        previous = None
        for row in rows:
            current = []
            for p, color in row:
                current.append(len(self.points))
                self.points.append(xyz(p) - self.pivot)
                self.colors.append(color)
            if previous is None:
                first = current
            else:
                self.bridge(previous, current)
            previous = current
        if closed:
            self.bridge(previous, first)
        else:
            for rim in (first, previous):
                center = len(self.points)
                self.points.append(sum((self.points[i] for i in rim), Vector()) / len(rim))
                self.colors.append(self.colors[rim[0]])
                self.faces.extend((a, rim[i-1], center) for i, a in enumerate(rim))

    def bridge(self, a, b):
        self.faces.extend((a[i-1], a[i], b[i], b[i-1]) for i in range(len(a)))

    def lathe(self, profile, count=24, shape=lambda x, y, z, a: (x, y, z)):
        self.rings([[(shape(r*sin(a), y, r*cos(a), a), tint(color))
                     for a in (tau*i/count for i in range(count))]
                    for y, r, color in profile])

    def pebble(self, center, sizes, color, turn=0, n=12, transform=lambda *p: p):
        x, y, z = center
        w, h, d = sizes

        def pos(u, v, t, _):
            return transform(x + u*w*cos(turn) - v*h*sin(turn),
                             y + v*h*cos(turn) + u*w*sin(turn), z+t*d)
        self.lathe([(sin(a), cos(a), color) for a in (-1.52, -1.15, -.65, 0, .65, 1.15, 1.52)], n, pos)

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        assert all(e.is_manifold and e.is_contiguous for e in bm.edges)
        assert all(f.calc_area() > 1e-10 for f in bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        mesh.polygons.foreach_set('use_smooth', [True]*len(mesh.polygons))
        if self.mat != glow:
            attr = mesh.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT')
            attr.data.foreach_set('color', [v for c in self.colors for v in c])
        mesh.materials.append(self.mat)
        node = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(node)
        node.location = self.pivot
        if self.parent:
            node.parent = self.parent.node
            node.location -= self.parent.pivot
        self.node = node


# Fitted, flared coat with a warm worn hem, toggle closures and leather satchel.
coat = Part('Coat', (0, .29, 0))
coat.lathe([(.185, .218, '351f21'), (.205, .26, '593021'), (.222, .261, 'c07837'),
            (.233, .26, '5a3324'), (.39, .211, '70402b'), (.57, .19, '734434'),
            (.625, .161, '361e1f')], 32,
           lambda x, y, z, a: (x*(1+.025*sin(7*a)), y+.009*sin(3*a), .87*z))
for height, depth in [(.355, .203), (.49, .181)]:
    coat.pebble((0, height, depth), (.09, .011, .013), 'e5a146', transform=front)
    for side in (-1, 1):
        coat.pebble((side*.078, height, depth-.004), (.015, .025, .018), 'ffc95c', transform=front)
coat.pebble((-.104, .352, .225), (.092, .104, .073), '8e4120', -.2)
coat.pebble((-.103, .393, .251), (.095, .054, .058), 'b55e24', -.2)
coat.pebble((-.095, .354, .303), (.022, .027, .011), 'ffd875')
coat.finish()

for side, suffix in [(-1, 'Near'), (1, 'Far')]:
    x, _, z = front(side*.12, 0, 0)
    leg = Part('Boot'+suffix, (x, .265, z))
    leg.lathe([(.082, .072, '27161c'), (.126, .084, '483034'), (.144, .098, 'ac6232'),
               (.169, .094, '57311b'), (.175, .080, '3a2323'), (.28, .077, '201619')], 16,
              lambda u, y, v, a: (x+u, y, z+v))
    leg.lathe([(0, .84, '1a1118'), (.014, .99, '221315'), (.035, 1., '9e5425'),
               (.045, .995, '37191a'), (.084, .95, '59311e'),
               (.105, .79, '804127'), (.119, .40, '54311f')], 20,
              lambda u, y, v, a: (x+.042+u*.14, y, z+.014+v*.092))
    leg.finish()

    arm = Part('Sleeve'+suffix, front(.19*side, .56, 0), parent=coat)
    arm.lathe([(.294, .068, '40201a'), (.317, .088, 'bb782c'), (.326, .089, '442527'),
               (.38, .089, '694335'), (.393, .078, 'edab4d'), (.410, .074, '4c261e'),
               (.528, .084, '74412c'), (.571, .074, '583629'), (.609, .034, '30191d')], 16,
              lambda u, y, v, a: front(u+side*(.19+(.56-y)*.30), y, v+.04*(.56-y)))
    arm.pebble((.278*side, .274, .026), (.079, .082, .081), '3a2021', transform=front)
    arm.pebble((.242*side, .28, .077), (.038, .049, .039), '603328', transform=front)
    arm.finish()

head = Part('Hood', (0, .735, 0), parent=coat)
head.pebble((.016, .872, .022), (.264, .244, .249), '100c12', n=32)
head.finish()
eyes = Part('Eyes', (.11, .862, .17), glow, head)
for x in (-.10, .10):
    eyes.pebble((x, .862, .266), (.042, .056, .036), 'ffffff', n=20, transform=front)
eyes.finish()

# The lower edge sweeps up above the eyes. The bells in Vesperwick have a
# verdigris band and a chased gold rim, echoed here at character scale.
bell = Part('Bell', (0, .735, 0), brass, head)
profile = [
    (.981, .18, '271413'), (.89, .292, '472012'), (.802, .393, '8e4319'),
    (.790, .418, 'ffc451'), (.796, .434, 'ffe082'), (.811, .435, 'ffdb69'),
    (.821, .423, 'bc651d'), (.83, .410, '6a3317'), (.869, .367, 'a36123'),
    (.896, .351, '539785'), (.914, .344, '3d7766'), (.921, .341, 'f2b24e'),
    (.933, .342, 'ffde7b'), (.945, .335, '92511c'), (.991, .326, 'be7529'),
    (1.07, .311, 'd89234'), (1.132, .292, 'dc9135'), (1.184, .264, 'd49332'),
    (1.239, .207, 'e79f46'), (1.276, .13, 'dfa343'), (1.285, .087, '71431e'),
    (1.295, .084, 'fcc25d'), (1.314, .06, 'ffdc79')]


def flute(a, h, r, color):
    peak = max(0, cos(a-.62))
    brim = max(0, min(1, (1.08-h)/.28))
    wave = sin(12*a) if .94 < h < 1.28 else 0
    shine = .86 + .10*sin(7*a+6*h) + .07*wave + .22*cos(a+.88)
    if .865 < h < .921:
        shine += .30*cos(19*a)
    radius = r*(1+.011*wave)
    return ((radius*sin(a)-.055*(h-.79), h+brim*(.188*peak**2-.023),
             radius*cos(a)), tint(color, shine))


bell.rings([[flute(tau*i/64, *p) for i in range(64)] for p in profile])
for i in range(12):
    a = .62+tau*i/12
    center, _ = flute(a, .895, .351, 'ffffff')
    bell.pebble(center, (.017, .017, .017), 'ffe47c', n=8)
bell.rings([[((-.032+(.095+.026*cos(b))*cos(a), 1.391+(.095+.026*cos(b))*sin(a),
              .026*sin(b)), tint('ffb849', .82+.29*cos(b)))
             for b in (tau*j/10 for j in range(10))]
            for a in (tau*i/32 for i in range(32))], closed=True)
bell.finish()

scarf = Part('Knot', (0, .67, 0), parent=coat)
for h, tilt, red in [(.610, -.049, 'c10f1d'), (.66, .047, 'ed1726'), (.71, -.035, 'ff3825')]:
    scarf.lathe([(h-.059, .228, '8e071e'), (h-.025, .276, red), (h+.011, .282, red),
                 (h+.041, .258, 'ff472c'), (h+.053, .222, 'a8091d')], 32,
                lambda x, y, z, a: (x*(1+(h-.66)*.55), y+tilt*sin(a), z*.95))
scarf.pebble((-.242, .69, -.01), (.098, .082, .099), 'c30717')
scarf.finish()


def ribbon(t, a, upper):
    # Narrow folded cross section. The game bends the shared edges continuously.
    length = 1.02 if upper else .82
    edge = sin(a)
    tip = max(0, (t-.87)/.13)
    x = (-.27 if upper else -.254) - t*length + .088*tip*(1-abs(edge))
    y = .683 + (.231 if upper else .053)*t - .073*sin(t*6)
    y += edge*(.047+.046*t)*(1-.13*tip)
    z = (.023 if upper else -.048)+(.053 if upper else -.077)*t+.023*cos(a)+.024*edge*sin(8*t)
    return (x, y, z), tint('fa1b21' if upper else 'bf0c19', .84+.36*edge+.09*cos(15*t))


for upper, name in [(True, 'ScarfTop'), (False, 'ScarfTip')]:
    tail = Part(name, (-.27, .683, -.015), parent=scarf)
    tail.rings([[ribbon(i/24, tau*j/12, upper) for j in range(12)] for i in range(25)])
    tail.finish()

bpy.context.view_layer.update()
meshes = list(bpy.context.scene.objects)
print('Triangles:', {o.name: len(o.data.loop_triangles) for o in meshes})
status = bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True,
                                  export_animations=False, export_vertex_color='MATERIAL')
assert status == {'FINISHED'} and out.stat().st_size > 0
print('Saved', out, out.stat().st_size, 'bytes')
