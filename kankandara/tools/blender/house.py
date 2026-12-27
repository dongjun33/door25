"""할머니 집. data/house.json의 벽/가구 자리에 맞춰 짓고 늦은 오후 빛을 구워 넣는다.
python house.py build → house.blend / house.glb,  python house.py bake [크기] [표본] → assets/tex/house_lm.webp"""
from pb import *; import ph
HJ=json.load(open(os.path.join(H,'../../data/house.json')))
S.update({'glassd':(1,1)})
def P3(x,y,z): return Vector((x,-z,y))   # 게임 좌표(x, 높이, z) → Blender
class HB(PB):
    """게임 좌표로 상자를 놓는다: (x0,y0,z0)-(x1,y1,z1), y가 높이"""
    def bx(s,x0,y0,z0,x1,y1,z1,mat,**k): s.box(((x0+x1)/2,-(z0+z1)/2,(y0+y1)/2),(x1-x0,z1-z0,y1-y0),mat,**k)
CH=2.36
def structure():
    b=HB()
    # 다다미
    def mats(x0,z0,x1,z1,nx,nz,alt):
        w=(x1-x0)/nx; d=(z1-z0)/nz
        for i in range(nx):
            for j in range(nz):
                X,Z=x0+i*w,z0+j*d; lng=0 if w>d else 1; b.bx(X+.004,-.05,Z+.004,X+w-.004,0,Z+d-.004,'tatami',grain=1 if lng==0 else 0,skip='dlrfb')
                if lng==0: [b.bx(X+.004,-.05,q,X+w-.004,.0015,q+.032,'heri',skip='d') for q in(Z+.004,Z+d-.036)]
                else: [b.bx(q,-.05,Z+.004,q+.032,.0015,Z+d-.004,'heri',skip='d') for q in(X+.004,X+w-.036)]
    mats(-2.7,-2.25,2.7,2.25,3,5,0); mats(-2.7,-6.3,2.7,-2.25,6,2,0); mats(-6.3,-2.25,-2.7,2.25,4,2.5.__int__(),0)
    for i in range(12): b.bx(2.7+i*.1167,-.04,-6.3,2.7+(i+1)*.1167-.003,.0,2.25,'floor',grain=1,skip='dfb')
    b.bx(-2.7,-.40,2.25,2.7,-.32,5.4,'dirt',skip='dlrfb'); b.bx(-2.7,-.34,2.2,2.7,.0,2.30,'pillar'); b.bx(-.8,-.32,2.45,.8,-.12,2.95,'stone',ao=(.6,1))
    # 기둥
    def post(x,z,h=CH+.05,y=-.05,w=.12): b.bx(x-w/2,y,z-w/2,x+w/2,h,z+w/2,'pillar',grain=2)
    for x,z in[(-2.7,-2.25),(2.7,-2.25),(-2.7,2.25),(2.7,2.25),(-.83,-2.25),(.83,-2.25),(-1.73,2.25),(1.73,2.25),(-2.7,-.68),(-2.7,.68),(2.7,-.68),(2.7,.68),(-2.7,-6.3),(2.7,-6.3),(0,-6.3),(-6.3,-2.25),(-6.3,2.25),(-6.3,0),(-4.5,-2.25),(-4.5,2.25),(4.1,-6.3),(4.1,-3.9),(4.1,-1.7),(4.1,.3),(4.1,2.25),(2.7,-3.9),(-2.7,-4.3),(2.7,-5.1)]: post(x,z)
    for x,z in[(-2.7,5.4),(2.7,5.4),(-.95,5.4),(.95,5.4),(-2.7,3.8),(2.7,3.8)]: post(x,z,3.1,-.34,.15)
    # 벽: 흙벽 + 인방 + 위 흙벽
    T=.035
    def wall(x0,z0,x1,z1,y0=0,y1=CH,mat='wall'):
        if abs(x1-x0)>abs(z1-z0): b.bx(x0,y0,z0-T,x1,y1,z0+T,mat,grain=0)
        else: b.bx(x0-T,y0,z0,x0+T,y1,z1,mat,grain=1)
    def lint(x0,z0,x1,z1,y=1.80,h=.10,w=.05):
        if abs(x1-x0)>abs(z1-z0): b.bx(x0,y,z0-w,x1,y+h,z0+w,'pillar',grain=0)
        else: b.bx(x0-w,y,z0,x0+w,y+h,z1,'pillar',grain=1)
    for a in[(-2.7,2.25,-1.73,2.25),(1.73,2.25,2.7,2.25),(-2.7,-2.25,-.83,-2.25),(.83,-2.25,2.7,-2.25),(-2.7,-2.25,-2.7,-.68),(-2.7,.68,-2.7,2.25),(2.7,-2.25,2.7,-.68),(2.7,.68,2.7,2.25),(-2.7,-6.3,2.7,-6.3),(2.7,-6.3,2.7,-2.25),(-6.3,-2.25,-2.7,-2.25),(-6.3,2.25,-2.7,2.25),(2.7,2.25,4.1,2.25)]: wall(*a); lint(*a); lint(*a,y=0,h=.07,w=.045)
    for a in[(-1.73,2.25,1.73,2.25),(-.83,-2.25,.83,-2.25),(-2.7,-.68,-2.7,.68),(2.7,-.68,2.7,.68)]: wall(*a,1.86,CH); lint(*a,h=.12,w=.065); lint(*a,y=-.03,h=.035,w=.06)
    # 천장: 널과 살대
    for x0,z0,x1,z1 in[(-2.7,-2.25,2.7,2.25),(-2.7,-6.3,2.7,-2.25),(-6.3,-2.25,-2.7,2.25),(2.7,-6.3,4.1,2.25)]:
        n=max(1,round((x1-x0)/.45)); w=(x1-x0)/n; [b.bx(x0+i*w+.002,CH,z0,x0+(i+1)*w-.002,CH+.02,z1,'cedar',grain=1,skip='u') for i in range(n)]
        m=round((z1-z0)/.45); [b.bx(x0,CH-.03,z0+j*(z1-z0)/m-.014,x1,CH,z0+j*(z1-z0)/m+.014,'pillar',grain=0,skip='u') for j in range(1,m)]
    # 토방 위 지붕 밑, 들보
    b.bx(-2.75,3.02,2.2,2.75,3.06,5.45,'cedar',skip='u'); [b.tube([P3(x,2.72+.05*math.sin(x),2.2),P3(x+.05,2.68,3.8),P3(x,2.74,5.45)],[.10,.115,.10],'pillar',8) for x in(-1.5,.1,1.6)]; b.tube([P3(-2.75,2.5,3.8),P3(0,2.44,3.83),P3(2.75,2.5,3.8)],[.13,.14,.13],'pillar',9); wall(-2.7,2.25,2.7,2.25,CH,3.05)
    for a in[(-2.7,2.25,-2.7,5.4),(2.7,2.25,2.7,5.4)]: wall(*a,-.32,3.05); lint(*a)
    wall(-2.7,5.4,-.95,5.4,-.32,3.05); wall(.95,5.4,2.7,5.4,-.32,3.05); wall(-.95,5.4,.95,5.4,1.72,3.05); lint(-2.7,5.4,2.7,5.4,1.66,.12,.08)
    # 살창(남쪽, 들창)
    # 장지문
    def shoji(o,a,L,y0,y1,nx,ny,koshi=.0,mat='shoji'):
        """o 시작점(x,z), a 방향(1,0)/(0,1)"""
        def r(u0,v0,u1,v1,t,m): 
            if a[0]: b.bx(o[0]+u0,v0,o[1]-t,o[0]+u1,v1,o[1]+t,m,grain=0 if u1-u0>v1-v0 else 2)
            else: b.bx(o[0]-t,v0,o[1]+u0,o[0]+t,v1,o[1]+u1,m,grain=1 if u1-u0>v1-v0 else 2)
        f=.032; r(0,y0,f,y1,.015,'cedar'); r(L-f,y0,L,y1,.015,'cedar'); r(f,y0,L-f,y0+f*1.4,.015,'cedar'); r(f,y1-f,L-f,y1,.015,'cedar'); yb=y0+f*1.4+koshi
        if koshi: r(f,y0+f*1.4,L-f,yb,.007,'cedar'); r(f,yb-.02,L-f,yb,.014,'cedar')
        r(f,yb,L-f,y1-f,.002,mat); [r(f+(L-2*f)*i/nx-.005,yb,f+(L-2*f)*i/nx+.005,y1-f,.009,'cedar') for i in range(1,nx)]; [r(f,yb+(y1-f-yb)*j/ny-.005,L-f,yb+(y1-f-yb)*j/ny+.005,.009,'cedar') for j in range(1,ny)]
    # 서쪽 방(병상): 서창 두 짝(하나는 조금 열림), 안방 서창, 마루 동쪽 유리문
    wall(-6.3,-2.25,-6.3,-1.5); wall(-6.3,1.4,-6.3,2.25); wall(-6.3,-1.5,-6.3,1.4,0,.62); wall(-6.3,-1.5,-6.3,1.4,1.82,CH); lint(-6.3,-2.25,-6.3,2.25); lint(-6.3,-1.5,-6.3,1.4,.60,.05,.07); shoji((-6.29,-1.5),(0,1),.98,.65,1.8,3,4); shoji((-6.26,-.62),(0,1),.98,.65,1.8,3,4); shoji((-6.29,.74),(0,1),.66,.65,1.8,2,4)
    wall(-2.7,-2.25,-2.7,-2.9); wall(-2.7,-5.6,-2.7,-6.3); wall(-2.7,-5.6,-2.7,-2.9,0,.8); wall(-2.7,-5.6,-2.7,-2.9,1.82,CH); lint(-2.7,-6.3,-2.7,-2.25); lint(-2.7,-5.6,-2.7,-2.9,.78,.05,.07); shoji((-2.69,-5.6),(0,1),.92,.83,1.8,3,4); shoji((-2.66,-4.78),(0,1),.92,.83,1.8,3,4); shoji((-2.69,-3.72),(0,1),.82,.83,1.8,3,4)
    wall(4.1,-6.3,4.1,-3.9); wall(4.1,-3.9,4.1,2.25,1.82,CH); lint(4.1,-6.3,4.1,2.25); lint(4.1,-3.9,4.1,2.25,-.02,.04,.07)
    for z0,L in((-3.84,1.06),(-2.78,1.02),(-1.64,.96),(-.7,.94),(.36,.92),(1.3,.90)): shoji((4.1,z0),(0,1),L,.02,1.8,3,5,.42,'glassd' if z0 in(-1.64,-.7) else 'shoji')
    # 전화 칸 미닫이(반 뼘 열려 있다)
    wall(2.7,-3.9,4.1,-3.9,1.86,CH); lint(2.7,-3.9,4.1,-3.9,1.80,.12,.06)
    def fusuma(x0,z0,x1,z1,pat='fusuma',y1=1.8):
        if x1-x0>abs(z1-z0): b.bx(x0+.02,.02,z0-.012,x1-.02,y1-.02,z0+.012,pat,grain=2); [b.bx(q,.0,z0-.016,q+.022,y1,z0+.016,'laq',grain=2) for q in(x0,x1-.022)]; [b.bx(x0,q,z0-.016,x1,q+.022,z0+.016,'laq') for q in(0,y1-.022)]; [b.lathe(P3(x0+.09,.86,z0+sg*.013),[(.03,0),(.026,.006),(.001,.003)],'brass',12,1,0,(math.pi/2*(1 if sg>0 else -1),0,0)) for sg in(-1,1)]
        else: b.bx(x0-.012,.02,z0+.02,x0+.012,y1-.02,z1-.02,pat,grain=2); [b.bx(x0-.016,.0,q,x0+.016,y1,q+.022,'laq',grain=2) for q in(z0,z1-.022)]; [b.bx(x0-.016,q,z0,x0+.016,q+.022,z1,'laq',grain=1) for q in(0,y1-.022)]
    fusuma(2.78,-3.92,3.52,-3.92); fusuma(3.62,-3.88,4.06,-3.88)
    fusuma(-1.62,-2.21,-.83,-2.21); fusuma(.83,-2.21,1.62,-2.21); fusuma(-2.66,-1.36,-2.66,-.68); fusuma(-2.66,.68,-2.66,1.36); fusuma(2.66,.68,2.66,1.36,'fusuma')
    # 앞문: 살 미닫이 두 짝, 왼쪽이 열려 있다
    for x0 in(-.05,): 
        for i in range(9): b.bx(x0+.03+i*.107,-.28,5.385,x0+.045+i*.107,1.62,5.41,'cedar',grain=2)
        b.bx(x0,-.30,5.375,x0+.95,.12,5.42,'cedar',grain=0); [b.bx(x0,y,5.375,x0+.95,y+.045,5.42,'cedar') for y in(.5,1.05,1.60)]; b.bx(x0+.02,.14,5.40,x0+.93,1.62,5.404,'glassd')
    y=HB(); y.quad(P3(0,1.4,8.2),9,5,'yard',(0,0,1,1),(0,0,0),1); y.quad(P3(7.4,1.4,-1),11,5,'yard',(0,0,1,1),(0,0,-math.pi/2),1); y.quad(P3(-9.6,1.4,-1.5),14,5,'yard',(0,0,1,1),(0,0,math.pi/2),1); y.bx(-3,-.42,5.45,3,-.36,8.3,'dirt',skip='d'); y.bx(4.15,-.42,-7,7.4,-.36,3,'dirt',skip='d'); y.obj('yard',False)
    b.bx(-6.3,-.09,-6.3,4.1,-.052,2.2,'heri',skip='dlrfb')
    return b.obj('h_struct',False)
