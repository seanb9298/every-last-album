// Sorting by comparing. It knows nothing about the page: items are ids, and an answer is [n, ...ids]:
// the first n ids in order of preference, all of them above the rest. [0, a, b] means "too close to call".
const linksOf=a=>{const L=a.slice(1),n=a[0],P=[];for(let i=0;i<Math.max(n,1);i++)for(let j=i+1;j<L.length;j++)P.push([L[i],L[j],n>0]);return P};
class Sort{
 // ids: what to sort. answers: everything said so far. keep: true when ids already stand in an order worth keeping where nothing says otherwise
 constructor(ids,answers,keep,size=6){
  const n=this.n=ids.length;this.ids=ids;this.size=size;this.keep=keep;this.at=new Map(ids.map((x,i)=>[x,i]));this.seen=new Int32Array(n);this.pair=new Map();
  for(const a of answers){for(const x of a.slice(1))if(this.at.has(x))this.seen[this.at.get(x)]++;
   for(const [p,q,sure] of linksOf(a)){const x=this.at.get(p),y=this.at.get(q);if(x===undefined||y===undefined)continue;const k=this.key(x,y);this.pair.delete(k);this.pair.set(k,[x,y,sure])}} // the latest word on a pair counts
  const P=[...this.pair.values()].filter(p=>p[2]),start=Float64Array.from(ids,(_,i)=>keep&&n>1?1-2*i/(n-1):0);
  this.v=this.strengths(P,start);this.arrange(P);
 }
 key(a,b){return Math.min(a,b)*this.n+Math.max(a,b)}
 knows(a,b){return this.pair.has(this.key(a,b))}
 // how strong each item looks from all the answers together (Bradley-Terry), pulled gently toward where it started
 strengths(P,start){
  const n=this.n,v=Float64Array.from(start),g=new Float64Array(n),h=new Float64Array(n);
  for(let r=0;r<25;r++){
   for(let i=0;i<n;i++){g[i]=(start[i]-v[i])*.12;h[i]=.12}
   for(const [a,b] of P){const p=1/(1+Math.exp(v[b]-v[a])),w=p*(1-p);g[a]+=1-p;g[b]-=1-p;h[a]+=w;h[b]+=w}
   for(let i=0;i<n;i++)v[i]+=Math.max(-1,Math.min(1,.8*g[i]/h[i]));
  }
  return v;
 }
 // an order that agrees with every answer, the strongest first where the answers leave a choice. Answers that go round in a circle are cut at the strongest.
 arrange(P){
  const n=this.n,deg=new Int32Array(n),out=this.out=Array.from({length:n},()=>[]);for(const [a,b] of P){out[a].push(b);deg[b]++}
  const by=Array.from({length:n},(_,i)=>i);if(!this.keep)by.sort((a,b)=>this.v[b]-this.v[a]||a-b);const pos=new Int32Array(n);by.forEach((x,i)=>pos[x]=i);
  const open=[],put=x=>{let lo=0,hi=open.length;while(lo<hi){const m=(lo+hi)>>1;pos[open[m]]>pos[x]?lo=m+1:hi=m}open.splice(lo,0,x)}; // the best is last
  for(const x of by)if(!deg[x])put(x);
  const done=new Uint8Array(n),order=this.order=[];let from=0;
  while(order.length<n){
   let x=open.pop();if(x===undefined){while(done[by[from]])from++;x=by[from]}
   if(done[x])continue;done[x]=1;order.push(x);for(const y of out[x])if(!done[y]&&--deg[y]===0)put(y);
  }
 }
 open(){const o=this.order,H=[];for(let i=1;i<o.length;i++)if(!this.knows(o[i-1],o[i]))H.push(i);return H} // neighbors nobody has compared
 // everything known to be below each item, by any chain of answers
 below(){
  const w=(this.n+31)>>5,R=new Uint32Array(this.n*w);
  for(let i=this.n-1;i>=0;i--){const x=this.order[i];for(const y of this.out[x]){R[x*w+(y>>5)]|=1<<(y&31);for(let k=0;k<w;k++)R[x*w+k]|=R[y*w+k]}}
  return (a,b)=>R[a*w+(b>>5)]>>>(b&31)&1;
 }
 // the most useful question left: up to six items that look alike and whose order isn't known yet. null when every neighbor has been compared
 next(){
  const o=this.order,H=this.open();if(!H.length)return null;
  const under=this.below(),known=(a,b)=>under(a,b)||under(b,a)||this.knows(a,b),tries=Math.min(H.length,24);let best=null,top=-1;
  for(let t=0;t<tries;t++){
   const i=H[Math.floor((t+.5)*H.length/tries)],G=[o[i-1],o[i]];
   for(let d=1;d<=60&&G.length<this.size;d++)for(const j of [i+d,i-1-d])if(j>=0&&j<this.n&&G.length<this.size&&G.every(g=>!known(g,o[j])))G.push(o[j]);
   let bits=0,seen=0;for(let f=2;f<=G.length;f++)bits+=Math.log2(f);for(const x of G)seen+=this.seen[x];
   const s=bits/(G.length===2?1:G.length)-.02*seen/G.length;if(s>top){top=s;best=G} // what it tells for each tap it takes
  }
  return best.map(x=>this.ids[x]);
 }
 result(){return this.order.map(i=>this.ids[i])}
}
// Put new items into a list that already has an order, by asking about the middle and halving. tell(a, b): 1 when a goes above b, -1 below, 0 too close, undefined not asked.
// run: the new items are in order themselves, so the middle one goes first and hems in the others. most: how many to place by asking; the rest go in between by proportion.
function fitIn(list,items,run,most,tell){
 const cur=list.slice(),n=items.length,at=new Array(n).fill(-1),turns=[];
 if(run){const Q=[[0,n-1]];while(Q.length){const [a,b]=Q.shift();if(a>b)continue;const m=(a+b)>>1;turns.push(m);Q.push([a,m-1],[m+1,b])}}else for(let i=0;i<n;i++)turns.push(i);
 let ask=null,placed=0;
 for(const m of turns.slice(0,most)){
  let lo=0,hi=cur.length;if(run)for(let i=0;i<n;i++)if(at[i]>=0){const p=cur.indexOf(items[i]);if(i<m)lo=Math.max(lo,p+1);else hi=Math.min(hi,p)}
  while(lo<hi){const c=(lo+hi)>>1,t=tell(items[m],cur[c]);if(t===undefined){ask=[items[m],cur[c]];break}if(t===0){lo=hi=c+1}else if(t>0)hi=c;else lo=c+1}
  if(ask){ask.left=Math.ceil(Math.log2(hi-lo+1));break}
  cur.splice(lo,0,items[m]);at[m]=1;placed++;
 }
 const out=cur.map((x,i)=>[i,x,0]);let last=-1,p0=-1;
 const pos=i=>cur.indexOf(items[i]);
 for(let i=0;i<=n;i++)if(i===n||at[i]>=0){const p=i===n?cur.length:pos(i);for(let j=last+1;j<i;j++)out.push([run?p0+(p-p0)*(j-last)/(i-last):cur.length/2,items[j],j+1]);last=i;p0=p}
 return {ask,placed,of:Math.min(most,n),out:out.sort((a,b)=>a[0]-b[0]||a[2]-b[2]).map(x=>x[1])};
}
if(typeof module!=='undefined')module.exports={Sort,fitIn,linksOf};
