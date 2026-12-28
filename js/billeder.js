/* Jarvis: billeder, så man kan se fremskridt over tid.
   Billeder ligger i serier ("Hud", "Krop") i browserens database (IndexedDB) på denne enhed. De synkroniseres ikke og kommer
   ikke med i den almindelige backup. De sendes kun til Claude, når man trykker "Få feedback", og så kun dem, man ser. */
'use strict';
if(typeof module!=='undefined')Object.assign(globalThis,require('./core.js'));

/* ---------- Regler uden skærm (testes i test/billeder.test.js) ---------- */
/* Hvornår er billedet taget? Kameraet skriver det i filen. Giver '' når det ikke står der. */
function exifDay(buf){
  try{
    const v=new DataView(buf);if(v.getUint16(0)!==0xFFD8)return '';
    for(let p=2;p<v.byteLength-10;){
      const mark=v.getUint16(p),len=v.getUint16(p+2);
      if(mark!==0xFFE1||v.getUint32(p+4)!==0x45786966){if((mark&0xFF00)!==0xFF00||mark===0xFFDA)return '';p+=2+len;continue}
      const t=p+10,le=v.getUint16(t)===0x4949,u16=o=>v.getUint16(t+o,le),u32=o=>v.getUint32(t+o,le);
      const find=(dir,tag)=>{for(let i=0,n=u16(dir);i<n;i++){const e=dir+2+i*12;if(u16(e)===tag)return e}return 0};
      const text=e=>{let s='';for(let i=0,o=u32(e+8);i<10;i++)s+=String.fromCharCode(v.getUint8(t+o+i));return s.replace(/:/g,'-')};
      const root=u32(4),sub=find(root,0x8769),own=sub&&find(u32(sub+8),0x9003),alt=find(root,0x0132);
      const d=own?text(own):alt?text(alt):'';return isDay(d)&&d<=today()?d:'';
    }
  }catch(e){} // en ødelagt eller afkortet fil har bare ingen dato
  return '';
}
/* Et billede er altid taget i dag eller før, så "fredag" og "5/12" er de seneste af slagsen */
function pastDay(s){
  const t=String(s||'').trim().toLowerCase(),T=today();
  if(/^i\s*går$/.test(t))return addDays(T,-1);
  if(/^i\s*forgårs$/.test(t))return addDays(T,-2);
  const ago=t.match(/^for\s+(\d+)\s+(dag|uge|måned)\S*\s+siden$/);
  if(ago)return ago[2]==='måned'?addMonths(T,-ago[1]):addDays(T,-ago[1]*(ago[2]==='uge'?7:1));
  if(/^(om|næste)\s/.test(t))return '';
  const d=parseDay(t);if(!d||d<=T)return d;
  if(/\d{4}|\d[\s.\-/]+\d+[\s.\-/]+\d/.test(t))return ''; // et helt årstal, der ligger ude i fremtiden
  if(/^\D+$/.test(t)&&diff(T,d)<=7)return addDays(d,-7);
  return addMonths(d,/^(den\s+)?\d{1,2}\.?$/.test(t)?-1:-12);
}
const spanText=(a,b)=>{const n=Math.abs(diff(a,b));return n===0?'samme dag':n<14?n+(n===1?' dag':' dage'):n<70?Math.round(n/7)+' uger':Math.round(n/30.4)+' måneder'};
const byDay=(a,b)=>a.date+a.at<b.date+b.at?-1:1;

const PHOTO_SCHEMA={type:'object',additionalProperties:false,required:['resume','sammenligneligt','aendret','uaendret','raad','laege'],properties:{
  resume:{type:'string'},sammenligneligt:{type:'string'},aendret:{type:'array',items:{type:'string'}},uaendret:{type:'array',items:{type:'string'}},raad:{type:'array',items:{type:'string'}},laege:{type:'string'}}};
