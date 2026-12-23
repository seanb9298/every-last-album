(()=>{'use strict';
if(window.lookupFrame)return; // the sealed Deezer frame needs only boot.js
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>Number(n||0).toLocaleString();
const many=(n,one,more)=>num(n)+' '+(n===1?one:more||one+'s');
const txt=(a,b)=>a<b?-1:a>b?1:0;
const PAGE=200;
const none=()=>({when:new Set(),type:new Set(),from:new Set(),score:new Set()}); // picks in one filter widen the list, different filters narrow it

let A={},S={},SC={a:{},s:{}},meta={};   // releases, songs, scores (a = releases, s = songs), facts about the last import
let ALIAS={};                           // id of a merged-away listing -> id of the row that stands for it
//%SORT%
let demo=false,realSC=null,kept='db';   // kept: 'db' or 'none' (this browser refused storage)
let covers=true,state={tab:'a',q:'',sort:'recent',ssort:'recent',...none(),shown:PAGE};

// ---------- storage: this browser's own database ----------
let dbP=null;
const openDB=()=>dbP=dbP||new Promise((ok,no)=>{
 const r=indexedDB.open('every-last-album',3);
 r.onupgradeneeded=()=>{for(const s of ['lib','scores','finds','ranks'])if(!r.result.objectStoreNames.contains(s))r.result.createObjectStore(s)};
 r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();dbP=null};ok(r.result)};
 r.onerror=()=>{dbP=null;no(r.error)};r.onblocked=()=>no(new Error('blocked'));
});
const tx=async(stores,mode,f)=>{const d=await openDB();return new Promise((ok,no)=>{const t=d.transaction(stores,mode),out=f(t);t.oncomplete=()=>ok(out&&'result' in out?out.result:undefined);t.onerror=t.onabort=()=>no(t.error||new Error('storage failed'))})};
const chan='BroadcastChannel' in window?new BroadcastChannel('every-last-album'):null;
const tell=m=>{if(chan)chan.postMessage(m)};
async function saveLib(){
 if(demo)return;
 try{await tx(['lib'],'readwrite',t=>{t.objectStore('lib').put({v:1,meta,rows:Object.values(A),songs:Object.values(S)},'main')});kept='db';tell('lib')}
 catch(e){console.warn(e);kept='none'}
}
// each score is its own record, so two open tabs can't overwrite each other's
async function putScores(list){
 if(demo||dry||!list.length)return;
 try{await tx(['scores'],'readwrite',t=>{const o=t.objectStore('scores');for(const [k,id,v] of list)v?o.put(v,k+':'+id):o.delete(k+':'+id)});tell('scores')}
 catch(e){console.warn(e);kept='none';say('This browser wouldn\'t save that score. Private windows often block saving.')}
}
const readAll=n=>tx([n],'readonly',t=>{const o=t.objectStore(n),k=o.getAllKeys(),v=o.getAll();return {get result(){return Object.fromEntries(k.result.map((x,i)=>[x,v.result[i]]))}}});
async function readScores(){
 const r={a:{},s:{}};
 const out=await readAll('scores');
 for(const k in out){const id=k.slice(2);if(r[k[0]])r[k[0]][k[0]==='a'?ALIAS[id]||id:id]=out[k]}
 return r;
}
// the site was first called Filed Under; bring over what it saved, once
const carryOver=()=>new Promise(ok=>{
 const q=indexedDB.open('filed-under',1);
 q.onupgradeneeded=()=>q.transaction.abort(); // nothing was ever saved under that name
 q.onerror=e=>{e.preventDefault();ok()};
 q.onsuccess=async()=>{
  const old=q.result;old.onversionchange=()=>old.close();
  try{
   const read=n=>new Promise((y,no)=>{const o=old.transaction(n).objectStore(n),k=o.getAllKeys(),v=o.getAll();v.onsuccess=()=>y(k.result.map((x,i)=>[x,v.result[i]]));v.onerror=()=>no(v.error)});
   const all={lib:await read('lib'),scores:await read('scores')},n=await tx(['lib','scores'],'readonly',t=>({result:[t.objectStore('lib').count(),t.objectStore('scores').count()]}));
   if(!n.some(c=>c.result))await tx(['lib','scores'],'readwrite',t=>{for(const s in all)for(const [k,v] of all[s])t.objectStore(s).put(v,k)});
   const c=localStorage.getItem('filed-under.covers');if(c){localStorage.setItem('every-last-album.covers',c);localStorage.removeItem('filed-under.covers')}
   old.close();indexedDB.deleteDatabase('filed-under');
  }catch(e){console.warn(e);old.close()}
  ok();
 };
});
async function load(){
 try{
  const d=await tx(['lib'],'readonly',t=>t.objectStore('lib').get('main'));
  if(d&&d.rows){demo=false;A={};S={};for(const r of d.rows)A[r.i]=r;for(const s of d.songs)S[s.i]=s;meta=d.meta||{};mapAlias()}
  F=await readAll('finds');
  const [ranks,now]=await readRanks();if(demo){realRK=ranks;realSes=now}else{RK=ranks;ses=now}
  const sc=await readScores();if(demo)realSC=sc;else SC=sc;
  if(d&&d.rows&&meta.fold!==2){foldDupes();joined_.of=null;countSongs();keepCodes(S);meta.fold=2;await saveLib()} // saved by an earlier version, which joined fewer
  return !!(d&&d.rows);
 }catch(e){console.warn(e);kept='none';return false}
}

// ---------- sample library: every artist, album and song here is invented ----------
// album, artist, year, tracks, songs liked, saved, how much it's liked, songs as [title, seconds, how much it's liked]
const SAMPLE=[
['Harbour of Paper Boats','The Glass Otters',2024,11,6,1,9,[['Tin Lighthouse',214,10],['Low Tide Telephone',251]]],
['Kettle Season','Marrow and Finch',2021,10,4,1,8,[['Steam on the Window',198,8]]],
['Night Tram to Nowhere Much','Velvet Tramline',1987,9,5,1,10,[['Last Stop, Lights On',305,9],['Conductor',242]]],
['Moth Hour','Oona Quillfeather',2019,12,3,0,7,[['Porch Bulb',187]]],
['Static in the Orchard','Juniper Staticfield',2023,6,3,0,8,[['Pear Tree Interference',226,9]]],
['Small Weather','Low Ceiling Social Club',2016,8,2,1,6,[['Drizzle, Mostly',263]]],
['Nine Kettles Live at the Laundromat','Nine Kettles',1996,13,2,0,0,[['Spin Cycle',344]]],
['Postcards I Never Mailed','Marrow and Finch',2025,1,1,0,0,[['Postcards I Never Mailed',201]]],
['Copper Garden','Tomasin Vale Quartet',1974,7,4,1,9,[['Verdigris Waltz',412,10],['Watering Can Blues',356]]],
['Dot Matrix Hymns','Choir of Broken Printers',2008,10,3,1,7,[['Paper Jam',178]]],
['Elevator to the Moss Floor','Velvet Tramline',1991,10,3,1,8,[['Going Down Green',287]]],
['Soft Machinery for Beginners','Wren Oddsocket',2020,5,2,0,7,[['Gear Lullaby',233]]],
['Blue Ladder','Oona Quillfeather',2022,11,5,1,9,[['Rung by Rung',209,9]]],
['Salt Year','The Glass Otters',2017,12,4,1,8,[['Brine',248]]],
['Two Spoons','Low Ceiling Social Club',2024,2,1,0,0,[['Two Spoons',192]]],
['The Mapmaker Is Asleep','Pilgrim Cassette',2003,14,2,0,6,[['Fold Lines',276]]],
['Bright Bruise Avenue','Juniper Staticfield',2026,10,7,1,10,[['Streetlight Peach',219,10],['Avenue Reprise',131]]],
['Ferns for Company','Wren Oddsocket',2018,9,1,0,5,[['Window Fern',240]]],
['Radio Free Pantry','Nine Kettles',1999,11,3,1,7,[['Tinned Peaches',202]]],
['Quiet Disaster Drill','Choir of Broken Printers',2012,4,2,0,6,[['Under the Desk',215]]],
['Long Division','Pilgrim Cassette',2005,12,2,0,0,[['Carry the One',259]]],
['Winter at the Roller Rink','Tomasin Vale Quartet',1979,8,3,1,8,[['Eight Wheels',331]]]];
function enterDemo(){
 demo=true;realSC=SC;realRK=RK;realSes=ses;RK=noRanks();ses=null;SC={a:{},s:{}};A={};S={};meta={};let so=0;const p=n=>String(n).padStart(2,'0');
 SAMPLE.forEach(([n,a,y,k,c,sv,,songs],i)=>{
  const id='sample'+i,pl=i%4===1;
  A[id]={i:id,n,a,y,k,c,q:pl?songs.length:0,pn:pl?['Sunday kitchen']:[],o:i+1,s:!!sv,rd:y+'-'+p(i*5%12+1)+'-'+p(i*7%27+2),ad:'2026-'+p(12-(i>>1))+'-'+(28-i)};
  songs.forEach(([t,d],j)=>{const t0=id+'t'+j;S[t0]={i:t0,n:t,a,al:id,an:n,d,b:0,o:++so,lk:1,q:0,ad:A[id].ad}});
 });
 // the sample's own ranking, with some left to rank
 const best=(k,L)=>{for(const [id,v] of L.filter(x=>x[1]===5||x[1]>8).sort((a,b)=>b[1]-a[1]))RK[k][v>8?'l':'f'].push(id)};
 best('a',SAMPLE.map((x,i)=>['sample'+i,x[6]]));best('s',SAMPLE.flatMap((x,i)=>x[7].map((y,j)=>['sample'+i+'t'+j,y[2]])));
}
function leaveDemo(){if(!demo)return;demo=false;A={};S={};SC=realSC||{a:{},s:{}};RK=realRK||noRanks();ses=realSes;realRK=realSes=null;rk.going=false;rk.done=null}

// ---------- the same release listed twice ----------
// Spotify often lists one release under two ids. Rows merge only on clear evidence; anything unsure stays separate.
const mapAlias=()=>{ALIAS={...meta.gone};for(const r of Object.values(A))for(const id of r.ids||[])if(id!==r.i)ALIAS[id]=r.i};
// whole title, so "X" never matches "X (Remix)" or "X (Deluxe)"
const plain=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/&/g,'and').replace(/[^\p{L}\p{N}]+/gu,' ').trim()||String(t||'').toLowerCase();
const mainArtist=a=>plain(String(a||'').split(', ')[0]);
const mainKey=(n,a)=>plain(n)+'|'+mainArtist(a);
const exact=d=>/^\d{4}-\d\d-\d\d$/.test(d||'')&&!d.endsWith('-01-01'); // January 1 usually stands in for an unknown day
function absorb(k,r){
 k.c=(k.c||0)+(r.c||0);k.q=(k.q||0)+(r.q||0);k.o=Math.min(k.o??1e9,r.o??1e9);
 for(const f of ['s','at','k','im','t','sa','z','za','zt','zk'])k[f]=k[f]||r[f];
 if(!(k.y>0)&&r.y>0)k.y=r.y;
 if(r.mt>(k.mt||0))k.mt=r.mt;
 if(r.pn)k.pn=[...new Set([...(k.pn||[]),...r.pn])];
 if(r.u)k.u=[...new Set([...(k.u||[]),...r.u])];
 if(r.ad&&(!k.ad||r.ad<k.ad))k.ad=r.ad;
 if(r.rd&&(!k.rd||(!exact(k.rd)&&exact(r.rd))||(exact(k.rd)===exact(r.rd)&&r.rd<k.rd))){k.rd=r.rd;k.y=+r.rd.slice(0,4)}
 k.ids=[...new Set([...(k.ids||[k.i]),...(r.ids||[r.i])])];k.g=false;
 if(SC.a[r.i]){const v=SC.a[r.i],ch=[['a',r.i,0]];if(!SC.a[k.i]){SC.a[k.i]=v;ch.push(['a',k.i,v])}delete SC.a[r.i];putScores(ch)}
}
// put listings that were merged in an earlier import under the row that stands for them
function applyAlias(rows,songs,back){
 for(const id of Object.keys(rows)){const to=ALIAS[id];if(!to)continue;const r=rows[id];delete rows[id];
  if(rows[to]){absorb(rows[to],r);continue}
  const o=A[to]||{};rows[to]={...r,i:to,ids:o.ids||back[to],k:r.k||o.k,at:r.at||o.at,u:r.u||o.u,mt:Math.max(r.mt||0,o.mt||0)||undefined};
 }
 for(const s of Object.values(songs))if(ALIAS[s.al])s.al=ALIAS[s.al];
}
const mineN=r=>(r.c||0)+(r.q||0);
// track titles compare without "(feat. X)", which one listing often adds and another doesn't
const noFeat=t=>plain(String(t||'').replace(/(\S)\s*[([](feat|ft|featuring|with)\b[^)\]]*[)\]]/gi,'$1').replace(/(\S)\s+(feat|ft)\.\s.*$/i,'$1'));
const shareCode=(a,b)=>!!(a.u&&b.u&&a.u.some(x=>b.u.includes(x)));
function foldDupes(){
 const G={},pos={};
 for(const r of Object.values(A))if(!noPage(r)){const k=noFeat(r.n)+'|'+mainArtist(r.a);(G[k]=G[k]||[]).push(r)}
 const groups=Object.values(G).filter(g=>g.length>1);
 for(const g of groups)for(const r of g)pos[r.i]=new Map();
 for(const t of Object.values(S))if(t.tn%1000&&pos[t.al])pos[t.al].set(t.tn,{t:noFeat(t.n),c:t.ic});
 const same=(a,b)=>{
  if(!(a.y>0&&b.y>0)||Math.abs(a.y-b.y)>1)return false;
  if(shareCode(a,b))return true; // the same barcode
  const kind=r=>fileType(r)||(r.g?'Single':''),ta=kind(a),tb=kind(b); // never a looked-up type here, so a lookup can't change what counts as a duplicate
  if(ta&&tb&&ta!==tb)return false;
  if(a.k&&b.k&&a.k!==b.k)return false;
  if((a.k&&b.mt>a.k)||(b.k&&a.mt>b.k))return false; // more tracks than the other one has
  let shared=false,alike=0,off=0,coded=true;const at=new Map([...pos[b.i]].map(([n,x])=>[x.t,n])),day=exact(a.rd)&&a.rd===b.rd;
  for(const [n,x] of pos[a.i]){
   const y=pos[b.i].get(n);
   if(y){const one=!!x.c&&x.c===y.c;if(!one)coded=false;if(one||x.t===y.t)alike++;else off++;if(n%1000>1)shared=true} // the same recording code outranks how a title is spelled
   else if(at.has(x.t))return false; // one song, two places
  }
  // one place, two songs: different editions. A stray spelling is let through when the day, the track count and nearly everything else agree
  if(off&&!(day&&a.k&&a.k===b.k&&alike>=8*off))return false;
  if(plain(a.n)!==plain(b.n)&&!(day&&alike&&coded))return false;
  return day||shared||!!(a.k&&b.k); // same day, a later track in common, or equal track counts
 };
 const moved={};
 for(const g of groups){
  g.sort((a,b)=>(b.s?1:0)-(a.s?1:0)||mineN(b)-mineN(a)||txt(a.rd||'~',b.rd||'~')||txt(a.i,b.i));
  const keep=[];
  for(const r of g){
   const k=keep.find(k=>same(k,r));
   if(!k){keep.push(r);continue}
   for(const [n,x] of pos[r.i])pos[k.i].set(n,x);
   absorb(k,r);moved[r.i]=k.i;delete A[r.i];
  }
 }
 for(const t of Object.values(S))if(moved[t.al])t.al=moved[t.al];
 mapAlias();
 // an album added by hand that a file now includes: the file's row takes over, with the score
 for(const z of Object.values(A))if(z.i.startsWith('z:')){const k=twin(z);if(k){absorb(k,z);delete A[z.i]}}
 mapAlias();
}

