"""예고편 편집: 찍어 둔 프레임, 먹그림, 마을 그림을 시간표대로 잇고 자막과 제목을 얹는다.
python edit.py <프레임 폴더> <글꼴 폴더> <나갈 폴더> [시작초 끝초] | still 초,초,...   (소리는 sound.py)"""
import sys, os, subprocess, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as nd
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import village as vl
FR,FD,OUT=sys.argv[1:4]; FPS=24; W,H=1920,1080; A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets'); sm=lambda x,a,b:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a))))
TL=[('tv',0,4.0),('village',4.0,6.9),('wire',6.9,9.4),('ink1',9.4,11.0),('ink5',11.0,12.8),('ink3',12.8,14.2),('ink4',14.2,15.5),('face',15.5,19.2),('black',19.2,20.2),
 ('walk1',20.2,24.5),('walk2',24.5,28.2),('turn',28.2,31.1),('back',31.1,34.0),('fence1',34.0,36.3),('fence2',36.3,38.5),('fence3',38.5,40.7),('climb',40.7,42.9),('shrine',42.9,45.5),('box',45.5,50.1),
 ('peek',50.1,56.0),('run1',56.0,57.3),('kk1',57.3,59.0),('run2',59.0,60.2),('kk2',60.2,61.7),('hand',61.7,63.6),('black',63.6,64.3),('room',64.3,66.8),('crest',66.8,69.2),('fumi',69.2,71.8),('fog',71.8,74.9),('gaze',74.9,82.6),('black',82.6,84.7),('title',84.7,92.0)]
DUR=TL[-1][2]
SUB=[(4.7,8.8,'그 산에는, 아무도 말하지 않는 울타리가 있다.'),(10.2,14.4,'방울이 울리거든, 산에서 내려와라.'),(16.3,19.2,'그것의 이름은'),(21.2,24.0,'1963년, 늦여름'),(28.7,31.5,'너구리가 낙엽을 저렇게 오래 끌어?'),(36.6,38.5,'이거, 왜 안쪽으로 휘어 있어?'),(38.9,40.7,'…못 나오게 하려고.'),(69.4,71.7,'얼굴은 봐도 된다.'),(78.4,82.6,'허리 아래는, 절대 보지 마라.')]
F=lambda n,s:ImageFont.truetype(f'{FD}/{n}.ttf',s); C={}
def frame(id,i):
    d=f'{FR}/{id}'
    if (d,'n') not in C: C[d,'n']=len([f for f in os.listdir(d) if f.endswith('.jpg')])
    im=Image.open(f'{d}/{min(i,C[d,"n"]-1):04d}.jpg').convert('RGB'); return np.asarray(im,np.float32)/255
def text(t,w,h,size,y,font='nmb'):
    k=(t,w,h,size,y)
    if k not in C: i=Image.new('L',(w,h),0); ImageDraw.Draw(i).text((w/2,y),t,font=F(font,size),fill=255,anchor='mm'); a=np.asarray(i,np.float32)/255; C[k]=(a,np.clip(nd.gaussian_filter(a,size*.28)*1.7,0,1))
    return C[k]
