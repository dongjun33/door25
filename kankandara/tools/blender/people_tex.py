"""인물 텍스처: Rocketbox(MIT) 옷과 머리를 1963년 산골 마을에 맞게 다시 칠한다."""
import numpy as np, os, sys
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
from tex import noise, ridge, mix, lum, C, sm
RB=os.environ.get('RB','/tmp/dl/rbf'); OUT=os.environ.get('KKOUT','/tmp/kkout')+'/pt'; os.makedirs(OUT,exist_ok=True); N=1024
def L(p,s=N): return np.asarray(Image.open(f'{RB}/{p}').convert('RGB').resize((s,s),Image.LANCZOS),float)/255
def S(a,n): Image.fromarray((np.clip(a,0,1)*255+.5).astype('uint8')).save(f'{OUT}/{n}.png')
yy,xx=np.mgrid[0:N,0:N]/N
def rect(x0,y0,x1,y1,f=.006): return sm(xx,x0-f,x0+f)*(1-sm(xx,x1-f,x1+f))*sm(yy,y0-f,y0+f)*(1-sm(yy,y1-f,y1+f))
def ell(cx,cy,rx,ry,f=.15): return 1-sm(np.hypot((xx-cx)/rx,(yy-cy)/ry),1-f,1+f)
def shade(a,m=None,s=40):
    """주름 명암만 남긴다"""
    l=lum(a); bg=nd.gaussian_filter(l,s); return np.clip(l/np.maximum(bg,.02),.4,1.7)
def drawmask(f,blur=2):
    i=Image.new('L',(N,N),0); f(ImageDraw.Draw(i)); return np.asarray(i.filter(ImageFilter.GaussianBlur(blur)),float)/255
def norm(p,extra=None,k=1):
    a=L(p,512); 
    if extra is not None: h=nd.zoom(extra,.5,order=1); gx=np.roll(h,-1,1)-np.roll(h,1,1); gy=np.roll(h,-1,0)-np.roll(h,1,0); a=a+np.dstack([-gx*k,gy*k,np.zeros_like(h)])
    return a
def eye(a,cx=.262,cy=.930,r=.021):
    m=ell(cx,cy,r,r,.25)[...,None]; l=lum(a)[...,None]; return a*(1-m)+m*np.clip(l,0,1)*C(.42,.24,.13)
def skin(a,base,mask,ref=None,p=.9,keep=.35):
    """피부 색을 base로 옮긴다. 원래 명암과 붉은 기운은 일부 남긴다"""
    l=lum(a); med=ref or np.median(l[mask>.8]); k=np.clip(l/med,.05,1.6)[...,None]**p; red=(a[...,0]-a[...,1])/np.maximum(l,.05); rd=(red-np.median(red[mask>.8]))[...,None]; new=base*k*(1+rd*keep*C(.5,-.6,-.3)); return a*(1-mask[...,None])+np.clip(new,0,1)*mask[...,None]
def stubble(seed,tone=C(.115,.105,.10)): n=noise(N,340,2,seed)*.6+noise(N,60,3,seed+1)*.4; return tone*(.55+.95*n[...,None])
BOY=C(.76,.572,.448); TAN=C(.655,.465,.345); TAN2=C(.715,.52,.40)
def boy1(out,base,brow=1.0,seed=1):
    a=L('Male_Child_01/cm001_head_color.tga'); l=lum(a); up=yy<.52
    hair=(nd.gaussian_filter(((l<.27)&up&~((np.abs(xx-.5)<.20)&(yy>.21)&(yy<.5))).astype(float),2.5)>.42).astype(float)
    # 깔끔한 머리선: 앞머리 가닥을 지우고 새로 긋는다
    face=drawmask(lambda d:d.polygon([(x*N,y*N) for x,y in[(.372,.315),(.362,.255),(.374,.205),(.425,.176),(.50,.168),(.575,.176),(.626,.205),(.638,.255),(.628,.315)]],fill=255),6); fr=(face>.5)&(hair>.5)&(yy<.30)
    hs=nd.binary_dilation(hair>.5,iterations=16)|((l<.36)&(yy<.24)); ix=nd.distance_transform_edt(hs,return_distances=False,return_indices=True); fill=nd.gaussian_filter(np.stack([a[...,c][ix[0],ix[1]] for c in range(3)],-1),(7,7,0)); q=nd.gaussian_filter(fr.astype(float),4); a=mix(a,fill,np.clip(q*1.6,0,1)); row=nd.gaussian_filter1d(a[int(.262*N):int(.275*N)].mean(0),40,axis=0); fz=np.clip(nd.gaussian_filter(((face>.4)&(yy<.232)&(np.abs(xx-.5)<.16)).astype(float),7)*1.3,0,1); a=mix(a,row[None]*(.90+.10*np.clip((yy-.12)/.12,0,1)[...,None])*(1+.05*(noise(N,120,3,9)[...,None]-.5)),fz); hair=np.where(face>.5,0,hair); hm=nd.gaussian_filter(np.maximum(hair,(1-face)*(yy<.262)*(np.abs(xx-.5)<.22)),5)
    m=(1-hm)*(yy<.72); sk=skin(a,base,np.clip(m,0,1)*(~((xx<.2)&(yy>.58))),None,.85,.5); sk=sk*(1-.09*sm(noise(N,70,3,seed),.6,.95)[...,None]*.35*C(.5,1,1))
    # 볕에 탄 콧등과 뺨
    sk=mix(sk,sk*C(1.02,.86,.82),ell(.5,.375,.13,.05,.6)*.5); st=stubble(seed+4)*.8+sk.mean((0,1))*.10; r=mix(sk,st,np.clip(hm*1.05,0,1)); r=eye(r); S(r,out+'_head'); np.save(f'{OUT}/{out}_hair.npy',hm.astype(np.float32))
