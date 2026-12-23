// ---------- ranking by comparing ----------
// RK: for songs (s) and releases (a), an ordered list for each feeling, best first, and every answer given (log).
// The order of the list is what counts. Scores are read off each place in it, and scores given by hand are never changed.
const TIER={l:['Love it',6.7,10],f:['It\'s fine',3.4,6.6],n:['Not for me',1,3.3]},TK=['l','f','n'];
const noRanks=()=>({a:{l:[],f:[],n:[],log:[]},s:{l:[],f:[],n:[],log:[]}});
let RK=noRanks(),realRK=null,ses=null,realSes=null,RI={a:new Map(),s:new Map()};
const same=(k,id)=>k==='a'?ALIAS[id]||id:id,item=(k,id)=>k==='a'?A[id]:S[id];
const uniq=(k,L)=>[...new Set(L.map(x=>same(k,x)))];
// Places and scores for what's in the library now. Whatever has left keeps its place in RK, for when it comes back.
function placeAll(){
 for(const k of ['a','s']){
  const m=RI[k]=new Map(),seen=new Set();let no=0;
  for(const t of TK){
   const L=RK[k][t]=uniq(k,RK[k][t]).filter(x=>!seen.has(x)&&seen.add(x)),here=L.filter(x=>item(k,x)),[,lo,hi]=TIER[t];
   here.forEach((x,i)=>m.set(x,{t,no:++no,score:hi-(hi-lo)*(i+.5)/here.length}));
  }
 }
}
const scoreOf=(k,id)=>{const r=RI[k].get(id);return r?r.score:SC[k][id]||0},showScore=x=>Number.isInteger(x)?String(x):x.toFixed(1);
// one save at a time: whatever changes meanwhile goes into the next one
let saving=null;const unsaved=new Set();
function saveRanks(which=['a','s','now']){
 if(demo)return;for(const w of which)unsaved.add(w);
 return saving=saving||(async()=>{
  try{while(unsaved.size&&!demo){const W=[...unsaved];unsaved.clear();await tx(['ranks'],'readwrite',t=>{const o=t.objectStore('ranks');for(const w of W)w==='now'?ses?o.put(ses,'now'):o.delete('now'):o.put(RK[w],w)});tell('ranks')}}
  catch(e){console.warn(e);kept='none';say('This browser wouldn\'t save your ranking. Private windows often block saving.')}
  saving=null;
 })();
}
async function readRanks(){const d=await readAll('ranks'),r=noRanks();for(const k of ['a','s'])if(d[k])r[k]=d[k];return [r,d.now||null]}

