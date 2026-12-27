"""door25/gekou 꾸러미에 이미 들어 있는 Poly Haven(CC0) 모델을 읽어 Blender 메시로 되돌린다(원본은 건드리지 않는다)."""
import json, os; import numpy as np
from kk import *
G=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../gekou/'); IDX=json.load(open(G+'pack/index.json'))['files']
def raw(n): a,o,l=IDX[n]; f=open(f'{G}pack/p{a}.bin','rb'); f.seek(o); return f.read(l)
_c={}
def load(mat,src='world'):
    if src not in _c: _c[src]=(json.loads(raw(f'mdl/{src}.json')),raw(f'mdl/{src}.bin'))
    J,B=_c[src]; P=[];N=[];U=[];F=[];o=0
    for m in J['meshes']:
        if m['m']!=mat: continue
        n=m['n']; p=np.frombuffer(B,'<u2',n*3,m['p']).reshape(-1,3)/65535*m['sc']+np.array(m['mn']); nn=np.frombuffer(B,'i1',n*3,m['nn']).reshape(-1,3)/127; uv=np.frombuffer(B,'<u2',n*2,m['uv']).reshape(-1,2)/65535*np.array(m['us'])+np.array(m['u0']); i=np.frombuffer(B,'<u4' if m['i32'] else '<u2',m['ni'],m['i']).reshape(-1,3)
        P.append(p);N.append(nn);U.append(uv);F.append(i.astype(int)+o); o+=n
    return np.vstack(P),np.vstack(N),np.vstack(U),np.vstack(F)
def groups(P,F,gap=.02):
    """떨어진 물건끼리 나눈다(위치가 겹치거나 닿으면 한 덩어리)"""
    from scipy.spatial import cKDTree; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    n=len(P); e=np.vstack([F[:,[0,1]],F[:,[1,2]]]); k=cKDTree(P).query_pairs(gap,output_type='ndarray') if n<60000 else np.zeros((0,2),int); e=np.vstack([e,k]); return cc(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)),False)
def mesh(name,mat,P,N,U,F,center=True):
    """y가 위인 좌표를 Blender 좌표로 바꾸고 바닥 가운데를 원점으로"""
    P=np.stack([P[:,0],-P[:,2],P[:,1]],1); N=np.stack([N[:,0],-N[:,2],N[:,1]],1)
    if center: a,b=P.min(0),P.max(0); P=P-[(a[0]+b[0])/2,(a[1]+b[1])/2,a[2]]
    me=bpy.data.meshes.new(name); me.from_pydata(P.tolist(),[],F.tolist()); me.materials.append(bpy.data.materials.get(mat) or bpy.data.materials.new(mat)); u=me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv',np.stack([U[:,0],1-U[:,1]],1)[F.ravel()].ravel()); me.polygons.foreach_set('use_smooth',[True]*len(F)); me.normals_split_custom_set_from_vertices(N.tolist()); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
def pick(name,mat,k=0,src='world',gap=.02,near=None):
    P,N,U,F=load(mat,src); n,l=groups(P,F,gap); sz=np.bincount(l); od=np.argsort(-sz)
    if near is not None: od=sorted(range(n),key=lambda g:np.linalg.norm(P[l==g].mean(0)-near) if sz[g]>50 else 1e9)
    g=od[k]; s=l==g; m=np.cumsum(s)-1; f=F[s[F[:,0]]]; return mesh(name,mat,P[s],N[s],U[s],m[f])
if __name__=='__main__':
    for m,s in(('P_Television_01','world'),('P_vintage_grandfather_clock_01','world'),('P_tea_set_01','world'),('P_wooden_bucket_01','world'),('P_SchoolDesk_01','world'),('P_SchoolChair_01','world'),('P_brass_candleholders_01','world'),('P_round_spectacles','extra'),('P_wall_clock','world'),('P_vintage_wooden_drawer_01','world'),('P_vintage_grandfather_clock_01_glass','world')):
        try:
            P,N,U,F=load(m,s); n,l=groups(P,F); sz=np.bincount(l); od=np.argsort(-sz)[:6]; print(m,len(P),len(F),'groups',n,[(int(sz[g]),(P[l==g].max(0)-P[l==g].min(0)).round(2).tolist()) for g in od])
        except Exception as e: print(m,'x',repr(e))
