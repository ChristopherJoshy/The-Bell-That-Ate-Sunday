"""Rebuild the clock post. Run blender -b --factory-startup -P tools/letters.py."""
from math import cos, sin, pi, tau
from pathlib import Path

import bmesh
import bpy

if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError("Build only in a fresh background Blender session.")
bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[1] / "public/models/letters.glb"
out.parent.mkdir(exist_ok=True)

ink, iron, jade = '211929', '103139', '23716c'
bronze, gold, gleam = '8d4224', 'ed9f35', 'ffe690'
wine, red, vermilion = '6c1420', 'bf2120', 'f64322'


def paint(name, metal):
    mat = bpy.data.materials.new(name)
    mat.use_backface_culling = True
    nodes = mat.node_tree.nodes
    pigment = nodes.new('ShaderNodeVertexColor')
    pigment.layer_name = 'Pigment'
    shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = .48
    mat.node_tree.links.new(pigment.outputs['Color'], shader.inputs['Base Color'])
    return mat


class Part:
    """Closed, inlaid pieces in Y-up game space, batched by pivot."""
    def __init__(self):
        self.points, self.colours, self.faces = [], [], []

    def bands(self, sections):
        last = None
        for ring, tint in sections:
            first = len(self.points)
            for x, y, z in ring:
                self.points.append((x, -z, y))
                self.colours.extend([(c/255)**2.2 for c in bytes.fromhex(tint)] + [1])
            row = list(range(first, len(self.points)))
            if last:
                self.faces.extend((last[i-1], last[i], row[i], row[i-1]) for i in range(len(row)))
            else:
                start = row
            last = row
        for end in [start, last]:
            self.faces.extend((end[0], end[i], end[i+1]) for i in range(1, len(end)-1))

    def panel(self, outline, back, front, face, edge=None):
        self.bands([([(x,y,z) for x,y in outline], colour)
                    for z, colour in [(back,edge or face), (front,face)]])

    def rail(self, x, y, width, h, back, front, tint, bevel=.013):
        u, v = width/2, h/2
        b = min(u*.67,v*.67,bevel)
        self.panel([(x+dx,y+dy) for dx,dy in
                    [(-u+b,-v),(u-b,-v),(u,-v+b),(u,v-b),
                     (u-b,v),(-u+b,v),(-u,v-b),(-u,-v+b)]],back,front,tint)

    def disk(self,x,y,r,back,front,tint,n=16):
        self.panel([(x+r*cos(i*tau/n),y+r*sin(i*tau/n)) for i in range(n)],
                   back,front,tint)

    def finish(self, name, mat, origin=(0,0,0)):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        assert all(edge.is_manifold and edge.is_contiguous for edge in bm.edges)
        assert all(face.calc_area() > 1e-10 for face in bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        color = mesh.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
        color.data.foreach_set('color', self.colours)
        mesh.materials.append(mat)
        node = bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(node)
        node.location = (origin[0],-origin[2],origin[1])
        print(name,len(mesh.loop_triangles),'triangles')


metal = paint('Gilt enamel',.21)
case, letter, signal = Part(), Part(), Part()
# A turning with a flared foot, two collars and a band of polished fluting.
case.bands([([(r*cos(i*tau/20),h,r*sin(i*tau/20)) for i in range(20)],color)
            for r,h,color in [
                (.32,0,ink),(.32,.052,iron),(.303,.086,gold),(.275,.102,bronze),
                (.223,.132,jade),(.2,.16,iron),(.165,.239,iron),(.155,.25,gold),
                (.144,.277,bronze),(.109,.313,iron),(.096,.616,jade),(.155,.657,bronze),
                (.166,.68,gleam),(.156,.729,bronze),(.21,.778,iron),(.394,.834,jade)]])
for x in [-.069,0,.069]:
    case.rail(x,.452,.016,.32,.055,.115 if x==0 else .087,gold)

# The box echoes the city's round clock faces and copper arches.
for radius,h,base,back,front,color in [
        (.553,1.517,.793,-.27,.16,ink),(.514,1.509,.827,.154,.182,gold),
        (.483,1.5,.844,.176,.204,wine),(.457,1.494,.871,.198,.212,red)]:
    case.panel([(-radius,base),(radius,base)]+[
        (radius*cos(pi*i/24),h+radius*sin(pi*i/24)) for i in range(25)],
        back,front,color)
case.rail(0,.836,1.21,.098,-.284,.254,bronze)
case.rail(0,.869,1.237,.043,-.295,.271,gold)
case.rail(0,.882,1.153,.012,.267,.277,gleam)
case.rail(0,1.535,1.145,.072,-.29,.23,bronze)
case.rail(0,1.567,1.18,.035,-.281,.241,gold)
case.rail(0,1.343,.968,.275,.209,.244,ink,.047)
case.rail(0,1.485,.991,.037,.205,.257,gold)
case.rail(0,1.006,.97,.082,.205,.375,iron)
case.rail(0,1.02,.992,.032,.37,.393,gold)
# A winged clock above the stationery tray.
case.disk(0,1.764,.166,.21,.24,bronze,24)
case.disk(0,1.764,.15,.234,.253,gleam,24)
case.disk(0,1.764,.126,.247,.265,iron,24)
case.disk(0,1.764,.026,.255,.285,gleam,10)
case.rail(0,1.811,.018,.112,.26,.278,gold)
case.panel([(-.012,1.767),(-.006,1.751),(.093,1.788),(.086,1.803)],.257,.282,gold)
for s in [-1,1]:
    for i in range(3):
        x=.132+.017*(2-i)
        y=1.643+i*.052
        case.panel([(s*x,y),(s*(.263+.023*i),y+.017),(s*(.303+.031*i),y+.073),
                    (s*x,y+.037)],.206,.227,gleam if i==2 else gold)
    case.disk(s*.493,1.536,.042,.222,.245,gleam,10)
    case.disk(s*.472,.922,.025,.186,.221,gold,8)
case.finish('ClockPost',metal)

# Wax, a gilt bell impression and two layers of folded, warm ivory paper.
letter.rail(0,0,.805,.488,-.027,.023,'a45525')
letter.rail(0,.004,.782,.464,.016,.03,'efc47c')
for s in [-1,1]:
    letter.panel([(s*.386,-.222),(s*.386,.21),(.023*s,.004)],.028,.037,'fff0bd')
letter.panel([(-.376,-.219),(.376,-.219),(0,.045)],.026,.04,'ffe1a0')
letter.panel([(-.387,.219),(.387,.219),(0,-.108)],.033,.048,'b8652e')
letter.panel([(-.39,.231),(.39,.231),(0,-.081)],.038,.054,'fff8d7')
letter.disk(0,-.04,.093,.035,.073,wine,20)
letter.disk(0,-.04,.079,.07,.085,vermilion,20)
letter.disk(0,-.04,.063,.082,.093,red,16)
letter.panel([(-.041,-.061),(.041,-.061),(.019,-.016),(0,0),(-.019,-.016)],.088,.101,gleam)
letter.disk(0,-.065,.012,.09,.105,gold,8)
letter.finish('NellLetter',paint('Paper and wax',0),(0,1.279,.283))

# A hinged flag. The shaft stays on its brass pin when Pip approaches.
signal.rail(.177,0,.42,.048,-.032,.014,bronze)
signal.rail(.308,.075,.197,.177,-.038,.017,red)
signal.rail(.388,.073,.035,.196,.011,.022,gold)
signal.disk(0,0,.068,-.061,.025,bronze)
signal.disk(0,0,.042,.02,.037,gleam)
signal.finish('MailFlag',metal,(.478,1.36,.275))
bpy.context.view_layer.update()
for ob in bpy.context.scene.objects:
    print(ob.name, tuple(round(d, 4) for d in ob.dimensions))
result = bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,
                                   export_animations=False,export_vertex_color='MATERIAL')
assert result == {'FINISHED'} and out.stat().st_size > 0
print(out,out.stat().st_size,'bytes')
