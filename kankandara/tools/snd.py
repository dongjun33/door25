"""소리 만들기. 방울·낙엽·비늘·곤충·북·현은 전부 계산으로 합성하고, 일부는 door25에 이미 있던 녹음(CC0 또는 직접 만든 것)을 다듬는다.
python snd.py <src 폴더> <giil/snd 폴더> <출력 폴더>  (ffmpeg 필요)"""
import sys, os, subprocess, json, numpy as np
from scipy.signal import lfilter, butter, sosfilt, fftconvolve, sosfiltfilt
SR=44100; SRC,GI,OUT=sys.argv[1:4]; ONLY=sys.argv[4].split(',') if len(sys.argv)>4 else None; os.makedirs(OUT,exist_ok=True); R=np.random.default_rng(63); META={}
T=lambda d:np.arange(int(d*SR))/SR
def bp(x,a,b,o=2): return sosfilt(butter(o,[a/(SR/2),min(.98,b/(SR/2))],'band',output='sos'),x)
def lp(x,f,o=2): return sosfilt(butter(o,min(.98,f/(SR/2)),output='sos'),x)
def hp(x,f,o=2): return sosfilt(butter(o,f/(SR/2),'high',output='sos'),x)
def N(d): return R.normal(0,1,int(d*SR))
def slow(d,f,lo=0,hi=1):  # 천천히 흔들리는 값
    n=max(4,int(d*f)+3); p=R.random(n); x=np.linspace(0,n-1.001,int(d*SR)); i=x.astype(int); t=x-i; t=t*t*(3-2*t); return lo+(hi-lo)*(p[i]*(1-t)+p[i+1]*t)
def norm(x,p=.8): return x/max(1e-9,np.abs(x).max())*p
def put(o,x,t,g=1): i=int(t*SR); n=min(len(x),len(o)-i); 
def add(o,x,t,g=1):
    i=max(0,int(t*SR))
    if i>=len(o): return
    n=min(len(x),len(o)-i); o[i:i+n]+=x[:n]*g
def ir(d=1.6,bright=2600,pre=.012,seed=5): r=np.random.default_rng(seed); t=T(d); x=r.normal(0,1,len(t))*np.exp(-t*4.6/d)*(1-np.exp(-t/.02)); x=lp(x,bright,1); x=np.concatenate([np.zeros(int(pre*SR)),x]); return x/np.sqrt((x**2).sum())
FOR=ir(1.7,2400,.02,5); FORL=ir(2.4,1500,.04,6)
def rev(x,w=.3,I=FOR): return np.concatenate([x,np.zeros(len(I)-1)])*(1-w*.4)+fftconvolve(x,I)*w
def save(n,x,p=.8,br=64,loop=0,st=None):
    """loop초 길이의 고리: 앞뒤를 겹쳐 이어 붙이고 여유를 둔다"""
    if ONLY and n not in ONLY: return
    if x.ndim==1: x=x[None]
    x=x.astype(float)
    if loop:
        L=int(loop*SR); f=min(x.shape[1]-L,int(1.0*SR)); k=np.sin(np.linspace(0,np.pi/2,f))**2; y=x[:,:L].copy(); y[:,:f]=y[:,:f]*np.sqrt(k)+x[:,L:L+f]*np.sqrt(1-k); pad=int(.15*SR); x=np.concatenate([y[:,-pad:],y,y[:,:pad]],1); META[n]={'l':[.15,.15+loop]}
    else:
        e=np.abs(x).max(0); th=e.max()*.004; k=np.where(e>th)[0]; x=x[:,:min(x.shape[1],k[-1]+int(.03*SR))]; f=min(200,x.shape[1]//8); x[:,-f:]*=np.linspace(1,0,f)
    x=norm(x,p); r=subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac',str(x.shape[0]),'-i','-','-c:a','libmp3lame','-b:a',f'{br}k','-ar','44100',f'{OUT}/{n}.mp3'],input=x.T.astype(np.float32).tobytes()); print(n,round(x.shape[1]/SR,2),os.path.getsize(f'{OUT}/{n}.mp3')//1024,'KB')
def rd(p,rate=1):
    a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(int(SR/rate)),'-f','f32le','-'],capture_output=True).stdout,np.float32).astype(float); return a-a.mean()
