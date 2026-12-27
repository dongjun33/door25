"""재질 텍스처. 일부는 CC0 소재(Poly Haven, ambientCG)를 줄이고 색을 바꾼 것, 나머지는 여기서 새로 그린다.
출력: assets/tex/<이름>.webp(색) <이름>_n.webp(노멀, 파랑 자리에 거칠기)"""
import numpy as np, os, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage as nd
H=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(H,'../../assets/tex'); os.makedirs(OUT,exist_ok=True)
PN='/tmp/dl/pine/out/'; T3='/tmp/dl/t3d/'; GK=os.path.join(H,'../../../gekou/tex/'); GI=os.path.join(H,'../../../giil/tex/')
def L(p,s=None,box=None,mode='RGB'):
    i=Image.open(p).convert(mode)
    if box: i=i.crop(box)
    if s: i=i.resize((s,s) if isinstance(s,int) else s,Image.LANCZOS)
    return np.asarray(i,float)/255
def S(a,n,q=80): Image.fromarray((np.clip(a,0,1)*255+.5).astype('uint8')).save(f'{OUT}/{n}.webp',quality=q,method=6)
def noise(n,cells,oct=5,seed=0,m=None):
    m=m or n; r=np.random.default_rng(seed); o=np.zeros((n,m)); a=1; t=0; cy,cx=cells if isinstance(cells,tuple) else (cells,cells)
    for _ in range(oct):
        g=r.random((cy,cx)); z=nd.zoom(g,(n/cy,m/cx),order=3,mode='grid-wrap',grid_mode=True); o+=a*z; t+=a; a*=.5; cy*=2; cx*=2
        if cy>n//2 or cx>m//2: break
    o/=t; return (o-o.min())/(o.max()-o.min())
def ridge(n,c,seed,m=None,o=4): return 1-np.abs(noise(n,c,o,seed,m)*2-1)
def nr(h,s,rough):
    gx=np.roll(h,-1,1)-np.roll(h,1,1); gy=np.roll(h,-1,0)-np.roll(h,1,0); x,y=-gx*s,gy*s; k=1/np.sqrt(x*x+y*y+1); r=rough if isinstance(rough,np.ndarray) else np.full_like(h,rough); return np.dstack([x*k*.5+.5,y*k*.5+.5,r])
def mix(a,b,k): k=np.asarray(k)[...,None] if np.ndim(k)==2 else k; return np.asarray(a)*(1-k)+np.asarray(b)*k
def lum(a): return a@np.array([.3,.59,.11])
def C(*v): return np.array(v,float)
sm=lambda x,a,b: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def grade(a,sat=1,gain=C(1,1,1),gam=1): g=lum(a)[...,None]; return np.clip(g+(a-g)*sat,0,1)**gam*gain
def nrm_pack(nt,rg,n): S(np.dstack([nt[...,0],nt[...,1],rg]),n,84)
J={}
def job(f): J[f.__name__]=f; return f
@job
def ground():
    c=L(PN+'pine-forest-terrain-layer-0-color.png',1024); b=lum(c); d=noise(1024,5,5,2)
    c=grade(c,.62,C(.60,.58,.56),1.25); c=mix(c,c*C(.62,.70,.60),sm(d,.35,.7)); S(c,'g_leaf',78)
    s=L(PN+'pine-forest-terrain-layer-1-color.png',1024); s=grade(s,.75,C(.62,.57,.53),1.15); S(s,'g_soil',78)
    r=L(PN+'pine-forest-terrain-layer-2-color.png',1024); r=grade(r,.55,C(.60,.60,.60),1.3); S(r,'g_rock',78)
    for i,n in enumerate(('g_leaf','g_soil','g_rock')):
        t=L(PN+f'pine-forest-terrain-layer-{i}-normal-rough.png',1024,mode='RGBA'); S(np.dstack([t[...,0],t[...,1],t[...,3] if t[...,3].std()>.005 else 1-lum(L(PN+f'pine-forest-terrain-layer-{i}-color.png',1024))*.4]),n+'_n',80)