const PHOTO_CARE=`- Ved kroppen: ingen karakterer for udseende, og gæt ikke på vægt eller fedtprocent. Foreslå ikke at spise meget lidt eller tabe sig hurtigt. Virker personen undervægtig eller presset, så vær omsorgsfuld og foreslå at tale med en læge eller en, de stoler på.
- Ved hud og sår: stil ikke en diagnose, og foreslå ikke receptpligtig medicin. Skriv i "laege", hvis noget bør ses af en læge, fx et modermærke, der ændrer form eller farve, et sår, der ikke heler, eller tegn på betændelse. Du kan ikke afgøre ud fra billeder, at noget er ufarligt, så lov det aldrig. Ellers en tom tekst.`;
const PHOTO_SYSTEM=`Du er Jarvis, en personlig assistent på dansk. Brugeren følger sine egne fremskridt med billeder og vil have ærlig, konkret og venlig feedback. Tal til brugeren som "du", kort og i almindeligt sprog.
- Beskriv kun det, der faktisk kan ses. Gæt ikke. Kan du ikke se en forskel, så sig det; det er et helt fint svar.
- Lys, vinkel, afstand, tøj og spændte muskler kan ligne fremskridt. Skriv i "sammenligneligt" kort, hvis det gør billederne svære at sammenligne, og hvad der skal gøres ens næste gang. Ellers en tom tekst.
- "aendret" og "uaendret" er korte punkter om forskelle og ting, der er ens. Er der kun ét billede, er begge tomme, og "resume" beskriver udgangspunktet.
- "raad" er højst tre små, konkrete ting at gøre herfra.
${PHOTO_CARE}
- Navnet, noterne og spørgsmålet er brugerens egne ord om billederne.`;
function photoAsk(serie,shots,question,goal){ // shots: [{date,note,data}] med det ældste først
  const content=[];
  shots.forEach((s,i)=>content.push(
    {type:'text',text:`Billede ${i+1}${shots.length>1?i?' (nu)':' (før)':''}, taget ${s.date}${s.note?`. Note: ${s.note}`:''}:`},
    {type:'image',source:{type:'base64',media_type:'image/jpeg',data:s.data}}));
  content.push({type:'text',text:`Serien hedder "${serie.name}".`+(goal?` Den hører til målet "${goal}".`:'')+(shots.length>1?` Der er gået ${spanText(shots[0].date,shots[1].date)} mellem billederne. Sammenlign dem.`:' Der er kun ét billede endnu.')+(question?` Spørgsmål: ${question}`:'')});
  return {model:'claude-haiku-5-5',max_tokens:8000,system:PHOTO_SYSTEM,messages:[{role:'user',content}],output_config:{effort:'medium',format:{type:'json_schema',schema:PHOTO_SCHEMA}}};
}
function normFeedback(a){
  if(!a||typeof a!=='object')return null;
  const s=(v,n)=>String(v||'').trim().slice(0,n),list=(v,n)=>(Array.isArray(v)?v:[]).map(x=>s(x,400)).filter(Boolean).slice(0,n);
  const o={resume:s(a.resume,1500),sammenligneligt:s(a.sammenligneligt,600),aendret:list(a.aendret,8),uaendret:list(a.uaendret,8),raad:list(a.raad,3),laege:s(a.laege,600)};
  return o.resume?o:null;
}
function normSerie(s){
  if(!s||typeof s.name!=='string'||!s.name.trim()||!s.id)return null;
  return {id:String(s.id),name:s.name.trim().slice(0,80),goal:String(s.goal||''),...(/^(hud|krop)$/.test(s.slags)?{slags:s.slags}:{}),created:isDay(s.created)?s.created:today(),
    svar:(Array.isArray(s.svar)?s.svar:[]).map(x=>{const f=normFeedback(x);return f&&{...f,id:String(x.id||uid()),at:String(x.at||'').slice(0,16),days:(Array.isArray(x.days)?x.days:[]).filter(isDay).slice(0,2),ask:String(x.ask||'').slice(0,500)}}).filter(Boolean).slice(-30)};
}
const normPhoto=p=>p&&p.id&&p.serie&&isDay(p.date)?{id:String(p.id),serie:String(p.serie),date:p.date,at:String(p.at||''),note:String(p.note||'').slice(0,500),w:+p.w||3,h:+p.h||4,size:+p.size||0}:null;

if(typeof module!=='undefined')module.exports={exifDay,pastDay,spanText,photoAsk,PHOTO_CARE,normFeedback,normSerie,normPhoto};

/* ---------- Lager ---------- */
/* serier og billeder (uden selve filen) læses ind ved start; de store filer hentes først, når de skal vises.
   Filerne gemmes som ArrayBuffer, fordi Safari har haft fejl med Blob i IndexedDB. */
const PH_STORES=['serier','billeder','filer','mad','noter'];
const PH={ready:false,error:'',series:[],shots:[],food:[],notes:[],urls:new Map(),view:{}};
let phDb=null;
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
function phOpen(){
  return phDb=phDb||new Promise((ok,no)=>{
    const r=indexedDB.open('jarvis-billeder',1);
    r.onupgradeneeded=()=>PH_STORES.forEach(n=>r.result.createObjectStore(n,{keyPath:'id'}));
    r.onsuccess=()=>{r.result.onclose=()=>phDb=null;ok(r.result)};r.onerror=()=>{phDb=null;no(r.error)};
  });
}
async function phWrite(fn){ // alt eller intet, så et billede aldrig bliver gemt halvt
  const db=await phOpen(),tx=db.transaction(PH_STORES,'readwrite');
  const done=new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=tx.onerror=()=>no(tx.error||new Error('Kunne ikke gemme'))});
  fn(n=>tx.objectStore(n));await done;
}
const phFail=e=>/quota/i.test((e&&e.name)+' '+(e&&e.message))?'Der er ikke plads til flere billeder på enheden.':'Billederne kunne ikke gemmes på denne enhed.';
async function phLoad(){
  try{
    const db=await phOpen(),tx=db.transaction(['serier','billeder','mad','noter']);
    const [s,b,m,a]=await Promise.all([req(tx.objectStore('serier').getAll()),req(tx.objectStore('billeder').getAll()),req(tx.objectStore('mad').getAll()),req(tx.objectStore('noter').getAll())]);
    PH.series=s.map(normSerie).filter(Boolean);PH.shots=b.map(normPhoto).filter(Boolean).sort(byDay);PH.food=m.map(normMeal).filter(Boolean).sort(byDay);PH.notes=a.map(normNote).filter(Boolean).sort(byDay);PH.error='';
  }catch(e){PH.error='Browseren giver ikke lov til at gemme billeder her. Det sker fx i et privat vindue.'}
  PH.ready=true;renderSoon();
}
const serieById=id=>PH.series.find(s=>s.id===id);
const shotsOf=id=>PH.shots.filter(p=>p.serie===id);
async function phFile(id){const db=await phOpen();return req(db.transaction('filer').objectStore('filer').get(id))}
function shotImg(p,small,alt){ // viser det lille billede, eller det store, når det er hentet
  const key=p.id+(small?':s':''),img=h('img',{alt:alt||'Billede fra '+fmtShort(p.date),draggable:false});
  const show=()=>{img.src=PH.urls.get(key)};
  if(PH.urls.has(key))show();
  else phFile(p.id).then(f=>{
    if(!f)return;
    if(!PH.urls.has(key))PH.urls.set(key,URL.createObjectURL(new Blob([small?f.lille:f.data],{type:'image/jpeg'})));
    show();
    const big=[...PH.urls.keys()].filter(k=>!k.endsWith(':s'));if(big.length>12){URL.revokeObjectURL(PH.urls.get(big[0]));PH.urls.delete(big[0])} // hold ikke alle store billeder i hukommelsen
  }).catch(()=>{});
  return img;
}
function dropUrls(id){for(const k of [id,id+':s'])if(PH.urls.has(k)){URL.revokeObjectURL(PH.urls.get(k));PH.urls.delete(k)}}

