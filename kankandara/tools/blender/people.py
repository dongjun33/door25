"""인물 모델: 소년 셋, 어머니, 할머니, 어른 둘.  python people.py <이름> → people_<이름>.glb"""
import sys, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kk import *; import numpy as np, bmesh
from PIL import Image
PT=OUT+'/pt/'; A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/')
DROP=['MBottomLip','MTongue','LMouthBottom','RMouthBottom','RMasseter','LMasseter','MUpperLip','RCaninus','LCaninus','REyeBlinkBottom','LEyeBlinkBottom','RUpperlip','LUpperlip','RMouthCorner','LMouthCorner','RCheek','LCheek','RInnerEyebrow','LInnerEyebrow','MMiddleEyebrow','ROuterEyebrow','LOuterEyebrow','MNose']
TOJAW=('MBottomLip','MTongue','LMouthBottom','RMouthBottom')
def getimg(p): return np.asarray(Image.open(p).convert('RGB'),float)/255
def vuv(m):
    """정점마다 대표 UV와 재질 번호"""
    me=m.data; u=np.zeros(len(me.loops)*2); me.uv_layers[0].data.foreach_get('uv',u); u=u.reshape(-1,2); vi=np.zeros(len(me.loops),int); me.loops.foreach_get('vertex_index',vi); uv=np.zeros((len(me.vertices),2)); uv[vi]=u; mi=np.zeros(len(me.vertices),int)
    for p in me.polygons:
        for v in p.vertices: mi[v]=p.material_index
    return uv,mi
def samp(img,uv): h,w=img.shape[:2]; return img[np.clip(((1-uv[:,1]%1)*h).astype(int),0,h-1),np.clip((uv[:,0]%1*w).astype(int),0,w-1)]
def co(me): a=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',a); return a.reshape(-1,3)
def setco(me,a): me.vertices.foreach_set('co',a.ravel()); me.update()
def prep(name,mood={}):
    arm,m=import_rb(name); kb=m.data.shape_keys.key_blocks if m.data.shape_keys else None
    if kb:
        for k in kb:
            for q,v in mood.items():
                if k.name.endswith(q): k.value=v
        b=np.zeros(len(m.data.vertices)*3); dg=bpy.context.evaluated_depsgraph_get(); kc=kb[0].data; base=np.array([v.co[:] for v in kc]); tot=base.copy()
        for k in kb[1:]:
            if k.value: tot+=(np.array([v.co[:] for v in k.data])-base)*k.value
        m.shape_key_clear(); setco(m.data,tot)
    # 크기를 미터로
    M=arm.matrix_world.copy(); arm.animation_data_clear(); m.animation_data_clear(); MM=m.matrix_world.copy(); m.parent=None; m.matrix_world=Matrix(); arm.data.transform(M); arm.matrix_world=Matrix(); m.data.transform(MM); zz=co(m.data); hh=np.ptp(zz[:,2]); zz*=(.01 if hh>10 else 100 if hh<.1 else 1); setco(m.data,zz); m.matrix_parent_inverse=Matrix()
    m.parent=arm; bpy.context.view_layer.update(); return arm,m
def dropbones(arm,m,extra=()):
    vg=m.vertex_groups
    for d in list(DROP)+list(extra):
        n='Bip01 '+d
        if n not in arm.data.bones: continue
        to='Bip01 MJaw' if d in TOJAW else ('Bip01 '+d[:-1] if d in extra else 'Bip01 Head'); g=vg.get(n); t=vg.get(to) or vg.new(name=to)
        if g:
            for v in m.data.vertices:
                for e in v.groups:
                    if e.group==g.index and e.weight>0: t.add([v.index],e.weight,'ADD')
            vg.remove(g)
    select(arm); bpy.ops.object.mode_set(mode='EDIT')
    for d in list(DROP)+list(extra):
        b=arm.data.edit_bones.get('Bip01 '+d)
        if b: arm.data.edit_bones.remove(b)
    bpy.ops.object.mode_set(mode='OBJECT')
