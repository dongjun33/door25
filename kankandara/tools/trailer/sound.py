"""예고편 소리: 게임 소리(assets/snd)와 여기서 합성한 잡음·저음을 시간표에 맞춰 섞는다. 크게 놀라게 하는 소리는 56초 한 번뿐.
python sound.py <나갈 wav>"""
import sys, os, subprocess, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.ndimage import gaussian_filter1d
from scipy.io import wavfile
SR=44100; DUR=92.0; A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/snd'); R=np.random.default_rng(5); M=np.zeros((int(DUR*SR)+SR,2)); W=np.zeros_like(M); C={}
def snd(n):
    if n not in C: C[n]=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f'{A}/{n}.mp3','-f','f32le','-ac','2','-ar',str(SR),'-'],stdout=subprocess.PIPE).stdout,np.float32).reshape(-1,2).astype(float)
    return C[n]
fl=lambda x,k,f:sosfilt(butter(2,np.array(f)/(SR/2),k,output='sos'),x,axis=0)
def rate(x,r): i=np.arange(0,len(x)-1.001,r); k=i.astype(int); f=(i-k)[:,None]; return x[k]*(1-f)+x[k+1]*f
def env(n,P): t=np.arange(n)/SR; return np.interp(t,[p[0] for p in P],[p[1] for p in P])[:,None]
def put(x,t,g=1.,pan=0.,wet=0.,fi=0.,fo=.02,cut=None):
    x=x.copy()
    if cut: x=x[:int(cut*SR)]
    n=len(x); 
    if fi: k=min(n,int(fi*SR)); x[:k]*=np.linspace(0,1,k)[:,None]
    k=min(n,int(fo*SR)); x[n-k:]*=np.linspace(1,0,k)[:,None]; a=(pan+1)*np.pi/4; x=x*np.array([np.cos(a),np.sin(a)])*1.414*g; i=int(t*SR); n=min(n,len(M)-i); M[i:i+n]+=x[:n]
    if wet: W[i:i+n]+=x[:n]*wet
def loop(n,t0,t1,g,P=None,xf=.8,r=1.): # 겹쳐 가며 잇는다
    s=rate(snd(n),r) if r!=1 else snd(n); L=int((t1-t0)*SR); o=np.zeros((L,2)); k=int(xf*SR); i=0
    while i<L: q=s.copy(); q[:k]*=np.linspace(0,1,k)[:,None]**.5; q[-k:]*=np.linspace(1,0,k)[:,None]**.5; m=min(len(q),L-i); o[i:i+m]+=q[:m]; i+=len(q)-k
    if P: o*=env(L,[(p[0]-t0,p[1]) for p in P])
    put(o,t0,g,fi=.03,fo=.02)
T=lambda d:np.arange(int(d*SR))/SR
two=lambda x:np.stack([x,x],1)
def drone(d,f,seed=1):
    t=T(d); r=np.random.default_rng(seed); o=np.zeros((len(t),2))
    for k,a in((1,1),(1.006,.8),(2.01,.35),(2.98,.16),(1.5,.22)):
        for c in(0,1): o[:,c]+=a*np.sin(6.2832*(f*k*t*(1+.0008*c)+.12*np.sin(6.2832*(.07+.05*r.random())*t+r.random()*6))+r.random()*6)*(.75+.25*np.sin(6.2832*(.11+.1*r.random())*t+r.random()*6))
    return o*.3
def riser(d,f0,f1):
    n=R.normal(0,1,(int(d*SR),2)); k=np.linspace(0,1,len(n))[:,None]; return (fl(n,'bandpass',[f0,f0*2.2])*(1-k)+fl(n,'bandpass',[f1,f1*2.2])*k)*k**2.6*.5
def tape(x,w=.012): # 늘어진 테이프
    n=len(x); t=np.arange(n)/SR; i=np.clip(np.arange(n)+SR*w*.35*(np.sin(6.2832*.55*t)+.5*np.sin(6.2832*1.7*t+1)),0,n-1.001); k=i.astype(int); f=(i-k)[:,None]; y=x[k]*(1-f)+x[np.minimum(k+1,n-1)]*f; return np.tanh(fl(y,'bandpass',[210,3000])*1.8)