g=lambda n,r=1:rd(f'{SRC}/g_{n}.mp3',r); o=lambda n,r=1:rd(f'{GI}/{n}.mp3',r)
# ── 방울 ──
MOD=np.array([1,1.51,1.98,2.44,3.02,3.71,4.33,5.2])
def ding(f0,d,br=.6):
    t=T(d); x=np.zeros(len(t))
    for k,m in enumerate(MOD):
        f=f0*m*(1+R.normal(0,.012)); 
        if f>17000: break
        a=R.uniform(.25,1)*br**(k*.8); tau=d*.30/(1+k*.55); x+=a*np.sin(6.2832*f*t+R.random()*6.28)*np.exp(-t/tau); x+=.35*a*np.sin(6.2832*f*1.0035*t+R.random()*6.28)*np.exp(-t/tau/.9)
    return x
def jingle(f0,d,hits,dec=.35,spread=.5,body=1):
    """속에 든 구슬이 튀며 울리는 방울"""
    o_=np.zeros(int((d+.4)*SR)); t=0; a=1; nz=int(.0016*SR)
    for i in range(hits):
        x=ding(f0,min(d,.55+.9*body*R.random()),.62)*a; x[:nz]+=R.normal(0,1,nz)*a*1.3*np.linspace(1,0,nz); add(o_,x,t); t+=R.exponential(spread/ (1+i*.12))*(.25+.75*i/hits)+.012; a*=(1-dec*R.uniform(.35,1)*.55)
    return hp(o_,f0*.55)
def cluster(fs,d,hits,**k):
    o_=np.zeros(int((d+.6)*SR)); 
    for f in fs: add(o_,jingle(f*R.uniform(.96,1.04),d,hits+int(R.integers(3)),**k),R.random()*.09,R.uniform(.5,1))
    return o_
for i in range(3): save(f'bell_s{i}',rev(cluster([3300,3900,4600][:2+i%2],1.2,7,spread=.06),.22),.7)
for i in range(3): save(f'bell_m{i}',rev(cluster([1650,2050,2480][i%2:],1.7,7,spread=.08),.26),.75)
for i in range(2): save(f'bell_b{i}',rev(cluster([610+60*i,905],2.6,5,spread=.14,body=2),.34,FORL),.8)
x=np.zeros(int(10*SR)); 
for k in range(95): t=R.random()**1.25*8.6; add(x,jingle(R.choice([1500,1900,2300,2900,3500,4200,780])*R.uniform(.93,1.07),1.2,int(R.integers(4,10)),spread=.05),t,R.uniform(.15,1)*min(1,.25+t*.55))
save('panic',rev(x,.4,FORL)[:int(10*SR)],.85,72)
t=T(5); x=sum(a*np.sin(6.2832*f*t)*np.exp(-t/d) for a,f,d in((1,2410,1.5),(.5,4960,.8),(.35,2422,1.4),(.25,7300,.4))); save('furin',rev(x,.3),.5)
# ── 발소리, 가지, 끌리는 소리 ──
def grains(d,dens,f0,f1,dec=(.0008,.004),env=None):
    x=np.zeros(int(d*SR)+3000); n=R.poisson(dens*d); 
    for t in R.random(n)*d:
        e=1 if env is None else env[min(len(env)-1,int(t*SR))]
        if e<.02: continue
        L=int(R.uniform(*dec)*SR*5); k=np.exp(-np.arange(L)/(L/5)); q=R.normal(0,1,L)*k; c=R.uniform(f0,f1); q=q*np.sin(6.2832*c*np.arange(L)/SR+R.random()*6); add(x,q,t,e*R.random()**2)
    return x[:int(d*SR)]