def newmat(m,i,name,col,nrm=None,alpha=None,rough=.75):
    mt=bpy.data.materials.new(name); pbr(mt,col,nrm,rough,alpha=alpha); m.data.materials[i]=mt; return mt
def small(src,dst,s): Image.open(src).convert('RGB').resize((s,s),Image.LANCZOS).save(dst); return dst
def add(m,V,F,UV,mat,W):
    """몸 메시에 조각을 보탠다. W(정점)→{뼈:무게}"""
    me=bpy.data.meshes.new('t'); me.from_pydata([tuple(v) for v in V],[],F); me.materials.append(mat); u=me.uv_layers.new(name=m.data.uv_layers[0].name)
    for l in me.loops: u.data[l.index].uv=UV[l.vertex_index]
    me.polygons.foreach_set('use_smooth',[True]*len(F)); o=bpy.data.objects.new('t',me); bpy.context.scene.collection.objects.link(o)
    for i,v in enumerate(V):
        for b,w in W(Vector(v)).items(): (o.vertex_groups.get(b) or o.vertex_groups.new(name=b)).add([i],w,'REPLACE')
    return o
def collar(m,mat,cz,rx,ry,cy,h=.036,open_=.52,uv=(.40,.12)):
    """셔츠 깃: 목을 두르고 접혀 앞이 벌어진다"""
    V=[];UV=[];F=[]; n=26
    for i in range(n+1):
        t=i/n; a=open_*.5+(6.2832-open_)*t-math.pi/2; c,s=math.cos(a),math.sin(a); f=math.exp(-((t-.5)/.5)**2*3); e=min(t,1-t); fr=max(0,1-e/.16); z=cz+.016*f-.020*fr
        for k,(dr,dz) in enumerate(((-.002,-.006),(.002,h*.62),(.009,h*.70),(.021+.010*fr,h*.12-.010*fr),(.026+.016*fr,-h*.42-.018*fr))): V.append((c*(rx+dr),cy+s*(ry+dr)-(.010*fr if k>2 else 0),z+dz)); UV.append((uv[0]+.2*t,uv[1]+.02*k))
    for i in range(n):
        for k in range(4): a=i*5+k; F.append((a,a+5,a+6,a+1))
    return add(m,V,F,UV,mat,lambda v:{'Bip01 Spine2':.7,'Bip01 Neck':.3})
def join(m,*o):
    n=m.data.materials[:]; select(m,*o); bpy.context.view_layer.objects.active=m; bpy.ops.object.join()
