"""상자를 맡은 집의 무늬: 고리 안에 매달린 거미. 붓으로 긋고 먹이 번지게 한다(실제 가문의 것이 아님)."""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
S=1024
def ns(c,seed,o=4,m=None):
    r=np.random.default_rng(seed); a=np.zeros((S,S)); t=0; k=1; cy,cx=c if isinstance(c,tuple) else (c,c)
    for _ in range(o): a+=k*nd.zoom(r.random((cy+3,cx+3)),(S/cy,S/cx),order=3)[:S,:S]; t+=k; k*=.5; cy*=2; cx*=2
    a/=t; return (a-a.min())/(a.max()-a.min())
sm=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def curve(P,n=60):
    P=np.array(P,float); o=[]; m=len(P)
    for i in range(m-1):
        a,b,c,d=P[max(0,i-1)],P[i],P[i+1],P[min(m-1,i+2)]
        for t in np.linspace(0,1,n,endpoint=False): o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.array(o+[P[-1]])
class Brush:
    def __init__(s,seed=1): s.m=np.zeros((S,S)); s.r=np.random.default_rng(seed); s.y,s.x=np.mgrid[0:S,0:S].astype(float)
    def line(s,P,w,dry=.3,taper=True):
        """P: -1~1 좌표, w(t): 굵기, dry: 끝으로 갈수록 갈라지는 정도. 붓털 하나하나를 따로 긋는다"""
        q=curve(P)*S*.5+S*.5; n=len(q); d=np.gradient(q,axis=0); L=np.hypot(*d.T)+1e-6; nx,ny=-d[:,1]/L,d[:,0]/L; im=Image.new('L',(S,S),0); g=ImageDraw.Draw(im); H=26
        for h in range(H):
            u=(h+.5)/H*2-1; st=max(0,s.r.normal(0,.02)); en=1-abs(s.r.normal(0,dry*.5))*(.4+.6*abs(u)); jit=nd.gaussian_filter1d(s.r.normal(0,1,n),14)*.35; skip=nd.gaussian_filter1d(s.r.random(n),9); th=.5-dry*.055
            for i in range(0,n-2,2):
                t=i/(n-1)
                if t<st or t>en or (t>.35 and skip[i]>1-th*(.92 if t<.8 else .97) ): continue
                W=w(t)*S*.5; k=u*W*(1+.05*jit[i]); r=max(1.3,W/H*1.9); x,y=q[i,0]+nx[i]*k,q[i,1]+ny[i]*k; g.line([x,y,q[i+2,0]+nx[i+2]*k,q[i+2,1]+ny[i+2]*k],fill=255,width=int(r*2))
        s.m=np.maximum(s.m,np.asarray(im,float)/255)
    def dab(s,x,y,rx,ry): e=np.hypot((s.x/S*2-1-x)/rx,(s.y/S*2-1-y)/ry); s.m=np.maximum(s.m,sm(e,1.03,.97))
def spider(kind='a6'):
    b=Brush(5); arc=lambda r,a0,a1,n=16:[(np.cos(a)*r,np.sin(a)*r) for a in np.radians(np.linspace(a0,a1,n))]
    b.line(arc(.86,-74,262),lambda t:.046*(.72+.55*np.sin(np.pi*min(1,t*1.15+.12))**.7)*(1-.45*max(0,t-.8)/.2),.5)   # 한 번에 두른 고리
    legs8=[((.10,-.13),(.30,-.44),(.24,-.68)),((.13,-.06),(.46,-.26),(.62,-.40)),((.13,.02),(.48,.02),(.63,.26)),((.10,.08),(.36,.26),(.34,.66))]
    legs6=[((.10,-.14),(.37,-.45),(.27,-.70)),((.13,-.04),(.51,-.17),(.67,.12)),((.11,.05),(.45,.20),(.38,.67))]
    for q in(legs8 if kind[-1]=='8' else legs6):
        for sg in(1,-1):
            j=lambda:b.r.normal(0,.012); P=[(sg*x+j(),y+j()) for x,y in q]; a,k,e=P; mid1=((a[0]+k[0])/2,(a[1]+k[1])/2-.02); mid2=((k[0]+e[0])/2+sg*.035,(k[1]+e[1])/2); b.line([a,mid1,k,mid2,e],lambda t:.037*(1.05-.62*t+.45*np.exp(-((t-.5)/.07)**2)),.35)
    b.line([(.01,-.80),(0,-.5),(0,-.20)],lambda t:.015+.006*t,.2)   # 매달린 실
    b.dab(0,-.09,.095,.10)
    if kind[0]=='a': b.line([(np.cos(a)*.155,.20+np.sin(a)*.215) for a in np.radians(np.linspace(-100,262,18))],lambda t:.042,.15); b.dab(0,.21,.055,.07)
    else: b.dab(0,.22,.15,.215)
    m=b.m; k=ns(26,31)-.5; j=ns(26,32)-.5; f=ns(110,33,2)-.5; y,x=b.y,b.x; m=nd.map_coordinates(m,[y+k*16+f*7,x+j*16+f*7],order=1); m=nd.gaussian_filter(m,2.2)
    wear=sm(ns(9,41,5)*.62+ns(150,42,2)*.38,.60,.72); a=np.clip(m*(1-.75*wear),0,1)
    fe=ns(60,51,4); h1=nd.gaussian_filter(m,17); h2=nd.gaussian_filter(m,50); bleed=np.clip(sm(h1+.42*(fe-.5),.08,.40)*.70+sm(h2+.24*(ns(7,52)-.5),.02,.34)*.62,0,1)   # 종이결을 따라 스민 먹
    return a,bleed
def on(a,bl,bg,col,ink,kb=.75,ka=.95):
    t=(bl*kb)[...,None]; o=bg*(1-t)+np.array(ink)*t; t=(a*ka*(.86+.14*ns(70,61,3)))[...,None]; return o*(1-t)+np.array(col)*t
def cell(n=256):
    """나무에 넣을 한 칸(RGBA): 번진 먹 자리 위에 누런 붓질"""
    a,bl=spider(); k=np.clip(a*1.08,0,1)[...,None]; c=np.array([.055,.040,.028])*(1-k)+np.array([.74,.62,.40])*(.80+.26*ns(9,62,4))[...,None]*k; e=np.hypot(*(np.mgrid[0:S,0:S]/S*2-1)); al=np.clip(np.maximum(a,bl*.92*sm(e,1.0,.90)),0,1); return Image.fromarray((np.dstack([c,al]).clip(0,1)*255).astype('uint8')).resize((n,n),Image.LANCZOS)
if __name__=='__main__':
    import sys; w=[]
    for k in('a6',):
        a,bl=spider(k); wood=np.array([.20,.12,.07])*(.7+.6*ns((60,4),71)[...,None]); pap=np.array([.62,.54,.38])*(.85+.3*ns(6,72)[...,None])
        w.append(np.vstack([on(a,bl,wood,(.80,.66,.38),(.045,.03,.02)),on(a,bl,pap,(.07,.06,.05),(.16,.13,.10),.45)]))
    Image.fromarray((np.hstack(w).clip(0,1)*255).astype('uint8')).save(sys.argv[1])
