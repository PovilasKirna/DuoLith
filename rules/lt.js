/* Lithuanian grammar rules: declension, agreement, conjugation, and which word asks for which case.
   Nothing about lessons or screens lives here. */
const CASES=['nom','gen','dat','acc','ins','loc','voc'];
const CASE_NAME={nom:'nominative',gen:'genitive',dat:'dative',acc:'accusative',ins:'instrumental',loc:'locative',voc:'calling form'};
const CASE_LT={nom:'vardininkas (kas?)',gen:'kilmininkas (ko?)',dat:'naudininkas (kam?)',acc:'galininkas (ką?)',ins:'įnagininkas (kuo?)',loc:'vietininkas (kur?)',voc:'šauksmininkas'};
// t and d change before a soft ending: medis, medžio; katė, kačių
const soft=s=>s.endsWith('j')?s:s.replace(/t$/,'č').replace(/d$/,'dž')+'i';
const table=(sg,pl)=>({sg:Object.fromEntries(CASES.map((c,i)=>[c,sg[i]])),pl:pl&&Object.fromEntries(CASES.map((c,i)=>[c,pl[i]]))});
const add=(s,e)=>e.split(' ').map(x=>s+(x==='-'?'':x));

/* nouns */
const FEM_IS=new Set('pušis žuvis akis ausis naktis pilis šalis širdis dalis ugnis nosis durys grindys krosnis pirtis avis antis žąsis obelis mintis viltis kryptis sritis rūšis vinis pusiaunaktis stotis valstis mirtis būtis atmintis išmintis kartis iltis moteris šaknis smiltis išeitis ateitis praeitis pažintis patirtis paslaptis'.split(' '));
const MASC_I=new Set('dantis debesis žvėris vagis'.split(' '));
const HARD_GEN=new Set('grindys pušis žuvis naktis dantis durys žąsis debesis žvėris obelis krūtis moteris šaknis dantys žvėrys'.split(' '));
const PLURAL_ONLY={miltai:'ma',Trakai:'ma',ledai:'ma',salotos:'fa',lubos:'fa',marios:'fa',kopėčios:'fa',nuodai:'ma',durys:'fi',grindys:'fi',pietūs:'mu',klijai:'ma',pusryčiai:'ma',metai:'ma',namai:'ma',marškiniai:'ma',plaukai:'ma',žirklės:'fe',kelnės:'fe',atostogos:'fa',Kalėdos:'fa',Velykos:'fa',Kūčios:'fa',Vėlinės:'fe',Užgavėnės:'fe'};
const FIRST_NAMES=new Set('Jonas Tomas Lukas Matas Antanas Petras Kazys Povilas Simonas Marius'.split(' '));
const isStem=(s,g,hard)=>table([s+'is',s+'ies',soft(s)+(g==='m'?'ui':'ai'),s+'į',s+'imi',s+'yje',s+'ie'],[s+'ys',(hard?s:soft(s))+'ų',s+'ims',s+'is',s+'imis',s+'yse',s+'ys']);
const enStem=(w,s,g='m')=>table([w,s+'s',s+(g==='m'?'iui':'iai'),s+'į',g==='m'?s+'iu':s+'imi',s+'yje',s+'ie'],[s+'ys',s+'ų',s+'ims',s+'is',s+'imis',s+'yse',s+'ys']);
const A_PL='ai ų ams us ais uose ai',F_PL='os ų oms as omis ose os',E_PL='ės - ėms es ėmis ėse ės';
const ePl=s=>add(s,E_PL).map((x,i)=>i===1?soft(s)+'ų':x);
function nounGender(w,g){if(g)return g;if(PLURAL_ONLY[w])return PLURAL_ONLY[w][0];if(FEM_IS.has(w)||/(a|ė|sesuo|marti|pati)$/.test(w))return'f';return'm'}
function noun(w,g){
  g=nounGender(w,g);let s,r;
  if(PLURAL_ONLY[w]){const k=PLURAL_ONLY[w];
    r=k==='fi'?{pl:isStem(w.slice(0,-2),'f',HARD_GEN.has(w)).pl}:k==='mu'?table([],add(w.slice(0,-2),'ūs ų ums us umis uose ūs')):k==='ma'?table([],add(w.slice(0,-2),A_PL)):k==='fa'?table([],add(w.slice(0,-2),F_PL)):table([],ePl(w.slice(0,-2)));
    return{g,only:'pl',pl:r.pl}}
  if(w==='šuo'){r=enStem(w,'šun');r.sg.ins='šunimi'}
  else if(w==='sesuo')r=enStem(w,'seser','f');
  else if(w==='duktė')r=enStem(w,'dukter','f');
  else if(w==='mėnuo')r=table(add('mėnes','- io iui į iu yje i').map((x,i)=>i?x:w),add('mėnesi',A_PL));
  else if(w==='žmogus')r={sg:table(add('žmog','us aus ui ų umi uje au')).sg,pl:table([],ePl('žmon')).pl};
  else if(w==='marti'||w==='pati'){s=soft(w.slice(0,-1));r=table([w,...add(s,'os ai ą a oje').slice(0,5),w],add(s,F_PL))}
  else if(w.endsWith('uo'))r=enStem(w,w.slice(0,-2)+'en');
  else if(w.endsWith('ias')){s=w.slice(0,-2);const h=s.slice(0,-1).replace(/č$/,'t').replace(/dž$/,'d');r=table([w,s+'o',s+'ui',s+'ą',s+'u',h+'yje',h+'y'],add(s,A_PL))}
  else if(w.endsWith('as')){s=w.slice(0,-2);const j=s.endsWith('j');r=table([...add(s,`as o ui ą u ${j?'uje':'e'}`),s+(FIRST_NAMES.has(w)?'ai':j?'au':'e')],add(s,A_PL))}
  else if(w.endsWith('is')&&(g==='f'||MASC_I.has(w)))r=isStem(w.slice(0,-2),g,HARD_GEN.has(w));
  else if(/(is|ys)$/.test(w)){s=w.slice(0,-2);const p=soft(s);r=table([w,p+'o',p+'ui',s+'į',p+'u',s+'yje',s+(w.endsWith('ys')?'y':'i')],add(p,A_PL))}
  else if(w.endsWith('us')){s=w.slice(0,-2);const softS=/[ij]$/.test(s);r=table(add(s,'us aus ui ų umi uje au'),add(s,softS?A_PL:'ūs ų ums us umis uose ūs'))}
  else if(w.endsWith('a'))r=table(add(w.slice(0,-1),'a os ai ą a oje a'),add(w.slice(0,-1),F_PL));
  else if(w.endsWith('ė'))r=table(add(w.slice(0,-1),'ė ės ei ę e ėje e'),ePl(w.slice(0,-1)));
  else throw Error('No declension rule for “'+w+'”');
  return{g,...r}}

