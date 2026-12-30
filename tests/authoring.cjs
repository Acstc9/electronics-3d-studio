'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const {review}=require('../engine/review.cjs');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const cli=(...args)=>execFileSync(process.execPath,[path.join(root,'scripts/studio.cjs'),...args],{stdio:'pipe'});
test('Parallel plate values use SI units and halve when the separation doubles',()=>{
  const C=vm.runInNewContext(read('templates/scene.js')+'\ncapacitancePF',{createViewer(){}});
  assert.equal(C(.5).toFixed(3),'1.771');
  assert.equal(C(1).toFixed(3),'0.885');
  assert.equal(C(1),C(2)*2);
});
test('Slider initializes, updates, and resets both the visible and accessible values',()=>{
  const bind=vm.runInNewContext(read('engine/range-control.js')+'\nrangeControl');
  let handler,track,text;
  const el={type:'range',value:'3',get valueAsNumber(){return +this.value},min:'2',max:'6',
    style:{setProperty:(name,v)=>track=v},addEventListener:(type,f)=>handler=f,setAttribute:(key,v)=>text=v};
  const set=bind(el,n=>n+' V');
  assert.equal(track,'25%');assert.equal(text,'3 V');
  el.value=6;handler();assert.equal(track,'100%');set(2);assert.equal(track,'0%');assert.equal(text,'2 V');
});
test('Preview, component review, standalone export and stale output detection',t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-test-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const dir=path.join(tmp,'a lesson'),file=name=>path.join(dir,name),write=(name,data)=>fs.writeFileSync(file(name),JSON.stringify(data));
  cli('new',dir,'A & B');
  assert.match(fs.readFileSync(file('index.html'),'utf8'),/<title>A &amp; B · Electronics 3D Studio/);
  assert.throws(()=>cli('build',dir),/Review reuse/);
  fs.unlinkSync(file('reuse.json'));assert.throws(()=>review(dir),/Missing reuse/);
  write('reuse.json',{local:'Plate size and spacing.',promoted:['nonexistent']});
  assert.throws(()=>review(dir),/Promoted module/);
  write('reuse.json',{local:'Plate size and spacing.',promoted:[]});
  cli('build',dir);cli('check',dir);
  const html=fs.readFileSync(file('index.html'),'utf8');
  assert.doesNotMatch(html,/<script src=/);assert.match(html,/three.js authors/);
  fs.appendFileSync(file('scene.js'),'\n');assert.throws(()=>cli('check',dir),/out of date/);
  write('modules.json',['../oops']);assert.throws(()=>review(dir),/Unknown component/);
});

test('Physical cuts use the same slider name in the template and guide',()=>{
  assert.match(read('engine/page.html'),/<label for="cut">Cutaway depth<\/label>/);
  assert.match(read('docs/gds-layout.md'),/\*\*Cutaway depth\*\*/);
});
test('Central-face current includes every physical depth weight exactly once',()=>{
  const calc=vm.runInNewContext(read('engine/continuity.js')+'\nelectronContinuity');
  const t=calc({columns:2,depth:[0,.01,.02],dx:.1,vt:.02585,top:()=>({contact:true}),offset:0});
  for(const v of [.1,0,-.1]){
    const {profile,total,byDepth}=t.solve([0,0,0,0,0,0],v,new Float64Array(6));
    assert.equal(byDepth.length,3);
    assert(Math.abs(byDepth.reduce((a,b)=>a+b)-profile[0])<1e-15);
    assert(Math.abs(profile[0]-total)<1e-15);
    assert(byDepth.every(a=>v?a*v>0:a===0));
  }
});
