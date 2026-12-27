"""칸칸다라 모델. 바탕: Microsoft Rocketbox Sports_Female_02 (MIT). 결과: kankandara.glb
   python kankandara.py build            -> /tmp/kkout/kankandara.blend, .glb
   앞은 -Y, 위는 +Z, 단위 m."""
import sys, math, random; sys.path.insert(0,__file__.rsplit('/',1)[0])
from kk import *
import bmesh, numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import noise as mnoise
T=OUT+'/kt'; random.seed(11)
FACE={'AK_21_EyeWideLeft':.55,'AK_22_EyeWideRight':.75,'AK_25_JawOpen':.42,'AK_03_BrowInnerUp':.55,'AK_46_MouthStretchLeft':.25,'AK_47_MouthStretchRight':.4,'AK_50_NoseSneerLeft':.0}
TAIL_N=46; TAIL_L=11.5; WAIST=1.0
def load_base():
    reset(); arm,me=import_rb('Sports_Female_02'); bpy.context.view_layer.update()
    kb=me.data.shape_keys.key_blocks; B=np.array([v.co for v in kb['Basis'].data]); P=B.copy()
    for k,w in FACE.items(): P+=w*(np.array([v.co for v in kb[k].data])-B)
    mw=np.array(me.matrix_world); P=(np.c_[P,np.ones(len(P))]@mw.T)[:,:3]
    bones={b.name:(arm.matrix_world@b.head_local, arm.matrix_world@b.tail_local, b.parent.name if b.parent else None) for b in arm.data.bones}
    gn={g.index:g.name for g in me.vertex_groups}; HEAD=set(); 
    def under(n,root):
        while n:
            if n==root: return True
            n=bones[n][2]
        return False
    W=[]
    for v in me.data.vertices:
        d={}
        for g in v.groups:
            n=gn[g.group]; n='Bip01 Head' if under(n,'Bip01 Head') else n
            d[n]=d.get(n,0)+g.weight
        W.append(d)
    uv=me.data.uv_layers[0].data; faces=[]
    for p in me.data.polygons: faces.append((list(p.vertices),[tuple(uv[i].uv) for i in p.loop_indices],p.material_index))
    bpy.data.objects.remove(me); bpy.data.objects.remove(arm)
    return bones,P,W,faces
def short(n): return n.replace('Bip01 ','').replace(' ','')
bones,P,W,faces=load_base(); bones={short(k):(v[0],v[1],short(v[2]) if v[2] else None) for k,v in bones.items()}; W=[{short(k):x for k,x in d.items()} for d in W]
KEEP=[n for n in bones if n in('Pelvis','Spine','Spine1','Spine2','Neck','Head') or n[0] in 'LR' and any(s in n for s in('Clavicle','UpperArm','Forearm','Hand','Finger'))]
# ── 비율: 목을 조금 늘이고 팔뚝과 손가락을 길게 ──
def grow(P,W,bones):
    P=P.copy(); H=bones['Neck'][0]; up=.022
    for i,d in enumerate(W):
        k=d.get('Head',0)+d.get('Neck',0)*min(1,max(0,(P[i][2]-H.z)/.08)); P[i][2]+=up*min(1,k)
    b=dict(bones)
    for n in b:
        if n=='Head': b[n]=(b[n][0]+Vector((0,0,up)),b[n][1]+Vector((0,0,up)),b[n][2])
    return P,b
P,bones=grow(P,W,bones)
ARM={s:[n for n in KEEP if n[0]==s and 'Clavicle' not in n] for s in 'LR'}
def armw(d,s): return sum(d.get(n,0) for n in ARM[s])
def stretch(pts,wts,jo,s,fore=1.12,upper=1.05,fing=1.16,thin=.93):
    """팔 한 개를 어깨 기준으로 늘린다. jo: 관절 위치 dict(짧은 이름)"""
    sh,el,wr=(jo[s+'UpperArm'],jo[s+'Forearm'],jo[s+'Hand']); q=[]; nj={}
    u=(el-sh); f=(wr-el); el2=sh+u*upper; wr2=el2+f*fore
    fmap={n:wr2+(jo[n]-wr)*fing for n in jo if n.startswith(s+'Finger')}
    for p,d in zip(pts,wts):
        p=Vector(p); a=d.get(s+'UpperArm',0); b=d.get(s+'Forearm',0); h=sum(x for n,x in d.items() if n.startswith(s+'Hand') or n.startswith(s+'Finger')); t=a+b+h
        if t<=0: q.append(p); continue
        def ax(p,o,di,k,th): di=di.normalized(); x=p-o; l=x.dot(di); r=x-di*l; return o+di*l*k+r*th
        pa=ax(p,sh,u,upper,1-(1-thin)*min(1,max(0,(p-sh).dot(u.normalized())/u.length*1.6-.3))); pb=el2+(ax(p,el,f,fore,thin)-el); ph=wr2+(p-wr)*fing
        q.append((pa*a+pb*b+ph*h+p*max(0,1-t))/max(1,t) if t>1 else pa*a+pb*b+ph*h+p*(1-t))
    nj={s+'UpperArm':sh,s+'Forearm':el2,s+'Hand':wr2,**fmap}
    return q,nj
