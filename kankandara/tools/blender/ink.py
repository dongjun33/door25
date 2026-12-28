"""유래 이야기 다섯 장: 오래된 종이에 그린 먹그림. python ink.py [번호] (Blender 불필요)"""
import sys, os, math, numpy as np, scipy.ndimage as nd
from PIL import Image, ImageDraw
H_=os.path.dirname(os.path.abspath(__file__)); A=os.path.join(H_,'../../assets'); W,H=1600,900; SS=2
def noise(sx,sy,seed,o=3):
    r=np.random.default_rng(seed); a=np.zeros((H,W)); k=1; t=0
    for i in range(o):
        n=r.random((max(2,int(H/sy*2**i))+3,max(2,int(W/sx*2**i))+3)); z=nd.zoom(n,(H/(n.shape[0]-3),W/(n.shape[1]-3)),order=3)[:H,:W]; a[:z.shape[0],:z.shape[1]]+=z*k; t+=k; k*=.5
    return a/t
def sp(P,n=14,closed=True):
    P=np.array(P,float); m=len(P); o=[]
    for i in range(m if closed else m-1):
        a,b,c,d=(P[(i-1)%m],P[i],P[(i+1)%m],P[(i+2)%m]) if closed else (P[max(0,i-1)],P[i],P[i+1],P[min(m-1,i+2)])
        for t in np.linspace(0,1,n,endpoint=False): o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    if not closed: o.append(P[-1])
    return np.array(o)
