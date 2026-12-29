// Puts the generated lines into the app: one sound file per topic plus app/voice.js, which says where each line is.
// node tools/pack.js        (reads voice/<speaker>/index.json)
const vm=require('vm'),fs=require('fs'),c={};vm.createContext(c);
vm.runInContext(fs.readFileSync('app/course.js','utf8')+';globalThis.r=[ITEMS,BOOKS]',c);
const norm=s=>s.replace(/[\[\]]/g,'').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
const [I,B]=c.r,m=new Map(I.map(i=>[i.id,i])),clip={};
for(const who of fs.readdirSync('voice',{withFileTypes:true}).filter(d=>d.isDirectory()&&fs.existsSync(`voice/${d.name}/index.json`)).map(d=>d.name).sort())
  for(const x of Object.values(JSON.parse(fs.readFileSync(`voice/${who}/index.json`))))clip[norm(x.text)]={who,f:`voice/${who}/${String(x.n).padStart(4,'0')}.mp3`};
fs.rmSync('app/voice',{recursive:true,force:true});fs.mkdirSync('app/voice',{recursive:true});
const S={};let bytes=0,files=0,total=new Set(I.map(i=>norm(i.lt))).size;
for(const b of B)for(const t of b.t){const parts=[];let at=0;for(const id of t.ls.flat()){const k=norm(m.get(id).lt);if(S[k]||!clip[k])continue;const d=fs.readFileSync(clip[k].f);S[k]=[t.id,at,d.length,clip[k].who];parts.push(d);at+=d.length}
  if(parts.length){fs.writeFileSync(`app/voice/${t.id}.mp3`,Buffer.concat(parts));files++;bytes+=at}}
fs.writeFileSync('app/voice.js','// Made by tools/pack.js. Line: [sound file, start byte, length, speaker]\nconst SPOKEN={\n'+Object.entries(S).map(([k,v])=>JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n')+'\n};\n');
console.log(Object.keys(S).length,'of',total,'lines have a voice;',files,'files,',Math.round(bytes/1024),'KB');
