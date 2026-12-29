// plays every lesson start to finish; node play.js part parts
const {chromium}=require('playwright'),fs=require('fs');const [,,A,N]=process.argv.map(Number);(async()=>{
const init=fs.readFileSync(__dirname+'/mock.js','utf8');
const b=await chromium.launch(),p=await b.newPage({viewport:{width:360,height:640}});let errs=0;p.on('pageerror',e=>{errs++;console.log('ERR',e.message)});await p.addInitScript(init);await p.goto('file://'+require('path').resolve(__dirname,'../../app/index.html'));await p.waitForTimeout(400);
await p.addStyleTag({content:'*,*::before{animation:none!important;transition:none!important}'});
const r=await p.evaluate(async([A,N])=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),out=[],types={};let steps=0,done=0;const btn=(s,t)=>[...document.querySelectorAll('#stage '+s)].find(b=>b.textContent.toLowerCase()===t.toLowerCase()&&!b.closest('.used')&&!b.disabled);
for(let li=0;li<LESSONS.length;li++){if(li%N!==A)continue;const l=LESSONS[li];startLesson(l);let g=0;while(L&&!L.end&&g++<40){const st=L.q[L.i],o=st.id&&get(st.id);types[st.t]=(types[st.t]||0)+1;steps++;
 const bad=[...document.querySelectorAll('#lesson *')].filter(e=>!e.closest('svg')||e.tagName==='svg').find(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>innerWidth+1||r.left<-1)||(['BUTTON','H2','P','SPAN'].includes(e.tagName)&&e.clientWidth&&getComputedStyle(e).display!=='inline'&&e.scrollWidth>e.clientWidth+1)});if(bad)out.push(l.id+' '+st.t+' '+(st.id||'')+' overflows: '+bad.className+' '+bad.textContent.slice(0,30));
 if(st.t==='pic'||st.t==='word'){if(new Set(st.o.map(i=>get(i).en)).size<st.o.length||st.o.length<3)out.push('options '+st.id);document.querySelectorAll('#stage .opt')[st.o.indexOf(st.id)].click()}
 else if(st.t==='end')document.querySelectorAll('#stage .opt')[st.o.indexOf(gapOf(o).end)].click();
 else if(st.t==='en'||st.t==='order')for(const x of st.t==='en'?toks(o.en):toks(plain(o.lt).toLowerCase()))btn('.bank .tile',x).click();
 else if(st.t==='type'||st.t==='hear'){const a=$('ans');if(a){a.value=plain(o.lt);a.dispatchEvent(new Event('input'))}}
 else if(st.t==='match'){for(const id of st.ids){btn('.opt',get(id).lt).click();btn('.opt',get(id).en).click();await w(5)}await w(500)}
 $('check')?.click();const miss=L.miss;if(miss){out.push(l.id+' marked wrong: '+st.t+' '+st.id);break}$('next').click()}
 if(L?.end)done++;close()}return{done,steps,types,out:out.slice(0,20)}},[A,N]);
console.log(A,JSON.stringify(r),'page errors',errs);if(errs||r.out.length)process.exitCode=1;await b.close()})()