class Art:
    def __init__(s,seed=1,dark=0):
        s.seed=seed; s.k=seed*100; r=noise(500,500,s.k+1); f=noise(7,3,s.k+2,2); v=np.hypot((np.mgrid[0:H,0:W][1]/W-.5)*1.15,(np.mgrid[0:H,0:W][0]/H-.5)*1.1); b=np.array([.80,.71,.545]); a=b*(1+.16*(r-.5)[...,None]+.13*(f-.5)[...,None]); st=nd.gaussian_filter((noise(260,200,s.k+3)>.56).astype(float),10); a*=1-.12*(st-nd.gaussian_filter(st,24)).clip(0,1)[...,None]*3; a*=(1-.62*np.clip((v-.36)*2,0,1)**1.4)[...,None]; s.a=a; s.dx=(noise(26,26,s.k+5)-.5); s.dy=(noise(26,26,s.k+6)-.5); s.gr=noise(5,5,s.k+7,2); s.big=noise(190,120,s.k+8)
    def mask(s,f): im=Image.new('L',(W*SS,H*SS),0); f(ImageDraw.Draw(im)); return np.asarray(im.resize((W,H),Image.LANCZOS),float)/255
    def poly(s,P,smooth=True,closed=True): q=sp(P) if smooth else np.array(P,float); return s.mask(lambda d:d.polygon([(x*SS,y*SS) for x,y in q],fill=255))
    def stroke(s,P,w,smooth=True,n=26):
        q=sp(P,n,False) if smooth else np.array(P,float); m=len(q)
        def f(d):
            for i,(x,y) in enumerate(q): r=(w(i/(m-1)) if callable(w) else w)*SS; d.ellipse([x*SS-r,y*SS-r,x*SS+r,y*SS+r],fill=255)
        return s.mask(f)
    def wob(s,m,k):  # 번진 테두리
        if k<=0: return m
        y,x=np.mgrid[0:H,0:W]; return nd.map_coordinates(m,[y+s.dy*k*2,x+s.dx*k*2],order=1,mode='nearest')
    def ink(s,m,tone=.9,col=(.075,.065,.06),wob=7,soft=.8,edge=.35,wash=.35,fade=None,over=False):
        m=s.wob(m,wob); m=nd.gaussian_filter(m,soft)
        if over: s.a=s.a*(1-m[...,None])+s.under*m[...,None]
        e=np.clip(m-nd.gaussian_filter(m,9),0,1); d=tone*(1-wash*np.clip((s.big-.38)*2.6,0,1))*(1-.28*(s.gr-.35).clip(0,1)); d=np.clip(d+edge*e,0,1); 
        if fade is not None: d=d*fade
        t=(m*d)[...,None]; s.a=s.a*(1-t)+np.array(col)*t*(.7+.3*s.a)
    def lift(s,m,k=.6,col=(.90,.86,.76)): t=(m*k)[...,None]; s.a=s.a*(1-t)+np.array(col)*t
    def mountains(s,y0,amp,tone,seed,rough=.5,hz=(0,1)):
        r=np.random.default_rng(seed); x=np.linspace(0,W,120); y=np.zeros(120)
        for k in range(1,7): y+=np.sin(x/W*6.28*k*(.6+.5*r.random())+r.random()*6.3)*amp/k**1.15*(.6+.8*r.random())
        y=y0+y; yy=np.mgrid[0:H,0:W][0]; m=s.poly([*zip(x,y),(W+40,H+40),(-40,H+40)],False); top=np.interp(np.arange(W),x,y); f=np.exp(-np.clip(yy-top[None],0,None)/(H*.16)); s.ink(m,tone,wob=10,soft=1.2,edge=.5,fade=.12+.88*f); return top
    def pines(s,top,n,h,tone,seed):
        r=np.random.default_rng(seed)
        def f(d):
            for _ in range(n):
                x=r.random()*W; y=top[int(min(W-1,x))]+8; q=h*(.5+r.random()); d.line([(x*SS,y*SS),(x*SS,(y-q)*SS)],fill=255,width=int(SS*1.6))
                for k in range(7): t=k/7; w=q*.24*(1-t)+1; yy=y-q*(.15+t*.85); d.polygon([((x-w)*SS,yy*SS),(x*SS,(yy-q*.17)*SS),((x+w)*SS,yy*SS)],fill=255)
        s.ink(s.mask(f),tone,wob=3,soft=.7,edge=.2,wash=.6)
    def house(s,x,y,w,tone=.8):
        h=w*.34; s.ink(s.poly([(x-w*.62,y-h),(x-w*.38,y-h*1.95),(x+w*.38,y-h*1.95),(x+w*.62,y-h)],False),tone,wob=3,edge=.4); s.ink(s.poly([(x-w*.46,y-h),(x+w*.46,y-h),(x+w*.46,y),(x-w*.46,y)],False),tone*.55,wob=3,edge=.5); s.lift(s.poly([(x-w*.1,y-h*.8),(x+w*.1,y-h*.8),(x+w*.1,y-h*.05),(x-w*.1,y-h*.05)],False),.5)
    def miko(s,x,y,h,face=1,legs=True,arms='up',tone=.95):
        """x,y 발치. h 키. 흰 저고리는 종이색을 살리고 테두리를 그린다"""
        u=h/100; X=lambda a:x+a*u*face; Y=lambda b:y-b*u; P=lambda q:[(X(a),Y(b)) for a,b in q]
        if legs: s.ink(s.poly(P([(-9,52),(9,52),(15,28),(20,1),(-19,1),(-14,28)])),.86,(.40,.075,.045),wob=3,edge=.3); 
        bd=s.poly(P([(-9,50),(9,50),(8,66),(10,78),(4,83),(-4,83),(-10,78),(-8,66)])); 
        if arms=='up': sl=[P([(6,79),(24,86),(38,96),(41,92),(35,70),(24,64),(12,68)]),P([(-7,79),(-20,72),(-30,60),(-31,44),(-20,43),(-12,62)])]
        elif arms=='down': sl=[P([(6,80),(14,70),(20,52),(18,38),(9,40),(7,60)]),P([(-6,80),(-14,70),(-20,52),(-18,38),(-9,40),(-7,60)])]
        else: sl=[P([(6,80),(22,84),(44,84),(45,74),(36,58),(24,60),(10,68)]),P([(-6,80),(-22,84),(-44,84),(-45,74),(-36,58),(-24,60),(-10,68)])]
        for m in [bd]+[s.poly(q) for q in sl]: s.ink(np.clip(nd.maximum_filter(m,5)-nd.minimum_filter(m,3),0,1),tone*.9,wob=2,edge=.1); s.lift(nd.minimum_filter(m,3),.86,(.90,.87,.80))
        s.ink(s.stroke(P([(-5,80),(4,66),(6,52)]),u*.45),.5,wob=1); s.ink(s.stroke(P([(5,80),(-4,66),(-5,52)]),u*.45),.5,wob=1)
        s.lift(s.poly(P([(-4.6,91),(-3,84.5),(0,82.500),(3.5,84.500),(5,91),(3,96),(-3,96)])),.9,(.88,.82,.70)); s.ink(s.poly(P([(4,99),(6,94),(3.4,93.5),(-1,95),(-3,90),(-4.5,80),(-5,62),(-7,44),(-13,46),(-12,66),(-8,84),(-7,95),(-3,100)])),tone,wob=2,edge=.1)
        return X,Y
    def man(s,x,y,h,tone=.9,face=1,torch=False,hat=False):
        u=h/100; P=lambda q:[(x+a*u*face,y-b*u) for a,b in q]; s.ink(s.poly(P([(-11,0),(-13,38),(-15,70),(-8,82),(8,82),(15,70),(13,38),(11,0),(2,0),(0,30),(-2,0)])),tone,wob=3,edge=.2); s.ink(s.poly(P([(-6,90),(-5,98),(0,100.5),(5,98),(6,90),(4,83),(-4,83)])),tone,wob=2)
        if hat: s.ink(s.poly(P([(-17,92),(0,106),(17,92)]),False),tone*.9,wob=2)
        if torch: s.ink(s.stroke(P([(13,66),(24,72),(27,104)]),u*1.7),tone,wob=2); q=P([(27,122)])[0]; fl=s.poly(P([(22,106),(20,116),(26,132),(29,122),(34,112),(31,105)])); s.lift(nd.gaussian_filter(s.mask(lambda d:d.ellipse([(q[0]-60*u)*SS,(q[1]-60*u)*SS,(q[0]+60*u)*SS,(q[1]+60*u)*SS],fill=255)),24*u),.40,(.92,.62,.32)); s.ink(fl,.85,(.86,.36,.08),wob=2,edge=.5)
    def snake(s,P,w,tone=.95,scales=True,belly=1):
        q=sp(P,40,False); m=len(q); r=np.array([w(i/(m-1)) for i in range(m)]); t=np.gradient(q,axis=0); t/=np.linalg.norm(t,axis=1)[:,None]+1e-9; nn=np.stack([-t[:,1],t[:,0]],1); s.under=s.under if hasattr(s,'under') else s.a.copy(); s.ink(s.stroke(P,w,n=40),tone,wob=4,edge=.25,wash=.18,over=True)
        ln=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))])
        def rows(d):
            L=0
            while L<ln[-1]:
                i=int(np.searchsorted(ln,L)); i=min(i,m-1); R=r[i]; st=max(5,R*.20)
                if R>9:
                    for sg in(-1,1):
                        pts=[]
                        for k in np.linspace(-.92,.92,9): a=L+k*R*.9*sg; j=min(m-1,max(0,int(np.searchsorted(ln,a)))); o=q[j]+nn[j]*r[j]*k; pts.append((o[0]*SS,o[1]*SS))
                        d.line(pts,fill=150,width=max(1,int(SS*R*.018+1)))
                L+=st
        if scales: s.lift(s.wob(s.mask(rows),3)*(1-.55*np.clip(s.big*1.8-.6,0,1)),.30,(.72,.65,.52))
        def hl(d):
            pts=[((q[i]+nn[i]*r[i]*-.45*belly)[0]*SS,(q[i]+nn[i]*r[i]*-.45*belly)[1]*SS) for i in range(m)]; [d.ellipse([x-r[i]*.24*SS,y-r[i]*.24*SS,x+r[i]*.24*SS,y+r[i]*.24*SS],fill=255) for i,(x,y) in enumerate(pts)]
        s.lift(nd.gaussian_filter(s.mask(hl),7)*np.clip(s.gr*1.6-.35,0,1),.30,(.66,.60,.48)); return q,r
    def head(s,x,y,u,face=1,rot=0,open_=.4):
        c,sn=math.cos(rot),math.sin(rot); P=lambda q:[(x+(a*c-b*sn)*u*face,y+(a*sn+b*c)*u) for a,b in q]
        up=[(-34,-20),(-12,-30),(14,-31),(38,-20),(62,-8),(74,2),(70,8),(50,7),(20,8),(-8,14),(-30,20)]; lo=[(-32,6),(-8,12),(18,14+16*open_),(44,16+34*open_),(60,18+42*open_),(56,26+44*open_),(34,30+30*open_),(6,30+10*open_),(-22,28)]
        s.ink(s.poly(P(lo)),.95,wob=3,over=True); s.ink(s.poly(P([(-6,11),(20,8),(50,7),(66,7),(50,14+30*open_),(20,14+15*open_)])),.8,(.33,.05,.03),wob=2); s.ink(s.poly(P(up)),.95,wob=3,edge=.12,wash=.18,over=True)
        s.lift(s.poly(P([(56,6),(60,6),(57.5,24)]),False),.95); s.lift(s.poly(P([(46,7),(49,7),(47.5,17)]),False),.95); s.lift(s.poly(P([(24,-18),(33,-20),(38,-14),(30,-12)])),.95,(.93,.80,.42)); s.ink(s.stroke(P([(31.500,-19.500),(31.500,-12.500)]),u*1.0),.95,wob=0); s.ink(s.stroke(P([(40,16),(64,18+18*open_),(84,14+22*open_),(92,8+20*open_)]),u*.9),.9,(.50,.07,.04),wob=2)
        for k in range(16): a=-26+k*4.6; s.lift(s.stroke(P([(a,-24+abs(k-7)*.5),(a+5,-14)]),u*.45,False),.20)
    def mist(s,y,h,k,seed): yy=np.mgrid[0:H,0:W][0]; n=noise(420,70,seed); m=np.exp(-((yy-y)/h)**2)*np.clip((n-.28)*2.2,0,1); s.lift(nd.gaussian_filter(m,6),k,(.80,.725,.58))
    def spatter(s,n,seed,col=(.075,.065,.06),box=(0,0,W,H),mx=5):
        r=np.random.default_rng(seed)
        def f(d):
            for _ in range(n): x=box[0]+r.random()*(box[2]-box[0]); y=box[1]+r.random()*(box[3]-box[1]); q=(r.random()**4*mx+.5)*SS; d.ellipse([x*SS-q,y*SS-q*.8,x*SS+q,y*SS+q],fill=int(110+r.random()*145))
        s.ink(s.mask(f),.85,col,wob=1,edge=0)
    def save(s,n): a=s.a*(1+.05*(np.random.default_rng(3).random((H,W,1))-.5)); a[...,2]*=.97; Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).save(f'{A}/ink/{n}.webp',quality=80,method=6); print(n,os.path.getsize(f'{A}/ink/{n}.webp'))
