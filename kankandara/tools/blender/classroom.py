"""엔딩에 나오는 교실. python classroom.py build|bake [크기] [표본]|view"""
import house as HS; from house import *; import shutil
CO=OUT+'/cls'; os.makedirs(CO+'/tex',exist_ok=True); FD=os.environ.get('KKFONT','/tmp/dl/font')
X0,X1,Z0,Z1,HH=-3.7,3.7,-3.6,3.9,3.0; COL=(-2.0,-.74,.52,1.78); ROW=(-1.26,-.16,.94,2.04); EMPTY=(.52,-.16)
def board_tex():
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    R=np.random.default_rng(5); W=1024; im=Image.new('RGB',(W,W),(0,0,0)); g=np.ones((384,W,3))*np.array([.115,.185,.150]); n=np.asarray(Image.fromarray((R.random((20,60))*255).astype('uint8')).resize((W,384),Image.BICUBIC),float)/255; m=np.asarray(Image.fromarray((R.random((90,16))*255).astype('uint8')).resize((W,384),Image.BICUBIC),float)/255; g=g*(.85+.3*n[...,None])+np.clip(m-.55,0,1)[...,None]*.10
    t=Image.new('L',(W,384),0); d=ImageDraw.Draw(t); F=lambda s:ImageFont.truetype(f'{FD}/syuku.ttf',s)
    def vt(x,y,s,q,step=1.12):
        for i,c in enumerate(q): d.text((x,y+i*s*step),c,font=F(s),fill=255)
    vt(938,30,40,'九月二日月曜日'); vt(60,170,30,'日直'); vt(60,250,28,'前田'); d.line((850,24,850,360),fill=120,width=2); vt(610,80,52,'二学期'); vt(520,80,40,'始業式'); vt(420,84,34,'八時半'); vt(360,84,34,'校庭')
    a=np.asarray(t.filter(ImageFilter.GaussianBlur(.6)),float)/255; ch=R.random((384,W)); a=a*np.clip(ch*1.6,.25,1); g=g*(1-a[...,None]*.85)+np.array([.86,.86,.80])*a[...,None]*.85; im.paste(Image.fromarray((np.clip(g,0,1)*255).astype('uint8')),(0,0)); d=ImageDraw.Draw(im)
    # 시간표와 붓글씨
    d.rectangle((0,384,W,W),fill=(206,196,168)); 
    for k,q in enumerate(('希望','山川','友情','秋空')):
        x=k*160; d.rectangle((x+4,392,x+152,392+296),fill=(222,216,198)); [d.text((x+22,412+i*122),c,font=ImageFont.truetype(f'{FD}/boku.ttf',112),fill=(26,24,24)) for i,c in enumerate(q)]
    x0,y0=660,392; d.rectangle((x0,y0,x0+350,y0+290),fill=(216,206,176)); 
    for i in range(7): d.line((x0+10+i*55,y0+10,x0+10+i*55,y0+280),fill=(70,60,50),width=2)
    for j in range(7): d.line((x0+10,y0+10+j*45,x0+340,y0+10+j*45),fill=(70,60,50),width=2)
    SJ='国算理社音体図家'; [d.text((x0+20+i*55,y0+14),'月火水木金土'[i],font=F(32),fill=(140,40,30)) for i in range(6)]; [d.text((x0+20+i*55,y0+59+j*45),SJ[int(R.integers(8))],font=F(32),fill=(40,36,34)) for i in range(6) for j in range(5) if not(i==5 and j>2)]
    im.save(A+'/tex/board.webp',quality=86)
