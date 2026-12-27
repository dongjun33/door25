"""점검 렌더: python kk_view.py <mode> <out> ; mode: front|side|back|q|face"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from kk import *
mode,out=sys.argv[1],sys.argv[2]; night=len(sys.argv)>3 and sys.argv[3]=='night'; file=os.environ.get('F',OUT+'/kankandara.blend')
with hush(): bpy.ops.wm.open_mainfile(filepath=file)
if night: world((.012,.018,.035)); light('AREA',(2,2,4),35,(.6,.75,1),1.5); light('SPOT',(-.3,-4,1.5),420,(1,.88,.66),26,(0,0,1.35))
else: world((.35,.37,.42)); light('AREA',(-1.6,-2.2,2.6),70,size=1.2); light('AREA',(2,1.5,2.4),60,(.75,.85,1),1.2)
V={'front':((0,-3.1,1.35),(0,0,1.13),50),'side':((3.0,-.15,1.4),(0,0,1.13),50),'back':((-.5,3.1,1.6),(0,0,1.15),50),'q':((-1.7,-2.4,1.6),(0,0,1.15),50),'face':((.05,-.72,1.66),(0,0,1.635),60),'back2':((.9,1.3,1.55),(0,0,1.28),50),'arm':((1.2,-1.0,1.35),(.1,0,1.25),60)}
l,t,f=V[mode]; camera(l,t,f); render(out,420,520,14)