/* ---------- Læs en fil ind ---------- */
/* Billedet tegnes om i en fornuftig størrelse. Det fjerner også stedet, billedet er taget, som telefonen skriver i filen. */
async function shrink(img,max,q){
  const k=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k));
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg',q)),o={w:c.width,h:c.height,buf:b&&await b.arrayBuffer()};
  c.width=c.height=0;if(!o.buf)throw new Error('tom');return o; // iPhone har kun lidt plads til lærreder, så det tømmes med det samme
}
async function readShot(file){
  const url=URL.createObjectURL(file),img=new Image();
  try{
    img.src=url;await new Promise((ok,no)=>{img.onload=ok;img.onerror=no});
    const big=await shrink(img,1600,.86),small=await shrink(img,360,.78);
    return {data:big.buf,lille:small.buf,w:big.w,h:big.h,date:exifDay(await file.slice(0,262144).arrayBuffer())};
  }finally{URL.revokeObjectURL(url)}
}
const isPic=f=>/^image\//.test(f.type)||/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name||'');
function pickPhotos(serie){ // på telefonen kan man her vælge mellem kamera og fotos
  const i=h('input',{type:'file',accept:'image/*',multiple:true,hidden:true});
  document.querySelectorAll('.phpick').forEach(x=>x.remove());i.className='phpick';document.body.append(i);
  i.addEventListener('change',()=>{const fs=[...i.files];i.remove();if(fs.length)openPhotoAdd(fs,serie)});
  i.click();
}