def thump(f,d,a=1): t=T(d); return a*np.sin(6.2832*(f*t+f*.6*.02*(1-np.exp(-t/.02))))*np.exp(-t/(d*.22))
def step(kind,i):
    d=.42; t=T(d); e=np.exp(-((t-.045)/.03)**2)+.75*np.exp(-((t-.17-R.random()*.03)/.045)**2)
    if kind=='leaf': x=grains(d,1500,1200,7500,env=e)*.9+bp(N(d),900,5200)*e*.10+thump(75,d,.55); return x
    if kind=='soil': return grains(d,520,500,3200,env=e)*.45+lp(N(d),520)*e*.55+thump(68,d,.9)
    if kind=='tatami': return bp(N(d),900,3800)*e*.10+lp(N(d),260)*e*.8+thump(88,d,.7)
for i in range(5): save(f'leaf{i}',np.tanh(norm(step('leaf',i))*3.2),.6,56)
for i in range(4): save(f'soil{i}',np.tanh(norm(step('soil',i))*1.8),.6,56)
for i in range(3): save(f'tatami{i}',step('tatami',i),.5,56)
for i in range(4):
    d=.9; x=np.zeros(int(d*SR)); n=2+i%3
    for k in range(n): L=int(.05*SR); q=N(.05)[:L]*np.exp(-np.arange(L)/(.004*SR)); c=R.uniform(700,2100); q=q+1.6*np.sin(6.2832*c*np.arange(L)/SR)*np.exp(-np.arange(L)/(.007*SR)); add(x,q,.02+k*R.uniform(.02,.09)+(.12 if k==n-1 else 0),(1 if k==n-1 else .4))
    x+=grains(d,400,900,5200,env=np.exp(-T(d)/.16))*.5; save(f'snap{i}',rev(np.tanh(norm(x)*3),.32,FORL),.85)
def leafdrag(d,sw):
    t=T(d); e=np.zeros(len(t)); 
    for a,b,g_ in sw: e+=g_*np.clip((t-a)/.35,0,1)*np.clip((b-t)/.6,0,1)
    e*=slow(d,7,.45,1); x=grains(d,2600,900,6200,env=e)*.75+bp(N(d),700,3800)*e*.12+lp(N(d),130)*e*1.0; return x
save('drag0',rev(leafdrag(6.5,[(0,2.6,1),(3.1,5.9,.8)]),.35,FORL),.8,72); save('drag1',rev(leafdrag(6,[(0,4.6,1)]),.35,FORL),.8,72)
# 비늘: 규칙적으로 밀리는 배비늘 + 낙엽 + 낮은 울림
d=9.2; t=T(d); sl=(.5+.5*np.sin(6.2832*.625*t+.6*np.sin(6.2832*.25*t)))**1.4; e=.22+.78*sl; tick=np.zeros(len(t)); k=0.
while k<d-.05: i=int(k*SR); L=int(.007*SR); tick[i:i+L]+=R.normal(0,1,L)[:len(tick)-i]*np.exp(-np.arange(L)/(.0013*SR))*e[i]*R.uniform(.5,1); k+=1/(38+46*e[i])*R.uniform(.8,1.2)
x=bp(tick,1800,8200)*1.3+bp(N(d),2400,7800)*e*.11+grains(d,900,1000,5200,env=e)*.55+lp(N(d),95)*(.3+.7*e)*1.5+bp(N(d),180,420)*e*.18; save('scale',x,.8,72,loop=8)
def tapw(f,a=1): L=int(.11*SR); t=np.arange(L)/SR; return a*(np.sin(6.2832*f*t)*np.exp(-t/.014)+.6*np.sin(6.2832*f*2.7*t)*np.exp(-t/.007)+R.normal(0,1,L)*np.exp(-t/.0016)*.7)
for i in range(2):
    x=np.zeros(int(1.6*SR)); q=0
    for k in range(6): add(x,tapw(R.uniform(330,520)),q,R.uniform(.55,1)); q+=[.085,.07,.16,.08,.21,.1][(k+i*2)%6]*R.uniform(.85,1.2)
    save(f'tap{i}',rev(x,.35,FORL),.8)