@job
def sugi():
    h,w=1024,512; u=noise(h,(2,3),3,5,w)*.045; yy,xx=np.mgrid[0:h,0:w]; xw=((xx/w+u)*w)%w
    def st(cx,cy,seed): n=noise(h,(cy,cx),4,seed,w); return nd.map_coordinates(n,[yy,xw],order=1,mode='grid-wrap')
    a=st(26,3,11); b=st(60,6,12); f=st(120,10,13); r1=1-np.abs(a*2-1); crack=sm(r1,.80,.97); r2=1-np.abs(b*2-1); cr2=sm(r2,.84,.98)
    ht=.6*(1-crack)+.25*(1-cr2)+.22*f+.2*noise(h,(5,9),4,14,w); ht=nd.gaussian_filter(ht,.6,mode='wrap')
    base=mix(C(.30,.215,.165),C(.44,.36,.30),sm(noise(h,(3,14),4,15,w)+f*.35,.35,.95)); base=mix(base,C(.42,.40,.37),sm(noise(h,(7,6),5,16,w),.55,.8)*.6)
    c=base*(.45+.75*ht[...,None]); c=mix(c,c*C(.75,.95,.6)*1.05,sm(noise(h,(3,3),5,17,w),.5,.75)*.55)
    S(c,'bark_s',82); S(nr(ht,3.2,.82-.1*crack),'bark_s_n',84)
@job
def pine():
    c=L(PN+'pine_bark_diff-fa4c3ecc.png',(512,512)); n=L(PN+'pine_bark_nor_gl-db94e4b6.png',512); r=lum(L(PN+'pine_bark_rough-28c46eb0.png',512)); S(grade(c,.9,C(1.05,1,.95),.86),'bark_p',84); nrm_pack(n,r,'bark_p_n')
    c=L(PN+'fir_bark_diff-815fb9a5.png',(512,512)); n=L(PN+'fir_bark_nor_gl-a0313adc.png',512); r=lum(L(PN+'fir_bark_rough-e8c36ed7.png',512)); S(grade(c,.9,C(1,1,1),.86),'bark_f',84); nrm_pack(n,r,'bark_f_n')
@job
def plants():
    for a,b,nn,rr in(('fern_02-rgba','fern','fern_02_nor_gl-165bf20f','fern_02_rough-2caa67ce'),('grass_medium_01-rgba','grass','grass_medium_01_nor_gl-8b07a2c4','grass_medium_01_rough-8497c990')):
        c=L(PN+a+'.png',512,mode='RGBA'); al=c[...,3]; k=al>.5; col=c[...,:3].copy(); idx=nd.distance_transform_edt(~k,return_distances=False,return_indices=True); col=col[idx[0],idx[1]]; col=grade(col,.72,C(.80,.84,.74),1.05); Image.fromarray((np.dstack([col,al]).clip(0,1)*255).astype('uint8')).save(f'{OUT}/{b}.webp',quality=84,method=6,exact=True); nrm_pack(L(PN+nn+'.png',512),lum(L(PN+rr+'.png',512)),b+'_n')
    for a,b,nn,rr in(('tree_roots_01_diff-335648cb','root','tree_roots_01_nor_gl-98f78d79','tree_roots_01_rough-294459c9'),('dead_tree_diff-5ee27a80','log','dead_tree_tiled_nor_gl-311613f6','dead_tree_tiled_rough-6addd744'),('tree_trunk_diff-13d1ad7a','stump','tree_trunk_nor_gl-de9f96f7','tree_trunk_rough-02deb7ed'),('tree_roots_02_diff-3754416c','root2','tree_roots_02_nor_gl-6c29f55c','tree_roots_02_rough-04e80ef8')):
        S(grade(L(PN+a+'.png',512),.85,C(1,1,1)),b,80); nrm_pack(L(PN+nn+'.png',512),lum(L(PN+rr+'.png',512)),b+'_n')
