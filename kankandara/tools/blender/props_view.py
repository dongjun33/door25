import sys,os,math; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kk import *; from forest_view import mats
FL={'dark':((.012,.011,.01),.9),'redtip':((.42,.03,.02),.45),'glaze':((.16,.10,.06),.3),'bib':((.34,.07,.05),.95),'charcoal':((.02,.02,.02),.9),'paintg':((.10,.17,.15),.5),'tarp':((.105,.10,.07),.92),'straw':((.36,.27,.13),.9),'paintw':((.42,.42,.38),.5),'glass':((.02,.025,.03),.1),'headlight':((.8,.8,.7),.2),'taillight':((.4,.02,.01),.3),'tire':((.02,.02,.02),.85),'steel':((.4,.4,.4),.35),'lens':((.9,.9,.8),.1),'bulb':((.9,.8,.5),.3),'lampshade':((.75,.55,.3),.8)}
def allm(nm=True):
    mats(nm)
    for m in bpy.data.materials:
        if m.name in FL: pbr(m,FL[m.name][0],None,FL[m.name][1])
        if m.name=='print':
            b=pbr(m,os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/tex/print.webp'),None,.8,alpha='tex')
if __name__=='__main__':
    bpy.ops.wm.open_mainfile(filepath=OUT+'/props.blend'); allm(); O=bpy.data.objects; w=sys.argv[1]; world((.30,.34,.4),1.0); light('SUN',(5,-8,9),3.2,(1,.95,.85),target=(0,0,0)); A={o.name for o in O if o.type=='MESH'}
    for n in A: O[n].hide_render=True
    def show(n,x=0,y=0,z=0,r=0): o=O[n]; o.hide_render=False; o.location=(x,y,z); o.rotation_euler=(0,0,r)
    bpy.ops.mesh.primitive_plane_add(size=60); g=bpy.context.object; m=bpy.data.materials.new('gg'); pbr(m,(.10,.085,.065)); g.data.materials.append(m); f=f'{OUT}/p_{w}.png'
    if w=='shrine': show('shrine'); show('box',0,-1.5,.45); show('boxlid',.75,-1.6,.36,.3); camera((2.2,-6.2,1.7),(0,0,1.35),32); render(f,900,700,24)
    if w=='box':
        show('shrine'); show('box',0,-1.5,.45); 
        for i,(x,y) in enumerate(((-.36,-.24),(.36,-.24),(-.36,.24),(.36,.24))): o=O['jar'].copy(); bpy.context.scene.collection.objects.link(o); o.hide_render=False; o.location=(x,-1.5+y,.51)
        for i,(x,y,a) in enumerate(((-.17,.16,.8),(.17,.16,-.8),(-.18,0,1.57),(.18,0,-1.57),(-.17,-.17,2.3),(.17,-.17,-2.3))): o=O['stick'].copy(); bpy.context.scene.collection.objects.link(o); o.hide_render=False; o.location=(x,-1.5+y,.52); o.rotation_euler=(-math.pi/2,0,0); o.rotation_euler=(Matrix.Rotation(a,3,'Z')@Matrix.Rotation(-math.pi/2,3,'X')).to_euler()
        camera((.1,-2.75,1.5),(0,-1.5,.62),30); render(f,900,700,32)
    if w=='fence':
        for i in range(4): show_=O['fence0_l0' if i%2==0 else 'fence1_l0'].copy(); bpy.context.scene.collection.objects.link(show_); show_.hide_render=False; show_.location=(-7.6+3.82*i,0,0)
        for i in range(26): b=O[['bell_s','bell_m','bell_s'][i%3]].copy(); bpy.context.scene.collection.objects.link(b); b.hide_render=False; t=(i%9+.5)/9; b.location=(-7.6+3.82*(i//9+t),-.06,[1.98,1.24,.52][i%3]-.4*t*(1-t)-.04)
        camera((-2.6,-4.6,1.42),(-.8,0,1.2),30); render(f,900,700,24)
    if w=='lm':
        for i,n in enumerate(('lm_lantern','lm_jizo','lm_well','bellpost','spot','sign','chochin')): show(n,i*2.4-7.5,0,1 if n=='chochin' else 0)
        show('lm_fallen',-3,6); show('lm_gate',4.5,5); camera((0,-9,2.4),(0,0,1),30); render(f,1500,600,20)
    if w=='big': show('lm_boulder',-7.5,0); show('lm_kiln',0,0); show('truck',6.2,0,0,.7); show('pole',-3.6,2); show('steps',9.5,3); camera((0,-13,3),(0,0,1.4),30); render(f,1500,600,20)
    if w=='truck': show('truck',0,0,0,0); show('box',0,-.72,.83,0); show('boxlid',0,-.72,1.19,0); camera((-1.9,-5.2,1.75),(0,-.3,.85),34); render(f,1000,640,40)