/* adjectives */
const F_SG='a os ai ą a oje a';
function adj(w){let s,m,f;
  if(w.endsWith('as')){s=w.slice(0,-2);const i=s.endsWith('i'),b=i?s.slice(0,-1):s,p=i?b.replace(/č$/,'t').replace(/dž$/,'d'):b;m=table(add(s,'as o am ą u ame as'),[p+'i',s+'ų',p+'iems',s+'us',s+'ais',s+'uose',p+'i']);f=table(add(s,F_SG),add(s,F_PL))}
  else if(w.endsWith('us')){s=w.slice(0,-2);const p=soft(s);m=table([w,s+'aus',p+'am',s+'ų',p+'u',p+'ame',s+'us'],[s+'ūs',p+'ų',s+'iems',p+'us',p+'ais',p+'uose',s+'ūs']);f=table([s+'i',...add(p,'os ai ą a oje'),s+'i'],add(p,F_PL))}
  else if(w.endsWith('is')){s=w.slice(0,-2);const p=soft(s),e=/(esn|didel)$/.test(s);m=table([w,p+'o',p+'am',s+'į',p+'u',p+'ame',w],e?[s+'i',p+'ų',s+'iems',p+'us',p+'ais',p+'uose',s+'i']:[p+'ai',p+'ų',p+'ams',p+'us',p+'ais',p+'uose',p+'ai']);f=table(add(s,'ė ės ei ę e ėje e'),ePl(s))}
  else throw Error('No rule for adjective “'+w+'”');
  return{m,f}}
