// ---------- four extras that share one panel: top artists, a chart as a picture, something to play next, and a friend's ranking ----------
const fun={mode:'',chart:{n:5,titles:true,nums:true,sign:true,from:'',title:null},friend:null,skip:new Set(),pick:null,run:0,arts:[],artN:10,artOpen:new Set(),artAll:new Set()};
const FUN={artists:'Top artists',chart:'Make a chart',pick:'Pick something for me',friend:'Compare with a friend'};
function funPanel(mode){
 if(mode===fun.mode)return;fun.mode=mode;$('fun').classList.toggle('hide',!mode);for(const b of document.querySelectorAll('[data-fun]'))b.setAttribute('aria-expanded',b.dataset.fun===mode);
 fun.run++;$('funBody').innerHTML='';if(!mode){fun.friend=null;return}
 panel(false);handPanel(false);rankPanel(false);$('funH').textContent=FUN[mode];if(mode==='chart')fun.chart.title=null;if(mode==='pick')fun.pick=null;if(mode==='artists'){fun.artN=10;fun.artOpen.clear();fun.artAll.clear()}
 funDraw();$('fun').scrollIntoView({block:'start'});
}
const funDraw=()=>fun.mode==='artists'?artistsDraw():fun.mode==='chart'?chartDraw():fun.mode==='pick'?pickDraw():fun.mode==='friend'&&friendDraw();

