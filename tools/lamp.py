"""Blender 5.2: blender -b --factory-startup --python-exit-code 1 -P tools/lamp.py"""
from pathlib import Path
from math import cos, sin, tau
import bpy
import bmesh
from mathutils import Vector

if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError("Build the lamp in an empty background Blender session.")
bpy.ops.wm.read_factory_settings(use_empty=True)
target = Path(__file__).resolve().parents[1] / "public/models/lamp.glb"
target.parent.mkdir(exist_ok=True)

iron, verdigris, bronze, gold, lip = '25333a', '33615d', '996036', 'daa356', 'ffce71'
shade, blue, leaf, amber = '392522', '28454a', '768738', 'd4a336'


class Casting:
    """Coordinates here are in the exported Y-up game space."""
    def __init__(self):
        self.verts, self.faces, self.colors = [], [], []

    def point(self, p, color, brightness=1):
        self.verts.append((p[0], -p[2], p[1]))
        self.colors.extend([min(1, (v/255)**2.2*brightness) for v in bytes.fromhex(color)]+[1])
        return len(self.verts)-1

    def join(self, rings, closed=False):
        for a,b in zip(rings, rings[1:] + ([rings[0]] if closed else [])):
            self.faces.extend((a[i-1], a[i], b[i], b[i-1]) for i in range(len(a)))
        if not closed:
            for end in (rings[0],rings[-1]):
                self.faces.extend((end[0], end[i], end[i+1]) for i in range(1,len(end)-1))

    def lathe(self, profile, x=0., z=0., n=20, phase=0., relief=0.):
        rings=[]
        for y,r,c in profile:
            rim=[]
            for i in range(n):
                a=phase+tau*i/n
                d=r*(1+relief*cos(8*a))
                rim.append(self.point((x+d*sin(a),y,z+d*cos(a)),c,.86+.22*cos(a-.6)+.1*sin(5*a+y)))
            rings.append(rim)
        self.join(rings)

    def bead(self,x,y,z,r,c,stretch=1.):
        self.lathe([(y+r*stretch*sin(a),r*cos(a),c) for a in (-1.41,-.77,0,.77,1.41)],x,z,8)

    def tube(self,points,r,color,n=6,closed=False):
        rings=[]
        path=list(map(Vector,points))
        axis=Vector((0,0,1))
        for i,p in enumerate(path):
            prev=path[(i-1)%len(path)] if i or closed else p
            nxt=path[(i+1)%len(path)] if i<len(path)-1 or closed else p
            tangent=(nxt-prev).normalized()
            if abs(axis.dot(tangent))>.97:
                axis=Vector((1,0,0))
            u=axis.cross(tangent).normalized()
            axis=tangent.cross(u).normalized()
            ring=[]
            for j in range(n):
                a=tau*j/n
                pos=p+r*(u*cos(a)+axis*sin(a))
                ring.append(self.point(pos,color,1+.19*sin(a)))
            rings.append(ring)
        self.join(rings,closed)

    def scroll(self,controls,r,color,z=0.):
        pts=[Vector((x,y,z)) for x,y in controls]
        path=[]
        for i in range(len(pts)-1):
            a,b,c,d=pts[max(i-1,0)],pts[i],pts[i+1],pts[min(i+2,len(pts)-1)]
            for j in range(4):
                t=j*.25
                path.append(.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
        self.tube(path+[pts[-1]],r,color,8)

    def finish(self,name,lit=False):
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts,[],self.faces)
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        assert all(e.is_manifold and e.is_contiguous for e in bm.edges)
        assert all(f.calc_area()>1e-11 for f in bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        mesh.polygons.foreach_set('use_smooth',[not lit]*len(mesh.polygons))
        attr=mesh.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT')
        attr.data.foreach_set('color',self.colors)
        mat=bpy.data.materials.new(name)
        tree=mat.node_tree
        shader=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
        node=tree.nodes.new("ShaderNodeVertexColor")
        node.layer_name='Tint'
        tree.links.new(node.outputs['Color'],shader.inputs['Base Color'])
        shader.inputs['Metallic'].default_value=.08 if lit else .48
        shader.inputs['Roughness'].default_value=.25 if lit else .385
        if lit:
            shader.inputs['Emission Color'].default_value=(1,.38,.058,1)
            shader.inputs['Emission Strength'].default_value=1.18
        mesh.materials.append(mat)
        ob=bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(ob)
        return ob


cast,glass=Casting(),Casting()
# Each rounded lip has a warm worn edge and a cool recessed fillet.
cast.lathe([
    (0,.421,iron),(.027,.433,bronze),(.061,.433,iron),(.091,.414,blue),(.104,.418,gold),
    (.13,.393,bronze),(.176,.325,iron),(.199,.31,verdigris),(.211,.309,bronze),
    (.228,.296,shade),(.247,.286,iron),(.564,.275,blue),(.577,.297,bronze),(.594,.31,lip),
    (.607,.309,bronze),(.644,.274,iron),(.663,.252,verdigris),(.677,.251,gold),
    (.718,.212,bronze),(.767,.184,iron),(.865,.142,blue),(.992,.133,iron),
    (1.062,.173,verdigris),(1.096,.193,bronze),(1.112,.194,gold),(1.125,.17,bronze),
    (1.152,.155,shade),(1.188,.154,bronze),(1.211,.158,lip),(1.23,.138,iron),
    (1.427,.115,iron),(1.469,.132,bronze),(1.489,.134,gold),(1.512,.106,verdigris),
    (1.535,.094,iron),(2.631,.083,blue),(2.671,.137,bronze),(2.692,.14,lip),
    (2.713,.13,shade),(2.749,.097,blue),(2.91,.102,iron),(2.974,.139,bronze),
    (3.009,.205,shade),(3.051,.218,bronze),(3.079,.207,gold),(3.116,.161,bronze),
    (3.155,.13,iron),(3.246,.111,blue),(3.327,.147,bronze),(3.358,.158,lip),
    (3.385,.147,bronze),(3.426,.082,iron),(3.484,.074,blue),(3.523,.124,gold),
    (3.559,.143,iron),(3.622,.12,bronze),(3.707,.056,gold),(3.751,.066,lip),
    (3.781,.045,bronze),(4,.005,gold)],n=24,relief=.018)

# Relief panels, octagonal foot bolts and raised flutes.
for i in range(8):
    a=tau*i/8
    def radial(radius,y,angle=a):
        return radius*sin(angle),y,radius*cos(angle)
    x,_,z=radial(.367,.1)
    cast.lathe([(.111,.03,iron),(.136,.033,bronze),(.162,.029,gold),(.168,.023,lip)],x,z,6)
    cast.tube([radial(.116,1.504),radial(.09,1.566),radial(.081,2.613),radial(.114,2.666)],.012,bronze)
    cast.tube([radial(.21,.695),radial(.164,.804),radial(.133,.941),radial(.146,1.039)],.016,bronze)
    cast.bead(*radial(.198,3.051),.028,gold,1.15)
    tracery=[(0,.264),(-.19,.322),(-.194,.393),(-.135,.407),(-.168,.453),(0,.551),
             (.168,.453),(.135,.407),(.194,.393),(.19,.322)]
    cast.tube([radial(.286-(y-.264)*.033,y,a+angle) for angle,y in tracery],.012,gold,5,True)

# Forged crook and tendrils. Put the polished line on the front of the iron.
arm=[(.069,2.234),(.176,2.632),(.423,2.987),(.795,3.185),(1.008,3.158),
     (1.139,3.019),(1.089,2.896),(.982,2.9),(.958,2.987),(1.007,3.017)]
cast.scroll(arm,.051,bronze)
cast.scroll([(.076,2.259),*arm[1:-1],(.986,3.012)],.012,lip,.045)
for points in (
    [(.087,3.059),(.254,3.186),(.481,3.2),(.751,3.219),(.934,3.19)],
    [(.643,3.21),(.475,3.183),(.356,3.304),(.417,3.366),(.455,3.322)],
    [(.421,3.188),(.457,3.099),(.404,2.975),(.296,2.959),(.245,3.023),(.303,3.078),(.342,3.052)],
    [(.423,2.998),(.452,2.87),(.571,2.833),(.633,2.945),(.594,2.969)],
    [(.167,2.623),(.261,2.465),(.406,2.49),(.432,2.596),(.353,2.643),(.306,2.572),(.342,2.549)],
    [(.205,2.562),(.192,2.408),(.277,2.354),(.302,2.396)]):
    cast.scroll(points,.024,bronze,.013)
    cast.bead(*points[-1],.014,.031,gold)

# Three interlocking links, then the lantern's pin, ribbed cap and finial.
x=.98
for i in range(3):
    angle=.21 if i%2==0 else 1.25
    link=[(x+.041*cos(a)*cos(angle),2.907-.097*i+.072*sin(a),.041*cos(a)*sin(angle))
          for a in (tau*j/16 for j in range(16))]
    cast.tube(link,.014,gold,6,True)
cast.lathe([(2.416,.203,iron),(2.441,.247,bronze),(2.468,.257,lip),(2.493,.238,bronze),
            (2.598,.101,blue),(2.607,.118,bronze),(2.628,.114,gold),(2.639,.064,iron),
            (2.685,.042,bronze),(2.702,.034,lip)],x,n=8,phase=tau/16)
cast.lathe([(1.729,.007,gold),(1.789,.045,bronze),(1.824,.064,gold),(1.865,.036,iron),
            (1.892,.077,gold),(1.935,.083,bronze),(2.015,.196,bronze),(2.032,.215,lip),
            (2.055,.201,bronze),(2.068,.184,iron)],x,n=8,phase=tau/16)
glass.lathe([(2.04,.176,'ff731e'),(2.24,.195,'fff4ad'),(2.44,.211,'ff9527')],x,n=8,phase=tau/16)
for i in range(8):
    a=tau*(i+.5)/8
    def panel(r,y,k=0):
        return (x+r*sin(a+k),y,r*cos(a+k))
    cast.tube([panel(.182,2.047),panel(.215,2.439),panel(.241,2.474),panel(.104,2.597)],.014,bronze)
    cast.bead(*panel(.248,2.463),.022,gold,1.84)
    for side in (-1,1):
        cast.tube([panel(.206,2.265),panel(.198,2.357,.115*side),panel(.199,2.419,.391*side)],.009,bronze,5)

# A creeping vine wraps the pole, with folded leaf blades along its stem.
vine=[]
for i in range(41):
    y=.586+i*.044
    r=.128+.18*max(0,1.24-y)
    a=2.42+i*.252
    vine.append(Vector((r*sin(a),y,r*cos(a))))
cast.tube(vine,.016,'655a2c')
for i in range(1,39,2):
    p=vine[i]
    d=(-1)**(i//2)
    axis=Vector((d*.125,-.082+.049*cos(i),.036))
    side=Vector((.038,d*.051,.011))
    cast.join([[cast.point(p+axis*t+side*u*k+Vector((0,0,v*k*.021)),c)
        for u,v,c in ((1,0,leaf),(0,1,amber),(-1,0,leaf),(0,-1,'435330'))]
        for t,k in ((0,.11),(.35,1),(.61,.83),(1,.033))])

objects=[cast.finish('Belfry ironwork'), glass.finish('Honeyglass',True)]
bpy.context.view_layer.update()
for obj in objects:
    print(obj.name,len(obj.data.loop_triangles),'triangles',tuple(round(n,4) for n in obj.dimensions))
result=bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True,
    export_animations=False,export_vertex_color='MATERIAL')
assert result=={'FINISHED'} and target.stat().st_size>0
print('Exported',target,target.stat().st_size,'bytes')
