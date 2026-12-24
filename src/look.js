// ---------- MusicBrainz: an open music encyclopedia anyone may use and keep ----------
// It asks for no more than one question a second from one place, and says so when it's busy, which is often. A question waits its turn here and is
// asked again, a little later each time, until there's an answer. What a visitor typed goes ahead of the long lookup.
const MB='https://musicbrainz.org/ws/2/',GAP=1100,rest=ms=>new Promise(r=>setTimeout(r,Math.max(0,ms)));
const mb={q:[],on:false,free:0,busy:0};
const mbAsk=(path,{now=false,quit=()=>false,note=()=>{}}={})=>new Promise((ok,no)=>{const j={path,quit,note,ok,no,tries:0,lost:0,now};if(now){const i=mb.q.findIndex(x=>!x.now);i<0?mb.q.push(j):mb.q.splice(i,0,j)}else mb.q.push(j);mbRun()});
// two tabs share the one question a second
const inTurn=f=>{try{return navigator.locks?navigator.locks.request('every-last-album-musicbrainz',f):f()}catch(e){return f()}};
async function mbRun(){
 if(mb.on)return;mb.on=true;
 while(mb.q.length){
  for(const j of mb.q.filter(j=>j.quit()))j.no(new Error('stopped'));mb.q=mb.q.filter(j=>!j.quit());if(!mb.q.length)break;
  const wait=mb.free-Date.now();if(wait>0){await rest(Math.min(wait,300));continue}
  const j=mb.q[0],done=(f,x)=>{mb.q=mb.q.filter(x=>x!==j);f(x)};
  await inTurn(async()=>{
   const t=Date.now(),stop=new AbortController(),clock=setTimeout(()=>stop.abort(),25000);let r=null,d;
   try{r=await fetch(MB+j.path+'&fmt=json',{signal:stop.signal,credentials:'omit',cache:'no-store'});if(r.ok)d=await r.json()}catch(e){r=null}
   clearTimeout(clock);mb.free=t+GAP;
   if(r&&(r.ok&&d||r.status===404)){mb.busy=0;done(j.ok,r.ok?d:null)}
   else if(r&&(r.status===400||r.status===414))done(j.no,new Error('bad'));
   else{ // busy, or no connection. It names a time to wait where a page may read it, and a second is what it asks for otherwise
    mb.busy++;j.tries++;if(!r)j.lost++;j.note();
    if(j.lost>=(j.now?3:6))done(j.no,new Error('offline'));else if(j.tries>=(j.now?25:80))done(j.no,new Error('busy'));
    const said=r&&Number(r.headers.get('retry-after'))*1000||0;mb.free=Date.now()+Math.max(said,Math.min(1000+150*Math.max(0,mb.busy-3),4000));
   }
   await rest(t+GAP-Date.now());
  });
 }
 mb.on=false;
}
const UUID=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const mbCredit=x=>(x['artist-credit']||[]).map(c=>c&&(c.name||c.artist&&c.artist.name)||'').filter(Boolean);
const mbNames=x=>(x['artist-credit']||[]).flatMap(c=>c?[c.name,c.artist&&c.artist.name]:[]).filter(Boolean);
const mbType=g=>{const more=(g&&g['secondary-types'])||[],t=(g&&g['primary-type'])||'';return more.includes('Compilation')?'Compilation':more.includes('Mixtape/Street')?'Mixtape':['Album','EP','Single'].includes(t)?t:''};
const mbDay=d=>/^[12]\d{3}(-\d\d){0,2}$/.test(d||'')?d:'';
// titles as MusicBrainz has them: without "(Deluxe Edition)", "- 2011 Remaster" and the like
const core=t=>String(t||'').replace(/(\S)\s*[([][^)\]]*\b(deluxe|remaster(ed)?|expanded|edition|version|anniversary|bonus|feat|ft|featuring)\b[^)\]]*[)\]]/gi,'$1').replace(/(\S)\s+-\s+(\d{4}\s+)?(remaster(ed)?|deluxe|expanded|single|ep)\b.*$/i,'$1');
const coreKey=t=>bare(core(t))||bare(t);
const quote=t=>'"'+String(t).replace(/["\\]/g,' ').replace(/\s+/g,' ').trim().slice(0,150)+'"';

// ---------- types Exportify doesn't give ----------
// F: release id -> what MusicBrainz knew: {m: 1, t: type, d: release date}, or only {m: 1} when it had no clear match. It's saved.
// DF: the same from Deezer, whose answers may be shown but not kept. It lives in this page only, and goes when the page closes.
let F={},DF={};
const found=r=>{if(F[r.i])return F[r.i];for(const id of r.ids||[])if(F[id])return F[id]};
const lent=r=>{if(DF[r.i])return DF[r.i];for(const id of r.ids||[])if(DF[id])return DF[id]};
const kindKnown=r=>!!(r.h||fileType(r)||r.zt);
const needsType=r=>!kindKnown(r),needsDay=r=>!r.h&&/^\d{4}$/.test(r.rd||'');
const todo=()=>demo?[]:Object.values(A).filter(r=>(needsType(r)||needsDay(r))&&!found(r)).sort((a,b)=>(needsType(b)-needsType(a))||a.o-b.o);
// the ones the button above the list asks about. Once the site's own list has been used, that's only what's newer than the list, or was added by name
const TDAY='%TDAY%',listed=r=>!!TDAY&&meta.tl===TDAY&&!noPage(r),recent=r=>(r.rd||'')>=new Date(new Date(TDAY)-45*864e5).toISOString().slice(0,10),toAsk=()=>todo().filter(r=>!listed(r)||needsType(r)&&recent(r));
const leftOver=()=>demo?[]:Object.values(A).filter(r=>needsType(r)&&!(found(r)||{}).t&&!lent(r)).sort((a,b)=>a.o-b.o);
// Earlier versions kept Deezer's types and dates. They go, and so do its details on albums added by name, which keep their title, artist, place and score.
const onlyMB=f=>Object.fromEntries(Object.entries(f).filter(([,x])=>x&&x.m===1));
function dropDeezer(rows){
 let n=0;
 for(const r of rows){
  if(/^dz:/.test(r.im||'')){delete r.im;n++}
  if(r.z&&!r.zm&&[r.i,...(r.ids||[])].some(i=>/^z:\d/.test(i))&&(r.zt||r.zk||/^z:\d/.test(r.i)&&(r.y||r.rd))){delete r.zt;delete r.zk;if(/^z:\d/.test(r.i)){delete r.rd;r.y=0}n++}
 }
 return n;
}
const look={on:'',stop:false,frame:null,wait:{},users:0,n:0,next:0,left:0,total:0,types:0,cleared:0};
const showType=r=>{const box=$('list').querySelector('.rel .sc[data-rs="'+r.i+'"]');if(box)box.closest('.row').querySelector('.ty').innerHTML=typeCell(r)}; // the row on screen, without redrawing the list

// which of the groups MusicBrainz named is this release? The title and main artist have to fit. If that leaves several kinds, the day or the year has to settle it.
function pickGroup(r,groups){
 const t=coreKey(r.n),me=mainArtist(r.a),all=joined(r.a);
 let L=groups.filter(g=>mbType(g)&&coreKey(g.title)===t&&(mbNames(g).some(n=>plain(n)===me)||all.startsWith(joined(mbCredit(g).join(', ')))));
 if(!L.length)return null;
 const kinds=L=>new Set(L.map(mbType)).size,day=L.filter(g=>exact(r.rd)&&g['first-release-date']===r.rd),year=L.filter(g=>r.y>0&&String(g['first-release-date']||'').slice(0,4)===String(r.y));
 const guessed=r.g&&!L.some(g=>mbType(g)==='Single'); // the one song here has the release's name, so an album needs more than the name
 if(kinds(L)>1||guessed){L=day;if(!L.length&&!r.g)L=year;if(!L.length||kinds(L)>1)return null}
 return day.find(g=>L.includes(g))||year.find(g=>L.includes(g))||L[0];
}
const asKept=(r,t)=>t==='Single'&&r.mt>=4?'EP':t; // the same rule as for the files: four songs or more make an EP
// The list that comes with the site. It's fetched whole after an import or when there's a newer one, and only used here.
async function fillTypes(){
 if(look.on||demo||!TDAY||meta.tl===TDAY||location.protocol==='file:'||(navigator.connection||{}).saveData)return; // about 24 MB, so not for someone who's saving data
 const need=()=>Object.values(A).filter(r=>!noPage(r)&&needsType(r)&&!(found(r)||{}).t);if(!need().length)return;
 Object.assign(look,{on:'list',total:TLIST.parts,left:TLIST.parts});lookBar();let got=0;
 try{
  const files=await Promise.all(Array.from({length:TLIST.parts},async(_,i)=>{const r=await fetch('types/'+String(i).padStart(2,'0')+'.bin?'+TDAY,{credentials:'omit'});if(!r.ok)throw new Error('no list');const b=await r.arrayBuffer();look.left--;lookBar();return b}));
  for(let from=null;from!==A;){ // again from the start if the library changed meanwhile
   from=A;const span=2**TLIST.bits/TLIST.parts,want=Array.from({length:TLIST.parts},()=>new Map()),known=new Map(),L=need().map(r=>[r,askTypes({n:r.n,a:r.a,i:r.i,ids:r.ids,y:r.y,day:exact(r.rd)?r.rd:''},{coreKey,plain,joined}).map(([t,sure])=>[textNumber(t),sure])]);
   for(const [,Q] of L)for(const [n] of Q)want[Math.floor(n/span)].set(n%span,1);
   for(let i=0;i<files.length;i++){for(const [n,k] of readTypes(files[i],want[i]))known.set(n+i*span,k);if(i%4===3)await rest(0)}
   if(from!==A)continue;const put=[];got=0;
   for(const [r,Q] of L){const k=listType(r,Q,known);if(k&&A[r.i]===r){F[r.i]={...(found(r)||{}),m:1,t:asKept(r,TLIST.kinds[k])};put.push(r.i);got++}}
   if(demo)break;meta.tl=TDAY;
   await tx(['finds'],'readwrite',t=>{for(const i of put)t.objectStore('finds').put(F[i],i)}).catch(e=>{console.warn(e);kept='none'});await saveLib();
  }
 }catch(e){console.warn(e)} // offline, or no list here: the lookup on MusicBrainz is still there
 look.on='';if(got){tell('finds');say(($('msg').textContent+' Filled in '+many(got,'missing type')+'.').trim())}render(true);
}
// the first name that's in the list and settles it. A kind of 0 means that several kinds have that name, so the day or year has to
function listType(r,Q,known){
 for(const [n,sure] of Q){const k=known.get(n);if(k&&(sure||!r.g||TLIST.kinds[k]==='Single'))return k}
 return 0;
}
async function findTypes(){
 if(look.on||demo)return;
 const ids=(look.all?todo():toAsk()).map(r=>r.i);if(!ids.length)return;
 Object.assign(look,{on:'mb',stop:false,total:ids.length,left:ids.length,types:0,trouble:'',began:Date.now(),slow:false});lookBar();
 const quit=()=>look.stop,ask=p=>mbAsk(p,{quit,note:()=>{look.slow=mb.busy>2;lookBar()}});let rows=0;
 const keep=async(r,f)=>{ // f: what was found, saved at once in case the page closes
  if(noPage(r)){if(f.g){r.zt=mbType(f.g)||undefined;r.zm=f.g.id;const d=mbDay(f.g['first-release-date']);if(d){r.rd=d;r.y=+d.slice(0,4)}r.im='ca:'+f.g.id;rows++}F[r.i]={m:1};if(f.t)look.types++}
  else{const x={m:1};if(f.t&&needsType(r))x.t=asKept(r,f.t);if(f.d)x.d=f.d;F[r.i]=x;if(x.t)look.types++}
  look.left--;showType(r);
 };
 const flush=async L=>{await tx(['finds'],'readwrite',t=>{for(const r of L)if(F[r.i])t.objectStore('finds').put(F[r.i],r.i)}).catch(e=>{console.warn(e);kept='none'});if(rows){rows=0;await saveLib()}lookBar()};
 try{
  while(ids.length&&!look.stop){
   const part=ids.splice(0,50).map(i=>A[i]).filter(r=>r&&!r.h);look.left=ids.length+part.length;
   // first by the release's own Spotify address, which MusicBrainz often has. That's certain, so nothing has to match
   const has=part.filter(r=>!noPage(r)),rel=new Map(),type=new Map(),day=new Map();
   if(has.length){
    const d=await ask('url?inc=release-rels'+has.map(r=>'&resource='+encodeURIComponent('https://open.spotify.com/album/'+r.i)).join(''));
    for(const u of d?d.urls||[d]:[]){const id=(String(u.resource||'').match(/\/album\/([A-Za-z0-9]+)/)||[])[1];for(const x of u.relations||[])if(id&&x.release&&UUID.test(x.release.id)){rel.set(x.release.id,id);if(exact(x.release.date))day.set(id,x.release.date)}}
   }
   if(rel.size){
    const d=await ask('release-group?limit=100&query='+encodeURIComponent('reid:('+[...rel.keys()].join(' OR ')+')'));
    for(const g of d&&d['release-groups']||[])for(const x of g.releases||[])if(rel.has(x.id)&&mbType(g))type.set(rel.get(x.id),mbType(g));
   }
   const dayFor=r=>needsDay(r)&&(day.get(r.i)||'').slice(0,4)===r.rd?day.get(r.i):undefined,rest_=[],sure=[];
   for(const r of part){if(type.has(r.i)||!needsType(r)&&!noPage(r)){await keep(r,{t:type.get(r.i),d:dayFor(r)});sure.push(r)}else rest_.push(r)}
   if(sure.length)await flush(sure);
   // then by title and artist, as many to a question as fit
   const line=r=>'(releasegroup:'+quote(core(r.n))+' AND artist:'+quote(String(r.a||'').split(', ')[0])+')',size=L=>encodeURIComponent(L.map(line).join(' OR ')).length,turns=[];
   for(const r of rest_){const L=turns[turns.length-1];L&&L.length<20&&size([...L,r])<5200?L.push(r):turns.push([r])}
   while(turns.length&&!look.stop){
    const L=turns.shift();let d;
    try{d=await ask('release-group?limit=100&query='+encodeURIComponent(L.map(line).join(' OR ')))}catch(e){if(e.message!=='bad')throw e;if(L.length>1){turns.unshift(L.slice(0,L.length>>1),L.slice(L.length>>1));continue}d=null}
    const G=d&&d['release-groups']||[],miss=[];
    for(const r of L){const g=pickGroup(r,G);if(!g&&d&&d.count>100&&L.length>1){miss.push(r);continue}await keep(r,{g,t:g?mbType(g):'',d:dayFor(r)||(g&&needsDay(r)&&exact(g['first-release-date'])&&g['first-release-date'].slice(0,4)===r.rd?g['first-release-date']:undefined)})}
    if(miss.length)turns.unshift(...(miss.length>1?[miss.slice(0,miss.length>>1),miss.slice(miss.length>>1)]:[miss])); // more answers than fit on one page, so these are asked about in smaller groups
    await flush(L);
   }
  }
 }catch(e){if(e.message!=='stopped'){console.warn(e);look.trouble=e.message==='busy'?'MusicBrainz is too busy right now. What was found is saved, so try again later.':'MusicBrainz isn\'t answering. What was found is saved. Check your connection, or try again in a few minutes.'}look.stop=true}
 look.on='';tell('finds');render(true);
}

// ---------- Deezer, only for what's left and only when asked ----------
addEventListener('message',e=>{
 if(!look.frame||e.source!==look.frame.contentWindow||!e.data)return;
 if(e.data.ready){look.ready&&look.ready();return}
 const w=look.wait[e.data.n];if(!w)return;delete look.wait[e.data.n];w(e.data);
});
const openFrame=()=>look.fp=look.fp||new Promise((ok,no)=>{
 const f=document.createElement('iframe');f.setAttribute('sandbox','allow-scripts');f.hidden=true;f.title='Deezer lookup';f.src=location.href.split(/[?#]/)[0]+'?lookup';
 const t=setTimeout(()=>{f.remove();look.frame=look.fp=null;no(new Error('frame'))},15000);look.ready=()=>{clearTimeout(t);look.ready=null;ok()};look.frame=f;document.body.append(f);
});
const closeFrame=()=>{if(!look.frame)return;look.frame.remove();look.frame=look.fp=null;for(const n in look.wait)look.wait[n]({fail:'offline'});look.wait={}};
// one question to the frame. Deezer allows 50 in 5 seconds; this stays near 40
async function ask(m){
 for(let tries=0;;tries++){
  const now=Date.now(),at=Math.max(now,look.next);look.next=at+112;if(at>now)await rest(at-now);
  if(look.stop)throw new Error('stopped');if(!look.frame)throw new Error('offline');
  const n=++look.n,a=await new Promise(r=>{look.wait[n]=r;setTimeout(()=>{if(look.wait[n]){delete look.wait[n];r({fail:'offline'})}},25000);look.frame.contentWindow.postMessage({n,...m},'*')});
  if(Array.isArray(a.items))return a.items.filter(x=>x&&typeof x.title==='string'&&typeof x.artist==='string');
  if(a.fail==='none')return [];
  if(tries>=4)throw new Error('offline');
  look.next=Math.max(look.next,Date.now()+(a.fail==='busy'?5000:2000*(tries+1)));
 }
}
const DTYPE={album:'Album',ep:'EP',single:'Single',compile:'Compilation'};
const dzType=x=>x.type==='single'&&x.tracks>=4?'EP':x.type==='ep'&&x.tracks>=7?'Album':DTYPE[x.type]||''; // same track counts as the rest of the page
// titles compare without "(feat. X)" and a closing "EP", which different services write differently
const bare=t=>plain(String(t||'').replace(/(\S)\s*[([](feat|ft|featuring|with)\b[^)\]]*[)\]]/gi,'$1')).replace(/ (ep|single)$/,'');
const joined=a=>plain(String(a||'').replace(/&/g,' '))+' '; // "A & B" there is "A, B" here
async function lookUp(r){
 const who=String(r.a||'').split(', ')[0],title=bare(r.n),me=plain(who),all=joined(r.a);if(!title||!me)return {};
 const fits=L=>L.filter(x=>bare(x.title)===title&&(plain(x.artist)===me||/[,&]/.test(x.artist)&&all.startsWith(joined(x.artist)))&&dzType(x)&&!(r.mt>x.tracks));
 const q=s=>String(s).replace(/["\\]/g,' ').slice(0,120);
 let L=fits(await ask({q:q(r.n)+' '+q(who)})); // plain words find more than Deezer's artist: and album: fields do
 const short=r.n.replace(/[([].*$/,'').trim();if(!L.length&&short&&short!==r.n)L=fits(await ask({q:q(short)+' '+q(who)}));
 if(!L.length)return {};
 const sure=()=>new Set(L.map(dzType)).size===1;
 // more than one kind of release has this name, or the one song here shares its name with an album: only the same release day settles it
 if(!sure()||(r.g&&dzType(L[0])!=='Single')){
  const D=[];for(const x of L.slice(0,5)){const [y]=await ask({album:x.id});if(y&&/^\d{4}-\d\d-\d\d$/.test(y.date))D.push(y)}
  const same=D.filter(y=>exact(r.rd)&&y.date===r.rd).map(y=>y.id);L=L.filter(x=>same.includes(x.id));if(!L.length||!sure())return {};
 }
 return {t:dzType(L[0])};
}
async function askDeezer(){
 if(look.on||demo)return;
 const list=leftOver().map(r=>r.i);if(!list.length)return;
 Object.assign(look,{on:'dz',stop:false,total:list.length,left:list.length,types:0,trouble:'',dzTrouble:''});lookBar();
 try{
  await openFrame();
  const work=async()=>{while(list.length&&!look.stop){
   const id=list.shift(),r=A[id];if(!r||r.h){look.left--;continue}
   const f=await lookUp(r);DF[id]=f;look.left--;if(f.t)look.types++;lookBar();showType(r);
  }};
  await Promise.all(Array.from({length:10},work));
 }catch(e){if(e.message!=='stopped'){console.warn(e);look.dzTrouble=e.message==='frame'?'This browser didn\'t let the page reach Deezer.':'Deezer stopped answering. Check your connection, or try again in a few minutes.'}look.stop=true}
 look.on='';closeFrame();render(true);
}
// the lines above the list: offer, progress, result. One for MusicBrainz, and one with Deezer's logo for what's left
function lookBar(){
 const left=todo(),lt=toAsk().filter(needsType).length,over=leftOver(),got=demo?0:Object.values(A).filter(r=>needsType(r)&&!(found(r)||{}).t&&(lent(r)||{}).t).length,b=$('look'),fill=look.on==='list',on=look.on==='mb'||fill,dz=look.on==='dz';
 const part=()=>(look.on?(1-look.left/look.total)*100:0)+'%';
 const show=on||!dz&&look.trouble||!demo&&!dz&&lt>0&&!noLook;b.classList.toggle('hide',!show);
 $('again').classList.toggle('hide',demo||!!look.on||!(over.length||left.length));$('againDz').classList.toggle('hide',demo||!!look.on||!over.length);
 $('lookGo').classList.toggle('hide',fill);$('lookGo').textContent=on?'Stop':Object.keys(F).length?'Carry on finding types':'Find missing types';
 if(show){
  const did=look.total-look.left,pace=on&&did>=40?(Date.now()-look.began)/did*look.left/60000:0;
  $('lookText').textContent=fill?'Filling in missing types…':on?num(did)+' of '+num(look.total)+' checked, '+many(look.types,'type')+' found.'+(pace?' About '+(pace<1.5?'a minute':num(Math.round(pace))+' minutes')+' to go.':'')+(look.slow?' MusicBrainz is busy, so this is slow.':'')+' You can keep browsing, but leave this tab open. If you stop, it carries on from here next time.'
   :(look.trouble?look.trouble+' ':'')+(look.cleared?'Types from Deezer were cleared, because the site can\'t keep those. ':'')+(meta.tl===TDAY&&TDAY?many(lt,'release is','releases are')+' newer than the site\'s list of types, or added by name. MusicBrainz,':many(lt,'release has','releases have')+' no type yet, because Exportify gives one only for saved albums. MusicBrainz,')+' an open music encyclopedia, knows many of them, and what it finds is saved here. It gets the Spotify addresses, titles and artists of those releases. '+(lt>400?'It allows one question a second and is often busy, so this can take an hour or more. You can stop and carry on whenever you like.':'It can take a few minutes.');
  $('lookNo').classList.toggle('hide',on);$('lookFill').style.width=on?part():'0%';$('lookTrack').classList.toggle('hide',!on);
 }
 // on a phone the notice is one line until it's tapped. While something runs or went wrong, it's open
 b.classList.toggle('tight',!on&&!look.trouble);$('lookTop').textContent=many(lt,'release has','releases have')+' no type yet';
 const offer=!demo&&!on&&over.length>0&&!noDz&&(!lt||Object.keys(F).length>0);
 $('dz').classList.toggle('hide',!(dz||offer||got>0||look.dzTrouble));
 $('dzText').textContent=dz?num(look.total-look.left)+' of '+num(look.total)+' checked, '+many(look.types,'type')+' found on Deezer.'
  :(look.dzTrouble?look.dzTrouble+' ':'')+(got?many(got,'type')+' from Deezer '+(got===1?'is':'are')+' shown until you close this page. Deezer doesn\'t let the site save them, so they\'re not in your backup or CSV.'+(over.length?' ':''):'')+(offer||got&&over.length?many(over.length,'release still has','releases still have')+' no type. Deezer may know more. It gets those titles and artists, and its answers last until you close this page.':'');
 $('dzGo').textContent=dz?'Stop':'Ask Deezer';$('dzGo').classList.toggle('hide',!dz&&!over.length);$('dzNo').classList.toggle('hide',dz||!!got||!offer);
 $('dz').classList.toggle('tight',!dz&&!look.dzTrouble);$('dzTop').textContent=over.length?many(over.length,'release still has','releases still have')+' no type':many(got,'type')+' from Deezer, for now';
 $('dzFill').style.width=dz?part():'0%';$('dzTrack').classList.toggle('hide',!dz);
}

// ---------- music added by name, found on MusicBrainz ----------
// A release added this way has an id that starts with z: until the same one turns up in a file. r.z: added by hand, za: when, zt: type, zk: tracks, zm: its id on MusicBrainz.
// A song's id starts with mb. s.zr: the release it's on, when that release isn't in the list. s.ix: its recording codes.
const byHand=r=>!!r.z&&!r.s&&!r.c&&!r.q,songByHand=s=>!!s.z&&!s.lk&&!s.q;
const noPage=r=>/^([hz]:|mb[0-9a-f]{32}$)/.test(r.i); // no Spotify address of its own
const relOf=s=>A[s.al]||s.zr||{};
const asAlbum=t=>t==='Mixtape'?'Album':t; // Spotify has no mixtapes
// the row that is the same release as z, if there is one
function twin(z){
 const t0=bare(z.n),a0=mainArtist(z.a);let best=null,rank=0;
 for(const r of Object.values(A)){
  if(noPage(r)||bare(r.n)!==t0||mainArtist(r.a)!==a0||(z.zk&&r.mt>z.zk))continue;
  const day=exact(r.rd)&&r.rd===z.rd,f=found(r),t=fileType(r)||(f&&f.t)||(!day&&r.g?'Single':'');
  if(!day&&(!(r.y>0&&z.y>0)||Math.abs(r.y-z.y)>1||(r.k&&z.zk&&r.k!==z.zk)))continue;
  if(t&&z.zt&&asAlbum(t)!==asAlbum(z.zt)&&!(day&&r.k&&r.k===z.zk))continue;
  const s=1+(day?4:0)+(r.k&&r.k===z.zk?2:0)+(r.s?1:0);if(s>rank){rank=s;best=r}
 }
 return best;
}
const hand={items:[],n:0,open:false,kind:'all',q:'',seen:{}};
const HKIND={all:'Everything',a:'Albums',e:'EPs',s:'Singles',m:'Mixtapes',c:'Compilations',t:'Songs'},HTYPE={a:'Album',e:'EP',s:'Single',m:'Mixtape',c:'Compilation'};
const HONLY={a:' AND primarytype:album AND NOT secondarytype:compilation',e:' AND primarytype:ep',s:' AND primarytype:single',m:' AND secondarytype:"mixtape/street"',c:' AND secondarytype:compilation'};
const words=q=>q.split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0,12),every=(q,f)=>words(q).map(w=>'('+f.map(x=>x+':"'+w+'"').join(' OR ')+')').join(' AND ');
const groupRow=g=>{const d=mbDay(g['first-release-date']);return {i:'z:'+g.id,n:String(g.title).slice(0,600),a:mbCredit(g).join(', ').slice(0,600),y:d?+d.slice(0,4):0,rd:d||undefined,im:'ca:'+g.id,c:0,q:0,o:1e9,z:1,zt:mbType(g)||undefined,zm:g.id}};
// one line for each song: every take of it that has the same title and artist, with the likeliest first
function songsFrom(list,q){
 const by=new Map(),asked=new Set(words(low(q)));
 for(const x of list){
  if(!x||!UUID.test(x.id||'')||typeof x.title!=='string')continue;const k=noFeat(x.title)+'|'+plain(mbCredit(x)[0]);
  const R=(x.releases||[]).filter(y=>y&&y['release-group']),odd=/\b(live|demo|remix|karaoke|instrumental|session|rehearsal|acoustic|take)\b/i.exec(x.disambiguation||''),score=R.filter(y=>y.status==='Official').length+R.length/10-(odd&&!asked.has(odd[1].toLowerCase())?1000:0)-(x.video?1000:0);
  const g=by.get(k)||by.set(k,{n:0,top:-1e9,x:null,codes:new Set()}).get(k);g.n+=R.length;for(const c of x.isrcs||[])if(isrc(c))g.codes.add(isrc(c));if(score>g.top){g.top=score;g.x=x;g.R=R}
 }
 return [...by.values()].sort((a,b)=>(b.top>-500)-(a.top>-500)||b.n-a.n).map(({x,R})=>{
  const kind=y=>{const g=y['release-group'],t=mbType(g),m=(g['secondary-types']||[]).length;return (y.status==='Official'?0:10)+(t==='Album'&&!m?0:t==='EP'?1:t==='Single'?2:t==='Album'?4:5)},y=[...R].sort((a,b)=>kind(a)-kind(b)||txt(a.date||'~',b.date||'~'))[0],g=y&&y['release-group'],a=mbCredit(x).join(', ').slice(0,600);
  const d=mbDay(x['first-release-date'])||mbDay(y&&y.date),zr=g&&UUID.test(g.id||'')?{n:String(g.title||y.title).slice(0,600),a:(mbCredit(y).join(', ')||a).slice(0,600),y:+(mbDay(y.date)||d||'0').slice(0,4),rd:mbDay(y.date)||undefined,im:'ca:'+g.id,zt:mbType(g)||undefined,zm:g.id}:undefined;
  return {i:'mb'+x.id.replace(/-/g,''),n:x.title.slice(0,600),a,al:'',an:zr?zr.n:'',d:Math.round((x.length||0)/1000),b:0,o:1e9,q:0,tn:0,z:1,ix:(x.isrcs||[]).map(isrc).filter(Boolean).slice(0,20),zr:zr||{n:'',a,y:d?+d.slice(0,4):0,rd:d||undefined}};
 });
}
// the song in the list that this one is, if there is one
function twinSong(z){
 const code=new Set(z.ix||[]),t=noFeat(z.n),a=mainArtist(z.a);let near=null;
 for(const s of Object.values(tunes())){
  if(s.i===z.i||(s.ids||[]).includes(z.i)||s.ic&&code.has(s.ic)||(s.ix||[]).some(c=>code.has(c)))return s;
  if(!near&&noFeat(s.n)===t&&mainArtist(s.a)===a&&(!s.d||!z.d||Math.abs(s.d-z.d)<=3))near=s;
 }
 return near;
}
async function handSearch(q){
 const n=++hand.n,out=$('handOut'),old=()=>n!==hand.n||!hand.open,k=hand.kind;q=q.trim().slice(0,120);hand.q=q;hand.items=[];
 for(const b of $('handKinds').querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.hk===k);
 $('handKinds').classList.toggle('hide',!q);if(!q){out.innerHTML='';return}
 if(!words(q).length){out.innerHTML='<p>Type a title or an artist.</p>';return}
 const parts=k==='all'?['g','t']:k==='t'?['t']:['g'],key=p=>p+'|'+(p==='g'?k:'')+'|'+q.toLowerCase();let note='Searching…',bad='';
 const draw=()=>{
  if(old())return;hand.items=[];let h='';
  for(const p of parts){
   const L=hand.seen[key(p)];if(!L){h+=bad?'':'<p class="wait" role="status">'+(p==='t'&&k==='all'?'Looking for songs… ':'')+note+'</p>';continue}
   const top=L.slice(0,k==='all'?6:20);if(k==='all'&&L.length)h+='<h3>'+(p==='t'?'Songs':'Albums, EPs and singles')+'</h3>';
   if(top.length)h+='<ul class="list">'+top.map(x=>'<li class="row hit" data-j="'+(hand.items.push({x,song:p==='t'})-1)+'">'+handRow(hand.items[hand.items.length-1])+'</li>').join('')+'</ul>';
  }
  // a title alone fits hundreds of songs, and MusicBrainz can't say which is the famous one
  const W=words(low(q)),titled=hand.items.some(h=>h.song)&&!hand.items.some(h=>{const a=words(low(h.x.a));return W.some(w=>a.includes(w))});
  if(titled&&parts.every(p=>hand.seen[key(p)]))h+='<p class="wait">Not the one you want? Add the artist\'s name to your search.</p>';
  if(bad)h+='<p class="wait">'+bad+'</p>';else if(!hand.items.length&&parts.every(p=>hand.seen[key(p)]))h='<p>MusicBrainz found nothing for that'+(k==='all'?'':' under '+HKIND[k])+'. Try only the title, or only the artist.</p>';
  out.innerHTML=h;
 };
 draw();
 try{
  for(const p of parts){
   if(hand.seen[key(p)])continue;
   const d=await mbAsk(p==='g'?'release-group?limit=40&query='+encodeURIComponent(every(q,['releasegroup','artist'])+(HONLY[k]||'')):'recording?limit=100&query='+encodeURIComponent(every(q,['recording','artist'])),{now:true,quit:old,note:()=>{if(mb.busy===2){note='MusicBrainz is busy, trying again…';draw()}}});if(old())return;
   if(p==='t')hand.seen[key(p)]=songsFrom(d&&d.recordings||[],q);
   else{const seen=new Set();hand.seen[key(p)]=(d&&d['release-groups']||[]).filter(g=>g&&UUID.test(g.id||'')&&typeof g.title==='string').sort((a,b)=>(b.count||0)-(a.count||0)).map(groupRow).filter(r=>{const x=[plain(r.n),plain(r.a),r.zt,r.y].join('|');return !seen.has(x)&&seen.add(x)})}
   note='Searching…';draw();
  }
 }catch(e){if(old())return;console.warn(e);bad=e.message==='busy'?'MusicBrainz is too busy to answer right now. Try again in a minute.':'MusicBrainz isn\'t answering. Check your connection, or try again in a minute.';draw()}
}
const ownRel=r=>A[ALIAS[r.i]||r.i]||Object.values(A).find(x=>r.zm&&x.zm===r.zm)||twin(r);
function handRow(h){
 const x=h.x,r=h.song?{...x.zr,n:x.zr.n||x.n,a:x.zr.a||x.a}:x,own=h.song?twinSong(x):ownRel(x),add='<button type="button" class="solid" data-add aria-label="Add '+esc(x.n)+' by '+esc(x.a)+'">Add</button>',also=h.song&&own&&x.zr.zm&&!ownRel({...x.zr,i:'z:'+x.zr.zm});
 return sleeve(r)+'<div class="m"><div class="nm">'+esc(x.n)+'</div><div class="by">'+esc(x.a)+(h.song&&x.zr.n?'<br>on '+esc(x.zr.n):'')+'</div></div><div class="d"><span class="yr">'+(r.y>0?r.y:'')+(!h.song&&dayTxt(r)?'<small>'+dayTxt(r)+'</small>':'')+'</span><span class="ty">'+(h.song?'Song'+(x.d?'<small>'+mmss(x.d)+'</small>':''):r.zt||'')+'</span></div>'+
  (own?'<span class="own">In your list'+(also?'<br><button type="button" class="ln" data-addrel>Add its '+esc((x.zr.zt||'release').replace(/^[A-Z](?=[a-z])/,c=>c.toLowerCase()))+' too</button>':'')+'</span>':add);
}
const today=()=>{const d=new Date();return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate())};
async function addHand(r){
 const to=ALIAS[r.i]||r.i;r={...r,za:today()};
 if(!A[to])A[to]={...r,i:to,ad:r.za,ids:to!==r.i?[to,...Object.keys(ALIAS).filter(k=>ALIAS[k]===to)]:undefined};
 for(const k of Object.keys(meta.gone||{}))if(meta.gone[k]===to)delete meta.gone[k];
 mapAlias();addHistory(null);meta.changed=new Date().toISOString();await saveLib();render(true);
}
async function addSong(s){
 const own=s.zr&&s.zr.zm&&ownRel({...s.zr,i:'z:'+s.zr.zm});s={...s,za:today(),ad:today()};if(own)s.al=own.i;
 S={...S,[s.i]:s};meta.changed=new Date().toISOString();await saveLib();render(true);
}
async function removeHand(id){
 let name;
 if(state.tab==='s'){const s=tunes()[id];if(!s||!songByHand(s))return;const N={...S};for(const x of s.ids||[id])if(N[x]&&N[x].z)delete N[x];S=N;name=s.n}
 else{const r=A[id];if(!r||!byHand(r))return;for(const x of r.ids||[])if(x!==id)(meta.gone=meta.gone||{})[x]=id;delete A[id];mapAlias();name=r.n}
 meta.changed=new Date().toISOString();await saveLib();render(true);
 $('outNote').textContent='Removed '+name+'. If you add it again, its place in your ranking comes back.';
}
