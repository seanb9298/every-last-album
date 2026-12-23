// ---------- ranking by comparing ----------
// RK: for songs (s) and releases (a), an ordered list for each feeling, best first, and every answer given (log).
// u: the ones the visitor hasn't heard or doesn't remember. They're the To listen list, and nothing is both in there and ranked.
// The order of the list is what counts. Scores are read off each place in it, and scores given by hand are never changed.
const TIER={l:['Love it',6.7,10],f:['It\'s fine',3.4,6.6],n:['Not for me',1,3.3]},TK=['l','f','n'];
const noRanks=()=>({a:{l:[],f:[],n:[],log:[],u:[]},s:{l:[],f:[],n:[],log:[],u:[]}});
let RK=noRanks(),realRK=null,ses=null,realSes=null,RI={a:new Map(),s:new Map()},UN={a:new Set(),s:new Set()};
const same=(k,id)=>k==='a'?ALIAS[id]||id:tuneId(id),item=(k,id)=>k==='a'?A[id]:tunes()[id];
const uniq=(k,L)=>[...new Set(L.map(x=>same(k,x)))];
// an answer with some items taken out, or null when that leaves nothing. "Too close to call" only stays when somebody said it.
function without(a,gone){const n=a[0],L=a.slice(1),M=L.filter(x=>!gone(x)),m=L.slice(0,n).filter(x=>!gone(x)).length;return M.length===L.length?a:M.length<2||n>0&&!m?null:[m,...M]}
// an answer under new ids. Two that have become one count where they were first.
function renamed(a,to){const L=a.slice(1).map(to),seen=new Set();return without([a[0],...L.map((x,i)=>L.indexOf(x)<i?null:x)],x=>x===null||seen.has(x))}
// a sitting without what it heard about some items. drop: they don't need asking about any more
function hushed(s,gone,drop){
 const ids=drop?s.ids.filter(x=>!gone(x)):s.ids;
 return {...s,ids,ev:s.ev.map(e=>e[0]==='t'||e[0]==='x'||e[0]==='h'?gone(e[1])?null:e:e[0]==='a'?(a=>a&&['a',...a])(without(e.slice(1),gone)):e).filter(Boolean)};
}
// Two listings that have become one in the library become one in the ranking too, at the better place. What was said about the other one goes, so nothing contradicts that place.
function joinPlaces(k){
 const R=RK[k],to=x=>same(k,x),off=x=>to(x)!==x,sits=[];for(let s=ses;s;s=s.prev)if(s.k===k)sits.push(s);
 if(!TK.some(t=>R[t].some(off))&&!sits.some(s=>s.ids.some(off)))return;
 const best=new Map(),worse=new Set();for(const t of TK)for(const x of R[t]){const c=to(x);best.has(c)?worse.add(x):best.set(c,x)}
 const bad=x=>worse.has(x);for(const t of TK)R[t]=R[t].filter(x=>!bad(x)).map(to);
 R.log=R.log.map(a=>without(a,bad)).filter(Boolean).map(a=>renamed(a,to)).filter(Boolean);
 const fix=s=>{
  if(!s)return null;s={...s,prev:fix(s.prev)};if(s.k!==k)return s;
  if(s.mode==='new')s=hushed(s,x=>best.has(to(x)),true); // it has a place already
  const felt=new Map(s.ev.filter(e=>e[0]==='t').map(e=>[e[1],TK.indexOf(e[2])])),one=new Map(),out=new Set();
  for(const x of s.ids){const c=to(x),y=one.get(c);if(y===undefined){one.set(c,x);continue}if(x===y)continue;const better=(felt.get(x)??9)<(felt.get(y)??9);out.add(better?y:x);if(better)one.set(c,x)}
  s=hushed(s,x=>out.has(x)||bad(x),true);s.ids=[...new Set(s.ids.map(to))];if(!s.ids.length)return s.prev;
  s.ev=s.ev.map(e=>e[0]==='t'||e[0]==='x'||e[0]==='h'?[e[0],to(e[1]),...e.slice(2)]:e[0]==='a'?(a=>a&&['a',...a])(renamed(e.slice(1),to)):e).filter(Boolean);
  return s;
 };
 ses=fix(ses);rk.tapped=[];if(typeof moves!=='undefined')moves.past=[];saveRanks([k,'now']);
}
// every sitting under way, without what it heard about some items. They have their place now, so it doesn't ask about them again
function hushAll(k,me){
 const fix=s=>{if(!s)return null;s={...s,prev:fix(s.prev)};if(s.k!==k)return s;s=hushed(s,me,s.mode!=='settle');if(s.mode==='settle')s.ids=s.ids.filter(x=>TK.some(t=>RK[k][t].some(y=>same(k,y)===same(k,x))));return s.ids.length?s:s.prev};
 ses=fix(ses);rk.tapped=[];
}
// Places and scores for what's in the library now. Whatever has left keeps its place in RK, for when it comes back.
function placeAll(){
 for(const k of ['a','s']){
  joinPlaces(k);
  const m=RI[k]=new Map(),seen=new Set();let no=0;
  for(const t of TK){
   const L=RK[k][t]=uniq(k,RK[k][t]).filter(x=>!seen.has(x)&&seen.add(x)),here=L.filter(x=>item(k,x)),[,lo,hi]=TIER[t];
   here.forEach((x,i)=>m.set(x,{t,no:++no,score:hi-(hi-lo)*(i+.5)/here.length}));
  }
  UN[k]=new Set(RK[k].u=uniq(k,RK[k].u||[]).filter(x=>!seen.has(x))); // ranking something takes it off the To listen list
 }
}
const scoreOf=(k,id)=>{const r=RI[k].get(id);return r?r.score:SC[k][id]||0},showScore=x=>Number.isInteger(x)?String(x):x.toFixed(1);
// one save at a time: whatever changes meanwhile goes into the next one
let saving=null;const unsaved=new Set();
function saveRanks(which=['a','s','now']){
 if(demo)return;for(const w of which)unsaved.add(w);
 return saving=saving||(async()=>{
  try{while(unsaved.size&&!demo){const W=[...unsaved];unsaved.clear();await tx(['ranks'],'readwrite',t=>{const o=t.objectStore('ranks');for(const w of W)w==='now'?ses?o.put(ses,'now'):o.delete('now'):o.put(RK[w],w)});tell('ranks')}}
  catch(e){console.warn(e);kept='none';$('rankMsg').textContent='This browser won\'t save your ranking. Private windows often block saving.'}
  saving=null;
 })();
}
async function readRanks(){const d=await readAll('ranks'),r=noRanks();for(const k of ['a','s'])if(d[k])r[k]={...r[k],...d[k]};return [r,d.now||null]}