JO={n:bones[n][0].copy() for n in bones}
# ── 자르기: 골반 아래, 손목시계, 기존 옆머리 카드(재질 2) 제거 ──
def cutmesh():
    keep=[]
    for vs,uv,mi in faces:
        cu=sum(u for u,_ in uv)/len(uv); cv=sum(v for _,v in uv)/len(uv)
        if mi==2: continue
        if mi==0 and cv<.135 and .29<cu<.62: continue
        if mi==1 and min(P[i][1] for i in vs)>.095 and min(P[i][2] for i in vs)>1.36: continue
        if max(P[i][2] for i in vs)<WAIST-.10: continue
        keep.append((vs,uv,mi))
    return keep
F=cutmesh()
def build(name,pts,wts,fs,mats):
    used=sorted({i for f in fs for i in f[0]}); mp={o:k for k,o in enumerate(used)}
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(pts[i]) for i in used],[],[[mp[i] for i in f[0]] for f in fs]); ul=me.uv_layers.new(name='UVMap'); k=0
    for f,p in zip(fs,me.polygons):
        p.material_index=f[2]; p.use_smooth=True
        for u in f[1]: ul.data[k].uv=u; k+=1
    for m in mats: me.materials.append(m)
    ob=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(ob)
    for n in ALLB: ob.vertex_groups.new(name=n)
    for o,i in mp.items():
        for n,x in wts[o].items():
            if n in ALLB and x>.003: ob.vertex_groups[n].add([i],x,'REPLACE')
            elif n not in ALLB and x>.003: ob.vertex_groups['Pelvis'].add([i],x,'ADD')
    return ob
ARMB=lambda k:[f'{s}{k}'+n[1:] for s in 'LR' for n in ['L'+m[1:] for m in KEEP if m[0]=='L']]
ALLB=KEEP+ARMB(2)+ARMB(3)+[f'Tail{i}' for i in range(TAIL_N)]+[f'Hem{i}' for i in range(6)]+['HairB','HairL','HairR']
M={}
def mats():
    M['skin']=bpy.data.materials.new('kk_skin'); pbr(M['skin'],T+'/body.png',T+'/body_n.png',.42,spec=.55,sss=.12)
    M['head']=bpy.data.materials.new('kk_head'); pbr(M['head'],T+'/head.png',T+'/head_n.png',.40,spec=.55,sss=.12)
    M['robe']=bpy.data.materials.new('kk_robe'); pbr(M['robe'],T+'/robe.png',T+'/robe_n.png',.62,alpha='tex')
    M['hair']=bpy.data.materials.new('kk_hair'); pbr(M['hair'],T+'/hair.png',None,.28,alpha='tex',spec=.7)
    M['scale']=bpy.data.materials.new('kk_scale'); pbr(M['scale'],T+'/scale.png',T+'/scale_n.png',.3,rough_tex=T+'/scale_r.png',spec=.6)
