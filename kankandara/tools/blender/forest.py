"""숲 모델. 줄기, 가지 카드, 조릿대, 바위는 여기서 만들고 고사리, 풀, 뿌리, 통나무는 Poly Haven Pine Forest(CC0)에서 가져온다.
python forest.py leaf  → 가지 그림판(assets/tex/leaf.webp, leaf_n.webp)
python forest.py build → assets/glb/forest.glb (재질은 이름만 있고 그림은 게임이 붙인다)"""
import sys, os, json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kk import *; import numpy as np
from mathutils import noise as MN
H=os.path.dirname(os.path.abspath(__file__)); A=os.path.join(H,'../../assets'); PK='/tmp/dl/pine/out/g/'; R=np.random.default_rng(5)
class MB:
    """정점, 면, UV, 색(r=그늘, g=이끼, b=바람), 노멀을 모아 한 번에 메시로 만든다"""
    def __init__(s): s.v=[];s.f=[];s.uv=[];s.c=[];s.m=[];s.n=[];s.mats=[]
    def mat(s,n):
        if n not in s.mats: s.mats.append(n)
        return s.mats.index(n)
    def add(s,v,f,uv,c,mat,n=None):
        o=len(s.v); s.v+=[tuple(x) for x in v]; s.uv+=[tuple(x) for x in uv]; s.c+=[tuple(x) for x in c]; k=s.mat(mat); s.n+=[tuple(x) for x in n] if n is not None else [None]*len(v)
        for q in f: s.f.append([o+i for i in q]); s.m.append(k)
    def tri(s): return sum(len(f)-2 for f in s.f)
    def obj(s,name,smooth=True):
        me=bpy.data.meshes.new(name); me.from_pydata(s.v,[],s.f); 
        for m in s.mats: me.materials.append(bpy.data.materials.get(m) or bpy.data.materials.new(m))
        me.polygons.foreach_set('material_index',s.m); me.polygons.foreach_set('use_smooth',[smooth]*len(s.f))
        l=np.zeros(len(me.loops),int); me.loops.foreach_get('vertex_index',l); u=me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv',np.array(s.uv,float)[l].ravel())
        ca=me.color_attributes.new('Color','FLOAT_COLOR','POINT'); c=np.ones((len(s.v),4)); c[:,:3]=np.array(s.c,float)[:,:3]; ca.data.foreach_set('color',c.ravel()); me.update()
        if any(x is not None for x in s.n):
            vn=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('normal',vn); vn=vn.reshape(-1,3)
            for i,x in enumerate(s.n):
                if x is not None: vn[i]=x
            me.normals_split_custom_set_from_vertices(vn)
        o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
# ---------- 가지 그림판 ----------
def needle_twig(V,F,p,d,up,L,nl,dens,droop,cone=.55):
    p=Vector(p); d=Vector(d).normalized(); up=Vector(up); n=max(2,int(L*dens)); st=L/n; pts=[]
    for i in range(n):
        d=(d+Vector((0,0,-droop*st))+Vector(R.normal(0,.05,3))*.5).normalized(); p=p+d*st; pts.append((p.copy(),d.copy())); t=i/n
        s=d.cross(up).normalized(); u=s.cross(d)
        for k in range(5):
            a=R.uniform(0,6.28); o=s*math.cos(a)+u*math.sin(a)*.6; q=(d*(1-cone)+o*cone).normalized(); l=nl*R.uniform(.7,1.15)*(1-.35*t); w=q.cross(Vector((0,0,1))); w=(w.normalized() if w.length>.01 else s)*.0028; i0=len(V); V+=[p-w,p+w,p+q*l]; F.append((i0,i0+1,i0+2))
    return pts
def stem(V,F,pts,r0,r1):
    n=len(pts); o=len(V)
    for i,(p,d) in enumerate(pts):
        r=r0+(r1-r0)*i/max(1,n-1); s=d.cross(Vector((0,0,1))); s=s.normalized() if s.length>.01 else Vector((1,0,0)); u=s.cross(d)
        for k in range(5): a=k*1.2566; V.append(p+s*math.cos(a)*r+u*math.sin(a)*r)
    for i in range(n-1):
        for k in range(5): a=o+i*5+k; b=o+i*5+(k+1)%5; F.append((a,b,b+5,a+5))