# ── 곤충 ──
def suzu(d,f=4300): t=T(d); e=np.clip(t/.25,0,1)*np.clip((d-t)/.5,0,1); am=.5+.5*np.sin(6.2832*31*t); return np.sin(6.2832*(f*t)+.7*np.sin(6.2832*31*t))*am**1.5*e*(.7+.3*np.sin(6.2832*2.1*t))
def korogi(f=3700,n=9): 
    x=np.zeros(int(1.4*SR)); 
    for k in range(n): L=int(.045*SR); t=np.arange(L)/SR; add(x,np.sin(6.2832*(f*(1-.05*t/.045))*t)*np.sin(np.pi*t/.045)**1.2,k*.075,.35+.65*np.sin(np.pi*(k+1)/(n+1)))
    return x
def pan(st,x,t,p,gn): a=(p+1)*np.pi/4; add(st[0],x,t,gn*np.cos(a)); add(st[1],x,t,gn*np.sin(a))
D=17.2; st=np.zeros((2,int(D*SR))); c=g('crickets'); c=hp(c,1800); cc=np.concatenate([c[:int(10.4*SR)],c[:int(7*SR)]])[:int(D*SR)]; st[0,:len(cc)]+=cc*.8; c2=np.roll(cc,int(4.3*SR)); st[1,:len(c2)]+=c2*.8
for tt,p,f in((.4,-.7,4350),(3.0,-.7,4350),(5.6,-.72,4340),(1.8,.6,4120),(5.0,.62,4120),(8.4,-.7,4350),(10.9,-.7,4350),(9.6,.6,4125),(12.8,.6,4125),(14,-.7,4350)): pan(st,rev(suzu(2.1,f),.25),tt,p,.055)
for tt in np.arange(.7,16,1.9): pan(st,rev(korogi(3650+R.normal(0,25)),.3),tt+R.random()*.5,.15,.06)
for tt in np.arange(1.5,16,2.7): pan(st,rev(korogi(3950,7),.5,FORL),tt+R.random()*.8,-.35,.035)
w=np.stack([lp(N(D),420)*slow(D,.35,.25,1),lp(N(D),420)*slow(D,.35,.25,1)]); st+=w*.045; save('amb_night1',st,.62,112,loop=16)
def minmin(f=4050):
    seq=[(.9,1)]+[(.42,.9)]*5+[(1.5,.8)]; x=np.zeros(int(6.2*SR)); q=0
    for L,a in seq: t=T(L); e=np.clip(t/.05,0,1)*np.clip((L-t)/.09,0,1)*(.55+.45*np.sin(np.pi*t/L)); fr=f*(1+.028*np.sin(np.pi*t/L)-.02*(t/L)); ph=6.2832*np.cumsum(fr)/SR; am=(.55+.45*np.sign(np.sin(6.2832*165*t)))*(.8+.2*np.sin(6.2832*82*t)); add(x,(np.sin(ph)+.35*np.sin(2*ph+.4)+.25*np.sin(.5*ph))*am*e,q,a); q+=L+.05
    return bp(x,1900,9500)