mats()
# ── 팔 여섯 ──
def rotabout(p,o,q,s=1): return o+q@((Vector(p)-o)*s)
def body():
    pts=[Vector(p) for p in P]; jn={}
    for s in 'LR':
        q,nj=stretch(pts,W,JO,s); pts=q; jn.update(nj)
    JO.update(jn)
    base=build('Body',pts,W,F,[M['skin'],M['head']])
    # 허리 아래 끝을 안쪽으로 오므려 막는다(잘린 면이 보이지 않게)
    bm=bmesh.new(); bm.from_mesh(base.data); bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary and max(v.co.z for v in e.verts)<WAIST+.05]); bm.to_mesh(base.data); bm.free()
    arms=[]
    SOCK={2:dict(o=(.128,.020,1.225),rot=[('Y',-24),('Z',-20),('X',8)],sc=1.02),3:dict(o=(.092,.062,1.330),rot=[('Y',30),('Z',42),('X',-10)],sc=1.07)}
    for s,sg in(('L',1),('R',-1)):
        sel=[f for f in F if f[2]==0 and all(armw(W[i],s)>.30 for i in f[0])]
        for k in(2,3):
            so=SOCK[k]; sh=JO[s+'UpperArm']; q=Quaternion()
            for ax,an in so['rot']: q=Quaternion({'X':(1,0,0),'Y':(0,1,0),'Z':(0,0,1)}[ax],math.radians(an*(sg if ax!='X' else 1)))@q
            o=Vector((so['o'][0]*sg,so['o'][1],so['o'][2])); jit=Quaternion((0,0,1),math.radians(random.uniform(-5,5))); q=jit@q; sc=so['sc']*random.uniform(.97,1.04)
            p2=[o+q@((p-sh)*sc) for p in pts]; w2=[]
            for d in W:
                e={}
                for n,x in d.items():
                    if n[0]==s and n in KEEP: e[f'{s}{k}'+n[1:]]=e.get(f'{s}{k}'+n[1:],0)+x
                    else: e[f'{s}{k}Clavicle']=e.get(f'{s}{k}Clavicle',0)+x
                w2.append(e)
            a=build(f'Arm{s}{k}',p2,w2,sel,[M['skin'],M['head']]); 
            for n in KEEP:
                if n[0]==s: 
                    j=JO[n] if n!=s+'Clavicle' else sh; JO[f'{s}{k}'+n[1:]]=(o+q@((j-sh)*sc)) if n!=s+'Clavicle' else o-(o-Vector((0,o.y,o.z)))*.55
            # 어깨 끝 구멍을 몸 안쪽으로 밀어 막는다
            bm=bmesh.new(); bm.from_mesh(a.data); be=[e for e in bm.edges if e.is_boundary]; r=bmesh.ops.extrude_edge_only(bm,edges=be); vs=[g for g in r['geom'] if isinstance(g,bmesh.types.BMVert)]; c=sum((v.co for v in vs),Vector())/len(vs); inn=Vector((0,o.y*.4,o.z))
            for v in vs: v.co=c+(v.co-c)*.8+(inn-c)*.45
            bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary]); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(a.data); bm.free(); arms.append(a)
    # 합치기: 불리언 합집합 뒤 이음새를 부드럽게
    n0=len(base.data.vertices); okc=0
    # 불리언은 가중치를 어긋나게 옮긴다. 원래 정점의 가중치를 자리로 찾아 되살린다
    SRC=[]; 
    for ob in [base,*arms]:
        nm={g.index:g.name for g in ob.vertex_groups}; SRC+=[(v.co.copy(),{nm[g.group]:g.weight for g in v.groups}) for v in ob.data.vertices]
    from mathutils.kdtree import KDTree; kd=KDTree(len(SRC)); [kd.insert(c,i) for i,(c,_) in enumerate(SRC)]; kd.balance()
    for a in arms:
        m=base.modifiers.new('u','BOOLEAN'); m.operation='UNION'; m.object=a; m.solver='EXACT'; m.use_self=False; select(base); before=len(base.data.polygons)
        me0=base.data.copy(); bpy.ops.object.modifier_apply(modifier='u')
        if len(base.data.polygons)<before*.9 or len(base.data.polygons)<before+len(a.data.polygons)*.5: base.data=me0; print('union 실패 -> 붙임',a.name); select(base,a); bpy.ops.object.join()
        else: okc+=1; bpy.data.objects.remove(a)
    print('union',okc,'verts',n0,'->',len(base.data.vertices))
    base.vertex_groups.clear(); [base.vertex_groups.new(name=n) for n in ALLB]; far=0
    for v in base.data.vertices:
        _,i,d=kd.find(v.co); far=max(far,d)
        for n,x in (SRC[i][1] or {'Spine2':1}).items(): base.vertex_groups[n].add([v.index],x,'REPLACE')
    print('가중치 되살림, 가장 먼 거리',round(far,4))
    # 이음새 매끈하게: 소켓 둘레 정점만 여러 번 라플라시안
    bm=bmesh.new(); bm.from_mesh(base.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0004); socks=[JO[f'{s}{k}UpperArm'] for s in 'LR' for k in(2,3)]
    dl=bm.verts.layers.deform.active; gi={g.name:g.index for g in base.vertex_groups}
    def fall(v): return max(0,1-min((v.co-o).length for o in socks)/.105)
    sm=[(v,fall(v)) for v in bm.verts if fall(v)>0 and v.co.z<1.46]
    for _ in range(14):
        nc=[]
        for v,f in sm:
            ns=[e.other_vert(v).co for e in v.link_edges]
            if ns: nc.append((v,v.co.lerp(sum(ns,Vector())/len(ns),min(.55,f*1.1))))
        for v,c in nc: v.co=c
    # 겨드랑이 살이 팔을 따라 조금 늘어나게 가중치도 섞는다
    for _ in range(6):
        nw=[]
        for v,f in sm:
            acc={}; L=[e.other_vert(v) for e in v.link_edges]
            for w in L:
                for g,x in w[dl].items(): acc[g]=acc.get(g,0)+x/len(L)
            for g,x in v[dl].items(): acc[g]=acc.get(g,0)*.5+x*.5 if g in acc else x*.5
            nw.append((v,acc))
        for v,a in nw:
            t=sum(a.values()) or 1; v[dl].clear()
            for g,x in sorted(a.items(),key=lambda z:-z[1])[:4]: v[dl][g]=x/t
    for f in bm.faces: f.smooth=True
    bmesh.ops.recalc_face_normals(bm,faces=[f for f in bm.faces if f.material_index==0]); bm.to_mesh(base.data); bm.free()
    return base