def hiss(d,b=1.): # 치지직
    n=int(d*SR); x=R.normal(0,1,(n,2)); a=gaussian_filter1d(R.random(n//441+2),1.5); a=(a-a.min())/(a.max()-a.min()); a=np.interp(np.arange(n)/441,np.arange(len(a)),.45+.75*a)[:,None]; y=fl(x,'bandpass',[900,9000])*.22*a; cr=np.zeros((n,2)); p=R.integers(0,n,int(d*46*b)); cr[p]=(R.normal(0,1,(len(p),1))**3).clip(-6,6)*.35; h=np.sin(6.2832*60*np.arange(n)/SR)*.05+np.sin(6.2832*180*np.arange(n)/SR)*.025; return y+fl(cr,'bandpass',[400,6000])*2+two(h)
def hb(t,g): put(snd('heart'),t,g)
# ── 1부 ──
put(fl(R.normal(0,1,(int(.8*SR),2)),'lowpass',180)*.10,0,1,fi=.3); put(snd('tock'),.35,.35,-.3); put(snd('click'),.75,1.3); put(two(np.sin(6.2832*(90-40*T(.5))*T(.5))*np.exp(-T(.5)*9)),.78,.5)
h=hiss(18.4,1.2); h*=env(len(h),[(0,1),(1.6,.85),(3.1,1.15),(3.35,.30),(5.9,.28),(6.0,.7),(6.2,.27),(8.5,.27),(8.6,.75),(8.8,.28),(10.2,.28),(10.25,.65),(10.4,.28),(12,.28),(12.05,.7),(12.2,.28),(13.4,.28),(13.45,.7),(13.6,.28),(14.7,.3),(16.4,.45),(17.6,1.1),(18.4,1.9)]); put(h,.8,.62,fo=.002)
put(drone(15.2,43.6,3)*env(int(15.2*SR),[(0,0),(3,.8),(11,1),(15.2,1.6)]),4.0,.75,fo=.002)
q=tape(rate(snd('title')[int(1.0*SR):int(13*SR)],.72)); put(q*env(len(q),[(0,0),(1.2,1),(11,1),(14,.5)]),4.2,.30,wet=.35,cut=14.9,fo=.01)
for t,n,g in((10.5,'bell_b0',.75),(13.0,'bell_m1',.35)): put(tape(snd(n)),t,g,wet=.6,cut=19.2-t)
put(riser(3.4,300,2400),15.8,.9,fo=.002); put(rate(snd('dread')[::-1],1.4)[-int(4*SR):],15.2,.35,fi=1,fo=.002)
# ── 2부 ──
loop('amb_night1',20.2,41.95,.85,[(20.2,0),(21.2,1),(33,.9),(34,.8),(41.95,.85)])
def steps(t0,t1,every,g,k='soil',jit=.04):
    t=t0; i=0
    while t<t1: put(snd(f'{k}{int(R.integers(0,4))}'),t+R.normal(0,jit),g*(.8+.4*R.random()),pan=[-.25,.2,-.05][i%3]*1.2); i+=1; t+=every
steps(20.7,24.5,.31,.42); steps(24.6,28.2,.29,.55); steps(24.8,28.0,.62,.30,'leaf')
put(snd('drag0'),25.9,.42,.55,wet=.5,cut=3,fi=.5,fo=.8); put(snd('drag1'),28.9,.62,.35,wet=.4,cut=2.3,fi=.3,fo=.4); put(snd('drag0'),31.4,1.05,-.15,wet=.3,cut=2.5,fi=.6,fo=.05); put(drone(7,49,4)*env(7*SR,[(0,0),(3,.7),(5,1),(5.4,0),(7,0)]),28.6,.42)
steps(34.1,35.0,.33,.4); put(snd('bell_s1'),35.1,.30,.3,wet=.5); put(snd('bell_s0'),36.7,.34,-.4,wet=.5); put(snd('creak'),36.4,.35,wet=.3,cut=2.4,fo=.6); put(drone(5.6,41,6)*env(int(5.6*SR),[(0,0),(2.2,.6),(5.6,1.1)]),36.4,.6,fo=.01); put(snd('low'),38.7,.55,cut=3.2,fo=.03)
put(snd('climb'),40.7,.8,cut=1.2,fo=.05); put(snd('bell_m0'),40.85,.42,.1,wet=.2,cut=1.08,fo=.03); put(snd('bell_s2'),41.1,.4,-.2,wet=.1,cut=.84,fo=.03)
M[int(41.95*SR):int(42.9*SR)]=0; W[int(41.95*SR):int(42.9*SR)]=0; put(snd('land'),42.45,.55)
put(drone(13.2,36.7,8)*env(int(13.2*SR),[(0,0),(2,.55),(7,.8),(7.2,.5),(13.2,1.0)]),42.9,.62,fo=.004); steps(43.1,45.2,.42,.34,'leaf')
put(snd('lid'),45.65,.85,wet=.25); put(snd('creak'),45.9,.5,wet=.3,cut=2.2,fo=.5); put(snd('stick0'),47.9,.12,.3); put(snd('bell_b1'),49.35,.55,wet=.8)
# ── 3부 ──
put(snd('mbreath'),50.7,.85,-.35,wet=.25,fi=.4); [hb(t,.55+.06*i) for i,t in enumerate(np.arange(51.4,55.6,1.02))]; put(rate(snd('dread')[::-1],1.6)[-int(3.6*SR):],52.4,.55,fi=2,fo=.003); put(riser(2.6,500,3200),53.35,.5,fo=.003)
put(snd('panic'),56.0,1.0,wet=.25,cut=7.6,fo=.05); put(snd('scream_far'),56.05,.42,-.2,wet=.4,cut=4,fo=1); loop('chase1',56.0,63.6,1.0,xf=.02); [put(two(np.sin(6.2832*(58*T(.9)+3*(1-np.exp(-T(.9)*30))))*np.exp(-T(.9)*4.5)),t,.75) for t in(56.0,57.3,59.0,60.2,61.7)]
steps(56.1,57.3,.17,.8,'leaf',.01); steps(59.0,60.2,.16,.8,'soil',.01); put(snd('pant'),56.2,.55,cut=1.2); [put(snd(f'snap{i}'),t,.6,p) for i,(t,p) in enumerate(((57.5,-.5),(58.0,.4),(58.4,0),(59.4,-.6)))]; steps(57.4,59,.11,.55,'leaf',.02)
put(snd('climb'),60.25,.8,-.2); put(snd('snag'),60.5,.75); put(snd('strain'),62.0,.9); put(snd('pant'),62.1,.8,cut=1.5); put(snd('grab'),62.7,.55,cut=.9,fo=.01)
M[int(63.6*SR):int(64.3*SR)]*=0
loop('amb_day',64.3,69.2,1.05,[(64.3,0),(64.9,1),(69.2,1)]); [put(snd(['tick','tock'][i%2]),t,.5,.5) for i,t in enumerate(np.arange(64.8,71.5,.8))]; put(snd('furin'),65.4,.35,-.5,wet=.2,cut=3.79,fo=.02); put(snd('low'),67.2,.6,cut=2,fo=.02)
put(drone(13.4,38.9,9)*env(int(13.4*SR),[(0,0),(1.5,.5),(3,.8),(9,1.0),(13.4,1.7)]),69.2,.62,fo=.003); loop('amb_night2',71.8,82.6,.75,[(71.8,0),(72.6,1),(78,.7),(82.6,.35)])
steps(72.0,74.7,.46,.30,'leaf'); put(snd('scale'),73.4,.45,.75,wet=.45,fi=1.2,fo=.6,cut=6); q=snd('scale')[:int(8.2*SR)]; n=len(q); pn=np.interp(np.arange(n)/SR,[0,3,6,8.2],[.8,.2,-.6,-1]); a=(pn+1)*np.pi/4; q=q.mean(1)[:,None]*np.stack([np.cos(a),np.sin(a)],1)*1.6*env(n,[(0,.10),(3,.45),(6,1.0),(7.9,1.5),(8.2,0)]); put(q,76.6,.95)
[hb(t,g) for t,g in((75.6,.45),(76.9,.5),(78.1,.6),(79.2,.7),(80.2,.8),(81.1,.9),(81.9,1.0))]; put(riser(3.0,250,1800),79.65,.32,fo=.003); put(snd('click'),82.62,1.1); put(snd('mbreath')[int(.6*SR):],83.05,1.15,-.85,cut=1.6,fi=.1,fo=.01)
put(hiss(.52,2)*1.0,84.72,.75,fo=.004); put(snd('bell_b0'),85.25,1.0,wet=.9); put(two(np.sin(6.2832*(46*T(3)))*np.exp(-T(3)*1.5)),85.25,.65); put(rate(snd('title')[int(1*SR):int(9*SR)],.88),86.3,.34,wet=.5,fi=.5,fo=2.5,cut=5.6); put(hiss(.09,2),88.2,.5); put(snd('bell_s2'),90.0,.20,.4,wet=.9)
# 울림
r=np.random.default_rng(9); t=T(3.0); I=np.stack([fl(r.normal(0,1,len(t)),'lowpass',2600)*np.exp(-t*2.1)*(1-np.exp(-t/.02)) for _ in(0,1)],1); I/=np.sqrt((I**2).sum(0)); V=np.stack([fftconvolve(W[:,c],I[:,c])[:len(M)] for c in(0,1)],1)
for a,b in((19.2,20.2),(41.95,42.9),(63.75,64.3),(82.62,84.72)): i,j=int(a*SR),int(b*SR); V[i:j]*=np.linspace(1,0,j-i)[:,None]**8
X=(M+V*.55)[:int(DUR*SR)]; X=fl(X,'highpass',28); X[-int(1.2*SR):]*=np.linspace(1,0,int(1.2*SR))[:,None]
X=X/np.sqrt((X[int(56*SR):int(63*SR)]**2).mean())*.20; k=np.abs(X).max(1); e=gaussian_filter1d(np.maximum(1,k/.75),int(.004*SR)); X=np.tanh(X/e[:,None]*1.05)*.93
wavfile.write(sys.argv[1],SR,(X*32767).astype('int16')); 
for a,b in((0,4),(4,15),(15,19.2),(19.3,20.1),(21,34),(42,42.4),(43,50),(50.5,55.9),(56,63.6),(65,69),(70,75),(76,82.5),(83,84.6),(85.2,91)): z=X[int(a*SR):int(b*SR)]; print(a,b,'rms',round(20*np.log10(np.sqrt((z**2).mean())+1e-9),1),'peak',round(np.abs(z).max(),2))