NRM=[]
def wrist(me,P,b,h):
    # 바탕 모델은 긴소매라 손목에 접힌 소맷단이 남아 있다. 접힌 고리들을 팔뚝에서 손까지 차례로 펴서 매끈하게 잇는다
    L=np.linalg.norm(h-b); d=(h-b)/L; u=np.cross(d,[0,1,0]); u/=np.linalg.norm(u); w=np.cross(d,u); Q=co(me); key={}; g=np.array([key.setdefault(tuple(np.round(q,5)),len(key)) for q in Q]); n=len(key); X=np.zeros((n,3)); X[g]=P
    E=[set() for _ in range(n)]
    for e in me.edges: i,j=g[e.vertices[0]],g[e.vertices[1]]; E[i].add(j); E[j].add(i)
    t=(X-b)@d/L; q=np.stack([(X-b)@u,(X-b)@w],1); r=np.linalg.norm(q,axis=1); R=[np.where((t>.78)&(t<.88)&(r<.05))[0]]; seen=set(R[0])
    for k in range(5): nx=sorted(i for i in {j for i in R[-1] for j in E[i]}-seen if t[i]>.88); seen|=set(nx); R.append(np.array(nx))
    print('wrist',[len(x) for x in R]); mid=lambda i:(q[i].max(0)+q[i].min(0))/2
    def shape(i):
        c=mid(i); v=q[i]-c; a=np.arctan2(v[:,1],v[:,0]); o=np.argsort(a); return c,lambda x:np.interp(x,a[o],np.hypot(*v[o].T),period=2*math.pi)
    c0,f0=shape(R[0]); c1,f1=shape(R[5]); t1=t[R[5]].mean(); a1=np.arctan2(*(q[R[5]]-c1).T[::-1]); o1=np.argsort(a1); tE=lambda x:np.interp(x,a1[o1],t[R[5]][o1],period=2*math.pi)
    for k,z in zip((1,2,3,4),(.24,.48,.70,.88)):
        i=R[k]; v=q[i]-mid(i); a=np.arctan2(v[:,1],v[:,0]); rr=f0(a)*(1-z)+f1(a)*z; c=c0*(1-z)+c1*z; tt=.825*(1-z)+tE(a)*z; X[i]=b+(tt*L)[:,None]*d+(c[0]+np.cos(a)*rr)[:,None]*u+(c[1]+np.sin(a)*rr)[:,None]*w
    P[:]=X[g]
    # 접혀 있던 안쪽은 그림이 어두우니 바로 옆 살갗 한 점의 색을 쓴다
    fold={i for k in(2,3,4) for i in R[k]}; A=set(R[1]); UL=me.uv_layers.active.data; F=[[l for l in p.loop_indices] for p in me.polygons]; vg=lambda l:g[me.loops[l].vertex_index]
    ref=np.median([UL[l].uv[:] for f in F if not any(vg(l) in fold for l in f) for l in f if vg(l) in set(R[0])],axis=0); c=[UL[l].uv[:] for f in F if not any(vg(l) in fold for l in f) for l in f if vg(l) in A]; ref=np.array(min(c,key=lambda q:abs(q[0]-ref[0])+abs(q[1]-ref[1]))); ref=ref+(np.median([UL[l].uv[:] for f in F for l in f if vg(l) in set(R[0])],axis=0)-ref)*.25
    for f in F:
        if any(vg(l) in fold for l in f):
            for l in f: UL[l].uv=ref
    # 저장돼 있던 옛 법선도 새 모양에 맞춘다
    ring={i for k in range(1,6) for i in R[k]}; fn=np.zeros((n,3))
    for p in me.polygons:
        v=[g[i] for i in p.vertices]; a=np.cross(X[v[1]]-X[v[0]],X[v[2]]-X[v[0]])
        for i in v: fn[i]+=a
    fn/=np.linalg.norm(fn,axis=1)[:,None]+1e-12; cn=np.zeros(len(me.loops)*3); me.corner_normals.foreach_get('vector',cn); cn=cn.reshape(-1,3)
    for l in range(len(me.loops)):
        if vg(l) in ring: cn[l]=fn[vg(l)]
    NRM.append(cn)
