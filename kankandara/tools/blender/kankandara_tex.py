"""칸칸다라 텍스처: Rocketbox 피부를 젖고 창백하게 바꾸고, 머리카락/흰 옷/비늘은 새로 그린다."""
import numpy as np, os, sys
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
RB=os.environ.get('RB','/tmp/dl/rbf'); OUT=os.environ.get('KKOUT','/tmp/kkout')+'/kt'; os.makedirs(OUT,exist_ok=True); R=np.random.default_rng(6)
def L(p,s): return np.asarray(Image.open(p).convert('RGB').resize((s,s),Image.LANCZOS),float)/255
def S(a,p): Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).save(f'{OUT}/{p}')
def noise(n,cells,oct=5,seed=0,tile=True):
    r=np.random.default_rng(seed); o=np.zeros((n,n)); a=1; t=0; c=cells
    for _ in range(oct):
        g=r.random((c,c)); z=nd.zoom(np.pad(g,2,mode='wrap'),n/c,order=3)[int(2*n/c):int(2*n/c)+n,int(2*n/c):int(2*n/c)+n]; o+=a*z; t+=a; a*=.5; c*=2
        if c>n//2: break
    o/=t; return (o-o.min())/(o.max()-o.min())
def ridged(n,c,seed): return 1-np.abs(noise(n,c,4,seed)*2-1)
def nrm(h,s): gx=np.roll(h,-1,1)-np.roll(h,1,1); gy=np.roll(h,-1,0)-np.roll(h,1,0); n=np.dstack([-gx*s,gy*s,np.ones_like(h)]); n/=np.linalg.norm(n,axis=2,keepdims=True); return n*.5+.5
def lum(a): return a@np.array([.3,.59,.11])
def pale(a,seed,dirt=0):
    n=a.shape[0]; l=lum(a); sk=np.clip((a[...,0]-a[...,2]-.10)/.12,0,1)*np.clip((l-.18)/.15,0,1); sk=nd.gaussian_filter(sk,1.2)
    base=np.array([.735,.76,.765]); k=(l/ max(.3,np.median(l[sk>.5])))[...,None]; new=base*k**1.15
    red=np.clip((a[...,0]-a[...,1])-.13,0,.3)[...,None]; new=new*(1-red*np.array([.5,1.5,1.05]))
    v=np.clip((ridged(n,5,seed)*.6+ridged(n,11,seed+1)*.4-.905)/.07,0,1)*np.clip(noise(n,4,3,seed+2)*2-.75,0,1); new=new*(1-v[...,None]*np.array([.24,.15,.07]))
    b=noise(n,7,5,seed+3); new=new*(1-.22*np.clip(b-.52,0,1)[...,None]*2*np.array([1,.85,.8]))
    return a*(1-sk[...,None])+new*sk[...,None],sk