def abura(d): t=T(d); x=bp(N(d),4200,9800)*(.55+.45*np.sin(6.2832*97*t+2*np.sin(6.2832*.8*t)))*(.6+.4*np.sin(6.2832*11*t)**2); return x
st=np.zeros((2,int(D*SR))); 
for p,gn in((-.8,.12),(.7,.10),(.05,.07)): pan(st,abura(D)*slow(D,.3,.35,1),0,p,gn)
for tt,p,gn,f in((.2,-.55,.20,4050),(6.9,-.55,.19,4050),(3.6,.7,.10,4260),(10.4,.7,.10,4260),(5.4,.1,.05,3920),(11.3,-.2,.055,3920)): pan(st,rev(minmin(f),.3 if gn>.12 else .7,FORL),tt,p,gn)
st+=np.stack([lp(N(D),300),lp(N(D),300)])*.03; save('amb_day',st,.55,112,loop=16)
def higu(d=5.2,f=3950): 
    x=np.zeros(int((d+.3)*SR)); q=0; 
    while q<d: k=q/d; L=.055; t=T(L); fr=f*(1.03-.10*k); add(x,np.sin(6.2832*fr*t+.3*np.sin(6.2832*fr*.5*t))*np.sin(np.pi*t/L)**.8,q,np.sin(np.pi*min(1,k*1.05+.04))**.6); q+=1/(12.5-5.5*k)
    return x
st=np.zeros((2,int(D*SR))); [pan(st,rev(higu(R.uniform(4.6,5.8),f),.55,FORL),tt,p,gn) for tt,p,f,gn in((.5,-.6,3950,.5),(4.2,.7,3760,.35),(7.6,-.1,4080,.22),(10.2,-.65,3950,.45),(12.0,.65,3780,.3))]; st+=np.stack([lp(N(D),350)*slow(D,.3,.3,1),lp(N(D),350)*slow(D,.3,.3,1)])*.06; save('amb_dusk',st,.5,96,loop=16)
# 둘째 밤: 벌레 대신 물방울, 낮은 바람, 나무 삐걱임
D=25.2; st=np.zeros((2,int(D*SR))); 
for c in(0,1): st[c]+=lp(N(D),190)*slow(D,.25,.3,1)*.55+bp(N(D),350,900)*slow(D,.2,.0,1)**2*.10
for _ in range(34):
    L=.10; t=T(L); f=R.uniform(700,1900); x=np.sin(6.2832*(f*t+f*2.2*t*t))*np.exp(-t/.016); pan(st,rev(x,.6,FORL),R.random()*23,R.uniform(-.9,.9),R.uniform(.02,.10))
ck=lp(g('creak2',.62),1500); [pan(st,rev(ck,.6,FORL),tt,p,.35) for tt,p in((4.2,-.8),(15.5,.75))]; save('amb_night2',st,.6,104,loop=24)
# ── 음악과 긴장 ──
D=21.2; t=T(D); st=np.zeros((2,len(t)))
for c in(0,1):
    for f,a in((41.2,1),(43.65,.8),(61.74,.5),(82.6,.28),(87.1,.22)): st[c]+=a*np.sin(6.2832*f*(1+.0009*(c*2-1))*t+R.random()*6)*slow(D,.22,.35,1)
    v=N(D); st[c]+=(bp(v,520,680)*.5+bp(v,980,1180)*.3)*slow(D,.3,0,1)**2*.55
save('dread',st,.7,80,loop=20)
def saw(f,t,n=14): return sum(np.sin(6.2832*f*k*t+k*.7)/k for k in range(1,n+1))
D=13.2; t=T(D); st=np.zeros((2,len(t)))
for c in(0,1):
    for f in(587.3,622.3,659.3,698.5,739.9): vb=1+.004*np.sin(6.2832*R.uniform(4.6,6.2)*t+R.random()*6); ph=np.cumsum(f*(1+R.normal(0,.003))*vb)/SR; st[c]+=sum(np.sin(6.2832*ph*k+k)/k**1.1 for k in range(1,8))*(.6+.4*np.sin(6.2832*R.uniform(8,11)*t))*slow(D,.8,.2,1)