def crest(s,cx,cy,r,k,al,white=False):
    im=Image.open(A+'/tex/print.webp').convert('RGBA'); i,j=k; t=im.width//4; q=im.crop((i*t,j*t,(i+1)*t,(j+1)*t)).resize((int(r*2),)*2,Image.LANCZOS); a=np.asarray(q,float); m=np.zeros((H,W)); al2=a[...,3]/255*(np.clip(a[...,:3].mean(2)/max(1,np.percentile(a[...,:3].mean(2),99)),0,1) if white else 1); al2=al2/max(.01,np.percentile(al2,99)); x,y=int(cx-r),int(cy-r); m[y:y+al2.shape[0],x:x+al2.shape[1]]=al2
    if not white and cy>750: return s.ink(m,al*1.25,wob=2,soft=.6,edge=.1)
    s.lift(m,al,(.88,.76,.50) if white else (.70,.64,.52))
def spider(s,cx,cy,r,k=1):
    """또렷한 거미 무늬: 짙은 먹으로 긋고 종이에 번지게"""
    import crest as sp; a,b=sp.spider(); q=lambda m:np.asarray(Image.fromarray((m*255).astype('uint8')).resize((int(r*2),)*2,Image.LANCZOS),float)/255; x,y=int(cx-r),int(cy-r); m=np.zeros((H,W)); n=m.copy(); z=q(a); m[y:y+z.shape[0],x:x+z.shape[1]]=z; n[y:y+z.shape[0],x:x+z.shape[1]]=q(b); s.ink(nd.gaussian_filter(n,r*.05),.42*k,(.16,.12,.09),wob=3,soft=1,edge=.2); s.ink(m,.96*k,wob=1,soft=.5,edge=.1,wash=.15)
