// the figure behind Top artists, on made-up tastes. Run: node tests/artists.js
const fs=require('fs'),path=require('path'),src=fs.readFileSync(path.join(__dirname,'../src/artists.js'),'utf8');
const pick=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b));
const {fig,ART}=new Function(pick('const ART=','function topArtists')+';return {fig:artistFigure,ART}')();
let bad=0;const ok=(t,c,x='')=>{console.log((c?'ok   ':'FAIL ')+t+(x===''?'':' '+x));if(!c)bad++};
const R=(...v)=>v.map(v=>({v,w:1})),T=(...v)=>v.map(v=>({v,w:ART.song})),G=(...v)=>v.map(v=>({v,w:ART.song*ART.guest})),n=(k,v)=>Array(k).fill(v);
const above=(t,a,b)=>ok(t,fig(...a)>fig(...b),fig(...a).toFixed(2)+' over '+fig(...b).toFixed(2));
above('six loved albums beat one loved single',[R(9.5,9,8.5,8,7.5,7),[]],[T(10),[]]);
above('six loved albums beat the one best album',[R(9.5,9,8.5,8,7.5,7),[]],[R(10),[]]);
above('two loved albums beat twenty middling ones',[R(9,8.5),[]],[R(...n(20,5.5)),[]]);
above('three loved albums beat forty fine songs',[R(9,8.5,8),[]],[[],T(...n(40,5.5))]);
above('fifteen loved songs beat one loved album',[[],T(...n(15,9))],[R(9),[]]);
above('one loved album beats one loved song',[R(9),[]],[[],T(9)]);
above('an album and its songs beat the album alone',[R(9),T(9,8.5,8)],[R(9),[]]);
above('a song of their own beats a guest spot',[[],T(9)],[[],G(9)]);
above('five loved albums and three flops beat one loved album',[R(9.5,9,8.5,8,7.5,3,2,2),[]],[R(9),[]]);
above('five loved albums beat the same five and three flops',[R(9.5,9,8.5,8,7.5),[]],[R(9.5,9,8.5,8,7.5,3,2,2),[]]);
above('one middling album beats three disliked',[R(5),[]],[R(2,2,2),[]]);
// moving something up never lowers its artist
let r=7;const rnd=()=>(r=(r*48271)%2147483647)/2147483647,norm=()=>Math.sqrt(-2*Math.log(rnd()))*Math.cos(6.283185*rnd());
let down=0;for(let i=0;i<20000;i++){const mk=q=>Array.from({length:Math.floor(rnd()*q)},()=>({v:1+9*rnd(),w:[1,1/3,1/6][Math.floor(rnd()*3)]})),a=mk(8),b=mk(12),was=fig(a,b),L=rnd()<.5&&a.length?a:b;if(!L.length)continue;const x=L[Math.floor(rnd()*L.length)];x.v=Math.min(10,x.v+rnd()*4);if(fig(a,b)<was-1e-9)down++}
ok('moving something up never lowers its artist',down===0);
// tastes: every artist has a real standing, releases and songs scatter around it, and people save more by those they like. As in a real library, many artists have one song and a few have dozens
const rank=(L,f)=>[...L].sort((a,b)=>f(b)-f(a)),mean=L=>L.reduce((s,x)=>s+x,0)/L.length;
const score=(L)=>{const S=[...L].sort((a,b)=>b.q-a.q),cut=[.45,.85,1],B=[[6.7,10],[3.4,6.6],[1,3.3]];let i=0;cut.forEach((c,t)=>{const e=Math.round(c*S.length),n=e-i,[lo,hi]=B[t];for(let j=0;i<e;i++,j++)S[i].v=hi-(hi-lo)*(j+.5)/n})};
const ways={'plain average':e=>mean([...e.a,...e.s].map(x=>x.v)),'plain sum':e=>[...e.a,...e.s].reduce((s,x)=>s+x.v*x.w,0),'this one':e=>fig(e.a,e.s)},res={};for(const w in ways)res[w]=[0,0];
const runs=150;for(let t=0;t<runs;t++){
 const E=Array.from({length:250},()=>({z:norm(),k:Math.exp(1.1*norm()),a:[],s:[]})),A=[],S=[];
 for(const e of E){const many=(b)=>Math.floor(-Math.log(rnd())*b*e.k*Math.exp(.45*e.z));for(let i=many(.5);i>0;i--){const x={q:e.z+.8*norm(),w:1};e.a.push(x);A.push(x)}for(let i=many(1.2);i>0;i--){const x={q:e.z+norm(),w:1/3};e.s.push(x);S.push(x)}}
 score(A);score(S);const L=E.filter(e=>e.a.length+e.s.length),real=rank(L,e=>e.z),top=new Set(real.slice(0,10));
 for(const w in ways){const g=rank(L,ways[w]),at=new Map(g.map((e,i)=>[e,i]));res[w][0]+=g.slice(0,10).filter(e=>top.has(e)).length/runs;const N=L.length;let d=0;real.forEach((e,i)=>d+=(i-at.get(e))**2);res[w][1]+=(1-6*d/(N*(N*N-1)))/runs}
}
for(const w in res)console.log('     '+w+': '+res[w][0].toFixed(1)+' of the real top 10, order agrees '+res[w][1].toFixed(2));
// an average does about as well here, but it puts one loved single over six loved albums, which the cases above rule out
ok('far closer to the real favorites than a sum, and near an average',res['this one'][0]>res['plain sum'][0]+1&&res['this one'][1]>res['plain average'][1]-.05);
process.exitCode=bad?1:0;