def boy(name,src,hair_in,body_n,**k):
    arm,m=prep(src,{'BrowInnerUp':.35,**k.get('mood',{})}); uv,mi=vuv(m); names=[x.name for x in m.data.materials]; hi=[i for i,n in enumerate(names) if 'head' in n][0]; bi=1-hi; me=m.data; P=co(me); nn=np.zeros(len(P)*3); me.vertices.foreach_get('normal',nn); nn=nn.reshape(-1,3)
    hm=np.load(f'{PT}{name}_hair.npy'); w=samp(hm[...,None],uv)[:,0]*(mi==hi)*(P[:,2]>P[mi==hi][:,2].max()-.20); P-=nn*(hair_in*w)[:,None]
    # 얼굴과 몸집을 조금씩 다르게
    H=np.array(arm.data.bones['Bip01 Head'].head_local); hd=(mi==hi)&(P[:,2]>H[2]-.02); fx,fy,fz=k.get('face',(1,1,1)); c=np.array([0,H[1],H[2]+.09]); P[hd]=c+(P[hd]-c)*np.array([fx,fy,fz])
    if 'jaw' in k: t=np.clip((c[2]-.02-P[:,2])/.09,0,1)*hd; P[:,0]*=1+k['jaw']*t
    if k.get('slim_arm'): # 걷은 소매 아래 팔뚝을 가늘게
        for s in 'LR':
            a,b=[np.array(arm.data.bones[f'Bip01 {s} {q}'].head_local) for q in('Forearm','Hand')]; d=(b-a)/np.linalg.norm(b-a); t=(P-a)@d; L=np.linalg.norm(b-a); q=a+t[:,None]*d; near=(np.linalg.norm(P-q,axis=1)<.09)&(mi==bi); y=1-uv[:,1]; k0=np.clip((y-k['slim_arm'])/.012,0,1)*(y<.86)*near*(np.abs(uv[:,0]-.5)>.17); P=P+(q-P)*(.24*k0)[:,None]
    if src=='Male_Child_01':
        for s in 'LR': wrist(me,P,*[np.array(arm.data.bones[f'Bip01 {s} {q}'].head_local) for q in('Forearm','Hand')])
    setco(me,P)
    if NRM: # 두 손목의 새 법선을 합친다
        o=np.zeros(len(me.loops)*3); me.corner_normals.foreach_get('vector',o); o=o.reshape(-1,3); d0=np.abs(NRM[0]-NRM[1]).sum(1)>1e-6; vi=np.array([l.vertex_index for l in me.loops]); left=P[vi][:,0]>0; o[d0&left]=NRM[0][d0&left]; o[d0&~left]=NRM[1][d0&~left]; me.normals_split_custom_set(o)
    n0=f'{RB}/{src}/'; pre={'Male_Child_01':'cm001','Male_Child_02':'cm012'}[src]
    newmat(m,hi,name+'_head',PT+name+'_head.png',small(n0+pre+'_head_normal.tga',f'{PT}{name}_hn.png',512),rough=.62); bm=newmat(m,bi,name+'_body',PT+name+'_body.png',small(n0+pre+'_body_normal.tga',f'{PT}{name}_bn.png',512),rough=.85)
    N=np.array(arm.data.bones['Bip01 Neck'].head_local); o=[collar(m,bm,N[2]+k.get('cz',-.020),k.get('crx',.064),k.get('cry',.066),N[1]+k.get('cy',-.004),uv=(.40,.30))]
    if k.get('glasses'):
        import ph; Q,NN,U,F=ph.load('P_round_spectacles','extra'); g=ph.mesh('gl','P_round_spectacles',Q,NN,U,F); d=g.dimensions; gm=bpy.data.materials['P_round_spectacles']; pbr(gm,(.03,.026,.024),None,.35); G=co(g.data); 
        # 안경은 보통 접힌 다리가 뒤로 간다: 가장 넓은 축을 x로
        ex=G.max(0)-G.min(0); print('glasses',ex); ey=np.array(arm.data.bones['Bip01 LEye'].head_local); sc=.128/ex[0]; G=(G-[(G[:,0].max()+G[:,0].min())/2,G[:,1].min(),(G[:,2].max()+G[:,2].min())/2])*sc; G=G+[0,ey[1]-.031,ey[2]-.004]; setco(g.data,G); g.vertex_groups.new(name='Bip01 Head').add(list(range(len(G))),1,'REPLACE'); g.data.uv_layers[0].name=m.data.uv_layers[0].name; dm=g.modifiers.new('d','DECIMATE'); dm.ratio=.45; select(g); bpy.ops.object.modifier_apply(modifier='d'); o.append(g)
    join(m,*o); dropbones(arm,m,['L Finger02','L Finger12','L Finger22','L Finger32','L Finger42','R Finger02','R Finger12','R Finger22','R Finger32','R Finger42']); return arm,m