def furniture():
    o=[]; b=HB()
    # 밥상(둥근 상)과 방석
    b.lathe(P3(0,0,0),[(.001,.33),(.44,.33),(.455,.322),(.455,.305),(.42,.30),(.001,.30)],'laq',28,1,0,None,1); [b.tube([P3(math.cos(a)*.31,.30,math.sin(a)*.31),P3(math.cos(a)*.35,0,math.sin(a)*.35)],[.03,.022],'laq',6) for a in(.8,2.37,3.94,5.51)]
    for x,z,r in((0,-.88,0),(-.95,.25,.1),(.95,.35,-.15),(.1,1.0,.05)): b.box(P3(x,.03,z),(.55,.55,.05),'zabu',(0,0,r),(.7,1),0,None,'',.9)
    # TV 받침, 시계, 라디오장, 도시락 선반
    b.bx(-2.63,0,-2.18,-1.87,.52,-1.52,'laq'); b.bx(-2.58,.06,-1.525,-1.92,.46,-1.51,'cedar'); b.bx(2.12,0,1.47,2.63,.62,2.13,'cedar'); b.bx(2.10,.62,1.45,2.65,.645,2.15,'laq'); [b.bx(2.115,y,1.5,2.125,y+.24,2.1,'cedar',grain=1) for y in(.06,.33)]; [b.lathe(P3(2.11,y+.12,1.8),[(.014,0),(.012,.02),(.001,.022)],'rust',8,1,0,(0,-math.pi/2,0)) for y in(.06,.33)]
    b.bx(2.22,.0,-4.28,2.64,.04,-3.22,'cedar',grain=1); [b.bx(2.22,y,-4.28,2.64,y+.025,-3.22,'cedar',grain=1) for y in(.3,.6)]; [b.bx(2.22,0,z,2.64,.95,z+.025,'cedar',grain=2) for z in(-4.28,-3.245)]; b.bx(2.22,.93,-4.28,2.64,.955,-3.22,'cedar',grain=1)
    for i,(z,w,h) in enumerate(((-4.1,.1,.16),(-3.93,.13,.1),(-3.45,.12,.2))): b.lathe(P3(2.42,.325,z),[(w*.6,0),(w,h*.4),(w*.8,h*.9),(w*.5,h)],'glaze',12,.8)
    b.bx(2.28,.625,-3.86,2.58,.76,-3.62,'laqr',grain=1); b.bx(2.27,.76,-3.87,2.59,.785,-3.61,'laqr',grain=1); b.quad(P3(2.265,.70,-3.74),.12,.12,'print',TL(3,1),(0,0,-math.pi/2)); [b.lathe(P3(2.42,.96,z),[(.05,0),(.07,.05),(.075,.055),(.066,.052),(.045,.01),(.001,.01)],'celadon',12) for z in(-4.05,-3.9,-3.6,-3.4)]
    # 라디오
    b.bx(2.22,.645,1.55,2.52,.86,2.02,'laqr',grain=1); b.bx(2.212,.68,1.58,2.222,.83,1.82,'speaker'); b.bx(2.212,.74,1.85,2.222,.83,1.99,'dial'); [b.lathe(P3(2.215,.70,z),[(.018,0),(.017,.022),(.001,.022)],'dark',10,1,0,(0,-math.pi/2,0)) for z in(1.87,1.97)]
    # 장롱: 삼단, 검은 쇠장식, 새하얀 문양
    x0,x1,z0,z1=-2.18,-.32,-6.23,-5.74; b.bx(x0,0,z0,x1,1.52,z1,'tansu',grain=0); b.bx(x0-.03,1.52,z0,x1+.03,1.56,z1+.03,'tansu',grain=0); b.bx(x0-.01,0,z0,x1+.01,.07,z1+.012,'tansu',grain=0)
    rows=[(.10,.44),(.47,.81),(1.12,1.49)]; w=x1-x0
    for y0,y1 in rows:
        for k in range(2):
            a=x0+.03+k*(w/2-.0); c=a+w/2-.06; b.bx(a,y0,z1,c,y1,z1+.018,'tansu',grain=0); mx=(a+c)/2; my=(y0+y1)/2
            for ex,ey in((a,y0),(c,y0),(a,y1),(c,y1)): b.bx(min(ex,ex+(.07 if ex==a else -.07)),min(ey,ey+(.05 if ey==y0 else -.05)),z1+.018,max(ex,ex+(.07 if ex==a else -.07)),max(ey,ey+(.05 if ey==y0 else -.05)),z1+.021,'iron')
            for q in(-.24,.24): b.lathe(P3(mx+q,my+.03,z1+.02),[(.035,0),(.03,.008),(.012,.012),(.001,.02)],'iron',10,1,0,(math.pi/2,0,0)); b.tube([P3(mx+q-.055,my+.03,z1+.03),P3(mx+q-.05,my-.03,z1+.04),P3(mx+q,my-.045,z1+.045),P3(mx+q+.05,my-.03,z1+.04),P3(mx+q+.055,my+.03,z1+.03)],.007,'iron',5)
            b.lathe(P3(mx,my+.03,z1+.02),[(.05,0),(.047,.006),(.001,.01)],'iron',12,1,0,(math.pi/2,0,0))
    b.bx(x0+.03,.84,z1,x1-.03,1.09,z1+.02,'tansu',grain=0); b.quad(P3(-1.25,.965,z1+.024),.235,.235,'print',TL(2,1),(0,0,0)); [b.bx(q,.84,z1+.02,q+.03,1.09,z1+.024,'iron') for q in(x0+.03,x1-.06)]
    b.bx(-1.9,1.56,-6.15,-1.2,1.78,-5.82,'cedar'); b.bx(-1.05,1.56,-6.12,-.55,1.70,-5.85,'paperbox'); 
    # 불단: 위패, 물그릇 여섯, 촛대
    b.bx(.87,0,-6.23,2.23,.72,-5.75,'laq'); b.bx(.95,.72,-6.23,2.15,1.72,-6.18,'laq'); [b.bx(q,.72,-6.23,q+.05,1.72,-5.86,'laq') for q in(.95,2.10)]; b.bx(.93,1.70,-6.24,2.17,1.78,-5.82,'laq'); b.bx(.90,1.78,-6.24,2.20,1.82,-5.80,'laq'); b.bx(1.05,.9,-6.2,2.05,.93,-5.98,'laqr'); b.bx(1.05,.93,-6.21,2.05,1.62,-6.19,'gold')
    for q,h in((1.38,.24),(1.55,.30),(1.72,.24)): b.bx(q-.045,.93,-6.12,q+.045,.96,-6.05,'laq'); b.bx(q-.032,.96,-6.095,q+.032,.93+h,-6.075,'laq'); b.bx(q-.02,.985,-6.074,q+.02,.91+h,-6.073,'gold')
    for i in range(6): b.lathe(P3(1.18+i*.148,.72,-5.86),[(.022,0),(.034,.03),(.036,.045),(.032,.044),(.024,.012),(.001,.036)],'celadon',12)
    # 석유램프와 상, 개어 둔 이불, 이부자리
    b.bx(-6.18,0,1.52,-5.42,.30,2.18,'cedar'); b.bx(-6.2,.30,1.5,-5.4,.325,2.2,'laq'); c=P3(-5.8,.325,1.85); b.lathe(c,[(.07,0),(.075,.01),(.03,.03),(.025,.05),(.07,.08),(.078,.12),(.05,.16),(.03,.17)],'brass',16); b.lathe(c,[(.032,.17),(.052,.22),(.05,.26),(.03,.34),(.026,.42)],'glassl',14)
    for i in range(3): b.box(P3(-3.35,.09+i*.15,-1.75),(1.0,.62,.15),['futon','futonb','futon'][i],(0,0,.03*i),(.7,1),0,0,'',.96)
    b.bx(-5.58,.0,-1.22,-4.42,.09,1.05,'futon'); 
    # 이불: 가운데가 사람만큼 솟는다
    n,m=14,20; V=[];U=[];C=[]
    for i in range(m+1):
        for j in range(n+1): u=j/n; v=i/m; x=-5.62+1.24*u; z=-.52+1.62*v; h=.11+.17*math.exp(-((u-.5)/.23)**2)*(1-.35*v)*(1 if v>.04 else .7)+.012*math.sin(u*17+v*9)+.01*math.sin(v*21+u*4); h=max(.02,h-(.10 if j in(0,n) else 0)); V.append(P3(x,h,z)); U.append((u*1.3,v*1.7)); C.append((1,0,0))
    b.add(V,[(i*(n+1)+j,(i+1)*(n+1)+j,(i+1)*(n+1)+j+1,i*(n+1)+j+1) for i in range(m) for j in range(n)],U,C,'futonb'); b.box(P3(-5.0,.13,-.95),(.46,.27,.10),'cloth',(0,0,0),(.8,1),0,None,'',.8)
    b.lathe(P3(-4.05,0,-.7),[(.15,.0),(.17,.05),(.185,.11),(.175,.105),(.15,.02),(.001,.02)],'steel',18); b.box(P3(-4.05,.085,-.7),(.16,.1,.02),'cloth',(.1,.2,.4))
    # 부뚜막, 물독, 낫, 짚더미와 새끼줄
    b.bx(-2.63,-.32,3.32,-1.57,.30,4.68,'wall',grain=0); [b.lathe(P3(-2.1,.30,z),[(.25,0),(.26,.02),(.21,.025),(.2,-.02)],'iron',16) for z in(3.68,4.32)]; b.lathe(P3(-2.1,.31,3.68),[(.21,.0),(.24,.10),(.25,.105),(.24,.12),(.05,.16),(.04,.20),(.001,.205)],'iron',18); b.bx(-1.572,-.26,3.52,-1.565,-.02,3.84,'dark'); b.bx(-1.572,-.26,4.16,-1.565,-.02,4.48,'dark')
    b.lathe(P3(-2.25,-.32,5.05),[(.18,0),(.27,.2),(.29,.4),(.24,.6),(.25,.64),(.22,.64),(.2,.5)],'glaze',18,.7); b.lathe(P3(-2.25,-.32,5.05),[(.27,.645),(.27,.67),(.001,.67)],'cedar',18)
    g=np.random.default_rng(3)
    for i in range(34): x,z=g.uniform(1.85,2.55),g.uniform(4.4,5.2); a=g.uniform(-.4,.4); b.tube([P3(x-math.cos(a)*.35,-.28+i*.009,z-math.sin(a)*.35),P3(x,-.27+i*.0092,z),P3(x+math.cos(a)*.35,-.28+i*.009,z+math.sin(a)*.35)],.024,'rope',5,1,0,.5)
    for k in range(4): n=22; b.tube([P3(2.2+math.cos(t)*(.27-.012*k),.09+k*.05+.008*math.sin(t*3),4.8+math.sin(t)*(.27-.01*k)) for t in np.linspace(0,6.283,n)],.027,'rope',6,1,0,.2)
    b.tube([P3(-1.35,1.42,5.31),P3(-1.2,1.28,5.31),P3(-1.02,1.1,5.31)],.014,'cedar',6); b.tube([P3(-1.35+.0*t,1.42,5.31)+Vector((.30*math.sin(t*1.9)-.0,0,.16*(1-math.cos(t*1.9)))) for t in np.linspace(0,1,8)],[.004,.018,.022,.022,.02,.016,.01,.002],'steel',4)
    b.bx(.99,1.1,5.32,1.7,1.13,5.40,'cedar'); [b.box(P3(x,1.02,5.33),(.03,.02,.14),'cedar') for x in(1.1,1.35,1.6)]; b.box(P3(1.35,.78,5.30),(.42,.05,.52),'strawc',(.05,0,.02)); b.quad(P3(1.75,1.52,5.33),.001,.001,'paper')
    # 달력, 사진틀 셋, 부적, 전등
    b.quad(P3(1.4,1.52,-2.205),.40,.42,'print',TL(0,2)); b.bx(1.19,1.72,-2.215,1.61,1.745,-2.195,'laq')
    for z,s in((-4.2,.30),): b.bx(-2.66,1.86,z-s/2-.02,-2.635,1.86+s+.04,z+s/2+.02,'laq'); b.quad(P3(-2.632,1.86+.02+s/2,z),s,s,'print',TL(1,2),(0,0,math.pi/2))
    b.bx(-2.655,1.52,-6.06,-2.635,1.86,-5.72,'laq'); b.quad(P3(-2.632,1.69,-5.89),.28,.28,'print',TL(1,2),(0,0,math.pi/2)); b.quad(P3(0,2.1,-2.19),.12,.24,'print',TL(2,3)); b.quad(P3(0,2.08,2.16),.12,.24,'print',TL(2,3),(0,0,math.pi)); b.quad(P3(2.63,1.55,1.8),.12,.24,'print',TL(2,3),(0,0,-math.pi/2))
    for x,y,z in((0,1.78,0),(0,1.78,-4.2),(-4.6,1.78,.2)): b.tube([P3(x,CH,z),P3(x,y+.12,z)],.004,'dark',4); b.lathe(P3(x,y,z),[(.17,0),(.165,.02),(.05,.09),(.03,.13)],'celadon',18); b.lathe(P3(x,y+.0,z),[(.001,-.01),(.03,.02),(.034,.05),(.015,.09)],'bulb',10)
    # 전화
    b.bx(3.2,0,-4.95,3.6,.72,-4.6,'cedar'); b.bx(3.18,.72,-4.97,3.62,.745,-4.58,'laq'); o.append(b.obj('h_furn')); 
    p=PB(); p.box((0,0,.045),(.17,.19,.09),'phone',None,(.8,1),0,None,'',.78); p.lathe((0,-.045,.075),[(.055,0),(.056,.014),(.001,.018)],'phone',20,1,0,(.42,0,0)); p.quad((0,-.0565,.0905),.10,.10,'print',TL(1,3),(-1.15,0,0)); [p.box((x,.03,.10),(.022,.035,.04),'phone') for x in(-.045,.045)]; p.tube([(x,.03,.13+.006*math.cos(x*22)) for x in np.linspace(-.095,.095,9)],.013,'phone',8); [p.lathe((x,.03,.128),[(.012,.012),(.028,-.005),(.03,-.03),(.022,-.036),(.001,-.03)],'phone',14) for x in(-.1,.1)]; p.tube([(-.10,.05,.1),(-.14,.08,.04),(-.12,.12,.005),(0,.16,.004),(.1,.13,.004)],.004,'dark',5); q=p.obj('phone'); q.location=P3(3.4,.745,-4.77); o.append(q)
    # 주전자(양은): 따로 움직이지 않는다
    p=PB(); p.lathe((0,0,0),[(.07,0),(.085,.02),(.092,.06),(.08,.1),(.05,.118)],'steel',20); p.lathe((0,0,.116),[(.05,0),(.045,.012),(.012,.02),(.014,.034),(.001,.038)],'steel',16); p.tube([(.08,0,.05),(.12,0,.075),(.145,0,.12)],[.018,.012,.009],'steel',8); p.tube([(-.055,0,.1),(-.05,0,.17),(0,0,.2),(.05,0,.17),(.055,0,.1)],.005,'steel',6); p.box((0,0,.2),(.07,.016,.014),'laq'); q=p.obj('kettle'); q.location=P3(-.12,.333,.06); q.rotation_euler=(0,0,.6); o.append(q)
    n=PB(); 
    for k in range(3): n.quad((0,0,0),.98,.62,'print' if k==1 else 'noren',TL(3,3) if k==1 else None,None,1,True,4,.02); 
    n=PB(); [n.quad((-1.1+k*1.1,0,-.3),1.06,.6,'print' if k==1 else 'noren',(.75+.004+.0,.0+.004+.05,1-.004,.25-.05) if k==1 else None,None,1,True,4,.02) for k in range(3)]; n.tube([(-1.72,0,0),(1.72,0,0)],.012,'cedar',6); q=n.obj('noren'); q.location=P3(0,1.80,2.12); o.append(q)
    # Poly Haven 소품
    def put(q,x,y,z,ry=0,s=1): q.location=P3(x,y,z); q.rotation_euler=(0,0,ry); q.scale=(s,)*3; o.append(q); return q
    P,N,U,F=ph.load('P_Television_01'); put(ph.mesh('tv','P_Television_01',P,N,U,F),-2.25,.52,-1.86,0)
    P,N,U,F=ph.load('P_vintage_grandfather_clock_01'); put(ph.mesh('gclock','P_vintage_grandfather_clock_01',P,N,U,F),2.44,0,-1.93,0,.92)
    P,N,U,F=ph.load('P_wooden_bucket_01'); put(ph.mesh('bucket','P_wooden_bucket_01',P,N,U,F),-1.0,-.32,4.9,.4)
    put(ph.pick('cup','P_tea_set_01',2),.2,.333,-.18,.4); put(ph.pick('cup2','P_tea_set_01',3),.24,.333,.2,2); 
    for k,x in((0,1.0),(1,2.1)): put(ph.pick('candle%d'%k,'P_brass_candleholders_01',k),x+.1*(1 if k==0 else -1),.72,-5.98)
    return o
