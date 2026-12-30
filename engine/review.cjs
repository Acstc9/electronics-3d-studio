'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const json=file=>JSON.parse(fs.readFileSync(file,'utf8'));
function checkLock(dir){
  const manifest=path.join(dir,'studio.lock.json');
  if(!fs.existsSync(manifest))throw Error('Missing Studio runtime lock. Sync the engine first.');
  const lock=json(manifest);
  for(const [file,hash] of Object.entries(lock.files)){
    const actual=createHash('sha256').update(fs.readFileSync(path.join(dir,file))).digest('hex');
    if(actual!==hash)throw Error(file+' differs from the Studio runtime. Edit the component in Studio, then sync.');
  }
  return lock;
}
function review(folder,engine=__dirname,preview=false,lock=null){
  const modules=json(path.join(folder,'modules.json'));
  if(!Array.isArray(modules)||new Set(modules).size!==modules.length)throw Error('List each component once in modules.json.');
  for(const m of modules){
    if(typeof m!=='string'||!/^[a-z0-9-]+$/.test(m)||!fs.existsSync(path.join(engine,m+'.js')))
      throw Error('Unknown component: '+m+' in '+path.basename(folder));
  }
  if(preview)return modules;
  const file=path.join(folder,'reuse.json');
  if(!fs.existsSync(file))throw Error('Missing reuse.json for '+path.basename(folder));
  const {promoted,local}=json(file);
  if(!Array.isArray(promoted)||typeof local!=='string'||!local.trim()||/^(TODO|pending|TBD)\b/i.test(local))
    throw Error('Review reuse.json. List new Studio components in promoted, or [] if none. Describe what remains in this scene.');
  for(const m of promoted){
    if(!modules.includes(m)||(lock&&!Object.hasOwn(lock.files,m+'.js')))
      throw Error('Promoted module must be in Studio and in modules.json: '+m);
  }
  return modules;
}
module.exports={checkLock,review};
