'use strict';
// The course can build offline with a pinned snapshot of the shared runtime.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const engine=path.resolve(__dirname,'../engine');
const dest=process.argv[2]&&path.resolve(process.argv[2],'engine');
if(!dest||!fs.existsSync(path.join(dest,'models.json'))||dest===engine)throw Error('Usage: node scripts/sync.cjs <3d-silicon directory> [--check]');
const check=process.argv.includes('--check');
const source='https://github.com/Acstc9/electronics-3d-studio';
const lock={source,version:require('../package.json').version,files:{}};
const digest=b=>createHash('sha256').update(b).digest('hex');
const target=path.join(dest,'studio.lock.json');
const previous=fs.existsSync(target)?JSON.parse(fs.readFileSync(target,'utf8')):null;
const old=previous?.files??{};
const writes=[];
for(const rel of fs.readdirSync(engine,{recursive:true}).sort()){
  const name=rel.split(path.sep).join('/'),file=path.join(engine,name);
  if(!fs.statSync(file).isFile()||!/(\.c?js|\.css|\.html|LICENSE.txt)$/.test(name)||name.startsWith('gds'))continue;
  const bytes=fs.readFileSync(file),out=path.join(dest,name);
  const hash=digest(bytes);
  lock.files[name]=hash;
  if(fs.existsSync(out)){
    const prior=digest(fs.readFileSync(out));
    if(prior===hash)continue;
    if(prior!==old[name])throw Error('Review course edits before syncing '+name);
  }
  writes.push([out,bytes]);
}
// A packaging-only release does not change the course's pinned renderer.
if(previous?.source===source && previous.version && JSON.stringify(old)===JSON.stringify(lock.files))
  lock.version=previous.version;
const text=JSON.stringify(lock,null,2)+'\n';
if(check){
  if(writes.length||!fs.existsSync(target)||fs.readFileSync(target,'utf8')!==text)throw Error('Studio snapshot needs a sync.');
}else{
  for(const [out,bytes] of writes){fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,bytes);}
  fs.writeFileSync(target,text);
}
console.log('Studio '+lock.version+' · '+Object.keys(lock.files).length+' shared files · '+writes.length+' changes');