// ---------- a sitting: some items to place, and every answer so far, so it can stop, go back a step and carry on later ----------
// ses: {k: list, name, ids, ev: answers, mode: 'new' or 'settle', prev: a sitting to go back to}
// ev: ['t',id,tier] ['x',id] set aside, ['h',id] not heard (and 1 when it was marked so before), ['a',n,...ids] an answer, ['g',step] good enough, ['f'] finish
const EXACT=5,ANCHORS=3; // up to 5 newcomers are each placed exactly; a bigger group is fitted in by its first 3 and the rest by proportion
function where(z){
 const k=z.k,R=RK[k],ids=uniq(k,z.ids).filter(x=>item(k,x)),tier=new Map(),aside=new Set(),un=new Set(),enough=new Set();let said=[], fin=false,taps=0;
 for(const e of z.ev){
  if(e[0]==='t'){tier.set(same(k,e[1]),e[2]);taps++}else if(e[0]==='x')aside.add(same(k,e[1]));else if(e[0]==='h'){un.add(same(k,e[1]));aside.add(same(k,e[1]));taps++}else if(e[0]==='g')enough.add(e[1]);else if(e[0]==='f')fin=true;
  else{const L=uniq(k,e.slice(2));if(L.length===e.length-2)said.push([e[1],...L]);taps+=e.length===4?1:e[1]+(e[1]===e.length-2?0:1)}
 }
 const less=L=>un.size?L.map(a=>without(a,x=>un.has(x))).filter(Boolean):L;said=less(said); // whatever was said about one they haven't heard doesn't count
 const mine=new Set(ids),out={log:said,taps},past=z.mode==='again'?a=>!a.some(x=>mine.has(x)):()=>true, // placed again from scratch, so what was said about it before doesn't count
  all=[...less(R.log.map(a=>[a[0],...a.slice(1).map(x=>same(k,x))]).filter(a=>new Set(a.slice(1)).size===a.length-1&&past(a.slice(1)))),...said];
 if(z.mode==='settle')for(const t of TK)for(const x of R[t])if(mine.has(x))tier.set(x,t);
 const left=ids.filter(x=>!tier.has(x)&&!aside.has(x)),at={taps,ids,un:[...un],said:z.ev.length,fin};
 if(left.length&&!fin)return {...at,step:'feel',id:left[0],done:ids.length-left.length};
 const told=new Map();for(const a of all)for(const [p,q,sure] of linksOf(a)){told.set(p+' '+q,sure?1:0);told.set(q+' '+p,sure?-1:0)}
 for(const t of TK){
  const T=R[t].filter(x=>!un.has(x)),N=(z.mode==='settle'?T:ids).filter(x=>tier.get(x)===t&&!aside.has(x)),old=T.filter(x=>!mine.has(x)),base=old.filter(x=>item(k,x));
  let order=N;
  if(N.length>1&&(!base.length||N.length>EXACT)){
   const s=new Sort(N,all,z.mode==='settle'),g=fin||enough.has('s'+t)?null:s.next();
   if(g)return {...at,step:'sort',t,g,n:N.length,open:s.open().length};
   order=s.result();
  }
  if(!N.length){out[t]=T.filter(x=>!mine.has(x)||!item(k,x));continue}
  if(base.length){
   const run=N.length>EXACT,j=fitIn(base,order,run,fin||enough.has('j'+t)?0:run?ANCHORS:N.length,(a,b)=>told.get(a+' '+b));
   if(j.ask)return {...at,step:'join',t,g:[j.ask[0],j.ask[1]],n:j.of,placed:j.placed,left:j.ask.left};
   order=j.out;
  }
  // what has left the library stays right after the one it stood behind
  const gone=T.filter(x=>!item(k,x));for(const x of gone){const i=T.indexOf(x);let b=i-1;while(b>=0&&!order.includes(T[b]))b--;order=b<0?[x,...order]:[...order.slice(0,order.indexOf(T[b])+1),x,...order.slice(order.indexOf(T[b])+1)]}
  out[t]=order;
 }
 return {...at,step:'done',out,placed:ids.filter(x=>tier.has(x)&&!aside.has(x))};
}
// about how many taps an exact order takes, measured by sorting made-up lists
const sortTaps=n=>n<2?0:n===2?1:Math.round(.62*n*Math.log2(n));
const guessTaps=(k,n)=>{let c=n;for(const [t,part] of [['l',.45],['f',.35],['n',.2]]){const m=Math.max(n>2?1:0,Math.round(n*part)),L=RK[k][t].length;c+=L&&m<=EXACT?m*Math.ceil(Math.log2(L+1)):sortTaps(m)+(L?ANCHORS*Math.ceil(Math.log2(L+1)):0)}return c};
// neighbors in the finished list that were placed by estimate and never compared
function rough(k){
 const P=new Set();for(const a of RK[k].log)for(const [p,q] of linksOf(a.map((x,i)=>i?same(k,x):x))){P.add(p+' '+q);P.add(q+' '+p)}
 let c=0;for(const t of TK){const L=RK[k][t].filter(x=>item(k,x));for(let i=1;i<L.length;i++)if(!P.has(L[i-1]+' '+L[i]))c++}return c;
}
// take items out of the ranking, with what was said about them
function unrank(k,ids){const X=new Set(ids),R=RK[k];for(const t of TK)R[t]=R[t].filter(x=>!X.has(x));R.log=R.log.map(a=>without(a,x=>X.has(same(k,x)))).filter(Boolean)}

