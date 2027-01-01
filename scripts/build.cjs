'use strict';
const path=require('node:path'),fs=require('node:fs');
const {pack}=require('../engine/pack.cjs');
const {build}=require('../gds/prepare.cjs');
const root=path.join(__dirname,'..'),folder=path.join(root,'website/public');
const write=(rel,data)=>{const file=path.join(folder,rel);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,data)};
const load=f=>fs.readFileSync(path.join(root,f));
require('./bundle.cjs');
for(const file of ['index.html','style.css','chip.svg','plates.svg'])write(file,load('website/'+file));
write('mark.svg',load('engine/mark.svg'));
write('docs/index.html',load('website/docs.html'));
write('Studio-demo.gds',load('examples/Studio-demo.gds'));
write('process.json',load('examples/process.json'));
for(const item of ['Studio-bank.gds','Inverter.spice'])write(item,load('examples/'+item));
write('electronics-3d-studio.zip',load('dist/electronics-3d-studio.zip'));
const guideFile=path.join(root,'templates/guide.md');
const models=path.join(root,'dist');
write('docs/parallel-plates.md',fs.readFileSync(guideFile));
pack({source:path.join(root,'templates'),model:require('../templates/model.json'),
  iconFile:path.join(root,'engine/mark.svg'),guideFile,target:path.join(models,'plates.html'),embedded:true});
build(path.join(models,'gds'));
let runtime;
for(const name of ['plates','gds']){
  const html=load(name==='plates'?'dist/plates.html':'dist/gds/index.html').toString();
  const script=html.match(/<script>\n([\s\S]*?)\n<\/script>/);
  if(!script||!script[1].includes('three.js authors')||(runtime&&runtime!==script[1]))throw Error('Unexpected Three.js runtime.');
  runtime=script[1];
  const page=html.replace(script[0],'<script src="../three-r160.js"></script>');
  write(name+'/index.html',page);
}
write('three-r160.js',runtime);
for(const file of fs.readdirSync(folder,{recursive:true})){
  const absolute=path.join(folder,file);
  if(!fs.statSync(absolute).isFile()||!file.endsWith('.html'))continue;
  const html=fs.readFileSync(absolute,'utf8');
  for(const [,url] of html.matchAll(/(?:href|src)="([^"]+)"/g)){
    if(!url.startsWith('.'))continue;
    const target=path.resolve(path.dirname(absolute),url.replace(/\/$/,'/index.html'));
    if(!target.startsWith(folder+path.sep)||!fs.existsSync(target))throw Error('Broken link: '+file+' → '+url);
  }
}
console.log('Studio site built and local links verified.');