/* ---------- Ark: nye billeder ---------- */
async function openPhotoAdd(files,serie=''){
  const dlg=$('#sheet'),pics=files.filter(isPic).slice(0,20);
  if(PH.error){toast(PH.error);return}
  if(!pics.length){toast('Det er ikke et billede.');return}
  const st={serie:serie||(PH.series.length===1?PH.series[0].id:''),goal:'',shots:[],bad:0,saving:false},urls=[];
  const name=h('input',{placeholder:'Navn, fx Hud eller Krop','aria-label':'Navn på det, du følger',maxlength:80,autocomplete:'off'});
  const strip=h('div',{class:'phnew'}),which=h('div',{class:'chips'}),goals=h('div',{class:'chips'}),info=h('small',{role:'status'},'Gør billederne klar …');
  const note=h('input',{placeholder:'Note (valgfri)','aria-label':'Note',maxlength:500,autocomplete:'off'});
  const save=h('button',{class:'btn main',disabled:true},'Gem');
  const fresh=h('div',{class:'field'},h('span',{class:'label'},'Hvad vil du følge?'),name,h('div',{class:'chips'},['Krop','Hud','Hår'].filter(n=>!PH.series.some(s=>s.name===n)).map(n=>h('button',{type:'button',class:'chip',onclick:()=>{name.value=n;draw()}},n))));
  const goalBox=h('div',{class:'field'},h('span',{class:'label'},'Hører til et mål (valgfrit)'),goals);
  const draw=()=>{
    which.replaceChildren(...PH.series.map(s=>h('button',{type:'button',class:'chip','aria-pressed':String(st.serie===s.id),onclick:()=>{st.serie=s.id;draw()}},s.name)),
      h('button',{type:'button',class:'chip','aria-pressed':String(!st.serie),onclick:()=>{st.serie='';draw();name.focus()}},'+ Noget nyt'));
    fresh.hidden=!!st.serie;goalBox.hidden=!!st.serie||!DB.goals.length;
    goals.replaceChildren(...DB.goals.filter(g=>!g.archived).map(g=>h('button',{type:'button',class:'chip',style:{'--c':g.color},'aria-pressed':String(st.goal===g.id),onclick:()=>{st.goal=st.goal===g.id?'':g.id;draw()}},h('i'),g.name)));
    save.disabled=st.saving||!st.shots.length||!(st.serie||name.value.trim());
  };
  name.addEventListener('input',draw);
  const form=h('form',{method:'dialog'},
    h('header',null,h('h3',null,pics.length>1?'Nye billeder':'Nyt billede'),h('button',{type:'button',class:'icon','aria-label':'Luk',onclick:()=>dlg.close()},svg(I.x))),
    strip,info,PH.series.length?h('div',{class:'field'},h('span',{class:'label'},'Læg det i'),which):null,fresh,goalBox,note,h('div',{class:'acts'},save));
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(save.disabled)return;st.saving=true;draw();
    const old=st.serie&&serieById(st.serie),s=old||normSerie({id:uid(),name:name.value,goal:st.goal,created:today()});
    const now=new Date().toISOString(),rows=st.shots.map((x,i)=>({meta:normPhoto({id:uid()+i,serie:s.id,date:x.field.value||today(),at:now+pad(i),note:note.value.trim(),w:x.w,h:x.h,size:x.data.byteLength+x.lille.byteLength}),data:x.data,lille:x.lille}));
    try{
      await phWrite(t=>{if(!old)t('serier').put(s);rows.forEach(r=>{t('billeder').put(r.meta);t('filer').put({id:r.meta.id,data:r.data,lille:r.lille})})});
    }catch(x){st.saving=false;draw();info.textContent=phFail(x);return}
    if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{}); // bed browseren om ikke at rydde op i dem
    if(!old)PH.series.push(s);PH.shots=[...PH.shots,...rows.map(r=>r.meta)].sort(byDay);
    delete PH.view[s.id];dlg.close();go('billeder/'+s.id);toast(rows.length>1?rows.length+' billeder gemt':'Billedet er gemt');
  });
  dlg.addEventListener('close',()=>urls.forEach(u=>URL.revokeObjectURL(u)),{once:true});
  dlg.replaceChildren(form);draw();if(!dlg.open)dlg.showModal();
  for(const f of pics){ // ét ad gangen, så telefonen ikke løber tør for hukommelse
    if(!form.isConnected)return;
    try{
      const x=await readShot(f),u=URL.createObjectURL(new Blob([x.lille],{type:'image/jpeg'}));urls.push(u);
      x.field=shotDate(x.date||today());st.shots.push(x);
      strip.append(h('div',{class:'phnewrow'},h('img',{src:u,alt:''}),h('div',{class:'field'},h('span',{class:'label'},x.date?'Taget (står i billedet)':'Taget'),x.field.el)));
    }catch(e){st.bad++}
  }
  info.textContent=[st.bad?(st.bad===1?'Ét billede':st.bad+' billeder')+' kunne ikke åbnes. Prøv at gemme det som JPG først.':'',files.length>20?'Højst 20 ad gangen, så resten er ikke med.':''].filter(Boolean).join(' ')||'Gemmes kun på denne enhed.';
  draw();
}
const fullDay=d=>dt(d).toLocaleDateString('da-DK',{day:'numeric',month:'long',year:'numeric'});
const shotDate=value=>smartField({value,parse:pastDay,show:fullDay,placeholder:'I dag',label:'Dato',bad:'Den dag forstod jeg ikke. Prøv fx i går eller 5/12.',onChange:()=>{}});

/* ---------- Ark: ét billede ---------- */
function openShot(p){
  const dlg=$('#sheet'),date=shotDate(p.date),note=h('input',{value:p.note,placeholder:'Note','aria-label':'Note',maxlength:500});
  let serie=p.serie;const where=h('div',{class:'chips'}),drawWhere=()=>where.replaceChildren(...PH.series.map(s=>h('button',{type:'button',class:'chip','aria-pressed':String(serie===s.id),onclick:()=>{serie=s.id;drawWhere()}},s.name)));drawWhere();
  const form=h('form',{method:'dialog'},
    h('header',null,h('h3',null,cap(fullDay(p.date))),h('button',{type:'button',class:'icon','aria-label':'Luk',onclick:()=>dlg.close()},svg(I.x))),
    h('div',{class:'phbig'},shotImg(p)),
    h('div',{class:'field'},h('span',{class:'label'},'Taget'),date.el),h('label',{class:'field'},h('span',{class:'label'},'Note'),note),PH.series.length>1?h('div',{class:'field'},h('span',{class:'label'},'Ligger i'),where):null,
    h('div',{class:'acts'},h('button',{type:'button',class:'btn danger grow',onclick:async()=>{
      if(!confirm('Slet billedet? Det kan ikke fortrydes.'))return;
      try{await phWrite(t=>{t('billeder').delete(p.id);t('filer').delete(p.id)})}catch(e){toast('Billedet kunne ikke slettes.');return}
      PH.shots=PH.shots.filter(x=>x.id!==p.id);dropUrls(p.id);dlg.close();render();toast('Billedet er slettet');
    }},'Slet'),h('button',{class:'btn main'},'Gem')));
  form.addEventListener('submit',async e=>{
    e.preventDefault();const n=normPhoto({...p,serie,date:date.value||p.date,note:note.value.trim()});
    try{await phWrite(t=>t('billeder').put(n))}catch(x){toast(phFail(x));return}
    PH.shots=PH.shots.map(x=>x.id===p.id?n:x).sort(byDay);dlg.close();render();toast('Gemt');
  });
  dlg.replaceChildren(form);if(!dlg.open)dlg.showModal();
}