def room():
    b=HB(); n=26
    for i in range(n): w=(Z1-Z0)/n; b.bx(X0,-.03,Z0+i*w,X1,0,Z0+(i+1)*w-.004,'floor',grain=0,skip='dlrfb')
    b.bx(X0-.3,-.10,Z0-.3,X1+.3,-.035,Z1+.3,'iron',skip='d'); b.bx(X1+.052,-.05,Z0,X1+.09,.81,Z1,'iron'); b.bx(X0-.09,-.05,Z0,X0-.055,2.3,Z1,'iron')
    def wall(x0,z0,x1,z1,y0,y1,mat): b.bx(min(x0,x1),y0,min(z0,z1),max(x0,x1),y1,max(z0,z1),mat)
    # 앞뒤 벽: 아래는 판자, 위는 회벽
    for z,s in((Z0,-1),(Z1,1)):
        wall(X0,z,X1,z+s*.06,.95,HH,'plaster'); [b.bx(X0+i*.185,0,min(z,z+s*.05),X0+(i+1)*.185-.004,.95,max(z,z+s*.05),'cedar',grain=2) for i in range(40)]; b.bx(X0,.95,min(z-s*.03,z),X1,1.02,max(z-s*.03,z),'pillar')
    # 복도 쪽(-x): 판자와 미닫이
    wall(X0-.06,Z0,X0,Z1,2.25,HH,'plaster'); [b.bx(X0-.05,0,Z0+i*.1875,X0,2.15,Z0+(i+1)*.1875-.004,'cedar',grain=2) for i in range(40) if not(-2.9<Z0+i*.1875<-1.35)]; b.bx(X0-.04,0,-2.95,X0-.015,2.15,-1.2,'floor',grain=2); b.bx(X0-.02,.0,-2.95,X0+.02,2.15,-2.86,'pillar'); b.bx(X0-.02,.0,-1.32,X0+.02,2.15,-1.23,'pillar'); b.bx(X0-.03,2.15,Z0,X0+.03,2.25,Z1,'pillar')
    # 창 쪽(+x)
    [b.bx(X1,0,Z0+i*.1875,X1+.05,.82,Z0+(i+1)*.1875-.004,'cedar',grain=2) for i in range(40)]; b.bx(X1-.10,.80,Z0,X1+.08,.86,Z1,'pillar'); wall(X1,Z0,X1+.06,Z1,2.42,HH,'plaster'); b.bx(X1-.02,2.34,Z0,X1+.06,2.44,Z1,'pillar')
    for i in range(5): z=Z0+.0+i*(Z1-Z0)/4; b.bx(X1-.05,.82,z-.08,X1+.07,HH,z+.08,'pillar',grain=2)
    for i in range(4):
        za=Z0+i*(Z1-Z0)/4+.08; zb=Z0+(i+1)*(Z1-Z0)/4-.08; zm=(za+zb)/2
        for q0,q1,x in((za,zm+.02,X1+.0),(zm-.02,zb,X1+.03)):
            for z in(q0,q1-.045,(q0+q1)/2-.012): b.bx(x,.86,z,x+.028,2.34,z+(.045 if z!=(q0+q1)/2-.012 else .022),'pillar',grain=2)
            for y in(.86,2.29,1.33,1.81): b.bx(x,y,q0,x+.028,y+(.05 if y in(.86,2.29) else .022),q1,'pillar',grain=1)
    # 천장과 등
    b.bx(X0,HH,Z0,X1,HH+.02,Z1,'plaster',skip='ulrfb'); [b.bx(X0,HH-.05,z-.03,X1,HH,z+.03,'pillar') for z in(-1.8,.1,2.0)]
    for x,z in((-1.6,-.8),(1.6,-.8),(-1.6,1.6),(1.6,1.6)): b.tube([P3(x,HH,z),P3(x,2.38,z)],.008,'iron',5); b.lathe(P3(x,2.24,z),[(.15,0),(.11,.06),(.04,.11),(.03,.16)],'glassl',16)
    # 칠판, 교단, 교탁
    b.bx(X0+.9,.0,Z0+.05,X1-.9,.17,Z0+1.05,'floor',grain=0); w=5.0
    b.quad(P3(0,1.62,Z0+.075),4.7,1.76*.72*1.38,'board',(0+.002,.627,.998,.998)); 
    for y in(.73,2.47): b.bx(-2.42,y,Z0+.03,2.42,y+.07,Z0+.12,'pillar',grain=0)
    for x in(-2.42,2.35): b.bx(x,.73,Z0+.03,x+.07,2.54,Z0+.12,'pillar',grain=2)
    b.bx(-2.42,.70,Z0+.05,2.42,.74,Z0+.19,'pillar',grain=0); [b.bx(x,.74,Z0+.09,x+.055,.752,Z0+.10,'paperbox') for x in(-.6,.4,1.5)]; b.bx(1.0,.74,Z0+.08,1.15,.785,Z0+.14,'futonb')
    b.quad(P3(3.12,1.62,Z0+.075),.80,.66,'board',(.645,.334,.99,.618)); [b.quad(P3(-1.9+k*.52,1.92,Z1-.075),.40,.80,'board',(k*.15625+.004,.327,k*.15625+.148,.617),r=(0,0,math.pi)) for k in range(4)]
    b.bx(-.42,.17,-2.85,.42,1.10,-2.42,'cedar',grain=2); b.bx(-.47,1.10,-2.90,.47,1.135,-2.37,'pillar',grain=0); b.bx(-.18,1.135,-2.72,.10,1.155,-2.52,'laq'); b.bx(-.17,1.155,-2.71,.09,1.160,-2.53,'paper')
    # 책상 위 물건: 빈 책상만 아무것도 없다
    R=np.random.default_rng(12)
    for x in COL:
        for z in ROW:
            if (x,z)==EMPTY: continue
            q=R.integers(4); a=(0,0,float(R.normal(0,.16))); dx=float(R.uniform(-.12,.12)); y=DT
            if q!=3: b.box(P3(x+dx,y+.014,z+.02),(.18,.25,.026),'futonb' if q else 'cedar',a); b.box(P3(x+dx,y+.032,z+.02),(.172,.24,.012),'paper',(0,0,a[2]+.2)); 
            if q in(1,3): b.lathe(P3(x-.16,y+.004,z-.06),[(.108,0),(.110,.030),(.122,.040),(.124,.050),(.105,.066),(.03,.074),(.001,.074)],'iron',22); b.box(P3(x-.16,y+.012,z+.055),(.15,.07,.008),'laq',(.22,0,0))
            if q in(0,2): b.box(P3(x+.17,y+.012,z-.10),(.19,.055,.022),'tansu',(0,0,a[2]*.7))
    return b.obj('room')
