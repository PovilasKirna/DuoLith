/* progress: kept per person in the database, with a copy in this browser */
const KEY='lt-course-1',DAY=864e5,MAXH=5,HEAL=30*60e3;
const today=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const blank=()=>({done:{},xp:0,days:{},hearts:MAXH,healAt:0,items:{},goal:20,sound:true,at:0});
let P=blank(),uid=null,canSave=false,saving=false,dirty=false;
try{P={...P,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{}
function save(){P.at=Date.now();try{localStorage.setItem(KEY,JSON.stringify(P))}catch{}dirty=true;push()}
async function push(){if(!canSave||saving||!dirty)return;saving=true;dirty=false;try{await db.doc(`data/users/${uid}/progress`).set(JSON.parse(JSON.stringify(P)))}catch{}saving=false;if(dirty)push()}
function heal(){if(P.hearts>=MAXH){P.healAt=0;return}while(P.hearts<MAXH&&P.healAt&&Date.now()>=P.healAt){P.hearts++;P.healAt=P.hearts<MAXH?P.healAt+HEAL:0}}
const dayN=n=>{const d=new Date();d.setDate(d.getDate()-n);return today(d)};
function streak(){let n=0,i=P.days[dayN(0)]?0:1;while(P.days[dayN(i)]){n++;i++}return n}
const strength=id=>P.items[id]?.s||0,GAP=[0,1,2,4,8,16];
function learn(id,ok){const x=P.items[id]||{s:0};x.s=Math.max(0,Math.min(5,x.s+(ok?1:-1)));x.due=ok?Date.now()+GAP[x.s]*DAY-3600e3:0;P.items[id]=x}
const due=()=>Object.keys(P.items).filter(i=>byId[i]&&P.items[i].due<=Date.now());
const lessonDone=l=>!!P.done[l.id];

/* screens */
let view='learn',book=Math.max(0,Math.min(6,(+(location.hash.match(/^#(?:level|klase)-(\d)$/)||[])[1]||0)-1));
const svg=(s,c='span')=>{const e=h(c);e.innerHTML=s;return e.firstElementChild};
const bcol=(e,b)=>{e.style.setProperty('--c',b.c);e.style.setProperty('--d',b.d);return e};
const TABS=[['learn','Learn','home'],['practise','Practise','gym'],['words','Words','book'],['studio','Studio','mic']];
function stats(){heal();const s=streak(),x=P.days[today()]||0;
  const put=(id,i,t,off,l)=>{const e=$(id);e.replaceChildren(svg(ico(i)),t);e.classList.toggle('off',off);e.setAttribute('aria-label',l)};
  put('sStreak','flame',s,!P.days[today()],`${s} day streak`);put('sXp','bolt',`${x}/${P.goal}`,!x,`${x} of ${P.goal} XP today`);put('sHeart','heart',P.hearts,!P.hearts,`${P.hearts} hearts`)}
function render(){stats();$('tabs').replaceChildren(...TABS.filter(t=>t[0]!=='studio'||edit).map(([k,n,i])=>{const b=h('button',{type:'button',onclick(){view=k;render();scrollTo(0,0)}},svg(ico(i,30)),n);if(k===view)b.setAttribute('aria-current','page');return b}));
  $('studio').hidden=view!=='studio';$('view').hidden=view==='studio';if(view==='studio')patch();else {$('view').replaceChildren(...{learn:vLearn,practise:vPractise,words:vWords}[view]());}
  hot()}
const cover=i=>BOOKS[i].cover;
function vLearn(){const b=BOOKS[book],out=[],W=b.t.filter(t=>t.ls),all=W.flatMap(t=>t.lessons),now=all.find(l=>!lessonDone(l)),n=all.filter(lessonDone).length;let flip=0;
  out.push(h('div',{className:'shelf',role:'group','aria-label':'Levels'},BOOKS.map((x,i)=>{const e=bcol(h('button',{type:'button',className:'book',onclick(){book=i;history.replaceState(null,'','#level-'+(i+1));render()}},h('b',{},i+1),svg(pic(cover(i)))),x);e.setAttribute('aria-label',`Level ${i+1}, ${x.en}`);if(i===book)e.setAttribute('aria-current','true');return e})));
  const bar=h('i');bar.style.width=(all.length?100*n/all.length:0)+'%';
  out.push(bcol(h('div',{className:'bt'},h('h1',{},`Level ${book+1}`),h('p',{},b.en),all.length?h('div',{className:'prog'},h('div',{className:'bar'},bar),h('span',{},`${n} of ${all.length} lessons`)):null),b));
  for(const t of W){
    const w=t.ids.find(i=>ART[i]);out.push(bcol(h('section',{className:'unit'},h('div',{},h('h2',{lang:'lt'},t.name),h('p',{},t.en)),svg(pic(w||cover(book)))),b));
    const path=bcol(h('div',{className:'path'}),b),s=flip++%2?-1:1;
    t.lessons.forEach((l,i)=>{const done=lessonDone(l),open=done||i===0||lessonDone(t.lessons[i-1]);
      const n=h('div',{className:'node '+(done?'done':open?'':'lock')+(l===now?' now':'')},h('button',{type:'button',onclick:()=>open?intro(l,b):locked(l,b)},svg(ico(!open?'lock':l.review?'cup':done?'check':'star',34))));n.firstChild.setAttribute('aria-label',`${t.name}, ${l.name}${done?', done':open?'':', locked'}`);
      n.style.setProperty('--x',s*[0,52,72,52,0][i]+'px');if(l===now)n.append(h('span',{className:'bub'},'Start'));path.append(n)});
    const m=h('div',{className:'side '+(s>0?'l':'r')});m.innerHTML=t.lessons.includes(now)?stork():pic(t.ids.filter(i=>ART[i]&&i!==w)[0]||cover((flip+book)%7));path.append(m);out.push(path)}
  const plan=b.t.filter(t=>!t.ls);
  if(plan.length)out.push(h('section',{className:'toc'},h('h2',{},W.length?'Still to come in this level':'What this level will teach'),h('ol',{},plan.map(t=>h('li',{},h('span',{className:'no'},b.t.indexOf(t)+1),h('div',{},h('b',{lang:'lt'},t.name),h('small',{},t.gr)))))));
  if(Object.keys(SPOKEN).length)out.push(h('p',{className:'cred'},'Computer voices by ',h('a',{href:'https://elevenlabs.io',target:'_blank',rel:'noopener'},'ElevenLabs')));
  return out}
function vPractise(){const d=due(),k=Object.keys(P.items).filter(i=>byId[i]),weak=k.filter(i=>strength(i)<2);
  const go=(ids,name)=>startLesson({id:'practice',name,ids:shuf(ids).slice(0,8),practice:true});
  const card=(ic,c,t,p,ids)=>{const e=h('button',{type:'button',className:'prow',disabled:!ids.length,onclick:()=>go(ids,t)},h('span',{className:'ic'},svg(ico(ic,30))),h('span',{className:'tx'},h('b',{},t),h('small',{},p)),h('span',{className:'ct'},ids.length));e.style.setProperty('--c',c);return e};
  const snd=h('button',{type:'button',className:'prow',role:'switch',onclick(){P.sound=sound=!sound;save();render()}},h('span',{className:'ic'},svg(ico('vol',30))),h('span',{className:'tx'},h('b',{},'Sound effects'),h('small',{},'Taps, right and wrong')),h('span',{className:'sw'},h('i')));snd.setAttribute('aria-checked',!!sound);snd.style.setProperty('--c','#80596c');
  return[h('h1',{className:'pg'},'Practise'),h('div',{className:'talk'},svg(stork(k.length&&!d.length?'happy':'idle')),h('div',{className:'say'},!k.length?'Do your first lesson, and what you learn comes back here for review.':d.length?`${d.length} ${d.length>1?'lines are':'line is'} ready to review.`:'Nothing is due right now. Well done!')),
  h('div',{className:'rows'},card('star','#e0457f','Daily review','Lines you’re about to forget',d),card('heart','#d2691e','Weak spots','Lines you’ve missed lately',weak),card('book','#1f6fbd','Endings only','Cases, plurals and verb forms',k.filter(i=>byId[i].k==='d'))),
  h('p',{className:'hint'},'Practice never costs hearts, and earns one back.'),h('div',{className:'rows'},snd)]}
function vWords(){const k=ITEMS.filter(i=>P.items[i.id]&&i.k!=='d').sort((a,b)=>strength(a.id)-strength(b.id)),hear=k.some(i=>canHear(i.id));
  const line=i=>{const o=get(i.id),s=strength(i.id),st=h('div',{className:'st'},[1,2,3,4,5].map(n=>h('i',{className:n<=s?'on':''})));st.setAttribute('role','img');st.setAttribute('aria-label',`Strength ${s} of 5`);return h('div',{className:'w'+(i.k==='p'?' ph':'')},i.k==='w'?h('div',{className:'wp'},ART[i.id]?svg(pic(i.id)):h('b',{},plain(o.lt)[0].toUpperCase())):null,h('div',{className:'wt'},h('span',{lang:'lt'},plain(o.lt)),h('small',{},o.en)),hear?canHear(i.id)?spk(i.id):h('i'):null,st)};
  const sec=(t,a)=>a.length?[h('h2',{className:'sec'},t,h('span',{},a.length)),h('div',{className:'wl'+(hear?' hr':'')},a.map(line))]:[];
  return[h('h1',{className:'pg'},'My words'),...(k.length?[...sec('Words',k.filter(i=>i.k==='w')),...sec('Phrases',k.filter(i=>i.k==='p'))]:[h('div',{className:'talk'},svg(stork()),h('div',{className:'say'},'Your words will collect here. Finish a lesson and come back.'))])]}

/* dialogs */
function modal(...k){const b=h('div',{className:'box'},k);$('modal').replaceChildren(b);$('modal').hidden=false;b.querySelector('.btn')?.focus()}
const shut=()=>$('modal').hidden=true;$('modal').onclick=e=>{if(e.target===$('modal'))shut()};
const bt=(t,f,c='')=>h('button',{type:'button',className:'btn wide '+c,onclick(){shut();f?.()}},t);
function intro(l,b){const n=l.ids.length;modal(svg(stork('happy')),h('h2',{lang:'lt'},l.t.name),h('p',{},l.review?`Review of all ${n} lines in this topic`:`${l.name} · ${n} lines`),h('p',{className:'gr'},l.t.gr),bcol(bt(lessonDone(l)?'Practise again +5 XP':'Start +10 XP',()=>startLesson(l)),b),bt('Not now',null,'alt'))}
function locked(l,b){modal(svg(stork()),h('h2',{},'Not open yet'),h('p',{},'Finish the lesson before it, or jump ahead if you know this already.'),bcol(bt('Jump to this lesson',()=>startLesson(l)),b),bt('OK',null,'alt'))}
const heartsRow=()=>{const d=h('div',{className:'hearts'});for(let i=0;i<MAXH;i++){const s=svg(ico('heart',38));if(i>=P.hearts)s.setAttribute('class','off');d.append(s)}return d};
function heartsDlg(){heal();const m=Math.ceil((P.healAt-Date.now())/6e4),k=Object.keys(P.items);modal(heartsRow(),h('h2',{},P.hearts===MAXH?'Full hearts':P.hearts?`${P.hearts} hearts left`:'Out of hearts'),h('p',{},P.hearts===MAXH?'A wrong answer in a lesson costs one. Practice is free.':`The next one comes back in ${m} ${m===1?'minute':'minutes'}. Practising earns one now.`),P.hearts<MAXH&&k.length?bt('Practise for a heart',()=>startLesson({id:'practice',name:'Practice',ids:shuf(k.filter(i=>byId[i])).slice(0,6),practice:true})):null,edit&&P.hearts<MAXH?bt('Refill (editors only)',()=>{P.hearts=MAXH;P.healAt=0;save();render()},'alt'):null,bt('Close',null,'alt'))}
$('sHeart').onclick=heartsDlg;
$('sXp').onclick=()=>modal(svg(ico('bolt',80)),h('h2',{},'Daily goal'),h('p',{},'How much XP do you want each day?'),...[[10,'Easy'],[20,'Regular'],[30,'Serious'],[50,'Intense']].map(([n,t])=>bt(`${t}: ${n} XP`,()=>{P.goal=n;save();render()},n===P.goal?'':'alt')));
const week=()=>h('div',{className:'days'},[6,5,4,3,2,1,0].map(n=>{const d=new Date();d.setDate(d.getDate()-n);return h('span',{className:P.days[today(d)]?'on':''},h('i',{},P.days[today(d)]?svg(ico('check',20)):null),'SMTWTFS'[d.getDay()])}));
$('sStreak').onclick=()=>modal(svg(ico('flame',90)),h('h2',{},`${streak()} day streak`),h('p',{},P.days[today()]?'You’ve practised today.':'Do one lesson today to keep it going.'),week(),bt('OK'));

/* building a lesson out of its lines */
const toks=s=>s.replace(/[^\p{L}\p{N}\s’'-]/gu,' ').split(/\s+/).filter(Boolean);
const XLT=['kaina','medis','pyragas','sąskaita','namas'],XEN=['price','tea','soup','card','tree','bill'];
const extra=(pool,have,n)=>shuf(pool.filter(w=>!have.some(x=>norm(x)===norm(w)))).slice(0,n);
function make(l){const S=[],ids=l.ids,W=ids.filter(i=>byId[i].k==='w'),F=ids.filter(i=>byId[i].k==='p'),D=ids.filter(i=>byId[i].k==='d'),test=l.review||l.practice;
  const topicW=l.t?l.t.ids:ids,near=[...new Set([...topicW,...ITEMS.map(i=>i.id)])].filter(i=>byId[i].k==='w');
  const T=(w,i=0)=>{const e=new Set([get(w).en]),o=[];for(const x of shuf(near.slice(0,14)).concat(near)){const t=get(x).en;if(o.length<2&&!e.has(t)){e.add(t);o.push(x)}}return{t:'word',id:w,o:shuf([w,...o])}};
  const pics=near.filter(i=>ART[i]),A=(w,i=0)=>!ART[w]||i%3===2?T(w):{t:'pic',id:w,o:shuf([w,...shuf(pics.filter(x=>x!==w&&ART[x]!==ART[w]).slice(0,6)).slice(0,3)])};
  const E=p=>{const w=toks(get(p).en).map((x,i)=>i||/^I(['’]|$)/.test(x)?x:x.toLowerCase());return{t:'en',id:p,w:shuf([...w,...extra(XEN,w,w.length<3?3:2)])}};
  const O=p=>{const w=toks(plain(get(p).lt).toLowerCase());return w.length<3?{t:'type',id:p}:{t:'order',id:p,w:shuf([...w,...extra(byId[p].x||XLT,w,2)])}};
  const G=d=>({t:'end',id:d,o:shuf(opts(get(d)).map(x=>x[0]))}),H=p=>({t:'hear',id:p});
  if(test){D.forEach(d=>S.push(G(d)));F.forEach((p,i)=>S.push(canHear(p)&&i%2?H(p):O(p)));W.forEach((w,i)=>S.push(A(w,i+1)));const r=shuf(S).slice(0,l.review?10:9);if(l.review&&W.length>3)r.splice(4,0,{t:'match',ids:shuf(W).slice(0,5)});return r}
  const n=Math.max(W.length,F.length,Math.ceil(D.length/2));let g=0;
  for(let i=0;i<n;i++){if(W[i])S.push(A(W[i],i));if(F[i])S.push(E(F[i]));if(D[g])S.push(G(D[g++]))}
  F.slice(0,Math.max(2,6-D.length)).forEach(p=>S.push(O(p)));
  const seen=[...new Set([...W,...near.filter(i=>P.items[i])])].slice(0,5);if(W.length&&seen.length>2)S.push({t:'match',ids:seen});
  while(D[g])S.push(G(D[g++]));const hp=F.find(canHear);if(hp)S.push(H(hp));return S}

/* the lesson player */
let L=null,answer=null;
function startLesson(l){heal();if(!P.hearts&&!l.practice){heartsDlg();return}try{actx()}catch{}L={l:{id:l.id,name:l.name,ids:l.ids,review:!!l.review,practice:!!l.practice},q:make(l),i:0,right:0,miss:0,tries:0,run:0,best:0,t0:Date.now(),old:!!P.done[l.id]};L.n=L.q.length;for(const s of L.q)for(const i of s.ids||[s.id]){const v=i&&!voice(i)&&spoken(i);if(v)pack(v[0]).catch(()=>{})}frame();step()}
const colour=()=>{const g=LESSONS.find(x=>x.id===L.l.id)?.t.g??0;return BOOKS[g]};
function frame(){const s=bcol($('lesson'),colour());s.hidden=false;s.classList.remove('fin');document.body.style.overflow='hidden';
  const x=h('button',{type:'button',onclick:quit},svg(ico('x')));x.setAttribute('aria-label','Quit lesson');
  s.replaceChildren(h('div',{className:'ltop'},x,h('div',{className:'pb'},h('i',{id:'pbar'})),h('div',{className:'stat',id:'lh'})),h('div',{className:'ls',id:'stage'}),h('div',{className:'foot',id:'foot'}));bars()}
function bars(){$('pbar').style.width=Math.max(4,100*L.right/L.n)+'%';$('lh').replaceChildren(...(L.l.practice?['Practice']:[svg(ico('heart')),String(P.hearts)]))}
function quit(){if(!L||L.end){close();return}modal(svg(stork('sad')),h('h2',{},'Leave now?'),h('p',{},'You’ll lose the progress in this lesson.'),bt('Keep learning'),bt('Leave',close,'alt'))}
function close(){hush();document.querySelectorAll('.conf').forEach(c=>c.remove());L=null;answer=null;$('lesson').hidden=true;document.body.style.overflow='';render()}
const spk=(id,xl)=>{const b=h('button',{type:'button',className:'spk'+(xl?' xl':''),onclick:()=>say(id)},svg(ico('vol',xl?56:26)));b.setAttribute('aria-label','Listen');return b};
const talk=(text,id,lang)=>h('div',{className:'talk'},svg(stork()),h('div',{className:'say'},id&&canHear(id)?spk(id):null,h('span',{lang},text)));
function ready(fn){answer=fn;$('check').disabled=!fn}
function step(){document.querySelectorAll('.conf').forEach(c=>c.remove());hot();const st=L.q[L.i],body=h('div',{className:'in'});if(st.again)body.append(h('p',{className:'tag'},'One you missed'));
  $('stage').replaceChildren(body);$('stage').scrollTop=0;const f=$('foot');f.className='foot';f.replaceChildren(h('button',{type:'button',className:'btn',id:'check',disabled:true,onclick:check},'Check'));answer=null;EX[st.t](st,body)}
function check(){if(!answer)return;const r=answer();answer=null;settle(r)}
// Each line is heard once by itself: before the answer in listening and picture tasks, after it when the learner builds or types the sentence.
// Letter and ending tasks stay silent; their feedback has a speaker button instead.
function settle(r){const st=L.q[L.i],o=st.id?get(st.id):null;$('stage').querySelectorAll('button:not(.spk),input,textarea').forEach(b=>b.disabled=true);
  if(st.id&&!st.again)learn(st.id,r.ok);if(st.ids&&r.ok)st.ids.forEach(i=>P.items[i]||learn(i,true));
  L.tries++;if(r.ok){L.right++;L.run++;L.best=Math.max(L.best,L.run);fx('ok')}else{L.miss++;L.run=0;fx('no');L.q.push({...st,again:true});if(!L.l.practice){P.hearts=Math.max(0,P.hearts-1);if(!P.healAt)P.healAt=Date.now()+HEAL}}
  save();bars();const s=$('stage').querySelector('.stork');if(s)s.replaceWith(svg(stork(r.ok?'happy':'sad')));
  const sp=st.id&&!voice(st.id)&&spoken(st.id),heard=sp&&sp[4]?sp:null,f=$('foot'),good=['Teisingai!','Puiku!','Šaunu!'][L.tries%3],sol=o&&(!r.ok||r.show)?h('p',{},h('b',{lang:'lt'},st.t==='en'?o.en:plain(o.lt)),st.t==='en'?'':o.en):null;
  f.className='foot '+(r.ok?'good':'bad');f.replaceChildren(h('div',{className:'msg',role:'status'},h('div',{className:'badge'},svg(ico(r.ok?'check':'x',30))),h('div',{},h('h3',{},r.ok?good:'Not quite',r.ok&&L.run%5===0?h('span',{className:'combo'},`${L.run} in a row`):null),sol,heard?h('p',{},'You hear “',h('span',{lang:'lt'},heard[4]),`” (${heard[5]}).`):null,r.note?h('p',{},r.note):null),st.t==='end'&&canHear(st.id)?spk(st.id):null),h('button',{type:'button',className:'btn '+(r.ok?'good':'bad'),id:'next',onclick:next},'Continue'));
  $('next').focus({preventScroll:true});if(st.id&&(st.t==='order'||st.t==='type'||st.t==='pic'&&!r.ok))setTimeout(()=>L&&canHear(st.id)&&say(st.id),r.ok?330:480)}
function next(){if(!P.hearts&&!L.l.practice&&!L.kept){out();return}L.i++;L.i<L.q.length?step():finish()}
function out(){$('stage').replaceChildren(h('div',{className:'in res'},svg(stork('sad')),h('h2',{},'Out of hearts'),heartsRow(),h('p',{},'Practise what you missed to win one back, or come back in half an hour.')));const f=$('foot');f.className='foot';
  f.replaceChildren(edit?h('button',{type:'button',className:'btn alt',onclick(){P.hearts=MAXH;P.healAt=0;save();bars();next()}},'Refill (editors only)'):'',h('button',{type:'button',className:'btn alt',onclick:close},'Leave'),h('button',{type:'button',className:'btn',onclick(){const ids=[...new Set(L.q.filter(x=>x.again&&x.id).map(x=>x.id))];startLesson({id:'practice',name:'Practice',ids:ids.length?ids:L.l.ids,practice:true})}},'Practise for a heart'))}

/* exercises: each shows itself and hands ready() a function that marks the answer */
const pickOne=(list,box,mk,right)=>{let sel;const bs=list.map((v,i)=>{const b=h('button',{type:'button',className:'opt',onclick(){fx('tap');bs.forEach(x=>x.classList.remove('sel'));b.classList.add('sel');sel=v;mk.on?.(v);ready(()=>{const ok=sel===right;b.classList.remove('sel');b.classList.add(ok?'ok':'no');if(!ok)bs[list.indexOf(right)]?.classList.add('ok');return mk.done(ok,sel)})}},mk.face(v));return b});box.append(...bs);return box};
function tiles(st,body,join){const line=h('div',{className:'line'+(st.w.join('').length>24?' two':'')}),bank=h('div',{className:'bank'});const upd=()=>ready(line.children.length?()=>join([...line.children].map(b=>b.textContent)):null);
  const fly=(e,a)=>{const b=e.getBoundingClientRect();if(!matchMedia('(prefers-reduced-motion:reduce)').matches)e.animate?.([{transform:`translate(${a.left-b.left}px,${a.top-b.top}px)`},{transform:'none'}],{duration:170,easing:'ease-out'})};
  st.w.forEach(w=>{const sl=h('div',{className:'slot'}),t=h('button',{type:'button',className:'tile',onclick(){fx('tap');const a=t.getBoundingClientRect(),c=h('button',{type:'button',className:'tile',onclick(){fx('tap');const r=c.getBoundingClientRect();c.remove();sl.classList.remove('used');fly(t,r);upd()}},w);sl.classList.add('used');line.append(c);fly(c,a);upd()}},w);sl.append(t);bank.append(sl)});body.append(line,bank)}
const EX={
pic(st,b){const o=get(st.id);b.append(h('h2',{},`Which one is “${o.en}”?`),pickOne(st.o,h('div',{className:'cards pics'}),{face:i=>[svg(pic(i)),h('span',{lang:'lt'},get(i).lt)],on:i=>canHear(i)&&say(i),done:(ok,s)=>({ok,note:ok?null:`${get(s).lt} is “${get(s).en}”.`})},st.id))},
word(st,b){const o=get(st.id);b.append(h('h2',{},'What does it mean?'),talk(plain(o.lt),st.id,'lt'),pickOne(st.o,h('div',{className:'cards list'}),{face:i=>get(i).en,done:(ok,s)=>({ok,show:true,note:ok?null:`“${get(s).en}” is ${plain(get(s).lt)}.`})},st.id));if(canHear(st.id))say(st.id)},
en(st,b){const o=get(st.id);b.append(h('h2',{},'What does it mean?'),talk(o.lt,st.id,'lt'));tiles(st,b,w=>({ok:norm(w.join(' '))===norm(o.en)}));if(canHear(st.id))say(st.id)},
order(st,b){const o=get(st.id);b.append(h('h2',{},'Say it in Lithuanian'),talk(o.en,null,'en'));tiles(st,b,w=>{const r=judge(w.join(' '),o,true);return{...r,show:true}})},
end(st,b){const o=get(st.id),g=gapOf(o),gap=h('span',{className:'gap'},'\u00a0'),cs=opts(o),pal=ITEMS.find(i=>i.k==='w'&&ART[i.id]&&i.lt===plain(o.lt));
  b.append(h('h2',{},!cs[0][1]?'Choose the letter':/^\p{L}/u.test(g.post)?'Choose the beginning':g.stem?'Choose the ending':'Choose the word'));if(pal)b.append(h('div',{className:'endpic'},svg(pic(pal.id))));else b.append(talk(o.en,null,'en'));
  b.append(h('p',{className:'big',lang:'lt'},g.pre,h('span',{className:'nb'},g.stem,gap,g.post.match(/^\S*/)[0]),g.post.replace(/^\S*/,'')),pickOne(st.o,h('div',{className:'cards'+(cs.some(x=>x[0].length>7)?' long':'')}),{face:e=>e,on:e=>{gap.textContent=e;gap.classList.add('on')},done:(ok,e)=>{const c=cs.find(x=>x[0]===e)?.[1];return{ok,show:true,note:(ok||!c?'':`${g.stem+e} is the ${c}. `)+o.tip}}},g.end))},
type(st,b){typing(st,b,false)},hear(st,b){canHear(st.id)?typing(st,b,true):EX.order({...st,w:shuf(toks(plain(get(st.id).lt).toLowerCase()))},b)},
match(st,b){let a=null,left=st.ids.length,miss=0;const mk=(id,k)=>{const e=h('button',{type:'button',className:'opt',lang:k==='lt'?'lt':'en',onclick(){fx('tap');if(k==='lt'&&canHear(id))say(id);if(a?.e===e){e.classList.remove('sel');a=null;return}if(!a||a.k===k){a?.e.classList.remove('sel');a={id,k,e};e.classList.add('sel');return}
    const p=[a.e,e],ok=a.id===id;a=null;p.forEach(x=>{x.classList.remove('sel');x.classList.add(ok?'ok':'no');if(ok)x.disabled=true});setTimeout(()=>p.forEach(x=>{x.classList.remove('ok','no');if(ok)x.classList.add('gone')}),420);if(ok){fx('ok');if(!--left)setTimeout(()=>L&&settle({ok:true,note:miss?`${miss} wrong ${miss>1?'tries':'try'} on the way.`:'All pairs first time.'}),450)}else{miss++;fx('no')}}},get(id)[k]);return e};
  const A=shuf(st.ids),B=shuf(st.ids);b.append(h('h2',{},'Match the pairs'),h('div',{className:'two'},A.flatMap((x,i)=>[mk(x,'lt'),mk(B[i],'en')])))}};
function typing(st,b,hear){const o=get(st.id),i=h('input',{className:'field',id:'ans',autocomplete:'off',autocapitalize:'off',spellcheck:false,lang:'lt',placeholder:'Type in Lithuanian',oninput(){upd()}});i.setAttribute('aria-label','Your answer in Lithuanian');const upd=()=>ready(i.value.trim()?()=>({...judge(i.value,o,false,hear),show:true}):null);
  if(hear){b.append(h('h2',{},'Type what you hear'),spk(st.id,true));say(st.id)}else b.append(h('h2',{},'Type it in Lithuanian'),talk(o.en,null,'en'));
  b.append(i,h('div',{className:'keys'},[...'ąčęėįšųūž'].map(c=>h('button',{type:'button',onclick(){i.setRangeText(c,i.selectionStart,i.selectionEnd,'end');i.focus();upd()}},c))));if(matchMedia('(hover:hover)').matches)i.focus({preventScroll:true})}
addEventListener('keydown',e=>{if(!$('modal').hidden){if(e.key==='Escape')shut();return}if(!L||L.end&&e.key!=='Enter')return;
  if(e.key==='Enter'){const n=$('next')||$('check');if(n&&!n.disabled&&document.activeElement!==n){e.preventDefault();n.click()}}
  else if(/^[1-4]$/.test(e.key)&&document.activeElement?.id!=='ans'){const c=$('stage').querySelectorAll('.cards .opt')[e.key-1];if(c&&!c.disabled)c.click()}});

/* end of a lesson */
function confetti(){const c=h('div',{className:'conf'},Array.from({length:44},(_,i)=>{const e=h('i');e.style.cssText=`left:${Math.random()*100}%;background:${['#e0457f','#ffc928','#58b368','#4a9be8','#ff8a4a'][i%5]};animation-delay:${Math.random()*.7}s`;return e}));document.body.append(c);setTimeout(()=>c.remove(),3600)}
function finish(){const first=!P.days[today()],perfect=!L.miss,base=L.l.practice?10:L.old?5:10,xp=base+(perfect?5:0),before=P.days[today()]||0;L.end=true;$('lesson').classList.add('fin');
  P.xp+=xp;P.days[today()]=before+xp;if(L.l.practice){if(P.hearts<MAXH){P.hearts++;if(P.hearts===MAXH)P.healAt=0}}
  else{const t=LESSONS.find(x=>x.id===L.l.id).t;for(const x of t.lessons){P.done[x.id]=(P.done[x.id]||0)+(x.id===L.l.id?1:0)||1;if(x.id===L.l.id)break}}
  save();fx('win');confetti();const s=Math.round((Date.now()-L.t0)/1000),acc=Math.round(100*(L.tries-L.miss)/L.tries);
  const tri=(t,v,c,i)=>{const e=h('div',{},t,h('b',{},v));e.style.cssText=`background:${c};animation-delay:${.15*i}s`;return e};
  $('pbar').style.width='100%';$('stage').replaceChildren(h('div',{className:'in res'},svg(stork('happy')),h('h2',{},L.l.practice?'Practice done!':perfect?'Perfect lesson!':'Lesson done!'),h('div',{className:'tri'},tri('XP',`+${xp}`,'#b87400',1),tri('Right',acc+'%','#2f8a3d',2),tri('Time',`${s/60|0}:${String(s%60).padStart(2,'0')}`,'#1f6fbd',3)),L.l.practice&&P.hearts<=MAXH?h('p',{},`You have ${P.hearts} ${P.hearts===1?'heart':'hearts'}.`):null));
  const f=$('foot');f.className='foot';f.replaceChildren(h('button',{type:'button',className:'btn',id:'next',onclick:()=>first?streakScreen():close()},'Continue'));$('next').focus({preventScroll:true});hot()}
function streakScreen(){document.querySelectorAll('.conf').forEach(c=>c.remove());const n=streak();$('stage').replaceChildren(h('div',{className:'in res'},svg(ico('flame',150).replace('<svg','<svg class="flame"')),h('div',{className:'huge'},n),h('h2',{},'day streak'),week(),h('p',{},n>1?'You’re keeping it alive.':'Come back tomorrow to make it two.')));$('next').onclick=close}

/* start */
function hot(){try{window.claude?.hot?.snapshot?.(()=>({view,book,L:L&&!L.end?L:null}))}catch{}}
function boot(d){sound=P.sound!==false;if(d){if(d.view)view=d.view==='studio'?'learn':d.view;if(d.book>=0&&location.hash==='')book=d.book;if(d.view==='studio')wantStudio=true}render();
  if(d?.L?.q?.every?.(s=>EX[s.t]&&(!s.id||byId[s.id]))&&d.L.l){L=d.L;frame();step()}}
let wantStudio=false;
addEventListener('hashchange',()=>{const m=location.hash.match(/^#(?:level|klase)-([1-7])$/);if(m){book=m[1]-1;view='learn';if(!L)render()}});
build();patch();
if(window.claude?.hot?.ready)window.claude.hot.ready(boot);else boot(window.claude?.hot?.data);
setInterval(()=>{if(!L)stats()},30e3);
(async()=>{
  const use=n=>window.claude?.use?window.claude.use(n).catch(()=>null):null;
  const [d,u]=await Promise.all([use('db'),use('user')]);db=d;edit=(await u?.canEdit())??false;uid=(await u?.id())??null;if(edit&&wantStudio)view='studio';if(!L)render();
  if(!db){$('msg').textContent='Corrections and recordings can’t be saved in this view.';return}
  if(uid)try{const s=await db.doc(`data/users/${uid}/progress`).get();if(!s.metadata.fromCache){const r=s.exists&&s.data();if(r&&(r.at||0)>(P.at||0)){P={...blank(),...JSON.parse(JSON.stringify(r))};sound=P.sound!==false;try{localStorage.setItem(KEY,JSON.stringify(P))}catch{}if(!L)render()}canSave=true;if(P.at&&P.at>((r&&r.at)||0)){dirty=true;push()}}}catch{}
  const got={fix:0,recs:0},slow=setTimeout(()=>$('msg').textContent='Your saved work can’t be reached yet. Still trying…',10000);
  const sub=(c,set)=>db.collection(c).onSnapshot(s=>{set(Object.fromEntries(s.docs.map(x=>[x.id,x.data()])));if(!s.metadata.fromCache)got[c]=1;if(got.fix&&got.recs&&!loaded){loaded=true;clearTimeout(slow);$('msg').textContent=''}patch()},()=>{clearTimeout(slow);loaded=false;$('msg').textContent='Saving stopped working. Reload the page to continue.';patch()});
  sub('fix',v=>fix=v);sub('recs',v=>recs=v);
  const dl=await use('downloads');if(dl){$('zip').hidden=false;$('zip').onclick=()=>zipAll(dl)}
})();