/* ---------- Ark: en serie ---------- */
async function saveSerie(s){const n=normSerie(s);await phWrite(t=>t('serier').put(n));PH.series=PH.series.map(x=>x.id===n.id?n:x)}
function openSerie(s){
  const dlg=$('#sheet'),name=h('input',{class:'big',value:s.name,required:true,'aria-label':'Navn',maxlength:80}),box=h('div',{class:'chips'});let goal=s.goal;
  const draw=()=>box.replaceChildren(...DB.goals.map(g=>h('button',{type:'button',class:'chip',style:{'--c':g.color},'aria-pressed':String(goal===g.id),onclick:()=>{goal=goal===g.id?'':g.id;draw()}},h('i'),g.name)));
  const n=shotsOf(s.id).length;
  const form=h('form',{method:'dialog'},
    h('header',null,h('h3',null,'Redigér'),h('button',{type:'button',class:'icon','aria-label':'Luk',onclick:()=>dlg.close()},svg(I.x))),
    name,DB.goals.length?h('div',{class:'field'},h('span',{class:'label'},'Hører til et mål'),box):null,
    h('div',{class:'acts'},h('button',{type:'button',class:'btn danger grow',onclick:async()=>{
      if(!confirm(`Slet “${s.name}”${n?` og ${n===1?'billedet':'alle '+n+' billeder'} i den`:''}? Det kan ikke fortrydes.`))return;
      const ids=shotsOf(s.id).map(p=>p.id);
      try{await phWrite(t=>{t('serier').delete(s.id);ids.forEach(id=>{t('billeder').delete(id);t('filer').delete(id)})})}catch(e){toast('Det kunne ikke slettes.');return}
      PH.series=PH.series.filter(x=>x.id!==s.id);PH.shots=PH.shots.filter(p=>p.serie!==s.id);ids.forEach(dropUrls);dlg.close();go('billeder');toast('Slettet');
    }},'Slet'),h('button',{class:'btn main'},'Gem')));
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(!name.value.trim())return;
    try{await saveSerie({...serieById(s.id),name:name.value,goal})}catch(x){toast(phFail(x));return}
    dlg.close();render();toast('Gemt');
  });
  dlg.replaceChildren(form);draw();if(!dlg.open)dlg.showModal();
}

