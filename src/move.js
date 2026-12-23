// ---------- moving something in the ranking by hand: a new place, never a new score ----------
// Put id between two neighbors in the whole ranking. It takes their feeling. On the border between two feelings it keeps its own
// if either side has it, and otherwise takes the one nearest to it.
// What was said about id before goes, and two answers that tie it to its new neighbors take its place, so no later sitting quietly moves it back.
function putBetween(k,id,over,under){
 const R=RK[k],mine=RI[k].get(id).t,T=x=>x&&RI[k].get(x).t,a=T(over),b=T(under),t=!a?b:!b||a===b?a:mine===a||mine===b?mine:TK.indexOf(mine)<TK.indexOf(a)?a:b;
 // the two it stood between are neighbors now. If both had been compared with it, their order is known too
 const old=[...RI[k].keys()],i=old.indexOf(id),p=old[i-1],q=old[i+1],word=new Map();
 if(p&&q&&T(p)===T(q)&&T(p)===mine)for(const e of R.log)for(const [x,y,sure] of linksOf(e.map((x,j)=>j?same(k,x):x)))if(x===id||y===id)word.set(x===id?y:x,!sure?0:x===id?-1:1);
 unrank(k,[id]);
 if(word.get(p)===1&&word.get(q)===-1)R.log.push([2,p,q]);
 const L=R[t],at=a===t?L.indexOf(over)+1:b===t?L.indexOf(under):L.length;L.splice(at,0,id);
 if(a===t)R.log.push([2,over,id]);if(b===t)R.log.push([2,id,under]);
 R.at=new Date().toISOString();
 // a sitting that's under way carries on, without what it had heard about id
 const fix=s=>{
  if(!s)return null;s={...s,prev:fix(s.prev)};if(s.k!==k)return s;
  if(s.mode!=='settle'){s.ids=s.ids.filter(x=>same(k,x)!==id);if(!s.ids.length)return s.prev}
  s.ev=s.ev.map(e=>{if(e[0]==='t'||e[0]==='x')return same(k,e[1])===id?null:e;if(e[0]!=='a')return e;const a=without(e.slice(1),x=>same(k,x)===id);return a&&['a',...a]}).filter(Boolean);
  return s;
 };
 ses=fix(ses);rk.tapped=[];placeAll();return t;
}
const moves={past:[],hide:0,drag:null};
// what's shown, in order, that has a place in the ranking
const shownPlaces=()=>{const k=kindOf();return view().filter(x=>RI[k].has(x.i)).map(x=>x.i)};
const copy=x=>JSON.parse(JSON.stringify(x));
// to: the place typed or dropped on, counted in what's shown. Moving up it lands right above the one that was there, moving down right below it.
// key: moved from the keyboard, so the cursor goes with it
function moveTo(id,to,key){
 if(moves.busy)return;moves.busy=true;try{moveNow(id,to,key)}finally{moves.busy=false}
}
function moveNow(id,to,key){
 const k=kindOf(),V=shownPlaces(),from=V.indexOf(id);to=Math.max(1,Math.min(V.length,Math.round(to)))-1;if(from<0||to===from){render(true);if(key)focusPlace(id);return}
 const by=V[to],up=to<from,O=[...RI[k].keys()].filter(x=>x!==id),i=O.indexOf(by)+(up?0:1),was=RI[k].get(id).t;
 moves.past.push({k,rank:copy(RK[k]),ses:copy(ses),id});if(moves.past.length>20)moves.past.shift();
 const t=putBetween(k,id,O[i-1],O[i]);moves.at=RK[k].at;moves.ses=JSON.stringify(ses);saveRanks([k,'now']);render(true);
 const no=RI[k].get(id).no,part=V.length<RI[k].size;
 moveNote(item(k,id).n+' is number '+num(to+1)+(part?' here, and number '+num(no)+' in your whole ranking':'')+', '+RI[k].get(id).score.toFixed(1)+'.'+(t!==was?' It\'s now in '+TIER[t][0]+'.':''),true);if(key)focusPlace(id);
 const e=placeOf(id);if(e)e.closest('.row').classList.add('landed');
}
const placeOf=id=>[...document.querySelectorAll('#list .pn')].find(x=>x.dataset.id===id);
function focusPlace(id){const e=placeOf(id);if(e){e.focus({preventScroll:true});e.select()}else if(!$('moved').classList.contains('hide'))$('movedUndo').focus({preventScroll:true})}
function moveNote(text,undo){
 clearTimeout(moves.hide);$('moved').classList.toggle('hide',!text);$('movedText').textContent=text;$('movedUndo').classList.toggle('hide',!undo);
 if(text)moves.hide=setTimeout(function gone(){if($('moved').matches(':hover,:focus-within'))moves.hide=setTimeout(gone,4000);else moveNote('')},12000);
}
// anything else that changes the ranking ends the undoing
const canUndo=()=>{const m=moves.past.at(-1);return m&&RK[m.k].at===moves.at&&JSON.stringify(ses)===moves.ses?m:null};
$('movedUndo').onclick=()=>{
 const m=canUndo();if(!m){moves.past=[];moveNote('Your ranking has changed since, so this can\'t be undone.');return}
 moves.past.pop();RK[m.k]=m.rank;ses=m.ses;rk.tapped=[];placeAll();RK[m.k].at=moves.at=new Date().toISOString();moves.ses=JSON.stringify(ses);saveRanks([m.k,'now']);render(true);
 const r=RI[m.k].get(m.id);moveNote(item(m.k,m.id).n+' is back at number '+num(r.no)+'.',!!moves.past.length);
};
// typing over the number
const placeInput=e=>e.target.matches('.pn')?e.target:null;
$('list').addEventListener('change',e=>{const i=placeInput(e);if(!i||!i.isConnected)return;const n=parseInt(i.value.replace(/\D/g,''),10);if(n>0)moveTo(i.dataset.id,n);else i.value=i.defaultValue});
$('list').addEventListener('focusin',e=>{const i=placeInput(e);if(i)i.select()});
$('list').addEventListener('keydown',e=>{
 const i=placeInput(e);if(!i)return;
 if(e.key==='Enter'){e.preventDefault();const n=parseInt(i.value.replace(/\D/g,''),10);if(n>0&&n!==+i.defaultValue)moveTo(i.dataset.id,n,true);else{i.value=i.defaultValue;i.select()}}
 else if(e.key==='Escape'){i.value=i.defaultValue;i.select()}
 else if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();moveTo(i.dataset.id,+i.defaultValue+(e.key==='ArrowUp'?-1:1),true)}
});
// dragging by the handle, with a mouse, a pen or a finger
$('list').addEventListener('pointerdown',e=>{
 const g=e.target.closest('.grip');if(!g||e.button||moves.drag)return;e.preventDefault();
 const row=g.closest('.row'),rows=[...$('list').querySelectorAll('.row')].filter(r=>r.querySelector('.pn')),from=rows.indexOf(row),top=r=>{const b=r.getBoundingClientRect();return b.top+scrollY+b.height/2},mid=rows.map(top),y0=e.clientY+scrollY;
 const d=moves.drag={y:e.clientY,to:from};row.classList.add('held');document.body.classList.add('dragging');try{g.setPointerCapture(e.pointerId)}catch(x){}
 const draw=()=>{
  const y=d.y+scrollY,c=mid[from]+y-y0;row.style.transform='translateY('+(y-y0)+'px)';let to=from;
  while(to>0&&c<mid[to-1])to--;while(to<rows.length-1&&c>mid[to+1])to++;
  if(to!==d.to||!d.on){for(const r of rows)r.classList.remove('above','under');if(to!==from)rows[to].classList.add(to<from?'above':'under');d.to=to;d.on=true}
 };
 const roll=()=>{if(moves.drag!==d)return;const e=90,v=d.y<e?(d.y-e)/5:d.y>innerHeight-e?(d.y-innerHeight+e)/5:0;if(v){scrollBy(0,v);draw()}requestAnimationFrame(roll)};
 const move=e=>{d.y=e.clientY;draw()},end=drop=>{
  moves.drag=null;removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',no);removeEventListener('keydown',esc,true);
  for(const r of rows)r.classList.remove('above','under');row.classList.remove('held');row.style.transform='';document.body.classList.remove('dragging');
  if(drop&&d.to!==from)moveTo(row.querySelector('.pn').dataset.id,+rows[d.to].querySelector('.pn').defaultValue);
 },up=()=>end(true),no=()=>end(false),esc=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();end(false)}};
 addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',no);addEventListener('keydown',esc,true);requestAnimationFrame(roll);
});
