// Runs first. The page can also open itself in a small sealed frame ("?lookup") that asks Deezer about one release at a time.
// Deezer answers with a script, so that script only ever runs in the frame, which can't reach this page's data or storage.
(()=>{'use strict';
const look=location.search==='?lookup'&&parent!==self,main=document.currentScript.dataset.main;
const rule=document.createElement('meta');rule.httpEquiv='Content-Security-Policy';
rule.content=look?"default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; script-src "+main+" https://api.deezer.com":'script-src '+main; // only the frame may load from Deezer
document.head.append(rule);
if(!look)return;
window.lookupFrame=true;
const text=x=>typeof x==='string'?x.slice(0,400):'',clean=x=>({id:Number(x.id)||0,title:text(x.title),artist:text(x.artist&&x.artist.name),type:text(x.record_type),tracks:Number(x.nb_tracks)||0,date:text(x.release_date),im:/^[0-9a-f]{32}$/.test(x.md5_image)?x.md5_image:''});
addEventListener('message',e=>{
 if(e.source!==parent||!e.data||typeof e.data.n!=='number')return;
 const {n,q,album}=e.data,name='answer'+n,s=document.createElement('script');let t=0;
 const reply=m=>{clearTimeout(t);s.remove();window[name]=()=>{};parent.postMessage({n,...m},'*')};
 window[name]=d=>reply(!d||d.error?{fail:d&&d.error&&d.error.code===4?'busy':'none'}:{items:(album?[d]:Array.isArray(d.data)?d.data:[]).slice(0,40).map(clean)});
 s.onerror=()=>reply({fail:'offline'});t=setTimeout(()=>reply({fail:'offline'}),20000);
 s.src='https://api.deezer.com/'+(album?'album/'+Number(album)+'?':'search/album?limit=40&q='+encodeURIComponent(String(q))+'&')+'output=jsonp&callback='+name;
 document.head.append(s);
});
parent.postMessage({ready:true},'*');
})();
