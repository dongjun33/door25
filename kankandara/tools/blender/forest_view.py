import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kk import *; A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/tex/')
def nfix(n):
    """파랑에 거칠기가 들어 있는 노멀맵을 Blender용(z 복원)으로 바꾼 사본"""
    import numpy as np; from PIL import Image; q=OUT+'/nz_'+n+'.png'
    if not os.path.exists(q): a=np.asarray(Image.open(A+n+'_n.webp').convert('RGB'),float)/255; x,y=a[...,0]*2-1,a[...,1]*2-1; Image.fromarray((np.dstack([a[...,0],a[...,1],np.sqrt(np.clip(1-x*x-y*y,0,1))*.5+.5])*255).astype('uint8')).save(q)
    return q
def mats(nm=True):
    for m in bpy.data.materials:
        c=A+m.name+'.webp'
        if not os.path.exists(c): continue
        b=pbr(m,c,nfix(m.name) if nm and os.path.exists(A+m.name+'_n.webp') else None,.8,alpha='tex' if m.name in('leaf','fern','grass') else None,spec=.3)
if __name__=='__main__':
    bpy.ops.wm.open_mainfile(filepath=OUT+'/forest.blend'); mats(); O=bpy.data.objects; w=sys.argv[1]; world((.35,.4,.45),1.1); light('SUN',(6,-8,10),3,target=(0,0,0))
    for o in O:
        if o.type=='MESH': o.hide_render=True
    def show(n,x,y,z=0): o=O[n]; o.hide_render=False; o.location=(x,y,z)
    bpy.ops.mesh.primitive_plane_add(size=80); g=bpy.context.object; m=bpy.data.materials.new('g'); pbr(m,(.1,.08,.06)); g.data.materials.append(m)
    if w=='trees':
        for i,n in enumerate(['sugi0_l0','sugi1_l0','fir0_l0','pine0_l0','snag0_l0','sugi0_l1','fir0_l1','pine0_l1']): show(n,i*6-21,0)
        camera((0,-46,8),(0,0,9.5),42); render(OUT+'/ft.png',1500,720,16)
    if w=='low':
        for i,n in enumerate(['sugi2_l0','fir1_l0','pine1_l0']): show(n,i*2.2-3,2.2)
        for i,n in enumerate(['sasa0','sasa1','sasa2','sap0','fern0','fern1','fern2','grass0','grass1']): show(n,i*1.3-5.2,0)
        for i,n in enumerate(['rock0','rock1','rock2','rock4','root0','root1','stump0','log0']): show(n,i*1.5-5.2,-1.6)
        show('rock3',4,2.5); camera((0,-7.5,1.7),(0,0,.75),28); render(OUT+'/fl.png',1500,720,24)