// ---------- the ranking view: a window of its own over the page ----------
const rk={open:false,mark:false,tapped:[],now:null,pick:null,q:'',last:0,ahead:[]};
const kindOf=()=>state.tab==='s'?'s':'a',unit=(k,n)=>many(n,k==='s'?'song':'release'),still=matchMedia('(prefers-reduced-motion:reduce)');
function rankPanel(open){
 if(open===rk.open)return;rk.open=open;rk.done=null;rk.mark=false;const d=$('rank');
 if(!open){$('rankBody').innerHTML='';$('rankMsg').textContent='';for(const g of d.querySelectorAll('.fly'))g.remove();d.close();if(rk.marked){rk.marked=false;render(true)}return}
 panel(false);handPanel(false);funPanel('');rk.pick=null;d.showModal();rankDraw();if(!$('rankBody').querySelector('.ask'))$('rankBody').focus({preventScroll:true});d.scrollTop=0;
}
const filtered=()=>state.when.size||state.type.size||state.from.size||state.score.size||state.q.trim();
// what could be ranked: the list on show, or saved albums when nothing is filtered
function groups(){
 const k=kindOf(),fit=L=>k==='s'?L:L.filter(r=>!r.h&&(rk.singles||!/^Single/.test(typeOf(r)))),G=[];
 if(filtered())G.push({id:'show',name:filters,L:fit(view())});
 if(k==='a')G.push({id:'saved',name:'saved albums',L:fit(Object.values(A).filter(r=>r.s))});else G.push({id:'liked',name:'liked songs',L:Object.values(tunes()).filter(s=>s.lk)});
 G.push({id:'all',name:k==='s'?'all your songs':'your whole library',L:fit(Object.values(k==='s'?tunes():A))});
 return G;
}
const often=k=>k==='s'?(a,b)=>(SC.s[b.i]||0)-(SC.s[a.i]||0)||b.q-a.q||a.o-b.o:(a,b)=>mineN(b)-mineN(a)||(SC.a[b.i]||0)-(SC.a[a.i]||0)||a.o-b.o;
// not ranked yet, and not on the To listen list, unless that list is what they asked for
const waiting=(k,g)=>g.L.filter(x=>!RI[k].has(x.i)&&(!UN[k].has(x.i)||g.id==='show'&&state.score.has('listen')));
const upNext=(k,g)=>waiting(k,g).sort(often(k)).slice(0,rk.size);
function rankDraw(){
 if(!rk.open)return;
 const b=$('rankBody');let z=null;
 if(!rk.done&&ses&&rk.going)z=rk.now=where(ses);
 if(z&&z.step==='done'){finishSitting(z);return}
 const was=z&&spots(),q=z?z.step+(z.g?z.g.join(' '):z.id):'',fresh=q!==rk.q;if(z&&fresh){rk.tapped=[];rk.mark=false;rk.q=q}
 $('rank').dataset.on=z?'ask':rk.done?'done':'start';$('rankX').title=z?'Save and close':'Close';$('rankX').setAttribute('aria-label',$('rankX').title);
 b.innerHTML=rk.done?doneHTML(rk.done):z?stepHTML(z):startHTML();
 if(z){b.querySelector('.ask').focus({preventScroll:true});if(fresh)$('rank').scrollTop=0;moveAll(was,fresh);if(z.step==='feel')loadAhead()}
}
// the next few covers, so that there's no wait after a tap
function loadAhead(){
 if(!covers)return;const said=new Set(ses.ev.map(e=>e[1]));
 rk.ahead=ses.ids.filter(x=>!said.has(x)&&item(ses.k,x)).slice(1,4).map(x=>{const r=ses.k==='s'?relOf(item('s',x)):item('a',x),i=new Image();if(r.im)i.src=picURL(r.im,2);return i});
}