def fumi():
    arm,m=prep('Business_Female_02'); arm2,m2=prep('Medical_Female_01',{'BrowInnerUp':.25,'EyeSquintLeft':.75,'EyeSquintRight':.75,'MouthFrownLeft':.7,'MouthFrownRight':.7,'EyeBlinkLeft':.22,'EyeBlinkRight':.22})
    def keep(m,ids):
        bm=bmesh.new(); bm.from_mesh(m.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index not in ids],context='FACES'); bm.to_mesh(m.data); bm.free()
    nm=[x.name for x in m.data.materials]; keep(m,[i for i,n in enumerate(nm) if 'body' in n]); nm2=[x.name for x in m2.data.materials]; keep(m2,[i for i,n in enumerate(nm2) if 'head' in n or 'opac' in n])
    b1,b2=[np.array(a.data.bones['Bip01 Neck'].head_local) for a in(arm,arm2)]; P=co(m2.data); P+=b1-b2; setco(m2.data,P)
    for i,n in enumerate(nm): 
        if 'body' in n: newmat(m,i,'fumi_body',PT+'fumi_body.png',small(f'{RB}/Business_Female_02/f015_body_normal.tga',PT+'fumi_bn.png',512),rough=.9)
    for i,n in enumerate(nm2):
        if 'head' in n: newmat(m2,i,'fumi_head',PT+'fumi_head.png',PT+'fumi_head_n.png',rough=.7)
        if 'opac' in n: newmat(m2,i,'fumi_hair',PT+'fumi_opac.png',None,'tex',.8)
    # 처진 볼과 턱
    Hh=np.array(arm.data.bones['Bip01 Head'].head_local); P=co(m2.data); f=(P[:,1]<Hh[1]-.03); s=np.exp(-((P[:,2]-(Hh[2]+.030))/.022)**2)*np.clip((np.abs(P[:,0])-.018)/.03,0,1)*f; P[:,2]-=.0085*s; P[:,0]*=1+.05*s; s2=np.exp(-((P[:,2]-(Hh[2]+.062))/.02)**2)*np.exp(-((np.abs(P[:,0])-.045)/.018)**2)*f; P[:,1]+=.0045*s2; setco(m2.data,P)
    # 오른팔이 없다: 팔꿈치 위에서 끝나고 빈 소매만 납작하게 늘어진다
    P=co(m.data); a,b,h=[np.array(arm.data.bones['Bip01 R '+q].head_local) for q in('UpperArm','Forearm','Hand')]; uv,mi=vuv(m); d=(h-b)/np.linalg.norm(h-b); t=(P-b)@d; q=b+t[:,None]*d; near=np.linalg.norm(P-q,axis=1)<.13; fore=near&(t>-.03)&(P[:,0]<-.2); bm=bmesh.new(); bm.from_mesh(m.data); bm.verts.ensure_lookup_table(); L=np.linalg.norm(h-b); L0=L*.80; dl=[v for v in bm.verts if fore[v.index] and t[v.index]>L0]; bmesh.ops.delete(bm,geom=dl,context='VERTS'); bm.verts.ensure_lookup_table()
    bm.to_mesh(m.data); bm.free(); P=co(m.data); t=(P-b)@d; q=b+t[:,None]*d; near=np.linalg.norm(P-q,axis=1)<.13; k=np.clip((t+.05)/.10,0,1)*near*(P[:,0]<-.2); fl=np.cross(d,[0,1,0]); fl/=np.linalg.norm(fl); r=P-q; side=(r@fl)[:,None]*fl; dep=r-side; P=np.where((k>0)[:,None],q+side*(1+.18*k[:,None])+dep*(1-.86*k[:,None])+np.array([0,.012,0])*(np.sin(t*24)*k)[:,None],P); setco(m.data,P)
    m2.parent=arm; [md.__setattr__('object',arm) for md in m2.modifiers if md.type=='ARMATURE']; m2.data.uv_layers[0].name=m.data.uv_layers[0].name; join(m,m2); bpy.data.objects.remove(arm2); 
    # 흰 앞깃 대신 목깃 한 줄
    dropbones(arm,m,['L Finger02','L Finger12','L Finger22','L Finger32','L Finger42','R Finger0','R Finger01','R Finger02','R Finger1','R Finger11','R Finger12','R Finger2','R Finger21','R Finger22','R Finger3','R Finger31','R Finger32','R Finger4','R Finger41','R Finger42'][:5]); return arm,m