// ---------- the same song on several releases ----------
// S keeps every copy as the files gave it. tunes() joins the copies of one recording: the same recording code (ISRC), or, where a file gave
// no code, the same title at the same place of one release. The lists, the ranking and the counts use the joined ones.
let joined_={of:null,SG:{},SAL:{}};
function joinSongs(S,A,codes={}){
 const G=new Map(),code=new Map(),spot=new Map(),SG={},SAL={},add=(g,s)=>G.has(g)?G.get(g).push(s):G.set(g,[s]);
 const place=s=>s.tn%1000&&s.al?s.al+'|'+s.tn+'|'+noFeat(s.n):'',late=[];
 for(const s of Object.values(S)){
  if(!s.ic){late.push(s);continue}
  let g='c'+s.ic;const f=G.get(g);if(f&&mainArtist(f[0].a)!==mainArtist(s.a)&&noFeat(f[0].n)!==noFeat(s.n))g='i'+s.i; // a code that was given to two songs by mistake
  add(g,s);const p=place(s);if(p&&!spot.has(p))spot.set(p,g);
 }
 for(const s of late){const p=place(s),g=p&&spot.get(p)||'i'+s.i;if(p&&!spot.has(p))spot.set(p,g);add(g,s)}
 for(const [g,L] of G){
  let x=L[0];
  if(L.length>1){
   const rank=s=>{const r=A[s.al]||{};return [r.s?0:1,fileType(r)==='Compilation'?1:0,s.lk?0:1,r.rd||'~',s.i]},R=new Map(L.map(s=>[s,rank(s)]));
   L.sort((a,b)=>{const p=R.get(a),q=R.get(b);for(let i=0;i<5;i++)if(p[i]!==q[i])return p[i]<q[i]?-1:1;return 0});
   const b=L[0],pn=[...new Set(L.flatMap(s=>s.pn||[]))];
   x={...b,ids:L.map(s=>s.i),als:[...new Set(L.map(s=>s.al).filter(Boolean))],lk:L.some(s=>s.lk)?1:undefined,o:Math.min(...L.map(s=>s.o??1e9)),b:b.b||(L.find(s=>s.b)||{}).b||0,pn:pn.length?pn:undefined,q:pn.length,ad:L.reduce((d,s)=>first(d,s.ad),undefined)};
   for(const s of L)SAL[s.i]=x.i;
  }
  SG[x.i]=x;if(g[0]==='c')code.set(g.slice(1),x.i);
 }
 for(const id in codes)if(!S[id]&&code.has(codes[id]))SAL[id]=code.get(codes[id]); // a copy that has left, while another is still here
 return {SG,SAL};
}
function joinNow(){
 if(joined_.of===S)return joined_;
 joined_={of:S,...joinSongs(S,A,meta.codes)};
 // scores given by hand go with the joined song
 const ch=[];for(const id of Object.keys(SC.s)){const to=joined_.SAL[id];if(!to||to===id)continue;const v=SC.s[id];delete SC.s[id];ch.push(['s',id,0]);if(!SC.s[to]){SC.s[to]=v;ch.push(['s',to,v])}}
 if(ch.length&&!demo)putScores(ch);
 return joined_;
}
const tunes=()=>joinNow().SG,tuneId=id=>joinNow().SAL[id]||id;
// how many of the visitor's songs each release has, counting a song that sits in it twice once
function countSongs(){
 const n={};
 for(const s of Object.values(S)){if(!A[s.al])continue;const c=n[s.al]=n[s.al]||{l:new Set(),q:new Set()},id=tuneId(s.i);if(s.lk)c.l.add(id);for(const p of s.pn||[])c.q.add(id+' '+p)}
 for(const r of Object.values(A)){const c=n[r.i];r.c=c?c.l.size:0;r.q=c?c.q.size:0}
}
// codes of songs that have a place, a score or a twin, for when one copy leaves and another stays
function keepCodes(old){
 const codes={...meta.codes},SL=joinNow().SAL,want=new Set([...Object.keys(SC.s),...TK.flatMap(t=>RK.s[t]),...(RK.s.u||[]),...Object.keys(SL)]);
 for(const id of want){const c=(S[id]||old[id]||{}).ic;if(c)codes[id]=c}
 meta.codes=codes;
}

// ---------- reading files ----------
// Exportify writes liked.csv, saved_albums.csv and one CSV per playlist, usually in a zip.
// Its headers follow the visitor's language but the column order doesn't change, so unknown headers go by position.
const TCOL=['Track URI','Track Name','Artist URI(s)','Artist Name(s)','Album URI','Album Name','Album Artist URI(s)','Album Artist Name(s)','Album Release Date','Album Image URL','Disc Number','Track Number','Track Duration (ms)','Track Preview URL','Explicit','Popularity','ISRC','Added By','Added At'];
const SCOL=['Album URI','Album Name','Album Artist URI(s)','Album Artist Name(s)','Album Type','Album Release Date','Total Tracks','Label','UPC','Popularity','Album Image URL','Added At'];
const OCOL=['Kind','Score','Name','Artist','Album','Year','ID'];
function parseCSV(t){
 const rows=[];let row=[],f='',q=false;
 for(let i=t.charCodeAt(0)===0xFEFF?1:0;i<t.length;i++){const c=t[i];
  if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
  else if(c==='"')q=true;
  else if(c===','){row.push(f);f=''}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(f);f='';if(row.length>1||row[0])rows.push(row);row=[]}
  else f+=c;
 }
 const open=q;if(f||row.length){row.push(f);rows.push(row)}
 let h=(rows.shift()||[]).map(x=>x.trim());const first=(rows.find(r=>r[0])||[])[0]||'';
 if(!h.includes('Album URI')&&h.length>=12&&/^spotify:/.test(first)){const C=/^spotify:album:/.test(first)?SCOL:TCOL;h=C.concat(h.slice(C.length))}
 const kind=h[0]==='Album URI'?'saved':h.includes('Track URI')&&h.includes('Album URI')?'tracks':OCOL.every(x=>h.includes(x))?'scores':'';
 const last=rows[rows.length-1]; // a download that broke off ends inside a quote or partway through a row
 return {kind,cut:open||!!last&&last.length<h.length,rows:kind?rows.map(r=>Object.fromEntries(h.map((k,j)=>[k,r[j]??'']))):[]};
}
// a small zip reader, so the page needs no outside code
async function unzip(file){
 const bad=()=>new Error(file.name+' didn\'t open as a zip file. Download it again, or unzip it yourself and add the CSV files inside.');
 const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer),out=[];
 let e=b.length-22;while(e>=0&&e>b.length-65558&&v.getUint32(e,true)!==0x06054b50)e--;
 if(e<0||v.getUint32(e,true)!==0x06054b50)throw bad();
 let n=v.getUint16(e+10,true),p=v.getUint32(e+16,true),total=0;
 if(n===0xffff||p===0xffffffff)throw new Error(file.name+' is too big for this page to open. Unzip it yourself and add the CSV files inside.');
 try{
  while(n--){
   if(v.getUint32(p,true)!==0x02014b50)throw 0;
   const flag=v.getUint16(p+8,true),how=v.getUint16(p+10,true),cs=v.getUint32(p+20,true),us=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),at=v.getUint32(p+42,true);
   const name=new TextDecoder().decode(b.subarray(p+46,p+46+nl));
   p+=46+nl+v.getUint16(p+30,true)+v.getUint16(p+32,true);
   if(!/\.(csv|json)$/i.test(name)||/(^|\/)(__MACOSX\/|\._)/.test(name))continue;
   if(flag&1)throw new Error(file.name+' is locked with a password. Unzip it yourself and add the CSV files inside.');
   if((total+=us)>6e8)throw new Error(file.name+' is too big for this page to open.');
   if(v.getUint32(at,true)!==0x04034b50)throw 0;
   const s=at+30+v.getUint16(at+26,true)+v.getUint16(at+28,true),d=b.subarray(s,s+cs);
   if(how!==0&&how!==8)throw 0;
   if(how===8&&!('DecompressionStream' in window))throw new Error('This browser is too old to open that zip. Unzip it yourself and add the CSV files inside.');
   const text=how===0?new TextDecoder().decode(d):await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
   out.push({name:name.split('/').pop(),text,zip:true});
  }
 }catch(x){throw x instanceof Error&&x.message.startsWith(file.name+' is')||x instanceof Error&&x.message.startsWith('This browser')?x:bad()}
 return out;
}
const isrc=x=>{const c=String(x||'').toUpperCase().replace(/[^A-Z0-9]/g,'');return /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(c)?c:undefined},upc=x=>{const c=String(x||'').replace(/\D/g,'').replace(/^0+/,'');return c.length>7&&c.length<15?c:undefined};
const uid=(u,kind)=>(String(u||'').match(new RegExp('^spotify:'+kind+':([A-Za-z0-9]+)$'))||[])[1];
const names=x=>String(x||'').replace(/\\,/g,',');
const listName=n=>n.replace(/\.csv$/i,'').replace(/ ?\(\d+\)$/,'').replace(/_+/g,' ').trim().replace(/^./u,c=>c.toUpperCase())||'Playlist';
const adder=t=>String(t['Added By']||'').replace(/^spotify:user:/,'').trim();
// sort what was chosen into liked songs, saved albums, playlists, scores and listening history
async function readFiles(files,had=new Set(),off=[]){
 const got={backup:null,cut:[],liked:null,saved:null,lists:[],scores:[],hist:null,empty:[],other:[]};
 const groups=[[]]; // files chosen loose belong together, like the ones inside a zip
 for(const f of files){
  if(/\.(csv|json)$/i.test(f.name))groups[0].push({name:f.name,text:await f.text()});
  else if(/\.zip$/i.test(f.name)||/zip/.test(f.type))groups.push(await unzip(f));
  else got.other.push(f.name);
 }
 for(const parts of groups){
  let hasLib=false;const lists=[];
  for(const x of parts){
   if(/\.json$/i.test(x.name)){let j=null;try{j=JSON.parse(x.text)}catch(e){if(/every-last-album-backup/i.test(x.name))throw new Error('This backup is incomplete or damaged, so nothing was changed. Try another copy of it.')}const fr=readFriend(j);if(fr){got.friend=fr;continue}const bk=readBackup(j);if(bk){got.backup=bk;continue}if(!readHistory(j,got))if(!x.zip)got.other.push(x.name);continue}
   const c=parseCSV(x.text);x.text='';if(c.kind&&c.cut)got.cut.push(x.name);
   const likedName=x.zip?/^liked(_songs)?\.csv$/i:/^liked(_songs)?( ?\(\d+\))?\.csv$/i;
   if(c.kind==='saved'||/^saved_albums/i.test(x.name)&&!c.rows.length){got.saved=c;hasLib=true}
   else if(c.kind==='scores')got.scores.push(...c.rows);
   else if(c.kind==='tracks'){
    if(likedName.test(x.name)&&!c.rows.some(adder)){got.liked=c;hasLib=true}
    else if(c.rows.some(t=>uid(t['Track URI'],'track')))lists.push({name:listName(x.name),file:x.name,rows:c.rows,loose:!x.zip});
    else if(had.has(listName(x.name)))lists.push({name:listName(x.name),file:x.name,rows:[],loose:!x.zip}); // emptied since last time
    else got.empty.push(listName(x.name));
   }else if(!x.zip)got.other.push(x.name);
  }
  for(const l of lists){l.whole=hasLib;got.lists.push(l)}
 }
 // the same playlist can be in both zips
 const seen={};
 got.lists=got.lists.filter(l=>{const k=l.name+'|'+l.rows.map(t=>t['Track URI']).join();if(seen[k]){seen[k].whole=seen[k].whole&&l.whole;return false}return seen[k]=l});
 // Whose are they? In a full export the visitor is whoever added songs to the most playlists. Spotify's own have no name there.
 // two playlists can share a name: the second becomes "Name (2)"
 const taken=new Set();for(const l of [...got.lists].sort((a,b)=>a.file.length-b.file.length)){let n=l.name;for(let k=2;taken.has(n);k++)n=l.name+' ('+k+')';taken.add(l.name=n)}
 const w={};for(const l of got.lists){l.by=new Set(l.rows.map(adder).filter(Boolean));for(const u of l.by)w[u]=(w[u]||0)+1}
 const me=Object.keys(w).sort((a,b)=>w[b]-w[a])[0];
 for(const l of got.lists)l.on=had.has(l.name)||!off.includes(l.name)&&(l.whole?l.by.has(me):l.by.size>0||l.loose&&got.lists.length===1);
 got.lists.sort((a,b)=>b.on-a.on||a.name.localeCompare(b.name));
 return got;
}
function readHistory(j,got){
 if(!Array.isArray(j)||!j.some(x=>x&&x.ts&&'master_metadata_album_album_name' in x))return false;
 const H=got.hist=got.hist||{plays:0,by:{}};
 for(const x of j){
  const al=x.master_metadata_album_album_name,ar=x.master_metadata_album_artist_name;
  if(!al||!x.ts)continue;
  const g=H.by[mainKey(al,ar)]||(H.by[mainKey(al,ar)]={n:al,a:ar||'',p:0,l:''});
  if((x.ms_played||0)>=30000){g.p++;H.plays++}
  const d=String(x.ts).slice(0,10);if(d>g.l)g.l=d;
 }
 return true;
}