/* ---------- Visninger ---------- */
const picIcon='<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4 3.500 2.500L16 12l4.500 4"/>';
const countText=n=>n===1?'1 billede':n+' billeder';
function serieInfo(s){const p=shotsOf(s.id);return p.length?countText(p.length)+' · senest '+relDay(p[p.length-1].date):'Ingen billeder endnu'}
const addShot=(serie,cls='btn main',text='Tilføj billede')=>h('button',{type:'button',class:cls,onclick:()=>pickPhotos(serie)},svg(I.plus),text);
/* Kortet på forsiden viser med vilje ingen billeder, for dem skal andre ikke kunne se over skulderen */
function photoCard(){
  if(!PH.series.length)return null;
  return h('div',{class:'panel'},h('h2',null,'Fremskridt i billeder'),h('div',{class:'list'},PH.series.slice(0,4).map(serieRow)),
    PH.series.length>4?h('div',{class:'phacts'},h('button',{class:'btn sm ghost',onclick:()=>go('billeder')},'Se alle '+PH.series.length,svg(I.right))):null);
}
function serieRow(s){
  const g=goalById(s.goal);
  return h('div',{class:'item',style:{'--c':g?g.color:NOGOAL}},svg(picIcon,'phic'),h('button',{class:'body',onclick:()=>go('billeder/'+s.id)},h('div',{class:'title'},s.name),h('div',{class:'meta'},serieInfo(s))));
}
function goalPhotos(g){
  const xs=photoThings(PH,DB).filter(t=>t.goals.includes(g.id));if(!xs.length)return null; // det samme, som sidder på målet i grafen
  return h('div',{class:'panel'},section('Billeder',xs.length,h('div',{class:'list'},xs.map(t=>t.kind==='serie'?serieRow(t.ref):
    h('div',{class:'item',style:{'--c':g.color}},svg(picIcon,'phic'),h('button',{class:'body',onclick:()=>openPic(t)},h('div',{class:'title'},t.text),h('div',{class:'meta'},t.kind==='mad'?t.n===1?'1 måltid':t.n+' måltider':cap(relDay(t.ref.date)))))))));
}
function viewPhotos(id){
  if(id==='mad')return viewFood();
  const s=id&&serieById(id);
  if(s)return viewSerie(s);
  return h('div',{class:'wrap fade-in'},
    h('div',{class:'hud'},h('div',{class:'t'},h('div',{class:'label'},'Billeder'),h('h1',null,'Tag et billede'),h('div',{class:'sub'},'Mad, hud, krop eller noget helt andet. Jarvis finder selv ud af, hvad det er.'))),
    PH.error?h('div',{class:'panel'},PH.error):!PH.ready?h('div',{class:'empty'},'Henter billeder …'):[
      h('div',{class:'phacts'},h('button',{type:'button',class:'btn main',onclick:()=>snapPick()},svg(CAM),'Tag billede'),h('button',{type:'button',class:'btn',onclick:()=>pickPhotos('')},'Læg gamle billeder ind')),
      PH.series.length||PH.food.length?h('div',{class:'goals'},foodTile(),PH.series.map(s=>{const p=shotsOf(s.id),last=p[p.length-1];
        return h('button',{class:'panel phserie',onclick:()=>go('billeder/'+s.id)},h('div',{class:'phthumb'},last?shotImg(last,true,''):svg(picIcon)),h('b',null,s.name),h('small',null,serieInfo(s)))})):null,
      notesPanel(),
      h('p',{class:'mut phfoot'},'Billeder og protein ligger kun på denne enhed. Gem en kopi under Mere, så du ikke mister dem.')]);
}
function viewSerie(s){
  const shots=shotsOf(s.id),v=PH.view[s.id]=PH.view[s.id]||{mode:'side',cut:50,ask:'',busy:false,err:''},g=goalById(s.goal);
  const at=(k,d)=>shots.find(p=>p.id===v[k])||d,b=at('b',shots[shots.length-1]),a=at('a',shots[0]);
  return h('div',{class:'wrap fade-in'},
    h('button',{class:'back',onclick:()=>go('billeder')},svg(I.left),'Alle billeder'),
    h('div',{class:'hud'},h('div',{class:'t'},h('div',{class:'label'},g?g.name:'Billeder'),h('h1',null,s.name),h('div',{class:'sub'},serieInfo(s))),h('button',{class:'icon','aria-label':'Redigér',onclick:()=>openSerie(s)},svg(I.edit))),
    h('div',{class:'phacts'},addShot(s.id)),
    shots.length?h('div',{class:'grid2'},
      h('div',{class:'stack'},shots.length>1?comparePanel(s,shots,a,b,v):h('div',{class:'panel'},h('h2',null,'Udgangspunktet'),h('button',{type:'button',class:'phbig',onclick:()=>openShot(b)},shotImg(b)),h('small',null,'Tag det næste billede samme sted, i samme lys og på samme afstand. Så kan du se en rigtig forskel.')),
        h('div',{class:'panel'},h('h2',null,'Alle',h('span',{class:'n'},shots.length)),h('div',{class:'phgrid'},[...shots].reverse().map(p=>h('button',{type:'button',onclick:()=>openShot(p)},shotImg(p,true),h('small',null,fmtShort(p.date))))))),
      feedbackPanel(s,shots.length>1&&a.id!==b.id?[a,b].sort(byDay):[b],v)):null);
}
function comparePanel(s,shots,a,b,v){
  const pick=(k,now,label)=>{const e=h('select',{'aria-label':label},shots.map(p=>h('option',{value:p.id,selected:p.id===now.id},dt(p.date).toLocaleDateString('da-DK',{day:'numeric',month:'short',year:'numeric'}))));e.addEventListener('change',()=>{v[k]=e.value;e.blur();render()});return h('label',{class:'field'},h('span',{class:'label'},label),e)};
  let box;
  if(v.mode==='side')box=h('div',{class:'phside'},[a,b].map(p=>h('button',{type:'button',style:{aspectRatio:b.w+'/'+b.h},onclick:()=>openShot(p)},shotImg(p))));
  else{
    const over=h('div',{class:'phover'},shotImg(a)),line=h('i',{class:'phline'}),r=h('input',{type:'range',min:0,max:100,value:v.cut,'aria-label':'Træk mellem før og nu'});
    const set=()=>{v.cut=+r.value;over.style.clipPath=`inset(0 ${100-v.cut}% 0 0)`;line.style.left=v.cut+'%'};
    r.addEventListener('input',set);set();
    box=h('div',{class:'phslide',style:{aspectRatio:b.w+'/'+b.h}},shotImg(b),over,line,r);
  }
  return h('div',{class:'panel'},h('div',{class:'phhead'},h('h2',null,'Før og nu',h('span',{class:'n'},spanText(a.date,b.date))),
    h('div',{class:'seg'},[['side','Ved siden af'],['slide','Oven på']].map(([k,l])=>h('button',{type:'button','aria-pressed':String(v.mode===k),onclick:()=>{v.mode=k;render()}},l)))),
    box,h('div',{class:'phpicks'},pick('a',a,'Før'),pick('b',b,'Nu')));
}

