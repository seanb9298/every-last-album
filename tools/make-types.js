// Makes docs/types/ from MusicBrainz's core database, which is free for anyone to use (CC0).
// 1. Take mbdump.tar.bz2 from the newest folder in https://data.metabrainz.org/pub/musicbrainz/data/fullexport/ and check it against SHA256SUMS.
// 2. Unpack these tables from it: artist, artist_alias, artist_credit_name, release_group, release_group_primary_type, release_group_secondary_type,
//    release_group_secondary_type_join, release, release_country, release_unknown_country, url, l_release_url.
//    With lbzip2: tar -I lbzip2 -xf mbdump.tar.bz2 mbdump/artist mbdump/url and so on.
// 3. node --max-old-space-size=8000 tools/make-types.js <the folder with those tables> <the day of the export, like 2026-12-16>, then node build.js
const fs=require('fs'),path=require('path'),readline=require('readline'),root=path.join(__dirname,'..'),{TLIST,textNumber,writeTypes}=require('../src/types.js');
const D=process.argv[2],DAY=process.argv[3],OUT=process.argv[4]||path.join(root,'docs','types');if(!D||!/^\d{4}-\d\d-\d\d$/.test(DAY||'')){console.log('node tools/make-types.js <folder> <day>');process.exit(1)}
// the same matching rules as the page, taken from its own source
const code=fs.readFileSync(path.join(root,'src/app.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'src/look.js'),'utf8'),rule=n=>code.split('\n').find(l=>l.startsWith('const '+n+'='));
const {plain,coreKey,joined}=new Function(['plain','bare','core','coreKey','joined'].map(rule).join('\n')+'\nreturn {plain,coreKey,joined}')();
const own=s=>Buffer.from(s).toString(); // a copy, so that the line it was cut from can go
const text=s=>s==='\\N'?'':s.includes('\\')?s.replace(/\\(.)/g,(_,c)=>c==='t'?'\t':c==='n'?'\n':c==='r'?'\r':c):own(s);
async function table(name,f){let n=0;for await(const l of readline.createInterface({input:fs.createReadStream(path.join(D,name),{highWaterMark:1<<20}),crlfDelay:Infinity})){f(l.split('\t'));n++}console.log(name,n.toLocaleString('en'),Math.round(process.uptime())+'s')}
(async()=>{
 const prim={},sec={},more={};await table('release_group_primary_type',r=>prim[r[0]]=r[1]);await table('release_group_secondary_type',r=>sec[r[0]]=r[1]);
 await table('release_group_secondary_type_join',r=>{const t=sec[r[1]];if(t==='Compilation')more[r[0]]=4;else if(t==='Mixtape/Street'&&more[r[0]]!==4)more[r[0]]=5});
 const kind=[],gName=[],gCred=[];await table('release_group',r=>{const i=+r[0],k=more[i]||{Album:1,EP:2,Single:3}[prim[r[4]]]||0;if(!k)return;kind[i]=k;gName[i]=text(r[2]);gCred[i]=+r[3]});
 // releases of each group, and days of each release, as chains of numbers, which take far less memory than lists
 const M=1<<24,relOf=new Int32Array(M),relName=[],relCred=new Int32Array(M),nextRel=new Int32Array(M),firstRel=new Int32Array(M);
 await table('release',r=>{const g=+r[4],i=+r[0];if(!kind[g])return;relOf[i]=g;const n=text(r[2]);relName[i]=n===gName[g]?gName[g]:n;relCred[i]=+r[3];nextRel[i]=firstRel[g];firstRel[g]=i});
 const firstDay=new Int32Array(M),nextDay=new Int32Array(M*2),dayOf=new Int32Array(M*2);let nd=0; // a day as the number 20161231, or 20160000 for only a year
 const day=(id,y,m,d)=>{if(!relOf[id]||y==='\\N')return;const x=y*10000+(m==='\\N'||d==='\\N'?0:m*100+ +d);for(let k=firstDay[id];k;k=nextDay[k])if(dayOf[k]===x)return;dayOf[++nd]=x;nextDay[nd]=firstDay[id];firstDay[id]=nd};
 await table('release_country',r=>day(+r[0],r[2],r[3],r[4]));await table('release_unknown_country',r=>day(+r[0],r[1],r[2],r[3]));
 const artist=[];await table('artist',r=>{artist[+r[0]]=text(r[2])});
 const alias=[];await table('artist_alias',r=>{const n=text(r[2]);if(/^\p{Script=Latin}/u.test(n)&&!/^\p{Script=Latin}/u.test(artist[+r[1]]||''))(alias[+r[1]]=alias[+r[1]]||[]).push(n)}); // Spotify often has the Latin spelling
 const cred=[];await table('artist_credit_name',r=>{(cred[+r[0]]=cred[+r[0]]||[]).push([text(r[3]),+r[2],+r[1]])});
 const names=c=>{const L=(cred[c]||[]).sort((a,b)=>a[2]-b[2]),S=new Set();for(const [n,a] of L){S.add(plain(n));S.add(plain(artist[a]));for(const x of alias[a]||[])S.add(plain(x))}if(L.length>1)S.add(joined(L.map(x=>x[0]).join(', ')).trim());S.delete('');return S};
 const spot=[];await table('url',r=>{const m=/^https:\/\/open\.spotify\.com\/album\/([A-Za-z0-9]{22})$/.exec(r[2]);if(m)spot[+r[0]]=own(m[1])});
 // every number with its kind, as one sortable whole number
 let N=new Float64Array(1<<24),n=0;const push=(s,k)=>{if(n===N.length){const M=new Float64Array(n*2);M.set(N);N=M}N[n++]=textNumber(s)*8+k};
 await table('l_release_url',r=>{const s=spot[+r[3]],g=relOf[+r[2]];if(s&&g){push('s|'+s,kind[g])}});const nSpot=n;
 const each=f=>{for(let g=0;g<kind.length;g++){if(!kind[g])continue;const P=new Set(),add=(t,c)=>{const k=coreKey(t);if(k)for(const a of names(c))P.add(k+'|'+a)};add(gName[g],gCred[g]);for(let i=firstRel[g];i;i=nextRel[i])if(relName[i]!==gName[g]||relCred[i]!==gCred[g])add(relName[i],relCred[i]);f(g,P)}};
 each((g,P)=>{for(const s of P)push(s,kind[g])});console.log('names',(n-nSpot).toLocaleString('en'),'Spotify albums',nSpot.toLocaleString('en'),Math.round(process.uptime())+'s');
 // names that belong to several kinds of release
 const tidy=()=>{const S=N.subarray(0,n).sort(),both=new Set();let i=0,c=0;while(i<n){const h=Math.floor(S[i]/8);let k=S[i]%8,j=i+1;while(j<n&&Math.floor(S[j]/8)===h){if(S[j]%8!==k)k=0;j++}if(!k)both.add(h);S[c++]=h*8+k;i=j}return [S.slice(0,c),both]};
 let [L,both]=tidy();console.log('different',L.length.toLocaleString('en'),'with several kinds',both.size.toLocaleString('en'));
 N=new Float64Array(L.length+(1<<22));N.set(L);n=L.length;
 each((g,P)=>{for(const s of P){if(!both.has(textNumber(s)))continue;const D=new Set();for(let i=firstRel[g];i;i=nextRel[i])for(let k=firstDay[i];k;k=nextDay[k]){const d=String(dayOf[k]).padStart(8,'0');D.add(d.slice(0,4));if(!d.endsWith('00'))D.add(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6))}for(const d of D)push(s+'|'+d,kind[g])}});
 [L]=tidy();const span=2**TLIST.bits/TLIST.parts,parts=Array.from({length:TLIST.parts},()=>[]);for(const x of L){const h=Math.floor(x/8),p=Math.floor(h/span);parts[p].push([h-p*span,x%8])}
 fs.mkdirSync(OUT,{recursive:true});let size=0;parts.forEach((P,i)=>{const b=writeTypes(P);size+=b.length;fs.writeFileSync(path.join(OUT,String(i).padStart(2,'0')+'.bin'),b)});
 fs.writeFileSync(path.join(OUT,'about.json'),JSON.stringify({from:'MusicBrainz core data, CC0',day:DAY,entries:L.length,bytes:size})+'\n');
 console.log('entries',L.length.toLocaleString('en'),'size',(size/1e6).toFixed(1)+' MB',Math.round(process.uptime())+'s');
})();
