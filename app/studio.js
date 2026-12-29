/* studio */
const rows={},chain={};
const queue=(id,fn)=>chain[id]=(chain[id]||Promise.resolve()).then(fn);
function valid(o){if(!o.lt.trim())return'The Lithuanian can’t be empty.';if(o.k==='d'){const g=gapOf(o);if(!g)return'Put square brackets around the ending, like maišel[io].';if(!opts(o).some(a=>a[0]===g.end))return`Add “${g.end}” to the endings list.`}}
let mr,active;
let cur=0;
function build(){const T={w:'Words',p:'Phrases',d:'Endings and letters'},seen=new Set();$('topic').append(...BOOKS.map((b,g)=>b.t.some(x=>x.ls)?h('optgroup',{label:`${g+1} klasė`},b.t.filter(x=>x.ls).map(x=>h('option',{value:TOPICS.indexOf(x)},x.name))):null).filter(Boolean));
  $('topic').onchange=()=>{cur=+$('topic').value;patch()};
  TOPICS.forEach((tp,l)=>{let last;const box=h('div',{id:'box'+l});$('list').append(box);tp.own=['w','p','d'].flatMap(k=>tp.ids.filter(i=>byId[i].k===k&&!seen.has(i)));tp.own.forEach(i=>seen.add(i));for(const it of tp.own.map(i=>byId[i])){if(it.k!==last){box.append(h('h2',{},T[it.k]),...(it.k==='d'?[h('p',{},'Square brackets mark the part learners have to choose.')]:[]));last=it.k}
    const id=it.id,F={},f=h('div',{className:'f'}),add=(k,l,tag='input')=>{const e=h(tag,{id:id+'-'+k,className:k==='lt'?'lt':'',lang:k==='lt'||k==='alt'?'lt':'en',disabled:true,onchange:()=>save(true)});F[k]=e;f.append(h('label',{},l,e))};
    add('lt','Lithuanian');add('en','English');if(it.k==='p')add('alt','Also accept (separate with ;)');if(it.k==='d'){add('opts','Endings to choose from');add('tip','Explanation','textarea')}
    const ok=h('input',{type:'checkbox',id:id+'-ok',disabled:true,onchange:()=>save(ok.checked)}),st=h('p',{}),err=h('p',{className:'err',role:'alert'});
    const save=c=>{const v={};for(const k in F)v[k]=F[k].value.trim();const bad=valid({...it,...v});err.textContent=bad||'';rows[id].bad=!!bad;if(bad)return;ok.checked=c;queue(id,()=>db.doc('fix/'+id).set({...v,ok:c}).catch(e=>{err.textContent='Not saved: '+(e.message||'try again')}))};
    const take=async blob=>{st.textContent='Saving…';err.textContent='';try{await saveRec(id,await clean(blob));patch();play(id)}catch(e){err.textContent=e.name==='EncodingError'?'That file could not be read as audio.':e.message||'Not saved. Try again.';patch()}};
    const rb=h('button',{type:'button',disabled:true,async onclick(){
      if(active===id){mr.stop();return}if(active)return;err.textContent='';active=id;
      let s;mode('play-and-record');try{s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})}catch(e){active=null;mode('playback');err.textContent=e.name==='NotFoundError'?'No microphone found.':'The microphone isn’t available here. If you just allowed it, press Record again. In the phone app, use “Upload audio” instead.';return}
      const parts=[];mr=new MediaRecorder(s,{audioBitsPerSecond:128000});mr.ondataavailable=e=>parts.push(e.data);
      const stop=setTimeout(()=>mr.state==='recording'&&mr.stop(),16000);
      mr.onstop=()=>{clearTimeout(stop);s.getTracks().forEach(t=>t.stop());mode('playback');active=null;rb.className='go';rb.textContent='Saving…';take(new Blob(parts,{type:mr.mimeType})).then(patch)};
      mr.start();rb.textContent='Stop';rb.className='rec';st.textContent='Recording now. Speak, then press Stop.'}},'Record');
    const pb=h('button',{type:'button',onclick:()=>say(id)},'Play'),up=h('input',{type:'file',id:id+'-file',accept:'audio/*,.m4a,.mp3,.wav',disabled:true,onchange(){if(up.files[0])take(up.files[0]);up.value=''}});
    const del=h('button',{type:'button',onclick(){if(del.textContent==='Delete'){del.textContent='Really delete?';setTimeout(()=>del.textContent='Delete',3000);return}const r=recs[id];del.textContent='Delete';db.doc('recs/'+id).delete().then(()=>drop(id,r)).catch(()=>err.textContent='Not deleted. Try again.')}},'Delete');
    box.append(h('article',{className:'item'},f,h('div',{className:'sd'},h('label',{className:'chk'},ok,'Correct Lithuanian'),h('div',{className:'row'},rb,pb,del),st,h('label',{className:'file'},'Upload audio',up),err)));
    rows[id]={F,ok,st,rb,pb,del,up}}})}
