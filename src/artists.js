// ---------- top artists, worked out from the two rankings ----------
// Nothing here is saved: it's read off the places of the moment, so it follows every change.
// Artists are told apart by name, because Spotify often gives one artist two pages.
// Names with a comma in them. The files split a credit by commas too, so without these "Tyler, The Creator" would be two artists.
// The list is from MusicBrainz (CC0). Whatever the visitor's own files mark that way is added in meta.commas.
const COMMAS=%COMMAS%;
let commaIx=null,commaOf=null;
function commaNames(){
 if(commaIx&&commaOf===meta.commas)return commaIx;commaOf=meta.commas;commaIx=new Map();
 for(const n of [...COMMAS,...(meta.commas||[])]){const w=n.split(', ').map(low),L=commaIx.get(w[0])||commaIx.set(w[0],[]).get(w[0]);if(w.length>1)L.push(w)}
 for(const L of commaIx.values())L.sort((a,b)=>b.length-a.length);
 return commaIx;
}
function artistsOf(a){
 const w=String(a||'').split(', '),l=w.map(low),out=[],ix=w.length>1&&commaNames();
 for(let i=0;i<w.length;){
  let n=1;if(ix){const m=(ix.get(l[i])||[]).find(c=>c.every((x,j)=>l[i+j]===x));if(m)n=m.length;else while(/^(jr|sr|ii|iii|iv|inc|ltd)\.?$/.test(l[i+n]||''))n++}
  out.push(w.slice(i,i+n).join(', ').trim());i+=n;
 }
 return out.filter(Boolean);
}
const VARIOUS=/^(various( artists)?|verschiedene interpreten|varios artistas|artistes variés|artisti vari|vários artistas|unknown artist|original soundtrack)$/i;
// One artist's figure. Each entry is a score from 1 to 10, which is a place within its own list, and a weight.
// The best ones count most: each next one counts for 0.8 of the one before, so a long tail can't bury a run of favorites or win by volume.
// Then it's drawn toward the middle, 5.5, as if one and a half middling releases were in there too. One great single can't beat six great albums that way.
const ART={song:1/3,guest:.5,next:.8,mid:5.5,pull:1.5};
function artistFigure(rel,songs){
 let up=ART.mid*ART.pull,dn=ART.pull;
 for(const L of [rel,songs])[...L].sort((a,b)=>b.w-a.w||b.v-a.v).forEach((x,i)=>{const w=x.w*ART.next**i;up+=w*x.v;dn+=w});
 return up/dn;
}
function topArtists(){
 const M=new Map(),add=(n,list,x)=>{const q=plain(n);if(VARIOUS.test(n))return;const e=M.get(q)||M.set(q,{q,n,a:[],s:[]}).get(q);if(!e[list].some(y=>y.id===x.id))e[list].push(x)};
 // a single is one song, so it counts like one
 for(const [id,p] of RI.a){const r=item('a',id);if(!r)continue;for(const n of artistsOf(r.a))add(n,'a',{id,no:p.no,v:p.score,w:/^Single/.test(typeOf(r))?ART.song:1})}
 // whoever comes first on a song, or has the release, counts in full. The others are guests.
 for(const [id,p] of RI.s){const s=item('s',id);if(!s)continue;const own=new Set(artistsOf(relOf(s).a).map(plain));artistsOf(s.a).forEach((n,i)=>add(n,'s',{id,no:p.no,v:p.score,w:ART.song*(!i||own.has(plain(n))?1:ART.guest)}))}
 const L=[...M.values()];for(const e of L){e.a.sort((x,y)=>x.no-y.no);e.s.sort((x,y)=>x.no-y.no);e.v=artistFigure(e.a,e.s)}
 return L.sort((x,y)=>y.v-x.v||y.a.length-x.a.length||y.s.length-x.s.length||coll.compare(x.n,y.n));
}
const FEW=30; // fewer ranked than this and the order can still change a lot
function artistItems(e,k){
 const L=e[k],all=fun.artAll.has(k+e.q),use=all||L.length<=8?L:L.slice(0,6);if(!L.length)return '';
 return '<h4>'+(k==='s'?'Songs':'Releases')+'</h4><ol class="ai">'+use.map(x=>{const y=item(k,x.id);return '<li><span class="no">#'+num(x.no)+'</span><span><b>'+esc(y.n)+'</b>'+(k==='a'&&y.y>0?' <small>'+y.y+'</small>':k==='s'&&x.w<ART.song?' <small>as a guest</small>':'')+'</span></li>'}).join('')+'</ol>'+(use.length<L.length?'<button type="button" class="ln" data-fun-do="artmore" data-k="'+k+'">Show all '+num(L.length)+'</button>':'');
}
const artistBody=e=>artistItems(e,'a')+artistItems(e,'s')+'<button type="button" class="ln" data-fun-do="artlist">See everything by '+esc(e.n)+' in the list</button>';
function artistsDraw(){
 const b=$('funBody'),nA=RI.a.size,nS=RI.s.size,L=fun.arts=topArtists();
 if(!L.length){b.innerHTML='<p>Your artists line up here by themselves once you\'ve ranked some releases or songs.</p><div class="acts"><button type="button" class="solid" data-fun-do="start">Rank my music</button></div>';return}
 const n=fun.artN,row=(e,i)=>{const [k,x]=e.a.length?['a',e.a[0]]:['s',e.s[0]],y=item(k,x.id),on=fun.artOpen.has(e.q);
  return '<li><details data-art="'+i+'"'+(on?' open':'')+'><summary><span class="no">'+num(i+1)+'</span>'+cover(k,y)+'<span class="an"><b>'+esc(e.n)+'</b><small>'+[e.a.length&&many(e.a.length,'release'),e.s.length&&many(e.s.length,'song')].filter(Boolean).join(' and ')+' ranked</small></span></summary><div class="ab">'+(on?artistBody(e):'')+'</div></details></li>'};
 b.innerHTML='<p>An artist\'s place comes from how high their releases and songs sit in your rankings. The best ones count most, and a release counts as much as three songs.</p>'+
  (nA+nS<FEW&&!demo?'<p class="small">You\'ve only ranked '+[nA&&many(nA,'release'),nS&&many(nS,'song')].filter(Boolean).join(' and ')+' so far, so expect this to move around.</p>':'')+
  '<ol class="arts">'+L.slice(0,n).map(row).join('')+'</ol>'+(L.length>n?'<div class="acts"><button type="button" data-fun-do="artnext">Show '+num(Math.min(40,L.length-n))+' more</button></div>':'');
 for(const d of b.querySelectorAll('details'))d.ontoggle=()=>{const e=fun.arts[+d.dataset.art];if(d.open===fun.artOpen.has(e.q))return;d.open?fun.artOpen.add(e.q):fun.artOpen.delete(e.q);if(d.open)d.querySelector('.ab').innerHTML=artistBody(e)};
}