def mother():
    arm,m=prep('Chef_Female_01',{'BrowInnerUp':.6,'MouthFrownLeft':.3,'MouthFrownRight':.3}); nm=[x.name for x in m.data.materials]; uv,mi=vuv(m); hi=[i for i,n in enumerate(nm) if 'head' in n][0]; P=co(m.data); y=1-uv[:,1]; hat=(mi==hi)&((y<.175)|((y>.66)&(uv[:,0]>.55))); Hh=np.array(arm.data.bones['Bip01 Head'].head_local); z0=Hh[2]+.125; c=np.array([0,Hh[1]+.012,z0])
    # 요리사 모자를 눌러 머릿수건으로
    e=P[hat]-c; hz=np.clip(e[:,2],0,None); r=np.linalg.norm(e[:,:2],axis=1); top=hz.max(); R=np.median(r[hz<.03]); e[:,2]=np.where(e[:,2]>0,0.052*np.sin(np.clip(hz/top,0,1)*1.57)*np.sqrt(np.clip(1-(np.clip(r/(R*1.25),0,1))**2,0.0,1))*1.0+.010*(hz/top),e[:,2]); k=.97-.16*np.clip(hz/top,0,1); e[:,0]*=k; e[:,1]*=k; P[hat]=c+e; setco(m.data,P)
    from tex import noise, mix, C, sm; h=getimg(PT+'mother_head0.png'); b=getimg(PT+'mother_body0.png'); N=1024; yy,xx=np.mgrid[0:N,0:N]/N; hm=((yy<.175)|((yy>.66)&(xx>.55)))[...,None]; ln=((np.sin(xx*N*.36)>.86)|(np.sin(yy*N*.36)>.93))[...,None]; h=np.where(hm,h*C(.74,.76,.80)*np.where(ln,C(.42,.52,.72),1),h); Image.fromarray((h.clip(0,1)*255).astype('uint8')).save(PT+'mother_head.png')
    bl=b@C(.3,.59,.11); w=((bl>.35)&(np.abs(b.max(2)-b.min(2))<.10)); ap=(yy>.62)&(xx>.29)&(xx<.72); b=np.where((w&~ap)[...,None],b*C(.80,.78,.71),b); b=np.where((w&ap)[...,None],b*C(.36,.40,.46)*(1+.12*np.sin(xx*N*.30)[...,None]),b); b=mix(b,b*C(.75,.70,.58),sm(noise(N,5,5,4),.55,.85)*.4); Image.fromarray((b.clip(0,1)*255).astype('uint8')).save(PT+'mother_body.png')
    newmat(m,hi,'mother_head',PT+'mother_head.png',small(f'{RB}/Chef_Female_01/f110_head_normal_a.tga',PT+'mo_hn.png',512),rough=.7); newmat(m,1-hi,'mother_body',PT+'mother_body.png',small(f'{RB}/Chef_Female_01/f110_body_normal.tga',PT+'mo_bn.png',512),rough=.9); dropbones(arm,m,['L Finger02','L Finger12','L Finger22','L Finger32','L Finger42','R Finger02','R Finger12','R Finger22','R Finger32','R Finger42']); return arm,m
