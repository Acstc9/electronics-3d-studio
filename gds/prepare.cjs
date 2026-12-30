'use strict';
const fs=require('node:fs'),path=require('node:path');
const {pack}=require('../engine/pack.cjs');
const {gdsRead,gdsExtract}=require('../engine/gds.js');
const {gdsProfile,gdsProfiles}=require('../engine/gds-profiles.js');
const {gdsInspect,gdsHierarchy}=require('../engine/gds-worker.js');
const root=path.resolve(__dirname,'..');
function buildLibrary(folder,{sources,choices,examples=[],legacy,notice},guide=path.join(root,'docs/gds-layout.md')){
  const files=sources.map(({file,profile})=>({name:path.basename(file),raw:fs.readFileSync(file).toString('base64'),p:gdsProfile(profile)}));
  const profiles=[...new Map([...files.map(f=>f.p),...gdsProfiles()].map(p=>[p.technology,p])).values()];
  const first=choices[0],file=files[first.file],job=first.job;
  const lib=gdsRead(Buffer.from(file.raw,'base64'));
  // Large selections load in the worker even on the first visit.
  const h=gdsHierarchy(lib,job.cell||lib.roots[0],file.p);
  const initial=h.count<30000||job.window||job.mode==='blocks'?gdsInspect(lib,file.p,job):null;
  const src=['gds','gds-layout','gds-profiles','gds-circuit','gds-netlist','gds-worker']
    .map(id=>fs.readFileSync(path.join(root,'engine',id+'.js'),'utf8')).concat('gdsWorker();').join('\n;\n');
  const tableData={...(legacy||file.p),examples,files,choices,profiles,initial,notice,kernel:Buffer.from(src).toString('base64')};
  pack({source:__dirname,model:{title:'GDSII to 3D',guide:'gds-layout'},iconFile:path.join(root,'engine/mark.svg'),
    guideFile:guide,target:path.resolve(folder,'index.html'),embedded:true,tableData});
  return initial;
}
function build(folder,inputs=[],guide){
  const defaults=[path.join(root,'examples/process.json'),path.join(root,'examples/Studio-demo.gds')];
  const [profile,...files]=inputs.length?inputs:defaults;
  if(!files.length)throw Error('Supply a process JSON or preset and your GDSII files.');
  const preset={sky130:0,sky130a:0,sg13g2:1,sg13cmos5l:2}[profile.toLowerCase()];
  const p=Number.isInteger(preset)?gdsProfiles()[preset]:gdsProfile(JSON.parse(fs.readFileSync(profile,'utf8')));
  const sources=files.map(file=>({file,profile:p})),choices=[],examples=[];
  for(const [file,name] of files.entries()){
    const lib=gdsRead(fs.readFileSync(name));
    for(const cell of lib.roots){
      const h=gdsHierarchy(lib,cell,p);
      if(!h.count)continue;
      choices.push({label:(files.length>1?path.basename(name)+' · ':'')+cell,file,job:{cell}});
      // Preserve the compact mask fixtures used by verify.py.
      if(lib.roots.length<=12&&h.count<10000)examples.push(gdsExtract(lib,p.layers,cell));
    }
  }
  if(!choices.length)throw Error('No layout found.');
  if(!inputs.length&&fs.existsSync(path.join(root,'examples/Studio-bank.gds'))){
    sources.push({file:path.join(root,'examples/Studio-bank.gds'),profile:p});
    const netlist=fs.readFileSync(path.join(root,'examples/Inverter.spice'),'utf8');
    choices.unshift({label:'CMOS inverter',file:1,job:{cell:'Inverter',netlist}},
      {label:'Inverter bank',file:1,job:{cell:'Bank',mode:'blocks'}});
  }
  buildLibrary(folder,{sources,choices,examples},guide);
  return examples;
}
module.exports={build,buildLibrary};