def mk(V,F,mat,name='x'):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V],[],F); me.materials.append(mat); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
def emat(name,col,var=.25,normal=False):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputMaterial')
    if normal:
        g=nt.nodes.new('ShaderNodeNewGeometry'); ma=nt.nodes.new('ShaderNodeVectorMath'); ma.operation='MULTIPLY_ADD'; ma.inputs[1].default_value=(.5,.5,.5); ma.inputs[2].default_value=(.5,.5,.5); e=nt.nodes.new('ShaderNodeEmission'); nt.links.new(g.outputs['Normal'],ma.inputs[0]); nt.links.new(ma.outputs[0],e.inputs[0]); nt.links.new(e.outputs[0],o.inputs[0]); return m
    b=nt.nodes.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value=.8; b.inputs['Specular IOR Level'].default_value=.1; ob=nt.nodes.new('ShaderNodeObjectInfo'); g=nt.nodes.new('ShaderNodeNewGeometry'); h=nt.nodes.new('ShaderNodeHueSaturation'); h.inputs['Color'].default_value=(*col,1); mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value=1-var; mr.inputs['To Max'].default_value=1+var; nt.links.new(g.outputs['Random Per Island'],mr.inputs[0]); nt.links.new(mr.outputs[0],h.inputs['Value']); nt.links.new(h.outputs[0],b.inputs['Base Color']); nt.links.new(b.outputs[0],o.inputs[0]); return m