DT=.72
def desks():
    """나무 책상과 걸상. 자리마다 조금씩 비뚤다"""
    b=HB(); R=np.random.default_rng(3)
    for x in COL:
        for z in ROW:
            e=(x,z)==EMPTY; j=0 if e else 1; a=float(R.normal(0,.035))*j; dx,dz=float(R.normal(0,.02))*j,float(R.normal(0,.02))*j; M=Matrix.Rotation(a,3,'Z'); tn=float(R.uniform(.72,1)); ao=(.62,1)
            def q(cx,cy,cz,w,h,d,mat='pillar',g=None,M=M,x=x+dx,z=z+dz,r=0): v=M@Vector((cx,-cz,0)); b.box((x+v.x,-z+v.y,cy),(w,d,h),mat,(0,0,a+r),ao,0,g)
            q(0,.710,0,.60,.022,.40,'floor',0); q(0,.565,.02,.54,.012,.34,'cedar',0); q(0,.635,-.165,.54,.13,.012,'cedar',0); [q(s_*.264,.635,.01,.012,.13,.34,'cedar',1) for s_ in(-1,1)]
            for s_ in(-1,1):
                for t in(-1,1): q(s_*.262,.35,t*.165,.034,.70,.034,'pillar',2)
                q(s_*.262,.075,0,.028,.04,.33,'pillar',1)
            q(0,.12,-.165,.50,.035,.022,'pillar',0)
            # 걸상
            c=(.42 if e else .50+float(R.uniform(-.06,.10))); ra=0 if e else float(R.normal(0,.10)); N_=Matrix.Rotation(a+ra,3,'Z'); 
            def h(cx,cy,cz,w,hh,d,mat='pillar',g=None): v=N_@Vector((cx,-cz,0)); b.box((x+dx+v.x,-(z+dz+c)+v.y,cy),(w,d,hh),mat,(0,0,a+ra),ao,0,g)
            h(0,.405,0,.36,.02,.35,'floor',0); [h(s_*.155,.20,-.15,.032,.40,.032,'pillar',2) for s_ in(-1,1)]; [h(s_*.155,.37,.16,.032,.74,.030,'pillar',2) for s_ in(-1,1)]; h(0,.68,.158,.33,.09,.016,'cedar',0); h(0,.54,.158,.33,.05,.014,'cedar',0); [h(s_*.155,.12,0,.022,.03,.30,'pillar',1) for s_ in(-1,1)]; h(0,.20,-.15,.30,.03,.018,'pillar',0)
    return [b.obj('desks')]
