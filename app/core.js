const $=i=>document.getElementById(i);
const h=(t,p={},...k)=>{const e=document.createElement(t);for(const a in p)a in e&&a!=='list'?e[a]=p[a]:e.setAttribute(a,p[a]);e.append(...k.flat().filter(x=>x!=null));return e};
let fix={},recs={},db=null,loaded=false,edit=false,sound=true;
const get=id=>({...ITEMS.find(i=>i.id===id),...(fix[id]||{})});
const plain=s=>s.replace(/[\[\]]/g,'');
const norm=s=>s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
const fold=s=>norm(s).normalize('NFD').replace(/\p{M}/gu,'');
const answers=o=>[plain(o.lt),...(o.alt||'').split(';')].map(s=>s.trim()).filter(Boolean);
const opts=o=>o.opts.split(',').map(s=>s.split('=').map(x=>x.trim())).filter(a=>a[0]);
const gapOf=o=>{const m=o.lt.match(/^(.*?)(\S*)\[(.+?)\](.*)$/);return m&&{pre:m[1],stem:m[2],end:m[3],post:m[4]}};
const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
// forgive a missing mark (aciu for ačiū), never a wrong one: dieną for diena is another case
const slip=(t,a)=>{t=norm(t);a=norm(a);return t.length===a.length&&[...t].every((c,i)=>c===a[i]||c===fold(a[i]))};
function judge(text,o,strict,heard){
  const acc=heard?[plain(o.lt)]:answers(o),n=norm(text);
  if(acc.some(a=>norm(a)===n))return{ok:true};
  const f=!strict&&acc.find(a=>slip(text,a));
  if(f)return{ok:true,note:'Right. Watch the letters: '+f};
  const A=n.split(' '),B=norm(acc[0]).split(' ');
  if(A.length===B.length){const d=A.map((a,i)=>[a,B[i]]).filter(([a,b])=>a!==b);
    const near=([a,b])=>{a=fold(a);b=fold(b);let i=0;while(i<a.length&&a[i]===b[i])i++;return i>=3&&i>=Math.max(a.length,b.length)*.5};
    if(d.length&&d.every(near))return{ok:false,note:'Right word'+(d.length>1?'s':'')+', wrong ending: '+d.map(([a,b])=>a+' should be '+b).join(', ')+'.'}}
  return{ok:false}}

/* sound */
let ac;const actx=()=>{ac??=new(window.AudioContext||webkitAudioContext)();if(ac.state!=='running')ac.resume().catch(()=>{});return ac};
const cache={};let src;
const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)};
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function pcm(id){const r=recs[id];if(!r||!db)return null;const key=id+r.take;
  if(!cache[key])cache[key]=(async()=>{const ps=await Promise.all(Array.from({length:r.n},(_,i)=>db.doc(`recs/${id}/${r.take}/${i}`).get()));if(ps.some(p=>!p.exists))throw Error('missing');const us=ps.map(p=>un64(p.data().b)),out=new Uint8Array(us.reduce((a,u)=>a+u.length,0));let o=0;for(const u of us){out.set(u,o);o+=u.length}return new Int16Array(out.buffer)})().catch(e=>{delete cache[key];throw e});
  return cache[key]}
async function play(id){try{const c=actx(),d=await pcm(id);if(!d)return;const b=c.createBuffer(1,d.length,recs[id].rate),ch=b.getChannelData(0);for(let i=0;i<d.length;i++)ch[i]=d[i]/32768;try{src?.stop()}catch{}src=c.createBufferSource();src.buffer=b;src.connect(c.destination);src.start();return true}catch{return false}}
const RATE=24000;
async function clean(blob){
  const a=await actx().decodeAudioData(await blob.arrayBuffer());
  const off=new OfflineAudioContext(1,Math.max(1,Math.ceil(a.duration*RATE)),RATE),s=off.createBufferSource();s.buffer=a;s.connect(off.destination);s.start();
  const x=(await off.startRendering()).getChannelData(0);let peak=0;for(const v of x)peak=Math.max(peak,Math.abs(v));
  if(peak<.01)throw Error('Nothing was heard. Check the microphone and try again.');
  const w=240,lim=Math.max(.006,peak*.05),loud=[];for(let i=0;i<x.length;i+=w){let q=0;const e=Math.min(x.length,i+w);for(let j=i;j<e;j++)q+=x[j]*x[j];if(Math.sqrt(q/(e-i))>lim)loud.push(i)}
  const st=Math.max(0,(loud[0]??0)-2880),en=Math.min(x.length,(loud.at(-1)??x.length)+w+4320);
  if(en-st>RATE*15)throw Error('That is over 15 seconds. Record one line at a time.');
  const out=new Int16Array(en-st),g=.89/peak;for(let i=st;i<en;i++)out[i-st]=Math.max(-1,Math.min(1,x[i]*g))*32767;return out}
async function saveRec(id,d){const old=recs[id],take='t'+Date.now().toString(36),u=new Uint8Array(d.buffer),P=180000,n=Math.ceil(u.length/P);
  for(let i=0;i<n;i++)await db.doc(`recs/${id}/${take}/${i}`).set({b:b64(u.subarray(i*P,(i+1)*P))});
  const meta={take,n,rate:RATE,secs:+(d.length/RATE).toFixed(2),text:plain(get(id).lt)};await db.doc('recs/'+id).set(meta);recs={...recs,[id]:meta};cache[id+take]=Promise.resolve(d);if(old)drop(id,old)}