def c1():
    s=Art(1); s.ink(s.mask(lambda d:d.ellipse([1130*SS,110*SS,1290*SS,270*SS],fill=255)),.55,(.62,.15,.07),wob=3,wash=.5); t=s.mountains(330,70,.34,11); t=s.mountains(430,80,.5,12); s.pines(t,60,26,.4,1); s.mist(520,60,.8,21)
    s.snake([(-80,470),(140,400),(330,470),(470,590),(700,620),(900,520),(1060,400),(1230,380),(1320,470),(1240,560),(1090,540),(1040,450),(1085,350),(1010,265),(880,240)],lambda t:30+58*math.sin(min(1,t*1.25)*2.0)*(1-.30*max(0,t-.72)/.28)); s.head(800,238,1.55,-1,.12,.55)
    s.mist(640,55,.9,22); t=s.mountains(740,34,.80,13); s.pines(t,30,44,.8,2); [s.house(x,y,w) for x,y,w in((250,770,110),(380,800,130),(150,820,120),(520,815,100),(1300,800,120),(1430,825,140))]; s.miko(850,846,150,-1,True,'wide'); [s.man(1010+i*44,850+(i%2)*9,92+7*(i%3),.85,-1) for i in range(5)]; s.spatter(60,4); s.save(1)
def c2():
    s=Art(2); s.mountains(360,60,.28,31); s.mist(470,70,.8,41)
    s.ink(nd.gaussian_filter(s.poly([(300,980),(420,700),(640,610),(900,640),(1100,740),(1300,980)]),30),.55,wob=30,soft=8)
    s.snake([(1680,300),(1450,190),(1200,190),(1090,330),(1180,470),(1360,560),(1400,700),(1240,800),(1000,800),(760,800)],lambda t:96-26*t,.97); s.head(690,770,2.0,-1,-.20,.0) if 0 else None
    s.miko(690,980,560,1,False,'up'); s.snake([(1000,800),(860,742),(690,722),(520,752),(400,840),(330,960)],lambda t:84-6*t,.97); s.snake([(1500,-60),(1330,60),(1120,96),(985,150)],lambda t:88-22*t,.97); s.head(925,175,2.35,-1,.25,.85)
    X=lambda a:690+a*5.6; Y=lambda b:980-b*5.6; s.ink(s.stroke([(X(39),Y(94)),(X(46),Y(112)),(X(49),Y(128))],5),.95); 
    for k in range(7): a=k*.9; s.ink(s.mask(lambda d,a=a,k=k:d.ellipse([(X(47)+math.cos(a)*18-7)*SS,(Y(116)-k*7-7)*SS,(X(47)+math.cos(a)*18+7)*SS,(Y(116)-k*7+7)*SS],fill=255)),.9,(.52,.33,.08),wob=1)
    s.ink(nd.gaussian_filter(s.poly([(380,960),(520,850),(700,832),(900,850),(1060,960)]),16),.92,wob=26,soft=5); s.spatter(160,9,box=(200,500,1400,900),mx=8); s.save(2)