save('tense',np.stack([bp(q,500,5200) for q in st]),.55,80,loop=12)
def drum(f=52,d=1.1,a=1): t=T(d); return a*(np.sin(6.2832*(f*t+f*.09*(1-np.exp(-t/.028))*1.0))*np.exp(-t/(d*.26))+lp(N(d),900)*np.exp(-t/.018)*.55)
def lowstr(f,L): t=T(L); return lp(saw(f,t,18)*(.35+.65*(np.sin(6.2832*9.3*t)>-.2))*np.clip(t/.01,0,1)*np.clip((L-t)/.03,0,1),780)
def chase(b,extra):
    n=16; D=b*n; st=np.zeros((2,int((D+1.4)*SR))); pt=[1,0,.55,.8,0,.6,1,.45,.9,0,.6,.85,.5,.6,1,.8]
    for r in range(2):
        for k,a in enumerate(pt): 
            if a and k*b+r*D<D+1.2: pan(st,drum(R.choice([50,53,64 if k%4==3 else 50])),k*b+r*D,(-.3 if k%2 else .25),a)
        for k in range(n): 
            if k*b+r*D<D+1.2: pan(st,lowstr([55,55,58.27,55,55,51.9,55,58.27][k%8],b*.96),k*b+r*D,.0,.34)
        for k in(2,7,10,15): 
            if k*b+r*D<D+1.2: pan(st,jingle(2100,.9,6,spread=.04),k*b+r*D,R.uniform(-.7,.7),.12)
        if extra:
            for f in(311.1,329.6,466.2,493.9): 
                if r==0: t=T(D+1.3); q=bp(saw(f*(1+.002*np.sin(6.2832*5.5*t)),t,10),300,4200)*(.4+.6*(np.sin(6.2832*(1/b)*t)>0))*(.4+.6*np.clip(t/D,0,1)); pan(st,q,0,R.uniform(-.6,.6),.07)
    return st,D
s_,L=chase(.215,0); save('chase1',s_,.85,96,loop=L); s_,L=chase(.195,1); save('chase2',s_,.88,96,loop=L)
def pluck(f,d=4,br=.5):
    n=int(SR/f); x=np.zeros(int(d*SR)); x[:n]=lp(R.normal(0,1,n),1500+5200*br,1); a=np.zeros(n+2); a[0]=1; k=.9965 if f<300 else .994; a[n]=-k*.5; a[n+1]=-k*.5; y=lfilter([1],a,x); t=T(d); return hp(y,70)*np.exp(-t/(d*.42))+thump(f*.5,.12,.10*0+.02)[0]*0
NT=lambda m:440*2**((m-69)/12)
def tune(seq,D,w=.45,low=()):
    st=np.zeros((2,int((D+4)*SR))); 
    for tt,m,a in seq: pan(st,rev(pluck(NT(m)*(1+R.normal(0,.0012)),5,.35+.4*a),w,FORL),tt+R.normal(0,.012),R.uniform(-.35,.35),a*.8); 
    for tt,m,a in low: pan(st,rev(pluck(NT(m),6,.15),w,FORL),tt,0,a)
    return st