const degreeStem=w=>w==='didelis'?'did':w.replace(/i?(as|us|is)$/,'').replace(/č$/,'t').replace(/dž$/,'d');
const compare=w=>({more:degreeStem(w)+'esnis',most:soft(degreeStem(w))+'ausias'});

/* verbs: three forms decide everything else (skaityti, skaito, skaitė) */
const PERSONS=['1sg','2sg','3','1pl','2pl'];
const row=a=>Object.fromEntries(PERSONS.map((p,i)=>[p,a[i]]));
function verb(inf,prs,pst){
  const r=inf.endsWith('tis');if(r)return reflexive(inf,prs,pst);
  const base=inf.replace(/ti$/,''),out={inf};
  if(prs==='yra')out.prs=row(['esu','esi','yra','esame','esate']);
  else if(prs.endsWith('i')){const s=prs.slice(0,-1);out.prs=row([soft(s)+'u',prs,prs,prs+'me',prs+'te'])}
  else if(prs.endsWith('o'))out.prs=row([prs.slice(0,-1)+'au',prs.slice(0,-1)+'ai',prs,prs+'me',prs+'te']);
  else{const s=prs.slice(0,-1),h=/i$/.test(s)?s.slice(0,-1).replace(/č$/,'t').replace(/dž$/,'d'):s;out.prs=row([s+'u',h+'i',prs,prs+'me',prs+'te'])}
  if(pst.endsWith('ė')){const s=pst.slice(0,-1);out.pst=row([soft(s)+'au',s+'ei',pst,pst+'me',pst+'te'])}
  else out.pst=row([pst.slice(0,-1)+'au',pst.slice(0,-1)+'ai',pst,pst+'me',pst+'te']);
  const f=/[sš]$/.test(base)?base:/z$/.test(base)?base.slice(0,-1)+'s':/ž$/.test(base)?base.slice(0,-1)+'š':base+'s';
  // a one-syllable stem in -y or -ū shortens in the third person: būti, bus
  const f3=/^[^aeiouyąęėįųū]*[yū]$/.test(base)?base.replace(/y$/,'i').replace(/ū$/,'u')+'s':f;
  out.fut=row([f+'iu',f+'i',f3,f+'ime',f+'ite']);
  out.frq=row(add(base+'dav','au ai o ome ote'));
  const k=base.replace(/[kg]$/,'')+'k';out.imp=row([null,k,null,k+'ime',k+'ite']);
  out.cnd=row([base+'čiau',base+'tum',base+'tų',base+'tumėme',base+'tumėte']);
  return out}
function reflexive(inf,prs,pst){const b=verb(inf.slice(0,-1),prs.replace(/si$/,''),pst.replace(/si$/,'')),out={inf};
  const m={u:'uosi',i:'iesi',au:'ausi',ai:'aisi',ei:'eisi'};
  for(const t of['prs','pst','fut','frq','imp','cnd'])out[t]=row(PERSONS.map(p=>{const x=b[t][p];if(!x)return null;
    if(p==='3')return x+(t==='fut'?'is':t==='cnd'?'si':'si');
    if(/(me|te)$/.test(x))return x.slice(0,-1)+'ės';
    if(t==='imp')return x+'is';if(t==='cnd'&&p==='2sg')return x+'eisi';
    const e=x.match(/(au|ai|ei|u|i)$/)[1];return x.slice(0,-e.length)+m[e]}));
  return out}

