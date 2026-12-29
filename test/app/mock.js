// Stands in for the claude.ai page features (database, user, microphone) when testing in a plain browser.
const D={};window.D=D;const L=[];const fire=()=>L.forEach(f=>f());
const mk=(id,v)=>({id,exists:v!==undefined,data:()=>v,metadata:{fromCache:false}});
const db={doc:q=>{if(q.split('/').length%2)throw TypeError(q);return{get:async()=>mk(q.split('/').pop(),D[q]),set:async v=>{if(JSON.stringify(v).length>262144)throw Error('big');D[q]=v;fire()},delete:async()=>{delete D[q];fire()}}},
collection:k=>({onSnapshot:n=>{const f=()=>n({docs:Object.keys(D).filter(x=>x.startsWith(k+'/')&&x.split('/').length==2).map(x=>mk(x.split('/')[1],D[x])),metadata:{fromCache:false}});L.push(f);setTimeout(f,50);return()=>{}}})};
window.claude={use:async n=>n=='db'?db:n=='user'?{canEdit:async()=>true,id:async()=>'u_1'}:n=='downloads'?{save:async r=>{window.saved=[r.filename,r.data.size]}}:null}