# 도솔계 음(미야코부시): D Eb G A Bb
A_=[(0,74,.8),(1.6,75,.5),(2.4,74,.6),(4.2,69,.7),(7,70,.5),(7.8,69,.6),(9.6,67,.6),(11,62,.8),(15,74,.6),(16.4,79,.7),(18,75,.5),(18.8,74,.6),(21,70,.5),(22,69,.7),(25,63,.45),(26,62,.8)]
st=tune(A_,32,.55,[(0,38,.8),(11,38,.7),(15,43,.6),(26,38,.8)]); D=33.1; st=st[:,:int(D*SR)]; w=np.stack([bp(o('wind')[:int(12*SR)],120,1500)]*1)[0]; 
for c in(0,1): q=np.tile(np.roll(w,c*90000),4)[:st.shape[1]]; st[c]+=q*.35+lp(N(D),110)*slow(D,.2,.2,1)[:st.shape[1]]*.25
for tt in(12.9,29): pan(st,rev(cluster([2050,2600],1.5,6,spread=.12),.7,FORL),tt,.4,.10)
save('title',st,.6,96,loop=32)
B_=[(0,62,.7),(1.2,69,.7),(2.4,74,.7),(4.6,72,.5),(5.8,69,.7),(8,67,.6),(9.2,69,.6),(12,62,.7),(13.2,65,.5),(14.4,67,.7),(17,69,.7),(18.2,74,.8),(20.6,77,.6),(22,74,.7),(25,69,.6),(27,62,.8)]
save('end_warm',tune(B_,30,.5,[(0,38,.7),(8,41,.6),(12,38,.7),(17,43,.6),(27,38,.8)]),.62,88)
C_=[(0,62,.6),(3.4,63,.45),(4.6,62,.55),(9,57,.6),(13.4,58,.4),(14.6,57,.55),(19.5,50,.7),(25,51,.45),(26.6,50,.7)]; st=tune(C_,30,.75,[(0,26,.5),(9,33,.4),(19.5,26,.6)]); t=T(34)[:st.shape[1]]; st+=np.stack([sum(np.sin(6.2832*f*t+k)*.05*np.clip(t/6,0,1)*np.clip((32-t)/6,0,1) for k,f in enumerate((73.4,77.8,110))) for _ in(0,1)]); save('end_cold',st,.62,88)
# ── 괴물 목소리 ──
def pad(x,n): return np.concatenate([x,np.zeros(max(0,n-len(x)))])[:n]
n=int(4.6*SR); a=pad(o('scream',.60),n); b=pad(g('scream2',.52),n); t=np.arange(n)/SR; ring=np.sin(6.2832*37*t); hs=bp(R.normal(0,1,n),1800,6500)*np.clip(t/.08,0,1)*np.exp(-t/1.3); x=norm(a)*.8*(1+.5*ring)+norm(b)*.75+norm(hs)*.28+norm(lp(R.normal(0,1,n),120))*.5*np.exp(-t/1.6); x=np.tanh(x*1.4); save('scream',rev(x,.4,FORL),.95,96)
save('scream_far',rev(lp(x,1100),.9,FORL),.7,64)
x=g('gbreath',.62); x=norm(x)+.4*norm(bp(R.normal(0,1,len(x)),2200,6200)*np.interp(np.arange(len(x)),np.linspace(0,len(x),9),[0,.3,1,.8,.4,.7,1,.5,0])); save('mbreath',x,.8,64)
save('moan',rev(o('moan1',.78),.7,FORL),.7,64); save('moan2',rev(o('moan1',.62)[::-1].copy(),.8,FORL),.65,64)
n=int(1.7*SR); t=np.arange(n)/SR; x=norm(pad(o('sting2',1),n))*.7+norm(pad(g('rip',.7),n))*.5+norm(pad(cluster([1500,1900,2600],1.2,9,spread=.03),n))*.45+norm(pad(o('scream',.7),n))*.45*np.exp(-t/.5); save('grab',rev(np.tanh(x*1.3),.25),.95,96)
d=4.5; t=T(d); x=thump(38,d,1)+lp(N(d),160)*np.exp(-t/1.4)*.7+sum(np.sin(6.2832*f*t+f)*np.exp(-t/1.7) for f in(65.4,69.3,98))*.22; save('low',rev(x,.5,FORL),.8,64)
d=3.2; t=T(d); x=sum(np.sin(6.2832*(f*(1-.05*t/d))*t)*np.exp(-((t-.9)/.8)**2) for f in(880,932,988,1865))*.3+bp(N(d),2500,8000)*np.exp(-((t-.8)/.5)**2)*.18; save('seen',rev(x,.8,FORL),.6,64)
d=3.6; t=T(d); x=bp(N(d),300,2600)*np.clip(t/3.2,0,1)**3*.8+sum(np.sin(6.2832*np.cumsum(f*(1+.35*(t/d)**2))/SR) for f in(147,156,233))*np.clip(t/3.2,0,1)**2.5*.3; x[int(3.3*SR):]*=np.linspace(1,0,len(x)-int(3.3*SR)); save('rise',x,.6,64)
# ── 물건 ──
def wood(f,a=1,d=.35): t=T(d); return a*(np.sin(6.2832*f*t)*np.exp(-t/.035)+.6*np.sin(6.2832*f*2.31*t)*np.exp(-t/.018)+.35*np.sin(6.2832*f*4.1*t)*np.exp(-t/.009)+N(d)*np.exp(-t/.002)*.7)
for i,f in enumerate((640,720,560)): x=np.zeros(int(.6*SR)); add(x,wood(f),0); add(x,wood(f*1.13,.45),.055+.02*i); save(f'stick{i}',rev(x,.15),.7)
x=np.zeros(int(1.0*SR)); [add(x,wood(f,a),tt) for f,a,tt in((610,1,0),(690,.7,.11),(560,.5,.19),(740,.32,.25),(650,.2,.30))]; save('drop',rev(x,.2),.8); x=np.zeros(int(2.2*SR)); add(x,wood(480,.9),0); add(x,ding(392,2.0,.35),.02,.22); add(x,ding(588,1.8,.3),.03,.12); save('set',rev(x,.4),.7); save('tock',wood(900,1,.12),.35,56); save('ok',rev(wood(430,1,.3),.3),.5,56)
x=np.zeros(int(2.2*SR)); add(x,norm(g('creak',.8)[:int(1.3*SR)]),0,.8); add(x,norm(o('drawer',.8)),.5,.6); add(x,thump(80,.5,1),1.25,.7); add(x,wood(260),1.27,.5); save('lid',rev(x,.25),.8)
x=np.zeros(int(1.2*SR)); add(x,norm(o('cloth')),0,.6); add(x,norm(hp(g('chain'),300)),.05,.35); add(x,cluster([2300,3100],.9,6,spread=.05),.06,.10); save('climb',rev(x,.2),.75)
x=np.zeros(int(1.3*SR)); add(x,norm(g('rip')),0,.9); add(x,norm(g('chain2')),.05,.5); add(x,cluster([1900,2600,3300],1,8,spread=.04),.02,.16); save('snag',rev(x,.2),.85); x=step('leaf',0); x=pad(x*1.2+thump(58,.42,1.4),int(.8*SR)); save('land',x,.8)
for a_,b_,r_,p_ in(('cloth',o,1,.6),('door_slide',o,1,.8),('drawer',o,1,.75),('clink',o,1,.45),('ring',o,.92,.75),('latch',o,1,.5)): save(a_,rev(b_(a_,r_),.12),p_,64)
for a_,n_,r_,p_ in(('paper','paper',1,.55),('click','click',1,.5),('pant','pant',1.12,.6),('static','static',1,.35)): save(n_,rev(g(a_,r_),.05),p_,64)
h=g('heart'); save('heart',h,.9,56); x=np.zeros(int(1.0*SR)); add(x,tapw(1250,.7),0); add(x,wood(210,.5,.5),.0,.5); save('tick',rev(x,.15)[:int(.9*SR)],.5,56); x=np.zeros(int(.5*SR)); add(x,norm(o('cloth',1.2)),0,.8); add(x,N(.2)*np.exp(-T(.2)/.05)*.05,.05); save('strain',x,.55,56)
save('creak',rev(g('creak',.8),.25),.6,64)
# 트럭
d=16; t=T(d); rpm=np.interp(t,[0,1.2,3,5,9,16],[11,11,15,19,22,24]); ph=np.cumsum(rpm*2)/SR; pul=np.exp(-((ph%1)*7))*(1+.25*np.sin(6.2832*ph*.5)); e=np.interp(t,[0,.8,4,10,16],[0,.8,1,.55,.12]); x=(lp(pul-pul.mean(),320)*1.6+lp(pul*N(d),900)*.5+bp(pul*N(d),900,2600)*.10+lp(N(d),90)*.5)*e; save('truck',rev(x,.25,FORL),.75,72)
json.dump(META if not ONLY else {**json.load(open(OUT+'/loops.json')),**META},open(OUT+'/loops.json','w')); print('합계',sum(os.path.getsize(OUT+'/'+f) for f in os.listdir(OUT))//1024,'KB')