def yaw_fix(o):
    """Poly Haven 모델의 앞면이 방 안을 보게 돌린다"""
    pass
SUN=(.955,.30,-.42)
def lights():
    s=bpy.context.scene; world((.55,.42,.24),.9)
    sn=light('SUN',(-10,-4.2,5.0),9.5,(1,.70,.34),target=(0,0,.4)); sn.data.angle=.03
    # 장지로 번지는 빛
    def area(p,t,w,h,e,c): o=light('AREA',P3(*p),e,c,1,P3(*t)); o.data.shape='RECTANGLE'; o.data.size=w; o.data.size_y=h
    area((-6.22,1.22,-.05),(-3,.9,-.05),2.8,1.1,75,(1,.66,.30)); area((-2.60,1.3,-4.25),(0,.9,-4.25),2.6,.95,70,(1,.66,.30)); area((4.02,1.1,-.9),(1,.8,-.9),5.6,1.3,42,(.95,.80,.50)); area((-.45,1.0,5.6),(-.3,.4,2),.9,1.8,95,(1,.76,.42)); area((3.4,1.6,-5.9),(3.4,.8,-4.6),.6,.4,5,(1,.8,.5))
FLT={'heri':((.03,.045,.04),.9),'laq':((.045,.022,.016),.35),'laqr':((.16,.03,.018),.3),'shoji':((.86,.80,.66),.95),'fusuma':((.62,.55,.40),.95),'glassd':((.7,.66,.5),.2),'zabu':((.17,.12,.16),.95),'speaker':((.35,.27,.16),.95),'dial':((.72,.62,.36),.5),'tansu':((.17,.075,.038),.42),'iron':((.022,.022,.024),.5),'gold':((.55,.38,.13),.4),'celadon':((.52,.56,.50),.25),'futon':((.40,.42,.46),.95),'futonb':((.23,.29,.36),.95),'glassl':((.8,.8,.75),.1),'phone':((.016,.015,.015),.28),'noren':((.05,.075,.115),.95),'paperbox':((.45,.38,.25),.9),'strawc':((.42,.34,.18),.95),'yard':((.9,.75,.4),1)}
def mats_all():
    from props_view import FL, allm; allm(False); T=os.path.join(H,'../../gekou/tex/')
    for m in bpy.data.materials:
        if m.name in FLT: pbr(m,FLT[m.name][0],None,FLT[m.name][1])
        if m.name.startswith('P_'): pbr(m,os.path.join(A,'tex','ph_'+m.name[2:]+'.webp'),None,.6)
        if m.name in('shoji','glassd'): # 빛이 반쯤 비친다
            nt=m.node_tree; b=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]; 
        if m.name=='yard': nt=m.node_tree; b=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]; b.inputs['Emission Color'].default_value=(.95,.72,.34,1); b.inputs['Emission Strength'].default_value=1.2