def boy2(out,base,seed=5):
    a=L('Male_Child_02/cm012_head_color.tga'); up=yy<.85; dn=drawmask(lambda d:d.polygon([(x*N,y*N) for x,y in[(.0,.66),(.0,.47),(.10,.44),(.17,.40),(.215,.41),(.205,.33),(.235,.285),(.285,.30),(.31,.34),(.325,.27),(.335,.20),(.38,.145),(.5,.115),(.62,.145),(.665,.20),(.675,.27),(.69,.34),(.715,.30),(.765,.285),(.795,.33),(.785,.41),(.83,.40),(.90,.44),(1,.47),(1,.66),(1,.9),(0,.9)]],fill=255),9)
    ms=dn*(~((xx<.2)&(yy>.6)))*(~((xx<.36)&(yy>.82))); b=a; sk=skin(b,base,np.clip(ms,0,1),.225,.62,.25); l=lum(a); lip=ell(.5,.40,.062,.026,.5); sk=mix(sk,sk*C(1.0,.78,.76),lip*.45); st=stubble(seed)*.85; hm=np.clip(1-dn,0,1)*(yy<.7); r=mix(sk,st,hm); r=eye(r); S(r,out+'_head'); np.save(f'{OUT}/{out}_hair.npy',hm.astype(np.float32))