def leaf():
    """2x2 판: 삼나무 가지(위), 솔가지(위), 죽은 가지, 조릿대 잎"""
    tiles=[]
    def scene(kind):
        reset(); V,F,B,G=[],[],[],[]
        if kind in('sugi','pine'):
            main=[]; p=Vector((-1.18,0,0)); d=Vector((1,0,.02))
            for i in range(40): d=(d+Vector((0,R.normal(0,.03),R.normal(0,.03)))).normalized(); p=p+d*.058; main.append((p.copy(),d.copy()))
            stem(B,G,main,.017,.003)
            for i in range(3,40):
                t=i/40; pp,dd=main[i]
                for sgn in((1,-1) if kind=='sugi' else ((1,) if i%2 else (-1,))):
                    if R.random()<.1: continue
                    L=(.70 if kind=='sugi' else .62)*max(.08,math.sin(math.pi*min(1,.12+t*.95)))**.7*R.uniform(.65,1.1); L=min(L,.98-abs(pp.y)); an=R.uniform(.65,1.05); sd=Vector((math.cos(an),sgn*math.sin(an),R.normal(0,.12)))
                    if kind=='sugi':
                        q=needle_twig(V,F,pp,sd,(0,0,1),L,.034,95,0,.42); stem(B,G,q[::4],.005,.002)
                        for j in range(6,len(q),7):
                            s2=1 if (j//7)%2 else -1; b=q[j]; e=Vector((b[1].x*.75-b[1].y*s2*.6,b[1].y*.75+b[1].x*s2*.6,R.normal(0,.1))); l2=L*.38*(1-j/len(q))+.05; r=needle_twig(V,F,b[0],e,(0,0,1),l2,.03,95,0,.42)
                    else:
                        q=needle_twig(B,G,pp,sd,(0,0,1),L,.004,30,0,.1); stem(B,G,q[::3],.006,.0025)
                        for j in range(4,len(q),4):
                            for s2 in(1,-1):
                                b=q[j]; e=Vector((b[1].x*.8-b[1].y*s2*.6,b[1].y*.8+b[1].x*s2*.6,R.normal(0,.15))); needle_twig(V,F,b[0],e,(0,0,1),.10,.095,150,0,.45)
                        needle_twig(V,F,q[-1][0],q[-1][1],(0,0,1),.1,.1,160,0,.45)
            mk(V,F,emat('n',(.075,.115,.045) if kind=='sugi' else (.07,.105,.055),.35)); 
        elif kind=='dead':
            def br(p,d,L,r,dep):
                q=[]; n=max(4,int(L/.05)); p=Vector(p); d=Vector(d)
                for i in range(n): d=(d+Vector(R.normal(0,.09,3))).normalized(); p=p+d*L/n; q.append((p.copy(),d.copy()))
                stem(B,G,q,r,r*.25)
                if dep:
                    for i in range(1,n):
                        if R.random()<.62: s=R.choice([-1,1]); b=q[i]; e=Vector((b[1].x*.7-b[1].y*s*.75,b[1].y*.7+b[1].x*s*.75,R.normal(0,.2))); l=L*R.uniform(.18,.42)*(1-i/n*.5); l=min(l,.9-abs(b[0].y)); br(b[0],e,l,r*.45,dep-1)
            br((-1.18,0,0),(1,0,0),2.3,.02,3)
        if B: mk(B,G,emat('b',(.16,.12,.085) if kind!='dead' else (.24,.21,.18),.1))
        if kind=='sasa':
            # 조릿대 잎 세 장(가장자리가 하얗게 마른다)
            from PIL import Image, ImageDraw
            N=1024; im=Image.new('RGBA',(N,N),(0,0,0,0)); a=np.zeros((N,N,4)); yy,xx=np.mgrid[0:N,0:N]/N; nm=np.dstack([np.full((N,N),.5),np.full((N,N),.5),np.ones((N,N))])
            for k in range(3):
                cx=(k+.5)/3; t=1-yy; wd=np.interp(t,[0.02,.06,.16,.34,.6,.85,.985],[.004,.004,.10,.142,.125,.06,0]); x=(xx-cx); ins=(np.abs(x)<wd)&(t>.02); e=np.clip((wd-np.abs(x))/np.maximum(wd,.02),0,1); vein=.5+.5*np.sin(x*380); rib=np.abs(x)<.0045; n=np.array([MN.noise(Vector((i*.02+k*9,0,0))) for i in range(N)])[:,None]
                g=np.array([.11,.19,.065])*(1+.12*vein[...,None])*(1+.25*n[...,None]); dry=np.clip((.30+.10*n-e)/.09,0,1); col=g*(1-dry[...,None])+np.array([.62,.56,.40])*dry[...,None]*(.8+.2*vein[...,None]); col=np.where(rib[...,None],np.array([.42,.44,.22]),col); st=(t<.165)&(np.abs(x)<.0045); col=np.where(st[...,None],np.array([.33,.30,.13]),col)
                a[ins]=np.dstack([col,np.ones((N,N))])[ins]; nm[ins,0]=(.5+.3*x/np.maximum(wd,.01)+.06*np.cos(x*380))[ins]
            return a,nm
        s=bpy.context.scene; s.render.film_transparent=True; c=camera((0,0,3),(0,0,0),50); c.data.type='ORTHO'; c.data.ortho_scale=2.42; c.rotation_euler=(0,0,0); world((1,1,1),1.0); light('SUN',(0.5,.6,3),1.6,target=(0,0,0)); s.view_settings.view_transform='Standard'
        out=[]
        for ps in('c','n'):
            if ps=='n':
                for o in bpy.data.objects:
                    if o.type=='MESH': o.data.materials[0]=emat('nn',(1,1,1),0,True)
                s.view_settings.view_transform='Raw'; s.sequencer_colorspace_settings.name='Non-Color' if hasattr(s,'sequencer_colorspace_settings') else ''
            f=f'{OUT}/leaf_{kind}_{ps}.png'; s.render.engine='CYCLES'; s.cycles.samples=24; s.cycles.use_denoising=False; s.render.resolution_x=s.render.resolution_y=1024; s.render.filepath=f; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'; s.cycles.max_bounces=2
            with hush(): bpy.ops.render.render(write_still=True)
            from PIL import Image; out.append(np.asarray(Image.open(f).convert('RGBA'),float)/255)
        return out[0],out[1][...,:3]
    from PIL import Image; from scipy import ndimage as nd
    K=['sugi','pine','dead','sasa']; col=np.zeros((2048,2048,4)); nm=np.zeros((2048,2048,3)); nm[...]=(.5,.5,1)
    for i,k in enumerate(K):
        c,n=scene(k); c=np.array(c); al=c[...,3]; m=al>.5
        if m.any(): ix=nd.distance_transform_edt(al<.55,return_distances=False,return_indices=True); c[...,:3]=c[ix[0],ix[1]][...,:3]; n=n[ix[0],ix[1]]
        y,x=(i//2)*1024,(i%2)*1024; col[y:y+1024,x:x+1024]=c; nm[y:y+1024,x:x+1024]=n
    col=Image.fromarray((col.clip(0,1)*255).astype('uint8')); col.resize((1024,1024),Image.LANCZOS).save(A+'/tex/leaf.webp',quality=86,method=6,exact=True)
    n=nm.copy(); n[...,2]=.8; Image.fromarray((n.clip(0,1)*255).astype('uint8')).resize((512,512),Image.LANCZOS).save(A+'/tex/leaf_n.webp',quality=82,method=6); print('leaf ok')
T={'sugi':(.008,.60,.498,.87),'pine':(.512,.62,.998,.895),'dead':(.006,.02,.375,.485),'sasa':(.5,0,1,.5)}
# ---------- 나무 ----------
def fb(x,y,z,o=4): return MN.fractal(Vector((x,y,z)),1.0,2.0,o)
def trunk(b,mat,hgt,r0,seg,rings,seed,flare,bend,uv,taper=.8,top=1.0,moss=1.0):
    ph=R.uniform(0,6.28,4); nl=int(R.integers(5,8)); v=[];uvs=[];c=[]; zs=[0,.06,.14,.26,.45,.75,1.2,1.9,2.9,4.2,5.8,7.6,9.6,12,14.5,17,20][:rings]; zs=[-.35]+zs; zs=[min(z,hgt*top) for z in zs if z<hgt*top]+[hgt*top]; ax=[]
    for z in zs:
        t=max(0,z)/hgt; cx=bend*math.sin(t*2.2+ph[0])*t*2+ .04*math.sin(z*.9+ph[1])*min(1,z); cy=bend*math.cos(t*1.8+ph[2])*t*2-bend*math.cos(ph[2])*t*2; ax.append((cx,cy,z)); rr=r0*(1-t*taper); fl=flare*math.exp(-max(0,z)*2.6)*r0
        for k in range(seg+1):
            a=k/seg*6.28318; lob=(max(0,math.sin(a*nl/2*2/2+ph[3])+.35*math.sin(a*3+ph[1])))**1.3; nn=fb(math.cos(a)*1.3+seed*7,math.sin(a)*1.3,z*.35)*.09*r0+fb(math.cos(a)*4+seed,math.sin(a)*4,z*.8)*.03*r0; r=rr+fl*(.35+lob)+nn; r+=(.25*r0 if z<0 else 0)
            v.append((cx+math.cos(a)*r,cy+math.sin(a)*r,z)); uvs.append((k/seg*uv[0],z*uv[1])); mo=moss*max(0,min(1,math.exp(-max(0,z)*.75)*1.25+.35*math.sin(a+ph[0])*math.exp(-max(0,z)*.22)+fb(math.cos(a)*2,math.sin(a)*2+seed,z*.8)*.5-.1)); c.append((.42+.58*min(1,max(0,z+.1)/.55),mo,0))
    n=seg+1; f=[(i*n+k,i*n+k+1,(i+1)*n+k+1,(i+1)*n+k) for i in range(len(zs)-1) for k in range(seg)]; b.add(v,f,uvs,c,mat); return ax
def axat(ax,z):
    for i in range(len(ax)-1):
        if ax[i+1][2]>=z: a,b=ax[i],ax[i+1]; t=(z-a[2])/max(1e-6,b[2]-a[2]); return Vector((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,z))
    return Vector(ax[-1])
def card(b,p,yaw,pitch,L,W,tile,roll,bend=.25,seg=2,ao=(.45,1),mat='leaf'):
    """줄기에서 뻗는 가지 한 장. roll로 눕히거나 세운다"""
    d=Vector((math.cos(yaw)*math.cos(pitch),math.sin(yaw)*math.cos(pitch),math.sin(pitch))); s=Vector((-math.sin(yaw),math.cos(yaw),0)); u=s.cross(d); u=-u if u.z<0 else u; w=s*math.cos(roll)+u*math.sin(roll); x0,y0,x1,y1=T[tile]; e=.004; v=[];uv=[];c=[];n=[]
    for i in range(seg+1):
        t=i/seg; q=p+d*(L*t)+Vector((0,0,-bend*L*t*t))
        for sg in(-1,1): v.append(q+w*sg*W/2); uv.append((x0+e+(x1-x0-2*e)*t,y0+e+(y1-y0-2*e)*(.5+.5*sg))); a=ao[0]+(ao[1]-ao[0])*t; c.append((a,0,t)); n.append(((u*.75+d*.5*t+Vector((0,0,.35))).normalized()))
    b.add(v,[(i*2,i*2+1,i*2+3,i*2+2) for i in range(seg)],uv,c,mat,n)
def tree(name,kind,lod,seed):
    global R; R=np.random.default_rng(seed); b=MB(); r0=.3
    if kind=='sugi': hgt=R.uniform(18,22); ax=trunk(b,'bark_s',hgt,r0,[22,8][lod],[17,9][lod],seed,.62,.25,(2,.5),.86)
    elif kind=='fir': hgt=R.uniform(16,20); ax=trunk(b,'bark_f',hgt,r0,[20,8][lod],[17,9][lod],seed,.42,.35,(2,.55),.86)
    elif kind=='pine': hgt=R.uniform(14,17); ax=trunk(b,'bark_p',hgt,r0,[20,8][lod],[17,9][lod],seed,.38,1.1,(2,.55),.75)
    elif kind=='snag': hgt=R.uniform(6,8); ax=trunk(b,'log',hgt,r0*.95,[16,7][lod],[13,8][lod],seed,.35,.5,(2,.6),.55,1,.7)
    k=[1,.55][lod]
    # 아래쪽 마른 가지
    if kind!='snag':
        for i in range(int([11,4][lod]*(1.4 if kind=='fir' else 1))): z=R.uniform(1.7,6.2); card(b,axat(ax,z),R.uniform(0,6.28),R.uniform(-.35,.15),R.uniform(.7,1.9),R.uniform(.5,1.1),'dead',R.uniform(-1.2,1.2),.12,1,(.7,.9))
    else:
        for i in range([9,4][lod]): z=R.uniform(1.4,hgt*.95); card(b,axat(ax,z),R.uniform(0,6.28),R.uniform(-.2,.5),R.uniform(.9,2.6),R.uniform(.7,1.6),'dead',R.uniform(-1.2,1.2),.05,1,(.7,.9))
    if kind in('sugi','fir'):
        z0=hgt*R.uniform(.30,.36); n=int((70 if kind=='sugi' else 60)*k); ya=R.uniform(0,6)
        for i in range(n):
            t=(i+R.uniform(0,.9))/n; z=z0+(hgt*.985-z0)*t; L=(3.7 if kind=='sugi' else 3.3)*(1-t)**.7*R.uniform(.75,1.15)*(.55+.45*min(1,t*5))+.7; L*=1/ (k**.35); ya+=2.4; pit=(-.18+.75*t if kind=='sugi' else -.3+.5*t)+R.normal(0,.1); p=axat(ax,z); wd=L*R.uniform(.50,.66); card(b,p,ya,pit,L,wd,'sugi',R.normal(0,.35),.22,[2,1][lod])
            if lod==0 or i%2: card(b,p,ya+R.normal(0,.2),pit-.05,L*.92,wd*.8,'sugi',1.35+R.normal(0,.25),.25,[2,1][lod])
    elif kind=='pine':
        for i in range(int(17*k)):
            t=i/(17*k); z=hgt*(.5+.5*t); ya=i*2.4+R.normal(0,.4); L=R.uniform(1.6,3.2)*(1-.45*t); p=axat(ax,z); d=Vector((math.cos(ya),math.sin(ya),.35)); 
            if lod==0: card(b,p,ya,.2,L,.9,'dead',R.uniform(-.5,.5),0,1,(.6,.8))
            for j in range(3 if lod==0 else 2): q=p+d*L*(.45+.25*j); card(b,q-d*.7,ya+R.normal(0,.9),.25+R.normal(0,.2),R.uniform(1.5,2.3)/k**.3,R.uniform(.9,1.35)/k**.3,'pine',R.normal(0,.5) if j%2==0 else 1.4,.08,1)
    return b.obj(f'{name}_l{lod}')
def sapling(name,seed):
    global R; R=np.random.default_rng(seed); b=MB(); h=R.uniform(2.4,3.2); ax=trunk(b,'bark_f',h,.035,6,8,seed,.2,.3,(1,.6),.8,1,.3)
    for i in range(26): t=i/26; z=.18+(h*.96-.18)*t; L=(1.15*(1-t)**.8+.22)*R.uniform(.8,1.15); card(b,axat(ax,z),i*2.4,-.05+.5*t,L,L*.6,'sugi',R.normal(0,.5) if i%3 else 1.3,.2,1,(.4,1))
    return b.obj(name)
def sasa(name,seed,n,hh,rad):
    """조릿대 덤불: 줄기마다 잎이 부챗살로 벌어진다"""
    global R; R=np.random.default_rng(seed); b=MB(); x0,y0,x1,y1=T['sasa']
    for i in range(n):
        a=R.uniform(0,6.28); rr=rad*math.sqrt(R.random()); p=Vector((math.cos(a)*rr,math.sin(a)*rr,0)); h=hh*R.uniform(.55,1.1)*(1-.35*rr/rad); ln=Vector((math.cos(a),math.sin(a),0))*R.uniform(.05,.4)*h; top=p+ln+Vector((0,0,h)); s=Vector((.006,0,0)); ux=x0+(1/6)*(x1-x0)
        b.add([p-s,p+s,top+s,top-s],[(0,1,2,3)],[(ux-.002,y0+.03),(ux+.002,y0+.03),(ux+.002,y0+.06),(ux-.002,y0+.06)],[(.35,0,0)]*2+[(.8,0,.6)]*2,'leaf',[(0,0,1)]*4)
        for j in range(int(R.integers(4,7))):
            t=R.uniform(.45,1); q=p+ln*t+Vector((0,0,h*t)); ya=R.uniform(0,6.28); L=R.uniform(.20,.34)*(1.1 if hh>.7 else .9); W=L*.33; pi=R.uniform(-.1,.7); d=Vector((math.cos(ya)*math.cos(pi),math.sin(ya)*math.cos(pi),math.sin(pi))); sd=Vector((-math.sin(ya),math.cos(ya),0)); k=int(R.integers(0,3)); u0=x0+(k/3)*(x1-x0)+.004; u1=x0+((k+1)/3)*(x1-x0)-.004; m=q+d*L*.5; e=m+(d+Vector((0,0,-.75))).normalized()*L*.55; up=(sd.cross(d)+Vector((0,0,.6))).normalized(); up=up if up.z>0 else -up; c0=.45+.55*t
            b.add([q-sd*W/2,q+sd*W/2,m+sd*W/2,m-sd*W/2,e+sd*W/2,e-sd*W/2],[(0,1,2,3),(3,2,4,5)],[(u0,y0),(u1,y0),(u1,(y0+y1)/2),(u0,(y0+y1)/2),(u1,y1-.003),(u0,y1-.003)],[(c0*.8,0,.3)]*2+[(c0,0,.7)]*2+[(c0,0,1)]*2,'leaf',[up]*6)
    return b.obj(name)
def rock(name,seed,sub,sc):
    global R; R=np.random.default_rng(seed); import bmesh; bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=1); s0=Vector(R.uniform(0,50,3)); pl=[(Vector(R.normal(0,1,3)).normalized(),R.uniform(.52,.80)) for _ in range(13)]
    for v in bm.verts:
        d=v.co.normalized(); r=1.0
        for n,k in pl:
            dt=d.dot(n)
            if dt>.05: r=min(r,k/dt)
        r=min(r,1)*(1+.13*MN.fractal(d*1.7+s0,1,2,5)); v.co=Vector((d.x*sc[0],d.y*sc[1],d.z*sc[2]))*r
    bm.normal_update(); b=MB(); fs=list(bm.faces); 
    for f in fs:
        n=f.normal; ax=max(range(3),key=lambda i:abs(n[i])); vs=[v.co for v in f.verts]; uv=[((v.y,v.z) if ax==0 else (v.x,v.z) if ax==1 else (v.x,v.y)) for v in vs]; uv=[(a*.55+seed*.13,c*.55) for a,c in uv]; cc=[]
        for v in f.verts: h=v.co.z/sc[2]; m=max(0,min(1,v.normal.z*1.1-.15+.5*MN.fractal(v.co*2.2+s0,1,2,3))); cc.append((.45+.55*max(0,min(1,h*.8+.55)),m,0))
        b.add(vs,[(0,1,2)],uv,cc,'rock',[v.normal.copy() for v in f.verts])
    bm.free(); return b.obj(name)
def pack(name,pid,mat,s,z0=None,dec=None,moss=0):
    before=set(bpy.data.objects)
    with hush(): bpy.ops.import_scene.gltf(filepath=PK+pid+'.glb')
    n=[o for o in bpy.data.objects if o not in before]; o=[x for x in n if x.type=='MESH'][0]; M=o.matrix_world.copy(); o.parent=None; o.data.transform(M); o.matrix_world=Matrix(); 
    for x in n:
        if x is not o: bpy.data.objects.remove(x)
    o.data.transform(Matrix.Scale(s,4)); mn=min(v.co.z for v in o.data.vertices); o.data.transform(Matrix.Translation((0,0,-mn+(z0 or 0)))); o.name=name; o.data.name=name; o.data.materials.clear(); o.data.materials.append(bpy.data.materials.get(mat) or bpy.data.materials.new(mat))
    if dec: m=o.modifiers.new('d','DECIMATE'); m.ratio=dec; select(o); bpy.ops.object.modifier_apply(modifier='d')
    for ca in list(o.data.color_attributes): o.data.color_attributes.remove(ca)
    ca=o.data.color_attributes.new('Color','FLOAT_COLOR','POINT'); zz=[v.co.z for v in o.data.vertices]; h=max(zz) or 1
    for i,v in enumerate(o.data.vertices): t=max(0,v.co.z/h); r=math.hypot(v.co.x,v.co.y); ca.data[i].color=(.45+.55*min(1,t+.35*r),moss,min(1,t*.6+r*.6) if mat in('fern','grass') else 0,1)
    if mat in('fern','grass'): o.data.normals_split_custom_set_from_vertices([(Vector((v.co.x,v.co.y,0))*.6/max(.05,s)+Vector((0,0,1))).normalized() for v in o.data.vertices])
    return o
def build():
    reset(); out=[]
    for i in range(3): out+=[tree(f'sugi{i}','sugi',l,20+i) for l in(0,1)]
    for i in range(2): out+=[tree(f'fir{i}','fir',l,40+i) for l in(0,1)]
    for i in range(2): out+=[tree(f'pine{i}','pine',l,60+i) for l in(0,1)]
    out+=[tree('snag0','snag',l,81) for l in(0,1)]; out+=[sapling('sap0',90),sapling('sap1',91)]
    out+=[sasa('sasa0',1,14,.62,.42),sasa('sasa1',2,18,.95,.6),sasa('sasa2',3,40,1.35,1.0)]
    for i,s in enumerate([(.5,.42,.3),(.8,.6,.42),(.32,.3,.2),(1.3,1.0,.8),(.2,.16,.12)]): out.append(rock(f'rock{i}',i+1,[3,3,2,4,1][i],s))
    out+=[pack('fern0','0109','fern',.55),pack('fern1','0110','fern',.62),pack('fern2','0111','fern',.60),pack('grass0','0135','grass',.36),pack('grass1','0142','grass',.34),pack('root0','0188','root',1.1,-.06,None,.3),pack('root1','0189','root2',1.0,-.06,None,.3),pack('log0','0199','log',2.0,-.05,None,.5),pack('stump0','0204','stump',.75,-.08,None,.4)]
    print({o.name:sum(len(p.vertices)-2 for p in o.data.polygons) for o in out}); bpy.ops.wm.save_as_mainfile(filepath=OUT+'/forest.blend'); select(*out)
    with hush(): bpy.ops.export_scene.gltf(filepath=OUT+'/forest_raw.glb',use_selection=True,export_format='GLB',export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_apply=False,export_yup=True,export_image_format='NONE')
if __name__=='__main__': {'leaf':leaf,'build':build}[sys.argv[1]]()
