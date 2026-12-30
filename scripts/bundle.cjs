'use strict';
// Assemble a self-contained skill using an allowlist. Copy no working trees.
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const base=path.resolve(__dirname,'..'),dist=path.join(base,'dist'),name='electronics-3d-studio';
const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'e3d-pack-'));
const dest=path.join(temp,name);
function put(from,to=from){
  const src=path.join(base,from),out=path.join(dest,to);
  if(fs.lstatSync(src).isSymbolicLink()||/\.env|(^|\/)local(\/|$)|\.DS_Store/.test(from))throw Error('Unexpected package input: '+from);
  if(fs.statSync(src).isDirectory()){
    for(const f of fs.readdirSync(src).sort())put(from+'/'+f,(to?to+'/':'')+f);
  }else{
    fs.mkdirSync(path.dirname(out),{recursive:true});
    fs.copyFileSync(src,out);
    fs.chmodSync(out,0o644);
    fs.utimesSync(out,946684800,946684800);
  }
}
try{
  put('skill','');
  // Installed skills expose only commands that are present in the archive.
  const pkg=require('../package.json');
  const metadata=path.join(dest,'package.json');
  fs.writeFileSync(metadata,JSON.stringify({...pkg,scripts:{test:pkg.scripts.test}},null,2)+'\n',{mode:0o644});
  fs.utimesSync(metadata,946684800,946684800);
  for(const file of ['LICENSE','tests/authoring.cjs','tests/gds.cjs','engine','templates','scripts/studio.cjs','examples/Studio-demo.gds','examples/Studio-bank.gds','examples/Inverter.spice','examples/process.json','docs/gds-layout.md'])put(file);
  for(const file of ['controls.css','controls.html','scene.js','prepare.cjs','modules.json','reuse.json'])put('gds/'+file);
  fs.mkdirSync(dist,{recursive:true});
  const zip=name+'.zip';
  const files=fs.readdirSync(dest,{recursive:true}).sort().filter(f=>fs.statSync(path.join(dest,f)).isFile());
  execFileSync('zip',['-X','-q',zip,...files.map(f=>name+'/'+f)],{cwd:temp,env:{...process.env,TZ:'UTC'}});
  fs.copyFileSync(path.join(temp,zip),path.join(dist,zip));
  console.log('Skill: '+path.join(dist,zip));
}finally{fs.rmSync(temp,{recursive:true,force:true});}