/* which word asks for which case, and how to say why */
const GOV={
  'turėti':['acc','The thing you have is in the accusative'],'neturėti':['gen','Say no, and the accusative turns into the genitive'],
  'mėgti':['acc','What you like, with mėgti, is in the accusative'],'nemėgti':['gen','Say no, and the accusative turns into the genitive'],
  'patikti':['nom','With patinka, the thing you like is the subject, so it stays in the nominative'],
  'norėti':['gen','norėti (to want) takes the genitive'],'reikėti':['gen','reikia (to need) takes the genitive'],'laukti':['gen','laukti (to wait for) takes the genitive'],
  'valgyti':['acc','What you eat is in the accusative'],'gerti':['acc','What you drink is in the accusative'],'žaisti':['acc','The game you play is in the accusative'],
  'skaityti':['acc','What you read is in the accusative'],'rašyti':['acc','What you write is in the accusative'],'piešti':['acc','What you draw is in the accusative'],'matyti':['acc','What you see is in the accusative'],'auginti':['acc','What you raise or grow is in the accusative'],
  'skaudėti':['acc','The part that hurts is in the accusative'],
  'nėra':['gen','nėra (there isn’t) takes the genitive'],'yra':['nom','What is there stays in the nominative'],
  'į':['acc','į (to, into) takes the accusative'],'pas':['acc','pas (to or at someone’s place) takes the accusative'],'per':['acc','per (during, through, across) takes the accusative'],'prieš':['acc','prieš (before, in front of) takes the accusative'],'apie':['acc','apie (about) takes the accusative'],
  'iš':['gen','iš (from) takes the genitive'],'prie':['gen','prie (by, next to) takes the genitive'],'ant':['gen','ant (on) takes the genitive'],'po':['gen','po (after) takes the genitive'],'už':['gen','už (behind) takes the genitive'],'tarp':['gen','tarp (between) takes the genitive'],'be':['gen','be (without) takes the genitive'],
  'su':['ins','su (with) takes the instrumental'],
  tool:['ins','The tool you use is in the instrumental'],transport:['ins','What you travel by is in the instrumental'],
  where:['loc','The place where something is goes in the locative'],when:['acc','The time when it happens goes in the accusative'],whose:['gen','The owner is in the genitive'],to:['dat','The person something is for is in the dative'],calling:['voc','Calling someone changes the ending'],
  'iki':['gen','iki (until, up to) takes the genitive'],'nuo':['gen','nuo (from, since) takes the genitive'],'virš':['gen','virš (above) takes the genitive'],'pro':['acc','pro (past, through) takes the accusative'],
  path:['ins','The way you go along is in the instrumental'],long:['acc','How long something lasts goes in the accusative'],
  'pirkti':['acc','What you buy is in the accusative'],'lankyti':['acc','What you attend or visit is in the accusative'],
  'linkėti':['gen','linkėti (to wish) takes the genitive'],'ieškoti':['gen','ieškoti (to look for) takes the genitive'],
  'padėti':['dat','padėti (to help) takes the dative'],'skambinti':['dat','skambinti (to phone) takes the dative'],
  'groti':['ins','The instrument you play is in the instrumental'],'domėtis':['ins','domėtis (to be interested in) takes the instrumental'],
  job:['ins','What someone is or becomes, after būti and tapti, is in the instrumental'],
  who:['dat','With patinka, the person who likes it is in the dative'],needs:['dat','With reikia, the person who needs it is in the dative'],hurts:['dat','With skauda, the person who is hurting is in the dative'],
  name:['gen','In a name like this, the first word is in the genitive'],
  many:['nom','After two to nine, use the plural'],lots:['gen','After ten to twenty, and after kiek or daug, use the genitive plural']};
for(const v of Object.keys(GOV))if(/ti(s)?$/.test(v)&&GOV[v][0]==='acc'&&!v.startsWith('ne')&&v!=='skaudėti')GOV['ne'+v]??=['gen','Say no, and the accusative turns into the genitive'];
const WHEN={pernai:['pst','pernai (last year) needs the past'],seniau:['pst','seniau (in the old days) needs the past'],vakar:['pst','vakar (yesterday) needs the past'],rytoj:['fut','rytoj (tomorrow) goes with the future'],dabar:['prs','dabar (now) needs the present']};
const PRON={'1sg':['aš','I'],'2sg':['tu','you'],'3':['jis, ji and jie','he, she and they'],'1pl':['mes','we'],'2pl':['jūs','you all']};
const TENSE={prs:'present',pst:'past',fut:'future',frq:'used to',imp:'command',cnd:'would'};
module.exports={CASES,CASE_NAME,CASE_LT,GOV,WHEN,PRON,TENSE,PERSONS,noun,nounGender,adj,compare,verb,soft,PLURAL_ONLY};
