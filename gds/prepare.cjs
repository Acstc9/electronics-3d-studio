'use strict';
const fs=require('node:fs'),path=require('node:path');
const {pack}=require('../engine/pack.cjs');
const {gdsRead,gdsExtract}=require('../engine/gds.js');
const {processProfile}=require('../engine/gds-layout.js');
const root=path.resolve(__dirname,'..');
function build(folder,inputs=[],guide=path.join(root,'docs/gds-layout.md')){
  const defaults=[path.join(root,'examples/process.json'),path.join(root,'examples/Studio-demo.gds')];
  const [profile,...files]=inputs.length?inputs:defaults;
  if(!files.length)throw Error('Supply a process JSON and your GDSII files.');
  const {technology,layers,stack}=processProfile(JSON.parse(fs.readFileSync(profile,'utf8')));
  const examples=files.flatMap(file=>{
    const lib=gdsRead(fs.readFileSync(file));
    return lib.roots.map(name=>gdsExtract(lib,layers,name));
  });
  if(!examples.length)throw Error('No layout found.');
  const target=path.resolve(folder,'index.html');
  pack({source:__dirname,model:{title:'GDSII to 3D',guide:'gds-layout'},iconFile:path.join(root,'engine/mark.svg'),
    guideFile:guide,target,embedded:true,tableData:{technology,layers,stack,examples}});
  return examples;
}
module.exports={build};
