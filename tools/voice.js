// Speaks course lines with ElevenLabs. The key is added by the network, never stored here.
// node tools/voice.js <books, e.g. 1-3> <max credits this run> [max lines]
// Four speakers take turns; lines whose words show the speaker's gender go to a matching voice.
// Lines already made are skipped, so it can be stopped and run again.
const vm=require('vm'),fs=require('fs'),{execFile}=require('child_process'),c={};vm.createContext(c);
vm.runInContext(fs.readFileSync('app/course.js','utf8')+';globalThis.r=[ITEMS,BOOKS]',c);
const WHO=[['alice','Xb7hH8MSUJpSbSDYk0k2','f'],['george','JBFqnCBsd6RMkjVDRZzb','m'],['jessica','cgSgspJ2msm6clMCkdW9','f'],['will','bIHbv24MWmeRgasZH58o','m']],MODEL='eleven_v4';
const F=/^(aš panaši|aš esu ona|mano vardas ona|norėčiau būti gydytoja)/,M=/^(aš panašus|esu drąsus|kartais būnu liūdnas|kada nors tapsiu muzikantu)/;
const key=s=>s.replace(/[\[\]]/g,'').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
const say=s=>{s=s.replace(/[\[\]]/g,'');s=s[0].toUpperCase()+s.slice(1);return /[.!?…]$/.test(s)?s:s+'.'};
const [I,B]=c.r,m=new Map(I.map(i=>[i.id,i])),[a,b]=(process.argv[2]||'1').split('-').map(Number),budget=+process.argv[3]||0,most=+process.argv[4]||1e9;
const file=w=>`voice/${w}/index.json`,done={},seen=new Set();for(const [w] of WHO){fs.mkdirSync('voice/'+w,{recursive:true});done[w]=fs.existsSync(file(w))?JSON.parse(fs.readFileSync(file(w))):{};for(const x of Object.values(done[w]))seen.add(key(x.text))}
const todo=[],met=new Set();let turn=0;
B.forEach((bk,n)=>bk.t.forEach(t=>t.ls.flat().forEach(id=>{const lt=m.get(id).lt,k=key(lt);if(met.has(k))return;met.add(k);let w=turn++%4;const g=F.test(k)?'f':M.test(k)?'m':0;if(g&&WHO[w][2]!==g)w=(w+1)%4;
 if(!seen.has(k)&&n+1>=a&&n+1<=(b||a))todo.push({k,text:say(lt),book:n+1,w})})));
const need=todo.reduce((s,x)=>s+x.text.length,0);console.log(todo.length,'lines to make, about',need,'credits;',WHO.map((w,i)=>w[0]+' '+todo.filter(x=>x.w===i).length).join(', '));if(!budget)process.exit();
const next={};for(const [w] of WHO)next[w]=Math.max(0,...Object.values(done[w]).map(d=>d.n))+1;
let spent=0,planned=0,made=0,stop='';const end=Date.now()+(+process.env.SECS||50)*1000;
const one=x=>new Promise(r=>{const [w,vid]=WHO[x.w],no=next[w]++,f=`voice/${w}/${String(no).padStart(4,'0')}.mp3`;
 execFile('curl',['-sS','-m','40','-o',f,'-w','%{http_code} %header{character-cost}','-H','Content-Type: application/json','--data-binary',JSON.stringify({text:x.text,model_id:MODEL,language_code:'lt'}),`https://api.elevenlabs.io/v1/text-to-speech/${vid}?output_format=mp3_44100_64`],(e,o)=>{
  const [code,cost]=(o||'').trim().split(' ');if(code==='200'&&!e){spent+=+cost||x.text.length;made++;done[w][x.k]={n:no,text:x.text,book:x.book};fs.writeFileSync(file(w),JSON.stringify(done[w],null,1))}
  else{stop=code+' '+(fs.existsSync(f)?fs.readFileSync(f,'utf8').slice(0,300):e);try{fs.unlinkSync(f)}catch{}}r()})});
(async()=>{const q=todo.slice(0,most);await Promise.all([0,1].map(async()=>{while(q.length&&!stop&&Date.now()<end&&planned+q[0].text.length<=budget){planned+=q[0].text.length;await one(q.shift())}}));
console.log('made',made,'spent',spent,'credits; left',todo.length-made,stop?'STOPPED: '+stop:'')})();
