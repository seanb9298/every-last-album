// made-up files in Exportify's real format (names and columns taken from its source)
const JSZip=require('jszip'),fs=require('fs');
process.chdir(process.argv[2]); // folder to write to
const q=v=>'"'+String(v).replace(/"/g,'""')+'"',csv=r=>r.map(x=>x.map(q).join(',')).join('\n')+'\n';
const T=['Track URI','Track Name','Artist URI(s)','Artist Name(s)','Album URI','Album Name','Album Artist URI(s)','Album Artist Name(s)','Album Release Date','Album Image URL','Disc Number','Track Number','Track Duration (ms)','Track Preview URL','Explicit','Popularity','ISRC','Added By','Added At'];
const TD=T.map((x,i)=>'Spalte '+i),A=['Album URI','Album Name','Album Artist URI(s)','Album Artist Name(s)','Album Type','Album Release Date','Total Tracks','Label','UPC','Popularity','Album Image URL','Added At'];
const id=(p,n)=>(p+String(n).padStart(6,'0')).padEnd(22,'x');
const tr=(n,al,no,date,add)=>['spotify:track:'+id('T',n),n===3?'Say "hi", <b>you</b>\nagain':'Song '+n,'spotify:artist:a','Tyler\\, Test, Guest '+n%5,al==null?'':'spotify:album:'+id('A',al),'Album, '+al,'spotify:artist:a',al%2?'Tyler\\, Test':'Band '+al,date,'https://i.scdn.co/image/ab67616d'+al,1,no,200000+n,'',false,5,'X','',add];
const al=(n,type,tot,date)=>['spotify:album:'+id('A',n),'Album, '+n,'spotify:artist:a','Band '+n,type,date,tot,'L','1',5,'https://i.scdn.co/image/ab67616d'+n,'2020-01-0'+(n%9+1)+'T00:00:00Z'];
const dates=['1999-05-04','2001','2010-07','2024-12-31'];
const liked=n=>Array.from({length:n},(_,i)=>tr(i,i%40,i%12+1,dates[i%40%4],'20'+(10+i%15)+'-03-04T10:00:00Z'));
const saved=[al(1,'album',12,'2001'),al(2,'compilation',30,'2010-07'),al(3,'single',5,'2024-12-31'),al(4,'single',2,'1999-05-04'),al(90,'album',9,'1987-01-01')];
const by=(u,r)=>{r[17]='spotify:user:'+u;return r};
const local=['spotify:local:x','Local song','','Me','','null','','','','',0,0,1000,'',false,0,'','','1970-01-01T00:00:00Z'];
(async()=>{
 const w=async(f,o)=>{const z=new JSZip();for(const k in o)z.file(k,o[k]);fs.writeFileSync(f,await z.generateAsync({type:'nodebuffer',compression:f==='mine.zip'?'DEFLATE':'STORE'}))};
 const mine={'road_trip.csv':csv([T,by('me',tr(0,0,1,'1999-05-04','2015-01-01T00:00:00Z')),by('me',tr(500,95,1,'2015-02-02','2015-01-01T00:00:00Z')),local]),'road_trip (1).csv':csv([T,by('me',tr(501,95,2,'2015-02-02','2015-01-01T00:00:00Z'))]),'liked_songs.csv':csv([T,by('me',tr(502,96,2,'2015-02-02','2015-01-01T00:00:00Z'))]),'empty.csv':csv([T])};
 await w('all.zip',{'liked.csv':csv([T,...liked(300)]),'saved_albums.csv':csv([A,...saved]),'followed.csv':csv([T,by('friend',tr(600,97,1,'2015-02-02','2015-01-01T00:00:00Z'))]),'by_spotify.csv':csv([T,by('',tr(601,98,1,'2015-02-02','2015-01-01T00:00:00Z'))]),...mine});
 await w('mine.zip',mine);
 await w('german.zip',{'liked.csv':csv([TD,...liked(30)]),'saved_albums.csv':csv([A.map((x,i)=>'S'+i),...saved])});
 await w('big.zip',{'liked.csv':csv([T,...Array.from({length:12000},(_,i)=>tr(i,i%6000,i%12+1,'2001-02-03','2015-01-01T00:00:00Z'))]),'saved_albums.csv':csv([A,...saved])});
 fs.writeFileSync('bad.zip','nope');
 const play=(al,ms,ts)=>({ts,ms_played:ms,master_metadata_album_album_name:al,master_metadata_album_artist_name:'Band 2'});
 await w('history.zip',{'x/Streaming_History_Audio_2024.json':JSON.stringify([play('Album, 2',60000,'2024-01-01T00:00:00Z'),play('Album, 2',60000,'2024-02-01T00:00:00Z'),play('Never Saved',60000,'2024-02-01T00:00:00Z'),play(null,1,'2024-02-01T00:00:00Z')])});
})();
(async()=>{ // duplicate releases: each case has its own title; "want" is how many rows should be left
 const rows=[],sv=[];let n=9000;const L=(title,alb,date,no,song)=>{const t=tr(++n,alb,no,date,'2020-01-01T00:00:00Z');t[1]=song;t[5]=title;t[7]='Dup Band';rows.push(t)};
 const SV=(title,alb,date,tot,type)=>{const a=al(alb,type,tot,date);a[1]=title;a[3]='Dup Band';sv.push(a)};
 L('Same Day',1001,'2020-05-05',2,'a');L('same day!',1002,'2020-05-05',4,'b');                 // merge -> 1
 L('Fun',1003,'2020-05-05',1,'fun');L('Fun (Loft Remix)',1004,'2020-05-05',1,'fun');            // stay -> 2
 SV('Counts Differ',1005,'2020-05-05',10,'album');SV('Counts Differ',1006,'2020-05-05',12,'album'); // 2
 L('Title Track',1007,'2020-02-02',1,'title track');L('Title Track',1008,'2020-06-02',1,'title track'); // single then album -> 2
 L('Shared Three',1009,'2020-02-02',3,'s');L('Shared Three',1010,'2020-06-02',3,'s');           // 1
 L('Clash',1011,'2020-02-02',3,'x');L('Clash',1012,'2020-02-02',3,'y');                         // 2
 L('Moved',1013,'2020-02-02',3,'x');L('Moved',1014,'2020-02-02',5,'x');                         // 2
 L('Placeholder',1015,'2020-01-01',3,'x');L('Placeholder',1016,'2020-01-01',5,'y');             // 2
 SV('Triple',1017,'2020-02-02',9,'album');L('Triple',1018,'2020-02-02',3,'x');L('Triple',1019,'2020-02-02',5,'y'); // 1
 SV('Old Reissue',1020,'2010-02-02',9,'album');SV('Old Reissue',1021,'2020-02-02',9,'album');   // 2
 SV('Too Many',1022,'2020-02-02',9,'album');L('Too Many',1023,'2020-02-02',14,'z');             // 2
 SV('Saved Twice',1024,'2020-02-02',9,'album');SV('Saved Twice',1025,'2020-12-02',9,'album');   // 1
 const z=new JSZip();z.file('liked.csv',csv([T,...rows]));z.file('saved_albums.csv',csv([A,...sv]));fs.writeFileSync('dup.zip',await z.generateAsync({type:'nodebuffer'}));
 const y=new JSZip();const p1=tr(9900,1002,6,'2020-05-05','2020-01-01T00:00:00Z');p1[5]='same day!';p1[7]='Dup Band';y.file('mix.csv',csv([T,p1]));fs.writeFileSync('dupmix.zip',await y.generateAsync({type:'nodebuffer'}));
})();
