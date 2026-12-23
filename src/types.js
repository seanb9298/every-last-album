// ---------- the list of types that comes with the site ----------
// docs/types/ holds what MusicBrainz knew on one day, made by tools/make-types.js. It has no titles in it, only a number for each "title|artist" and for each
// Spotify album, with the type. The page fetches the whole list whatever the library holds, and looks things up in it here, so nothing about a library is sent.
const TLIST={bits:38,parts:32,kinds:['','Album','EP','Single','Compilation','Mixtape']}; // kind 0: several kinds of release have that name, so the day or the year has to settle it
// a whole number under 2^38 for a text (cyrb53, cut short)
function textNumber(s){
 let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
 a=Math.imul(a^(a>>>16),2246822507);a^=Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507);b^=Math.imul(a^(a>>>13),3266489909);
 return Math.floor((4294967296*(2097151&b)+(a>>>0))/32768);
}
// One file: the letters EL, how many entries, then k, then for each entry in order the distance from the one before (its high part as that many 1s and a 0, its low k bits) and 3 bits of kind
function readTypes(buf,want){ // want: number (without the part) -> anything. Gives number -> kind for the ones that are there
 const d=new Uint8Array(buf),out=new Map();if(d.length<7||d[0]!==69||d[1]!==76)throw new Error('not a list');const n=new DataView(buf).getUint32(2),k=d[6];let p=7,acc=0,have=0,at=0;
 const bits=c=>{let r=0;while(c>0){if(!have){acc=d[p++];have=8}const t=Math.min(c,have);r=r*(1<<t)+((acc>>(have-t))&((1<<t)-1));have-=t;c-=t}return r},K=2**k;
 for(let i=0;i<n;i++){
  let q=0;for(;;){if(!have){acc=d[p++];have=8}have--;if(!(acc>>have&1))break;q++}
  at+=q*K+bits(k);const t=bits(3);if(want.has(at))out.set(at,t);
 }
 return out;
}
// what a release may be called in the list, the surest first: [text, whether that settles it even when the one song here shares the release's name]
function askTypes(r,{coreKey,plain,joined}){
 const L=[];for(const i of r.ids||[r.i])if(/^[A-Za-z0-9]{22}$/.test(i))L.push(['s|'+i,true]);
 const t=coreKey(r.n),P=String(r.a||'').split(', '),who=new Set([plain(P[0]),joined(P[0]).trim(),joined(P.slice(0,2).join(', ')).trim(),joined(P.join(', ')).trim()]);who.delete('');if(!t)return L;
 for(const w of who){const k=t+'|'+w;if(r.day)L.push([k+'|'+r.day,true]);L.push([k,false]);if(r.y>0)L.push([k+'|'+r.y,false])}
 return L;
}
function writeTypes(L){ // L: [number, kind] in order
 const n=L.length,mean=n?(L[n-1][0]+1)/n:1,k=Math.max(0,Math.floor(Math.log2(mean*.7))),K=2**k,out=[];let acc=0,have=0,last=0;
 const bit=b=>{acc=acc<<1|b;if(++have===8){out.push(acc);acc=have=0}},bits=(x,c)=>{for(let i=c-1;i>=0;i--)bit(Math.floor(x/2**i)%2)};
 for(const [x,t] of L){const g=x-last;last=x;for(let q=Math.floor(g/K);q>0;q--)bit(1);bit(0);bits(g%K,k);bits(t,3)}
 while(have)bit(1);
 const b=Buffer.alloc(7+out.length);b.write('EL');b.writeUInt32BE(n,2);b[6]=k;b.set(out,7);return b;
}
if(typeof module!=='undefined')module.exports={TLIST,textNumber,readTypes,writeTypes,askTypes};
