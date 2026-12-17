"""Bake the Sunday bell. blender -b --factory-startup --python-exit-code 1 -P tools/bell.py"""
from pathlib import Path
from math import sin, cos, pi, tau, atan2
import bpy
import bmesh
import numpy as np
from mathutils import Vector

if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError("Run the bell generator in a new background Blender session.")
bpy.ops.wm.read_factory_settings(use_empty=True)
out=Path(__file__).resolve().parents[1]/'public/models/sunday.glb'
out.parent.mkdir(exist_ok=True)

# These dimensions are part of the cutscene rig. Geometry is designed in
# positive distance below the hanger, with the front facing the game camera.
PIVOT=.89
bronze='c07b42'
old='86502f'
deep='573227'
edge='f3af51'
gold='ffcf70'
bright='fff0b6'
blue='549187'
teal='365f60'

# Continuous weathering around the circumference. The same UVs sample the
# colour and roughness so old copper under the polish catches a softer light.
noise=np.random.default_rng(716)
def field(size,steps):
    x,y=np.meshgrid(np.arange(size)*steps/size,np.arange(size)*steps/size)
    table=noise.standard_normal((steps,steps))
    i,j=x.astype(int),y.astype(int)
    a,b=(i+1)%steps,(j+1)%steps
    dx=x-i
    dy=y-j
    return (table[i,j]*(1-dx)+table[a,j]*dx)*(1-dy)+(table[i,b]*(1-dx)+table[a,b]*dx)*dy

def image(name,rgb,linear):
    h,w,_=rgb.shape
    result=bpy.data.images.new(name,width=w,height=h,alpha=False)
    if linear:
        result.colorspace_settings.name='Non-Color'
    rgba=np.concatenate([rgb,np.ones((h,w,1))],axis=-1)
    result.pixels.foreach_set(rgba.astype(np.float32).ravel())
    result.update()
    result.pack()
    return result

def brass():
    n=512
    grit=field(n,162)*.38+field(n,342)*.29
    wear=field(n,7)*.43+field(n,16)*.41+field(n,35)*.55+field(n,71)*.48+grit
    spots=np.clip(1.94*(wear-.48),0,1)
    shine=np.clip(.91+grit*.14-.085*np.abs(wear),.36,1)
    pigment=np.stack([shine-.57*spots,shine-.084*spots,shine+.089*spots],axis=2)
    albedo=image('Hammer marks',np.clip(pigment,.09,1),False)
    orm=np.stack([np.ones_like(wear),.365+.26*spots+grit*.15,.48-.42*spots],axis=2)
    aged=image('Tarnished gilding',np.clip(orm[::2,::2],.05,1),True)
    mat=bpy.data.materials.new('Gilded bell bronze')
    mat.use_backface_culling=True
    tree=mat.node_tree
    shader=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=albedo
    tree.links.new(tex.outputs['Color'],shader.inputs['Base Color'])
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=aged
    channels=tree.nodes.new('ShaderNodeSeparateColor')
    tree.links.new(tex.outputs['Color'],channels.inputs[0])
    for i,key in [(1,'Roughness'),(2,'Metallic')]:
        tree.links.new(channels.outputs[i],shader.inputs[key])
    return mat

