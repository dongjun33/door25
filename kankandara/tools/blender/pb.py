"""소품 조립 도구: 상자, 관, 회전체, 판을 쌓아 하나의 메시로. UV는 실제 크기(m) 기준."""
import sys, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from forest import *
RN=np.random.default_rng(77)
S={'wood':(1.0,1.0),'pillar':(.6,1.2),'beam':(.6,1.2),'cedar':(.7,1.4),'floor':(2.0,2.0),'stone':(1.1,1.1),'rust':(.7,.7),'brass':(.25,.25),'paper':(.6,.6),'cloth':(.8,.8),'rope':(.5,1),'wall':(1.6,1.6),'tatami':(.9,.9),'dirt':(1.4,1.4),'rock':(1.6,1.6)}
def rot(e): return Euler(e).to_matrix() if e is not None else Matrix.Identity(3)
class PB(MB):
    def __init__(s): super().__init__(); s.jit=0
    def _q(s,vs,mat,uv,ao=1,moss=0,n=None):
        a=ao if isinstance(ao,(list,tuple)) else [ao]*len(vs); g=moss if isinstance(moss,(list,tuple)) else [moss]*len(vs); s.add(vs,[tuple(range(len(vs)))],uv,[(x,y,0) for x,y in zip(a,g)],mat,n)
    def box(s,c,d,mat,r=None,ao=(1,1),moss=0,grain=None,skip='',taper=1,o=None,bev=0):
        """c 중심, d 크기. grain: 결이 흐르는 축(기본: 가장 긴 축). ao=(바닥,위)"""
        M=rot(r); c=Vector(c); hx,hy,hz=[v/2 for v in d]; o=Vector(o) if o else Vector((0,0,0)); g=grain if grain is not None else max(range(3),key=lambda i:d[i]); u0,v0=RN.random(2)*4; sc=S.get(mat.split('#')[0],(1,1)); j=s.jit
        P=[Vector((x*hx*(taper if z>0 else 1),y*hy*(taper if z>0 else 1),z*hz))+Vector(RN.normal(0,1,3))*j for z in(-1,1) for y in(-1,1) for x in(-1,1)]; F={'d':(0,2,3,1),'u':(4,5,7,6),'f':(0,1,5,4),'b':(3,2,6,7),'l':(2,0,4,6),'r':(1,3,7,5)}
        for k,f in F.items():
            if k in skip: continue
            ps=[P[i] for i in f]; n=(ps[1]-ps[0]).cross(ps[2]-ps[0]).normalized(); ax=max(range(3),key=lambda i:abs(n[i])); oth=[i for i in range(3) if i!=ax]; a,b=(oth if oth[0]==g else oth[::-1]); 
            uv=[((p[a]+c[a])/sc[0]+u0,(p[b]+c[b])/sc[1]+v0) if mat in('wood','floor','rope') else ((p[b]+c[b])/sc[0]+u0,(p[a]+c[a])/sc[1]+v0) for p in ps]
            zz=[p.z for p in ps]; vs=[M@(p+o)+c for p in ps]; s._q(vs,mat,uv,[ao[0] if z<0 else ao[1] for z in zz],[moss*(1 if (z>0 or k=='u') else .35) for z in zz],[M@n]*4)
    def beam(s,a,b,w,h,mat,ao=(1,1),moss=0,up=(0,0,1)):
        a,b=Vector(a),Vector(b); d=b-a; L=d.length; x=d.normalized(); y=Vector(up).cross(x); y=y.normalized() if y.length>.01 else Vector((0,1,0)); z=x.cross(y); M=Matrix((x,y,z)).transposed(); s.box((a+b)/2,(L,w,h),mat,M.to_euler(),ao,moss,0)
    def tube(s,pts,r,mat,seg=8,ao=1,moss=0,uvl=None,cap=False,vt=1,smooth=True,ang=0):
        """점을 잇는 관. r은 수나 목록. u가 길이 방향"""
        pts=[Vector(p) for p in pts]; n=len(pts); rs=r if isinstance(r,(list,tuple)) else [r]*n; aos=ao if isinstance(ao,(list,tuple)) else [ao]*n; v=[];uv=[];c=[];nn=[]; L=RN.random()*3; ref=Vector((0,0,1)); sc=uvl or S.get(mat,(1,1))[0]
        for i,p in enumerate(pts):
            d=(pts[min(n-1,i+1)]-pts[max(0,i-1)]).normalized(); a=d.cross(ref if abs(d.z)<.95 else Vector((1,0,0))).normalized(); b=a.cross(d); 
            if i: L+=(p-pts[i-1]).length/sc
            for k in range(seg+1): t=k/seg*6.28318+ang; q=a*math.cos(t)+b*math.sin(t); v.append(p+q*rs[i]); nn.append(q); uv.append((L,k/seg*vt) if mat in('rope','wood') else (k/seg*vt,L)); c.append((aos[i],moss*max(0,q.z),0))
        m=seg+1; s.add(v,[(i*m+k,i*m+k+1,(i+1)*m+k+1,(i+1)*m+k)[::-1] for i in range(n-1) for k in range(seg)],uv,c,mat,nn)
        if cap:
            for e,sg in((0,-1),(n-1,1)): d=(pts[e]-pts[e-sg]).normalized(); ps=v[e*m:e*m+seg]; ps=ps if sg<0 else ps[::-1]; s._q(ps,mat,[(q.x*2,q.z*2+q.y*2) for q in ps],aos[e],0,[d]*seg)
    def lathe(s,c,prof,mat,seg=12,ao=1,moss=0,r=None,vt=1,sq=1,ao2=None):
        """prof: (반지름, 높이) 목록을 z축으로 돌린다"""
        M=rot(r); c=Vector(c); v=[];uv=[];cc=[];nn=[]; L=0; n=len(prof); sc=S.get(mat.split('#')[0],(1,1))
        for i,(rr,z) in enumerate(prof):
            a=prof[max(0,i-1)]; b=prof[min(n-1,i+1)]; t=Vector((b[0]-a[0],b[1]-a[1])); t=t.normalized() if t.length>1e-6 else Vector((1,0))
            if i: L+=math.hypot(rr-prof[i-1][0],z-prof[i-1][1])
            for k in range(seg+1): q=k/seg*6.28318; x,y=math.cos(q),math.sin(q)*sq; v.append(M@Vector((x*rr,y*rr,z))+c); nn.append(M@Vector((x*t.y,y*t.y,-t.x))); uv.append((k/seg*vt,L/sc[1])); aa=ao if ao2 is None else ao+(ao2-ao)*i/(n-1); cc.append((aa,moss*max(0,min(1,-t.x+.3)),0))
        m=seg+1; s.add(v,[(i*m+k,i*m+k+1,(i+1)*m+k+1,(i+1)*m+k) for i in range(n-1) for k in range(seg)],uv,cc,mat,nn)
    def quad(s,c,w,h,mat,tile=None,r=None,ao=1,both=False,sub=1,curl=0):
        """XZ 평면의 판(앞면 -Y). tile=(x0,y0,x1,y1)"""
        M=rot(r); c=Vector(c); x0,y0,x1,y1=tile or (0,0,w/.6,h/.6); v=[];uv=[]
        for i in range(sub+1):
            t=i/sub
            for sx in(-.5,.5): v.append(M@Vector((sx*w,-curl*math.sin(t*2.6+sx*.8)*t,h*(.5-t)))+c); uv.append((x0+(x1-x0)*(sx+.5),y1+(y0-y1)*t))
        n=M@Vector((0,-1,0)); s.add(v,[(i*2+2,i*2+3,i*2+1,i*2) for i in range(sub)],uv,[(ao,0,0)]*len(v),mat,[n]*len(v))
        if both: s.add(v,[(i*2,i*2+1,i*2+3,i*2+2) for i in range(sub)],uv,[(ao,0,0)]*len(v),mat,[-n]*len(v))
    def shide(s,c,h,yaw=0,mat='paper',w=.09,n=3):
        """번개 모양으로 접은 흰 종이"""
        M=Matrix.Rotation(yaw,3,'Z'); c=Vector(c); x=0; hh=h/n
        for i in range(n):
            x=(w*.52 if i%2 else 0); z0=-i*hh*.92; tw=RN.normal(0,.35); q=[Vector((x-w/2,0,z0-hh)),Vector((x+w/2,0,z0-hh)),Vector((x+w/2,0,z0)),Vector((x-w/2,0,z0))]; q=[Vector((p.x,p.y+tw*.12*(z0-p.z)+i*.004,p.z)) for p in q]; s._q([M@p+c for p in q],mat,[(p.x*3+.5,p.z*3) for p in q],[.85,.85,1,1],0,[M@Vector((0,-1,.25)).normalized()]*4)
TL=lambda i,j,e=.004:(i*.25+e,1-(j+1)*.25+e,(i+1)*.25-e,1-j*.25-e)