def c3():
    s=Art(3); s.mountains(300,60,.35,51); s.mist(430,80,.9,61); s.lift(nd.gaussian_filter(s.mask(lambda d:d.ellipse([560*SS,180*SS,1040*SS,640*SS],fill=255)),90),.5)
    s.snake([(-60,250),(180,130),(430,120),(560,240)],lambda t:88-10*t); s.snake([(1700,560),(1500,420),(1260,420),(1110,520),(960,560)],lambda t:80-14*t); s.head(590,290,1.9,1,.62,.95); s.miko(815,640,300,-1,False,'down'); s.ink(nd.gaussian_filter(s.poly([(690,640),(760,520),(830,502),(900,525),(960,640)]),12),.93,wob=16,soft=4); s.mist(655,46,.7,62)
    for x,h,t in((90,430,0),(260,470,1),(430,420,0),(1130,430,0),(1290,480,1),(1470,440,0),(1580,400,0)): s.man(x,960,h,.97,-1 if x>800 else 1,bool(t),x%3==0)
    s.spatter(70,5); s.save(3)
def c4():
    s=Art(4); s.a*=np.array([.80,.80,.84]); s.mountains(330,60,.45,71); t=s.mountains(440,50,.62,72); s.pines(t,70,40,.6,6); s.mist(540,60,.8,81); [s.house(x,y,w,.75) for x,y,w in((240,585,150),(430,600,170),(1150,590,160),(1350,605,190))]; s.mountains(690,20,.55,73); r=np.random.default_rng(9)
    pts=sorted([(r.random()*1500+50,650+r.random()**.8*240) for _ in range(34)],key=lambda p:p[1])
    for x,y in pts:
        if 700<x<900 and y>760: continue
        h=(y-560)*.42; w=h*.34; a=r.normal(0,.05); s.ink(s.poly([(x-w/2+a*h,y-h),(x+w/2+a*h,y-h*1.02),(x+w*.58,y),(x-w*.58,y)],False),.72+.25*(y-650)/240,wob=4,edge=.5); s.lift(s.poly([(x-w*.30+a*h,y-h*.9),(x-w*.12+a*h,y-h*.9),(x-w*.2,y-h*.1),(x-w*.38,y-h*.1)],False),.18)
    s.man(800,868,230,.95,1); s.ink(s.poly([(772,770),(828,770),(838,868),(762,868)]),.95)
    for x,y,u in((520,210,1),(600,170,.8),(980,230,1.1),(1060,190,.7),(760,130,.6)): s.ink(s.poly([(x-30*u,y-8*u),(x-12*u,y-14*u),(x,y),(x+14*u,y-15*u),(x+32*u,y-6*u),(x+12*u,y-4*u),(x+4*u,y+9*u),(x-5*u,y+8*u),(x-12*u,y-4*u)]),.9,wob=2)
    s.spatter(50,7); s.save(4)