material=brass()
class BellMetal:
    def __init__(self,name,pivot=0):
        self.name,self.pivot=name,pivot
        self.verts,self.faces,self.tint=[],[],[]

    def pt(self,xyz,color):
        x,y,z=xyz
        self.verts.append((x,-z,self.pivot-y))
        self.tint.extend([(c/255)**2.2 for c in bytes.fromhex(color)]+[1])
        return len(self.verts)-1

    def skin(self,rings,close=False):
        for a,b in zip(rings,rings[1:]+([rings[0]] if close else [])):
            self.faces.extend((a[i-1],a[i],b[i],b[i-1]) for i in range(len(a)))
        if not close:
            for rim in (rings[0],rings[-1]):
                self.faces.extend((rim[0],rim[i],rim[i+1]) for i in range(1,len(rim)-1))

    def lathe(self,profile,sides):
        rings=[]
        for y,r,color in profile:
            row=[]
            for i in range(sides):
                a=i*tau/sides
                row.append(self.pt((r*sin(a),y,r*cos(a)),color))
            rings.append(row)
        self.skin(rings)

    def tube(self,path,radius,color,n=8,close=False):
        points=[Vector(p) for p in path]
        rings=[]
        axis=Vector((0,0,1))
        for i,p in enumerate(points):
            before=points[i-1] if i or close else p
            after=points[(i+1)%len(points)] if i+1<len(points) or close else p
            tangent=(after-before).normalized()
            if abs(axis.dot(tangent))>.99:
                axis=Vector((1,0,0))
            side=tangent.cross(axis).normalized()
            axis=side.cross(tangent).normalized()
            ring=[]
            for k in range(n):
                a=k*tau/n
                shine=color[k%len(color)] if isinstance(color,list) else color
                ring.append(self.pt(p+radius*(side*sin(a)+axis*cos(a)),shine))
            rings.append(ring)
        self.skin(rings,close)

    def boss(self,center,r,c,n=8):
        x,y,z=center
        self.skin([[self.pt((x+r*sin(a)*cos(b),y+r*sin(b),z+r*cos(a)*cos(b)),c)
                    for a in (tau*i/n for i in range(n))]
                   for b in (-1.42,-.71,0,.71,1.42)])

    def build(self):
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts,[],self.faces)
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        assert all(e.is_manifold and e.is_contiguous for e in bm.edges)
        assert all(f.calc_area()>1e-11 for f in bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        mesh.polygons.foreach_set('use_smooth',[True]*len(mesh.polygons))
        colors=mesh.color_attributes.new(name='Inlay',type='BYTE_COLOR',domain='POINT')
        colors.data.foreach_set('color',self.tint)
        uv=mesh.uv_layers.new(name='Weathering')
        coords=[]
        for poly in mesh.polygons:
            points=[self.verts[i] for i in poly.vertices]
            if abs(poly.normal.z)>.965:
                for x,z,_ in points:
                    coords.extend((x*.364,z*.364))
                continue
            # Radial faces on the handle and the cast ornaments see the
            # cylinder edge-on. Project those along their own dominant axis.
            nx,ny,nz=poly.normal
            x,y,_=poly.center
            if abs(x*nx+y*ny)<.12*(x*x+y*y)**.5:
                axis=max(range(3),key=lambda i:abs(poly.normal[i]))
                for p in points:
                    coords.extend((p[(axis+1)%3]*.364,p[(axis+2)%3]*.364))
                continue
            angles=[atan2(x,-z)/tau for x,z,h in points]
            seam=max(angles)-min(angles)>.5
            for u,(x,z,h) in zip(angles,points):
                # Cylindrical repeat for the wall, radial change across flat lips.
                v=(self.pivot-h)*.35+(.075 if self.pivot else .052)*(x*x+z*z)
                coords.extend(((u+1 if seam and u<0 else u)*3,v))
        uv.data.foreach_set('uv',coords)
        mesh.materials.append(material)
        obj=bpy.data.objects.new(self.name,mesh)
        obj.location.z=-self.pivot
        bpy.context.collection.objects.link(obj)
        return obj


shell=BellMetal('SundayBell')
clapper=BellMetal('Clapper',PIVOT)
# The inner wall returns all the way up to the shoulder. The small flat
# annulus above the clapper is closed, so low-angle shots can look inside.
profile=[
    (.382,.116,deep),(.401,.172,old),(.423,.213,edge),(.462,.226,bronze),
    (.507,.18,deep),(.537,.23,bronze),(.564,.37,old),(.604,.495,bronze),
    (.65,.664,edge),(.667,.704,gold),(.686,.709,bronze),(.703,.697,deep),
    (.725,.799,old),(.806,.926,bronze),(.924,1.038,bronze),(.974,1.071,old),
    (.991,1.106,edge),(1.015,1.115,gold),(1.037,1.111,bronze),(1.051,1.091,deep),
    (1.072,1.088,teal),(1.123,1.094,blue),(1.157,1.099,teal),
    (1.171,1.123,gold),(1.193,1.127,edge),(1.208,1.116,old),
    (1.254,1.104,bronze),(1.53,1.125,bronze),(1.81,1.165,old),
    (2.028,1.197,bronze),(2.297,1.269,bronze),(2.349,1.294,deep),
    (2.365,1.318,bronze),(2.384,1.333,bright),(2.409,1.337,edge),(2.424,1.321,deep),
    (2.453,1.324,teal),(2.508,1.368,blue),(2.603,1.462,blue),(2.637,1.498,teal),
    (2.65,1.533,bronze),(2.673,1.557,gold),(2.699,1.562,edge),(2.712,1.553,old),
    (2.731,1.559,bronze),(2.82,1.646,bronze),(2.887,1.734,old),
    (2.91,1.773,bronze),(2.934,1.796,gold),(2.959,1.799,edge),
    (2.973,1.789,deep),(2.988,1.792,old),(3.019,1.82,bronze),
    (3.064,1.825,edge),(3.09,1.813,bright),(3.1,1.791,gold)]
inside=[
    (3.1,1.713,bronze),(3.079,1.672,edge),(3.046,1.653,old),
    (2.993,1.613,deep),(2.839,1.447,old),(2.676,1.298,deep),
    (2.456,1.175,deep),(2.207,1.098,old),(1.90,1.049,deep),
    (1.342,1.009,deep),(1.12,.971,old),(.958,.846,deep),
    (.865,.665,deep),(.81,.341,old),(.795,.085,deep)]
shell.lathe(profile+inside,96)

def wall(a,h,lift=0):
    for (y,r,_),(yy,rr,_) in zip(profile,profile[1:]):
        if y<=h<=yy:
            d=r+(h-y)*(rr-r)/(yy-y)+lift
            return (sin(a)*d,h,cos(a)*d)
    raise ValueError(h)

def circle(n):
    return (tau*i/n for i in range(n))

# The load-bearing loop has a chased centre bead and smaller side ears.
shell.tube([(.251*sin(a),.243-.183*cos(a),0) for a in circle(40)],.060,
           [gold,edge,bronze,bronze,old,old,bronze,bronze,old,old,bronze,edge],12,True)
shell.tube([(.251*sin(a),.243-.183*cos(a),.058) for a in circle(40)],.0095,bright,5,True)
for s in [-1,1]:
    shell.tube([(s*.088,.478,.006),(s*.192,.485,.005),(s*.294,.543,.007),
                (s*.404,.573,.011),(s*.537,.634,.009)],.043,edge)

# Radial ribs taper down the shoulder and terminate in a rivet.
for a in circle(24):
    shell.tube([wall(a,h,.002) for h in [.711,.739,.805,.924,.968]],.016,edge,6)
    shell.boss(wall(a,1.112,.005),.032,gold,6)
    shell.boss(wall(a+.09,2.808,.003),.038,edge,6)

def star(a,h,size,n=4):
    # Cast pyramidal facets directly into the curved wall, including a hidden
    # back point below its surface. No decals and no tangent-plane gaps.
    center=shell.pt(wall(a,h,.058*size/.11),bright)
    back=shell.pt(wall(a,h,-.037),old)
    rim=[]
    for j,p in enumerate(circle(2*n)):
        r=size*(.27 if j%2 else 1.)
        rim.append(shell.pt(wall(a+sin(p)*r/1.23,h-cos(p)*r,.002),gold if j%2 else edge))
    for j,pt in enumerate(rim):
        shell.faces.extend([(rim[j-1],pt,center),(rim[j-1],pt,back)])

for a in circle(4):
    # A twelve-ray solar dial framed by alternating leaves and spires.
    def disk(x,y,lift):
        return wall(a+x/1.164,1.785+y,lift)
    shell.skin([[shell.pt(disk(r*sin(p),r*cos(p),lift),c) for p in circle(32)]
        for r,lift,c in [(.183,-.046,deep),(.211,.003,bronze),(.204,.028,gold),
                         (.168,.047,old),(.149,.069,edge),(.09,.099,gold),(.016,.111,bright)]])
    shell.tube([disk(.242*sin(p),.242*cos(p),.012) for p in circle(40)],.019,gold,6,True)
    for i,p in enumerate(circle(12)):
        r=.014 if i%2 else 0
        spike=[]
        for length,width,lift,c in [(.246,.024,-.006,bronze),(.298,.061,.019,edge),
            (.363,.045,.022,gold),(.41 if i%2 else .49,.001,.002,edge)]:
            x=length*sin(p)+r*cos(p)
            y=length*cos(p)-r*sin(p)
            spike.append([shell.pt(disk(x+u*width*cos(p),y-u*width*sin(p),lift+width*v),t)
                          for u,v,t in [(1,0,c),(0,.81,bright),(-1,0,c),(0,-.95,old)]])
        shell.skin(spike)
    star(a+pi/4,1.78,.234,8)
    for s in [-1,1]:
        star(a+s*.568,1.496,.096)
        star(a+s*.531,2.069,.133)
        shell.boss(wall(a+s*.706,1.31,.004),.025,gold,6)
        shell.boss(wall(a+s*.668,2.242,.009),.029,gold,6)

# Double helix of gold wire over the oxidized skirt.
for s in [-1,1]:
    shell.tube([wall(a,2.546+s*.067*sin(12*a),.007+s*.013*cos(12*a))
                for a in circle(216)],.014,edge if s<0 else gold,6,True)
for a in circle(24):
    shell.boss(wall(a+tau/48,2.547,.006),.031,bright,6)

# The second mesh includes its own stem. Its origin sits inside the hanger,
# allowing an independent lag and impact around the local Z axis.
shell.lathe([(.748,.207,deep),(.89,.134,bronze),(.926,.105,gold)],16)
clapper.lathe([
    (.836,.058,old),(.9,.077,bronze),(1.006,.088,old),(1.087,.123,edge),
    (1.13,.125,bright),(1.185,.095,bronze),(1.213,.075,deep),(2.674,.081,old),
    (2.727,.134,bronze),(2.769,.135,gold),(2.787,.096,old),
    (2.874,.099,bronze),(2.922,.163,edge),(2.988,.172,old),
    (3.038,.186,bronze),(3.109,.293,edge),(3.159,.324,bronze),(3.243,.369,old),
    (3.296,.386,bronze),(3.321,.412,edge),(3.349,.417,bright),(3.378,.404,old),
    (3.472,.397,bronze),(3.578,.363,bronze),(3.658,.311,edge),
    (3.719,.221,bronze),(3.745,.123,deep),(3.798,.104,edge),
    (3.844,.081,gold),(3.892,.027,bronze)],40)

objects=[shell.build(),clapper.build()]
bpy.context.view_layer.update()
for ob in objects:
    print(ob.name,len(ob.data.loop_triangles),'triangles',tuple(round(v,4) for v in ob.dimensions))
result=bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,
    export_animations=False,export_vertex_color='ACTIVE')
assert result=={'FINISHED'} and out.stat().st_size>0
print('Saved',out,out.stat().st_size,'bytes')