// ---------- building the library ----------
const loose=s=>String(s||'').toLowerCase().replace(/\s*[-–(\[].*(version|remaster|feat|edit|mix|single).*$/i,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const guess=()=>{for(const r of Object.values(A))r.g=!r.k&&r.c===1&&!r.q&&!r.s&&loose(r.n)===loose(r.t)};
// part: which parts these files speak for: liked and saved (true or false), lists (a Set of playlist names). Everything else stays as it is.
function build(likedF,savedF,lists,part){
 const S0=S,NA={},NS={},BACK={},was=ALIAS;for(const id in was)(BACK[was[id]]=BACK[was[id]]||[was[id]]).push(id);
 const album=(id,t)=>{
  const o=A[id]||{};
  const r=NA[id]||(NA[id]={i:id,n:names(t['Album Name'])||o.n||'',a:names(t['Album Artist Name(s)']||t['Artist Name(s)'])||o.a||'',c:0,q:0,o:1e9,y:o.y,k:o.k,mt:o.mt,ids:o.ids||BACK[id],at:o.at,p:o.p,l:o.l,u:o.u});
  const d=t['Album Release Date'];if(/^\d{4}/.test(d||'')&&+d.slice(0,4)>1800){r.rd=d.slice(0,10);r.y=+d.slice(0,4)}
  const im=(String(t['Album Image URL']||'').match(/^https:\/\/i\.scdn\.co\/image\/(\w+)$/)||[])[1];if(im)r.im=im;
  const n=Number(t['Track Number'])||0;if(n>(r.mt||0))r.mt=n; // highest track number seen
  return r;
 };
 const addedAt=t=>{const at=String(t['Added At']||'').slice(0,10);return /^20\d\d-\d\d-\d\d$/.test(at)?at:undefined};
 const track=(t,idx,list)=>{
  const tid=uid(t['Track URI'],'track'),aid=uid(t['Album URI'],'album');if(!tid)return;
  const o=S[tid]||{},s=NS[tid]||(NS[tid]={i:tid,n:t['Track Name']||o.n||'',a:names(t['Artist Name(s)'])||o.a||'',al:aid||'',an:names(t['Album Name']),d:Math.round(Number(t['Track Duration (ms)']||0)/1000)||o.d||0,b:Math.round(Number(t.Tempo||0))||o.b||0,o:1e9,q:0,tn:(Number(t['Disc Number'])||1)*1000+(Number(t['Track Number'])||0)});
  s.ic=isrc(t.ISRC)||s.ic||o.ic;
  if(list==null){s.lk=1;if(s.o===1e9)s.o=idx}else{s.pn=s.pn||[];if(!s.pn.includes(list))s.pn.push(list)}
  s.ad=first(s.ad,addedAt(t));if(aid)album(aid,t);
 };
 if(likedF)likedF.rows.forEach((t,j)=>track(t,j+1,null));
 for(const L of lists)L.rows.forEach((t,j)=>track(t,j+1,L.name));
 if(savedF)for(const t of savedF.rows){
  const id=uid(t['Album URI'],'album');if(!id)continue;
  const r=album(id,t);r.s=true;r.at=String(t['Album Type']||'').toLowerCase()||r.at;r.k=Number(t['Total Tracks'])||r.k;const c=upc(t.UPC);if(c&&!(r.u||[]).includes(c))r.u=[...(r.u||[]),c];r.sa=first(r.sa,addedAt(t));
 }
 applyAlias(NA,NS,BACK);
 // what these files don't speak for stays, and so does whatever was added by hand
 for(const [old,now] of [[A,NA],[S,NS]])for(const id in old){
  const o=old[id],c=!part.liked&&(o.c||o.lk),s=!part.saved&&o.s,pn=(o.pn||[]).filter(n=>!part.lists.has(n));
  if(!c&&!s&&!pn.length&&!o.h&&!o.z)continue;
  const r=now[id]||(now[id]={...o,c:0,q:0,o:1e9,s:false,lk:undefined,pn:undefined,ad:undefined,sa:undefined});
  if(o.lk&&c){r.lk=1;r.o=o.o}
  if(s){r.s=true;r.sa=first(r.sa,o.sa||o.ad)}
  if(pn.length)r.pn=[...new Set([...pn,...(r.pn||[])])];
  if(old===S)r.ad=first(r.ad,o.ad);
  for(const f of ['z','za','zt','zk'])if(o[f])r[f]=o[f];
  if(!r.im&&o.im)r.im=o.im;
 }
 // each release's own numbers come from its songs
 for(const r of Object.values(NA)){r.c=r.q=0;r.o=1e9;r.pn=undefined;r.ad=first(r.sa,r.za)}
 for(const s of Object.values(NS)){
  s.q=(s.pn||[]).length;const r=NA[s.al];if(!r)continue;
  if(s.lk){r.c++;if(s.o<r.o){r.o=s.o;r.t=s.n}}
  if(s.q){r.q+=s.q;r.pn=[...new Set([...(r.pn||[]),...s.pn])]}
  r.t=r.t||s.n;r.ad=first(r.ad,s.ad);
 }
 A=NA;S=NS;guess();foldDupes();
 // remember which listings were merged even after they leave, so a score is still there when they come back
 const here=new Set(Object.values(A).flatMap(r=>r.ids||[r.i])),gone={};for(const id in was)if(!here.has(id))gone[id]=was[id];
 meta.gone=gone;mapAlias();meta.lists=listNames().size;countSongs();keepCodes(S0);meta.fold=2;
}
const first=(a,b)=>!a?b:!b?a:a<b?a:b;
const listNames=()=>new Set(Object.values(S).flatMap(s=>s.pn||[]));
function addHistory(H){
 const at={};for(const r of Object.values(A))if(!r.h&&(!at[mainKey(r.n,r.a)]||mineN(r)>mineN(at[mainKey(r.n,r.a)])))at[mainKey(r.n,r.a)]=r;
 if(H){for(const r of Object.values(A)){if(r.h)delete A[r.i];else{delete r.p;delete r.l}}
  for(const k in H.by){const g=H.by[k];if(at[k]){at[k].p=g.p;at[k].l=g.l}else if(g.p)A['h:'+k]={i:'h:'+k,n:g.n,a:g.a,c:0,q:0,o:1e9,h:1,p:g.p,l:g.l}}}
 // an album known only from history that these files now include
 else for(const r of Object.values(A))if(r.h){const x=at[mainKey(r.n,r.a)];if(x){x.p=r.p;x.l=r.l;if(SC.a[r.i]&&!SC.a[x.i]){SC.a[x.i]=SC.a[r.i];putScores([['a',x.i,SC.a[r.i]],['a',r.i,0]])}delete SC.a[r.i];delete A[r.i]}}
}
function addScores(rows){
 const to=demo?realSC:SC,ch=[];
 for(const t of rows){
  const v=Number(t.Score),al=uid(t.ID,'album'),tr=uid(t.ID,'track'),h=/^h:/.test(t.ID)?t.ID:'';
  if(!(Number.isInteger(v)&&v>=1&&v<=10)||!(al||tr||h))continue;
  const k=tr?'s':'a',id=tr?demo?tr:tuneId(tr):h||ALIAS[al]||al;to[k][id]=v;ch.push([k,id,v]);
 }
 return ch;
}

// ---------- what an update would change ----------
let dry=false; // true while an update is only being tried out, so nothing is saved
const snap=()=>({liked:new Set(Object.values(S).filter(s=>s.lk).map(s=>s.i)),saved:Object.values(A).filter(r=>r.s),rel:Object.values(A).filter(r=>!r.h),
 lists:Object.values(S).reduce((m,s)=>{for(const n of s.pn||[])m.has(n)?m.get(n).add(s.i):m.set(n,new Set([s.i]));return m},new Map())});
const setDiff=(a,b)=>{let add=0,cut=0;for(const x of b)if(!a.has(x))add++;for(const x of a)if(!b.has(x))cut++;return {add,cut,was:a.size,now:b.size}};
// releases count as the same when any of their merged listings match
const relDiff=(a,b)=>{const ids=L=>new Set(L.flatMap(r=>r.ids||[r.i])),A0=ids(a),B0=ids(b),out=(L,X)=>L.filter(r=>!(r.ids||[r.i]).some(i=>X.has(i)));const add=out(b,A0),cut=out(a,B0);return {add:add.length,cut:cut.length,was:a.length,now:b.length,joins:add,leaves:cut}};
function tryOut(g,lists,drop){
 const was=[A,S,SC,ALIAS,meta];SC={a:{...SC.a},s:{...SC.s}};meta={...meta};dry=true;
 try{const a=snap();build(g.liked,g.saved,lists,partOf(g,drop));return changes(a,snap())}finally{dry=false;[A,S,SC,ALIAS,meta]=was}
}
const partOf=(g,drop)=>({liked:!!g.liked,saved:!!g.saved,lists:new Set([...g.lists.map(l=>l.name),...drop])});
function changes(a,b){
 const L=[];for(const n of new Set([...a.lists.keys(),...b.lists.keys()]))L.push({n,isNew:!a.lists.has(n),out:!b.lists.has(n),...setDiff(a.lists.get(n)||new Set(),b.lists.get(n)||new Set())});
 return {liked:setDiff(a.liked,b.liked),saved:relDiff(a.saved,b.saved),rel:relDiff(a.rel,b.rel),lists:L};
}
const plusMinus=d=>[d.add&&num(d.add)+' new',d.cut&&num(d.cut)+' removed'].filter(Boolean).join(', ')||'no change';
const shrunk=d=>d.cut>=10&&d.now<d.was*.8; // far smaller than last time
const some=(L,n=5)=>L.slice(0,n).map(r=>esc(r.n)+(r.a?' by '+esc(r.a.split(', ')[0]):'')).join('; ')+(L.length>n?'; and '+num(L.length-n)+' more':'');
function chosen(g){
 const lists=g.lists.filter((l,j)=>{const c=document.querySelector('[data-l="'+j+'"]');return c&&c.checked}),d=$('dropOld');
 return {lists,drop:d&&d.checked?g.absent:[]};
}
function preview(){
 const g=pending,box=$('diff');if(!g||!box)return;
 const {lists,drop}=chosen(g),c=tryOut(g,lists,drop),li=[],warn=[];
 if(g.liked){li.push('<b>Liked songs:</b> '+plusMinus(c.liked));if(shrunk(c.liked))warn.push('This file has '+many(c.liked.now,'liked song')+', and you had '+num(c.liked.was)+'.')}
 if(g.saved){li.push('<b>Saved albums:</b> '+plusMinus(c.saved));if(shrunk(c.saved))warn.push('This file has '+many(c.saved.now,'saved album')+', and you had '+num(c.saved.was)+'.')}
 const ch=c.lists.filter(l=>l.add||l.cut),quiet=g.lists.length-ch.filter(l=>g.lists.some(x=>x.name===l.n)).length;
 for(const l of ch.slice(0,12))li.push('<b>'+esc(l.n)+':</b> '+(l.isNew?'new playlist, '+many(l.now,'song'):l.out?'taken out, '+many(l.was,'song'):plusMinus(l)));
 if(ch.length>12)li.push(many(ch.length-12,'more playlist')+' '+(ch.length===13?'changes':'change'));
 for(const l of ch)if(!l.out&&shrunk(l))warn.push(esc(l.n)+' has '+many(l.now,'song')+' in this file, and you had '+num(l.was)+'.');
 if(ch.length&&quiet>0||g.lists.length&&!ch.length)li.push(ch.length?many(quiet,'other playlist')+' in '+(g.lists.length===1?'this file':'these files'):'<b>'+many(g.lists.length,'playlist')+':</b> no change');
 if(ch.length&&quiet>0)li[li.length-1]+=quiet===1?' stays the same':' stay the same';
 const r=c.rel;
 box.innerHTML='<h3>What will change</h3><ul>'+li.map(x=>'<li>'+x+'</li>').join('')+'</ul>'+
  (r.add?'<p><b>'+many(r.add,'release joins','releases join')+' your library:</b> '+some(r.joins)+'.</p>':'')+(r.cut?'<p><b>'+many(r.cut,'release leaves','releases leave')+':</b> '+some(r.leaves)+'.</p>':'')+(!r.add&&!r.cut?'<p>No releases join or leave.</p>':'')+
  (warn.length||g.cut.length?'<p class="warn"><b>Check this first.</b> '+(g.cut.length?esc(g.cut.join(' and '))+(g.cut.length===1?' stops':' stop')+' in the middle of a line, so part of it is probably missing. ':'')+warn.slice(0,4).join(' ')+(warn.length?' If you didn\'t remove that many yourself, the export probably stopped early, so export it again.':'')+'</p>':'')+
  '<p class="small">Everything these files don\'t cover stays. So do your scores and the types already found, even for a release that leaves and comes back.</p>';
 $('go').textContent=warn.length||g.cut.length?'Update anyway':'Update my library';
}
// "What's in here": each part, its size and when it was last updated
function ages(){
 if(demo)return;
 const at=meta.at||{},d=x=>x?new Date(x):null,say=x=>{x=d(x||meta.updated);return x&&!isNaN(x)?x.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'}):''};
 const s=snap(),row=(n,c,x)=>'<li><span>'+n+'</span><span>'+c+'</span><span>'+(x?'updated '+x:'')+'</span></li>',rows=[];
 if(s.liked.size)rows.push(row('Liked songs',num(s.liked.size),say(at.liked)));
 if(s.saved.length)rows.push(row('Saved albums',num(s.saved.length),say(at.saved)));
 const L=[...s.lists].sort((a,b)=>coll.compare(a[0],b[0])),when=Object.fromEntries((at.lists||[]).map(([n,x])=>['l:'+n,x]));
 const by=s.rel.filter(r=>r.z).length;if(by)rows.push(row('Added by name',num(by),''));
 if(Object.values(A).some(r=>r.p))rows.push(row('Listening history',many(Object.values(A).filter(r=>r.p).length,'release'),say(at.hist)));
 $('ages').innerHTML='<ul class="ages">'+rows.join('')+'</ul>'+(L.length?'<details><summary>'+many(L.length,'playlist')+'</summary><ul class="ages">'+L.map(([n,x])=>row(esc(n),many(x.size,'song'),say(when['l:'+n]))).join('')+'</ul></details>':'');
}

// ---------- the add-files panel ----------
let pending=null;
const say=t=>{$('msg').textContent=t;$('msg').classList.toggle('hide',!t)};
function panel(open){if(open){handPanel(false);rankPanel(false);funPanel('');ages()}$('howNew').classList.toggle('hide',!demo);$('howMore').classList.toggle('hide',demo);$('panelH').textContent=demo?'Put your own library in here':'Update your library';$('panel').classList.toggle('hide',!open);$('addBtn').setAttribute('aria-expanded',open);$('addBtn').textContent=demo?'Add your files':open?'Close':'Update my library'}
function review(html,focus=true){const r=$('review');r.innerHTML=html;r.classList.toggle('hide',!html);if(html&&focus){r.focus({preventScroll:true});r.scrollIntoView({block:'nearest'})}}
async function take(files){
 files=[...files].filter(f=>!/^\._|^\.DS_Store$/.test(f.name));if(!files.length)return;
 say('');panel(true);pending=null;review('<p>Reading your files…</p>');await new Promise(r=>setTimeout(r,30));
 try{
  const had=demo?new Set():listNames(),g=await readFiles(files,had,meta.off||[]),items=[];
  if(g.friend){if(demo)throw new Error('That\'s a friend\'s ranking. Add your own library first, and then you can compare.');review('');$('files').value='';panel(false);showFriend(g.friend);return}
  if(g.backup){pending=g;reviewBackup(g.backup,g.other);return}
  if(g.liked)items.push(many(g.liked.rows.length,'liked song'));
  if(g.saved)items.push(many(g.saved.rows.length,'saved album'));
  if(g.scores.length)items.push(many(g.scores.length,'score'));
  if(g.hist)items.push(many(g.hist.plays,'play')+' from your listening history');
  if(!items.length&&!g.lists.length)throw new Error(g.empty.length?'The playlists in there have no Spotify songs in them, so there\'s nothing to add.':'Nothing in there looks like an Exportify file or a backup from this page. Add the zip from Exportify as it downloaded, or one of the CSV files it makes.');
  const lib=g.liked||g.saved||g.lists.length,names=new Set(g.lists.map(l=>l.name));
  g.absent=g.lists.length>1?[...had].filter(n=>!names.has(n)).sort(coll.compare):[];pending=g;
  let h='<h3>In '+(files.length===1?'this file':'these files')+'</h3>';
  if(items.length)h+='<ul>'+items.map(x=>'<li>'+x+'</li>').join('')+'</ul>';
  if(g.lists.length)h+='<fieldset><legend>'+many(g.lists.length,'playlist')+(g.lists.every(l=>l.on)?'':demo?', with the ones that look like yours ticked':', with the ones you have here and any new ones of yours ticked')+'</legend>'+(g.lists.length>1?'<div class="links"><button type="button" data-all="1">Tick all</button><button type="button" data-all="">Untick all</button></div>':'')+'<div class="lists">'+g.lists.map((l,j)=>'<label><input type="checkbox" data-l="'+j+'"'+(l.on?' checked':'')+'><span>'+esc(l.name)+' <small>'+num(l.rows.length)+'</small></span></label>').join('')+'</div></fieldset>';
  if(g.absent.length)h+='<label class="check"><input type="checkbox" id="dropOld"'+(g.lists.some(l=>l.whole)?' checked':'')+'><span>Take out '+(g.absent.length===1?'the playlist':'the '+g.absent.length+' playlists')+' you have here that '+(g.absent.length===1?'isn\'t':'aren\'t')+' in these files: '+esc(g.absent.slice(0,6).join(', '))+(g.absent.length>6?' and '+(g.absent.length-6)+' more':'')+'</span></label>';
  if(!g.liked&&lib&&demo)h+='<p class="small">There\'s no Liked Songs file in there. Export All includes it.</p>';
  if(demo&&g.cut.length)h+='<p class="warn"><b>Check this first.</b> '+esc(g.cut.join(' and '))+(g.cut.length===1?' stops':' stop')+' in the middle of a line, so part of it is probably missing. Export it again if you can.</p>';
  if(g.empty.length)h+='<p class="small">Skipped, with no Spotify songs in '+(g.empty.length===1?'it':'them')+': '+esc(g.empty.join(', '))+'.</p>';
  if(g.other.length)h+='<p class="small">Not used: '+esc(g.other.join(', '))+'.</p>';
  if(!demo&&lib)h+='<div id="diff" class="diff" aria-live="polite"></div>';
  h+='<div class="acts"><button type="button" class="solid" id="go">'+(lib?demo?'Build my library':'Update my library':'Add '+(g.scores.length&&!g.hist?'my scores':'these'))+'</button><button type="button" id="no">Cancel</button></div>';
  review(h);preview();const box=$('review');box.scrollIntoView({block:box.offsetHeight>innerHeight*.8?'start':'nearest'});
 }catch(e){console.warn(e);review('<p>'+esc(e&&e.message||'Those files couldn\'t be read.')+'</p>')}
}
async function commit(){
 const g=pending;if(!g)return;
 const {lists,drop}=g.backup?{}:chosen(g),lib=!g.backup&&(g.liked||g.saved||lists.length);
 if(!g.backup&&!lib&&!g.hist&&!g.scores.length&&(demo||!g.lists.length)){say('Tick at least one playlist first.');return}
 pending=null;$('go').disabled=true;$('go').textContent='Working…';await new Promise(r=>setTimeout(r,30));
 const was=[A,S,SC,ALIAS,meta,demo,F,RK,ses];
 try{
  const done=[],now=new Date().toISOString();let news='';
  if(g.backup){await commitBackup(g.backup);done.push(many(Object.values(A).length,'release'),many(scoreCount(SC),'score'))}
  else{
   if(lib||g.hist||g.lists.length){
    const fresh=demo;leaveDemo();const a=snap();meta={...meta};
    build(g.liked,g.saved,lists,partOf(g,drop));
    addHistory(g.hist);
    if(g.liked)done.push(many(g.liked.rows.length,'liked song'));if(g.saved)done.push(many(g.saved.rows.length,'saved album'));if(lists.length)done.push(many(lists.length,'playlist'));if(g.hist)done.push(many(g.hist.plays,'play'));
    if(!fresh&&(lib||g.lists.length)){const r=changes(a,snap()).rel;news=r.add||r.cut?' '+(r.add?many(r.add,'release')+' joined':'')+(r.add&&r.cut?' and ':'')+(r.cut?many(r.cut,'release')+' left':'')+'.':' No releases joined or left.'}
    const here=listNames(),at=meta.at||{},L=new Map((at.lists||[]).filter(([n])=>here.has(n)));if(!at.lists&&meta.updated)for(const n of here)L.set(n,meta.updated);for(const l of lists)L.set(l.name,now);
    meta.at={liked:g.liked?now:at.liked||meta.updated,saved:g.saved?now:at.saved||meta.updated,hist:g.hist?now:at.hist,lists:[...L]};
    const on=new Set(lists.map(l=>l.name));meta.off=[...new Set([...(meta.off||[]),...g.lists.map(l=>l.name)])].filter(n=>!on.has(n));
    meta.updated=now;state={...state,q:'',...none(),shown:PAGE,sort:g.hist&&!lib?'plays':state.sort};
    if(!Object.values(A).some(r=>r.c)&&state.sort==='recent')state.sort=state.ssort='addedDesc';
   }
   const ch=addScores(g.scores);if(ch.length)done.push(many(ch.length,'score'));
   await saveLib();await putScores(ch);
  }
  if(kept==='db'&&navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
  review('');$('files').value='';panel(demo);render();
  say((g.backup?'Your library is back: ':news?'Updated from ':'Added ')+(done.join(', ').replace(/, ([^,]*)$/,' and $1')||'your files')+'.'+news+(demo?' They\'ll show up once your library is in here too.':'')+(kept==='none'?' This browser wouldn\'t save them, so they\'ll be gone when you close the page. Private windows often block saving.':''));
  if(!demo)scrollTo({top:0});
 }catch(e){console.warn(e);[A,S,SC,ALIAS,meta,demo,F,RK,ses]=was;review('<p>Something in those files stopped the page from building your list. Nothing was changed. Reload the page and try the file as it downloaded.</p>')}
}
// everything in a dropped folder, too
async function dropped(dt){
 const out=[],es=[...dt.items||[]].map(i=>i.webkitGetAsEntry&&i.webkitGetAsEntry()).filter(Boolean);
 if(!es.length)return [...dt.files];
 const walk=async(e,deep)=>{
  if(e.isFile){out.push(await new Promise((ok,no)=>e.file(ok,no)));return}
  if(deep>3)return;const rd=e.createReader();
  for(;;){const b=await new Promise((ok,no)=>rd.readEntries(ok,no));if(!b.length)break;for(const x of b)await walk(x,deep+1)}
 };
 for(const e of es)await walk(e,0);
 return out;
}

// ---------- one backup file with everything: library, scores, looked-up types and dates, albums added by hand ----------
const MARK='every-last-album-backup';
const two=n=>String(n).padStart(2,'0');
function saveBackup(){
 const d=new Date();download(MARK+'-'+d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate())+'.json',JSON.stringify({what:MARK,v:1,made:d.toISOString(),meta,rows:Object.values(A),songs:Object.values(S),scores:SC,finds:F,ranks:{a:RK.a,s:RK.s,now:ses}}),'application/json');
}
// A backup is a file like any other, so nothing in it is trusted: only known fields of the right kind get through.
const ID=/^[A-Za-z0-9]{1,40}$/,RID=x=>typeof x==='string'&&(ID.test(x)||/^z:\d{1,15}$/.test(x)||/^h:[^]{1,800}$/.test(x));
const KIND={ic:x=>isrc(x),u:x=>{const L=(Array.isArray(x)?x:[]).map(upc).filter(Boolean).slice(0,20);return L.length?L:undefined},s:x=>typeof x==='string'?x.slice(0,600):undefined,n:x=>typeof x==='number'&&isFinite(x)&&x>=0?x:undefined,b:x=>x?1:undefined,
 d:x=>/^\d{4}(-\d\d){0,2}$/.test(x)?x:undefined,t:x=>['Album','EP','Single','Compilation'].includes(x)?x:undefined,at:x=>['album','single','compilation'].includes(x)?x:undefined,
 im:x=>/^\w{1,80}$/.test(x)||/^dz:[0-9a-f]{32}$/.test(x)?x:undefined,l:x=>Array.isArray(x)&&x.length?x.filter(y=>typeof y==='string').slice(0,2000).map(y=>y.slice(0,600)):undefined,
 when:x=>typeof x==='string'&&x.length<40&&!isNaN(new Date(x))?x:undefined};
const ROW={n:'s',a:'s',t:'s',rd:'d',ad:'d',sa:'d',za:'d',l:'d',y:'n',k:'n',mt:'n',c:'n',q:'n',o:'n',p:'n',zk:'n',u:'u',s:'b',g:'b',h:'b',z:'b',at:'at',zt:'t',im:'im',pn:'l'};
const SONG={n:'s',a:'s',al:'s',an:'s',ad:'d',d:'n',b:'n',o:'n',q:'n',tn:'n',lk:'b',pn:'l',ic:'ic'};
const FIND={t:'t',k:'n',d:'d'};
const pickOut=(x,M)=>{const r={};for(const f in M){const v=Object.hasOwn(x,f)?KIND[M[f]](x[f]):undefined;if(v!==undefined)r[f]=v}return r};
const isObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const idOf=k=>k==='a'?RID:x=>typeof x==='string'&&ID.test(x);
const goodAnswer=(ok,n,L)=>Number.isInteger(n)&&n>=0&&L.length>=2&&L.length<=6&&n<=L.length&&(n>0||L.length===2)&&L.every(ok)&&new Set(L).size===L.length;
function readRanking(x){
 const R=noRanks();if(!isObj(x))return R;
 for(const k of ['a','s'])if(isObj(x[k])){const ok=idOf(k),seen=new Set();for(const t of TK)if(Array.isArray(x[k][t]))R[k][t]=x[k][t].filter(i=>ok(i)&&!seen.has(i)&&seen.add(i));
  if(Array.isArray(x[k].log))R[k].log=x[k].log.filter(a=>Array.isArray(a)&&goodAnswer(ok,a[0],a.slice(1)));if(Array.isArray(x[k].u))R[k].u=[...new Set(x[k].u.filter(i=>ok(i)&&!seen.has(i)))];else delete R[k].u;const at=KIND.when(x[k].at);if(at)R[k].at=at}
 return R;
}
function readSitting(x,deep){
 if(!isObj(x)||!['a','s'].includes(x.k)||!Array.isArray(x.ids)||!Array.isArray(x.ev))return null;const ok=idOf(x.k);
 return {k:x.k,name:KIND.s(x.name)||'',mode:['new','settle','again'].includes(x.mode)?x.mode:'new',made:KIND.when(x.made)||'',ids:x.ids.filter(ok),prev:deep?null:readSitting(x.prev,1),
  ev:x.ev.filter(e=>Array.isArray(e)&&(e[0]==='t'?ok(e[1])&&TK.includes(e[2]):e[0]==='x'||e[0]==='h'?ok(e[1]):e[0]==='a'?goodAnswer(ok,e[1],e.slice(2)):e[0]==='g'?/^[sj][lfn]$/.test(e[1]):e[0]==='f'))};
}
const ranked=R=>['a','s'].reduce((n,k)=>n+TK.reduce((m,t)=>m+R[k][t].length,0),0);
function readBackup(j){
 if(!isObj(j)||j.what!==MARK)return null;
 if(j.v!==1)throw new Error('This backup was made by a newer version of the page. Reload the page and try again.');
 if(!Array.isArray(j.rows)||!Array.isArray(j.songs)||!isObj(j.scores))throw new Error('This backup is damaged, so nothing was changed.');
 const b={made:KIND.when(j.made)||'',A:{},S:{},SC:{a:{},s:{}},F:{},meta:{},lost:0};
 for(const x of j.rows){if(!isObj(x)||!RID(x.i)||typeof x.n!=='string'){b.lost++;continue}
  const r={c:0,q:0,o:1e9,a:'',...pickOut(x,ROW),i:x.i},ids=(KIND.l(x.ids)||[]).filter(RID);if(ids.length>1)r.ids=ids;b.A[x.i]=r}
 for(const x of j.songs){if(!isObj(x)||typeof x.i!=='string'||!ID.test(x.i)||typeof x.n!=='string'){b.lost++;continue}b.S[x.i]={o:1e9,q:0,a:'',al:'',an:'',...pickOut(x,SONG),i:x.i}}
 for(const k of ['a','s'])if(isObj(j.scores[k]))for(const [id,v] of Object.entries(j.scores[k]))if((k==='a'?RID(id):ID.test(id))&&Number.isInteger(v)&&v>=1&&v<=10)b.SC[k][id]=v;
 if(isObj(j.finds))for(const [id,f] of Object.entries(j.finds))if(ID.test(id)&&isObj(f))b.F[id]=pickOut(f,FIND);
 b.RK=readRanking(j.ranks);b.ses=isObj(j.ranks)?readSitting(j.ranks.now):null;
 const m=isObj(j.meta)?j.meta:{},at=isObj(m.at)?m.at:{};
 for(const f of ['updated','changed']){const w=KIND.when(m[f]);if(w)b.meta[f]=w}
 b.meta.at={};for(const f of ['liked','saved','hist']){const w=KIND.when(at[f]);if(w)b.meta.at[f]=w}
 b.meta.at.lists=(Array.isArray(at.lists)?at.lists:[]).filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&KIND.when(x[1])).map(x=>[x[0].slice(0,600),x[1]]);
 b.meta.gone={};if(isObj(m.gone))for(const [id,to] of Object.entries(m.gone))if(RID(id)&&RID(to))b.meta.gone[id]=to;
 b.meta.codes={};if(isObj(m.codes))for(const [id,c] of Object.entries(m.codes))if(ID.test(id)&&isrc(c))b.meta.codes[id]=isrc(c);
 b.meta.off=KIND.l(m.off)||[];b.meta.lists=new Set(Object.values(b.S).flatMap(s=>s.pn||[])).size;
 return b;
}
const scoreCount=x=>Object.keys(x.a).length+Object.keys(x.s).length;
function reviewBackup(b,rest){
 const R=Object.values(b.A),day=b.made?new Date(b.made).toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'}):'',here=demo?realSC:SC;
 const has=[many(R.length,'release'),many(Object.keys(joinSongs(b.S,b.A).SG).length,'song'),b.meta.lists&&many(b.meta.lists,'playlist'),many(scoreCount(b.SC),'score'),ranked(b.RK)&&many(ranked(b.RK),'ranked item'),(b.RK.a.u||[]).length+(b.RK.s.u||[]).length&&num((b.RK.a.u||[]).length+(b.RK.s.u||[]).length)+' to listen to',Object.values(b.F).some(f=>f.t)&&many(Object.values(b.F).filter(f=>f.t).length,'type found on Deezer','types found on Deezer'),R.some(r=>r.z)&&many(R.filter(r=>r.z).length,'album')+' added by name'].filter(Boolean);
 let clash=0;for(const k of ['a','s'])for(const id in b.SC[k])if(here[k][id]&&here[k][id]!==b.SC[k][id])clash++;
 const newer=!demo&&b.made&&[meta.updated,meta.changed,RK.a.at,RK.s.at].some(x=>x&&x>b.made);
 review('<h3>'+(day?'Your backup from '+day:'Your backup')+'</h3><ul>'+has.map(x=>'<li>'+x+'</li>').join('')+'</ul>'+
  (b.lost?'<p class="warn"><b>Check this first.</b> '+many(b.lost,'entry','entries')+' in this file couldn\'t be read and would be left out.</p>':'')+
  (demo?'':'<p>This replaces the library you have here now ('+many(Object.values(A).length,'release')+', '+many(Object.values(tunes()).length,'song')+').</p>'+(newer?'<p class="warn"><b>Check this first.</b> The library here has changed since this backup was made.</p>':''))+
  (scoreCount(here)?'<p>Scores you only have here stay.'+(clash?' '+many(clash,'score is','scores are')+' different in the backup, and the backup\'s will be used.':'')+'</p>':'')+
  (ranked(b.RK)&&!demo&&ranked(RK)?'<label class="check"><input type="checkbox" id="useRank" checked><span>Use the ranking in the backup ('+num(ranked(b.RK))+') in place of the one here ('+num(ranked(RK))+')</span></label>':'')+
  (rest.length?'<p class="small">Not used: '+esc(rest.join(', '))+'. Add '+(rest.length===1?'it':'them')+' after this.</p>':'')+
  '<div class="acts"><button type="button" class="solid" id="go">'+(demo?'Bring it all back':'Replace my library')+'</button><button type="button" id="no">Cancel</button></div>');
}
async function commitBackup(b){
 const swap=!$('useRank')||$('useRank').checked;look.stop=true;leaveDemo();const use=ranked(b.RK)&&(swap||!ranked(RK))||b.ses&&!ranked(RK)&&!ses;for(const k of ['a','s']){const mine=RK[k].u||[],R=use?b.RK:RK;R[k].u=use&&b.RK[k].u||[...new Set([...mine,...(b.RK[k].u||[])])]} // a backup from before there was a To listen list leaves this one as it is
 if(use){RK=b.RK;ses=b.ses;rk.going=false;rk.done=null}
 const here=SC;A=b.A;S=b.S;meta=b.meta;mapAlias();foldDupes();countSongs();F={...F,...b.F};
 const mine={a:{},s:{...here.s,...b.SC.s}};for(const L of [here.a,b.SC.a])for(const id in L)mine.a[ALIAS[id]||id]=L[id];SC=mine;joined_.of=null;joinNow();keepCodes(S);meta.fold=2;
 try{
  await tx(['lib','scores','finds','ranks'],'readwrite',t=>{
   const q=t.objectStore('ranks');q.put(RK.a,'a');q.put(RK.s,'s');ses?q.put(ses,'now'):q.delete('now');
   t.objectStore('lib').put({v:1,meta,rows:Object.values(A),songs:Object.values(S)},'main');
   const o=t.objectStore('scores'),f=t.objectStore('finds');o.clear();for(const k in SC)for(const id in SC[k])o.put(SC[k][id],k+':'+id);for(const id in b.F)f.put(b.F[id],id);
  });kept='db';tell('lib');
 }catch(e){console.warn(e);kept='none'}
 state={...state,q:'',...none(),shown:PAGE};if(!Object.values(A).some(r=>r.c)&&state.sort==='recent')state.sort=state.ssort='addedDesc';
}

// ---------- files the visitor can save ----------
// text that starts with = or + would run as a formula in a spreadsheet; the mark at the start of the file keeps accents right in Excel
const cell=v=>{let s=String(v??'');if(/^\s*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
function download(name,text,type){
 const u=URL.createObjectURL(new Blob([text],{type}));
 const a=Object.assign(document.createElement('a'),{href:u,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),10000);
}
const sheet=rows=>'\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
// ---------- exporting the list on show: every row that fits the filters, in the current order ----------
function listCSV(){
 const songs=state.tab==='s',v=view(),pl=x=>(x.pn||[]).join('; '),url=(k,id)=>demo?'':'https://open.spotify.com/'+k+'/'+id,date=r=>day(r).replace(/-00/g,'');
 const any=RI[songs?'s':'a'].size,RH=any?['Place in my ranking','Ranking score']:[],rc=(k,id)=>{const r=RI[k].get(id);return any?r?[r.no,r.score.toFixed(1)]:['','']:[]};
 const rows=songs?[['Title','Artist','Release','Release date','Type','Score',...RH,'Date added','Liked','Playlists','Length',...(has.bpm?['BPM']:[]),'Spotify link'],...v.map(s=>{const r=A[s.al]||{};return [s.n,s.a,s.an,date(r),typeOf(r),SC.s[s.i],...rc('s',s.i),s.ad,s.lk?'Yes':'',pl(s),mmss(s.d),...(has.bpm?[s.b||'']:[]),url('track',s.i)]})]
  :[['Title','Artist','Release date','Type','Score',...RH,'Date added','Saved','Liked songs','Playlists',...(has.plays?['Plays']:[]),'Spotify link'],...v.map(r=>[r.n,r.a,date(r),typeOf(r),SC.a[r.i],...rc('a',r.i),r.ad,r.s?'Yes':'',r.c||'',pl(r),...(has.plays?[r.p||'']:[]),noPage(r)?'':url('album',r.i)])];
 const slug=filters.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,60);
 download('every-last-album'+(songs?'-songs':'')+(slug&&'-'+slug)+'.csv',sheet(rows),'text/csv');
 return v.length;
}
async function listText(){
 const songs=state.tab==='s',v=view(),sc=x=>scoreOf(songs?'s':'a',x);
 const t=v.map((x,i)=>{const y=(songs?A[x.al]||{}:x).y;return (i+1)+'. '+x.n+(x.a?' by '+x.a:'')+(y>0?' ('+y+')':'')+(sc(x.i)?', '+showScore(sc(x.i))+'/10':'')}).join('\n');
 try{await navigator.clipboard.writeText(t)}
 catch(e){const a=Object.assign(document.createElement('textarea'),{value:t});a.style.cssText='position:fixed;opacity:0';document.body.append(a);a.select();const ok=document.execCommand('copy');a.remove();if(!ok)throw e}
 return v.length;
}
// ---------- types Exportify doesn't give, looked up on Deezer when the visitor asks ----------
// F: release id -> what was found: {t: type, k: tracks, d: release date}, or {} when Deezer had no clear match
let F={};
const found=r=>{if(F[r.i])return F[r.i];for(const id of r.ids||[])if(F[id])return F[id]};
const needsType=r=>!r.h&&!fileType(r)&&!r.zt,needsDay=r=>!r.h&&/^\d{4}$/.test(r.rd||'');
const todo=()=>demo?[]:Object.values(A).filter(r=>(needsType(r)||needsDay(r))&&!found(r)).sort((a,b)=>(needsType(b)-needsType(a))||a.o-b.o);
const look={on:false,stop:false,frame:null,wait:{},users:0,n:0,next:0,left:0,total:0,types:0};
addEventListener('message',e=>{
 if(!look.frame||e.source!==look.frame.contentWindow||!e.data)return;
 if(e.data.ready){look.ready&&look.ready();return}
 const w=look.wait[e.data.n];if(!w)return;delete look.wait[e.data.n];w(e.data);
});
const openFrame=()=>look.fp=look.fp||new Promise((ok,no)=>{
 const f=document.createElement('iframe');f.setAttribute('sandbox','allow-scripts');f.hidden=true;f.title='Deezer lookup';f.src=location.href.split(/[?#]/)[0]+'?lookup';
 const t=setTimeout(()=>{f.remove();look.frame=look.fp=null;no(new Error('frame'))},15000);look.ready=()=>{clearTimeout(t);look.ready=null;ok()};look.frame=f;document.body.append(f);
});
// the type lookup and the search by name share the frame; the last one done with it closes it
const closeFrame=()=>{if(--look.users>0||!look.frame)return;look.frame.remove();look.frame=look.fp=null;for(const n in look.wait)look.wait[n]({fail:'offline'});look.wait={}};
// one question to the frame. Deezer allows 50 in 5 seconds; this stays near 40
async function ask(m,byName){
 for(let tries=0;;tries++){
  const now=Date.now(),at=Math.max(now,look.next);look.next=at+112;if(at>now)await new Promise(r=>setTimeout(r,at-now));
  if(!byName&&look.stop)throw new Error('stopped');if(!look.frame)throw new Error('offline');
  const n=++look.n,a=await new Promise(r=>{look.wait[n]=r;setTimeout(()=>{if(look.wait[n]){delete look.wait[n];r({fail:'offline'})}},25000);look.frame.contentWindow.postMessage({n,...m},'*')});
  if(Array.isArray(a.items))return a.items.filter(x=>x&&typeof x.title==='string'&&typeof x.artist==='string');
  if(a.fail==='none')return [];
  if(tries>=(byName?1:4))throw new Error('offline');
  look.next=Math.max(look.next,Date.now()+(a.fail==='busy'?5000:2000*(tries+1)));
 }
}
const DTYPE={album:'Album',ep:'EP',single:'Single',compile:'Compilation'};
const dzType=x=>x.type==='single'&&x.tracks>=4?'EP':x.type==='ep'&&x.tracks>=7?'Album':DTYPE[x.type]||''; // same track counts as the rest of the page
// titles compare without "(feat. X)" and a closing "EP", which the two services write differently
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
 const doubt=!sure()||(r.g&&dzType(L[0])!=='Single');
 const out={};
 if(doubt||needsDay(r)){
  const D=[];for(const x of L.slice(0,5)){const [y]=await ask({album:x.id});if(y&&/^\d{4}-\d\d-\d\d$/.test(y.date))D.push(y)}
  if(needsDay(r)){const days=[...new Set(D.map(y=>y.date).filter(d=>exact(d)&&d.slice(0,4)===r.rd))];if(days.length===1)out.d=days[0]}
  if(doubt){const same=D.filter(y=>exact(r.rd)?y.date===r.rd:out.d&&y.date===out.d).map(y=>y.id);L=L.filter(x=>same.includes(x.id));if(!L.length||!sure())return out}
 }
 out.t=dzType(L[0]);if(new Set(L.map(x=>x.tracks)).size===1)out.k=L[0].tracks;
 return out;
}
async function findTypes(){
 if(look.on||demo)return;
 const list=todo().map(r=>r.i);if(!list.length)return;
 Object.assign(look,{on:true,stop:false,total:list.length,left:list.length,types:0,trouble:''});lookBar();
 look.users++;let batch=[];
 const flush=async()=>{const b=batch;batch=[];if(b.length)await tx(['finds'],'readwrite',t=>{for(const [k,v] of b)t.objectStore('finds').put(v,k)}).catch(e=>{console.warn(e);kept='none'})};
 try{
  await openFrame();
  const work=async()=>{while(list.length&&!look.stop){
   const id=list.shift(),r=A[id];if(!r||r.h){look.left--;continue}
   const f=await lookUp(r);F[id]=f;batch.push([id,f]);look.left--;if(f.t&&needsType(r))look.types++;
   if(batch.length>=50)await flush();
   lookBar();
   const box=$('list').querySelector('.rel .sc[data-rs="'+id+'"]');if(box)box.closest('.row').querySelector('.ty').innerHTML=typeCell(r); // the row on screen, without redrawing the list
  }};
  await Promise.all(Array.from({length:10},work));
 }catch(e){if(e.message!=='stopped'){console.warn(e);look.trouble=e.message==='frame'?'This browser didn\'t let the page reach Deezer.':'Deezer stopped answering. Check your connection, or try again in a few minutes.'}look.stop=true}
 await flush();look.on=false;closeFrame();
 tell('finds');render(true);
}
// the line above the list: offer, progress, result
function lookBar(){
 const R=demo?[]:Object.values(A),left=todo(),lt=left.filter(needsType).length,blank=R.filter(r=>!r.h&&!typeOf(r).replace('Single?','')).length,b=$('look');
 const show=look.on||look.trouble||(!demo&&lt>0&&!noLook);b.classList.toggle('hide',!show);
 $('again').classList.toggle('hide',demo||look.on||!(blank||left.length));
 $('lookGo').textContent=look.on?'Stop':Object.keys(F).length?'Carry on finding types':'Find missing types';
 if(!show)return;
 const mins=n=>{const m=Math.ceil(n*1.25*.12/60);return m<2?'about a minute':'about '+m+' minutes'};
 $('lookText').textContent=look.on?num(look.total-look.left)+' of '+num(look.total)+' checked, '+many(look.types,'type')+' found. You can keep browsing, but leave this tab open.'
  :(look.trouble?look.trouble+' ':'')+many(lt,'release has','releases have')+' no type yet, because Exportify gives one only for saved albums. Deezer, another music service, can fill in most of them. It takes '+mins(left.length)+', and it sends Deezer those titles and artists.';
 $('lookNo').classList.toggle('hide',look.on);
 $('lookFill').style.width=(look.on?(1-look.left/look.total)*100:0)+'%';$('lookTrack').classList.toggle('hide',!look.on);
}

// ---------- albums added by hand, found by name on Deezer ----------
// Their ids start with z: until the same release turns up in a file. r.z: added by hand, za: when, zt: type, zk: tracks
const byHand=r=>!!r.z&&!r.s&&!r.c&&!r.q;
const noPage=r=>/^[hz]:/.test(r.i); // no Spotify address of its own
// the row that is the same release as z, if there is one
function twin(z){
 const t0=bare(z.n),a0=mainArtist(z.a);let best=null,rank=0;
 for(const r of Object.values(A)){
  if(noPage(r)||bare(r.n)!==t0||mainArtist(r.a)!==a0||(z.zk&&r.mt>z.zk))continue;
  const day=exact(r.rd)&&r.rd===z.rd,f=found(r),t=fileType(r)||(f&&f.t)||(!day&&r.g?'Single':'');
  if(!day&&(!(r.y>0&&z.y>0)||Math.abs(r.y-z.y)>1||(r.k&&z.zk&&r.k!==z.zk)))continue;
  if(t&&z.zt&&t!==z.zt&&!(day&&r.k&&r.k===z.zk))continue;
  const s=1+(day?4:0)+(r.k&&r.k===z.zk?2:0)+(r.s?1:0);if(s>rank){rank=s;best=r}
 }
 return best;
}
const hand={items:[],n:0,open:false};
const fromDeezer=x=>({i:'z:'+x.id,n:x.title,a:x.artist,y:+x.date.slice(0,4)>1800?+x.date.slice(0,4):0,rd:/^[12]\d{3}-\d\d-\d\d$/.test(x.date)?x.date:undefined,im:x.im?'dz:'+x.im:undefined,c:0,q:0,o:1e9,z:1,zt:dzType(x),zk:x.tracks||undefined});
async function handSearch(q){
 const n=++hand.n,out=$('handOut'),old=()=>n!==hand.n||!hand.open;hand.items=[];
 q=q.trim().slice(0,120);if(!q){out.innerHTML='';return}
 out.innerHTML='<p>Searching…</p>';
 try{
  await openFrame();if(old())return;
  const seen=new Set(),L=(await ask({q},true)).filter(x=>{const k=[plain(x.title),plain(x.artist),x.type,x.tracks].join('|');return x.id&&!seen.has(k)&&seen.add(k)}).slice(0,12);if(old())return;
  hand.items=L.map(x=>({x,r:null}));
  if(!L.length){out.innerHTML='<p>Deezer found nothing for that. Try only the title, or only the artist.</p>';return}
  out.innerHTML='<ul class="list">'+L.map((x,j)=>'<li class="row hit" data-j="'+j+'">'+handRow(hand.items[j])+'</li>').join('')+'</ul>';
  // the search gives no dates, so each result is asked about once more
  await Promise.all(hand.items.map(async(h,j)=>{
   const [y]=await ask({album:h.x.id},true).catch(()=>[]);if(old())return;
   if(y)h.r=fromDeezer(y);else h.bad=true;
   const li=out.querySelector('[data-j="'+j+'"]');if(li)li.innerHTML=handRow(h);
  }));
 }catch(e){if(old())return;console.warn(e);out.innerHTML='<p>'+(e.message==='frame'?'This browser didn\'t let the page reach Deezer.':'Deezer isn\'t answering. Check your connection, or try again in a minute.')+'</p>'}
}
function handRow(h){
 const r=h.r||fromDeezer({...h.x,date:''}),own=h.r&&(A[ALIAS[r.i]||r.i]||twin(r));
 return sleeve(r)+'<div class="m"><div class="nm">'+esc(r.n)+'</div><div class="by">'+esc(r.a)+'</div></div><div class="d"><span class="yr">'+(r.y>0?r.y:'')+(dayTxt(r)?'<small>'+dayTxt(r)+'</small>':'')+'</span><span class="ty">'+r.zt+(r.zk?'<small>'+many(r.zk,'song')+'</small>':'')+'</span></div>'+
  (h.bad?'<span class="small">No details</span>':own?'<span class="own">In your library</span>':'<button type="button" class="solid" data-add'+(h.r?'':' disabled')+' aria-label="Add '+esc(r.n)+' by '+esc(r.a)+'">Add</button>');
}
async function addHand(r){
 const to=ALIAS[r.i]||r.i,now=new Date();r.za=now.getFullYear()+'-'+two(now.getMonth()+1)+'-'+two(now.getDate());
 if(!A[to])A[to]={...r,i:to,ad:r.za,ids:to!==r.i?[to,...Object.keys(ALIAS).filter(k=>ALIAS[k]===to)]:undefined};
 for(const k of Object.keys(meta.gone||{}))if(meta.gone[k]===to)delete meta.gone[k];
 mapAlias();addHistory(null);meta.changed=now.toISOString();await saveLib();render(true);
}
async function removeHand(id){
 const r=A[id];if(!r||!byHand(r))return;
 for(const x of r.ids||[])if(x!==id)(meta.gone=meta.gone||{})[x]=id;
 delete A[id];mapAlias();meta.changed=new Date().toISOString();await saveLib();render(true);
 $('outNote').textContent='Removed '+r.n+'.'+(SC.a[id]?' Its score comes back if you add it again.':'');
}
function handPanel(open){
 if(open===hand.open)return;hand.open=open;$('hand').classList.toggle('hide',!open);$('handBtn').setAttribute('aria-expanded',open);
 if(open){panel(false);rankPanel(false);funPanel('');look.users++;$('hand').scrollIntoView({block:'nearest'});$('handQ').focus({preventScroll:true})}else{hand.n++;hand.items=[];$('handOut').innerHTML='';$('handQ').value='';closeFrame()}
}

//%RANK%
//%MOVE%
//%EXTRAS%
// ---------- showing it ----------
const hash=s=>{let h=7;for(const c of s)h=(h*31+c.codePointAt(0))>>>0;return h};
const INKS=[['#1ed760','#0b5d2a'],['#f4b6c2','#b3202c'],['#f2542d','#ffd9b0'],['#2b4bd8','#a9d3ff'],['#f7d84a','#d8441f'],['#0b5d2a','#f3e7c9'],['#6d3bb8','#f4b6c2'],['#0f8f8a','#f7d84a'],['#e9e4d6','#2b4bd8'],['#a3214f','#f7a13d']];
const picURL=(im,big)=>im.startsWith('dz:')?'https://cdn-images.dzcdn.net/images/cover/'+im.slice(3)+(big===2?'/500x500':big?'/250x250':'/56x56')+'-000000-80-0-0.jpg':'https://i.scdn.co/image/'+(big===2?im:im.replace(/^ab67616d0000b273/,big?'ab67616d00001e02':'ab67616d00004851'));
// a drawn sleeve with the release's first letter; the real cover sits on top once it has loaded
const sleeve=(r,big)=>{
 const h=hash(r.n+r.a),[a,b]=INKS[h%INKS.length],l=[...(r.n||'?').trim()][0]||'?';
 return '<span class="sl s'+(h>>>8)%6+'" style="--a:'+a+';--b:'+b+'" aria-hidden="true"><i>'+esc(l.toUpperCase())+'</i>'+(r.im&&covers?'<img alt=""'+(big===2?'':' loading="lazy"')+' decoding="async" src="'+esc(picURL(r.im,big))+'"'+(big?'':' srcset="'+esc(picURL(r.im))+' 1x, '+esc(picURL(r.im,1))+' 2x"')+'>':'')+'</span>';
};
document.addEventListener('error',e=>{if(e.target.matches&&e.target.matches('.sl img'))e.target.remove()},true);
let wallKey='';
function wall(){
 const key=demo||!covers?'drawn':meta.updated;if(key===wallKey)return;wallKey=key;
 let pick=[];
 if(key!=='drawn'){ // the visitor's own favourites: best scores first, then most songs, two per artist at most
  const by={},seen={};
  for(const r of Object.values(A).filter(r=>r.im).sort((a,b)=>scoreOf('a',b.i)-scoreOf('a',a.i)||mineN(b)-mineN(a))){
   const a=(r.a||'').split(', ')[0];if(seen[r.im]||(by[a]||0)>=2)continue;seen[r.im]=1;by[a]=(by[a]||0)+1;pick.push(r);if(pick.length>=70)break;
  }
  pick.sort((a,b)=>hash(a.i)-hash(b.i));
 }
 if(pick.length<8)pick=Array.from({length:60},(_,i)=>({n:'sleeve '+i*37,a:String(i*i)}));
 let h='';for(let i=0;i<168;i++)h+=sleeve(pick[(i+Math.floor(i/pick.length)*11)%pick.length],1);
 $('wall').innerHTML=h;
}
// what the visitor's own files say, then what Deezer said, then a guess
const fileType=r=>r.at==='compilation'?'Compilation':r.at==='album'?'Album':r.at==='single'?(r.k>=4?'EP':'Single'):r.k>0?(r.k<=3?'Single':r.k<=6?'EP':'Album'):r.mt>=7?'Album':'';
const typeOf=r=>{const t=fileType(r)||r.zt;if(t||r.h)return t;const f=found(r);return f&&f.t||(r.g?'Single?':'')};
const typeCell=r=>typeOf(r)||(!r.h&&found(r)?'<span class="unk" title="Deezer had no clear match for this one">Unknown</span>':'');
const day=r=>{const f=needsDay(r)&&found(r);return f&&f.d||(r.rd?(r.rd+'-00-00').slice(0,10):r.y>0?r.y+'-00-00':'')};
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dayTxt=r=>{const [,m,d]=day(r).split('-').map(Number);return m&&!(m===1&&d===1)?MON[m-1]+(d?' '+d:''):''};
const mmss=s=>s?Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):'';
// when: 'd1990' = the 1990s, 'y1994' = 1994, 'none' = no date
const decade=y=>Math.floor(y/10)*10;
const whenOk=y=>{const w=state.when;return !w.size||(y>0?w.has('y'+y)||w.has('d'+decade(y)):w.has('none'))};
const typeOk=t=>!state.type.size||state.type.has(t.replace('?','')||'none');
// from: 'liked', 'saved', 'lists' = any playlist, 'l:name' = one playlist
const fromOk=(x,r,songs)=>{const w=state.from;return !w.size||w.has('liked')&&!!(songs?x.lk:x.c)||w.has('saved')&&(!!r.s||!!x.als&&x.als.some(i=>A[i]&&A[i].s))||w.has('hand')&&!songs&&!!r.z||w.has('lists')&&x.q>0||(x.pn||[]).some(n=>w.has('l:'+n))};
const low=x=>String(x||'').toLowerCase(),artist=x=>low(x).replace(/^the /,'');
const coll=new Intl.Collator(undefined,{numeric:true}),az=coll.compare;
// ranked ones by place, then the ones that only have a score given by hand
const byPlace=(k,a,b)=>{const p=RI[k].get(a.i),q=RI[k].get(b.i);return p&&q?p.no-q.no:p?-1:q?1:(SC[k][b.i]||0)-(SC[k][a.i]||0)};
const AS={recent:['Recently liked',(a,b)=>a.o-b.o||txt(b.ad||'',a.ad||'')],addedDesc:['Added, newest first',(a,b)=>txt(b.ad||'',a.ad||'')||a.o-b.o],addedAsc:['Added, oldest first',(a,b)=>txt(a.ad||'~',b.ad||'~')||a.o-b.o],score:['My ranking',(a,b)=>byPlace('a',a,b)||mineN(b)-mineN(a)||az(artist(a.a),artist(b.a))],name:['Title, A to Z',(a,b)=>az(low(a.n),low(b.n))],artist:['Artist, A to Z',(a,b)=>az(artist(a.a),artist(b.a))||txt(day(a)||'~',day(b)||'~')],dateDesc:['Released, newest first',(a,b)=>txt(day(b),day(a))||az(artist(a.a),artist(b.a))],dateAsc:['Released, oldest first',(a,b)=>txt(day(a)||'~',day(b)||'~')||az(artist(a.a),artist(b.a))],type:['Type',(a,b)=>tk(a)-tk(b)||az(artist(a.a),artist(b.a))],mine:['Most songs of mine',(a,b)=>mineN(b)-mineN(a)||a.o-b.o],plays:['Most plays',(a,b)=>(b.p||0)-(a.p||0)||mineN(b)-mineN(a)]};
const tk=r=>({Album:0,EP:1,Compilation:2,Single:3,'Single?':3}[typeOf(r)]??4);
const sd=s=>day(A[s.al]||{});
const SS={recent:['Recently liked',(a,b)=>a.o-b.o||txt(b.ad||'',a.ad||'')],addedDesc:['Added, newest first',(a,b)=>txt(b.ad||'',a.ad||'')||a.o-b.o],addedAsc:['Added, oldest first',(a,b)=>txt(a.ad||'~',b.ad||'~')||a.o-b.o],score:['My ranking',(a,b)=>byPlace('s',a,b)||a.o-b.o],name:['Title, A to Z',(a,b)=>az(low(a.n),low(b.n))],artist:['Artist, A to Z',(a,b)=>az(artist(a.a),artist(b.a))||az(low(a.an),low(b.an))||a.tn-b.tn],album:['Release, A to Z',(a,b)=>az(low(a.an),low(b.an))||a.tn-b.tn],dateDesc:['Released, newest first',(a,b)=>txt(sd(b),sd(a))],dateAsc:['Released, oldest first',(a,b)=>txt(sd(a)||'~',sd(b)||'~')],long:['Longest first',(a,b)=>b.d-a.d],short:['Shortest first',(a,b)=>(a.d||1e9)-(b.d||1e9)],fast:['Fastest first (BPM)',(a,b)=>b.b-a.b],slow:['Slowest first (BPM)',(a,b)=>(a.b||1e9)-(b.b||1e9)]};
const FLIP={dateDesc:'dateAsc',long:'short',fast:'slow'};
let filters='',has={plays:false,bpm:false},qT=0; // qT: a search still being typed
const yearOf=x=>(state.tab==='s'?A[x.al]||{}:x).y;
// everything the filters let through, apart from the dates, which the tabs count
function undated(){
 const q=low(state.q.trim()),songs=state.tab==='s',k0=songs?'s':'a';
 return Object.values(songs?tunes():A).filter(x=>{
  const r=songs?A[x.al]||{}:x;
  if(state.score.size&&!(state.score.has(RI[k0].has(x.i)?'yes':'no')||state.score.has('hand')&&SC[k0][x.i]||state.score.has('listen')&&UN[k0].has(x.i))||!fromOk(x,r,songs)||!typeOk(typeOf(r)))return false;
  return !q||low(x.n+' '+x.a+' '+(x.als?alsoOn(x).map(r=>r.n).join(' ')+' ':'')+(x.an||'')+' '+(x.pn||[]).join(' ')).includes(q);
 });
}
function view(L=undated()){
 const songs=state.tab==='s',M=songs?SS:AS,k=songs?state.ssort:state.sort;
 return L.filter(x=>whenOk(yearOf(x))).sort((M[k]||M.recent)[1]);
}
const scoreBox=(k,id,name)=>{const v=(SC[k][id])||'',r=RI[k].get(id);if(r)return '<button type="button" class="sc on rs" data-k="'+k+'" data-rs="'+esc(id)+'" title="Number '+num(r.no)+' of '+num(RI[k].size)+' in your ranking. Press to place it again." aria-label="'+esc(name)+' is number '+num(r.no)+' of '+num(RI[k].size)+', '+r.score.toFixed(1)+'. Place it again">'+r.score.toFixed(1)+'</button>';return '<button type="button" class="sc'+(v?' by':'')+'" data-k="'+k+'" data-rs="'+esc(id)+'"'+(v?' title="You gave this '+v+' out of 10 by hand. Press to rank it."':'')+' aria-label="Rank '+esc(name)+(v?', which you gave '+v+' by hand':'')+'">'+(v||'Rank')+'</button>'};
const link=(u,n)=>demo?esc(n):'<a href="'+esc(u)+'" target="_blank" rel="noopener">'+esc(n)+'</a>';
const tag=(t,title)=>'<span class="tag"'+(title?' title="'+esc(title)+'"':'')+'>'+t+'</span>';
const listenTag=(k,x)=>UN[k].has(x.i)?'<button type="button" class="tag un" data-un="'+esc(x.i)+'" title="You marked this Haven\'t heard it. Press to take it off the list." aria-label="Take '+esc(x.n)+' off your To listen list">To listen <span aria-hidden="true">×</span></button>':'';
const vers=r=>(r.ids||[]).filter(x=>!x.startsWith('z:')).length;
const placeCell=(id,name,no,of)=>'<div class="pc">'+(no?'<span class="grip" aria-hidden="true" title="Drag to move"></span><input class="pn" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" maxlength="6" data-id="'+esc(id)+'" value="'+no+'" aria-label="Place of '+esc(name)+', '+no+' of '+of+'. Type another number to move it">':'')+'</div>';
const relRow=(r,pc)=>'<li class="row rel'+(has.plays?' plays':'')+'">'+pc+sleeve(r)+
 '<div class="m"><div class="nm">'+link(noPage(r)?'https://open.spotify.com/search/'+encodeURIComponent(r.n+' '+r.a):'https://open.spotify.com/album/'+r.i,r.n)+(r.s?tag('Saved'):'')+(vers(r)>1?tag(vers(r)+' versions','Spotify lists this release '+vers(r)+' times. They\'re one row here.'):'')+(r.h?tag('From history'):'')+(byHand(r)?tag('Added by name'):'')+listenTag('a',r)+'</div><div class="by">'+esc(r.a)+'</div></div>'+
 '<div class="d"><span class="yr">'+(r.y>0?r.y:'')+(dayTxt(r)?'<small>'+dayTxt(r)+'</small>':'')+'</span><span class="ty">'+typeCell(r)+'</span><span class="ct">'+(r.c?num(r.c)+' liked':'')+(r.q?'<small title="'+esc((r.pn||[]).join(', '))+'">'+num(r.q)+' in playlists</small>':'')+(byHand(r)?'<button type="button" class="rm" data-rm="'+esc(r.i)+'" aria-label="Remove '+esc(r.n)+'">Remove</button>':'')+'</span>'+(has.plays?'<span class="pl">'+(r.p?num(r.p)+'<small>'+(r.p===1?'play':'plays')+'</small>':'')+'</span>':'')+'</div>'+scoreBox('a',r.i,r.n)+'</li>';
// the other releases a joined song is on
const alsoOn=s=>(s.als||[]).filter(i=>i!==s.al&&A[i]).map(i=>A[i]);
const onRel=s=>{const r=A[s.al],L=alsoOn(s),to=r=>link(noPage(r)?'https://open.spotify.com/search/'+encodeURIComponent(r.n+' '+r.a):'https://open.spotify.com/album/'+r.i,r.n);return (r?to(r):esc(s.an))+(L.length?'<small>also on '+L.slice(0,2).map(to).join(', ')+(L.length>2?' <span title="'+esc(L.slice(2).map(r=>r.n).join(', '))+'">and '+(L.length-2)+' more</span>':'')+'</small>':'')};
const songRow=(s,pc)=>{const r=A[s.al]||{};return '<li class="row song'+(has.bpm?' bpm':'')+'">'+pc+'<div class="m"><div class="nm">'+link('https://open.spotify.com/track/'+s.i,s.n)+(s.lk?'':tag('Playlist',(s.pn||[]).join(', ')))+listenTag('s',s)+'</div><div class="by">'+esc(s.a)+'</div></div><div class="by on2">'+onRel(s)+'</div><div class="d"><span class="yr">'+(r.y>0?r.y:'')+'</span><span class="du">'+mmss(s.d)+'</span>'+(has.bpm?'<span class="bp">'+(s.b||'')+'</span>':'')+'</div>'+scoreBox('s',s.i,s.n)+'</li>'};
const opts=(el,M,cur,skip)=>{el.innerHTML=Object.entries(M).filter(([k])=>!skip.includes(k)).map(([k,[n]])=>'<option value="'+k+'">'+n+'</option>').join('');el.value=cur};
function headings(songs,placing){
 const cur=songs?state.ssort:state.sort,on=k=>cur===k||FLIP[k]===cur,b=(k,n)=>'<button type="button" data-s="'+k+'" aria-pressed="'+on(k)+'">'+n+(on(k)&&FLIP[k]?cur===k?' ↓':' ↑':'')+'</button>';
 $('head').className='head '+(songs?'song'+(has.bpm?' bpm':''):'rel'+(has.plays?' plays':''));
 $('head').innerHTML=(placing?'<span>Place</span>':'')+(songs?'<span>'+b('name','Song')+b('artist','Artist')+'</span>'+b('album','Release')+b('dateDesc','Released')+b('long','Length')+(has.bpm?b('fast','BPM'):'')+b('score','Score')
  :'<span></span><span>'+b('name','Release')+b('artist','Artist')+'</span>'+b('dateDesc','Released')+b('type','Type')+b('mine','Your songs')+(has.plays?b('plays','Plays'):'')+b('score','Score'));
}
// Decade and year tabs. Each number is what the list would show with only that tab picked and every other filter as it is.
// Which tabs there are doesn't depend on the filters, so the row stays put.
function bins(L){
 const yc={},there={};let none=0,undatedAny=false;
 for(const x of Object.values(state.tab==='s'?tunes():A)){const y=yearOf(x);y>0?there[y]=1:undatedAny=true}
 for(const x of L){const y=yearOf(x);y>0?yc[y]=(yc[y]||0)+1:none++}
 const dc={},decades=[...new Set(Object.keys(there).map(decade))].sort((a,b)=>b-a);for(const y in yc)dc[decade(y)]=(dc[decade(y)]||0)+yc[y];
 const w=state.when,open=new Set([...w].map(x=>x==='none'?x:'d'+decade(x.slice(1))));
 const b=(v,n,c)=>'<button type="button" data-w="'+v+'" aria-pressed="'+(v?open.has(v):!w.size)+'"'+(c?'':' class="zero"')+'><b>'+n+'</b><small>'+num(c)+'</small></button>';
 const left=$('bin').scrollLeft;
 $('bin').innerHTML=b('','All',L.length)+decades.map(d=>b('d'+d,d+'s',dc[d]||0)).join('')+(undatedAny?b('none','No date',none):'');
 $('bin').scrollLeft=left;
 const ys=Object.keys(there).filter(y=>open.has('d'+decade(y))).sort((a,b)=>b-a);$('years').classList.toggle('hide',!ys.length);
 $('yearRow').innerHTML=ys.map(y=>'<button type="button" data-w="y'+y+'" aria-pressed="'+w.has('y'+y)+'"'+(yc[y]?'':' class="zero"')+'>'+y+' <small>'+num(yc[y]||0)+'</small></button>').join('');
}
const TYPES={Album:'Albums',EP:'EPs',Single:'Singles',Compilation:'Compilations',none:'Type not known'},FROM={liked:'Liked songs',saved:'Saved albums',lists:'Any playlist',hand:'Added by name'},SCORE={yes:'Ranked',no:'Not ranked',listen:'To listen',hand:'Scored by hand'};
const word=(f,v)=>f==='when'?v==='none'?'No date':v[0]==='d'?v.slice(1)+'s':v.slice(1):f==='type'?TYPES[v]:f==='score'?SCORE[v]:FROM[v]||v.slice(2);
const ORDER={when:(a,b)=>txt(b.slice(1),a.slice(1)),type:(a,b)=>Object.keys(TYPES).indexOf(a)-Object.keys(TYPES).indexOf(b)};
const picked=f=>[...state[f]].sort(ORDER[f]);
const small=t=>t==='EPs'?t:t[0].toLowerCase()+t.slice(1);
function menus(){
 const lists=[...new Set(Object.values(state.tab==='s'?tunes():A).flatMap(x=>x.pn||[]))].sort(coll.compare);
 const fill=(id,f,title,groups)=>{
  const n=state[f].size;$(id).querySelector('summary').textContent=title+(n?' ('+n+')':'');$(id).classList.toggle('on',n>0);
  const m=$(id).querySelector('.menu'),html=groups.map(([h,o])=>(h?'<p>'+h+'</p>':'')+o.map(([v,t])=>'<label class="check"><input type="checkbox" data-f="'+f+'" value="'+esc(v)+'"><span>'+esc(t)+'</span></label>').join('')).join('');
  if(m.dataset.h!==html){m.dataset.h=html;m.innerHTML=html} // left alone while open, so ticking keeps its place
  for(const c of m.querySelectorAll('input'))c.checked=state[f].has(c.value);
 };
 fill('ddType','type','Type',[['',Object.entries(TYPES)]]);
 fill('ddFrom','from','From',[['',Object.entries(FROM).filter(([k])=>k==='lists'?lists.length:k==='hand'?state.tab==='a'&&Object.values(A).some(r=>r.z):true)],...(lists.length?[['Playlists',lists.map(n=>['l:'+n,n])]]:[])]);
 const by=Object.keys(SC[state.tab]).length;fill('ddScore','score','Ranking',[['',Object.entries(SCORE).filter(([k])=>state.score.has(k)||(k==='hand'?by:k!=='listen'||UN[state.tab].size))]]);
}
function render(quiet){
 placeAll();
 const songs=state.tab==='s',R=Object.values(A),T=Object.values(tunes());
 has={plays:R.some(r=>r.p),bpm:T.some(s=>s.b)};
 const L=undated();wall();bins(L);lookBar();
 const fs=['when','type','from','score'],all1=fs.flatMap(f=>picked(f).map(v=>[f,v])),busy=all1.length>0||!!state.q.trim();
 const some=(f,unit)=>{const p=picked(f);return p.length>2?p.length+' '+unit:p.map(v=>f==='from'&&v[0]==='l'&&v[1]===':'?word(f,v):small(word(f,v))).join(' + ')};
 filters=[some('when',[...state.when].every(v=>v[0]==='d')?'decades':[...state.when].every(v=>v[0]==='y')?'years':'dates'),some('type','types'),some('from','sources'),some('score',''),state.q.trim()&&'“'+state.q.trim().slice(0,24)+'”'].filter(Boolean).join(' / ');$('tape').textContent=filters||'all '+num(songs?T.length:R.length)+(songs?' songs':' of them');const tl=$('tape').textContent.length;$('tape').className='tape'+(tl>44?' longer':tl>24?' long':'');
 $('picks').innerHTML=all1.map(([f,v])=>'<button type="button" data-f="'+f+'" data-v="'+esc(v)+'" aria-label="Remove '+esc(word(f,v))+'">'+esc(word(f,v))+' <span aria-hidden="true">×</span></button>').join('');
 $('facts').textContent=demo?'You\'re looking at a sample. Every artist and album below is invented.':[many(R.length,'release'),many(T.length,'song'),many(R.filter(r=>r.s).length,'saved album'),meta.lists?many(meta.lists,'playlist'):''].filter(Boolean).join(', ')+'.'+(kept==='none'?' Not saved in this browser.':'');
 document.body.classList.toggle('demo',demo);$('saveBtn').classList.toggle('hide',demo);$('handBtn').classList.toggle('hide',demo);if(rk.open&&!rk.going&&!rk.done)rankDraw();if(fun.mode==='chart'||fun.mode==='pick')funDraw();document.querySelector('[data-fun=friend]').classList.toggle('hide',demo);if(demo&&fun.mode==='friend')funPanel('');if(demo)handPanel(false);
 $('tabA').setAttribute('aria-pressed',!songs);$('tabS').setAttribute('aria-pressed',songs);
 menus();songs?opts($('sort'),SS,state.ssort,has.bpm?[]:['fast','slow']):opts($('sort'),AS,state.sort,has.plays?[]:['plays']);
if($('q').value!==state.q&&!qT)$('q').value=state.q;
 const v=view(L),all=songs?T.length:R.length,rank=(songs?state.ssort:state.sort)==='score',what=songs?'song':'release';
 $('count').textContent=v.length===all?many(all,what):num(v.length)+' of '+many(all,what);
 $('reset').classList.toggle('hide',!busy);
 let no=0;const k0=songs?'s':'a',of=rank?v.filter(x=>RI[k0].has(x.i)).length:0;headings(songs,of>0);$('list').classList.toggle('placing',of>0);$('head').classList.toggle('placing',of>0);
 $('moveHint').innerHTML=!rank||!v.length||of===1?'':!of?unranked(k0)+' <button type="button" class="ln" id="rankThese">Rank these</button>':of<RI[k0].size?'Type a new number or drag to move something. The numbers count only what\'s shown here.':'Type a new number or drag to move something.';if(!rank)moveNote('');
 $('ddOut').classList.toggle('hide',!v.length);if(!quiet)$('outNote').textContent='';
 $('list').innerHTML=v.slice(0,state.shown).map(x=>(songs?songRow:relRow)(x,of?placeCell(x.i,x.n,RI[k0].has(x.i)?++no:0,of):'')).join('')||'<li class="empty">'+(all?'Nothing matches those filters.':'Nothing here yet.')+'</li>';
 const more=v.length-state.shown;$('more').classList.toggle('hide',more<=0);$('more').textContent='Show '+num(Math.min(PAGE,more))+' more';
}
const set=o=>{say('');Object.assign(state,o,{shown:PAGE});render()};

// ---------- controls ----------
$('addBtn').onclick=()=>{const open=$('panel').classList.contains('hide');panel(open);if(open)$('panel').scrollIntoView({block:'nearest'})};
$('saveBtn').onclick=saveBackup;
$('handBtn').onclick=()=>handPanel(!hand.open);$('handX').onclick=()=>{handPanel(false);$('handBtn').focus({preventScroll:true})};
$('handForm').onsubmit=e=>{e.preventDefault();handSearch($('handQ').value)};
$('handOut').onclick=async e=>{const b=e.target.closest('[data-add]');if(!b)return;const li=b.closest('[data-j]'),h=hand.items[li.dataset.j];if(!h||!h.r)return;b.disabled=true;await addHand(h.r);hand.items.forEach((x,j)=>{const l=$('handOut').querySelector('[data-j="'+j+'"]');if(l&&(x===h||x.r&&twin(x.r)))l.innerHTML=handRow(x)});$('handNote').textContent='Added '+h.r.n+'.'+(kept==='none'?' This browser wouldn\'t save it, so it\'ll be gone when you close the page.':'');$('handQ').focus({preventScroll:true})};
$('list').onclick=e=>{const b=e.target.closest('[data-rm],[data-rs],[data-un]');if(!b)return;if(b.dataset.un){heardIt(kindOf(),b.dataset.un);return}b.dataset.rm?removeHand(b.dataset.rm):rankOne(b.dataset.k,b.dataset.rs)};
$('files').onchange=e=>take(e.target.files);
$('review').onclick=e=>{const t=e.target;if(t.id==='go')commit();else if(t.id==='no'){pending=null;$('files').value='';review('')}else if('all' in t.dataset)for(const c of document.querySelectorAll('[data-l]'))c.checked=!!t.dataset.all;if('all' in t.dataset)preview()};
$('review').onchange=()=>preview();
let over=0;const hasFiles=e=>e.dataTransfer&&[...e.dataTransfer.types].includes('Files');
addEventListener('dragenter',e=>{if(hasFiles(e)){over++;document.body.classList.add('over');e.preventDefault()}});
addEventListener('dragover',e=>{if(hasFiles(e))e.preventDefault()});
addEventListener('dragleave',e=>{if(hasFiles(e)&&--over<=0){over=0;document.body.classList.remove('over')}});
addEventListener('drop',async e=>{if(!hasFiles(e))return;e.preventDefault();over=0;document.body.classList.remove('over');take(await dropped(e.dataTransfer).catch(()=>[...e.dataTransfer.files]))});
$('tabA').onclick=()=>set({tab:'a'});$('tabS').onclick=()=>set({tab:'s'});
$('q').oninput=e=>{clearTimeout(qT);qT=setTimeout(()=>{qT=0;set({q:e.target.value})},120)};
$('sort').onchange=e=>set(state.tab==='s'?{ssort:e.target.value}:{sort:e.target.value});
const flip=(f,v,on)=>{const w=new Set(state[f]);(on??!w.has(v))?w.add(v):w.delete(v);set({[f]:w})};
for(const d of document.querySelectorAll('.dd')){
 d.onchange=e=>flip(e.target.dataset.f,e.target.value,e.target.checked);
 d.ontoggle=()=>{if(d.open)for(const o of document.querySelectorAll('.dd[open]'))if(o!==d)o.open=false};
 d.onkeydown=e=>{if(e.key==='Escape'&&d.open){d.open=false;d.querySelector('summary').focus()}};
}
document.addEventListener('click',e=>{for(const d of document.querySelectorAll('.dd[open]'))if(!d.contains(e.target))d.open=false});
$('ddOut').onclick=async e=>{
 const b=e.target.closest('[data-out]');if(!b)return;$('ddOut').open=false;$('ddOut').querySelector('summary').focus({preventScroll:true});
 const what=n=>many(n,state.tab==='s'?'song':'release');
 try{$('outNote').textContent=b.dataset.out==='csv'?'Exported '+what(listCSV())+'.':'Copied '+what(await listText())+'.'}
 catch(x){console.warn(x);$('outNote').textContent='Your browser blocked copying. Use the CSV instead.'}
};
$('picks').onclick=e=>{const b=e.target.closest('[data-v]');if(!b)return;const n=[...$('picks').children].indexOf(b);flip(b.dataset.f,b.dataset.v,false);($('picks').children[n]||$('picks').lastElementChild||$('q')).focus({preventScroll:true})};
$('reset').onclick=()=>{clearTimeout(qT);qT=0;set({q:'',...none()});$('q').focus({preventScroll:true})};
$('moveHint').onclick=e=>{if(e.target.id==='rankThese')rankThese()};
$('head').onclick=e=>{const b=e.target.closest('[data-s]');if(!b)return;const k=b.dataset.s,f=state.tab==='s'?'ssort':'sort';set({[f]:state[f]===k&&FLIP[k]?FLIP[k]:k});$('head').querySelector('[data-s="'+k+'"]').focus()};
// a decade tab adds or removes the whole decade; picking years inside it narrows it to those years
$('bin').onclick=e=>{
 const b=e.target.closest('[data-w]');if(!b)return;const v=b.dataset.w,w=new Set(state.when),its=x=>x===v||x!=='none'&&v!=='none'&&'d'+decade(x.slice(1))===v;
 if(!v)w.clear();else if([...w].some(its)){for(const x of [...w])if(its(x))w.delete(x)}else w.add(v);
 set({when:w});$('bin').querySelector('[data-w="'+v+'"]').focus({preventScroll:true});
};
$('yearRow').onclick=e=>{
 const b=e.target.closest('[data-w]');if(!b)return;const v=b.dataset.w,d='d'+decade(v.slice(1)),w=new Set(state.when);
 if(w.has(v)){w.delete(v);if(![...w].some(x=>x[0]==='y'&&'d'+decade(x.slice(1))===d))w.add(d)}else{w.delete(d);w.add(v)}
 set({when:w});$('yearRow').querySelector('[data-w="'+v+'"]').focus({preventScroll:true});
};
$('more').onclick=()=>{const n=state.shown;state.shown+=PAGE;render();const x=$('list').children[n],f=x&&x.querySelector('a,button');if(f)f.focus({preventScroll:true})};
const readCovers=()=>{try{return localStorage.getItem('every-last-album.covers')!=='off'}catch(e){return true}};covers=readCovers();
$('covers').checked=covers;$('covers').onchange=e=>{covers=e.target.checked;try{localStorage.setItem('every-last-album.covers',covers?'on':'off')}catch(x){}render()};
let noLook=false;try{noLook=localStorage.getItem('every-last-album.lookup')==='no'}catch(e){}
const setNoLook=v=>{noLook=v;try{localStorage.setItem('every-last-album.lookup',v?'no':'')}catch(e){}};
$('lookGo').onclick=()=>{if(look.on){look.stop=true;$('lookText').textContent='Stopping…'}else{look.trouble='';findTypes()}};
$('lookNo').onclick=()=>{look.trouble='';setNoLook(true);lookBar();$('q').focus({preventScroll:true})};
// from "Good to know": start, carry on, or check the unknown ones again
$('again').onclick=async()=>{setNoLook(false);look.trouble='';if(!todo().some(needsType)){for(const id of Object.keys(F))if(!F[id].t)delete F[id];await tx(['finds'],'readwrite',t=>{const o=t.objectStore('finds');o.clear();for(const id in F)o.put(F[id],id)}).catch(()=>{})}render();$('look').scrollIntoView({block:'center'});findTypes()};
$('wipe').onclick=async()=>{
 look.stop=true;
 if(!confirm('Delete your list, your scores and everything else this page has saved in this browser? Only a backup file can bring it back.'))return;
 try{await tx(['lib','scores','finds','ranks'],'readwrite',t=>{for(const s of ['lib','scores','finds','ranks'])t.objectStore(s).clear()});tell('wipe')}catch(e){console.warn(e);say('This browser wouldn\'t delete them. You can clear this site\'s data in your browser\'s settings instead.');return}
 SC={a:{},s:{}};ALIAS={};F={};RK=noRanks();ses=null;enterDemo();realSC={a:{},s:{}};state={...state,q:'',...none(),shown:PAGE,sort:'recent',ssort:'recent'};panel(true);render();say('Your list and scores are gone from this browser.');scrollTo({top:0});
};
// another tab changed something
if(chan)chan.onmessage=async e=>{
 if(e.data==='wipe'){location.reload();return}
 if(e.data==='lib'){await load();if(pending&&!pending.backup)preview();else if(!pending)panel(false);render()}
 else if(e.data==='ranks'){try{const [r,now]=await readRanks();if(demo){realRK=r;realSes=now}else{RK=r;ses=now;if(!ses)rk.going=false;rankDraw();render(true)}}catch(x){}}
 else if(e.data==='finds'){try{Object.assign(F,await readAll('finds'));render(true)}catch(x){}}
 else if(e.data==='scores'){try{const s=await readScores();if(demo)realSC=s;else{SC=s;render(true)}}catch(x){}}
};
(async()=>{await carryOver().catch(()=>{});covers=covers&&readCovers();$('covers').checked=covers;const had=await load();if(!had)enterDemo();panel(!had);render();if(!had&&kept==='none')say('This browser is blocking saved data, so anything you add will be gone when you close the page. Private windows often do this.')})();
})();
