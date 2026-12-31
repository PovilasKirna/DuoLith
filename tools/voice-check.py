# Finds clips that are too short, too long, silent, or have a long gap or noise after the words.
import json,subprocess,re,os,sys
from concurrent.futures import ThreadPoolExecutor as T
R=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'voice/');L=[]
for w in ['rima','alice','george','jessica','will']:
    p=R+w+'/index.json'
    if os.path.exists(p):
        for x in json.load(open(p)).values(): L.append((w,x['text'],f"{R}{w}/{x['n']:04d}.mp3"))
def a(l):
    o=subprocess.run(['ffmpeg','-hide_banner','-i',l[2],'-af','silencedetect=n=-42dB:d=0.12,volumedetect','-f','null','-'],capture_output=True,text=True).stderr
    h,m,s=re.search(r'Duration: (\d+):(\d+):([\d.]+)',o).groups();d=int(m)*60+float(s)
    st=[float(x) for x in re.findall(r'silence_start: (-?[\d.]+)',o)];en=[float(x) for x in re.findall(r'silence_end: ([\d.]+)',o)]
    lead=en[0] if st and st[0]<=.03 and en else 0
    tail=d-st[-1] if len(st)>len(en) or (en and en[-1]>=d-.08) else 0
    gaps=[round(e-s,2) for s,e in zip(st,en) if s>.03 and e<d-.08]
    return l+(d,lead,tail,max(gaps,default=0),float(re.search(r'mean_volume: (-?[\d.]+)',o)[1]))
rows=list(T(4).map(a,L));import statistics as S
r=[(x,(x[3]-x[4]-x[5])/len(x[1])) for x in rows];med=S.median(v for _,v in r);print(len(rows),'clips, median',round(med*1000),'ms per letter')
for w in ['rima','alice','george','jessica','will']:
    q=[x for x in rows if x[0]==w];print(w,len(q),'mean volume',round(S.mean(x[7] for x in q),1),'dB, from',min(x[7] for x in q),'to',max(x[7] for x in q))
for x,v in r:
    speech=x[3]-x[4]-x[5];exp=.28+.062*len(x[1]);why=[]
    if speech<exp*.5:why.append('short')
    if speech>exp*1.7:why.append('long')
    if x[6]>.75:why.append(f'gap {x[6]}')
    if x[7]<-32:why.append('quiet')
    if why:print(x[0],repr(x[1]),round(speech,2),'s expected',round(exp,2),why,x[2][-8:])