BODY=body()
# ── 옷: 몸통을 광선으로 재서 겹으로 두른다 ──
dg=bpy.context.evaluated_depsgraph_get(); bmb=bmesh.new(); bmb.from_mesh(BODY.data)
core=bmesh.new(); cm=bpy.data.meshes.new('core'); 
cw=[max((d.get(n,0) for n in('Pelvis','Spine','Spine1','Spine2')),default=0)+d.get('LClavicle',0)*.8+d.get('RClavicle',0)*.8+d.get('Neck',0) for d in W]
cf=[f[0] for f in F if f[2]==0 and all(cw[i]>.35 for i in f[0])]; cm.from_pydata([tuple(p) for p in P],[],cf); core.from_mesh(cm); CORE=BVHTree.FromBMesh(core); FULL=BVHTree.FromBMesh(bmb)
def cy(z): return .035 if z<1.2 else .035+(z-1.2)*.05
def rad(a,z):
    o=Vector((0,cy(z),z)); d=Vector((math.sin(a),-math.cos(a),0)); best=None; h=CORE.ray_cast(o+d*.6,-d,.6)
    return (.6-h[3]) if h[0] else None
def ringr(z,n=64):
    r=[rad(2*math.pi*i/n,z) for i in range(n)]; g=[x for x in r if x]; m=sum(g)/len(g) if g else .13; r=[x if x else m for x in r]
    for _ in range(3): r=[max(r[i],(r[i-1]+r[i]+r[(i+1)%n])/3) for i in range(n)]
    return r
def wsum(p):
    z=p.z; ks=[('Pelvis',.95),('Spine',1.03),('Spine1',1.15),('Spine2',1.30)]
    if z<=ks[0][1]: return {'Pelvis':1}
    for (a,za),(b,zb) in zip(ks,ks[1:]):
        if z<=zb: t=(z-za)/(zb-za); return {a:1-t,b:t}
    return {'Spine2':1}