def phtex():
    """Poly Haven 소품 그림을 512로 줄여 담는다"""
    from PIL import Image
    for n in('Television_01','vintage_grandfather_clock_01','wooden_bucket_01','tea_set_01','brass_candleholders_01','SchoolDesk_01','SchoolChair_01','round_spectacles'):
        i=Image.open(os.path.join(H,f'../../../gekou/tex/{n}.jpg')).convert('RGB'); W,h=i.size
        if W>=h*2.5: s=h; c,nn=i.crop((0,0,s,s)),i.crop((s,0,2*s,s)); r=i.crop((2*s,0,3*s,s))
        else: s=h; c=i.crop((0,0,s,s)); q=s//2; nn=i.crop((s,0,s+q,q)); r=i.crop((s,q,s+q,2*q))
        k=1024 if n in('Television_01','vintage_grandfather_clock_01') else 512; c.resize((k,k),Image.LANCZOS).save(f'{A}/tex/ph_{n}.webp',quality=80,method=6); nn=nn.resize((512,512),Image.LANCZOS); r=r.resize((512,512),Image.LANCZOS); a=nn.split(); Image.merge('RGB',(a[0],a[1],r.split()[1])).save(f'{A}/tex/ph_{n}_n.webp',quality=80,method=6)
def build():
    reset(); phtex(); o=[structure(),*furniture()]
    for q in o: # 모두 한 라이트맵에
        select(q); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); u=q.data.uv_layers.new(name='LM'); 
    print({x.name:sum(len(p.vertices)-2 for p in x.data.polygons) for x in o})
    keep=[q for q in o if q.name in('noren',)]; st=[q for q in o if q not in keep]; keep.append(bpy.data.objects['yard'])
    for q in st:
        if not q.data.color_attributes: ca=q.data.color_attributes.new('Color','FLOAT_COLOR','POINT'); ca.data.foreach_set('color',[1.0]*4*len(q.data.vertices))
        q.data.color_attributes[0].name='Color'
    select(*st); bpy.ops.object.join(); h=bpy.context.object; h.name='house'; h.data.uv_layers.active_index=1
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.2,island_margin=.0007,area_weight=0,scale_to_bounds=False,margin_method='FRACTION'); bpy.ops.object.mode_set(mode='OBJECT'); h.data.uv_layers.active_index=0
    bpy.ops.wm.save_as_mainfile(filepath=OUT+'/house.blend'); select(h,*keep)
    with hush(): bpy.ops.export_scene.gltf(filepath=OUT+'/house_raw.glb',use_selection=True,export_format='GLB',export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_apply=False,export_yup=True,export_image_format='NONE')