def shirt1(out,skinc,seed,short=.66,dirt=.4):
    """child_01 몸: 스웨터 → 흰 교복 셔츠, 청바지 → 검은 바지"""
    a=L('Male_Child_01/cm001_body_color.tga'); s=shade(a,None,22); 
    pr=rect(.44,.53,.56,.70,.01); s2=nd.gaussian_filter(s,14); s=mix(s[...,None],s2[...,None]*.9+.1,pr)[...,0]
    top=np.maximum(rect(.32,.0,.68,.87),np.maximum(rect(0,.43,.32,.842),rect(.68,.43,1,.842))); leg=np.maximum(rect(0,0,.30,.455),rect(.70,0,1,.455))*(1-top); f=noise(N,220,2,seed)
    cot=C(.80,.795,.765)*(.52+.48*np.clip(s,.4,1.35)[...,None])*(.97+.05*f[...,None]); cot=mix(cot,cot*C(.80,.76,.66),sm(noise(N,4,5,seed+1),.5,.85)*dirt)
    blk=C(.055,.056,.062)*(.35+.75*s[...,None]**1.6)*(.9+.2*f[...,None]); r=mix(a,cot,top); r=mix(r,blk,leg)
    # 단추와 앞섶
    for y in np.linspace(.56,.83,5): r=mix(r,C(.66,.64,.58),ell(.497,y,.0062,.0062)); r=r*(1-.35*(ell(.497,y+.004,.0085,.0075)-ell(.497,y,.0062,.0062)).clip(0,1)[...,None])
    r=r*(1-.30*rect(.480,.525,.4825,.86,.0015)[...,None]); r=r*(1-.18*rect(.5125,.525,.515,.86,.0015)[...,None]); pk=rect(.555,.60,.625,.672,.002)-rect(.5585,.6035,.6215,.6685,.002); r=r*(1-.25*pk[...,None])
    # 걷어 올린 소매 아래는 맨팔
    arm=np.maximum(rect(0,short,.33,.845,.002),rect(.67,short,1,.845,.002)); sk=skinc*(.80+.2*nd.gaussian_filter(s,3)[...,None])*(1-.08*noise(N,60,3,seed+3)[...,None]); r=mix(r,sk,arm); hem=np.maximum(rect(0,short-.028,.33,short,.002),rect(.67,short-.028,1,short,.002)); r=mix(r,r*1.02,hem); r=r*(1-.45*np.maximum(rect(0,short-.031,.33,short-.028,.0015),rect(.67,short-.031,1,short-.028,.0015))[...,None])*(1-.5*np.maximum(rect(0,short,.33,short+.012,.006),rect(.67,short,1,short+.012,.006))[...,None])
    hand=np.maximum(rect(0,.845,.25,1),rect(.75,.845,1,1)); hm=hand*(lum(a)>.12); r=mix(r,skin(a,skinc*1.0,np.clip(hm,0,1),.56,.8,.3),hm)
    shoe=np.maximum(ell(.29,.86,.17,.19,.05),ell(.71,.86,.17,.19,.05))*(1-hand)*(yy>.70)*(1-top); r=mix(r,np.clip(lum(a)[...,None]*1.0,.1,.72)*C(.93,.90,.82)*(.75+.25*noise(N,20,4,seed+5)[...,None]),shoe); S(r,out+'_body')
def shirt2(out,skinc,seed):
    """child_02 몸: 티셔츠 → 흰 반팔 셔츠, 반바지는 검게, 팔다리 피부"""
    a=L('Male_Child_02/cm012_body_color.tga'); s=shade(a,None,26); top=np.maximum(rect(.315,0,.685,.90),np.maximum(rect(0,.425,.315,.602),rect(.685,.425,1,.602))); num=rect(.395,.56,.605,.72,.01); s2=nd.gaussian_filter(s,16); s=mix(s[...,None],s2[...,None]*.6+.4,num)[...,0]; f=noise(N,220,2,seed)
    neck=ell(.5,.455,.034,.034,.12); cot=C(.79,.785,.755)*(.55+.45*np.clip(s,.4,1.35)[...,None])*(.97+.05*f[...,None]); cot=mix(cot,cot*C(.78,.74,.62),sm(noise(N,4,5,seed+1),.45,.8)*.55); m=(top*(1-neck)); sk=skin(a,skinc*C(1,1.02,1.04),np.ones((N,N)),.17,.5,.0); r=np.clip(sk,0,1); r=mix(r,cot,m)
    sh=np.maximum(rect(0,0,.30,.232),rect(.70,0,1,.232))*(1-top); r=mix(r,C(.05,.051,.058)*(.35+.75*s[...,None]**1.4),sh)
    for y in np.linspace(.57,.86,5): r=mix(r,C(.66,.64,.58),ell(.497,y,.0062,.0062)); r=r*(1-.35*(ell(.497,y+.004,.0085,.0075)-ell(.497,y,.0062,.0062)).clip(0,1)[...,None])
    r=r*(1-.30*rect(.480,.53,.4825,.88,.0015)[...,None]); r=r*(1-.18*rect(.5125,.53,.515,.88,.0015)[...,None]); fo=(yy>.70)&(np.abs(xx-.5)>.2)&(np.abs(xx-.5)<.31); r=np.where(fo[...,None]&(lum(a)<.10)[...,None],lum(a)[...,None]*C(1.2,.95,.7)+.02,r); S(r,out+'_body')