def robe():
    n=64; zt=[1.375,1.35,1.32,1.28,1.24,1.19,1.14,1.09,1.045,1.0]; V=[];Wt=[];Fs=[]; rows=[]
    # 목선: 앞은 V자로 파이고 뒤는 높다. 어깨는 민소매로 찢겨 있다
    def top(a): # a=0 앞, pi 뒤
        b=abs((a+math.pi)%(2*math.pi)-math.pi); return 1.225+(1.412-1.225)*min(1,b/.80)**.9
    for j,z0 in enumerate(zt+[.955,.90,.84,.77,.69,.60,.50,.40]):
        row=[]; low=z0<WAIST; r=ringr(max(z0,WAIST+.005),n)
        for i in range(n+1):
            a=2*math.pi*(i%n)/n; t=top(a); k=j/(len(zt)-1); z=(t+(1.0-t)*k) if not low else z0
            rr=r[i%n]; 
            if not low: rr=(rad(a,min(z,1.40)) or .075); rr=max(rr,.066); rr=rr if z>1.30 else max(rr,r[i%n]*.86)
            fold=mnoise.noise(Vector((math.sin(a)*2.2,math.cos(a)*2.2,z*2.0)))*.010+math.sin(a*9+z*7)*.0035
            off=.014+max(0,fold)+(.0 if not low else (WAIST-z)*.16+ .018*math.sin(a*5+1.3)*min(1,(WAIST-z)*4)+.012*math.sin(a*11+z*9)*min(1,(WAIST-z)*3))
            if .985<z<1.03: off-=.006
            p=Vector((math.sin(a)*(rr+off),cy(max(z,1.0))-math.cos(a)*(rr+off),z)); row.append(len(V)); V.append(p)
            if low: hi=int((a/(2*math.pi)*6))%6; fr=(a/(2*math.pi)*6)%1; k2=min(1,(WAIST-z)*3.2); w={'Pelvis':1-k2}; w[f'Hem{hi}']=k2*(1-fr); w[f'Hem{(hi+1)%6}']=k2*fr
            else: w=wsum(p)
            Wt.append(w)
        rows.append(row)
    for j in range(len(rows)-1):
        for i in range(n):
            v=[rows[j][i],rows[j][i+1],rows[j+1][i+1],rows[j+1][i]]; vv=lambda q:1-(1.42-V[q].z)/1.02
            Fs.append((v,[(i/n*2,vv(v[0])),((i+1)/n*2,vv(v[1])),((i+1)/n*2,vv(v[2])),(i/n*2,vv(v[3]))],0))
    o=build('Robe',V,Wt,Fs,[M['robe']])
    # 깃: 왼쪽이 위로 오게 겹치는 두 줄
    def band(sg,lift):
        V=[];Wt=[];Fs=[]; pts=[]
        for t in np.linspace(0,1,26):
            if t<.34: k=t/.34; a=math.pi-(math.pi-1.15)*k; z=1.436-.012*k
            elif t<.70: k=(t-.34)/.36; a=1.15*(1-k); z=1.424-(1.424-1.222)*k**1.25
            else: k=(t-.70)/.30; a=-.62*k; z=1.222-.205*k
            pts.append((sg*a,z))
        for m,(a,z) in enumerate(pts):
            r=rad(a,min(z,1.40)) or .07; r=max(r,.064); base=Vector((math.sin(a)*(r+.019+lift),cy(min(z,1.40))-math.cos(a)*(r+.019+lift),z)); q=pts[min(m+1,25)]; q0=pts[max(m-1,0)]; tg=Vector((math.sin(q[0])-math.sin(q0[0]),-(math.cos(q[0])-math.cos(q0[0])),(q[1]-q0[1])*6)).normalized(); nn=Vector((math.sin(a),-math.cos(a),.25)).normalized(); sd=tg.cross(nn).normalized()*.024
            for s in(-1,-.35,.35,1): p=base+sd*s+nn*(.004*(1-s*s)); V.append(p); Wt.append(wsum(p) if p.z<1.36 else {'Spine2':.55,'Neck':.45})
        for m in range(25):
            for c in range(3): i=m*4+c; Fs.append(([i,i+4,i+5,i+1],[(.30+m*.012,.93-c*.02),(.31+m*.012,.93-c*.02),(.31+m*.012,.91-c*.02),(.30+m*.012,.91-c*.02)],0))
        return build('Eri',V,Wt,Fs,[M['robe']])
    b1=band(1,.0); b2=band(-1,.007)
    # 허리끈: 꼰 흰 줄
    V=[];Wt=[];Fs=[]; r=ringr(1.012,64)
    for i in range(65):
        a=2*math.pi*(i%64)/64; c=Vector((math.sin(a)*(r[i%64]+.020),cy(1)-math.cos(a)*(r[i%64]+.020),1.012+.004*math.sin(a*3)))
        for k in range(6): b=2*math.pi*k/6+i*.5; V.append(c+Vector((math.sin(a)*math.cos(b),-math.cos(a)*math.cos(b),math.sin(b)*1.9))*.0085); Wt.append({'Pelvis':.5,'Spine':.5})
    for i in range(64):
        for k in range(6): q=[i*6+k,i*6+(k+1)%6,i*6+6+(k+1)%6,i*6+6+k]; Fs.append((q,[(.2,.8),(.22,.8),(.22,.82),(.2,.82)],0))
    b3=build('Himo',V,Wt,Fs,[M['robe']])
    # 어깨에 남은 소매 조각(너덜너덜)
    parts=[o,b1,b2,b3]
    for s,sg in(('L',1),('R',-1)):
        V=[];Wt=[];Fs=[]; sh=JO[s+'UpperArm']; el=JO[s+'Forearm']; ax=(el-sh).normalized(); u=ax.orthogonal().normalized(); v2=ax.cross(u); N=20; L=7; ln=.15 if s=='L' else .21
        for j in range(L):
            for i in range(N+1):
                a=2*math.pi*(i%N)/N; d=u*math.cos(a)+v2*math.sin(a); l=-.045+j/(L-1)*(ln+.045); c=sh+ax*l; h=FULL.ray_cast(c+d*.2,-d,.2); rr=min(.085,(.2-h[3]) if h[0] and l>0 else .062); g=.010+.03*(j/(L-1))**1.5+.006*math.sin(a*4+j); dn=Vector((0,0,-1)); droop=max(0,d.dot(dn))*.05*(j/(L-1))
                V.append(c+d*(rr+g)+dn*droop); k=min(1,max(0,(l+.03)/.09)); Wt.append({s+'UpperArm':k,s+'Clavicle':1-k})
        for j in range(L-1):
            for i in range(N): q=[j*(N+1)+i,j*(N+1)+i+1,(j+1)*(N+1)+i+1,(j+1)*(N+1)+i]; f=lambda jj:.42-.42*jj/(L-1); Fs.append((q,[(i/N*.8+.1,f(j)),((i+1)/N*.8+.1,f(j)),((i+1)/N*.8+.1,f(j+1)),(i/N*.8+.1,f(j+1))],0))
        parts.append(build('Sode'+s,V,Wt,Fs,[M['robe']]))
    select(*parts); bpy.ops.object.join(); o=parts[0]; bm=bmesh.new(); bm.from_mesh(o.data); axes=[(JO[s+'UpperArm'],(JO[s+'Forearm']-JO[s+'UpperArm']).normalized()) for s in 'LR']
    for f in bm.faces: # 법선이 늘 바깥을 보게
        c=f.calc_center_median(); r=Vector((c.x,c.y-cy(min(c.z,1.4)),0))
        for sh,ax in axes:
            l=(c-sh).dot(ax); q=c-sh-ax*l
            if abs(c.x)>.165 and q.length<.13 and l>-.05: r=q
        if f.normal.dot(r)<0: f.normal_flip()
    bm.to_mesh(o.data); bm.free(); return o