// ---------- chart ----------
function chartList(){const k=kindOf(),v=view(),top=v.filter(x=>scoreOf(k,x.i)).sort((a,b)=>scoreOf(k,b.i)-scoreOf(k,a.i)||0);return {k,v,top}}
function chartName(k,best){
 const w=[...state.when],one=w.length===1&&w[0]!=='none'?w[0].slice(1)+(w[0][0]==='d'?'s':''):'',ty=state.type.size===1?small(TYPES[[...state.type][0]]):k==='s'?'songs':'',else_=state.q.trim()||state.from.size||state.type.size>1||w.length>1;
 if(else_&&filters)return filters[0].toUpperCase()+filters.slice(1);
 return best?one?'My best '+(ty?ty+' ':'')+'of '+one:'My top '+(ty||'albums'):one?(ty?ty[0].toUpperCase()+ty.slice(1)+' of ':'')+one:'My '+(ty||'library');
}
// why there's no ranking to use, in the words of the filters: "Nothing from 1997 is ranked yet."
function unranked(k){
 const w=[...state.when].sort(),ty=[...state.type],named=!state.q.trim()&&!state.from.size&&!state.score.size&&w.length<3&&!w.includes('none')&&ty.length<2&&ty[0]!=='none';
 if(!filtered())return 'You haven\'t ranked any '+(k==='s'?'songs':'releases')+' yet.';if(!named)return 'Nothing in this list is ranked yet.';
 const from=w.length?' from '+w.map(x=>x[0]==='d'?'the '+x.slice(1)+'s':x.slice(1)).join(' or '):'';
 return ty.length&&k==='a'?'No '+small(TYPES[ty[0]])+from+' are ranked yet.':ty.length?'No songs'+from+' on '+small(TYPES[ty[0]])+' are ranked yet.':'Nothing'+from+' is ranked yet.';
}
// open the ranking on what the filters show
function rankThese(){const k=kindOf(),v=view();if(k==='a'&&v.length&&!v.some(r=>!r.h&&!/^Single/.test(typeOf(r))))rk.singles=true;rankPanel(true);if(filtered()&&!ses){rk.pick='show';rankDraw()}}
function chartDraw(){
 const c=fun.chart,{k,v,top}=chartList(),best=c.from?c.from==='top'&&top.length>0:top.length>0,L=best?top:v,b=$('funBody');
 if(!L.length){b.innerHTML='<p>There\'s nothing in the list below to put in a chart. Clear the filters and try again.</p>';return}
 if(c.title===null||c.auto===c.title)c.title=c.auto=chartName(k,best);
 const use=L.slice(0,c.n*c.n),chip=(name,val,txt,on,off)=>'<label class="chip"><input type="radio" name="'+name+'" value="'+val+'"'+(on?' checked':'')+(off?' disabled aria-describedby="cWhy"':'')+'><span>'+txt+'</span></label>',tick=(id,txt,on)=>'<label class="check"><input type="checkbox" id="'+id+'"'+(on?' checked':'')+'><span>'+txt+'</span></label>';
 b.innerHTML='<div class="chart"><div>'+
  '<fieldset class="pick row2" aria-describedby="cWhy"><legend>Which ones?</legend>'+chip('cfrom','top','My highest ranked',best,!top.length)+chip('cfrom','list','The list below, in its order',!best)+'</fieldset>'+
  '<p class="why" id="cWhy">'+(!top.length?unranked(k)+' <button type="button" class="ln" data-fun-do="rank">Rank these</button>':top.length<c.n*c.n&&top.length<v.length?num(top.length)+' of these '+many(v.length,k==='s'?'song':'release')+(top.length===1?' is':' are')+' ranked. <button type="button" class="ln" data-fun-do="rank">Rank more</button>':'')+'</p>'+
  '<fieldset class="pick row2"><legend>How many?</legend>'+[3,4,5,6,10].map(n=>chip('cn',n,n+' by '+n,n===c.n)).join('')+'</fieldset>'+
  '<p class="pick"><label for="cTitle"><b>Title</b></label><br><input type="text" id="cTitle" maxlength="60" value="'+esc(c.title)+'"></p>'+
  '<div class="pick">'+tick('cTitles','List the names beside the covers',c.titles)+tick('cNums','Number the covers',c.nums)+tick('cSign','Add “Every Last Album” at the bottom',c.sign)+'</div>'+
  '<p class="small">'+(use.length<c.n*c.n?'Only '+many(use.length,k==='s'?'song fits':'release fits',k==='s'?'songs fit':'releases fit')+' your filters, so some places stay empty. ':'')+'The filters below decide what goes in. The picture is made in your browser and isn\'t sent anywhere.'+(covers?'':' Covers are turned off, so it uses drawn sleeves.')+'</p>'+
  '<div class="acts"><button type="button" class="solid" id="cSave" disabled>Save the picture</button><button type="button" id="cShare" class="hide">Share</button></div><p class="small" id="cNote" role="status">Drawing…</p></div>'+
  '<div class="prev"><canvas id="cv" role="img" aria-label="'+esc('Preview of the chart: '+c.title+', '+many(use.length,k==='s'?'song':'release'))+'"></canvas></div></div>';
 $('cTitles').disabled=false;paintChart(use,k);
}
const loadPic=u=>new Promise(ok=>{const i=new Image();i.crossOrigin='anonymous';i.referrerPolicy='no-referrer';const t=setTimeout(()=>ok(null),20000);i.onload=()=>{clearTimeout(t);ok(i)};i.onerror=()=>{clearTimeout(t);ok(null)};i.src=u});
// the drawn sleeve, for whatever has no cover
function drawSleeve(g,r,x,y,s){
 const h=hash((r.n||'')+(r.a||'')),[a,b]=INKS[h%INKS.length],m=(h>>>8)%4;g.save();g.beginPath();g.rect(x,y,s,s);g.clip();g.fillStyle=a;g.fillRect(x,y,s,s);g.fillStyle=b;
 if(m===0){g.fillStyle='#0b0b0b';g.beginPath();g.arc(x+s/2,y+s/2,s*.44,0,7);g.fill();g.fillStyle=b;g.beginPath();g.arc(x+s/2,y+s/2,s*.16,0,7);g.fill()}
 else if(m===1){for(let i=-4;i<8;i+=2){g.beginPath();g.moveTo(x+i*s/4,y+s);g.lineTo(x+(i+1)*s/4,y+s);g.lineTo(x+(i+5)*s/4,y);g.lineTo(x+(i+4)*s/4,y);g.fill()}}
 else if(m===2){for(let i=0;i<4;i++)for(let j=0;j<4;j++){g.beginPath();g.arc(x+(i+.5)*s/4,y+(j+.5)*s/4,s*.075,0,7);g.fill()}}
 else g.fillRect(x,y+s*.6,s,s*.4);
 const l=([...(r.n||'?').trim()][0]||'?').toUpperCase(),f=s*.26;g.font='800 '+f+'px Archivo, sans-serif';const w=g.measureText(l).width+s*.1;g.fillStyle='#0b0b0b';g.fillRect(x+s/2-w/2,y+s/2-f*.62,w,f*1.24);g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.fillText(l,x+s/2,y+s/2+f*.04);g.restore();
}
const fitText=(g,t,w)=>{if(g.measureText(t).width<=w)return t;const c=[...t];let lo=0,hi=c.length;while(lo<hi){const m=(lo+hi+1)>>1;g.measureText(c.slice(0,m).join('').trimEnd()+'…').width<=w?lo=m:hi=m-1}return c.slice(0,lo).join('').trimEnd()+'…'};
async function paintChart(L,k){
 const c={...fun.chart},run=++fun.run,gone=()=>run!==fun.run||fun.mode!=='chart',cv=$('cv'),n=c.n,rel=x=>k==='s'?{...(relOf(x)),n:x.n,a:x.a}:x;
 const cell=Math.round((n>6?2000:1500)/n),gap=n>6?6:12,pad=48,rows=Math.max(1,Math.ceil(L.length/n)),grid=n*cell+(n-1)*gap,lh=cell/n,fs=Math.min(34,lh*(n>6?.82:.62));let side=0;
 try{await Promise.all([document.fonts.load('800 60px Archivo'),document.fonts.load('500 24px Archivo')])}catch(e){}
 if(gone())return;
 const g=cv.getContext('2d'),wide=s=>{if('fontStretch' in g)g.fontStretch=s},title=c.title.trim();
 if(c.titles){ // as wide as the longest line, within reason
  for(let i=0;i<L.length;i++){g.font='700 '+fs+'px Archivo, sans-serif';const w=g.measureText((c.nums?(i+1)+'. ':'')+L[i].n).width;g.font='400 '+fs+'px Archivo, sans-serif';side=Math.max(side,w+fs*.6+g.measureText((L[i].a||'').split(', ')[0]).width)}
  side=Math.ceil(Math.min(760,side))+2;
 }
 const W=grid+pad*2+(side?side+36:0);
 let top=pad;const T=title?120:0,H=pad+(T?T+28:0)+rows*cell+(rows-1)*gap+(c.sign?70:0)+pad;
 cv.width=W;cv.height=H;g.fillStyle='#0b0b0b';g.fillRect(0,0,W,H);
 if(title){let f=T;const set=()=>{g.font='800 '+f+'px Archivo, sans-serif';wide('extra-condensed')};set();while(f>50&&g.measureText(title).width>W-pad*2-40){f-=4;set()}g.textBaseline='middle';g.textAlign='left';const t=fitText(g,title,W-pad*2-40);g.fillStyle='#1ed760';g.fillText(t,pad,pad+T/2);top+=T+28;wide('normal')}
 const at=i=>[pad+(i%n)*(cell+gap),top+Math.floor(i/n)*(cell+gap)];
 L.forEach((x,i)=>drawSleeve(g,rel(x),...at(i),cell));
 if(side){
  const f=fs,x0=pad+grid+36;g.textAlign='left';g.textBaseline='middle';
  L.forEach((x,i)=>{const [,y0]=at(i),y=y0+(i%n+.5)*lh,no=(c.nums?(i+1)+'. ':'');g.font='700 '+f+'px Archivo, sans-serif';g.fillStyle='#f3f5f1';const a=(x.a||'').split(', ')[0];g.font='400 '+f+'px Archivo, sans-serif';const aw=g.measureText(a).width;g.font='700 '+f+'px Archivo, sans-serif';const full=no+x.n,ta=fitText(g,full,a?Math.max(side*.68,side-aw-f*.6):side),w=g.measureText(ta).width;g.fillText(ta,x0,y);if(a){g.font='400 '+f+'px Archivo, sans-serif';g.fillStyle='#a3aaa3';g.fillText(fitText(g,a,side-w-f*.6),x0+w+f*.6,y)}});
 }
 if(c.sign){g.font='600 28px Archivo, sans-serif';g.fillStyle='#a3aaa3';g.textAlign='left';g.textBaseline='alphabetic';g.fillText('Every Last Album',pad,H-pad+4)}
 const number=(i)=>{if(!c.nums)return;const [x,y]=at(i),f=Math.max(20,cell*.13);g.font='800 '+f+'px Archivo, sans-serif';const t=String(i+1),w=g.measureText(t).width+f*.6;g.fillStyle='#1ed760';g.fillRect(x,y,w,f*1.2);g.fillStyle='#0b0b0b';g.textAlign='center';g.textBaseline='middle';g.fillText(t,x+w/2,y+f*.65)};
 L.forEach((_,i)=>number(i));
 let missed=0,left=0;
 if(covers){const Q=L.map((x,i)=>[i,rel(x).im]).filter(q=>q[1]);left=Q.length;missed=L.length-Q.length;
  const work=async()=>{while(Q.length&&!gone()){const [i,im]=Q.shift(),p=await loadPic(chartPic(im,cell));if(gone())return;left--;if(p){const [x,y]=at(i),s=Math.min(p.width,p.height);g.drawImage(p,(p.width-s)/2,(p.height-s)/2,s,s,x,y,cell,cell);number(i)}else missed++;if(left)$('cNote').textContent=num(L.length-left)+' of '+many(L.length,'cover')}};
  await Promise.all(Array.from({length:8},work))}
 if(gone())return;
 let blob=null;try{blob=await new Promise(r=>cv.toBlob(r,'image/jpeg',.92))}catch(e){console.warn(e)}
 if(gone())return;
 if(!blob){$('cNote').textContent='This browser wouldn\'t let the page save the picture. You can take a screenshot of it instead.';return}
 const name='every-last-album-'+((title||'chart').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,50)||'chart')+'.jpg',file=new File([blob],name,{type:'image/jpeg'});
 $('cNote').textContent=missed&&covers?many(missed,'cover')+(missed===1?' isn\'t':' aren\'t')+' available, so '+(missed===1?'it has':'they have')+' a drawn sleeve.':'';
 $('cSave').disabled=false;$('cSave').onclick=()=>{download(name,blob,'image/jpeg');$('cNote').textContent='Saved as '+name+'.'};
 let can=false;try{can=!!navigator.canShare&&navigator.canShare({files:[file]})}catch(e){}
 $('cShare').classList.toggle('hide',!can);$('cShare').onclick=()=>navigator.share({files:[file]}).catch(()=>{});
}
const chartPic=(im,cell)=>im.startsWith('ca:')?'https://coverartarchive.org/release-group/'+im.slice(3)+'/front-'+(cell>250?500:250):'https://i.scdn.co/image/'+(cell>300?im:im.replace(/^ab67616d0000b273/,'ab67616d00001e02'));

