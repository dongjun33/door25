"""Microsoft Rocketbox(MIT)의 동작 기록에서 걷기·뛰기·서 있기를 뽑아 assets/mocap.json으로 줄인다.
python mocap.py <Microsoft-Rocketbox 폴더>   뼈의 세계 회전(glTF 좌표, Y가 위, +Z가 앞)과 골반 자리를 담는다. 왼발이 땅에 닿는 때가 0이다."""
import bpy,sys,os,io,contextlib,json,base64,numpy as np
from mathutils import Matrix
RB=sys.argv[1]+'/Assets/Animations/all_animations_max_motextr_'; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/mocap.json')
B='Pelvis,Spine,Spine1,Spine2,Neck,Head'.split(',')+[s+n for s in('L_','R_') for n in('Clavicle','UpperArm','Forearm','Hand','Finger0','Finger1','Finger2','Finger3','Finger4','Finger01','Finger11','Finger21','Finger31','Finger41','Thigh','Calf','Foot','Toe0')]
CL=[('stroll','xy/m_walk_stroll_01',24),('walk','xy/m_walk_neutral',24),('fast','xy/m_walk_fast_02',24),('run','xy/m_run_neutral_01',24),('dash','xy/m_run_fast_02',24),('idle0','static/m_idle_breathe_01',0),('idle1','static/m_idle_neutral_03',0)]
C=Matrix(((1,0,0),(0,0,1),(0,-1,0))); out={'bones':B,'clips':{}}
def rot(a,b): return (C@(a.matrix_world@b.matrix).to_3x3().normalized()).to_quaternion()
for k,f,N in CL:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with contextlib.redirect_stdout(io.StringIO()): bpy.ops.import_scene.fbx(filepath=RB+f+'.max.fbx')
    a=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]; r=a.animation_data.action.frame_range; L=r[1]-r[0]; sc=bpy.context.scene; P=a.pose.bones; at=lambda n:C@((a.matrix_world@P['Bip01 '+n].matrix).translation)
    def go(t): f=r[0]+t; sc.frame_set(int(f//1),subframe=f%1)
    go(0); leg=(at('L Thigh')-at('L Calf')).length+(at('L Calf')-at('L Foot')).length; p0=at('Pelvis').copy(); go(L); p1=at('Pelvis').copy(); D=(p1-p0).z if N else 0; n=N or max(8,round(L/30*6)); off=0
    if N: # 왼발이 가장 앞에 있을 때를 0으로
        z=[]; 
        for i in range(96): go(i/96*L); z.append((at('L Foot')-at('Pelvis')).z)
        off=int(np.argmax(z))/96
    Q=[];T=[]; pq=None
    for i in range(n):
        u=(i/n+off)%1; go(u*L); p=at('Pelvis')-p0; T+= [p.x/leg, at('Pelvis').y/leg, (p.z-D*u)/leg]; qs=[]
        for j,b in enumerate(B):
            q=rot(a,P['Bip01 '+b.replace('_',' ')])
            if pq and q.dot(pq[j])<0: q=-q
            qs.append(q.copy()); Q+=[q.x,q.y,q.z,q.w]
        pq=qs
    T=np.array(T).reshape(-1,3); T[:,0]-=T[:,0].mean(); T[:,2]-=T[:,2].mean()
    out['clips'][k]={'n':n,'dur':round(L/30,4),'stride':round(D/leg,4),'q':base64.b64encode((np.array(Q)*32767).round().astype('<i2').tobytes()).decode(),'p':[round(float(x),4) for x in T.ravel()]}
    print(k,n,'dur',L/30,'stride/leg',round(D/leg,3),'speed/leg',round(D/leg/(L/30),2),'leg',round(leg,3),'off',off)
json.dump(out,open(OUT,'w'),separators=(',',':')); print(os.path.getsize(OUT))