N=1024
# 몸
a=L(RB+'/Sports_Female_02/f013_body_color.tga',N); p,sk=pale(a,3)
cloth=1-sk; g=lum(a); white=np.dstack([g*1.05+.12]*3)*np.array([.86,.86,.82]); isgray=((a.max(2)-a.min(2))<.06)&(g>.3); p=np.where(isgray[...,None],white,p)
# 손끝으로 갈수록 검게(UV: 손은 위쪽 양 모서리), 팔뚝은 양 끝
yy,xx=np.mgrid[0:N,0:N]/N; edge=np.clip((np.abs(xx-.5)-.30)/.2,0,1); arm=(yy>.22)&(yy<.56); dn=noise(N,9,5,9)
grime=np.where(arm,edge**1.6*.75,0); hand=(yy<=.27)&(np.abs(xx-.5)>.29); fin=np.where(hand,.72,0); fin=nd.gaussian_filter(np.maximum(grime,fin),10)*(.55+.9*dn)
p=p*(1-np.clip(fin,0,.93)[...,None]*np.array([.93,.9,.86])); S(p,'body.png')
S(np.asarray(Image.open(RB+'/Sports_Female_02/f013_body_normal.tga').convert('RGB').resize((N,N),Image.LANCZOS),float)/255,'body_n.png')
# 머리
h=L(RB+'/Sports_Female_02/f013_head_color.tga',N); q,sk=pale(h,21); l=lum(h)
q=np.where(((l<.2)&(sk<.4))[...,None],q*np.array([.45,.47,.5]),q)
def blob(cx,cy,rx,ry,pw=2): return np.exp(-(((xx-cx)/rx)**2+((yy-cy)/ry)**2)**(pw/2))
for cx in(.4320,.5650): q*=(1-.62*blob(cx,.288,.052,.030,2.4)[...,None]*np.array([.92,.95,.86])) ; q*=(1-.25*blob(cx,.335,.035,.05)[...,None]*np.array([1,.85,.8]))
lip=np.clip((h[...,0]-h[...,1]-.22)/.1,0,1)*blob(.5,.405,.075,.035,6); lip=nd.gaussian_filter(lip,1.5); q=q*(1-lip[...,None])+np.array([.33,.27,.31])*(.55+l[...,None]*.7)*lip[...,None]
# 입꼬리에서 귀 쪽으로 아주 옅은 금
crack=np.exp(-((yy-(.402-.09*(np.abs(xx-.5)-.05)))/.0035)**2)*((np.abs(xx-.5)>.045)&(np.abs(xx-.5)<.115)); q*=1-.13*nd.gaussian_filter(crack,1.6)[...,None]
# 눈: 탁한 흰자, 흐린 홍채, 바늘구멍 같은 동공 (UV 중심 ~ .597..? 직접 찾는다)
ey=(yy>.85)&(xx>.20)&(xx<.35); ii=np.argwhere(ey&(lum(h)<.16)&(nd.uniform_filter(lum(h),41)>.18)); cy,cx=np.median(ii,0) if len(ii) else (int(.93*N),int(.263*N)); print('pupil',cx/N,cy/N,len(ii))
r=np.hypot(xx*N-cx,yy*N-cy); e=np.where((r<46)[...,None],np.array([.80,.80,.76])*(1-.0045*r[...,None]),q); e=np.where((r<17)[...,None],np.array([.52,.55,.55])*(1-.25*(r[...,None]/17)**6),e); e=np.where((r<3.6)[...,None],.015,e); w=np.clip((50-r)/8,0,1)[...,None]; q=q*(1-w)+e*w
S(q,'head.png'); S(np.asarray(Image.open(RB+'/Sports_Female_02/f013_head_normal.tga').convert('RGB').resize((N,N),Image.LANCZOS),float)/255,'head_n.png')
# 젖은 머리카락 가닥 (세로가 길이, 위가 뿌리)
W,H=512,1024; col=Image.new('L',(W,H),0); d=ImageDraw.Draw(col); al=Image.new('L',(W,H),0); da=ImageDraw.Draw(al)
def strands(cnt,ncl,x0a,x1a,sp,vmax):
    cl=[(R.uniform(x0a+.015,x1a-.015),R.uniform(.6,1.0),R.uniform(.003,.012)) for _ in range(ncl)]
    for k in range(cnt):
        c=cl[R.integers(ncl)]; x0=np.clip(R.normal(c[0],sp),x0a+.004,x1a-.004); x1=np.clip(c[0]+R.normal(0,c[2]),x0a+.004,x1a-.004); e=c[1]*R.uniform(.72,1.0); ph=R.uniform(0,6); am=R.uniform(0,.006); pts=[]
        for q in np.linspace(0,1,30): m=min(1,q*1.3); pts.append(((x0*(1-m)+x1*m+am*np.sin(ph+q*8)*q)*W,q*e*H))
        d.line(pts,fill=int(R.uniform(6,vmax)),width=1 if R.random()<.7 else 2); da.line(pts,fill=255,width=1 if R.random()<.6 else 2)
