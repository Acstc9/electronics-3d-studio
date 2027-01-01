#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const {pack}=require('../engine/pack.cjs');
const [action,folder,...rest]=process.argv.slice(2);
if(!folder||!['new','preview','build','check','example','gds'].includes(action))throw Error('Usage: node scripts/studio.cjs new|preview|build|check|example|gds <directory> [title]');
const dir=path.resolve(folder);
if(action==='new'||action==='example'){
  if(fs.existsSync(dir))throw Error('Choose a new model directory.');
  const title=rest.join(' ').trim()||'Parallel Plates';
  fs.cpSync(path.join(root,'templates'),dir,{recursive:true,errorOnExist:true});
  if(action==='new'){
    fs.writeFileSync(path.join(dir,'model.json'),JSON.stringify({title,guide:'guide'},null,2)+'\n');
    fs.writeFileSync(path.join(dir,'reuse.json'),JSON.stringify({promoted:[],local:''},null,2)+'\n');
    const file=path.join(dir,'scene.js');
    fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace("title:'Parallel Plates'",()=> 'title:'+JSON.stringify(title)));
    console.log('Edit scene.js, controls, guide.md and reuse.json. Preview uses the sample until you replace it.');
  }
}
if(action==='gds'){
  require('../gds/prepare.cjs').build(dir,rest);
}else{
  const model=JSON.parse(fs.readFileSync(path.join(dir,'model.json'),'utf8'));
  if(!model.title||typeof model.title!=='string')throw Error('Choose a title.');
  pack({source:dir,model:{title:model.title,lessonLinks:model.lessonLinks,guide:typeof model.guide==='string'&&/^[a-z0-9-]*$/.test(model.guide)?model.guide:'guide'},target:path.join(dir,'index.html'),
    iconFile:path.join(root,'engine/mark.svg'),guideFile:path.join(dir,'guide.md'),embedded:true,
    preview:action==='preview'||action==='new',check:action==='check'});
}
