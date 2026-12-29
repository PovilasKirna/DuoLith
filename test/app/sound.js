// Sound on a normal browser, on a pretend iPhone, and when the voice file can't be loaded: node test/app/sound.js
const {chromium}=require('playwright'),fs=require('fs'),http=require('http'),path=require('path');(async()=>{
const R=path.resolve(__dirname,'../../app'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp3':'audio/mpeg'};let broken=false;
const sv=http.createServer((q,r)=>{const f=path.join(R,path.normalize(q.url.split('?')[0]));if(!f.startsWith(R)||!fs.existsSync(f)||broken&&f.endsWith('mp3')){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'text/plain'});r.end(fs.readFileSync(f))}).listen(0);await new Promise(r=>sv.on('listening',r));
const init=fs.readFileSync(__dirname+'/mock.js','utf8'),b=await chromium.launch();
for(const [name,ua,bad] of [['browser'],['iphone','Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'],['no file',undefined,true]]){broken=!!bad;
 const p=await b.newPage({viewport:{width:390,height:780},...(ua?{userAgent:ua}:{})});p.on('pageerror',e=>console.log('ERR',e.message));await p.addInitScript(init);await p.goto(`http://localhost:${sv.address().port}/index.html`);await p.waitForTimeout(400);
 const n=p.locator('.node button').first();await n.click();await p.locator('#modal button').first().click();await p.waitForTimeout(500);
 await p.evaluate(()=>{window.log=[];const a=el.play.bind(el);el.play=()=>{log.push('element');return a()};const o=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(){if(this.buffer.length>1)log.push('web '+this.buffer.duration.toFixed(2)+'s');return o.call(this)}});
 await p.locator('#stage .opt').first().click();await p.waitForTimeout(700);
 console.log(name,JSON.stringify(await p.evaluate(()=>({log,ios:IOS,context:ac.state,unlocked:elOK,elementTime:el.currentTime,elementError:el.error?.message,toast:document.getElementById('toast')?.textContent}))));
 if(bad){fs.mkdirSync(__dirname+'/look',{recursive:true});await p.screenshot({path:__dirname+'/look/toast.png'})}await p.close()}
await b.close();sv.close()})()