function patch(){for(const it of ITEMS){const id=it.id,r=rows[id];if(!r)continue;const o=get(id),c=recs[id],v=voice(id),a=!v&&spoken(id);
    for(const k in r.F){r.F[k].disabled=!loaded;if(!r.bad&&document.activeElement!==r.F[k])r.F[k].value=o[k]||''}
    r.ok.disabled=r.rb.disabled=r.up.disabled=!loaded;r.ok.checked=!!o.ok;r.pb.hidden=!v&&!a;r.del.hidden=!c;
    if(active!==id){r.rb.className=v||a?'':'go';r.rb.textContent=c?'Record again':'Record';r.st.textContent=c?(c.text!==plain(o.lt)?`Text changed since this was recorded (“${c.text}”).`:`Recorded, ${c.secs} s`):v?`Uses your recording of “${recs[v].text}”.`:a?`Spoken by ${a[3][0].toUpperCase()+a[3].slice(1)}, a computer voice. Record it to use yours instead.`:'Not recorded yet'}}
  const n=ITEMS.length,a=ITEMS.filter(i=>fix[i.id]?.ok).length,b=ITEMS.filter(i=>voice(i.id)).length;$('nOk').textContent=a;$('nRec').textContent=b;document.querySelectorAll('.tot').forEach(e=>e.textContent=n);$('bOk').style.width=100*a/n+'%';$('bRec').style.width=100*b/n+'%';$('zip').disabled=!Object.keys(recs).length;
  TOPICS.forEach((tp,i)=>{$('box'+i).hidden=i!==cur;const left=tp.own.filter(x=>!fix[x]?.ok).length;$('topic').querySelector(`option[value="${i}"]`).textContent=tp.name+(left?` (${left} to check)`:' ✓')})}
const wav=d=>{const b=new ArrayBuffer(44+d.length*2),v=new DataView(b),s=(o,t)=>[...t].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));s(0,'RIFF');v.setUint32(4,36+d.length*2,true);s(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,RATE,true);v.setUint32(28,RATE*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);s(36,'data');v.setUint32(40,d.length*2,true);new Int16Array(b,44).set(d);return b};
async function zipAll(dl){const z=$('zip');z.disabled=true;z.textContent='Preparing…';try{
  if(!window.JSZip)await new Promise((y,n)=>document.head.append(h('script',{src:'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',onload:y,onerror:n})));
  const zip=new JSZip(),t=['file,text'];for(const i of ITEMS)if(recs[i.id]){zip.file(i.id+'.wav',wav(await pcm(i.id)));t.push(`${i.id}.wav,"${recs[i.id].text.replace(/"/g,'""')}"`)}
  zip.file('transcript.csv','\ufeff'+t.join('\n'));await dl.save({filename:'lithuanian-recordings.zip',data:await zip.generateAsync({type:'blob'})})}catch(e){if(e?.code!=='declined')$('msg').textContent='The download didn’t work. Try again.'}z.disabled=false;z.textContent='Download all recordings'}