ROBE=robe()
# 묶은 머리를 떼어 낸 자리를 검은 두피로 막는다
def cap():
    V=[];Wt=[];Fs=[]; c=JO['Head']+Vector((0,.020,.085)); n=18; m=9
    for j in range(m+1):
        for i in range(n+1):
            a=math.pi*(i/n); e=-math.pi*.42+math.pi*.80*j/m; V.append(c+Vector((math.cos(a)*math.cos(e)*.076,math.sin(a)*math.cos(e)*.092,math.sin(e)*.092))); Wt.append({'Head':1})
    for j in range(m):
        for i in range(n): q=[j*(n+1)+i,j*(n+1)+i+1,(j+1)*(n+1)+i+1,(j+1)*(n+1)+i]; Fs.append((q,[(.06+.1*(k%2),.80+.1*(k//2)) for k in range(4)],0))
    o=build('Cap',V,Wt,Fs,[M['head']]); select(BODY,o); bpy.ops.object.join()
cap()
# ── 젖은 긴 머리 ──
hb=bmesh.new(); hb.from_mesh(BODY.data); rb=bmesh.new(); rb.from_mesh(ROBE.data); ALLT=[BVHTree.FromBMesh(hb),BVHTree.FromBMesh(rb)]
def hair():
    hc=JO['Head']+Vector((0,.012,.075)); V=[];Wt=[];Fs=[]; HT=ALLT[0]
    def out(p,mar):
        for t in ALLT:
            n=t.find_nearest(p,.25)
            if n[0] is not None:
                d=(p-n[0]).dot(n[1]); 
                if d<mar: p=n[0]+n[1]*mar
        return p
    def strand(az,el,length,width,mar,face=0,seedp=0):
        d=Vector((math.sin(az)*math.cos(el),-math.cos(az)*math.cos(el),math.sin(el))); h=HT.ray_cast(hc+d*.35,-d,.35); p=(h[0] if h[0] else hc+d*.1)+d*.006; 
        pts=[p]; side=1 if (d.x>=0) else -1; seg=20; st=length/seg
        # 가르마에서 옆/뒤로 넘어가 아래로
        bk=max(0,min(1,(abs(az)-2.0)/.8)); flow=Vector((side*(.9-.75*bk) if not face else side*.35,(.55+.3*bk if not face else -.35),.10)) ; vel=flow.normalized()
        for i in range(seg):
            g=Vector((0,0,-1)); vel=(vel*(.66 if i<5 else .34)+g*(.36 if i<3 else .74)+Vector((mnoise.noise(Vector((seedp,i*.35,1.7))),mnoise.noise(Vector((seedp,i*.35,8.1))),0))*.10+(Vector((-p.x*.55,(.03-p.y)*.35,0)) if i>8 else Vector())).normalized(); p=out(p+vel*st,mar+.001*(i%3)); pts.append(p)
        b=len(V); 
        for i,p in enumerate(pts):
            t=(pts[min(i+1,seg)]-pts[max(i-1,0)]).normalized(); n=None
            q=HT.find_nearest(p,.4); n=q[1] if q[0] is not None else Vector((side,0,0)); sd=t.cross(n); sd=sd.normalized() if sd.length>1e-4 else Vector((1,0,0)); k=i/seg; w=width*(.55+.75*math.sin(min(1,k*1.8)*math.pi/2))*(1-.45*k)
            for s in(-1,0,1): V.append(p+sd*w*s+n*(.004 if s==0 else 0))
            dz=JO['Head'].z-p.z; hw={'Head':1} if dz<.02 else None
            if hw is None:
                k2=min(1,(dz-.02)/.18); hn='HairB' if p.y>.05 else('HairL' if p.x>0 else 'HairR'); body=min(1,max(0,(dz-.12)/.3)); hw={'Head':1-k2,hn:k2*(1-body*.45),'Spine2':k2*body*.45}
            for s in range(3): Wt.append(hw)
        dense=mar<.008 and not face; u0=(random.random()*.34 if dense else .5+random.random()*.36); uw=(.10+random.random()*.06) if dense else (.07+random.random()*.07)
        for i in range(seg):
            for c in(0,1): a=b+i*3+c; Fs.append(([a,a+1,a+4,a+3],[(u0+uw*c,1-i/seg),(u0+uw*(c+1),1-i/seg),(u0+uw*(c+1),1-(i+1)/seg),(u0+uw*c,1-(i+1)/seg)],0))
    k=0
    for layer,(cnt,mar,L,w0) in enumerate([(76,.004,.88,.015),(86,.009,1.0,.017),(74,.014,1.08,.016),(50,.020,1.04,.013)]):
        for i in range(cnt):
            a=(i+.37*layer%1)/cnt; az=math.pi*(-1+2*a)*.96+random.uniform(-.07,.07); lim=.50 if layer else .62; az=az if abs(az)>lim else math.copysign(lim+random.random()*.3,az or 1); el=random.choice([random.uniform(.15,.8),random.uniform(.7,1.45)]) if layer<2 else random.uniform(.6,1.5); k+=1
            strand(az,el,L*random.uniform(.70,1.10),w0*random.uniform(.7,1.4),mar,0,k*3.1)
    for az,el,L,wd in[(.20,1.05,.50,.006),(.27,1.0,.60,.009),(.38,.95,.72,.012),(-.40,.98,.74,.012),(-.27,1.08,.40,.004),(-.33,1.02,.55,.006),(.50,.85,.84,.015),(-.52,.85,.86,.015),(.07,1.15,.24,.003),(-.12,1.12,.20,.003)]: k+=1; strand(az,el,L,wd,.0035,1,k*2.3)
    o=build('Hair',V,Wt,Fs,[M['hair']]); N=[]
    for p in V: c=Vector((0,.03,min(p.z,JO['Head'].z+.07))); d=(p-c).normalized(); N.append((d+Vector((0,0,.25))).normalized())
    o.data.normals_split_custom_set_from_vertices(N); return o
HAIR=hair()
# ── 뱀 몸 ──
def tail():
    V=[];Wt=[];Fs=[]; n=22; rings=TAIL_N*3; r0=ringr(WAIST+.02,64); z0=WAIST+.075
    def R(s): # 굵기: 허리에서 굵어졌다가 가늘어진다
        k=s/TAIL_L; base=.135+.085*min(1,max(0,(s-.05)/.75))**.8; tp=(1-max(0,(k-.36)/.64)**1.35); return max(.006,base*tp)
    for j in range(rings+1):
        s=TAIL_L*(j/rings)**1.18; z=z0-s; r=R(s); mix=max(0,1-s/.30)
        for i in range(n+1):
            a=2*math.pi*(i%n)/n; hx=r0[int(((a/(2*math.pi))*64+32)%64)]-.022+.026*min(1,s/.16); back=a # a=0 등(+Y)
            fl=1-.10*max(0,-math.cos(a)) # 배 쪽은 조금 납작
            x=math.sin(a)*(r*1.06*(1-mix)+hx*mix); y=math.cos(a)*(r*fl*(1-mix)+hx*mix); V.append(Vector((-x,cy(1)+y,z))); 
            f=min(TAIL_N-1.001,max(0,(s-.02)/TAIL_L*TAIL_N)); b=int(f); t=f-b; w={f'Tail{b}':1-t,f'Tail{min(b+1,TAIL_N-1)}':t}
            pv=max(0,1-s/.22); w={k:x*(1-pv) for k,x in w.items()}; w['Pelvis']=pv; Wt.append(w)
    for j in range(rings):
        for i in range(n):
            q=[j*(n+1)+i,j*(n+1)+i+1,(j+1)*(n+1)+i+1,(j+1)*(n+1)+i]; s0=TAIL_L*(j/rings)**1.18; s1=TAIL_L*((j+1)/rings)**1.18; v0=-s0/1.15; v1=-s1/1.15; u=lambda i:(i/n)
            Fs.append((q,[(u(i),v0),(u(i+1),v0),(u(i+1),v1),(u(i),v1)],0))
    return build('Tail',V,Wt,Fs,[M['scale']])
TAIL=tail()
# ── 뼈대 ──
def rig():
    ad=bpy.data.armatures.new('KK'); ao=bpy.data.objects.new('KK',ad); bpy.context.scene.collection.objects.link(ao); select(ao); bpy.ops.object.mode_set(mode='EDIT'); eb=ad.edit_bones; mk={}
    def add(n,h,t,p=None):
        b=eb.new(n); b.head=h; b.tail=t if (Vector(t)-Vector(h)).length>.004 else Vector(h)+Vector((0,0,.03)); mk[n]=b
        if p: b.parent=mk[p]
    J=JO; sp=['Pelvis','Spine','Spine1','Spine2','Neck','Head']
    for i,n in enumerate(sp): add(n,J[n],J[sp[i+1]] if i<5 else J[n]+Vector((0,0,.18)),sp[i-1] if i else None)
    for s in 'LR':
        for k in('','2','3'):
            q=s+k; add(q+'Clavicle',J[q+'Clavicle'],J[q+'UpperArm'],'Spine2' if k!='2' else 'Spine1'); add(q+'UpperArm',J[q+'UpperArm'],J[q+'Forearm'],q+'Clavicle'); add(q+'Forearm',J[q+'Forearm'],J[q+'Hand'],q+'UpperArm'); add(q+'Hand',J[q+'Hand'],J[q+'Finger2'],q+'Forearm')
            for f in range(5): add(f'{q}Finger{f}',J[f'{q}Finger{f}'],J[f'{q}Finger{f}1'],q+'Hand'); add(f'{q}Finger{f}1',J[f'{q}Finger{f}1'],J[f'{q}Finger{f}2'],f'{q}Finger{f}'); d=J[f'{q}Finger{f}2']-J[f'{q}Finger{f}1']; add(f'{q}Finger{f}2',J[f'{q}Finger{f}2'],J[f'{q}Finger{f}2']+d*.8,f'{q}Finger{f}1')
    for i in range(6): a=2*math.pi*i/6; p=Vector((math.sin(a)*.15,cy(1)-math.cos(a)*.13,.985)); add(f'Hem{i}',p,p+Vector((0,0,-.35)),'Pelvis')
    h=J['Head']; add('HairB',h+Vector((0,.09,0)),h+Vector((0,.11,-.45)),'Head'); add('HairL',h+Vector((.08,0,0)),h+Vector((.10,-.02,-.4)),'Head'); add('HairR',h+Vector((-.08,0,0)),h+Vector((-.10,-.02,-.4)),'Head')
    st=TAIL_L/TAIL_N
    for i in range(TAIL_N): z=WAIST+.055-i*st; add(f'Tail{i}',Vector((0,cy(1),z)),Vector((0,cy(1),z-st)),f'Tail{i-1}' if i else 'Pelvis')
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in(BODY,ROBE,HAIR,TAIL):
        o.parent=ao; m=o.modifiers.new('a','ARMATURE'); m.object=ao
        select(o); bpy.ops.object.vertex_group_limit_total(limit=4); bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    return ao
RIG=rig(); BODY.name='kk_body'; ROBE.name='kk_robe'; HAIR.name='kk_hair'; TAIL.name='kk_tail'
for o in(BODY,ROBE,HAIR,TAIL): print(o.name,len(o.data.vertices),len(o.data.polygons))
bpy.ops.wm.save_as_mainfile(filepath=OUT+'/kankandara.blend')
select(RIG,BODY,ROBE,HAIR,TAIL)
with hush(): bpy.ops.export_scene.gltf(filepath=OUT+'/kankandara_raw.glb',use_selection=True,export_apply=False,export_animations=False,export_skins=True,export_yup=True,export_image_format='AUTO',export_tangents=False,export_def_bones=False)
print('exported')
