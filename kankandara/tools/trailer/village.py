"""예고편 1부에 나오는 1960년대 산골 마을: 안개 낀 논, 초가, 나무 전봇대. 층마다 따로 그려 카메라가 조금씩 다가가게 한다."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
W,H=1680,1260; R=np.random.default_rng(63); Y,X=np.mgrid[0:H,0:W].astype(float)
def ns(cy,cx,seed,o=5):
    r=np.random.default_rng(seed); a=np.zeros((H,W)); k=1; t=0
    for _ in range(o):
        a+=k*nd.zoom(r.random((int(cy)+3,int(cx)+3)),(H/cy,W/cx),order=3)[:H,:W]; t+=k; k*=.5; cy*=2; cx*=2
        if cx>W/3 or cy>H/3: break
    a/=t; return (a-a.min())/(a.max()-a.min())
def draw(f,b=.8): i=Image.new('L',(W,H),0); f(ImageDraw.Draw(i)); return nd.gaussian_filter(np.asarray(i,float)/255,b)
def ridge(y0,amp,seed,tree=0):
    r=np.random.default_rng(seed); x=np.arange(W); y=sum(amp/k**1.1*np.sin(x/W*6.28*k*(.5+.5*r.random())+r.random()*6.28) for k in range(1,9))+y0
    if tree: s=nd.gaussian_filter1d(r.random(W),1.2); y-=np.abs(s-.5)*tree*4+nd.gaussian_filter1d(r.random(W),5)*tree
    return y
def layers():
    """[(밝기 그림, 덮는 정도, 깊이)] 먼 것부터"""
    L=[]; sky=.74-.16*(Y/H)+.10*(ns(4,3,1)-.5); L.append((sky,np.ones((H,W)),.0))
    for y0,amp,tn,sd,tr,dp in((520,95,.60,3,3,.05),(610,80,.46,5,7,.10),(700,42,.30,8,14,.2)):
        y=ridge(y0,amp,sd,tr); m=np.clip(Y-y[None],0,1); m=nd.gaussian_filter(m,1.2-.2*dp); f=np.clip((Y-y[None])/260,0,1); L.append((tn+.05*(ns(40,60,sd+20)-.5)*2+(.70-tn)*f**1.2,m,dp))
    # 논: 물 고인 층계와 벼 줄기
    g=np.clip((Y-790)/470,0,1); band=(np.sin(np.log1p(g*14)*9+.7*ns(3,3,31)*3)>.62).astype(float); gr=.36+.18*(1-g)+.12*(ns(160,60,32)-.5)*(.4+g)-.20*nd.gaussian_filter(band,2.2); wt=(ns(5,2.5,33)>.60)*(g>.03); gr=np.where(nd.gaussian_filter(wt.astype(float),6)>.5,.58+.1*(ns(90,6,34)-.5),gr); road=nd.gaussian_filter((np.abs(X-(930-240*g**.8))<8+150*g**1.25).astype(float),3); gr=gr*(1-road*.75)+road*.75*(.56+.10*(ns(80,90,35)-.5)); L.append((gr,nd.gaussian_filter((Y>792).astype(float),3),.34))
    def house(x,y,w,s): # 초가 한 채
        h=w*.30; r=np.random.default_rng(s); rf=[(x-w*.66,y-h*.92),(x-w*.50,y-h*1.5),(x-w*.30,y-h*2.35),(x+w*.30,y-h*2.38),(x+w*.52,y-h*1.45),(x+w*.67,y-h*.90)]
        wall=draw(lambda d:d.rectangle([x-w*.5,y-h*1.1,x+w*.5,y],fill=255)); roof=draw(lambda d:(d.polygon(rf,fill=255),d.rectangle([x-w*.31,y-h*2.5,x+w*.31,y-h*2.33],fill=255)),1.6); win=draw(lambda d:d.rectangle([x-w*.12,y-h*.82,x+w*.10,y-h*.18],fill=255),1.2); post=draw(lambda d:[d.line([(x+w*q,y-h),(x+w*q,y)],fill=255,width=4) for q in(-.5,-.3,-.12,-.01,.10,.3,.5)])
        t=.26*np.ones((H,W)); t=t*(1-win)+win*.80; t=t*(1-post*.7)+post*.7*.10; st=.15+.16*(ns(10,240,s+3)-.3); t=t*(1-roof)+roof*st; L.append((t,np.maximum(wall,roof),.42))
    house(330,850,200,41); house(560,838,150,42); house(1330,858,230,43); house(1130,832,120,44)
    P=[(1010,834,118,.4),(1065,872,210,.55),(1180,960,410,.75),(1455,1180,960,1.15)]; tops=[]
    for x,y,h,dp in P:
        w=h*.021; a=draw(lambda d:(d.polygon([(x-w,y),(x+w,y),(x+w*.7+h*.012,y-h),(x-w*.7+h*.012,y-h)],fill=255),[d.line([(x-h*.11+h*.012,y-h*k),(x+h*.13+h*.012,y-h*(k+.008))],fill=255,width=max(2,int(h*.018))) for k in(.93,.83)],[d.ellipse([x+h*q-h*.012,y-h*.965,x+h*q+h*.012,y-h*.935],fill=255) for q in(-.09,.10,.13)]),.7); L.append((.09+.06*ns(6,200,int(h)),a,dp)); tops.append([(x+h*q,y-h*k) for q,k in((-.09,.94),(.12,.94),(-.09,.84),(.12,.84))])
    def wires(d):
        for a,b in zip(tops,tops[1:]+[[(q[0]*1.0+560,q[1]-420) for q in tops[-1]]]):
            for p,q in zip(a,b): pts=[(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t+abs(q[0]-p[0])*.16*4*t*(1-t)*.5) for t in np.linspace(0,1,24)]; d.line(pts,fill=235,width=2)
    L.append((np.full((H,W),.12),draw(wires,.6),.75))
    # 길 위에 혼자 선 사람: 등을 돌리고 산을 본다
    fx,fy,fh=806,1000,96; q=lambda a,b:(fx+a*fh,fy-b*fh); fig=draw(lambda d:(d.ellipse([*q(-.07,1.0),*q(.07,.84)],fill=255),d.polygon([q(-.075,.94),q(.075,.94),q(.10,.60),q(-.10,.60)],fill=255),d.polygon([q(-.07,.84),q(.07,.84),q(.15,.76),q(.20,.44),q(.13,.42),q(.11,.55),q(.12,.30),q(.10,.0),q(-.10,.0),q(-.12,.30),q(-.11,.55),q(-.13,.42),q(-.20,.44),q(-.15,.76)],fill=255)),1.5); L.append((np.full((H,W),.07),fig,.62))
    return L
class Village:
    def __init__(s): s.L=layers(); s.f1=ns(5,3,71); s.f2=ns(7,4,72)
    def frame(s,t,D=2.9):
        k=t/D; o=np.zeros((H,W))
        for c,m,dp in s.L:
            z=1+.045*k*(.3+dp); f=lambda a,o_:nd.affine_transform(a,[1/z,1/z],offset=[H*.55*(1-1/z)*1.0,W*.52*(1-1/z)+(-14+28*k)*dp],order=1,mode='nearest'); M=f(m,1); o=o*(1-M)+f(np.broadcast_to(c,(H,W)).astype(float),1)*M
            if dp in(.10,.2,.42): h={.10:660,.2:760,.42:845}[dp]; fg=np.exp(-((Y-h)/62)**2)*(.35+.75*np.roll(s.f1 if dp!=.2 else s.f2,int(26*t),1)); o=o*(1-.62*fg)+.68*.62*fg
        return np.clip(o,0,1)
if __name__=='__main__':
    import sys; v=Village(); Image.fromarray((v.frame(1.4)*255).astype('uint8')).save(sys.argv[1])