// ---------- something to play next: saved long ago and never ranked ----------
function pickDraw(){
 const k=kindOf(),any=toHear(k).length>0,un=any&&(fun.from==='listen'||state.score.has('listen')),L=view().filter(x=>un?UN[k].has(x.i):!x.h&&!scoreOf(k,x.i)&&(k==='s'?x.lk:x.s)),b=$('funBody'),what=un?k==='s'?'song':'release':k==='s'?'liked song':'saved album';
 const src=any&&!state.score.has('listen')?'<fieldset class="pick row2"><legend>Pick from</legend>'+[['new','Never ranked'],['listen','To listen']].map(([v,t])=>'<label class="chip"><input type="radio" name="pfrom" value="'+v+'"'+((v==='listen')===un?' checked':'')+'><span>'+t+'</span></label>').join('')+'</fieldset>':'';
 const left=L.filter(x=>!fun.skip.has(x.i)).sort((a,b)=>txt(when(a)||'~',when(b)||'~'));
 let x=left.find(x=>x.i===fun.pick);
 if(!x){const old=left.slice(0,Math.max(10,Math.ceil(left.length/4)));x=old[Math.floor(Math.random()*old.length)];fun.pick=x?x.i:null}
 if(!x){b.innerHTML=src+'<p>'+(L.length?'That\'s all of them for now.':un?'Nothing on your To listen list is in the list below. Try other filters.':view().some(x=>!x.h&&(k==='s'?x.lk:x.s))?'Every '+what+(filtered()?' in the list below':' you have')+' is ranked already, and this only picks ones you haven\'t ranked.'+(filtered()?' Try other filters.':''):'This picks from your '+what+'s, and there are none '+(filtered()?'in the list below. Try other filters.':'in your library.'))+'</p>'+(L.length?'<div class="acts"><button type="button" data-fun-do="again">Start again</button></div>':'');return}
 const d=when(x),day=d?new Date(d+'T12:00:00').toLocaleDateString(undefined,{year:'numeric',month:'long'}):'',u=noPage(x)?'https://open.spotify.com/search/'+encodeURIComponent(x.n+' '+x.a):'https://open.spotify.com/'+(k==='s'?'track/':'album/')+x.i;
 b.innerHTML=src+'<div class="feel">'+cover(k,x)+'<div><p class="fn">'+esc(x.n)+'</p><p class="fa">'+esc(x.a)+(k==='s'?x.an?', from '+esc(x.an):'':x.y>0?', '+x.y:'')+'</p><p>'+(UN[k].has(x.i)?'You said you haven\'t heard it or don\'t remember it.':day?'You '+(k==='s'?'liked':'saved')+' it in '+day+' and never ranked it.':'You never ranked it.')+'</p></div>'+
  '<div class="fb"><div class="acts">'+(demo?'':'<a class="btn solid" href="'+esc(u)+'" target="_blank" rel="noopener">Open in Spotify</a>')+'<button type="button" data-fun-do="place">Rank it</button><button type="button" data-fun-do="skip">Not now</button></div>'+
  '<p class="small">From '+many(left.length,what)+(un?' on your To listen list'+(filtered()?' and in the list below':'')+'.':(filtered()?' in the list below':'')+' you haven\'t ranked, mostly the ones you\'ve had longest.')+'</p></div></div>';
}
const when=x=>x.sa||x.ad||'';

