/* Jarvis: mål-fanen som en plade. Tre felter på stribe på telefonen, og et tryk åbner målet med dets undermål.
   Et felt er enten et mål med fremdrift eller bare noget, man vil i år (g.felt), som krydses af på pladen. */
'use strict';
const ONBOARD={kind:'goal',board:true,many:true}; // sådan åbnes arket fra pladen
let wonNow=''; // det felt, der lige er krydset af, popper ved næste tegning
function winGoal(g,el){
  const was=!!g.won;
  if(!was){sparks(el,tone(g.color),16,46);buzz(12);chime(SND.all);wonNow=g.id}
  commit(()=>{const x=goalById(g.id);if(was)delete x.won;else x.won=nowStamp()},was?'Åbnet igen':'Nået · '+g.name);
}
// en livsstil har ingen procent. I stedet er der en prik for hver af de seneste 7 dage, fyldt når der blev gjort noget for den
const lifeText=g=>{const {any,days}=lifeWeek(g),n=days.filter(Boolean).length;return any?n+' af de seneste 7 dage':'Livsstil'};
const lifeDots=g=>{const {any,days}=lifeWeek(g);return any?h('span',{class:'dage','aria-hidden':'true'},days.map(on=>h('i',{class:on?'on':''}))):null};
function goalTile(g){
  const s=goalStats(g),n=subGoals(g).length,tick=!s.life&&(g.felt||g.won||g.parent&&!s.counts),moving=s.ts.length||n||s.rating;
  const pct=s.life?'Livsstil':s.rating&&Rate.now==null?'–':s.pct+' %';
  const note=n?n+' undermål':g.felt&&g.felt<+today().slice(0,4)&&!g.won?'fra '+g.felt:'';
  const tile=h('div',{class:'felt'+(g.won?' won':'')+(wonNow===g.id?' pop':''),style:{'--c':g.color}},
    h('button',{class:'open','aria-label':g.name+(g.won?', nået':s.life?', livsstil'+(lifeWeek(g).any?', '+lifeText(g):''):moving||!tick?', '+pct:'')+(note?', '+note:''),onclick:()=>go('maal/'+g.id)},
      h('b',null,g.name),
      g.won?null:h('span',{class:'fod'},s.life?[lifeDots(g),note||!g.parent&&lifeWeek(g).any?null:h('small',null,pct)]:moving||!tick?h('strong',null,pct):null,note?h('small',null,note):null)),
    !s.life&&(moving&&!g.won||!tick)?h('i',{class:'maaler','aria-hidden':'true'},h('i',{style:{width:s.pct+'%'}})):null,
    tick?h('button',{class:'kryds','aria-pressed':String(!!g.won),'aria-label':(g.won?'Fortryd ':'Kryds af: ')+g.name,onclick:e=>winGoal(g,e.currentTarget)},h('span',null,svg(I.check))):null);
  if(wonNow===g.id)wonNow='';
  return tile;
}
// de mål, en opgave eller et køb kan høre til: ikke dem, der er nået, og årets felter til sidst
const pickGoals=(mine=[])=>DB.goals.filter(g=>!g.won||mine.includes(g.id)).sort((a,b)=>!!a.felt-!!b.felt);
const plusTile=(label,o)=>h('button',{class:'felt nyt',onclick:()=>openAdd(o)},svg(I.plus),label);
/* Det, der er skrevet på pladen, bliver på den, også når det samtidig er et undermål. Pladen er det, der kan nås: de større mål først og derefter det, man bare vil i år. En livsstil står for sig selv. Et felt bliver på sin plads, når det krydses af. */
function boardGoals(){
  const year=today().slice(0,4),top=DB.goals.filter(g=>onBoard(g)),old=g=>g.won&&(g.felt?String(g.felt):g.won.slice(0,4))<year;
  const now=top.filter(g=>!old(g)&&!isLife(g));
  return {now:[...now.filter(g=>!g.felt),...now.filter(g=>g.felt)],life:top.filter(isLife),old:top.filter(old)};
}
function viewGoals(){
  const {now,life,old}=boardGoals(),won=now.filter(g=>g.won).length;
  return h('div',{class:'wrap fade-in'},
    h('div',{class:'hud'},h('div',{class:'t'},h('div',{class:'label'},'Mål'),h('h1',null,'Din plade for '+boardYear()),now.length?h('div',{class:'sub'},won+' af '+now.length+' nået'):null)),
    h('div',{class:'plade'},now.map(goalTile),plusTile('Tilføj',ONBOARD)),
    life.length?h('section',{class:'livsstil'},h('h2',null,'Livsstil',h('span',{class:'n'},life.length)),h('p',{class:'mut'},'Det, du bliver ved med. Prikkerne er de seneste 7 dage.'),h('div',{class:'plade'},life.map(goalTile))):null,
    old.length?h('details',{class:'sec','data-fold':'plade-foer'},h('summary',{class:'label',style:{cursor:'pointer',padding:'.8rem 0'}},'Nået før · '+old.length),h('div',{class:'plade'},old.map(goalTile))):null,
    unlinked());
}
function subBoard(g){ // undermålene øverst på målets egen side
  const subs=subGoals(g),room=goalsAbove(g).length<2&&!g.won,o={kind:'goal',parent:g.id,many:true};
  if(!subs.length)return room?h('button',{class:'btn undermaal',onclick:()=>openAdd(o)},svg(I.plus),'Tilføj undermål'):null;
  return h('div',{class:'undermaal'},h('h2',null,'Undermål',h('span',{class:'n'},(can=>can?subs.filter(x=>x.won).length+' af '+can+' nået':'')(subs.filter(x=>!isLife(x)).length))),
    h('div',{class:'plade'},subs.map(goalTile),room?plusTile('Undermål',o):null));
}
const wonButton=g=>g.won?h('button',{class:'btn sm',onclick:e=>winGoal(g,e.currentTarget)},svg(I.check),'Nået '+fmtShort(g.won.slice(0,10))+' · fortryd'):
  isLife(g)?null:h('button',{class:'btn main sm',onclick:e=>winGoal(g,e.currentTarget)},svg(I.check),g.felt?'Det har jeg gjort':'Målet er nået');
function boardTank(){ // forsiden viser pladens felter som ét samlet mål, så de ikke fylder det hele
  const xs=boardGoals().now.filter(g=>g.felt);if(!xs.length)return null;
  const won=xs.filter(g=>g.won).length,e=tank(Math.round(won/xs.length*100));e.lastChild.textContent=won+'/'+xs.length;
  return h('button',{style:{'--c':'#b48cff'},onclick:()=>go('maal')},e,h('b',null,'Det vil jeg i '+boardYear()));
}