def man(n,src,q,hs,hq,sc,cr):
    """몸과 머리를 다른 모델에서 가져와 깃으로 이음매를 가린다"""
    arm,m=prep(src); arm2,m2=prep(hs,{'BrowInnerUp':.35,'BrowDownLeft':.2})
    def keep(m,ts):
        nm=[x.name for x in m.data.materials]; ids=[i for i,x in enumerate(nm) if any(t in x for t in ts)]; bm=bmesh.new(); bm.from_mesh(m.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index not in ids],context='FACES'); bm.to_mesh(m.data); bm.free(); return nm
    nm=keep(m,['body']); hm=keep(m2,['head','opac']); nb=lambda a,q:np.array(a.data.bones['Bip01 '+q].head_local); print(nm,hm)
    H,H2=nb(arm,'Head'),nb(arm2,'Head'); P=H+(co(m2.data)-H2)*sc; setco(m2.data,P); Nk=nb(arm,'Neck'); b=bmesh.new(); b.from_mesh(m2.data); ed=[e for e in b.edges if e.is_boundary and all(v.co.z<Nk[2]+.05 and abs(v.co.x)<.12 for v in e.verts)]; r=bmesh.ops.extrude_edge_only(b,edges=ed); vs={v for v in r['geom'] if isinstance(v,bmesh.types.BMVert)}
    for v in vs: v.co.x*=1.12; v.co.y=Nk[1]+(v.co.y-Nk[1])*1.08; v.co.z-=.05
    b.normal_update(); b.to_mesh(m2.data); b.free(); print('neck',Nk,len(ed),P[:,2].min())
    for i,x in enumerate(hm):
        if 'head' in x: newmat(m2,i,n+'_head',PT+n+'_head.png',small(f'{RB}/{hs}/{hq}_head_normal.tga',f'{PT}{n}_hn.png',256),rough=.65)
        elif 'opac' in x: newmat(m2,i,n+'_hair',PT+n+'_opac.png',alpha='tex',rough=.8)
    for i,x in enumerate(nm):
        if 'body' in x: bm=newmat(m,i,n+'_body',PT+n+'_body.png',small(f'{RB}/{src}/{q}_body_normal.tga',f'{PT}{n}_bn.png',256),rough=.85)
    o=[collar(m,bm,Nk[2]+cr[0],cr[1],cr[2],Nk[1]+cr[3],h=.040,uv=cr[4])] if cr else []; m2.parent=arm; [md.__setattr__('object',arm) for md in m2.modifiers if md.type=='ARMATURE']; m2.data.uv_layers[0].name=m.data.uv_layers[0].name; join(m,m2,*o); bpy.data.objects.remove(arm2)
    dropbones(arm,m,['L Finger02','L Finger12','L Finger22','L Finger32','L Finger42','R Finger02','R Finger12','R Finger22','R Finger32','R Finger42']); return arm,m
