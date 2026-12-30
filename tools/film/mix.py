"""Mixes the film's sound: music, effects, the app's own tones and lines from the course. Run by render.js."""
import re, subprocess, sys
import numpy as np
R=48000;N=32*R
def decode(data):
    d=subprocess.run(['ffmpeg','-loglevel','error','-i','-','-ac','2','-ar',str(R),'-f','f32le','-'],input=data,capture_output=True,check=True).stdout
    return np.frombuffer(d,'f4').reshape(-1,2).copy()
def load(n):return decode(open(f'tools/film/sounds/{n}.mp3','rb').read())
RECORDINGS=dict(l.split(': {',1) for l in open('course/recordings.yaml',encoding='utf8') if ': {' in l)
def line(text):
    voice,number=re.search(r'voice: (\w+).*number: (\d+)',RECORDINGS[text]).groups();return decode(open(f'voice/{voice}/{int(number):04}.mp3','rb').read())
fx=np.zeros((N,2));vo=np.zeros((N,2))
def put(bus,x,at,db=0,pan=0):
    i=int(at*R);x=x[:max(0,N-i)]*10**(db/20)*np.array([min(1,1-pan),min(1,1+pan)]);bus[i:i+len(x)]+=x
# The app's own sounds, from web/src/audio/effects.ts: (pitch, at, length, shape, volume)
def tone(f,at,l,s,v):
    n=int((l+.02)*R);t=np.arange(n)/R;ph=f*t%1
    w={'sine':np.sin(2*np.pi*ph),'triangle':1-4*np.abs((ph+.25)%1-.5),'saw':2*ph-1}[s]
    a=np.where(t<.012,t/.012*v,v*(.001/v)**np.clip((t-.012)/(l-.012),0,1));x=np.zeros((int(at*R)+n,2));x[int(at*R):]+=(w*a)[:,None];return x
def chord(ts):
    ts=[tone(*t) for t in ts];x=np.zeros((max(map(len,ts)),2))
    for t in ts:x[:len(t)]+=t
    return x
bell=lambda f,a,l:(f,a,l,'triangle',.16);buzz=lambda f,a,l:(f,a,l,'saw',.07)
tap=chord([(520,0,.06,'sine',.08)]);right=chord([bell(660,0,.14),bell(990,.09,.24)]);wrong=chord([buzz(230,0,.18),buzz(170,.13,.26)]);win=chord([bell(523,0,.2),bell(659,.11,.2),bell(784,.22,.2),bell(1047,.33,.6)])
land=load('land');flap=land[int(.5*R):int(.8*R)].copy();n=len(flap);flap*=np.minimum(1,np.minimum(np.arange(n),n-np.arange(n))/(.03*R))[:,None]
for i,t in enumerate((.5,.87,1.24,1.61)):put(fx,flap,t,11-i,-.7+i*.25)
put(fx,land[int(.6*R):],1.95,7,.2)
cl=load('clatter');clack=cl[int(.53*R):int(.68*R)].copy();n=len(clack);clack*=np.minimum(1,np.minimum(np.arange(n)/(.002*R),(n-np.arange(n))/(.05*R)))[:,None]
def rattle(at,k,db):
    for i in range(k):
        r=1+.05*np.sin(i*2.3);j=(np.arange(int(n/r))*r).astype(int);put(fx,clack[j],at+i*.083-i*i*.0012,db-(i%2)*3-i*.4,.2)
rattle(2.55,7,-3);rattle(29.02,6,-9)
wh=load('whoosh')
for t in (6.35,13.95,14.35,21.0,24.55,28.0):put(fx,wh,t,12)
for t in (6.95,9.4,11.9):put(fx,chord([bell({6.95:523,9.4:587,11.9:659}[t],0,.22)]),t,1)
put(fx,tap,15.72,8);put(fx,tap,16.45,8);put(fx,wrong,16.52,5);put(fx,tap,18.55,4);put(fx,right,18.85,3)
for i,f in enumerate((523,587,659,698,784,880,988)):put(fx,chord([bell(f,0,.26)]),25.3+i*.28,0,-.5+i*.16)
put(fx,win,28.6,3)
for n,t,db in (('labas',3.2,5),('graži katė',7.35,5.5),('aš matau katę',9.8,4.5),('trys katės',12.25,6),('knyga yra ant stalo',19.0,6.5),('obuolys',21.75,6.5),('saulė',22.95,5),('ačiū',23.95,8)):put(vo,line(n),t,db)
m=load('music')[:N];m=np.pad(m,((0,N-len(m)),(0,0)))
env=np.sqrt(np.convolve((vo**2).mean(1),np.ones(2400)/2400,'same'));on=(env>.006).astype(float)
sm=np.convolve(on,np.hanning(int(.36*R))/np.hanning(int(.36*R)).sum(),'same');duck=10**(-9*np.clip(sm*1.4,0,1)/20)
x=m*.42*duck[:,None]+fx+vo;
f=int(.35*R);x[-f:]*=np.linspace(1,0,f)[:,None]
x.astype('f4').tofile(sys.argv[1])