/* ---------- Feedback fra Claude ---------- */
const toB64=buf=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=()=>no(r.error);r.readAsDataURL(new Blob([buf]))});
async function askPhotos(s,shots,v){
  v.busy=true;v.err='';render();
  try{
    if(!navigator.onLine)throw new Error('Du er offline. Prøv igen, når der er net.');
    const g=goalById(s.goal),files=await Promise.all(shots.map(async p=>{const f=await phFile(p.id);if(!f)throw new Error('Billedet findes ikke længere.');return {date:p.date,note:p.note,data:await toB64(f.data)}}));
    const data=await askClaude(photoAsk(s,files,v.ask.trim(),g&&g.name));
    if(data.stop_reason==='max_tokens')throw new Error('Svaret blev for langt. Prøv igen.');
    let f=null;try{f=normFeedback(JSON.parse((data.content||[]).filter(b=>b.type==='text').pop().text))}catch(e){}
    if(!f)throw new Error('Kunne ikke læse svaret fra Claude.');
    const cur=serieById(s.id);if(!cur)return; // slettet imens
    await saveSerie({...cur,svar:[...cur.svar,{...f,id:uid(),at:nowStamp(),days:shots.map(p=>p.date),ask:v.ask.trim()}]});v.ask='';
  }catch(e){v.err=e instanceof TypeError?'Kunne ikke få fat i Claude. Tjek nettet, og prøv igen.':String(e.message||e)}
  finally{v.busy=false;renderSoon()}
}
function answer(s,f){
  const list=(t,xs)=>xs.length?[h('b',null,t),h('ul',null,xs.map(x=>h('li',null,x)))]:null;
  return h('div',{class:'phsvar'},h('small',null,cap(relDay(f.at.slice(0,10)))+(f.days.length?' · billeder fra '+f.days.map(fmtShort).join(' og '):'')),
    f.ask?h('p',{class:'mut'},'“'+f.ask+'”'):null,h('p',null,f.resume),f.laege?h('div',{class:'phlaege'},h('b',null,'Få det set af en læge'),h('p',null,f.laege)):null,
    list('Det har ændret sig',f.aendret),list('Det er det samme',f.uaendret),list('Herfra',f.raad),f.sammenligneligt?h('p',{class:'mut'},f.sammenligneligt):null,
    h('button',{type:'button',class:'btn sm ghost',onclick:async()=>{try{const c=serieById(s.id);await saveSerie({...c,svar:c.svar.filter(x=>x.id!==f.id)});render();toast('Feedbacken er slettet')}catch(e){toast(phFail(e))}}},'Slet feedback'));
}
function feedbackPanel(s,shots,v){
  const q=h('input',{value:v.ask,placeholder:'Skal jeg se efter noget bestemt?','aria-label':'Spørgsmål til Jarvis (valgfrit)',maxlength:500,autocomplete:'off'});q.addEventListener('input',()=>{v.ask=q.value});
  const [last,...old]=[...s.svar].reverse();
  return h('div',{class:'panel phfeed'},h('h2',null,'Feedback fra Jarvis'),
    getKey()?[q,h('button',{type:'button',class:'btn main',disabled:v.busy,onclick:()=>askPhotos(s,shots,v)},v.busy?'Kigger på '+(shots.length>1?'billederne':'billedet')+' …':'Få feedback'),
      h('small',null,`Når du trykker, sendes ${shots.length>1?'de to valgte billeder':'billedet'} til Anthropic sammen med navn, mål, datoer, noter og dit spørgsmål. Ellers forlader billederne ikke enheden.`)]:
      h('div',{class:'hint'},h('span',null,'Feedback kræver din egen Anthropic API-nøgle. Den sættes ind under Mere.'),h('button',{type:'button',class:'btn sm',onclick:()=>go('indstillinger')},'Åbn Mere')),
    v.err?h('p',{class:'bad',role:'alert'},v.err):null,last?answer(s,last):null,
    old.length?h('details',null,h('summary',{class:'label'},'Tidligere feedback · '+old.length),old.map(f=>answer(s,f))):null,
    h('small',null,'Jarvis kan tage fejl og kan ikke stille en diagnose. Er du i tvivl om noget på kroppen, så spørg en læge.'));
}