def alpha(t,a,b,i=.35,o=.35): return min(1,max(0,(t-a)/i),)*min(1,max(0,(b-t)/o))
# ── 낡은 텔레비전 화면 ──
TW,TH=1440,1080; yy,xx=np.mgrid[0:TH,0:TW].astype(np.float32); u,v=xx/TW*2-1,yy/TH*2-1; r2=u*u+v*v; CU=((u*(1+.030*v*v+.018*r2)+1)/2*TW,(v*(1+.042*u*u+.018*r2)+1)/2*TH); MASK=nd.gaussian_filter(np.clip((1-np.maximum(np.abs(u*(1+.030*v*v)),np.abs(v*(1+.042*u*u))))*40,0,1).astype(np.float32),2)*(1-.55*np.clip(r2-.35,0,2)/1.65)
def tv(g,t,noise=.12,tear=0.,subt=None,fine=1.):
    """g: 흑백 그림(아무 크기). 해상도를 낮추고, 줄이 밀리고, 잔상이 남고, 볼록한 유리로 비친다"""
    R=np.random.default_rng(int(t*FPS)*7+1); i=Image.fromarray((np.clip(g,0,1)*255).astype('uint8')); w,h=i.size
    if w/h>4/3: n=int(h*4/3); i=i.crop(((w-n)//2,0,(w+n)//2,h))
    a=np.asarray(i.resize((520,390),Image.BILINEAR),np.float32)/255; a=nd.gaussian_filter(a,(.4,1.0)); a=a+.16*np.roll(a,9,1)-.10*np.roll(a,-4,1)-.03; a=np.clip((a-.5)*1.42+.47,0,1)
    if subt: q,al=subt; m,s=text(q,1440,1080,62,896); mm=np.asarray(Image.fromarray((m*255).astype('uint8')).resize((1040,780),Image.LANCZOS),np.float32)/255; ss=np.asarray(Image.fromarray((s*255).astype('uint8')).resize((1040,780),Image.LANCZOS),np.float32)/255; a=np.asarray(Image.fromarray(a).resize((1040,780),Image.BILINEAR)); a=a*(1-.90*ss*al); a=a*(1-mm*al)+.96*mm*al
    else: a=np.asarray(Image.fromarray(a).resize((1040,780),Image.BILINEAR))
    hh=a.shape[0]; sh=nd.gaussian_filter1d(R.normal(0,1,hh),1.2)*1.2+np.where(R.random(hh)<.010+.12*tear,R.normal(0,16+120*tear,hh),0); wave=np.sin(np.arange(hh)*.011+t*2.3)*2.2; b0=(t*150)%(hh*1.7); sh=sh+wave+14*np.exp(-((np.arange(hh)-b0)/9)**2)
    if tear>0: k=int(R.integers(2,6)); 
    if tear>0:
        for _ in range(k): c=int(R.integers(0,hh)); z=int(R.integers(20,170)); sh[c:c+z]+=R.normal(0,260*tear)
    col=(np.arange(a.shape[1])[None]-sh[:,None]); a=nd.map_coordinates(a,[np.broadcast_to(np.arange(hh)[:,None],a.shape).astype(np.float32),col.astype(np.float32)],order=1,mode='nearest')
    if tear>.35: a=np.roll(a,int(R.normal(0,220*tear)),0)
    n1=np.asarray(Image.fromarray(R.random((390,520)).astype(np.float32)).resize((1040,780),Image.NEAREST)); n2=nd.gaussian_filter1d(R.random((hh,1040)).astype(np.float32),2.2,axis=1); a=a+(n1-.5)*noise*1.5*fine+(n2-.5)*noise*2.6; a+=.10*np.exp(-((np.arange(hh)-b0)/46)**2)[:,None]
    wl=R.random(hh)<.004+noise*.05; 
    for y in np.where(wl)[0]: x0=int(R.integers(0,900)); L=int(R.integers(30,420)); a[y:y+2,x0:x0+L]+=.55*R.random()
    if R.random()<.06: x=int(R.integers(0,1040)); a[:,x:x+1]+=.25
    a*=.93+.10*R.random(); a=np.asarray(Image.fromarray(a.astype(np.float32)).resize((TW,TH),Image.BICUBIC)); a=a*(.86+.14*np.cos(yy*np.pi*2/3.6)); a=nd.map_coordinates(a,[CU[1],CU[0]],order=1,mode='constant'); a=np.clip(a,0,1.15)*MASK; gl=np.asarray(Image.fromarray(nd.gaussian_filter(a[::8,::8],5).astype(np.float32)).resize((TW,TH),Image.BILINEAR)); a=a+gl*.16
    o=np.zeros((H,W,3),np.float32); e=(W-TW)//2; o[:,e:e+TW]=a[...,None]*np.array([.90,.98,1.0],np.float32)+np.array([.004,.006,.009],np.float32)*MASK[...,None]; side=float(a.mean()); g0=np.exp(-np.abs(np.arange(W)-W/2-0).clip(TW/2)/70+TW/2/70)*side*.10; o+=(g0*((np.arange(W)<e)|(np.arange(W)>=e+TW)))[None,:,None]*np.array([.8,.95,1.1],np.float32); return o
def snow(t,b=.45): R=np.random.default_rng(int(t*FPS)+900); return np.asarray(Image.fromarray(R.random((195,260)).astype(np.float32)**1.6).resize((520,390),Image.NEAREST))*b*1.6
def ink(n,cx,cy,z,ex=1.): # 먹그림의 한 곳을 z배로
    if ('ink',n) not in C: C['ink',n]=Image.open(f'{A}/ink/{n}.webp').convert('L')
    i=C['ink',n]; h=900/z; w=h*4/3; x0=min(max(0,cx-w/2),1600-w); y0=min(max(0,cy-h/2),900-h); return np.clip(np.asarray(i.transform((1040,780),Image.EXTENT,(x0,y0,x0+w,y0+h),Image.BICUBIC),np.float32)/255*ex,0,1)
VG=None; TT=None
def title(t):
    """t: 제목 장면이 시작된 뒤의 초"""
    global TT
    if t<.55: return tv(snow(84+t,.55),84+t,.5,.5)*(1 if t<.47 else .3)
    if TT is None:
        b=np.asarray(Image.open(f'{FR}/titlebg/0000.jpg').convert('RGB'),np.float32)/255; b=nd.gaussian_filter(b,(3,3,0)); m=Image.open(f'{A}/title.webp').convert('RGBA'); h=800; m=m.resize((int(m.width*h/m.height),h),Image.LANCZOS); c=Image.open(f'{A}/tex/crest.webp').convert('RGBA').resize((104,104),Image.LANCZOS)
        lay=Image.new('RGBA',(W,H),(0,0,0,0)); lay.paste(m,(W//2-m.width//2,96),m); l2=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(l2); d.text((W/2,968),'혼자 또는 셋이서   ·   브라우저에서 바로',font=F('nm',36),fill=(214,206,190,255),anchor='mm'); l3=Image.new('RGBA',(W,H),(0,0,0,0)); l3.paste(c,(W//2+230,770),c); TT=[b]+[np.asarray(q,np.float32)/255 for q in(lay,l3,l2)]
    b,m,c,s=TT; k=t-.55; z=1+.016*k/6.8; o=b*(.17*sm(k,.4,2.4)); R=np.random.default_rng(int(t*FPS)); jx=int(R.normal(0,26)) if k<.12 or 2.95<k<3.03 else 0
    def lay(o,l,a): l=np.asarray(nd.affine_transform(l,[1/z,1/z,1],offset=[H*.46*(1-1/z),W/2*(1-1/z)-jx,0],order=1),np.float32); q=l[...,3:]*a; return o*(1-q)+l[...,:3]*q
    glow=nd.gaussian_filter(m[...,3][::4,::4],22); o+=np.asarray(Image.fromarray(glow).resize((W,H),Image.BILINEAR))[...,None]*.045*sm(k,0,1.5)
    o=lay(o,m,.96*(1 if k>.12 else .75)); o=lay(o,c,.92*sm(k,1.5,2.4)); o=lay(o,s,.95*sm(k,2.5,3.4)); return o*(1-sm(t,6.6,7.25))
def shot(id,t,a,b):
    global VG
    k=t-a; q=k/(b-a); i=int(round(k*FPS)); sub=next(((x[2],alpha(t,x[0],x[1])) for x in SUB if x[0]<=t<x[1]),None)
    if id=='black': return np.zeros((H,W,3),np.float32)
    if id=='title': return title(k)
    if id=='tv':
        f=frame('tv',i)
        if t>3.72: z=sm(t,3.72,4.0); f=f*(1-z)+tv(snow(t,.5),t,.45,.1)*z
        return f
    edge=max(0,1-k/.16)+max(0,1-(b-t)/.10)*.7 # 장면이 바뀔 때마다 치직
    if id=='village':
        VG=VG or vl.Village(); return tv(VG.frame(k)*(1.0-.0*k),t,.13+.5*edge,.03+.8*edge,sub)
    if id=='wire': f=frame('wire',i); return tv((f.mean(2)-.12)*1.45,t,.13+.5*edge,.03+.8*edge,sub)
    if id=='ink1': return tv(ink(1,lin(q,900,800),lin(q,560,520),lin(q,1.12,1.25),.95),t,.13+.5*edge,.03+.8*edge,sub)
    if id=='ink5': return tv(ink(5,lin(sm(q,0,.78),420,1372),806,3.0,1.22),t,.12+.5*edge,.03+.8*edge,sub)
    if id=='ink3': return tv(ink(3,815,lin(q,440,480),lin(q,1.35,1.6),.95),t,.13+.5*edge,.03+.8*edge,sub)
    if id=='ink4': return tv(ink(4,800,lin(q,690,720),lin(q,1.7,2.0),.95),t,.14+.5*edge,.03+.8*edge,sub)
    if id=='face':
        e=sm(q,0,1); tr=.04+.8*edge+max(0,q-.62)**1.5*4.2; al=sub and sub[1]; g=ink(2,lin(e,730,716),lin(e,560,468),lin(e**1.4,1.5,7.0),.95)
        if q>.74 and int(t*FPS)%7 in(0,3): g=1-g
        return tv(g,t,.13+.5*edge+max(0,q-.5)*.9,min(1,tr),(sub[0],al*(1 if q<.86 else .6)) if sub else None)
    f=frame(id,i); out=grade(id,f,t,k)
    if sub:
        m,s=text(sub[0],W,H,48,930); a_=sub[1]; out=out*(1-.55*s*a_)[...,None]; out=out*(1-m*a_)[...,None]+np.array([.93,.91,.86],np.float32)*(m*a_)[...,None]
    return out
lin=lambda q,a,b:a+(b-a)*q
def grade(id,f,t,k):
    if id in('walk1','walk2','turn','back','fence1','fence2','fence3','climb','shrine','box','peek','run1','kk1','run2','kk2','hand'): f=np.clip(f,0,1)**.90*1.05
    if id=='walk1': # 흑백에서 푸른 밤으로
        g=(f@np.array([.30,.59,.11],np.float32))[...,None]*np.array([.98,1,1.02],np.float32); e=sm(k,.7,3.0); f=g*(1-e)+f*e; n=np.random.default_rng(int(t*24)).normal(0,1,(270,480)).astype(np.float32); f=f+np.asarray(Image.fromarray(n).resize((W,H),Image.BILINEAR))[...,None]*.045*(1-e); f*=sm(k,0,.5)
    if id=='climb' and k>1.95: f=f*(1-sm(k,1.95,2.2)*.4)
    if id=='shrine': f=f*sm(k,0,.45)
    if id=='room': f=f*sm(k,0,.35)
    if id=='fog': f=np.clip(f,0,1)**.86*1.12*sm(k,0,.6)
    if id=='gaze': # 불빛이 닿은 곳만 남긴다
        if 'gz' not in C: y,x=np.mgrid[0:H,0:W].astype(np.float32); C['gz']=1-.86*np.clip((np.hypot((x-W/2)/980,(y-H*.50)/690)-.45)/.75,0,1)**1.2
        f=f*C['gz'][...,None]*(.12+.88*sm(k,.5,1.5)); f=np.clip(f,0,1)**1.12*1.10
    return f
def at(t):
    for id,a,b in TL:
        if a<=t<b-1e-6: return np.clip(shot(id,t,a,b),0,1)
    return np.zeros((H,W,3),np.float32)
if __name__=='__main__':
    a=sys.argv[4:]; os.makedirs(OUT,exist_ok=True)
    if a and a[0]=='still':
        for t in a[1].split(','): t=float(t); Image.fromarray((at(round(t*FPS)/FPS)*255).astype('uint8')).save(f'{OUT}/{t:05.1f}.jpg',quality=92)
    else:
        s,e=(float(a[0]),float(a[1])) if a else (0,DUR); p=subprocess.Popen(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-threads','2','-preset','medium','-crf','17','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-vf','scale=out_color_matrix=bt709',f'{OUT}/part_{s:05.1f}.mp4'],stdin=subprocess.PIPE)
        for i in range(round(s*FPS),round(e*FPS)): p.stdin.write((at(i/FPS)*255+.5).astype('uint8').tobytes())
        p.stdin.close(); p.wait()