const drop=(id,r)=>{for(let i=0;i<r.n;i++)db.doc(`recs/${id}/${r.take}/${i}`).delete().catch(()=>{})};


// Order: a studio recording, then the course's generated voices (voice.js), then the device's own Lithuanian voice.
let ltv=null;const voices=()=>{try{ltv=speechSynthesis.getVoices().find(v=>/^lt/i.test(v.lang))||null}catch{}};voices();try{speechSynthesis.addEventListener('voiceschanged',voices)}catch{}
// one recording serves every line with the same words: katė also voices kat[ė]
let vKey,vMap;const voice=id=>{if(recs[id])return id;if(vKey!==recs){vKey=recs;vMap={};for(const i in recs)vMap[norm(recs[i].text||'')]??=i}return vMap[norm(plain(get(id).lt))]};
const spoken=id=>SPOKEN[norm(plain(get(id).lt))];
const packs={},clips={};
const pack=f=>packs[f]??=fetch(`voice/${f}.mp3`).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer()}).catch(e=>{delete packs[f];throw e});
const clipOf=([f,at,n])=>clips[f+at]??=pack(f).then(b=>actx().decodeAudioData(b.slice(at,at+n))).catch(e=>{delete clips[f+at];throw e});
// Two ways to play: Web Audio, and one shared <audio> element. iPhones and iPads use the element first, since Web Audio there is muted by the ringer switch.
const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const mode=t=>{try{if(navigator.audioSession)navigator.audioSession.type=t}catch{}};
const el=new Audio();el.preload='auto';let elUrl,elOK=false;
const QUIET=URL.createObjectURL(new Blob([(()=>{const b=new ArrayBuffer(844),v=new DataView(b);[[0,0x52494646],[8,0x57415645],[12,0x666d7420],[36,0x64617461]].forEach(([o,x])=>v.setUint32(o,x));v.setUint32(4,836,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,8000,true);v.setUint16(32,1,true);v.setUint16(34,8,true);v.setUint32(40,800,true);new Uint8Array(b,44).fill(128);return b})()],{type:'audio/wav'}));
// Phones only allow sound that a tap has started, so the first tap plays a moment of silence on both.
function unlock(){try{mode('playback');const c=actx(),q=c.createBufferSource();q.buffer=c.createBuffer(1,1,22050);q.connect(c.destination);q.start()}catch{}
  if(!elOK&&el.paused){el.src=QUIET;el.play().then(()=>{elOK=true}).catch(()=>{})}}
addEventListener('click',unlock,true);
const running=async()=>{const c=actx();if(c.state!=='running')await Promise.race([c.resume(),new Promise(r=>setTimeout(r,400))]);if(c.state!=='running')throw Error('sound is '+c.state);return c};
const viaWeb=async(s,t)=>{const b=await clipOf(s),c=await running();if(t!==turn)return;try{src?.stop()}catch{}src=c.createBufferSource();src.buffer=b;src.connect(c.destination);src.start()};
const viaEl=async([f,at,n],t)=>{const b=await pack(f);if(t!==turn)return;const u=URL.createObjectURL(new Blob([b.slice(at,at+n)],{type:'audio/mpeg'}));el.src=u;if(elUrl)URL.revokeObjectURL(elUrl);elUrl=u;try{await el.play()}catch(e){if(t===turn)throw e}};
let turn=0;async function playClip(s){const t=++turn,why=[];for(const way of IOS?[viaEl,viaWeb]:[viaWeb,viaEl]){try{await way(s,t);return true}catch(e){why.push(e.name==='NotAllowedError'?'the browser blocked it':e.message||e.name)}}
  if(t===turn)toast('No sound: '+[...new Set(why)].join('; ')+'. Tap the speaker to try again.');return false}
let tt;function toast(m){let e=document.getElementById('toast');if(!e){e=document.createElement('div');e.id='toast';e.setAttribute('role','status');document.body.append(e)}e.textContent=m;e.hidden=false;clearTimeout(tt);tt=setTimeout(()=>e.hidden=true,7000)}
const hush=()=>{turn++;try{src?.stop()}catch{}el.pause()};
const canHear=id=>!!voice(id)||!!spoken(id)||!!ltv;
function say(id){const v=voice(id);if(v){turn++;return play(v)}const s=spoken(id);if(s)return playClip(s);if(!ltv)return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(plain(get(id).lt));u.voice=ltv;u.lang=ltv.lang;u.rate=.85;speechSynthesis.speak(u)}catch{}}
function tone(f,t,d,type='triangle',g=.16){const c=actx(),o=c.createOscillator(),v=c.createGain(),s=c.currentTime+t;o.type=type;o.frequency.value=f;v.gain.setValueAtTime(0,s);v.gain.linearRampToValueAtTime(g,s+.012);v.gain.exponentialRampToValueAtTime(.001,s+d);o.connect(v).connect(c.destination);o.start(s);o.stop(s+d+.02)}
const FX={tap(){tone(520,0,.06,'sine',.08)},ok(){tone(660,0,.14);tone(990,.09,.24)},no(){tone(230,0,.18,'sawtooth',.07);tone(170,.13,.26,'sawtooth',.07)},win(){[523,659,784,1047].forEach((f,i)=>tone(f,i*.11,i>2?.6:.2))}};
const fx=n=>{if(sound)try{FX[n]()}catch{}};