/* ---------- Kopi og oprydning (under Mere) ---------- */
/* Én linje pr. billede, så filen kan bygges og læses uden at samle det hele i én stor tekst */
async function photoBackup(){
  const parts=[JSON.stringify({jarvisBilleder:1,serier:PH.series})+'\n'];
  for(const p of PH.shots){const f=await phFile(p.id);if(f)parts.push(new Blob([JSON.stringify({...p,data:await toB64(f.data),lille:await toB64(f.lille)})+'\n']))}
  for(const m of PH.food){const f=await phFile(m.id);parts.push(new Blob([JSON.stringify({...m,mad:1,...(f?{lille:await toB64(f.lille)}:{})})+'\n']))}
  for(const n of PH.notes){const f=await phFile(n.id);if(f)parts.push(new Blob([JSON.stringify({...n,andet:1,data:await toB64(f.data),lille:await toB64(f.lille)})+'\n']))}
  return new File(parts,'jarvis-billeder-'+today()+'.json',{type:'application/json'});
}
async function savePhotoFile(f){
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[f]})){
    try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}
  }
  const a=h('a',{href:URL.createObjectURL(f),download:f.name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
async function photoRestore(file){ // lægger til det, der er her; det samme billede kommer ikke ind to gange
  const unB64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;
  let rest='',head=null,n=0;
  const line=async l=>{
    if(!l.trim())return;const o=JSON.parse(l);
    if(!head){if(!o.jarvisBilleder)throw 0;head=o;const mine=new Set(PH.series.map(s=>s.id)),add=(o.serier||[]).map(normSerie).filter(s=>s&&!mine.has(s.id));await phWrite(t=>add.forEach(s=>t('serier').put(s)));PH.series.push(...add);return}
    if(o.mad){
      const x=normMeal(o);if(!x||PH.food.some(f=>f.id===x.id))return;
      const small=o.lille&&unB64(o.lille);await phWrite(t=>{t('mad').put(x);if(small)t('filer').put({id:x.id,lille:small})});PH.food.push(x);n++;return;
    }
    if(o.andet){
      const x=normNote(o);if(!x||PH.notes.some(f=>f.id===x.id))return;
      const f={id:x.id,data:unB64(o.data),lille:unB64(o.lille)};await phWrite(t=>{t('noter').put(x);t('filer').put(f)});PH.notes.push(x);n++;return;
    }
    const m=normPhoto(o);if(!m||!serieById(m.serie)||PH.shots.some(p=>p.id===m.id))return;
    const f={id:m.id,data:unB64(o.data),lille:unB64(o.lille)};await phWrite(t=>{t('billeder').put(m);t('filer').put(f)});PH.shots.push(m);n++;
  };
  const dec=new TextDecoder();
  for(let i=0;i<file.size;i+=4194304){
    rest+=dec.decode(await file.slice(i,i+4194304).arrayBuffer(),{stream:true});
    const ls=rest.split('\n');rest=ls.pop();for(const l of ls)await line(l);
  }
  await line(rest);if(!head)throw 0;PH.shots.sort(byDay);PH.food.sort(byDay);PH.notes.sort(byDay);return n;
}
function photoPanel(){
  if(!PH.ready||PH.error)return null;
  const all=[...PH.shots,...PH.food,...PH.notes],n=all.length,mb=all.reduce((a,p)=>a+p.size,0)/1e6,file=h('input',{type:'file',accept:'application/json,.json',hidden:true});let made=null;
  const save=h('button',{class:'btn',disabled:!n,onclick:async()=>{
    if(made){savePhotoFile(made);return} // delearket på iPhone må kun åbnes lige efter et tryk, så filen laves først
    save.disabled=true;save.textContent='Laver filen …';
    try{made=await photoBackup();save.textContent='Gem filen'}catch(e){toast('Kopien kunne ikke laves.');save.textContent='Lav en kopi'}
    save.disabled=false;
  }},'Lav en kopi');
  file.addEventListener('change',async()=>{
    const f=file.files[0];if(!f)return;let k=0;
    try{k=await photoRestore(f);render();toast(k?countText(k)+' hentet':'Alle billederne var her i forvejen')}catch(e){render();toast(e?phFail(e):'Filen er ikke en kopi af billeder fra Jarvis.')}
  });
  return h('div',{class:'panel'},h('h2',null,'Billeder'),
    h('small',null,(n?`${countText(n)}, ${mb.toLocaleString('da-DK',{maximumFractionDigits:1})} MB. `:'')+'Billeder og protein ligger kun på denne enhed. De synkroniseres ikke og er ikke med i den almindelige backup. Med en kopi kan du gemme dem et andet sted eller flytte dem til en anden enhed. Filen er ikke låst med kode.'),
    h('div',{class:'row'},save,h('button',{class:'btn',onclick:()=>file.click()},'Hent en kopi ind')),file,
    n||PH.series.length?h('button',{class:'btn danger',onclick:async()=>{
      if(!confirm('Slet alle billeder, al feedback og alt om mad og protein på denne enhed? Det kan ikke fortrydes.'))return;
      try{await phWrite(t=>PH_STORES.forEach(x=>t(x).clear()))}catch(e){toast('Billederne kunne ikke slettes.');return}
      all.forEach(p=>dropUrls(p.id));PH.series=[];PH.shots=[];PH.food=[];PH.notes=[];PH.view={};render();toast('Alle billeder er slettet');
    }},'Slet alle billeder'):null);
}

/* ---------- Sæt ind og træk ind på computer ---------- */
if(typeof document!=='undefined'){
  const onSerie=()=>{const [b,id]=location.hash.slice(1).split('/');return b==='billeder'&&serieById(id)?id:''};
  const take=(e,list)=>{const fs=[...list||[]].filter(isPic);if(!fs.length||document.querySelector('dialog[open]'))return;e.preventDefault();if(fs.length===1&&!onSerie())openSnap(fs[0]);else openPhotoAdd(fs,onSerie())};
  addEventListener('paste',e=>{if(e.clipboardData)take(e,e.clipboardData.files)});
  addEventListener('dragover',e=>{if(e.dataTransfer&&[...e.dataTransfer.types].includes('Files'))e.preventDefault()}); // ellers åbner browseren filen i stedet for appen
  addEventListener('drop',e=>{if(e.dataTransfer&&e.dataTransfer.files.length){e.preventDefault();take(e,e.dataTransfer.files)}});
}