// ---------- movement: covers travel from where they were to where they went. Answers never wait for it ----------
const spots=()=>{const m=new Map();for(const e of $('rankBody').querySelectorAll('[data-at]')){const r=e.getBoundingClientRect();if(r.width)m.set(e.dataset.at,r)}return m};
function moveAll(was,fresh){
 const b=$('rankBody'),d=$('rank'),t=performance.now(),quick=t-rk.last<160;rk.last=t;for(const g of d.querySelectorAll('.fly'))g.remove();
 if(still.matches||quick||!b.animate)return;
 const ease='cubic-bezier(.2,.8,.2,1)',from=(a,r)=>'translate('+(a.left-r.left)+'px,'+(a.top-r.top)+'px) scale('+a.width/r.width+')';let n=0;
 for(const e of b.querySelectorAll('[data-at]')){
  const at=e.dataset.at,sort=at[0],id=at.slice(1),r=e.getBoundingClientRect(),a=was.get(at),src=fresh&&was.get('c'+id);if(!r.width)continue;
  if(sort==='c'){if(fresh&&!a)(e.closest('.card')||e).animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:220,delay:40*n++,easing:ease,fill:'backwards'});continue}
  if(src){ // off the stage and into the strip
   const g=e.cloneNode(true);g.removeAttribute('data-at');g.className='fly';Object.assign(g.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});d.append(g);
   e.animate([{opacity:0},{opacity:0}],{duration:300});g.animate([{transform:from(src,r)},{transform:'none'}],{duration:300,easing:'cubic-bezier(.45,0,.15,1)'}).onfinish=()=>g.remove();
  }else if(a){if(Math.abs(a.left-r.left)>1)e.animate([{transform:'translateX('+(a.left-r.left)+'px)'},{transform:'none'}],{duration:240,easing:ease})}
  else e.animate([{opacity:0,transform:'scale(.6)'},{opacity:1,transform:'none'}],{duration:200,easing:ease});
 }
}