def bake(size=2048,spp=96):
    bpy.ops.wm.open_mainfile(filepath=OUT+'/house.blend'); mats_all(); lights(); bpy.data.objects['yard'].hide_render=True; s=bpy.context.scene; h=bpy.data.objects['house']; im=bpy.data.images.new('lm',size,size,float_buffer=True); im.colorspace_settings.name='Linear Rec.709'
    for m in h.data.materials: nt=m.node_tree; t=nt.nodes.new('ShaderNodeTexImage'); t.image=im; nt.nodes.active=t; u=nt.nodes.new('ShaderNodeUVMap'); u.uv_map='LM'; nt.links.new(u.outputs[0],t.inputs[0])
    s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=spp; s.cycles.max_bounces=6; s.cycles.diffuse_bounces=5; s.cycles.use_denoising=False; s.cycles.sample_clamp_indirect=6; s.render.bake.use_pass_direct=True; s.render.bake.use_pass_indirect=True; s.render.bake.use_pass_color=False; s.render.bake.margin=6; h.data.uv_layers.active=h.data.uv_layers['LM']; select(h)
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},uv_layer='LM',margin=6,use_clear=True); a=np.empty(size*size*4,np.float32); im.pixels.foreach_get(a); np.save(OUT+'/house_lm.npy',a.reshape(size,size,4)[::-1,:,:3].astype(np.float16)); print('baked',a.max(),a.mean())
def lmenc(scale=4.0):
    from PIL import Image; import scipy.ndimage as nd
    a=np.load(OUT+'/house_lm.npy').astype(np.float32); a=np.nan_to_num(a); 
    # 얼룩(잡음)만 살짝 누른다
    m=np.stack([nd.median_filter(a[...,c],3) for c in range(3)],-1); a=np.where(np.abs(a-m)>.35*m+.05,m,a); g=np.stack([nd.gaussian_filter(a[...,c],.7) for c in range(3)],-1); e=(np.clip(g/scale,0,1))**(1/2.2); Image.fromarray((e*255+.5).astype('uint8')).save(A+'/tex/house_lm.webp',quality=88,method=6); print('p50,p95,p99',np.percentile(g,[50,95,99,99.8]))
def view(w):
    bpy.ops.wm.open_mainfile(filepath=OUT+'/house.blend'); mats_all(); lights(); bpy.data.objects['yard'].visible_shadow=False; V={'living':((1.6,1.42,1.9),(-1.2,.8,-1.6)),'back':((.3,1.42,-2.6),(-1.0,.8,-6)),'side':((-3.0,1.42,.6),(-5.6,.6,-.3)),'doma':((0,1.0,1.2),(-.3,.4,5.2)),'hall':((3.3,1.42,1.9),(3.45,.9,-4)),'living2':((-2.2,1.42,-1.0),(2.2,.8,1.2))}[w]; camera(P3(*V[0]),P3(*V[1]),18); render(f'{OUT}/h_{w}.png',760,520,20,0)
if __name__=='__main__':
    c=sys.argv[1]
    if c=='build': build()
    elif c=='bake': bake(int(sys.argv[2]) if len(sys.argv)>2 else 2048,int(sys.argv[3]) if len(sys.argv)>3 else 96); lmenc()
    elif c=='enc': lmenc()
    else: view(c)
