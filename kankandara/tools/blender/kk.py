"""칸칸다라 공용 Blender 도구 (bpy 5.x 모듈로 실행).  RB = Rocketbox 원본을 내려받아 둔 폴더"""
import bpy, os, math, sys
from mathutils import Vector, Matrix, Euler, Quaternion
RB=os.environ.get('RB','/tmp/dl/rbf'); OUT=os.environ.get('KKOUT','/tmp/kkout'); os.makedirs(OUT,exist_ok=True)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
class hush:
    def __enter__(s): s.o=os.dup(1); s.n=os.open(os.devnull,os.O_WRONLY); sys.stdout.flush(); os.dup2(s.n,1)
    def __exit__(s,*a): sys.stdout.flush(); os.dup2(s.o,1); os.close(s.n); os.close(s.o)
def import_rb(name):
    before=set(bpy.data.objects)
    with hush(): bpy.ops.import_scene.fbx(filepath=f'{RB}/{name}/{name}_facial.fbx')
    new=[o for o in bpy.data.objects if o not in before]
    arm=[o for o in new if o.type=='ARMATURE'][0]; me=[o for o in new if o.type=='MESH'][0]
    return arm,me
def img(path,data=False):
    i=bpy.data.images.load(path,check_existing=True)
    if data: i.colorspace_settings.name='Non-Color'
    return i
def pbr(m,color=None,normal=None,rough=.6,alpha=None,tint=None,spec=.5,sss=0,rough_tex=None,nstr=1,double=True):
    m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputMaterial'); b=nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(b.outputs[0],o.inputs[0])
    b.inputs['Roughness'].default_value=rough; b.inputs['Specular IOR Level'].default_value=spec
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.012,.006,.004)
    if isinstance(color,(tuple,list)): b.inputs['Base Color'].default_value=(*color[:3],1)
    elif color:
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=color if not isinstance(color,str) else img(color); nt.links.new(t.outputs[0],b.inputs['Base Color'])
        if alpha=='tex': nt.links.new(t.outputs[1],b.inputs['Alpha'])
    if normal:
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=normal if not isinstance(normal,str) else img(normal,True); n=nt.nodes.new('ShaderNodeNormalMap'); n.inputs[0].default_value=nstr; nt.links.new(t.outputs[0],n.inputs[1]); nt.links.new(n.outputs[0],b.inputs['Normal'])
    if rough_tex:
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=rough_tex if not isinstance(rough_tex,str) else img(rough_tex,True); nt.links.new(t.outputs[0],b.inputs['Roughness'])
    m.use_backface_culling=not double
    return b
def light(kind,loc,energy,color=(1,1,1),size=1,target=(0,0,1.4)):
    d=bpy.data.lights.new('L',kind); d.energy=energy; d.color=color
    if kind=='AREA': d.size=size
    if kind=='SPOT': d.spot_size=math.radians(size); d.spot_blend=.5; d.shadow_soft_size=.05
    o=bpy.data.objects.new('L',d); bpy.context.scene.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
def camera(loc,target,lens=50):
    s=bpy.context.scene; c=s.camera
    if not c: d=bpy.data.cameras.new('C'); c=bpy.data.objects.new('C',d); s.collection.objects.link(c); s.camera=c
    c.data.lens=lens; c.location=loc; c.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); c.data.clip_start=.01; return c
def world(col=(.02,.03,.05),s=1):
    w=bpy.context.scene.world or bpy.data.worlds.new('W'); bpy.context.scene.world=w; w.use_nodes=True; b=w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); b.inputs[0].default_value=(*col,1); b.inputs[1].default_value=s
def render(path,w=500,h=600,spp=24,expo=0):
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=spp; s.cycles.use_denoising=True; s.cycles.max_bounces=4; s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100; s.render.filepath=path; s.render.image_settings.file_format='JPEG' if path.endswith('jpg') else 'PNG'; s.view_settings.view_transform='AgX'; s.view_settings.exposure=expo; s.render.threads_mode='AUTO'
    with hush(): bpy.ops.render.render(write_still=True)
def sheet(files,out,cols,w=None):
    from PIL import Image
    ims=[Image.open(f).convert('RGB') for f in files]; W,H=ims[0].size
    if w: H=int(H*w/W); W=w; ims=[i.resize((W,H)) for i in ims]
    s=Image.new('RGB',(W*cols,H*((len(ims)+cols-1)//cols)))
    for k,i in enumerate(ims): s.paste(i,((k%cols)*W,(k//cols)*H))
    s.save(out,quality=88)
def select(*os_):
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_: o.select_set(True)
    bpy.context.view_layer.objects.active=os_[0]