function startHTML(){
 const k=kindOf(),G=groups();if(!G.some(g=>g.id===rk.pick&&g.L.length))rk.pick=(G.find(g=>g.L.length)||G[0]).id;
 const g=G.find(g=>g.id===rk.pick),fresh=waiting(k,g).length,sizes=[10,25,50,100].filter(n=>n<fresh);sizes.push(fresh);
 if(!sizes.includes(rk.size))rk.size=sizes.includes(25)?25:fresh;
 const have=RI[k].size,ro=have?rough(k):0;let h='<div class="kinds" role="group" aria-label="What to rank">'+[['a','Releases'],['s','Songs']].map(([t,n])=>'<button type="button" data-do="kind" data-k="'+t+'" aria-pressed="'+(t===k)+'">'+n+'</button>').join('')+'</div>',W=[];
 if(ses){const w=where(ses);W=ses.ids.map(x=>item(ses.k,x)).filter(Boolean);h+='<div class="paused"><p><b>You\'re partway through</b> '+esc(ses.name)+', '+many(w.taps,'tap')+' in.</p><div class="acts"><button type="button" class="solid" data-do="go">Carry on</button><button type="button" data-do="drop">Drop it</button></div></div>'}
 if(have)h+='<p class="rh"><b>'+unit(k,have)+' ranked.</b> <button type="button" class="ln" data-do="show">Show my ranking</button>'+(ro&&!ses?' <button type="button" class="ln" data-do="settle">Settle '+many(ro,'rough spot')+'</button>':'')+' <button type="button" class="ln" data-do="clear">Start over</button></p>'+(ro&&!ses?'<p class="small">A rough spot is two neighbors that were placed by estimate and never compared.</p>':'');
 const un=toHear(k).length;if(un)h+='<p class="rh"><b>'+num(un)+' to listen to.</b> <button type="button" class="ln" data-do="listen">Show them</button></p>';
 if(!ses){
  h+='<fieldset class="pick"><legend>'+(k==='s'?'Which songs?':'Which releases?')+'</legend>'+G.map(x=>'<label class="check"><input type="radio" name="grp" value="'+x.id+'"'+(x.id===rk.pick?' checked':'')+(x.L.length?'':' disabled')+'><span>'+(x.id==='show'?'The list you filtered: ':'')+esc(x.id==='show'?x.name:x.name[0].toUpperCase()+x.name.slice(1))+' <small>'+num(x.L.length)+'</small></span></label>').join('')+
   (k==='a'?'<label class="check"><input type="checkbox" id="rkSingles"'+(rk.singles?' checked':'')+'><span>Include singles</span></label>':'')+'</fieldset>';
  W=upNext(k,g);
  if(!fresh)h+='<p>'+(g.L.length?'Everything in there is ranked already'+(g.L.some(x=>UN[k].has(x.i))?' or on your To listen list':'')+'.':'There\'s nothing in there to rank.')+'</p>';
  else h+='<fieldset class="pick row2"><legend>How many this time?</legend>'+sizes.map((n,i)=>'<label class="chip"><input type="radio" name="size" value="'+n+'"'+(n===rk.size?' checked':'')+'><span>'+(i===sizes.length-1?'All '+num(n):n)+'</span></label>').join('')+'</fieldset>'+
   '<p class="small">About '+num(guessTaps(k,rk.size))+' taps for an exact order, and you can stop at any point.'+(rk.size<fresh?' It starts with the ones '+(k==='s'?'you scored highest or put in the most playlists':'you have the most songs from')+'.':'')+'</p><div class="acts"><button type="button" class="solid go" data-do="start">Start ranking</button></div>';
 }
 return '<div class="setup"><div>'+h+'</div>'+(W.length?'<div class="crate" aria-hidden="true">'+W.slice(0,16).map(x=>cover(k,x,1)).join('')+'</div>':'')+'</div>';
}
const cover=(k,x,big=1)=>{const r=k==='s'?relOf(x):x;return sleeve({n:r.n||x.n,a:r.a||x.a,im:r.im},big)};
const spot=(sort,k,id,big)=>'<span class="at" data-at="'+esc(sort+id)+'">'+cover(k,item(k,id),big)+'</span>';
const bigCard=(k,id,j,no)=>{const x=item(k,id);return '<button type="button" class="card'+(no?' on':'')+'" data-c="'+j+'"'+(no===null?'':' aria-pressed="'+!!no+'"')+'>'+spot('c',k,id,2)+(no?'<b class="no">'+no+'</b>':'')+'<span class="cn">'+esc(x.n)+'</span><span class="ca">'+esc(x.a)+'</span></button>'};

