"""숲 소품: 울타리, 방울, 사당, 상자, 막대, 표식 일곱, 산 입구, 삼륜 트럭.  python props.py → assets/glb/props.glb"""
from pb import *
SEG=3.82
def sag(t,s): return -s*4*t*(1-t)
def bell(name,r,seg=12):
    b=PB(); p=[(0.001,-r)]+[(r*math.sin(a),-r*math.cos(a)) for a in np.linspace(.3,2.75,8)]+[(r*.2,r*1.0),(0.001,r*1.02)]; b.lathe((0,0,-r*1.25),p,'brass',seg,.75,0,None,3,1,1); b.lathe((0,0,-r*1.25),[(r*1.0,-r*.07),(r*1.09,-r*.05),(r*1.09,r*.05),(r*1.0,r*.07)],'brass',seg,.7)
    b.tube([(math.cos(a)*r*.22,0,-r*.12+math.sin(a)*r*.22) for a in np.linspace(-.4,3.54,6)],r*.07,'brass',5); b.box((0,0,-r*2.12),(r*1.5,r*.18,r*.4),'dark'); [b.lathe((sx*r*.75,0,-r*2.02),[(.001,-r*.2),(r*.2,0),(.001,r*.2)],'dark',6) for sx in(-1,1)]; return b.obj(name)
def fence(name,lod,v=0):
    b=PB(); W=SEG; b.jit=0
    # 기둥: 껍질을 벗긴 통나무, 안쪽으로 살짝 기울었다
    b.tube([(0.03*math.sin(z*3+v),-.05*z*(.6+v*.2),z) for z in([-.3,.05,.7,1.5,2.28] if lod==0 else [-.3,2.28])],[.105,.098,.09,.085,.075] if lod==0 else [.1,.08],'wood',[10,5][lod],[.45,.6,1,1,1] if lod==0 else 1,.7,1.0,True,1)
    R3=[.52,1.24,1.98]
    for i,h in enumerate(R3):
        n=[9,4][lod]; b.tube([(W*t,-.05*h*.8-.02+.03*math.sin(t*9+i*2+v),h+sag(t,.09+.03*i)) for t in np.linspace(0,1,n)],[.044,.040,.052][i],'rope',[8,4][lod],1,.6,.36)
        if lod==0: b.lathe((0,-.05*h*.8,h),[(.10,-.09),(.128,-.06),(.128,.06),(.10,.09)],'rope',10,.8,.4,None,2)
    for i,h in enumerate([.28,.78,1.0,1.5,1.74,2.2]):
        n=[7,3][lod]; f=lambda t:Vector((W*t,-.05*h-.075-.02*math.sin(t*7+i),h+sag(t,.05)+.02*math.sin(t*11+i*3+v))); b.tube([f(t) for t in np.linspace(0,1,n)],.0045 if lod==0 else .007,'rust',3,1,0,1,False,1)
        if lod==0:
            for t in np.linspace(.03,.97,15):
                p=f(t); a=RN.uniform(0,3)
                for k in(0,1.6): d=Vector((.25,math.cos(a+k),math.sin(a+k)))*.022; w=Vector((.004,0,0)); b._q([p-d-w,p-d+w,p+d+w,p+d-w],'rust',[(0,0),(.1,0),(.1,.1),(0,.1)],1,0,[(0,-1,.3)]*4)
    # 안쪽으로 휜 윗줄 받침
    b.beam((0,-.10,2.2),(0,-.52,2.44),.03,.03,'rust'); 
    for i,(y,h) in enumerate([(-.30,2.32),(-.50,2.43)]):
        f=lambda t:Vector((W*t,y+.03*math.sin(t*8+i),h+sag(t,.07))); b.tube([f(t) for t in np.linspace(0,1,[7,3][lod])],.005 if lod==0 else .007,'rust',3,1)
        if lod==0:
            for t in np.linspace(.03,.97,15): p=f(t); d=Vector((.2,RN.normal(),RN.normal())).normalized()*.024; w=Vector((.004,0,.002)); b._q([p-d-w,p-d+w,p+d+w,p+d-w],'rust',[(0,0),(.1,0),(.1,.1),(0,.1)],1,0,[(0,-1,.3)]*4)
    for i in range([8,4][lod]):
        k=[2,1,2,2,1,0,2,1][i]; t=(i+.5+RN.uniform(-.3,.3))/[8,4][lod]; h=R3[k]; b.shide((W*t,-.05*h*.8-.05,h+sag(t,.09+.03*k)-.03),RN.uniform(.2,.36),RN.normal(0,.5),'paper',RN.uniform(.07,.11),3 if lod==0 else 2)
    return b.obj(name)
def stick(name,L=.30):
    b=PB(); b.tube([(0,0,z) for z in(-L/2,-L*.1,L*.26)],[.0125,.0118,.0112],'cedar',8,[.8,1,1],0,.6,True); b.tube([(0,0,z) for z in(L*.26,L*.40,L*.5)],[.0114,.0112,.0104],'redtip',8,1,0,.3,True); return b.obj(name)
