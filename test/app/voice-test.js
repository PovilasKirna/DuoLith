const {chromium}=require('playwright'),fs=require('fs'),http=require('http'),path=require('path');(async()=>{
const R=path.resolve(__dirname,'../../app'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp3':'audio/mpeg'};let hits=[];
const sv=http.createServer((q,r)=>{const f=path.join(R,path.normalize(q.url.split('?')[0]));if(!f.startsWith(R)||!fs.existsSync(f)){r.writeHead(404);return r.end()}if(f.endsWith('mp3'))hits.push(path.basename(f));r.writeHead(200,{'content-type':T[path.extname(f)]||'text/plain'});r.end(fs.readFileSync(f))}).listen(0);await new Promise(r=>sv.on('listening',r));
const init=fs.readFileSync(__dirname+'/mock.js','utf8');
const real=console.log;console.log=(...a)=>{real(...a);if(/^ERR|"bad":\["|"(short|long)":\[\[/.test(String(a[0]))||a[0]==='ERR')process.exitCode=1};
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']}),p=await b.newPage({viewport:{width:390,height:780}});p.on('pageerror',e=>console.log('ERR',e.message));await p.addInitScript(init);await p.goto(`http://localhost:${sv.address().port}/index.html`);await p.waitForTimeout(500);
console.log(JSON.stringify(await p.evaluate(async()=>{const o={};const ks=Object.keys(SPOKEN);let bad=[],secs=[];for(const k of ks){try{const c=await clipOf(SPOKEN[k]);secs.push([k,+c.duration.toFixed(2)])}catch(e){bad.push(k+' '+e.message)}}
 o.decoded=secs.length;o.bad=bad;o.short=secs.filter(x=>x[1]<.5);o.long=secs.filter(x=>x[1]>1.2+x[0].length*.13);o.lines=ITEMS.filter(i=>spoken(i.id)).length;
 o.say=await say('w-kate');o.gapLine=canHear(ITEMS.find(i=>i.lt==='kat[ė]').id);o.unvoiced=canHear(ITEMS.at(-1).id);
 view='studio';render();const r=rows['w-kate'];o.studio=[r.st.textContent,'play hidden '+r.pb.hidden];
 let used='';const op=play;play=async id=>{used=id;return op(id)};await saveRec('w-kate',new Int16Array(4800).fill(900));say('w-kate');o.ownRecordingWins=used;view='learn';render();
 const l=LESSONS[0];recs={};o.types=make(l).map(s=>s.t).join();startLesson(l);return o})));
await p.waitForTimeout(500);await p.screenshot({path:__dirname+'/look/v1.png'});await p.evaluate(()=>{close();document.querySelector('.cred').scrollIntoView()});await p.waitForTimeout(300);await p.screenshot({path:__dirname+'/look/v2.png'});
await p.evaluate(()=>{view='studio';render();scrollTo(0,0)});await p.waitForTimeout(300);await p.screenshot({path:__dirname+'/look/v3.png'});
console.log('sound files loaded',[...new Set(hits)].join(' '),hits.length);
await p.setContent('<body style="margin:0;background:#777;display:flex;gap:10px">'+[1,2,3].map(n=>`<img src="data:image/png;base64,${fs.readFileSync(__dirname+'/look/v'+n+'.png','base64')}">`).join(''));await p.setViewportSize({width:1190,height:780});await p.screenshot({path:__dirname+'/look/v-all.png'});await b.close();sv.close()})()
