// counts how often each kind of exercise speaks by itself, for right and wrong answers; node test/app/speech.js
const {chromium}=require('playwright'),fs=require('fs');(async()=>{
const b=await chromium.launch(),p=await b.newPage({viewport:{width:360,height:640}});p.on('pageerror',e=>console.log('ERR',e.message));await p.addInitScript(fs.readFileSync(__dirname+'/mock.js','utf8'));await p.goto('file://'+require('path').resolve(__dirname,'../../app/index.html'));await p.waitForTimeout(400);
await p.addStyleTag({content:'*,*::before{animation:none!important;transition:none!important}'});
const r=await p.evaluate(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),out={};let said=[];window.say=id=>{said.push(id)};
const find=t=>{for(const l of LESSONS)for(let i=0;i<4;i++){const s=make(l).find(x=>x.t===t&&canHear(x.id));if(s)return[l,s]}};
const press=x=>[...document.querySelectorAll('#stage .bank .tile')].find(b=>b.textContent.toLowerCase()===x.toLowerCase()&&!b.closest('.used'))?.click();
for(const t of ['pic','word','en','order','end','type','hear'])for(const right of [true,false]){const f=find(t);if(!f){out[t]='none found';continue}const [l,s]=f,o=get(s.id);P.hearts=MAXH;startLesson(l);L.q=[s,...L.q];await w(50);said=[];step();await w(20);const shown=said.length;
 if(s.o){const want=t==='end'?gapOf(o).end:s.id;let i=s.o.indexOf(want);if(!right)i=(i+1)%s.o.length;document.querySelectorAll('#stage .opt')[i].click()}
 else if(t==='en'||t==='order'){const ws=t==='en'?toks(o.en):toks(plain(o.lt).toLowerCase());(right?ws:ws.slice(0,1)).forEach(press)}
 else{const a=$('ans');a.value=right?plain(o.lt):'xxxxxx';a.dispatchEvent(new Event('input'))}
 const picked=said.length-shown;$('check').click();const ok=$('foot').className;await w(600);out[t+(right?' right':' wrong')]={shown,picked,after:said.length-shown-picked,ok,button:!!document.querySelector('#foot .spk')};close()}
const [l,s]=find('end');P.hearts=MAXH;startLesson(l);L.q=[s,...L.q];step();document.querySelectorAll('#stage .opt')[(s.o.indexOf(gapOf(get(s.id)).end)+1)%s.o.length].click();$('check').click();return out});
for(const k in r)console.log(k.padEnd(12),JSON.stringify(r[k]));
// [when shown, when an option is tapped, after the answer]
const want={pic:[0,1,0],'pic wrong':[0,1,1],word:[1,0,0],en:[1,0,0],order:[0,0,1],end:[0,0,0],type:[0,0,1],hear:[1,0,0]};
for(const k in r){const w=want[k]||want[k.split(' ')[0]],g=[r[k].shown,r[k].picked,r[k].after];if(String(g)!==String(w)){console.log('WRONG',k,'spoke',g,'expected',w);process.exitCode=1}}
fs.mkdirSync(__dirname+'/look',{recursive:true});await p.waitForTimeout(100);await p.screenshot({path:__dirname+'/look/ending.png'});await b.close()})()