def c5():
    s=Art(5); s.mountains(250,60,.30,91); s.mist(360,70,.8,95); s.mountains(400,46,.45,92); [s.house(x,y,w,.6) for x,y,w in((180,468,90),(270,478,100),(1380,470,100),(1290,486,84))]; s.mist(500,50,.9,96); t=s.mountains(590,24,.5,93); s.pines(t,26,54,.6,8)
    s.lift(nd.gaussian_filter(s.poly([(150,480),(420,560),(760,570),(1130,620),(1700,700),(1700,790),(1100,690),(740,640),(380,610),(120,500)]),8),.55)
    for x in(545,985): s.man(x,690,200,.95,-1,False,True)
    s.ink(s.poly([(470,551),(765,558),(1060,551),(1060,561),(765,568),(470,561)],False),.95,wob=2); [s.ink(s.poly([(x-3,560),(x+3,560),(x+dx+3,622),(x+dx-3,622)],False),.95,wob=1) for x,dx in((700,-14),(830,14))]; bx=[(655,618),(875,618),(875,712),(655,712)]; s.ink(s.poly(bx,False),.97,(.13,.075,.045),wob=3); s.ink(s.poly([(643,606),(887,606),(887,624),(643,624)],False),.97,wob=2)
    ks=[(0,0),(1,0),(2,0),(3,0),(0,1),(1,1)]
    for i,k in enumerate(ks): crest(s,674+i*29,652,13,k,.55)
    crest(s,846,684,23,(2,1),1,True); [crest(s,232+i*190,806,62,k,.30+.05*i) for i,k in enumerate(ks)]; spider(s,1372,806,78); s.spatter(50,6); s.save(5)
if __name__=='__main__':
    for n in(sys.argv[1:] or '12345'): globals()['c'+n]()