// the feelings given so far, and roughly how many taps are left in all
function piles(z){const P={l:[],f:[],n:[]};for(const e of ses.ev)if(e[0]==='t'&&!z.un.includes(same(ses.k,e[1]))&&item(ses.k,same(ses.k,e[1])))P[e[2]].push(same(ses.k,e[1]));return P}
function tapsLeft(z){
 const k=ses.k,P=piles(z),open=z.step==='feel'?z.ids.length-z.done:0,from=z.t?TK.indexOf(z.t):0;let c=open;
 TK.forEach((t,i)=>{
  if(i<from||ses.mode==='settle'&&i!==from)return;
  const n=P[t].length+open*[.45,.35,.2][i],base=RK[k][t].filter(x=>item(k,x)&&!z.ids.includes(x)).length,halve=Math.ceil(Math.log2(base+1)),join=base?(n<=EXACT?n:ANCHORS)*halve:0,m=Math.round(n);
  if(i===from&&z.step==='sort')c+=Math.max(1,Math.round(sortTaps(z.n)*z.open/Math.max(1,z.n-1)))+join;
  else if(i===from&&z.step==='join')c+=z.left+(z.n-z.placed-1)*z.left;
  else c+=(base&&n<=EXACT?0:sortTaps(m))+join;
 });
 return Math.max(1,Math.round(c));
}
// the order as it stands: what this feeling's list would be if the sitting ended now, without what hasn't been compared yet
function soFar(z){
 const k=ses.k,w=where({...ses,ev:[...ses.ev,['f']]}),heard=new Set(RI[k].keys()),skip=z.step==='join'?z.g[0]:null;
 for(const a of w.out.log)for(const x of a.slice(1))heard.add(x);
 return w.out[z.t].filter(x=>item(k,x)&&x!==skip&&heard.has(x));
}
function stripHTML(z){const L=soFar(z);return '<div class="strip">'+(L.length?'<span>Best so far</span>'+L.slice(0,12).map(x=>spot('s',ses.k,x,1)).join(''):'')+'</div>'}
// everything that isn't the question itself waits in here
function moreHTML(z){
 const k=ses.k,opt=(d,t,x='')=>'<button type="button" data-do="'+d+'"'+x+'>'+t+'</button>',x=z.step==='feel'&&item(k,z.id);
 return '<details class="opts"><summary aria-label="More options" title="More options"><i></i><i></i><i></i></summary><div>'+(x?opt('aside',ses.mode==='again'?'Take it out of my ranking':'Leave this one out')+(demo?'':link(noPage(x)?'https://open.spotify.com/search/'+encodeURIComponent(x.n+' '+x.a):'https://open.spotify.com/'+(k==='s'?'track/':'album/')+x.i,'Open in Spotify')):opt('enough','Good enough, move on',' data-g="'+(z.step==='sort'?'s':'j')+z.t+'"'))+
  (ses.ev.length&&z.ids.length>1?opt('finish','Finish now'):'')+opt('later','Save and close')+'<p>Keys: '+(x?'1, 2 or 3':z.g.length===2?'left, right, or T for too close':'1 to '+z.g.length+', then Enter')+', or H if you haven\'t heard '+(x?'it':'one')+'. Backspace undoes.</p></div></details>';
}
// a title that takes a second line gets the room from its cover
const long=(n,phone,wide)=>(n>phone?' lp':'')+(n>wide?' lw':'');
function stepHTML(z){
 const k=ses.k,n=z.ids.length,undo='<button type="button" class="quiet" data-do="undo"'+(ses.ev.length||rk.tapped.length?'':' disabled')+'>Undo</button>',not='<button type="button" class="quiet" data-do="unheard" title="Or don\'t remember it. It goes on your To listen list and stays out of your next batches.">Haven\'t heard '+(z.step==='feel'?'it':'one')+'</button>';let q,body,cls,note='',foot=undo+not;
 if(z.step==='feel'){
  const x=item(k,z.id),sc=SC[k][z.id],hint=sc?sc>=7?'l':sc>=4?'f':'n':'';
  q='How do you feel about this one?';note=n>1?(z.done+1)+' of '+num(n):'';cls='feeling'+long(x.n.length,27,54);
  body=spot('c',k,z.id,2)+'<p class="fn">'+esc(x.n)+'</p><p class="fa">'+esc(x.a)+(k==='a'&&x.y>0?', '+x.y:'')+'</p><div class="tiers">'+TK.map(t=>'<button type="button" data-t="'+t+'" class="'+t+(hint===t?' hint':'')+'"'+(hint===t?' title="You scored it '+sc+' by hand"':'')+'>'+TIER[t][0]+'</button>').join('')+'</div>';
 }else if(z.g.length===2){
  q='Which one do you like more?';cls='duel'+long(Math.max(...z.g.map(i=>item(k,i).n.length)),99,34);body=z.g.map((id,j)=>bigCard(k,id,j,null)).join('');foot+='<button type="button" class="quiet" data-do="tie">Too close to call</button>';
 }else{
  const m=z.g.length,tp=rk.tapped.slice();if(tp.length===m-1)tp.push(z.g.findIndex((_,j)=>!tp.includes(j)));
  q='Tap them in order, favorite first';cls='six m'+m;body=z.g.map((id,j)=>bigCard(k,id,j,tp.indexOf(j)+1)).join('');foot+='<button type="button" class="solid" data-do="next"'+(tp.length?'':' disabled')+'>Next</button>';
 }
 if(rk.mark&&z.g){q='Tap the one you haven\'t heard';foot='<button type="button" class="quiet" data-do="unheard">Never mind</button>';note=z.g.some(x=>RI[k].has(x))?'If it\'s ranked already, it leaves your ranking.':'Or the one you don\'t remember.'}
 else if(z.t)note='About '+many(tapsLeft(z),'tap')+' to go';
 return '<div class="ask" tabindex="-1" role="group" aria-label="'+q+'"><div class="qh"><h3>'+q+'</h3><p class="nt">'+note+'</p></div><div class="stage '+cls+(rk.mark?' mark':'')+'">'+body+'</div><div class="foot">'+foot+'</div>'+(z.t?stripHTML(z):'')+moreHTML(z)+'</div>';
}
function doneHTML(d){
 const {k,ids}=d,one=ids.length===1,L=ids.map(x=>[x,RI[k].get(x)]).filter(x=>x[1]),un=(d.un||[]).filter(x=>UN[k].has(x)&&item(k,x)),ro=rough(k),all=[...RI[k]].sort((a,b)=>a[1].no-b[1].no),new_=new Set(ids);let h='';
 const tile=([x,r],i,cls='')=>{const y=item(k,x);return '<li class="'+cls+'" style="--i:'+i+'">'+cover(k,y,2)+'<b class="no">'+num(r.no)+'</b><span class="cap"><span><b>'+esc(y.n)+'</b><small>'+esc(y.a)+'</small></span><b class="pt">'+r.score.toFixed(1)+'</b></span></li>'};
 if(one&&L.length){const no=L[0][1].no,s=Math.max(0,Math.min(no-3,all.length-5));h='<ol class="near">'+all.slice(s,s+5).map((q,i)=>tile(q,Math.abs(q[1].no-no),q[1].no===no?'me':'')).join('')+'</ol>'}
 else if(L.length)h='<ol class="top n'+Math.min(9,all.length)+'">'+all.slice(0,9).map((q,i)=>tile(q,i,'t'+(i+1))).join('')+'</ol>';
 return '<div class="ask fin" tabindex="-1"><div class="qh"><h3>'+(one&&L.length?esc(item(k,ids[0]).n)+' is number '+num(L[0][1].no)+' of '+num(RI[k].size):L.length?unit(k,L.length)+' ranked':un.length===1?esc(item(k,un[0]).n)+' is on your To listen list':un.length?unit(k,un.length)+' to listen to':'Nothing was ranked')+'</h3>'+(!one&&L.length?'<p class="nt">'+(all.length>9?'Your top 9'+(all.length>L.length?' of '+num(all.length):''):'')+'</p>':'')+'</div>'+h+
  '<div class="end"><div class="acts">'+(L.length?'<button type="button" class="solid" data-do="chart">Make a chart</button><button type="button" data-do="show">Show my ranking</button>':'')+'<button type="button" data-do="more">'+(ses?'Back to '+esc(ses.name):'Rank more')+'</button></div>'+
  (un.length?'<p class="small">'+(L.length?(un.length===1?esc(item(k,un[0]).n)+' is':num(un.length)+' are')+' on your To listen list now. ':'')+'<button type="button" class="ln" data-do="listen">Show the list</button></p>':'')+
  (ro?'<p class="small">'+many(ro,'spot')+' in your list '+(ro===1?'is':'are')+' still by estimate. You can settle '+(ro===1?'it':'them')+' whenever you like.</p>':'')+'</div></div>';
}
async function finishSitting(z){
 const k=ses.k,R=RK[k];rk.done={k,ids:z.placed,un:z.un};if(z.un.length){unrank(k,z.un);R.u=[...(R.u||[]),...z.un]}if(ses.mode==='again')unrank(k,ses.ids);for(const t of TK)R[t]=z.out[t];R.log=[...R.log,...z.out.log];R.at=new Date().toISOString();
 ses=ses.prev||null;rk.going=false;const over=new Set([...z.placed,...z.un]);hushAll(k,x=>over.has(same(k,x)));placeAll();rankDraw();render(true);const a=$('rankBody').querySelector('.ask');if(a)a.focus({preventScroll:true});await saveRanks();
}
function sitDown(s){rk.done=null;rk.going=true;rk.tapped=[];ses={ev:[],mode:'new',made:new Date().toISOString(),...s};saveRanks(['now'])}
// one item, from its row in the list
function rankOne(k,id){
 const x=item(k,id);if(!x)return;
 const old=ses&&ses.ids.length===1?ses.prev:ses;sitDown({k,name:x.n,ids:[id],prev:old||null,mode:RI[k].has(id)?'again':'new'});rk.open?rankDraw():rankPanel(true);
}
const toHear=k=>[...UN[k]].filter(x=>item(k,x));
// on or off the To listen list, right away, so that dropping the sitting doesn't lose it
function listen(k,id,on){const R=RK[k];R.u=(R.u||[]).filter(x=>same(k,x)!==id);if(on)R.u.push(id);UN[k]=new Set(R.u);rk.marked=true;R.at=new Date().toISOString();saveRanks([k])}
// One that's ranked already stays in the ranking until the sitting is finished
function notHeard(id){const k=ses.k,was=UN[k].has(id);if(!was&&!RI[k].has(id))listen(k,id,true);rk.mark=false;say2(was?['h',id,1]:['h',id])}
// taken off the list by hand, so a sitting that's under way may ask about it again
function heardIt(k,id){
 const fix=s=>s&&{...s,prev:fix(s.prev),ev:s.k===k?s.ev.filter(e=>!(e[0]==='h'&&same(k,e[1])===id)):s.ev};ses=fix(ses);listen(k,id,false);saveRanks(['now']);render(true);
 $('outNote').textContent=item(k,id).n+' is off your To listen list.';$('q').focus({preventScroll:true});
}
function say2(e){ses.ev.push(e);rk.tapped=[];rk.mark=false;rankDraw();if(ses)saveRanks(['now'])}
function rankDo(what,b){
 const k=kindOf(),z=rk.now;
 if(what==='start'){const g=groups().find(g=>g.id===rk.pick),L=upNext(k,g);sitDown({k,name:g.name,ids:L.map(x=>x.i)});rankDraw()}
 else if(what==='go'){rk.going=true;rankDraw()}
 else if(what==='kind'){set({tab:b.dataset.k});$('rankBody').querySelector('[data-k='+b.dataset.k+']').focus({preventScroll:true})}
 else if(what==='drop'){if(confirm('Drop this sitting? What you\'ve tapped in it goes, and your finished ranking stays.'+(ses.ev.some(e=>e[0]==='h')?' Your To listen list stays too.':''))){ses=ses.prev||null;rk.going=false;saveRanks(['now']);rankDraw()}}
 else if(what==='settle'){const ids=TK.flatMap(t=>RK[k][t]).filter(x=>item(k,x));sitDown({k,name:'your rough spots',ids,mode:'settle'});rankDraw()}
 else if(what==='clear'){if(confirm('Clear your whole '+(k==='s'?'song':'release')+' ranking? '+(UN[k].size?'Your To listen list and scores':'Scores')+' you gave by hand stay. This can\'t be undone.')){RK[k]={...noRanks()[k],u:RK[k].u||[]};if(ses&&ses.k===k)ses=null;rk.going=false;placeAll();saveRanks();rankDraw();render(true)}}
 else if(what==='show'||what==='chart'){const kk=rk.done?rk.done.k:k;rankPanel(false);set({tab:kk,q:'',...none(),score:new Set(['yes']),sort:'score',ssort:'score'});if(what==='chart'){fun.chart.from='top';funPanel('chart')}else $('count').scrollIntoView({block:'center'})}
 else if(what==='listen'){const kk=rk.done?rk.done.k:k;rankPanel(false);set({tab:kk,q:'',...none(),score:new Set(['listen'])});$('count').scrollIntoView({block:'center'})}
 else if(what==='unheard'){if(z.step==='feel')notHeard(z.id);else{rk.mark=!rk.mark;rankDraw()}}
 else if(what==='more'){rk.done=null;rk.going=!!ses;rankDraw()}
 else if(what==='later'){rk.going=false;rankPanel(false)}
 else if(what==='aside')say2(['x',z.id]);
 else if(what==='tie')say2(['a',0,...z.g]);
 else if(what==='enough')say2(['g',b.dataset.g]);
 else if(what==='finish')say2(['f']);
 else if(what==='undo'){if(rk.mark)rk.mark=false;else if(rk.tapped.length)rk.tapped.pop();else{const e=ses.ev.pop();if(e&&e[0]==='h'&&!e[2]&&UN[ses.k].has(same(ses.k,e[1])))listen(ses.k,same(ses.k,e[1]),false)}rankDraw();saveRanks(['now'])}
 else if(what==='next'){const t=rk.tapped,rest=z.g.map((_,j)=>j).filter(j=>!t.includes(j)),L=[...t,...rest].map(j=>z.g[j]);say2(['a',rest.length<2?L.length:t.length,...L])}
}
function tapCard(j){
 const z=rk.now;if(!z||!z.g||j>=z.g.length)return;
 if(rk.mark){notHeard(z.g[j]);return}
 if(z.g.length===2){say2(['a',2,z.g[j],z.g[1-j]]);return}
 const i=rk.tapped.indexOf(j);if(i>=0)rk.tapped.splice(i,1);else if(rk.tapped.length<z.g.length-1)rk.tapped.push(j);
 rankDraw();$('rankBody').querySelector('[data-c="'+j+'"]').focus({preventScroll:true});
}
$('rankBtn').onclick=()=>rankPanel(true);
$('rankX').onclick=()=>rankDo('later');
$('rank').onclose=()=>{if(rk.open&&!$('rank').open)rankDo('later')}; // Escape. The browser says so a moment later, when it may have been opened again
const moreOpen=()=>$('rankBody').querySelector('.opts[open]');
$('rank').oncancel=e=>{const o=moreOpen();if(!o&&rk.mark&&e.target===$('rank')){e.preventDefault();rankDo('unheard');return}if(o&&e.target===$('rank')){e.preventDefault();o.open=false;o.firstChild.focus()}};
$('rankBody').onclick=e=>{const o=moreOpen();if(o&&!o.contains(e.target))o.open=false;const b=e.target.closest('[data-do],[data-c],[data-t]');if(!b||b.disabled)return;if(b.dataset.c)tapCard(+b.dataset.c);else if(b.dataset.t)say2(['t',rk.now.id,b.dataset.t]);else rankDo(b.dataset.do,b)};
$('rankBody').onchange=e=>{const t=e.target;if(t.name==='grp')rk.pick=t.value;else if(t.name==='size')rk.size=+t.value;else if(t.id==='rkSingles')rk.singles=t.checked;const n=t.name,v=t.value,i=t.id;rankDraw();const f=i?$(i):$('rankBody').querySelector('[name="'+n+'"][value="'+v+'"]');if(f)f.focus({preventScroll:true})};
$('rank').onkeydown=e=>{
 if(!rk.going||!rk.now||e.ctrlKey||e.metaKey||e.altKey)return;const z=rk.now,n=+e.key,c=e.key.toLowerCase(),btn=e.target.closest('button,a');let hit=true;
 if(z.step==='feel'&&n>=1&&n<=3)say2(['t',z.id,TK[n-1]]);
 else if(z.g&&n>=1&&n<=z.g.length)tapCard(n-1);
 else if(z.g&&z.g.length===2&&/^Arrow/.test(e.key))tapCard(/Left|Up/.test(e.key)?0:1);
 else if(c==='h')rankDo('unheard');
 else if(z.g&&z.g.length===2&&c==='t'&&!rk.mark)rankDo('tie');
 else if(z.g&&z.g.length>2&&e.key==='Enter'&&!rk.mark&&rk.tapped.length&&(!btn||btn.dataset.c))rankDo('next');
 else if(c==='u'||e.key==='Backspace'){if(ses.ev.length||rk.tapped.length||rk.mark)rankDo('undo')}
 else hit=false;
 if(hit)e.preventDefault();
};