// ---------- a friend's ranking ----------
const FMARK='every-last-album-ranking',ENOUGH=10; // fewer than this in common says too little for a match figure
function friendFile(name){
 const list=k=>Object.values(k==='s'?tunes():A).map(x=>[x,scoreOf(k,x.i),RI[k].get(x.i)]).filter(q=>q[1]).sort((a,b)=>b[1]-a[1]).map(([x,v,r])=>[noPage(x)?'':x.i,x.n,x.a,(k==='s'?(relOf(x)).y:x.y)||0,Math.round(v*100)/100,r?r.no:0]);
 return {what:FMARK,v:1,made:new Date().toISOString(),name:name.trim().slice(0,40),a:list('a'),s:list('s')};
}
function readFriend(j){
 if(!isObj(j)||j.what!==FMARK)return null;
 if(j.v!==1)throw new Error('This ranking file was made by a newer version of the page. Reload the page and try again.');
 const f={name:(KIND.s(j.name)||'').trim().slice(0,40),made:KIND.when(j.made)||'',a:[],s:[]};
 for(const k of ['a','s'])for(const q of (Array.isArray(j[k])?j[k]:[]).slice(0,60000))if(Array.isArray(q)&&typeof q[1]==='string'&&q[1]&&typeof q[2]==='string'&&typeof q[4]==='number'&&q[4]>=1&&q[4]<=10)f[k].push({i:idOf(k)(q[0])?q[0]:'',n:q[1].slice(0,600),a:q[2].slice(0,600),y:Number.isInteger(q[3])&&q[3]>1800&&q[3]<2200?q[3]:0,v:q[4]});
 if(!f.a.length&&!f.s.length)throw new Error('There are no rankings or scores in that file.');
 return f;
}
// what both of you scored: the same Spotify id, or else the same title and main artist, from the same year give or take one
function inCommon(f,k){
 const M=Object.values(k==='s'?tunes():A),byKey=new Map(),yr=x=>(k==='s'?(relOf(x)).y:x.y)||0,used=new Set(),both=[],only=[];
 for(const x of M){const q=mainKey(x.n,x.a);byKey.has(q)?byKey.get(q).push(x):byKey.set(q,[x])}
 for(const t of f[k]){
  let x=t.i&&item(k,same(k,t.i));if(!x)x=(byKey.get(mainKey(t.n,t.a))||[]).filter(x=>!used.has(x.i)&&(!yr(x)||!t.y||Math.abs(yr(x)-t.y)<=1)).sort((a,b)=>!!scoreOf(k,b.i)-!!scoreOf(k,a.i))[0];
  if(!x)only.push(t);else if(!used.has(x.i)){used.add(x.i);const v=scoreOf(k,x.i);if(v)both.push({x,me:v,they:t.v})}
 }
 return {both,only};
}
// of every two you both scored, how often you'd both pick the same one. Half is chance.
function match(B){let same=0,n=0;for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++){const a=B[i].me-B[j].me,b=B[i].they-B[j].they;n++;same+=a*b>0?1:a*b===0?.5:0}return n?same/n:0}
function friendDraw(){
 const b=$('funBody'),f=fun.friend,mine=['a','s'].map(k=>Object.values(k==='s'?tunes():A).filter(x=>scoreOf(k,x.i)).length);
 if(!f){
  b.innerHTML='<div class="two"><div><h3>1. Send them yours</h3>'+(mine[0]+mine[1]?'<p>This makes a small file with '+[mine[0]&&many(mine[0],'release'),mine[1]&&many(mine[1],'song')].filter(Boolean).join(' and ')+': title, artist, year and score. It leaves out your playlists and everything you haven\'t scored or ranked.</p><p class="pick"><label for="fName"><b>Your name</b>, if you want it in the file</label><br><input type="text" id="fName" maxlength="40" autocomplete="off"></p><div class="acts"><button type="button" class="solid" data-fun-do="mine">Save my ranking file</button></div>':'<p>You haven\'t ranked anything yet. Once you have, you can save a file with only that in it.</p><div class="acts"><button type="button" class="solid" data-fun-do="rank">Rank something</button></div>')+'</div>'+
   '<div><h3>2. Open theirs</h3><p>They make one here too, from their own library, and send it to you.</p><div class="acts"><label class="btn solid" for="fFile">Choose their file</label><input type="file" id="fFile" class="vh" accept=".json,application/json"></div><p class="small">Their file is only read to compare. It isn\'t saved, and nothing in your library or scores changes.</p><p id="fNote" role="alert"></p></div></div>';return}
 const who=esc(f.name||'your friend'),Who=who[0]===who[0].toUpperCase()?who:who[0].toUpperCase()+who.slice(1);
 const line=(x,k,right)=>'<li>'+sleeve(k==='s'?{...(relOf(x)),n:x.n,a:x.a}:x)+'<span><b>'+esc(x.n)+'</b><br>'+esc(x.a)+'</span><span class="vs">'+right+'</span></li>',pts=(q)=>'<span>you <b>'+showScore(q.me)+'</b></span><span>'+(f.name?who:'them')+' <b>'+showScore(q.they)+'</b></span>';
 const show=x=>Number.isInteger(x)?x:x.toFixed(1);let h='';
 for(const k of ['a','s']){
  if(!f[k].length)continue;const {both,only}=inCommon(f,k),u=n=>many(n,k==='s'?'song':'release'),m=match(both);
  h+='<section class="fs"><h3>'+(k==='s'?'Songs':'Releases')+'</h3>';
  if(!both.length){h+='<p>You haven\'t both scored any of the same '+(k==='s'?'songs':'releases')+' yet.</p>'}
  else{
   h+=both.length>=ENOUGH?'<p class="big"><b>'+Math.round(m*100)+'%</b> match</p><p>Take any two of the '+u(both.length)+' you\'ve both scored. That\'s how often you\'d both pick the same one. Half would be chance.</p>':'<p>You\'ve both scored '+u(both.length)+'. That\'s too few for a match figure, which needs '+ENOUGH+'.</p>';
   const far=[...both].filter(q=>Math.abs(q.me-q.they)>=1).sort((a,b)=>Math.abs(b.me-b.they)-Math.abs(a.me-a.they)).slice(0,8),near=both.filter(q=>Math.min(q.me,q.they)>=6.7).sort((a,b)=>Math.min(b.me,b.they)-Math.min(a.me,a.they)).slice(0,5);
   h+='<div class="two">'+(far.length?'<div><h4>Where you disagree most</h4><ul class="vsl">'+far.map(q=>line(q.x,k,pts(q))).join('')+'</ul></div>':'')+(near.length?'<div><h4>You both love</h4><ul class="vsl">'+near.map(q=>line(q.x,k,pts(q))).join('')+'</ul></div>':'')+'</div>'}
  const rec=only.filter(t=>t.v>=6.7).sort((a,b)=>b.v-a.v).slice(0,8);
  if(rec.length)h+='<h4>'+Who+' '+(f.name?'loves':'loves')+' these, and they aren\'t in your library</h4><ul class="vsl">'+rec.map(t=>'<li>'+sleeve({n:t.n,a:t.a})+'<span><b>'+link(ID.test(t.i)?'https://open.spotify.com/'+(k==='s'?'track/':'album/')+t.i:'https://open.spotify.com/search/'+encodeURIComponent(t.n+' '+t.a),t.n)+'</b><br>'+esc(t.a)+(t.y?', '+t.y:'')+'</span><span class="vs"><b>'+show(t.v)+'</b></span></li>').join('')+'</ul>';
  h+='</section>';
 }
 b.innerHTML='<p>You and <b>'+who+'</b>'+(f.made?', from a file made '+new Date(f.made).toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'}):'')+'.</p>'+h+'<div class="acts"><button type="button" data-fun-do="other">Open another file</button></div><p class="small">Their file isn\'t saved. Closing this forgets it.</p>';
}
async function openFriend(file){
 try{let j=null;if(file.size>3e7)throw new Error('That file is too big to be a ranking file.');try{j=JSON.parse(await file.text())}catch(e){}const f=readFriend(j);if(!f)throw new Error(isObj(j)&&j.what===MARK?'That\'s a full backup, not a ranking file. Ask them to use Compare with a friend, then Save my ranking file.':'That isn\'t a ranking file from this page.');showFriend(f)}
 catch(e){const n=$('fNote');if(n)n.textContent=e.message}
}
function showFriend(f){funPanel('friend');fun.friend=f;friendDraw()}
for(const b of document.querySelectorAll('[data-fun]'))b.onclick=()=>funPanel(fun.mode===b.dataset.fun?'':b.dataset.fun);
$('funX').onclick=()=>{const b=document.querySelector('[data-fun="'+fun.mode+'"]');funPanel('');if(b)b.focus({preventScroll:true})};
$('funBody').onclick=e=>{
 const b=e.target.closest('[data-fun-do]');if(!b)return;const w=b.dataset.funDo,k=kindOf();if(w==='rank'){rankThese();return}if(w==='start'){rankPanel(true);return}
 if(w==='artnext'){const n=fun.artN;fun.artN+=40;artistsDraw();const d=$('funBody').querySelectorAll('summary')[n];if(d)d.focus({preventScroll:true});return}
 if(w==='artmore'||w==='artlist'){const d=b.closest('details'),e=fun.arts[+d.dataset.art];if(w==='artmore'){fun.artAll.add(b.dataset.k+e.q);d.querySelector('.ab').innerHTML=artistBody(e);d.querySelector('summary').focus({preventScroll:true});return}
  funPanel('');set({q:e.n,...none()});$('q').scrollIntoView({block:'start'});$('q').focus({preventScroll:true});return}
 if(w==='skip'){fun.skip.add(fun.pick);fun.pick=null;pickDraw();const n=$('funBody').querySelector('[data-fun-do]');if(n)$('funBody').querySelector('[data-fun-do=skip],[data-fun-do]').focus({preventScroll:true})}
 else if(w==='again'){fun.skip.clear();pickDraw()}
 else if(w==='place'){const id=fun.pick;funPanel('');rankOne(k,id)}
 else if(w==='other'){fun.friend=null;friendDraw()}
 else if(w==='mine'){const f=friendFile($('fName').value),slug=f.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'');download(FMARK+(slug?'-'+slug:'')+'.json',JSON.stringify(f),'application/json')}
};
$('funBody').onchange=e=>{
 const t=e.target,c=fun.chart,id=t.id,sel=id?'#'+id:'[name="'+t.name+'"][value="'+t.value+'"]';
 if(id==='fFile'){if(t.files[0])openFriend(t.files[0]);return}
 if(t.name==='pfrom'){fun.from=t.value;fun.pick=null;pickDraw();$('funBody').querySelector('[name=pfrom]:checked').focus({preventScroll:true});return}
 if(fun.mode!=='chart')return;
 if(t.name==='cn')c.n=+t.value;else if(t.name==='cfrom')c.from=t.value;else if(id==='cTitles')c.titles=t.checked;else if(id==='cNums')c.nums=t.checked;else if(id==='cSign')c.sign=t.checked;else if(id==='cTitle')c.title=t.value;else return;
 chartDraw();const n=$('funBody').querySelector(sel);if(n&&id!=='cTitle')n.focus({preventScroll:true});
};