def wrinkle(seed=3):
    def f(d):
        P=lambda pts,w,v:d.line([(x*N,y*N) for x,y in pts],fill=v,width=w,joint='curve'); arc=lambda x0,y0,x1,y1,b,n=14:[(x0+(x1-x0)*t,y0+(y1-y0)*t+b*4*t*(1-t)) for t in np.linspace(0,1,n)]
        for i,y in enumerate((.165,.183,.200,.216)): P([(x,y+.004*np.sin(x*40+i*2)+.10*(x-.5)**2) for x in np.linspace(.405+.01*i,.595-.012*i,20)],4,200-15*i)
        for sg in(-1,1):
            X=lambda x:.5+sg*x
            for k,(dy,l) in enumerate(((-.016,.035),(-.004,.043),(.008,.042),(.020,.034),(.031,.024))): P(arc(X(.098),.262+dy*.5,X(.098+l),.258+dy*1.9,-.003),3,190)
            P(arc(X(.030),.288,X(.098),.286,.022),4,200); P(arc(X(.034),.300,X(.090),.300,.022),3,130)
            P(arc(X(.030),.348,X(.066),.418,-.004)+[(X(.070),.436)],6,235); P(arc(X(.056),.415,X(.060),.462,.0),4,170); P(arc(X(.012),.234,X(.010),.250,0),4,200)
            for k in range(3): P(arc(X(.028+.014*k),.255-.004*k,X(.080),.243,-.006),3,80)
        for x in np.linspace(.462,.538,9): P([(x,.392),(x+.10*(x-.5),.404)],3,170); P([(x,.428),(x+.08*(x-.5),.440)],3,140)
        for i,y in enumerate((.55,.585,.62)): P([(x,y+.02*np.cos((x-.5)*8)) for x in np.linspace(.36,.64,20)],5,120)
    return drawmask(f,2.2)
def grandma():
    a=L('Medical_Female_01/f152_head_color.tga'); l=lum(a); gold=(a[...,0]-a[...,2]>.28)&(yy<.10); hair=nd.gaussian_filter((((l<.235)&(yy<.47)&~((np.abs(xx-.5)<.155)&(yy>.215)&(yy<.44)))|((yy>.64)&(xx>.34))|gold).astype(float),2)
    st=shade(a,None,14); g=C(.50,.49,.47)*(.42+.62*np.clip(st,.3,1.6)[...,None])*(.75+.5*nd.gaussian_filter1d(noise(N,(8,220),3,8),6,axis=0)[...,None]); g=mix(g,g*C(.55,.53,.50),sm(noise(N,(3,26),4,9),.5,.8)*.7)
    w=wrinkle(); m=(1-hair)*(~((xx<.2)&(yy>.6)))*(~((xx<.36)&(yy>.83))); sk=skin(a,C(.62,.475,.365),np.clip(m,0,1),None,.95,.5); w=nd.gaussian_filter(w,1.6); sk=sk*(1-.15*w[...,None]*C(.70,1,1.08)); sp=sm(noise(N,26,3,12),.72,.80)*sm(noise(N,5,3,13),.4,.7); sk=sk*(1-.30*sp[...,None]*C(.7,1,1.1)); sk=sk*(1-.09*sm(noise(N,40,4,14),.5,.9)[...,None])
    ch=np.maximum(ell(.41,.37,.035,.05,.9),ell(.59,.37,.035,.05,.9)); sk=sk*(1-.16*ch[...,None]); br=np.maximum(ell(.43,.247,.05,.012,.5),ell(.57,.247,.05,.012,.5)); sk=mix(sk,C(.50,.44,.38),br*.35); r=mix(sk,g,np.clip(hair*1.2,0,1)); r=eye(r); e=ell(.262,.93,.022,.022,.4); r=mix(r,r*.8+.09,e*.7); S(r,'fumi_head'); S(norm('Medical_Female_01/f152_head_normal.tga',-w,5.5),'fumi_head_n')
    o=np.asarray(Image.open(f'{RB}/Medical_Female_01/f152_opacity_color.tga').convert('RGBA').resize((512,512),Image.LANCZOS),float)/255; ol=lum(o[...,:3]); q=C(.52,.51,.49)*(.4+3.2*ol[...,None]); S(np.dstack([q,o[...,3]]),'fumi_opac')
    # 옷: 쪽빛 무명에 흰 가스리, 검은 몸뻬
    b=L('Business_Female_02/f015_body_color.tga'); s=shade(b,None,24); jac=(b[...,0]-b[...,1]>.05)&(yy>.0)&((yy<.86))&~((yy<.27)&(np.abs(xx-.5)>.28)); jac=nd.gaussian_filter(jac.astype(float),3); jac=np.clip(jac*2-.3,0,1); hand=(yy<.265)&(np.abs(xx-.5)>.30)&(lum(b)>.35); hand=nd.gaussian_filter(hand.astype(float),2)
    ind=C(.075,.10,.165)*(.45+.65*np.clip(s,.4,1.5)[...,None])*(.88+.2*noise(N,240,2,21)[...,None]); u,v=(xx*22)%1,(yy*22+np.floor(xx*22)*.5)%1; cr=((np.abs(u-.5)<.045)&(np.abs(v-.5)<.17))|((np.abs(v-.5)<.045)&(np.abs(u-.5)<.17)); cr=nd.gaussian_filter(cr.astype(float),1.1)*(.6+.4*noise(N,90,2,22)); ind=mix(ind,C(.58,.60,.60)*(.6+.4*np.clip(s,.4,1.4)[...,None]),cr*.72)
    leg=((np.abs(xx-.5)>.16)&(yy>.51)); mon=C(.085,.075,.075)*(.4+.7*np.clip(s,.4,1.6)[...,None]); mon=mon*(1+.16*np.sin(xx*N*.55)[...,None]); r=mix(b,ind,jac); r=np.where((leg&(jac<.3))[...,None],mon,r); inner=((np.abs(xx-.5)<.10)&(yy>.40)&(yy<.94)&(jac<.4)); r=np.where(inner[...,None],C(.60,.585,.53)*(.75+.25*nd.gaussian_filter(np.clip(s,.4,1.4),9)[...,None]),r); r=mix(r,skin(b,C(.60,.46,.355),np.clip(hand,0,1),.6,.95,.4),np.clip(hand,0,1)); S(r,'fumi_body')