// ---------- a sitting: some items to place, and every answer so far, so it can stop, go back a step and carry on later ----------
// ses: {k: list, name, ids, ev: answers, mode: 'new' or 'settle', prev: a sitting to go back to}
// ev: ['t',id,tier] ['x',id] set aside, ['a',n,...ids] an answer, ['g',step] good enough, ['f'] finish
const EXACT=5,ANCHORS=3; // up to 5 newcomers are each placed exactly; a bigger group is fitted in by its first 3 and the rest by proportion
function where(z){
 const k=z.k,R=RK[k],ids=uniq(k,z.ids).filter(x=>item(k,x)),tier=new Map(),aside=new Set(),enough=new Set(),said=[];let fin=false,taps=0;
 for(const e of z.ev){
  if(e[0]==='t'){tier.set(same(k,e[1]),e[2]);taps++}else if(e[0]==='x')aside.add(same(k,e[1]));else if(e[0]==='g')enough.add(e[1]);else if(e[0]==='f')fin=true;
  else{const L=uniq(k,e.slice(2));if(L.length===e.length-2)said.push([e[1],...L]);taps+=e.length===4?1:e[1]+(e[1]===e.length-2?0:1)}
 }
 const mine=new Set(ids),out={log:said,taps},past=z.mode==='again'?a=>!a.some(x=>mine.has(x)):()=>true, // placed again from scratch, so what was said about it before doesn't count
  all=[...R.log.map(a=>[a[0],...a.slice(1).map(x=>same(k,x))]).filter(a=>new Set(a).size===a.length&&past(a)),...said];
 if(z.mode==='settle')for(const t of TK)for(const x of R[t])if(mine.has(x))tier.set(x,t);
 const left=ids.filter(x=>!tier.has(x)&&!aside.has(x)),at={taps,ids,said:z.ev.length,fin};
 if(left.length&&!fin)return {...at,step:'feel',id:left[0],done:ids.length-left.length};
 const told=new Map();for(const a of all)for(const [p,q,sure] of linksOf(a)){told.set(p+' '+q,sure?1:0);told.set(q+' '+p,sure?-1:0)}
 for(const t of TK){
  const N=(z.mode==='settle'?R[t]:ids).filter(x=>tier.get(x)===t&&!aside.has(x)),old=R[t].filter(x=>!mine.has(x)),base=old.filter(x=>item(k,x));
  let order=N;
  if(N.length>1&&(!base.length||N.length>EXACT)){
   const s=new Sort(N,all,z.mode==='settle'),g=fin||enough.has('s'+t)?null:s.next();
   if(g)return {...at,step:'sort',t,g,n:N.length,open:s.open().length};
   order=s.result();
  }
  if(!N.length){out[t]=R[t].filter(x=>!mine.has(x)||!item(k,x));continue}
  if(base.length){
   const run=N.length>EXACT,j=fitIn(base,order,run,fin||enough.has('j'+t)?0:run?ANCHORS:N.length,(a,b)=>told.get(a+' '+b));
   if(j.ask)return {...at,step:'join',t,g:[j.ask[0],j.ask[1]],n:j.of,placed:j.placed,left:j.ask.left};
   order=j.out;
  }
  // what has left the library stays right after the one it stood behind
  const gone=R[t].filter(x=>!item(k,x));for(const x of gone){const i=R[t].indexOf(x);let b=i-1;while(b>=0&&!order.includes(R[t][b]))b--;order=b<0?[x,...order]:[...order.slice(0,order.indexOf(R[t][b])+1),x,...order.slice(order.indexOf(R[t][b])+1)]}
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
function unrank(k,ids){const X=new Set(ids),R=RK[k];for(const t of TK)R[t]=R[t].filter(x=>!X.has(x));R.log=R.log.map(a=>{const L=a.slice(1);return [L.slice(0,a[0]).filter(x=>!X.has(same(k,x))).length,...L.filter(x=>!X.has(same(k,x)))]}).filter(a=>a.length>2&&(a[0]>0||a.length===3))}

// ---------- the ranking panel ----------
const rk={open:false,tapped:[],now:null,pick:null,note:''};
const kindOf=()=>state.tab==='s'?'s':'a',unit=(k,n)=>many(n,k==='s'?'song':'release');
function rankPanel(open){
 if(open===rk.open)return;rk.open=open;$('rank').classList.toggle('hide',!open);$('rankBtn').setAttribute('aria-expanded',open);rk.tapped=[];rk.done=null;
 if(open){panel(false);handPanel(false);funPanel('');rk.pick=null;rankDraw();$('rank').scrollIntoView({block:'start'})}else $('rankBody').innerHTML='';
}
const filtered=()=>state.when.size||state.type.size||state.from.size||state.score.size||state.q.trim();
// what could be ranked: the list on show, or saved albums when nothing is filtered
function groups(){
 const k=kindOf(),fit=L=>k==='s'?L:L.filter(r=>!r.h&&(rk.singles||!/^Single/.test(typeOf(r)))),G=[];
 if(filtered())G.push({id:'show',name:filters,L:fit(view())});
 if(k==='a')G.push({id:'saved',name:'saved albums',L:fit(Object.values(A).filter(r=>r.s))});else G.push({id:'liked',name:'liked songs',L:Object.values(S).filter(s=>s.lk)});
 G.push({id:'all',name:k==='s'?'all your songs':'your whole library',L:fit(Object.values(k==='s'?S:A))});
 return G;
}
const often=k=>k==='s'?(a,b)=>(SC.s[b.i]||0)-(SC.s[a.i]||0)||b.q-a.q||a.o-b.o:(a,b)=>mineN(b)-mineN(a)||(SC.a[b.i]||0)-(SC.a[a.i]||0)||a.o-b.o;
function rankDraw(){
 if(!rk.open)return;
 const b=$('rankBody');let z=null;
 if(rk.done){b.innerHTML=doneHTML(rk.done);return}
 if(ses&&rk.going)z=rk.now=where(ses);
 if(z&&z.step==='done'){finishSitting(z);return}
 b.innerHTML=z?stepHTML(z):startHTML();
 if(z)b.querySelector('.ask').focus({preventScroll:true});
}
function startHTML(){
 const k=kindOf(),G=groups();if(!G.some(g=>g.id===rk.pick&&g.L.length))rk.pick=(G.find(g=>g.L.length)||G[0]).id;
 const g=G.find(g=>g.id===rk.pick),fresh=g.L.filter(x=>!RI[k].has(x.i)).length,sizes=[10,25,50,100].filter(n=>n<fresh);sizes.push(fresh);
 if(!sizes.includes(rk.size))rk.size=sizes.includes(25)?25:fresh;
 const have=RI[k].size,ro=have?rough(k):0;let h='';
 if(ses){const w=where(ses);h+='<div class="paused"><p><b>You\'re partway through</b> '+esc(ses.name)+', '+many(w.taps,'tap')+' in.</p><div class="acts"><button type="button" class="solid" data-do="go">Carry on</button><button type="button" data-do="drop">Drop it</button></div></div>'}
 if(have)h+='<p class="rh"><b>'+unit(k,have)+' ranked.</b> <button type="button" class="ln" data-do="show">Show my ranking</button>'+(ro&&!ses?' <button type="button" class="ln" data-do="settle">Settle '+many(ro,'rough spot')+'</button>':'')+' <button type="button" class="ln" data-do="clear">Start over</button></p>'+(ro&&!ses?'<p class="small">A rough spot is two neighbors that were placed by estimate and never compared.</p>':'');
 if(ses)return h;
 h+='<fieldset class="pick"><legend>'+(k==='s'?'Which songs?':'Which releases?')+'</legend>'+G.map(x=>'<label class="check"><input type="radio" name="grp" value="'+x.id+'"'+(x.id===rk.pick?' checked':'')+(x.L.length?'':' disabled')+'><span>'+(x.id==='show'?'The list below: ':'')+esc(x.id==='show'?x.name:x.name[0].toUpperCase()+x.name.slice(1))+' <small>'+num(x.L.length)+'</small></span></label>').join('')+
  (k==='a'?'<label class="check"><input type="checkbox" id="rkSingles"'+(rk.singles?' checked':'')+'><span>Include singles</span></label>':'')+'</fieldset>';
 if(!fresh)return h+'<p>'+(g.L.length?'Everything in there is ranked already.':'There\'s nothing in there to rank.')+'</p>';
 return h+'<fieldset class="pick row2"><legend>How many this time?</legend>'+sizes.map((n,i)=>'<label class="chip"><input type="radio" name="size" value="'+n+'"'+(n===rk.size?' checked':'')+'><span>'+(i===sizes.length-1?'All '+num(n):n)+'</span></label>').join('')+'</fieldset>'+
  '<p class="small">'+(rk.size<fresh?'It starts with the ones '+(k==='s'?'you scored highest or put in the most playlists':'you have the most songs from')+'. ':'')+'About '+num(guessTaps(k,rk.size))+' taps for an exact order. You can stop at any point and keep what you have.</p><div class="acts"><button type="button" class="solid" data-do="start">Start ranking</button></div>';
}
const bigCard=(k,id,j,no)=>{const x=item(k,id),r=k==='s'?A[x.al]||{}:x;return '<button type="button" class="card'+(no?' on':'')+'" data-c="'+j+'" aria-pressed="'+!!no+'">'+cover(k,x)+(no?'<b class="no">'+no+'</b>':'')+'<span class="cn">'+esc(x.n)+'</span><span class="ca">'+esc(x.a)+'</span><span class="cy">'+(k==='s'?esc(x.an):[r.y>0?r.y:'',typeOf(r).replace('?','')].filter(Boolean).join(', '))+'</span></button>'};
const cover=(k,x)=>{const r=k==='s'?A[x.al]||{}:x;return sleeve({n:r.n||x.n,a:r.a||x.a,im:r.im},1)};
function stepHTML(z){
 const k=ses.k,T=z.t?TIER[z.t][0]:'';let q,body,bar=0,note='',more='';
 if(z.step==='feel'){
  const x=item(k,z.id),sc=SC[k][z.id],hint=sc?sc>=7?'l':sc>=4?'f':'n':'',n=z.ids.length;
  q='How do you feel about this one?';bar=z.done/n;note=n>1?(z.done+1)+' of '+num(n)+', then you\'ll put them in order':'';
  body='<div class="feel">'+cover(k,x)+'<div><p class="fn">'+esc(x.n)+'</p><p class="fa">'+esc(x.a)+(k==='s'&&x.an?', from '+esc(x.an):'')+(k==='a'&&x.y>0?', '+x.y:'')+'</p>'+(demo?'':'<p>'+link(noPage(x)?'https://open.spotify.com/search/'+encodeURIComponent(x.n+' '+x.a):'https://open.spotify.com/'+(k==='s'?'track/':'album/')+x.i,'Open in Spotify')+'</p>')+
   '</div><div class="fb"><div class="tiers">'+TK.map((t,i)=>'<button type="button" data-t="'+t+'"'+(hint===t?' class="hint"':'')+'>'+TIER[t][0]+'</button>').join('')+'</div>'+(hint?'<p class="small">You scored it '+sc+' by hand, so '+TIER[hint][0]+' is outlined. That score stays saved.</p>':'')+'<button type="button" class="ln" data-do="aside">'+(ses.mode==='again'?'Take it out of my ranking':'Leave this one out')+'</button></div></div>';
 }else if(z.g.length===2){
  q='Which one do you like more?';
  body='<div class="duel">'+z.g.map((id,j)=>bigCard(k,id,j,0)).join('')+'</div><div class="mid"><button type="button" data-do="tie">Too close to call</button></div>';
 }else{
  const m=z.g.length,tp=rk.tapped.slice();if(tp.length===m-1)tp.push(z.g.findIndex((_,j)=>!tp.includes(j)));
  q='Tap them in order, your favorite first';
  body='<div class="six">'+z.g.map((id,j)=>bigCard(k,id,j,tp.indexOf(j)+1)).join('')+'</div><div class="mid"><button type="button" class="solid" data-do="next"'+(tp.length?'':' disabled')+'>Next</button>'+(rk.tapped.length?'<button type="button" class="ln" data-do="untap">Clear these</button>':'')+'<span class="small" role="status">'+(tp.length&&tp.length<m?'The ones you leave go below the ones you tapped.':'')+'</span></div>';
 }
 if(z.step==='sort'){const total=Math.max(sortTaps(z.n),1);bar=1-z.open/Math.max(1,z.n-1);const left=Math.max(1,Math.round(total*z.open/(z.n-1)));note=T+': putting '+num(z.n)+' in order, about '+many(left,'tap')+' to an exact order';more='s'+z.t}
 if(z.step==='join'){bar=z.placed/z.n;const y=item(k,z.g[0]);note=T+': finding where '+(z.n===1?esc(y.n)+' goes':'these fit in your list')+', about '+many(z.left+(z.n-z.placed-1)*z.left,'tap')+' to go';more='j'+z.t}
 return '<div class="ask" tabindex="-1" role="group" aria-label="'+q+'"><h3>'+q+'</h3><div class="track"><i style="width:'+Math.round(bar*100)+'%"></i></div><p class="small nt">'+note+'</p>'+body+
  '<div class="ctl"><button type="button" class="ln" data-do="undo"'+(ses.ev.length||rk.tapped.length?'':' disabled')+'>Undo</button>'+(more?'<button type="button" class="ln" data-do="enough" data-g="'+more+'">Good enough, move on</button>':'')+(ses.ev.length&&z.ids.length>1?'<button type="button" class="ln" data-do="finish">Finish now</button>':'')+'<button type="button" class="ln" data-do="later">Save and close</button></div></div>';
}
function doneHTML(d){
 const {k,ids}=d,one=ids.length===1,L=ids.map(x=>[x,RI[k].get(x)]).filter(x=>x[1]).sort((a,b)=>a[1].no-b[1].no),ro=rough(k);
 return '<div class="ask" tabindex="-1"><h3>'+(one&&L.length?esc(item(k,ids[0]).n)+' is number '+num(L[0][1].no)+' of '+num(RI[k].size):L.length?unit(k,L.length)+' ranked':'Nothing was ranked')+'</h3>'+
  (L.length?'<ol class="top">'+L.slice(0,5).map(([x,r])=>'<li><span>'+num(r.no)+'.</span>'+sleeve(k==='s'?{...A[item(k,x).al],n:item(k,x).n,a:item(k,x).a}:item(k,x))+'<span><b>'+esc(item(k,x).n)+'</b><br>'+esc(item(k,x).a)+'</span><span class="pt">'+r.score.toFixed(1)+'</span></li>').join('')+'</ol>'+(L.length>5?'<p class="small">And '+num(L.length-5)+' more.</p>':''):'')+
  (ro?'<p class="small">'+many(ro,'spot')+' in your list '+(ro===1?'is':'are')+' still by estimate. You can settle '+(ro===1?'it':'them')+' whenever you like.</p>':'')+
  '<div class="acts"><button type="button" class="solid" data-do="show">Show my ranking</button><button type="button" data-do="more">'+(ses?'Back to '+esc(ses.name):'Rank more')+'</button></div></div>';
}
async function finishSitting(z){
 const k=ses.k,R=RK[k];rk.done={k,ids:z.placed};if(ses.mode==='again')unrank(k,ses.ids);for(const t of TK)R[t]=z.out[t];R.log=[...R.log,...z.out.log];R.at=new Date().toISOString();
 ses=ses.prev||null;rk.going=false;rk.tapped=[];placeAll();rankDraw();render(true);const a=$('rankBody').querySelector('.ask');if(a)a.focus({preventScroll:true});await saveRanks();
}
function sitDown(s){rk.done=null;rk.going=true;rk.tapped=[];ses={ev:[],mode:'new',made:new Date().toISOString(),...s};saveRanks(['now'])}
// one item, from its row in the list
function rankOne(k,id){
 const x=item(k,id);if(!x)return;
 const old=ses&&ses.ids.length===1?ses.prev:ses;sitDown({k,name:x.n,ids:[id],prev:old||null,mode:RI[k].has(id)?'again':'new'});rk.open?rankDraw():rankPanel(true);$('rank').scrollIntoView({block:'start'});
}
function say2(e){ses.ev.push(e);rk.tapped=[];rankDraw();if(ses)saveRanks(['now'])}
function rankDo(what,b){
 const k=kindOf(),z=rk.now;
 if(what==='start'){const g=groups().find(g=>g.id===rk.pick),L=g.L.filter(x=>!RI[k].has(x.i)).sort(often(k)).slice(0,rk.size);sitDown({k,name:g.name,ids:L.map(x=>x.i)});rankDraw()}
 else if(what==='go'){rk.going=true;rankDraw()}
 else if(what==='drop'){if(confirm('Drop this sitting? What you\'ve tapped in it goes, and your finished ranking stays.')){ses=ses.prev||null;rk.going=false;saveRanks(['now']);rankDraw()}}
 else if(what==='settle'){const ids=TK.flatMap(t=>RK[k][t]).filter(x=>item(k,x));sitDown({k,name:'your rough spots',ids,mode:'settle'});rankDraw()}
 else if(what==='clear'){if(confirm('Clear your whole '+(k==='s'?'song':'release')+' ranking? Scores you gave by hand stay. This can\'t be undone.')){RK[k]=noRanks()[k];if(ses&&ses.k===k)ses=null;rk.going=false;placeAll();saveRanks();rankDraw();render(true)}}
 else if(what==='show'){const kk=rk.done?rk.done.k:k;rankPanel(false);set({tab:kk,q:'',...none(),score:new Set(['ranked']),sort:'score',ssort:'score'});$('count').scrollIntoView({block:'center'})}
 else if(what==='more'){rk.done=null;rk.going=!!ses;rankDraw()}
 else if(what==='later'){rk.going=false;rankPanel(false)}
 else if(what==='aside')say2(['x',z.id]);
 else if(what==='tie')say2(['a',0,...z.g]);
 else if(what==='enough')say2(['g',b.dataset.g]);
 else if(what==='finish')say2(['f']);
 else if(what==='untap'){rk.tapped=[];rankDraw()}
 else if(what==='undo'){if(rk.tapped.length)rk.tapped.pop();else ses.ev.pop();rankDraw();saveRanks(['now'])}
 else if(what==='next'){const t=rk.tapped,rest=z.g.map((_,j)=>j).filter(j=>!t.includes(j)),L=[...t,...rest].map(j=>z.g[j]);say2(['a',rest.length<2?L.length:t.length,...L])}
}
function tapCard(j){
 const z=rk.now;if(!z||!z.g||j>=z.g.length)return;
 if(z.g.length===2){say2(['a',2,z.g[j],z.g[1-j]]);return}
 const i=rk.tapped.indexOf(j);if(i>=0)rk.tapped.splice(i,1);else if(rk.tapped.length<z.g.length-1)rk.tapped.push(j);
 rankDraw();$('rankBody').querySelector('[data-c="'+j+'"]').focus({preventScroll:true});
}
$('rankBtn').onclick=()=>rankPanel(!rk.open);
$('rankX').onclick=()=>{rk.going=false;rankPanel(false);$('rankBtn').focus({preventScroll:true})};
$('rankBody').onclick=e=>{const b=e.target.closest('[data-do],[data-c],[data-t]');if(!b||b.disabled)return;if(b.dataset.c)tapCard(+b.dataset.c);else if(b.dataset.t)say2(['t',rk.now.id,b.dataset.t]);else rankDo(b.dataset.do,b)};
$('rankBody').onchange=e=>{const t=e.target;if(t.name==='grp')rk.pick=t.value;else if(t.name==='size')rk.size=+t.value;else if(t.id==='rkSingles')rk.singles=t.checked;const n=t.name,v=t.value,i=t.id;rankDraw();const f=i?$(i):$('rankBody').querySelector('[name="'+n+'"][value="'+v+'"]');if(f)f.focus({preventScroll:true})};
$('rankBody').onkeydown=e=>{
 if(!rk.going||!rk.now||e.ctrlKey||e.metaKey||e.altKey)return;const z=rk.now,n=+e.key,c=e.key.toLowerCase(),btn=e.target.closest('button,a');let hit=true;
 if(z.step==='feel'&&n>=1&&n<=3)say2(['t',z.id,TK[n-1]]);
 else if(z.g&&n>=1&&n<=z.g.length)tapCard(n-1);
 else if(z.g&&z.g.length===2&&(e.key==='ArrowLeft'||e.key==='ArrowRight'))tapCard(e.key==='ArrowLeft'?0:1);
 else if(z.g&&z.g.length===2&&c==='t')rankDo('tie');
 else if(z.g&&z.g.length>2&&e.key==='Enter'&&rk.tapped.length&&(!btn||btn.dataset.c))rankDo('next');
 else if(c==='u'||e.key==='Backspace'){if(ses.ev.length||rk.tapped.length)rankDo('undo')}
 else hit=false;
 if(hit)e.preventDefault();
};
