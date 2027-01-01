// Package a local project into one HTML file. Paths are relative to this script.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { Script } = require('node:vm');

const {review}=require('./review.cjs');
function pack({source,target,iconFile,guideFile,model,lock,check=false,preview=false,embedded=false,tableData}){
const root=path.dirname(__dirname);
const vendor = path.join(__dirname, 'vendor', 'three-r160');
const read = (base, file) => fs.readFileSync(path.join(base, file), 'utf8');


// Animated projects share the particle integrator. Static exports stay offline
// and do not load the animation code.
const motion = fs.existsSync(path.join(source, 'motion.js'));
const optional = file => fs.existsSync(path.join(source,file)) ? read(source,file) : '';
const moduleNames = review(source,__dirname,preview,lock);
const modules = moduleNames.map(name=>{
  if(!/^[a-z0-9-]+$/.test(name))throw Error('Invalid module: '+name);
  return read(__dirname,name+'.js');
});
// Only an explicitly selected public table may be included in a published page.
const table = model?.local ? 'local/device.json' : model?.deviceData ? 'device.json' : null;
const payload=tableData??(table?JSON.parse(read(source,table)):null);
const data=payload?['const deviceData='+JSON.stringify(payload).replaceAll('<','\\u003c')]:[];
const app = [read(__dirname, 'viewer.js'),
                      ...(motion ? [read(__dirname, 'thermal.js')] : []), ...modules, ...data,
                      ...(motion ? [read(source,'motion.js')] : []),
                      read(source, 'scene.js')].join('\n;\n');
const page = read(__dirname, 'page.html');
const license = read(root, 'LICENSE') + '\n' + read(vendor, 'LICENSE.txt');
// Match the original standalone r160 bundle, including its IIFE prefix.
const three = read(vendor, 'three.min.js').replace(/^console\.warn.*\n/, ';');
const library = '/*\n' + license + '\n*/\n!' + three.trim().replace(/^;/, '');
const slots = { '/*LIB*/': library, '/*APP*/': app };
for (const [placeholder, js] of Object.entries(slots)) {
  if (page.split(placeholder).length !== 2) throw Error('Expected exactly one ' + placeholder);
  if (/<\/script\b/i.test(js)) throw Error('Embedded script end tag in ' + placeholder);
  new Script(js, {filename: placeholder === '/*LIB*/' ? 'three.min.js' : 'app.js'});
}
const title=(model?.title||'Electronics 3D Studio').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const {guideMarkup,agentMarkup}=require('./guide.cjs');
const markdown=fs.readFileSync(guideFile,'utf8');
const {help,link,dialog}=guideMarkup(embedded?{...model,local:true}:model,markdown);
// Embed the icon for offline use.
const icon = fs.readFileSync(iconFile).toString('base64');
const html = page
  .replace('<!--ICON-->', '<link rel="icon" href="data:image/svg+xml;base64,'+icon+'" type="image/svg+xml">')
  .replace('<title>Semiconductor 3D</title>', '<title>' + title + ' · ' + (embedded?'Electronics 3D Studio':'Silicon 3D') + '</title>')
  .replace('<!--AGENT-->', () => agentMarkup(model,markdown))
  .replace('<!--GUIDE-->', () => help)
  .replace('<!--DOCUMENTATION-->', () => link)
  .replace('<!--WALKTHROUGH-->', () => dialog)
  .replace('/*CONTROL_STYLE*/', () => [read(__dirname,'guide.css'),motion ? read(__dirname,'carriers.css') : '',...(moduleNames.includes('mos-view')?[read(__dirname,'mos-controls.css')]:[]),...(moduleNames.includes('bipolar-view')?[read(__dirname,'bipolar.css')]:[]),optional('controls.css')].join('\n'))
  .replace('<!--CONTROLS-->', () => optional('controls.html'))
  .replace(/\/\*(?:LIB|APP)\*\//g, key => slots[key]);
if (check) {
  if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== html) {
    console.error('Missing or out of date: ' + target);
    throw Error('Rebuild the model.');
  }
  console.log('Verified: ' + target);
} else {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = target + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, html, {flag: 'wx'});
  fs.renameSync(tmp, target);
  console.log('Built: ' + target);
}
}
module.exports={pack};