def build2():
    reset(); board_tex(); ds=desks(); o=[room(),*ds]
    for q in o: select(q); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    for q in o:
        if not q.data.color_attributes: ca=q.data.color_attributes.new('Color','FLOAT_COLOR','POINT'); ca.data.foreach_set('color',[1.0]*4*len(q.data.vertices))
        q.data.color_attributes[0].name='Color'; q.data.uv_layers[0].name='UVMap'; q.data.uv_layers.new(name='LM')
    select(*o); bpy.context.view_layer.objects.active=o[0]; bpy.ops.object.join(); h=bpy.context.object; h.name='house'; h.data.uv_layers.active_index=1
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.2,island_margin=.0008,area_weight=0,scale_to_bounds=False,margin_method='FRACTION'); bpy.ops.object.mode_set(mode='OBJECT'); h.data.uv_layers.active_index=0; print('tris',sum(len(p.vertices)-2 for p in h.data.polygons),[m.name for m in h.data.materials])
    y=bpy.data.meshes.new('yard'); y.from_pydata([(0,0,-9),(.01,0,-9),(0,.01,-9)],[],[(0,1,2)]); yo=bpy.data.objects.new('yard',y); bpy.context.collection.objects.link(yo); bpy.ops.wm.save_as_mainfile(filepath=CO+'/house.blend'); h.name='classroom'; select(h)
    with hush(): bpy.ops.export_scene.gltf(filepath=OUT+'/class_raw.glb',use_selection=True,export_format='GLB',export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_apply=False,export_yup=True,export_image_format='NONE')
def lights2():
    world((.62,.70,.82),.7); sn=light('SUN',(9,-1.2+3.5,5.6),7.5,(1,.90,.74),target=(0,0,.4)); sn.data.angle=.02
    def area(p,t,w,h,e,c): o=light('AREA',P3(*p),e,c,1,P3(*t)); o.data.shape='RECTANGLE'; o.data.size=w; o.data.size_y=h
    area((X1+.5,1.7,0),(0,1.0,0),7.0,1.6,230,(.80,.90,1))
HS.FLT.update({'plaster':((.62,.60,.54),.95),'board':((.14,.19,.16),.9)}); HS.lights=lights2
if __name__=='__main__':
    c=sys.argv[1]; HS.OUT=CO
    if c=='build': build2()
    elif c=='bake': HS.bake(int(sys.argv[2]),int(sys.argv[3])); a0=HS.A; HS.A=CO; HS.lmenc(); HS.A=a0; shutil.copy(CO+'/tex/house_lm.webp',a0+'/tex/class_lm.webp')
    elif c=='one':
        reset(); COL=(0,); ROW=(0,); ds=desks(); mats_all(); world((.8,.8,.8),1); light('SUN',(2,-3,5),2); ds[0].location.x-=.5; ds[1].location=(.5,0,0); camera((1.2,-2.6,2.0),(0,0,.4),30); render(OUT+'/cls1.png',620,420,10,0)
    else:
        bpy.ops.wm.open_mainfile(filepath=CO+'/house.blend'); mats_all(); lights2(); camera(P3(-2.6,1.35,1.6),P3(.4,.75,-.6),24); render(OUT+'/cls.png',760,430,12,0)