strands(620,22,0,.5,.022,90); strands(300,26,.5,1,.011,120)
A=np.asarray(al.filter(ImageFilter.GaussianBlur(.6)),float)/255; C=np.asarray(col,float)/255; C=np.where(A>.02,C,nd.maximum_filter(C,5)); C=C*(.35+1.0*noise(1024,9,3,71)[:H,:W]); rgb=np.dstack([C*.23+.007,C*.23+.007,C*.25+.009]); out=np.dstack([rgb,np.clip(A*1.25,0,1)]); Image.fromarray((np.clip(out,0,1)*255).astype('uint8')).save(OUT+'/hair.png')
# 해지고 젖은 흰 옷: 위 절반은 천, 아래로 갈수록 때와 물, 가장자리는 찢김(알파)
n=1024; f=noise(n,6,6,31); f2=noise(n,24,4,32); yy,xx=np.mgrid[0:n,0:n]/n
weave=.5+.25*np.sin(xx*n*np.pi/2.0)+.25*np.sin(yy*n*np.pi/2.0); fold=noise(n,3,3,40)*.5+ .5*(.5+.5*np.sin(xx*2*np.pi*13+noise(n,4,3,41)*9))
c=np.array([.80,.79,.75])*np.ones((n,n,3)); c*=(.80+.2*fold)[...,None]*(.93+.07*weave)[...,None]
wet=np.clip((yy-.32)*1.1+(f-.5)*.9,0,1)[...,None]; c=c*(1-wet*np.array([.38,.36,.34])); mud=np.clip((yy-.62)*2.3+(f2-.5)*1.3+(f-.5),0,1)[...,None]; c=c*(1-mud*.82)+np.array([.115,.10,.075])*mud*.82
moss=np.clip((noise(n,8,5,55)-.62)*4,0,1)[...,None]*.5; c=c*(1-moss)+np.array([.17,.20,.12])*moss
st=np.clip((ridged(n,4,60)-.93)*14,0,1)[...,None]*.16; c*=1-st*np.array([.4,.5,.6])
prof=nd.gaussian_filter1d(R.random(n)*1.0,14,mode='wrap'); prof=(prof-prof.min())/(prof.max()-prof.min()); prof2=nd.gaussian_filter1d(R.random(n),3,mode='wrap'); prof2=(prof2-prof2.min())/(prof2.max()-prof2.min()); lim=1-.30*prof**2-.05*prof2
al=np.clip((lim[None,:]-yy)*70,0,1); hole=np.clip((noise(n,14,4,77)-.80+ (yy-.6)*.12)*30,0,1)*(yy>.52); al*=1-hole
Image.fromarray((np.clip(np.dstack([c,al]),0,1)*255).astype('uint8')).save(OUT+'/robe.png'); S(nrm(fold*5+weave*.35+f2*1.2,1.6),'robe_n.png')
# 비늘. u: 둘레(0=등 한가운데 ~ .5=배), v: 길이 방향 타일
n=1024; yy,xx=np.mgrid[0:n,0:n]/n
def scales(cu,cv):
    H=np.zeros((n,n)); I=np.zeros((n,n)); 
    for row in(0,1):
        u=xx*cu+(.5 if row else 0); v=yy*cv/1.0+(.5 if row else 0); fu=u%1-.5; fv=v%1-.5; du=np.abs(fu); 
        d=1-np.maximum(np.abs(fu)*1.55+np.abs(fv)*1.0-.12,0)*1.35; hh=np.clip(d,0,1)**.55-.18*np.exp(-(fu/.06)**2)*0+.12*np.exp(-(fu/.05)**2)*np.clip(1-np.abs(fv)*1.6,0,1)-.25*(fv+.5)*.5
        idd=(np.floor(u)%cu)*131+(np.floor(v)%cv)*17+row*7; m=hh>H; H=np.where(m,hh,H); I=np.where(m,idd,I)
    return H,I
hs,idm=scales(36,30); rv=np.random.default_rng(4).random(8192)[(idm.astype(int)*2654435761%8192)]
belly=np.clip((np.abs(xx-.5)<.105)*1.0,0,1); be=nd.gaussian_filter(belly,3); bv=(yy*20)%1; bh=np.clip(1-((bv-.45)/.55)**4,0,1)*.9+.1*noise(n,20,3,5); H=hs*(1-be)+bh*be
pat=noise(n,5,3,91); band=np.clip((.5+.5*np.sin(yy*2*np.pi*3+np.sin(xx*2*np.pi*2)*1.2+pat*2)-.55)*3,0,1); dk=np.array([.040,.046,.040]); md=np.array([.135,.140,.105]); c=dk+(md-dk)*(band[...,None]*.75+.12); c=c*(.6+.85*rv[...,None]); c*=(.18+.95*np.clip(H,0,1)[...,None]**1.4)
bc=np.array([.40,.385,.33])*(.55+.5*bh[...,None])*(.8+.3*noise(n,12,4,8)[...,None]); c=c*(1-be[...,None])+bc*be[...,None]; S(c,'scale.png'); S(nrm(nd.gaussian_filter(H,.8,mode='wrap'),5.5),'scale_n.png'); S(np.dstack([.62-.40*np.clip(H,0,1)**2]*3),'scale_r.png')
# 살에서 비늘로 넘어가는 알파
print('ok')