@job
def rock():
    c=L(T3+'rock023_alb_ht.png',1024,mode='RGBA'); n=L(T3+'rock023_nrm_rgh.png',1024,mode='RGBA'); S(grade(c[...,:3],.6,C(.72,.74,.74),1.1),'rock',78); S(np.dstack([n[...,0],n[...,1],n[...,3]]),'rock_n',82)
    # 다듬은 돌(돌등, 우물, 석상)
    h=noise(512,20,5,31)*.6+noise(512,70,3,32)*.4; pit=sm(noise(512,90,3,33),.70,.86)*.6; ht=h-pit*.5; l=noise(512,7,5,34); c=mix(C(.27,.275,.265),C(.42,.42,.395),h); c=c*(1-.4*pit[...,None]); c=mix(c,C(.50,.52,.45),sm(noise(512,11,5,35),.62,.74)*.45); c=mix(c,C(.24,.29,.17),sm(l,.55,.78)*.75); S(c,'stone',82); S(nr(ht,2.2,.88),'stone_n',84)
@job
def wood():
    p=L(GK+'plywood.jpg',1024,(0,0,1024,1024)); n=L(GK+'plywood.jpg',1024,(1024,0,2048,1024)); N=1024; yy,xx=np.mgrid[0:N,0:N]; f=noise(N,(150,3),4,41); fc=noise(N,(40,2),4,42); g=lum(p)
    # 비바람에 바랜 회색 판자(가로 결), 판자 폭 1/4
    k=(yy//256); lane=np.random.default_rng(3).random(4)[k]; edge=np.minimum(yy%256,255-yy%256)/6; e=np.clip(edge,0,1); ht=.55*f+.3*fc+.15*g; ht=ht*(.35+.65*e); cr=sm(ridge(N,(26,2),43),.93,.99)*sm(noise(N,(4,3),3,44),.45,.6)
    c=mix(C(.27,.235,.20),C(.50,.46,.41),sm(f*.6+fc*.5,.2,.95)); c=mix(c,C(.34,.24,.16),(sm(noise(N,(8,3),4,45),.5,.8)*.5)); c=c*(.72+.4*lane[...,None])*(.25+.75*e[...,None])*(1-.7*cr[...,None]); c=mix(c,c*C(.7,.95,.62),sm(noise(N,(5,5),5,46),.58,.8)*.6); S(c,'wood',80); S(nr(ht-cr*.6,3.4,.86-.1*f),'wood_n',82)
    # 집 안의 오래 닦인 기둥과 마루
    d=L(GK+'old_wooden_floor_02.jpg',1024,(0,0,2048,2048)); dn=L(GK+'old_wooden_floor_02.jpg',1024,(2048,0,3072,1024)); S(grade(d,.9,C(1.02,.94,.86),.9),'floor',82); S(np.dstack([dn[...,0],dn[...,1],np.full((N,N),.42)+.2*noise(N,6,5,47)]),'floor_n',82)
    h=.4*noise(512,(3,110),4,48)+.3*noise(512,(2,26),3,49)+.3*noise(512,(24,220),2,58); c=mix(C(.16,.095,.06),C(.34,.225,.145),h); S(c,'pillar',82); S(nr(h,1.6,.5+.2*h),'pillar_n',84); cr=sm(ridge(512,(2,30),57),.92,.99); b=grade(c,.42,C(1.45,1.38,1.28),.9); b=mix(b,b*C(.72,.92,.62),sm(noise(512,(3,5),5,56),.5,.8)*.6)*(1-.6*cr[...,None]); S(b,'beam',82); S(nr(h-cr*.6,2.6,.84),'beam_n',84)
    h=.35*noise(512,(4,90),4,50)+.35*ridge(512,(2,9),51)+.3*noise(512,(30,230),2,59); c=mix(C(.40,.26,.15),C(.60,.43,.27),h); S(c,'cedar',82); S(nr(h,1.2,.55),'cedar_n',84)
@job
def fibre():
    N=512; yy,xx=np.mgrid[0:N,0:N]/N
    # 새끼줄: u 방향이 줄 길이, v가 둘레. 빗금 꼬임
    ph=(xx*4+yy)%1; tw=np.sin(np.pi*ph)**.6; f=nd.map_coordinates(noise(N,(8,120),4,61),[(yy*N),((xx*.25+yy*.9)*N)%N],order=1,mode='grid-wrap'); f2=nd.map_coordinates(noise(N,(4,200),2,62),[(yy*N),((xx*.5-yy*.4)*N)%N],order=1,mode='grid-wrap'); ht=tw*.8+.35*f+.1*f2
    c=mix(C(.25,.215,.16),C(.54,.485,.37),np.clip(.25+.6*f+.2*f2,0,1))*(.35+.75*tw[...,None]); c=mix(c,c*C(.62,.68,.55),sm(noise(N,3,4,63),.5,.8)*.7); S(c,'rope',84); S(nr(ht,3,.93),'rope_n',84)
    # 화지
    f=ridge(N,24,64)*.5+ridge(N,48,65)*.5; c=mix(C(.80,.79,.74),C(.93,.925,.89),noise(N,6,5,66)); c=c*(1-.07*sm(f,.85,1)[...,None]); c=mix(c,C(.55,.50,.40),sm(noise(N,4,5,67),.62,.85)*.35); S(c,'paper',80); S(nr(f*.3+noise(N,40,3,68)*.5,.7,.95),'paper_n',80)
    # 다다미
    w=np.sin(np.pi*((yy*64)%1))**.5; sh=((np.floor(yy*64)%2)*.5); s=np.abs(np.sin(np.pi*(xx*32+sh))); h=w*.7+.3*s; c=mix(C(.50,.45,.27),C(.71,.65,.43),noise(N,(64,4),3,69)*.7+.3*h); c=c*(.62+.42*h[...,None]); c=mix(c,C(.52,.40,.24),sm(noise(N,3,5,70),.55,.8)*.5); S(c,'tatami',84); S(nr(h,1.6,.85),'tatami_n',84)
    # 천(무명)
    w=np.sin(np.pi*((yy*128)%1))*.5+np.sin(np.pi*((xx*128)%1))*.5; c=mix(C(.36,.335,.27),C(.50,.47,.385),noise(N,4,6,71)*.85+.15*w); c=c*(1-.16*sm(ridge(N,3,171),.90,.985)[...,None]); q=noise(N,3,5,172); c=mix(c,C(.27,.20,.12),(sm(q,.52,.60)*.35+sm(q,.60,.615)*(1-sm(q,.615,.66))*.45)); c=mix(c,C(.13,.14,.11),sm(noise(N,7,6,173),.62,.80)*.75); S(c,'cloth',84); S(nr(w*.5+noise(N,10,5,174)*1.2,1.0,.95),'cloth_n',84)
    # 흙벽
    h=noise(N,16,5,72)*.6+noise(N,90,2,73)*.4; st=sm(ridge(N,(70,30),74),.93,.985); c=mix(C(.50,.42,.29),C(.66,.57,.41),h)-.05*st[...,None]; c=mix(c,C(.40,.33,.23),sm(noise(N,3,5,75),.58,.85)*.5); S(c,'wall',82); S(nr(h+st*.2,1.4,.93),'wall_n',84)
    # 다져진 흙바닥(도마)
    fi=noise(N,128,2,79); h=noise(N,14,6,76)*.6+fi*.4; c=mix(C(.20,.165,.125),C(.38,.32,.25),h); S(c,'dirt',80); S(nr(h,1.8,.92),'dirt_n',82)
@job
def metal():
    N=512; h=noise(N,18,6,81); fi=noise(N,120,2,88); r=np.clip(sm(noise(N,9,7,82)+.28*(fi-.5),.36,.66)*.92+.08,0,1); c=mix(C(.34,.34,.33)*(.8+.3*fi[...,None]),mix(C(.13,.07,.045),C(.33,.165,.085),np.clip(h*.7+fi*.4,0,1)),r); S(c,'rust',82); S(nr(h*r,2.2,.45+.45*r),'rust_n',84)
    h=noise(N,14,6,83); fi=noise(N,110,3,89); g=sm(noise(N,16,6,84)+.25*(fi-.5),.45,.75); c=mix(mix(C(.50,.35,.16),C(.80,.62,.32),h*.6+fi*.4),C(.24,.30,.23),g*.6); S(c,'brass',82); S(nr(h*.5+g*.2,1.2,.36+.45*g),'brass_n',84)
FD=os.environ.get('KKFONT','/tmp/dl/font/')
def crest(k,s=512):
    """새로 디자인한 무늬 7개(실제 가문의 것이 아님). 6번이 새하얀 무늬"""
    i=Image.new('L',(s*2,s*2),0); d=ImageDraw.Draw(i); c=s; R=s*.86; w=int(s*.07); P=lambda a,r:(c+np.cos(a)*r*s,c+np.sin(a)*r*s)
    ring=lambda r,w,a0=0,a1=360:d.arc([c-r*s,c-r*s,c+r*s,c+r*s],a0,a1,fill=255,width=int(w*s))
    if k==0:
        ring(.86,.07)
        for a in np.arange(3)*2.0944-1.2: # 소용돌이치는 잎 세 장
            lf=[]; t=np.linspace(0,1,18); mid=[(.10+.62*q,a+.75*q*q) for q in t]; wd=.21*np.sin(np.pi*t**.8)*(1-.25*t)
            lf=[P(m[1]+wd[j]/max(.18,m[0]),m[0]) for j,m in enumerate(mid)]+[P(m[1]-wd[j]/max(.18,m[0]),m[0]) for j,m in list(enumerate(mid))[::-1]]; d.polygon(lf,fill=255); d.line([P(m[1],m[0]) for m in mid[2:-2]],fill=0,width=int(.035*s))
    if k==1: d.rectangle([c-.62*s,c-.62*s,c+.62*s,c+.62*s],outline=255,width=int(.09*s)); d.polygon([P(a,.5) for a in np.arange(4)*1.5708],outline=255,width=int(.08*s)); d.ellipse([c-.13*s,c-.13*s,c+.13*s,c+.13*s],fill=255)
    if k==2: [ring(r,.075,200,340) for r in(.84,.62,.4,.18)]; d.rectangle([c-.8*s,c+.02*s,c+.8*s,c+.12*s],fill=255); d.rectangle([c-.55*s,c+.24*s,c+.55*s,c+.33*s],fill=255)
    if k==3: ring(.86,.05); ring(.76,.03); [d.ellipse([P(a,.42)[0]-.17*s,P(a,.42)[1]-.17*s,P(a,.42)[0]+.17*s,P(a,.42)[1]+.17*s],outline=255,width=int(.06*s)) for a in np.arange(5)*1.2566-1.5708]
    if k==4: d.polygon([P(a,.88) for a in np.arange(6)*1.0472],outline=255,width=int(.08*s)); [d.line([P(a,.2),P(a,.7)],fill=255,width=int(.09*s)) for a in np.arange(3)*2.0944+.5236]; d.ellipse([c-.2*s,c-.2*s,c+.2*s,c+.2*s],outline=255,width=int(.06*s))
    if k==5: ring(.86,.05); [d.line([(c+x*s,c+(y0+.10*np.sin(x*7+y0*9))*s) for x in np.linspace(-np.sqrt(.70-y0*y0),np.sqrt(.70-y0*y0),40)],fill=255,width=int(.085*s)) for y0 in(-.42,-.14,.14,.42)]
    if k==6: # 끊긴 고리 안에서 여섯 줄기가 저마다 다르게 휜다
        ring(.86,.085,-62,242)
        for j,a in enumerate(np.array([-2.5,-3.05,2.6,-.64,-.09,.54])):
            pts=[]; cv=[.5,-.25,-.55,-.5,.25,.55][j]
            for t in np.linspace(0,1,14): pts.append((P(a+cv*t*t,.16+.5*t),.075*(1-.55*t)*s))
            for (x,y),r in pts: d.ellipse([x-r,y-r,x+r,y+r],fill=255)
            for q in range(13): d.line([pts[q][0],pts[q+1][0]],fill=255,width=int(pts[q][1]*1.9))
        d.polygon([(c,c-.42*s),(c+.1*s,c),(c,c+.62*s),(c-.1*s,c)],fill=255)
    return i.resize((s,s),Image.LANCZOS)
@job
def prints():
    F=lambda n,s:ImageFont.truetype(FD+n+'.ttf',s); N=1024; T=256; at=np.zeros((N,N,4)); rn=np.random.default_rng(8)
    def put(ix,iy,rgba,w=1,h=1): a=np.asarray(rgba.convert('RGBA').resize((T*w,T*h),Image.LANCZOS),float)/255; at[iy*T:(iy+h)*T,ix*T:(ix+w)*T]=a
    for k in range(6):
        m=np.asarray(crest(k),float)/255; wear=sm(noise(512,9,6,200+k)*.7+noise(512,60,2,210+k)*.3,.42,.62); a=m*(1-wear)*[.42,.3,.36,.24,.4,.28][k]; put(k%4,k//4,Image.fromarray((np.dstack([np.full_like(m,v) for v in(.74,.70,.60)]+[a])*255).astype('uint8')))
    m=np.asarray(crest(6),float)/255; put(2,1,Image.fromarray((np.dstack([np.full_like(m,v) for v in(1,1,.985)]+[m])*255).astype('uint8')))
    m=np.asarray(crest(0),float)/255; put(3,1,Image.fromarray((np.dstack([np.full_like(m,v) for v in(.86,.82,.70)]+[m*.85])*255).astype('uint8')))
    pap=lambda w,h,c=(222,212,186):Image.fromarray((np.clip((np.array(c)/255)*(.82+.25*noise(512,5,6,int(rn.integers(999)))[:h,:w,None]),0,1)*255).astype('uint8'))
    # 달력
    i=pap(512,512); d=ImageDraw.Draw(i); d.rectangle([20,16,492,140],fill=(52,72,82)); d.text((256,76),'昭和三十八年',font=F('syuku',44),fill=(228,216,184),anchor='mm'); d.text((256,186),'八 月',font=F('boku',72),fill=(120,30,24),anchor='mm')
    for k,t in enumerate('日月火水木金土'): d.text((62+k*65,240),t,font=F('syuku',30),fill=(150,40,30) if k==0 else (50,44,38),anchor='mm')
    for q in range(31): x=62+((q+4)%7)*65; y=284+((q+4)//7)*44; d.text((x,y),str(q+1),font=F('syuku',30),fill=(150,40,30) if (q+4)%7==0 else (50,44,38),anchor='mm'); (q<22) and (d.line([x-18,y-14,x+18,y+14],fill=(60,20,20),width=4),d.line([x+18,y-14,x-18,y+14],fill=(60,20,20),width=4))
    put(0,2,i)
    # 옛 사진: 아기를 안은 사람의 실루엣
    i=pap(512,512,(196,176,138)).filter(ImageFilter.GaussianBlur(1)); d=ImageDraw.Draw(i,'RGBA'); d.rectangle([44,34,468,478],fill=(150,130,98)); d.rectangle([44,330,468,478],fill=(118,100,74)); d.polygon([(150,478),(168,300),(214,236),(298,236),(346,300),(364,478)],fill=(66,54,42)); d.ellipse([212,110,300,226],fill=(178,152,116)); d.pieslice([200,86,312,220],170,372,fill=(40,32,26)); d.ellipse([276,72,318,112],fill=(40,32,26)); d.polygon([(228,240),(256,300),(284,240)],fill=(190,172,138)); d.ellipse([196,296,316,396],fill=(196,182,152)); d.ellipse([200,290,250,340],fill=(184,158,122)); d.line([(176,330),(204,392),(300,404)],fill=(84,68,52),width=34); d.line([(340,330),(318,388),(236,398)],fill=(76,62,48),width=34); i=i.filter(ImageFilter.GaussianBlur(3.2)); put(1,2,i)
    # 양철 간판 둘
    i=Image.new('RGB',(512,512),(34,58,96)); d=ImageDraw.Draw(i); d.rectangle([14,14,498,498],outline=(222,212,190),width=10); d.text((256,180),'しょう油',font=F('boku',110),fill=(236,226,200),anchor='mm'); d.text((256,340),'日暮沢屋',font=F('boku',92),fill=(206,60,40),anchor='mm'); a=np.asarray(i,float)/255; r=sm(noise(512,7,6,231)+.18*np.maximum(np.abs(np.linspace(-1,1,512))[:,None],np.abs(np.linspace(-1,1,512))[None])**4,.56,.68)[...,None]; put(2,2,Image.fromarray(((a*(1-r)*(.75+.25*noise(512,40,3,232)[...,None])+r*np.array([.27,.13,.07]))*255).astype('uint8')))
    i=Image.new('RGB',(512,512),(176,164,136)); d=ImageDraw.Draw(i); [d.text((256,86+j*112),t,font=F('boku',104),fill=(36,30,26),anchor='mm') for j,t in enumerate('立入禁ズ')]; a=np.asarray(i,float)/255; g=noise(512,(3,90),4,233)[...,None]; w=sm(noise(512,8,6,234),.45,.75)[...,None]; put(3,2,Image.fromarray(((a*(1-w*.55)+w*.55*np.array([.42,.38,.31]))*(.55+.55*g)*255).clip(0,255).astype('uint8').transpose(0,1,2)))
    # 시계판, 전화 다이얼, 부적, 문발 천
    i=Image.new('RGBA',(512,512),(0,0,0,0)); d=ImageDraw.Draw(i); d.ellipse([10,10,502,502],fill=(206,194,162,255),outline=(70,52,30,255),width=14)
    for k,t in enumerate(['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']): a=k*np.pi/6-np.pi/2; d.text((256+np.cos(a)*190,256+np.sin(a)*190),t,font=F('nmb',46),fill=(34,28,22,255),anchor='mm')
    put(0,3,i)
    i=Image.new('RGBA',(512,512),(0,0,0,0)); d=ImageDraw.Draw(i); d.ellipse([10,10,502,502],fill=(214,206,186,255))
    for k in range(10): a=np.radians(300-k*30)-np.pi/2+np.pi/2; x,y=256+np.cos(-a)*178,256+np.sin(-a)*178; d.ellipse([x-42,y-42,x+42,y+42],fill=(20,19,19,255)); d.text((x,y),str((k+1)%10),font=F('nmb',40),fill=(222,214,196,255),anchor='mm')
    d.ellipse([140,140,372,372],fill=(24,23,23,255)); d.ellipse([176,176,336,336],fill=(206,196,170,255)); put(1,3,i)
    i=pap(512,512,(226,220,200)); d=ImageDraw.Draw(i); [d.text((256,96+j*108),t,font=F('boku',112),fill=(150,28,22) if j==0 else (28,24,22),anchor='mm') for j,t in enumerate('鎮不可触')]; put(2,3,i)
    i=Image.new('RGB',(512,512),(38,52,74)); c=crest(0,300); i.paste((206,200,180),(106,106),c); a=np.asarray(i,float)/255; g=.8+.3*noise(512,5,5,235)[...,None]+.05*np.sin(np.arange(512)*1.6)[None,:,None]; put(3,3,Image.fromarray((np.clip(a*g,0,1)*255).astype('uint8')))
    al=at[...,3]; Image.fromarray((at.clip(0,1)*255).astype('uint8')).save(OUT+'/print.webp',quality=88,method=6,exact=True); crest(6,512).save(OUT+'/crest_white.webp',quality=90)
@job
def yard():
    # 눈부신 마당: 초점이 나간 울타리와 나무, 노란 하늘
    N=512; r=np.random.default_rng(4); y=np.linspace(0,1,N)[:,None]; c=mix(C(1,.93,.70),C(.98,.80,.45),np.clip(y*1.6,0,1)*np.ones((N,N))); i=Image.fromarray((c*255).astype('uint8')); d=ImageDraw.Draw(i)
    for k in range(240): x=r.uniform(0,N); yy=N*(.40+.16*np.sin(x/60)+r.uniform(0,.30)); q=r.uniform(8,34); g=r.uniform(.35,.8); d.ellipse([x-q,yy-q,x+q,yy+q],fill=(int(200*g+30),int(190*g+20),int(80*g)))
    d.rectangle([0,int(N*.80),N,N],fill=(226,186,112)); [d.rectangle([x,int(N*.5),x+7,int(N*.83)],fill=(150,120,64)) for x in range(20,N,64)]; i=i.filter(ImageFilter.GaussianBlur(9)); S(np.asarray(i,float)/255,'yard',80)
if __name__=='__main__':
    a=sys.argv[1:] or list(J)
    if len(a)>1:
        import concurrent.futures as cf
        with cf.ProcessPoolExecutor(4) as e: list(e.map(os.system,[f'{sys.executable} {__file__} {x}' for x in a]))
    else: J[a[0]](); print(a[0])
