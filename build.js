// Puts src/ together into one file: docs/index.html. Run: node build.js
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const src=f=>fs.readFileSync(path.join(__dirname,'src',f));
const part=f=>src(f).toString().trim().replace(/\nfunction writeTypes[^]*$/,'').replace(/\nif\(typeof module.*$/,'');
// the day of the list of types, if there is one
const about=path.join(__dirname,'docs','types','about.json'),tday=fs.existsSync(about)?JSON.parse(fs.readFileSync(about)).day:'';
const js=src('app.js').toString().trim().replace('//%SORT%',()=>part('sort.js')).replace('//%LOOK%',()=>part('look.js')).replace('//%TYPES%',()=>part('types.js')).replace('%TDAY%',()=>tday).replace('//%RANK%',()=>part('rank.js')).replace('//%MOVE%',()=>part('move.js')).replace('//%EXTRAS%',()=>part('extras.js')).replace('//%ARTISTS%',()=>part('artists.js')).replace('%COMMAS%',()=>JSON.stringify(part('commas.txt').split('\n'))),boot=src('boot.js').toString().trim(),font='data:font/woff2;base64,'+src('archivo.woff2').toString('base64');
const sha=s=>"'sha256-"+crypto.createHash('sha256').update(s).digest('base64')+"'";
// boot.js then tightens this: only the sealed lookup frame may load anything from Deezer
const csp=["default-src 'none'","script-src "+sha(boot)+' '+sha(js)+' https://api.deezer.com',"style-src 'unsafe-inline'","img-src https://i.scdn.co https://coverartarchive.org https://archive.org https://*.archive.org data:","connect-src 'self' https://musicbrainz.org","font-src data:","frame-src 'self' file:","base-uri 'none'","form-action 'none'"].join('; ');
new Function(js); // stops here if the script has a typo
if(/<\/script/i.test(js+boot))throw new Error('the scripts must not contain a closing script tag');
const css=src('style.css').toString().replace(/\/\*[^]*?\*\//g,'').replace(/\n\s*/g,'\n').trim();
const day=tday&&new Date(tday+'T12:00:00').toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'});
const out=src('index.html').toString().replace('%TDAY%',()=>day).replace('%DEEZER%',()=>'data:image/png;base64,'+src('deezer.png').toString('base64')).replace('%CSP%',()=>csp).replace('%CSS%',()=>css.replace('%FONT%',()=>font)).replace('%MAIN%',()=>sha(js)).replace('%BOOT%',()=>boot).replace('%JS%',()=>js);
fs.mkdirSync(path.join(__dirname,'docs'),{recursive:true});fs.writeFileSync(path.join(__dirname,'docs','index.html'),out);
console.log('docs/index.html',Math.round(out.length/1024)+' KB');