def yutaka():
    # 몸은 child_02(반팔, 반바지), 얼굴은 child_01을 둥글게 다듬어 얹는다
    n='yutaka'; arm,m=prep('Male_Child_02'); arm2,m2=prep('Male_Child_01',{'BrowInnerUp':.30,'MouthSmileLeft':.16,'MouthSmileRight':.10,'BrowOuterUpLeft':.25,'BrowOuterUpRight':.25})
    def keep(m,t):
        ids=[i for i,x in enumerate(m.data.materials) if t in x.name]; bm=bmesh.new(); bm.from_mesh(m.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index not in ids],context='FACES'); bm.to_mesh(m.data); bm.free(); return ids[0]
    bi=keep(m,'body'); hi=keep(m2,'head'); nb=lambda a,q:np.array(a.data.bones['Bip01 '+q].head_local); sc=1.015; P=co(m2.data); uv,_=vuv(m2); nn=np.zeros(len(P)*3); m2.data.vertices.foreach_get('normal',nn); nn=nn.reshape(-1,3); hm=np.load(f'{PT}{n}_hair.npy'); w=samp(hm[...,None],uv)[:,0]*(P[:,2]>P[:,2].max()-.20); P-=nn*(.0145*w)[:,None]
    H=nb(arm2,'Head'); c=np.array([0,H[1],H[2]+.09]); hd=P[:,2]>H[2]-.02; P[hd]=c+(P[hd]-c)*np.array([1.045,1.0,.955]); t=np.clip((c[2]-.01-P[:,2])/.09,0,1)*hd; P[:,0]*=1+.10*t*(np.abs(P[:,0])>.012); ch=np.exp(-((P[:,2]-(H[2]+.045))/.022)**2)*np.exp(-((np.abs(P[:,0])-.043)/.02)**2)*(P[:,1]<H[1]-.03); P[:,0]*=1+.07*ch; P[:,1]-=.003*ch
    P=nb(arm,'Head')+(P-H)*sc; setco(m2.data,P)
    # 목 아래 테두리를 옷깃 속까지 늘인다
    b=bmesh.new(); b.from_mesh(m2.data); Nk=nb(arm,'Neck'); ed=[e for e in b.edges if e.is_boundary and all(v.co.z<Nk[2]+.045 for v in e.verts)]; print('neck',Nk,len(ed),P[:,2].min()); r=bmesh.ops.extrude_edge_only(b,edges=ed); vs={v for v in r['geom'] if isinstance(v,bmesh.types.BMVert)}
    for v in vs: v.co.x*=1.32; v.co.y=Nk[1]+(v.co.y-Nk[1])*1.25-.012; v.co.z=min(v.co.z,Nk[2]+.02)-.055
    b.normal_update(); b.to_mesh(m2.data); b.free()
    newmat(m2,hi,n+'_head',PT+n+'_head.png',small(f'{RB}/Male_Child_01/cm001_head_normal.tga',f'{PT}{n}_hn.png',512),rough=.62); bm=newmat(m,bi,n+'_body',PT+n+'_body.png',small(f'{RB}/Male_Child_02/cm012_body_normal.tga',f'{PT}{n}_bn.png',512),rough=.85); N=nb(arm,'Neck'); o=collar(m,bm,N[2]-.032,.074,.076,N[1]-.004,uv=(.40,.30))
    m2.parent=arm; [md.__setattr__('object',arm) for md in m2.modifiers if md.type=='ARMATURE']; m2.data.uv_layers[0].name=m.data.uv_layers[0].name; join(m,m2,o); bpy.data.objects.remove(arm2); dropbones(arm,m,[f'{s} Finger{i}2' for s in 'LR' for i in ('0','1','2','3','4')]); return arm,m
B={'susumu':lambda:boy('susumu','Male_Child_01',.013,1,slim_arm=.602,face=(1.0,1.0,1.02),mood={'BrowDownLeft':.35,'BrowDownRight':.35}),'hiroshi':lambda:boy('hiroshi','Male_Child_01',.012,1,slim_arm=.722,face=(.945,.98,1.0),jaw=-.10,glasses=1,mood={'BrowInnerUp':.7}),'yutaka':yutaka,'fumi':fumi,'mother':mother,'man1':lambda:man('man1','Male_Adult_14','m012','Business_Male_02','m008',1.0,(-.012,.070,.078,.0,(.46,.30))),'man2':lambda:man('man2','Gardener_Male_01','m106','Male_Adult_10','m024',1.0,(-.012,.072,.080,.0,(.46,.40)))}
if __name__=='__main__':
    n=sys.argv[1]; reset(); arm,m=B[n](); arm.name=n; m.name=n+'_mesh'; print(n,len(m.data.polygons),len(arm.data.bones),[round(x,2) for x in m.dimensions]); bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/people_{n}.blend'); select(arm,m)
    with hush(): bpy.ops.export_scene.gltf(filepath=f'{OUT}/people_{n}.glb',use_selection=True,export_format='GLB',export_animations=False,export_skins=True,export_morph=False,export_yup=True,export_vertex_color='NONE')
    if len(sys.argv)>2:
        world((.55,.6,.66),1); light('SUN',(2.5,-4,5),3); h=m.dimensions[2]; f=arm.data.bones['Bip01 Head'].head_local.z; camera((.9,-3.3,h*.6),(0,0,h*.5),50); render(f'{OUT}/pp_{n}.png',420,620,10); camera((.22,-.68,f+.12),(0,0,f+.07),50); render(f'{OUT}/ppf_{n}.png',420,620,14)