def crestq(b,c,s,t,yaw=0,ao=1): i,j=(t%4,t//4); b.quad(c,s,s,'print',TL(i,j),(0,0,yaw),ao)
BX=(.92,.70,.36)
def chest():
    """상자. 바닥 가운데가 원점, 앞면이 -Y. 안 바닥 높이 .05"""
    W,D,H=BX; t=.032; b=PB(); b.jit=.0012; b.box((0,0,.025),(W,D,.05),'wood',ao=(.4,.55))
    for y in(-1,1): [b.box((0,y*(D/2-t/2),.05+(H-.05)*(k+.5)/2),(W,t,(H-.05)/2-.004),'wood',ao=(.55 if k==0 else .8,1)) for k in(0,1)]
    for x in(-1,1): [b.box((x*(W/2-t/2),0,.05+(H-.05)*(k+.5)/2),(t,D-2*t,(H-.05)/2-.004),'wood',ao=(.55 if k==0 else .8,1)) for k in(0,1)]
    for x in(-1,1):
        for y in(-1,1): [b.box((x*(W/2-.03)+(0 if q else x*.034),y*(D/2-.03)+(y*.034 if q else 0),z),(.07,.006,.06) if q else (.006,.07,.06),'rust',ao=(.8,1)) for q in(0,1) for z in(.05,H-.045)]; 
    f=-D/2-.004
    crestq(b,(-.33,f,.235),.15,1); crestq(b,(-.165,f,.13),.13,3); crestq(b,(.02,f,.245),.14,4); crestq(b,(.17,f,.12),.13,2); crestq(b,(.325,f,.225),.165,6)
    for yaw,x,ts in((math.pi/2,W/2+.004,(5,0,3)),(-math.pi/2,-W/2-.004,(2,4,1))): [crestq(b,(x,y,z),.14,t2,yaw) for t2,y,z in zip(ts,(-.22,.0,.21),(.21,.14,.23))]
    [crestq(b,(x,D/2+.004,z),.14,t2,math.pi) for t2,x,z in((0,-.3,.2),(5,-.1,.15),(1,.12,.23),(3,.3,.13))]
    # 안쪽 천과 단지 받침
    b.quad((0,0,.056),W-2*t,D-2*t,'cloth',(0,0,1.1,.8),(-math.pi/2,0,0),.62); o=[b.obj('box')]
    l=PB(); l.jit=.0015; [l.box((-W/2+(k+.5)*W/3,0,.016),(W/3-.004,D+.03,.03),'wood',ao=(.7,1),moss=.35) for k in range(3)]; [l.box((x,0,.045),(.06,D+.02,.028),'wood',ao=(.8,1)) for x in(-.27,.27)]; o.append(l.obj('boxlid'))
    j=PB(); pr=[(.001,0),(.034,.002),(.05,.02),(.056,.05),(.05,.085),(.034,.104),(.03,.112),(.036,.122),(.033,.124),(.026,.114)]; j.lathe((0,0,0),pr,'glaze',14,.7,0,None,1,1,1); j.lathe((0,0,.118),[(.001,.022),(.03,.02),(.043,.006),(.04,-.012)],'paper',12); j.tube([(math.cos(a)*.033,math.sin(a)*.033,.112) for a in np.linspace(0,6.283,13)],.004,'rope',4,1,0,.2); o.append(j.obj('jar')); return o
def shrine():
    """사당. 원점은 shrineRect 한가운데(0,-34.4), 앞이 -Y(남쪽). 상자는 앞마루 y=-1.5 위에 놓인다"""
    b=PB(); b.jit=.006; g=np.random.default_rng(3)
    # 돌 기단
    for y0,y1,h in((-1.9,1.9,.16),(-1.8,1.8,.32)):
        x=-1.75 if h<.2 else -1.65; X=-x
        for yy in(y0,y1):
            q=x
            while q<X-.05: w=min(X-q,g.uniform(.45,.8)); b.box((q+w/2,yy-math.copysign(.18,yy),h-.12),(w-.015,.36,.26),'stone',(0,0,g.normal(0,.012)),(.45,.95),.8); q+=w
        for sx in(-1,1):
            q=y0+.36
            while q<y1-.4: w=min(y1-.36-q,g.uniform(.5,.9)); b.box((sx*(X-.18),q+w/2,h-.12),(.36,w-.015,.26),'stone',(0,0,g.normal(0,.012)),(.45,.95),.8); q+=w
    b.box((0,0,.27),(3.0,3.2,.09),'dirt',ao=(.6,.8),moss=.8)
    # 몸체(마루 .42, 벽 1.9)
    z0=.32; bx,by0,by1=1.12,-.55,1.55; 
    for x in(-bx,bx):
        for y in(by0,by1): b.box((x,y,z0+.98),(.13,.13,1.96),'beam',ao=(.45,.9)); b.box((x,y,z0+.02),(.24,.24,.1),'stone',ao=(.5,.9))
    for i in range(9): b.box((-bx+.12+i*(2*bx-.24)/8,(by0+by1)/2,z0+.16),((2*bx-.24)/8-.008,by1-by0,.035),'wood',ao=(.5,.7),grain=1)
    for i in range(7):
        z=z0+.25+i*.235; b.box((0,by1,z),(2*bx-.1,.03,.225),'wood',ao=(.5,.75)); [b.box((sx*bx,(by0+by1)/2,z),(.03,by1-by0-.1,.225),'wood',ao=(.45+.05*i,.6+.05*i),moss=.25,grain=1) for sx in(-1,1)]
    b.box((0,by0,z0+1.78),(2*bx+.3,.12,.16),'beam',ao=(.7,.9)); b.box((0,by1,z0+1.9),(2*bx+.3,.12,.14),'beam'); [b.box((sx*bx,(by0+by1)/2,z0+1.88),(.12,by1-by0+.4,.14),'beam',grain=1) for sx in(-1,1)]
    # 열린 문짝(한쪽은 떨어져 기댔다)
    for sx,rz,off in((-1,-1.95,(0,0)),(1,1.25,(.03,-.02))):
        M=Matrix.Rotation(rz,3,'Z'); hx=Vector((sx*(bx-.07),by0-.02,z0+.98)); tl=(0,0,rz) if sx<0 else (.05,.03,rz)
        for k in range(4): p=hx+M@Vector((-sx*(.13+k*.235),0,0)); b.box(p,(.228,.026,1.42),'wood',tl,(.55,.95))
        for z in(-.5,.5): p=hx+M@Vector((-sx*.48,-.025,z)); b.box(p,(.92,.03,.07),'beam',tl)
    # 안쪽: 제단과 깨진 거울
    b.box((0,1.15,z0+.5),(1.3,.5,.06),'beam',ao=(.35,.5)); b.box((0,1.3,z0+.33),(1.1,.1,.3),'wood',ao=(.3,.4)); b.lathe((0,1.32,z0+.80),[(.001,.0),(.16,.0),(.175,-.01),(.17,-.03),(.001,-.035)],'brass',18,.6,0,(math.radians(80),0,.15)); [b.lathe((sx*.42,1.18,z0+.53),[(.03,0),(.045,.05),(.03,.12),(.02,.16),(.035,.18)],'glaze',10,.5) for sx in(-1,1)]
    for sx in(-1,1): b.quad((sx*.62,1.53,z0+1.15),.15,.42,'print',TL(2,3),(0,0,0),.6)
    # 지붕: 널조각을 겹쳐 이은 맞배지붕, 이끼
    rx,ya,yb=1.72,-1.35,2.0; zr,ze=z0+2.95,z0+1.92; n=8
    for sx in(-1,1):
        an=math.atan2(zr-ze,rx); L=math.hypot(zr-ze,rx)
        for i in range(n):
            t=(i+.5)/n; q=ya
            while q<yb-.02:
                w=min(yb-q,g.uniform(.22,.42)); 
                if g.random()>.045: b.box((sx*rx*(1-t)*1.02,q+w/2,ze+(zr-ze)*t+.03+.012*(i%2)),(L/n*1.45,w-.01,.028),'wood',(g.normal(0,.02),sx*(an-.05)+g.normal(0,.02),g.normal(0,.02)),(.8,1),.95,1 if False else 0)
                q+=w
        b.box((sx*rx/2,(ya+yb)/2,(zr+ze)/2-.03),(L*.98,yb-ya-.1,.03),'wood',(0,sx*an,0),(.35,.5),0,1)
        for y in(ya+.05,yb-.05): b.beam((sx*(rx+.02),y,ze-.02),(0,y,zr+.02),.05,.13,'beam',(.8,1),.5)
    b.box((0,(ya+yb)/2,zr+.07),(.24,yb-ya+.12,.12),'beam',ao=(.8,1),moss=1,grain=1); [b.box((0,y,zr+.17),(.5,.09,.09),'beam',moss=.8) for y in(ya+.3,.35,yb-.3)]
    for y in(by1+.02,by0): b._q([Vector((-bx-.1,y,z0+1.9)),Vector((bx+.1,y,z0+1.9)),Vector((0,y,zr-.1))],'wood',[(0,0),(2.3,0),(1.1,1)],.55,0,[(0,-1 if y<0 else 1,0)]*3)
    # 앞 금줄과 종이
    f=lambda t:Vector((-1.35+2.7*t,by0-.62,z0+1.74+sag(t,.24))); b.tube([f(t) for t in np.linspace(0,1,17)],[.02+.045*math.sin(math.pi*t) for t in np.linspace(0,1,17)],'rope',9,1,.2,.36); [b.shide(f(t)+Vector((0,-.03,-.05)),.42,RN.normal(0,.15),'paper',.13,3) for t in(.16,.38,.62,.84)]
    for sx in(-1,1): b.box((sx*1.38,by0-.62,z0+.88),(.11,.11,1.9),'beam',ao=(.5,1),moss=.3); b.beam((sx*1.38,by0-.62,z0+1.78),(sx*1.38,by0+.2,z0+1.82),.08,.1,'beam')
    b.box((0,-1.5,z0+.10),(1.25,.95,.05),'wood',ao=(.7,1),moss=.4); [b.box((sx*.5,-1.5,z0+.05),(.1,.85,.1),'beam',ao=(.4,.6),grain=1) for sx in(-1,1)]
    return b.obj('shrine')
def lantern():
    b=PB(); b.lathe((0,0,-.15),[(.62,0),(.6,.2),(.48,.28),(.3,.34),(.25,.36)],'stone',6,.55,1,(0.03,.05,0),4,1,.9); b.lathe((0,0,.18),[(.22,0),(.17,.25),(.16,.75),(.2,.95),(.23,1.0)],'stone',10,.8,.5,(0.03,.05,0),2); b.lathe((.04,-.02,1.14),[(.22,0),(.42,.12),(.44,.2),(.36,.22)],'stone',6,.8,.9,(.03,.05,0),3)
    for k in range(6): a=k*1.0472; b.box((.05+math.cos(a)*.27,-.02+math.sin(a)*.27,1.52),(.12,.12,.36),'stone',(0,0,a),(.6,.8))
    b.box((.05,-.02,1.5),(.3,.3,.3),'dark'); b.lathe((.06,-.02,1.68),[(.62,0),(.66,.05),(.44,.2),(.22,.34),(.12,.42),(.14,.46),(.1,.6),(.001,.68)],'stone',6,.75,1.1,(.05,.07,.1),4,1,1); return b.obj('lm_lantern')
def jizo():
    b=PB()
    for i,(x,h,t) in enumerate([(-.62,.82,.05),(0,1.0,-.03),(.66,.76,.12)]):
        s=h; r=(t*.6,t,0); b.box((x,.05,.06),(.5,.45,.26),'stone',r,(.4,.8),1); c=(x,0,.18)
        b.lathe(c,[(.17*s,0),(.185*s,.2*s),(.175*s,.45*s),(.15*s,.58*s),(.09*s,.66*s),(.062*s,.69*s)],'stone',14,.6,.6,r,2,.82,1); b.lathe((x+t*.7*s,-t*.4,.18+.68*s),[(.05*s,0),(.105*s,.05*s),(.118*s,.12*s),(.108*s,.2*s),(.07*s,.26*s),(.001,.28*s)],'stone',14,.9,.5,r,1)
        # 바랜 붉은 턱받이, 합장한 손
        b.lathe((x+t*.55*s,-t*.3,.18+.40*s),[(.192*s,0),(.186*s,.1*s),(.13*s,.24*s),(.08*s,.27*s)],'bib',14,.8,0,r,1,.86,1); b.box((x+t*.4*s,-.165*s,.18+.44*s),(.05*s,.06*s,.13*s),'stone',(.35,t,0))
    for x in(-.35,.35): b.lathe((x,-.38,.02),[(.05,0),(.055,.07),(.045,.1),(.038,.1),(.04,.03),(.001,.03)],'glaze',10,.7)
    return b.obj('lm_jizo')
def well():
    b=PB(); g=np.random.default_rng(4)
    for j in range(4):
        n=13
        for k in range(n):
            if j==3 and k in(2,3,4,9): continue
            a=(k+.5*(j%2)+g.normal(0,.05))/n*6.283; r=1.0+g.normal(0,.02); b.jit=.018; b.box((math.cos(a)*r,math.sin(a)*r,.1+j*.215),(.46,.34,.21),'stone',(g.normal(0,.04),g.normal(0,.04),a+1.571),(.45+.12*j,.6+.12*j),.9)
    b.jit=.004; b.lathe((0,0,-.6),[(.80,1.3),(.8,0),(.001,0)],'dark',14,.3)
    for i in range(3): b.box((-.35+i*.36,.1+.05*i,.98),(.31,2.1,.04),'wood',(.02*i,.03,.12),(.8,1),.7,1)
    for sx in(-1,1): b.tube([(sx*1.18,0,-.2),(sx*1.16,.01,1.1),(sx*1.12,0,2.0)],[.075,.07,.06],'beam',8,[.5,1,1],.4,1)
    b.beam((-1.3,0,1.98),(1.25,0,1.86),.1,.1,'beam'); b.tube([(.2,0,1.9),(.2,.0,1.5),(.26,.02,1.05)],.014,'rope',5,1,0,.1); return b.obj('lm_well')
def fallen():
    b=PB(); g=np.random.default_rng(5); n=12; pts=[(-4.4+8.8*t,.35*math.sin(t*3),.42+.25*t+.1*math.sin(t*5)) for t in np.linspace(0,1,n)]; b.tube(pts,[.52,.5,.47,.45,.43,.42,.40,.38,.35,.33,.3,.26],'bark_s',14,[.7]*n,1.1,2,True,2)
    for k in range(13): a=k/13*6.28+g.normal(0,.15); L=g.uniform(.6,1.25); d=Vector((-.25,math.cos(a),math.sin(a))); p=Vector((-4.35,0,.42)); b.tube([p+d*.35,p+d*(.35+L*.5)+Vector((-.08,0,.05)),p+d*(.35+L)+Vector(g.normal(0,.16,3))],[.14,.08,.02],'root',6,[.8,.7,.7],.3,1.4)
    b.lathe((-4.42,0,.42),[(.001,.0),(.95,.04),(.9,.22),(.4,.3)],'dirt',12,.7,.3,(0,-1.571,0),2)
    for k in range(6): x=g.uniform(-1,4); a=g.uniform(.2,2.9); d=Vector((.4,math.cos(a),math.sin(a))); b.tube([Vector((x,.2,.55))+d*.3,Vector((x,.2,.55))+d*g.uniform(.8,1.7)],[.07,.025],'bark_s',6,1,.4,1)
    return b.obj('lm_fallen')
def gate():
    b=PB(); b.jit=.004
    for sx,l in((-1,.05),(1,-.09)): b.tube([(sx*1.55+l*z*.4,.02*z,z) for z in(-.3,.0,1.3,2.75)],[.17,.165,.15,.14],'beam',10,[.4,.55,1,1],.7,1)
    b.box((.06,.05,2.72),(4.3,.22,.2),'beam',(0,.055,0),(.8,1),1); b.box((.05,.05,2.86),(4.6,.3,.07),'wood',(0,.055,0),(.8,1),1); b.box((.0,.03,2.2),(3.5,.12,.16),'beam',(0,.03,0),(.8,1),.5)
    f=lambda t:Vector((-1.5+3.0*t,-.12,2.2+sag(t,.42))); b.tube([f(t) for t in np.linspace(0,.62,9)],.032,'rope',7,1,.3,.36); b.tube([f(.62),(.45,-.14,1.3),(.5,-.2,.5)],[.032,.028,.012],'rope',7,1,.3,.36); [b.shide(f(t)+Vector((0,-.03,-.03)),.34,RN.normal(0,.3),'paper',.11,3) for t in(.12,.3,.5)]
    b.box((1.0,.25,.05),(1.5,.3,.05),'wood',(.05,.1,.5),(.5,.8),.7); return b.obj('lm_gate')
def boulder():
    o=rock('lm_boulder',12,4,(3.05,2.7,2.5)); b=PB(); 
    import mathutils; bv=mathutils.bvhtree.BVHTree.FromObject(o,bpy.context.evaluated_depsgraph_get()); pts=[]
    for a in np.linspace(0,6.2832,41):
        d=Vector((math.cos(a),math.sin(a),0)); h=bv.ray_cast(d*6+Vector((0,0,1.0+.12*math.sin(a*2))),-d); p=(h[0] if h[0] else d*2.8+Vector((0,0,1))); pts.append(p+d*.05)
    pts=[(pts[max(0,i-1)]+pts[i]*2+pts[min(40,i+1)])/4 if 0<i<40 else pts[i] for i in range(41)]; b.tube(pts,.055,'rope',8,1,.3,.36)
    for i in range(0,40,4): p=pts[i]; b.shide(p+Vector((p.x,p.y,0)).normalized()*.06-Vector((0,0,.04)),.42,math.atan2(p.y,p.x)+1.571,'paper',.13,3)
    q=b.obj('rp'); select(o,q); bpy.ops.object.join(); return o
def kiln():
    """반쯤 무너진 숯가마: 돌과 흙으로 쌓은 돔"""
    b=PB(); g=np.random.default_rng(6); b.jit=.03
    for j in range(8):
        el=j/8*1.35; r=2.45*math.cos(el); z=1.75*math.sin(el); n=max(5,int(r*2*3.14/.5))
        for k in range(n):
            a=(k+.5*(j%2))/n*6.283; front=abs((a+1.571+3.1416)%6.283-3.1416)
            if front<.36 and j<4: continue
            if j>4 and math.cos(a-.6)>.1: continue
            b.box((math.cos(a)*r,math.sin(a)*r,z+.08),(.52,.4,.3),'stone',(g.normal(0,.08),-el*0+g.normal(0,.08),a+1.571),(.42+.07*j,.55+.07*j),.95)
    b.lathe((0,0,-.05),[(2.28,0),(2.2,.6),(1.8,1.15),(1.45,1.4)],'dirt',20,.35,.2,None,6); b.lathe((0,0,.02),[(2.3,0),(.001,.1)],'dark',16)
    b.box((0,-2.35,1.12),(1.5,.45,.24),'stone',(0,.04,0),(.6,.9),1); [b.box((sx*.72,-2.38,.5),(.3,.45,1.1),'stone',(0,sx*.04,0),(.45,.8),.8) for sx in(-1,1)]
    for k in range(9): a=g.uniform(-.6,1.6); r=g.uniform(1.0,3.1); b.box((math.cos(a)*r,math.sin(a)*r,.08),(.45,.34,.26),'stone',tuple(g.normal(0,.5,3)),(.45,.8),.8)
    for k in range(5): b.tube([(-2.9+k*.16,-1.6,.09+.08*(k%2)),(-2.9+k*.16,-.6,.1+.08*(k%2))],.075,'charcoal',7,.8,0,1,True)
    return b.obj('lm_kiln')
def bellpost():
    """숲 곳곳의 방울 걸이: 비스듬한 장대 셋과 늘어뜨린 줄. 방울은 게임이 따로 단다"""
    b=PB(); 
    for a in(0,2.1,4.2): b.tube([(math.cos(a)*.62,math.sin(a)*.62,-.1),(0,0,2.15),(-math.cos(a)*.12,-math.sin(a)*.12,2.5)],[.034,.03,.022],'wood',6,[.6,1,1],.4,1,True)
    b.lathe((0,0,2.1),[(.06,-.07),(.075,-.04),(.075,.04),(.06,.07)],'rope',8,1,0,None,1); b.tube([(0,0,2.1),(0,0,1.0)],.012,'rope',5,1,0,.12); [b.shide((0,0,z),.3,a,'paper',.1,3) for z,a in((1.95,.4),(1.5,2.0))]; return b.obj('bellpost')
def spot():
    """막대가 꽂힌 자리: 돌 몇 개와 흰 종이를 맨 나뭇가지"""
    b=PB(); g=np.random.default_rng(9); b.jit=.012
    for k in range(5): a=k*1.2566; b.box((math.cos(a)*.17,math.sin(a)*.17,.03),(.15,.12,.12),'stone',(g.normal(0,.2),g.normal(0,.2),a),(.45,.9),.6)
    b.jit=0; b.tube([(.05,.14,-.1),(.08,.17,.5),(.03,.2,.98)],[.012,.01,.006],'wood',5,1,0,1); b.shide((.03,.2,.95),.34,.2,'paper',.1,3); b.shide((.05,.19,.7),.3,2.0,'paper',.09,3); return b.obj('spot')
def treerope():
    """금줄 두른 나무: 반지름 1 기준으로 만들어 줄기에 맞춰 늘린다"""
    b=PB(); n=33; b.tube([(math.cos(a)*1.05,math.sin(a)*1.05,.05*math.sin(a*2+1)) for a in np.linspace(0,6.2832,n)],.105,'rope',8,1,0,.7,False,1); 
    for k in range(6): a=k*1.0472+.3; b.shide((math.cos(a)*1.17,math.sin(a)*1.17,-.06),.56,a+1.571,'paper',.2,3)
    b.tube([(1.0,-.5,.0),(1.12,-.56,-.25),(1.14,-.6,-.5)],[.08,.07,.03],'rope',7,1,0,.7); return b.obj('treerope')
def entrance():
    """산 입구: 나무 전봇대와 갓등, 양철 간판, 출입 금지 팻말, 돌계단"""
    o=[]; b=PB(); b.tube([(0,0,z) for z in(-.5,0,3,6.8)],[.16,.15,.135,.11],'beam',10,[.5,.7,1,1],.2,2); 
    for z,w in((6.4,1.7),(5.95,1.3)): b.box((0,0,z),(w,.1,.1),'beam'); [b.lathe((x*w/2*.85,0,z+.05),[(.02,0),(.045,.03),(.045,.08),(.02,.12)],'glaze',8) for x in(-1,-.45,.45,1)]
    b.tube([(0,-.1,3.7),(.0,-.5,4.05),(0,-.85,4.0)],.014,'rust',6); b.lathe((0,-.88,3.86),[(.03,.16),(.05,.12),(.24,.02),(.25,0),(.23,.012),(.04,.1)],'rust',14); b.lathe((0,-.88,3.9),[(.001,-.09),(.04,-.06),(.045,-.02),(.02,.03)],'bulb',10)
    b.quad((0,-.17,2.05),.42,.62,'print',TL(2,2),(0,0,0)); b.quad((0,-.155,2.05),.42,.62,'rust',None,(0,0,math.pi)); o.append(b.obj('pole'))
    b=PB(); b.jit=.004; [b.box((x,0,.65),(.08,.07,1.6),'beam',ao=(.4,1)) for x in(-.3,.3)]; [b.box((0,-.05,.72+k*.27),(.78,.03,.26),'wood',(0,.01*k,0)) for k in range(3)]; b.quad((0,-.069,1.0),.5,.78,'print',TL(3,2),(0,0,0)); o.append(b.obj('sign'))
    b=PB(); g=np.random.default_rng(2); b.jit=.015
    for i in range(5):
        q=-1.6
        while q<1.6: w=min(1.6-q,g.uniform(.5,.9)); b.box((q+w/2,i*.42,.02+i*.15),(w-.02,.44,.3),'stone',(0,0,g.normal(0,.03)),(.5,.95),.8); q+=w
    o.append(b.obj('steps')); return o
def chochin():
    """어른들이 든 종이 등"""
    b=PB(); n=11; b.lathe((0,0,-.36),[(.075+.055*math.sin(math.pi*t)+.004*(i%2),.30*t) for i,t in enumerate(np.linspace(0,1,n*2-1))],'lampshade',14,1); b.lathe((0,0,-.37),[(.05,0),(.08,0),(.08,.025),(.075,.03)],'dark',12); b.lathe((0,0,-.07),[(.075,0),(.08,.005),(.08,.03),(.05,.03)],'dark',12); b.tube([(-.06,0,-.04),(-.05,0,.03),(0,0,.07),(.05,0,.03),(.06,0,-.04)],.004,'rust',4); return b.obj('chochin')
def truck():
    """1960년대풍 삼륜 트럭(가상의 차). 널판 짐칸, 천 지붕, 뒤창 하나. 게임에서는 뒤에서 본다"""
    b=PB(); g=np.random.default_rng(38)
    def wheel(x,y,r=.33): b.lathe((x,y,r),[(.001,-.09),(r*.55,-.09),(r*.6,-.075),(r*.9,-.085),(r,-.05),(r,.05),(r*.9,.085),(r*.6,.075),(r*.55,.06),(.001,.05)],'tire',26,.7,0,(0,math.pi/2,0))
    wheel(-.70,-1.0); wheel(.70,-1.0); wheel(0,1.75,.30)
    for sx in(-1,1): b.beam((sx*.38,-1.8,.58),(sx*.38,.9,.58),.07,.12,'rust',(.3,.5)); b.tube([(sx*.70,-1.0+.44*math.cos(t),.33+.44*math.sin(t)) for t in np.linspace(.25,2.9,12)],.028,'dark',6,.8)
    b.beam((-.7,-1.0,.33),(.7,-1.0,.33),.07,.07,'rust',(.3,.5))
    for i in range(9): x=-.72+i*.18; b.box((x,-.76,.72+g.normal(0,.003)),(.172,2.24,.035),'wood',(0,0,g.normal(0,.002)),(.45,.85),0,1)
    # 널판 난간: 옆과 뒤, 앞은 높게
    def side(p,q,n,h0,hh,out):
        p,q=Vector(p),Vector(q); L=(q-p).length; d=(q-p).normalized(); yaw=math.atan2(d.y,d.x)
        for k in range(n): z=h0+(k+.5)*hh; c=(p+q)/2; b.box((c.x,c.y,z),(L+g.normal(0,.006),.026,hh-.014),'wood',(g.normal(0,.004),g.normal(0,.003),yaw),(.55+.12*k,.95),0,0,bev=.004)
        m=max(2,round(L/.72)+1)
        for i in range(m): c=p.lerp(q,(i+.0)/(m-1)*.94+.03)+Vector(out)*.028; b.box((c.x,c.y,h0+n*hh/2-.02),(.055,.022,n*hh+.09),'rust',(0,0,yaw),(.6,1)); [b.box((c.x+out[0]*.013,c.y+out[1]*.013,h0+(k+.5)*hh),(.02,.02,.02),'dark',(0,0,yaw)) for k in range(n)]
    side((-.82,-1.88,0),(-.82,.34,0),3,.74,.125,(-1,0,0)); side((.82,-1.88,0),(.82,.34,0),3,.74,.125,(1,0,0)); side((-.80,-1.89,0),(.80,-1.89,0),2,.74,.125,(0,-1,0)); side((-.80,.36,0),(.80,.36,0),5,.74,.125,(0,1,0))
    for sx in(-1,1): b.tube([(sx*.815,-1.92,1.06),(sx*.80,-1.95,.98),(sx*.72,-1.955,.90),(sx*.66,-1.94,.94)],.007,'rust',5); b.lathe((sx*.66,-1.925,.95),[(.018,0),(.018,.02),(.001,.022)],'rust',8,1,0,(math.pi/2,0,0))
    # 운전칸: 둥근 단면을 이어 만든다
    def ring(y,w,z0,z1,e=4.2,n=36,tw=1): 
        o=[]; 
        for i in range(n): t=2*math.pi*i/n; c,s_=math.cos(t),math.sin(t); x=abs(c)**(2/e)*(1 if c>=0 else -1); z=abs(s_)**(2/e)*(1 if s_>=0 else -1); k=(z+1)/2; o.append(Vector((x*w*(1+(tw-1)*k),y,z0+(z1-z0)*k)))
        return o
    def loft(rs,mat,ao=1,cap0=False):
        n=len(rs[0])
        for A,B in zip(rs,rs[1:]):
            for i in range(n): j=(i+1)%n; q=[A[j],A[i],B[i],B[j]]; ct=sum((v for v in A),Vector())/n; nn=[(v-Vector((ct.x,v.y,ct.z))).normalized() for v in q]; zz=[max(.35,min(1,(v.z-.5)/.6)) for v in q]; b._q(q,mat,[(v.x+v.z,v.y) for v in q],[ao*z for z in zz],0,nn)
        if cap0: A=rs[0]; c=sum(A,Vector())/n; [b._q([c,A[i],A[(i+1)%n],A[(i+1)%n]],mat,[(c.x,c.z),(A[i].x,A[i].z),(A[(i+1)%n].x,A[(i+1)%n].z),(A[(i+1)%n].x,A[(i+1)%n].z)],ao*.9,0,[Vector((0,-1,0))]*4) for i in range(n)]
    loft([ring(.46,.60,.60,1.13,5),ring(.48,.655,.56,1.15,5),ring(.9,.67,.52,1.17,5),ring(1.4,.60,.52,1.15,4),ring(1.75,.42,.56,1.08,3),ring(2.02,.22,.64,.98,2.5),ring(2.08,.02,.78,.84,2)],'paintg',1,True)
    loft([ring(.45,.57,1.08,1.76,4.5,tw=.90),ring(.475,.62,1.06,1.80,4.5,tw=.90),ring(.52,.635,1.06,1.815,4.5,tw=.90),ring(.95,.635,1.06,1.845,4.2,tw=.90),ring(1.30,.61,1.06,1.80,4,tw=.88),ring(1.42,.57,1.06,1.70,4,tw=.86)],'tarp',1,True)
    for y in(.62,.95,1.26): r=[Vector((v.x*1.012,v.y,1.06+(v.z-1.06)*1.012)) for v in ring(y,.637,1.06,1.835 if y<1.2 else 1.81,4.2,tw=.90)][1:18]; b.tube(r,.010,'tarp',5,.8)
    b.box((0,.437,1.47),(.62,.012,.26),'dark',bev=.02); b.box((0,.430,1.47),(.56,.012,.20),'glass'); b.quad((0,1.435,1.45),1.0,.36,'glass',None,(0,0,math.pi),1)
    b.lathe((0,2.09,.98),[(.10,0),(.115,.03),(.09,.055),(.001,.06)],'headlight',14,1,0,(-math.pi/2,0,0)); b.lathe((0,2.02,.98),[(.05,-.08),(.11,-.02),(.115,.06)],'paintg',14,1,0,(-math.pi/2,0,0)); b.lathe((0,1.78,.60),[(.37,-.06),(.40,.02),(.31,.13),(.001,.16)],'paintg',18,.8,0,None,1)
    # 뒤: 둥근 등 하나씩, 빈 번호판, 흙받이
    for sx in(-1,1): b.lathe((sx*.60,-1.90,.62),[(.038,-.01),(.042,.02),(.036,.032),(.001,.036)],'taillight',12,1,0,(math.pi/2,0,0)); b.box((sx*.70,-1.42,.36),(.24,.012,.30),'dark',(-.06,0,0),(.4,.7))
    b.box((0,-1.90,.60),(1.36,.05,.07),'rust'); b.box((.0,-1.93,.56),(.26,.008,.13),'paintw',(.05,0,0),(.6,.9),bev=.004)
    for y in(-.92,-.52): b.box((0,y,.785),(1.0,.09,.09),'wood',(0,0,.01),(.45,.8),0,0)
    # 상자를 묶은 새끼줄(상자는 게임이 얹는다: 가운데 (0,-.72), 폭 .86 깊이 .57 높이 .43)
    def tie(pts,r=.011): 
        o=[]; pts=[Vector(p) for p in pts]
        for p,q in zip(pts,pts[1:]): o+= [p.lerp(q,t)+Vector((0,0,-.012*math.sin(math.pi*t))) for t in np.linspace(0,1,6)[:-1]]
        b.tube(o+[pts[-1]],r,'rope',6,1,0,None,False,8)
    for y in(-.86,-.56): tie([(-.80,y-.03,1.08),(-.43,y,1.295),(.43,y+.01,1.295),(.80,y+.02,1.08)])
    tie([(-.12,-1.88,.98),(-.10,-1.03,1.29),(-.10,-.41,1.295),(-.08,.33,1.33)])
    # 짚과 접은 거적
    for i in range(90): x,y=g.uniform(-.74,.74),g.uniform(-1.82,.26); a=g.uniform(0,6.28); l=g.uniform(.06,.17); b.beam((x,y,.742+g.uniform(0,.012)),(x+l*math.cos(a),y+l*math.sin(a),.745+g.uniform(0,.03)),.004,.003,'straw',(.6,1))
    for k in range(4): b.box((.50+g.normal(0,.01),.08,.765+k*.032),(.50-k*.015,.40,.030),'straw',(g.normal(0,.02),g.normal(0,.02),g.normal(0,.05)),(.5,.95),bev=.01)
    return b.obj('truck')
def flash():
    """양철 손전등. 마디마다 따로 돌려 모서리를 살린다"""
    b=PB(); R=(math.pi/2,0,0); S=22
    def L(prof,m,ao=.95): b.lathe((0,0,0),prof,m,S,ao,0,R)
    L([(.001,-.098),(.013,-.098),(.017,-.094)],'steel'); L([(.0185,-.094),(.0195,-.090),(.0195,-.074),(.0185,-.072)],'steel')
    L([(.0175,-.072),(.0178,.040)],'dark'); [L([(.0178,y),(.0190,y+.0015),(.0190,y+.0035),(.0178,y+.005)],'dark',1) for y in(-.062,-.050,-.038,-.026,-.014)]
    L([(.0185,.034),(.0198,.036),(.0198,.044),(.0185,.046)],'steel'); L([(.0185,.046),(.0205,.058),(.0285,.080),(.0315,.090)],'steel'); L([(.0315,.090),(.0345,.092),(.0345,.112),(.0330,.114),(.0305,.113)],'steel'); [L([(.0345,y),(.0353,y+.001),(.0353,y+.002),(.0345,y+.003)],'steel') for y in(.096,.101,.106)]
    b.lathe((0,-.108,0),[(.0305,0),(.018,.002),(.001,.003)],'lens',S,1,0,R); b.box((0,-.012,.0195),(.010,.034,.004),'steel'); b.box((0,-.018,.0225),(.007,.010,.004),'dark'); return b.obj('flashlight')
def geta():
    """게다 한 켤레. 하나는 조금 비뚤게"""
    b=PB(); 
    for sx,r,dy in((-.062,.05,0),(.066,-.16,.022)):
        c,q=math.cos(r),math.sin(r); W=lambda x,y,z,c=c,q=q,sx=sx,dy=dy:(sx+x*c-y*q,dy+x*q+y*c,z)
        for k,y in enumerate(np.linspace(-.098,.098,8)[:-1]): w=.088-.010*abs((k-3)/3)**3; b.box(W(0,y+.014,.046),(w,.0285,.018),'wood',None,(0,0,r),.95)
        for y in(-.045,.052): b.box(W(0,y,.020),(.082,.018,.036),'wood',None,(0,0,r),.75)
        for t in(-1,1): b.tube([W(0,-.062,.055),W(t*.012,-.045,.074),W(t*.030,-.005,.082),W(t*.038,.038,.070),W(t*.036,.052,.053)],[.0045,.0065,.0075,.0065,.005],'cloth',7)
    return b.obj('geta')
def litter():
    b=PB(); b.quad((0,0,.012),1,1,'litter',(0,0,1,1),(-math.pi/2,0,0),1); return b.obj('litter0')
if __name__=='__main__':
    reset(); o=[bell('bell_s',.032,10),bell('bell_m',.05,12),bell('bell_b',.085,14),fence('fence0_l0',0,0),fence('fence1_l0',0,1),fence('fence0_l1',1,0),stick('stick'),*chest(),shrine(),lantern(),jizo(),well(),fallen(),gate(),boulder(),kiln(),bellpost(),spot(),treerope(),*entrance(),chochin(),truck(),flash(),geta()]
    print({x.name:sum(len(p.vertices)-2 for p in x.data.polygons) for x in o}); bpy.ops.wm.save_as_mainfile(filepath=OUT+'/props.blend'); select(*o)
    with hush(): bpy.ops.export_scene.gltf(filepath=OUT+'/props_raw.glb',use_selection=True,export_format='GLB',export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_apply=False,export_yup=True,export_image_format='NONE')