def mother():
    a=L('Chef_Female_01/f110_head_color_a.tga'); S(eye(a*C(.98,.96,.94)),'mother_head0'); b=L('Chef_Female_01/f110_body_color.tga'); S(b,'mother_body0')
def men():
    # 얼굴은 Business_Male_02와 Male_Adult_10, 몸은 Male_Adult_14(셔츠)와 Gardener_Male_01(작업복)
    for n,p,q,t in(('man1','Business_Male_02','m008',(.74,.60,.47)),('man2','Male_Adult_10','m024',(.66,.50,.37))):
        a=L(f'{p}/{q}_head_color.tga'); l=lum(a)[...,None]; r=mix(a,l*C(1.16,.98,.80),.40)*.80; 
        if n=='man1': g=noise(N,(6,260),3,77); hr=(l[...,0]<.22)&(yy<.55); r=np.where(hr[...,None],r+.10*sm(g,.55,.8)[...,None],r)   # 희끗한 머리
        S(eye(r),n+'_head'); o=np.asarray(Image.open(f'{RB}/{p}/{q}_opacity_color.tga').convert('RGBA').resize((512,512),Image.LANCZOS),float)/255; S(np.dstack([mix(o[...,:3],lum(o[...,:3])[...,None]*C(1,.96,.92),.6)*.7,o[...,3]]),n+'_opac')
    b=L('Male_Adult_14/m012_body_color.tga'); l=lum(b)[...,None]; s=shade(b,None,20)[...,None]; cl=(np.abs(b.max(2)-b.min(2))<.10)[...,None]; r=np.where(cl,C(.60,.585,.52)*(.42+.62*np.clip(s,.4,1.4)),b*C(.50,.47,.42)); skn=nd.gaussian_filter(((b[...,0]-b[...,2]>.16)&(l[...,0]>.42)&(yy<.30)).astype(float),2)[...,None]; r=mix(r,b*C(.80,.76,.70),skn); S(r,'man1_body')
    b=L('Gardener_Male_01/m106_body_color.tga'); s=shade(b,None,20)[...,None]; yel=((b[...,0]-b[...,2]>.35)&(b[...,1]>.35))[...,None]; r=mix(b,C(.20,.225,.235)*(.45+.6*np.clip(s,.4,1.5)),(1-nd.gaussian_filter(((b[...,0]>.45)).astype(float),2))[...,None]); r=np.where(yel,C(.07,.07,.075)*(.5+.7*s),r); S(r,'man2_body')
if __name__=='__main__':
    boy1('susumu',BOY*C(.98,.96,.95),seed=1); shirt1('susumu',BOY*C(.95,.93,.92),11,.60,.55); boy1('hiroshi',C(.80,.632,.52),seed=31); shirt1('hiroshi',C(.78,.615,.505),32,.72,.2); boy1('yutaka',TAN2,seed=57); shirt2('yutaka',TAN2*C(.97,.95,.94),51); grandma(); mother(); men(); print('ok')
