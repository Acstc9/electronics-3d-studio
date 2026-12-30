'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {gdsRead,gdsExtract,gdsRectOp}=require('../engine/gds.js');
const {gdsLayout,gdsPerimeter}=require('../engine/gds-layout.js');
const join=(...records)=>Buffer.concat(records);
const shorts=(...args)=>{const b=Buffer.alloc(2*args.length);args.forEach((n,i)=>b.writeUInt16BE(n,2*i));return b;};
const ints=(...args)=>{const b=Buffer.alloc(4*args.length);args.forEach((n,i)=>b.writeInt32BE(n,4*i));return b;};
const rec=(tag,data=Buffer.alloc(0))=>join(shorts(4+data.length,tag),data);
const begin=rec(0x100,Buffer.alloc(24));
const unit=rec(0x305,Buffer.from('3e4189374bc6a7f03944b82fa09b5a54','hex'));
const end=rec(0x1100);
const lib=(...cells)=>join(rec(2,shorts(600)),begin,rec(0x206,Buffer.from('IC')),unit,...cells,rec(0x400));
const cell=(name,...items)=>join(rec(0x500,Buffer.alloc(24)),rec(0x606,Buffer.from(name)),...items,rec(0x700));
const shape=(id,...coords)=>join(rec(0x800),rec(0xd02,shorts(id)),rec(0xe02,shorts(0)),rec(0x1003,ints(...coords)),end);
const map={sd:'1/0',gate:'2/0',via:'4/0',metal:'5/0',implant:'6/0',wellbody:'7/0'};
const box=shape(1,0,0,300,0,300,100,0,100,0,0);
const wire=join(rec(0x900),rec(0xd02,shorts(5)),rec(0xe02,shorts(0)),rec(0xf03,ints(60)),rec(0x1003,ints(-30,10,150,10)),end);
const ref=(name,x,y)=>join(rec(0xa00),rec(0x1206,Buffer.from(name)),rec(0x1003,ints(x,y)),end);
test('Read physical units, a width-defined path and joined boundaries through a cell reference',()=>{
  const bytes=lib(cell('AA',box,wire,shape(1,300,0,400,0,400,100,300,100,300,0)),cell('BB',ref('AA',-100,50)));
  const reader=gdsRead(join(Buffer.alloc(3),bytes,Buffer.alloc(16)).subarray(3));
  assert.deepEqual(reader.roots,['BB']);
  const model=gdsExtract(reader,map);
  assert.equal(model.unit,.001);
  assert.deepEqual(model.shapes.sd,[[-.1,.05,.3,.15]]);
  assert.deepEqual(model.shapes.metal,[[-.13,.03,.05,.09]]);
});
test('Mirrored array rotated by 90° uses parent-frame pitches through a nested reference',()=>{
  const array=join(rec(0xb00),rec(0x1206,Buffer.from('AA')),rec(0x1a01,shorts(0x8000)),
    rec(0x1c05,Buffer.from('425a000000000000','hex')),rec(0x1302,shorts(2,2)),
    rec(0x1003,ints(0,0,0,1000,600,0)),end);
  const file=lib(cell('AA',box),cell('BB',array),cell('CC',ref('BB',-10,-20)));
  const d=gdsExtract(gdsRead(file),map);
  assert.deepEqual(d.shapes.sd,[[-.01,-.02,.09,.28],[.29,-.02,.39,.28],[-.01,.48,.09,.78],[.29,.48,.39,.78]]);
});
test('Preserve the notch in an orthogonal boundary and remove interior seams',()=>{
  const shapeL=shape(2,0,0,300,0,300,100,100,100,100,400,0,400,0,0);
  const s=gdsExtract(gdsRead(lib(cell('AA',shapeL))),map).shapes;
  assert.deepEqual(s.gate,[[0,0,.3,.1],[0,.1,.1,.4]]);
  assert(!gdsPerimeter(s.gate).some(([x,y,X,Y])=>y===.1&&Y===.1&&Math.min(x,X)<.1));
  const a=[[0,0,5,6]],b=[[2,0,3,6]];
  assert.deepEqual(gdsRectOp(a,b,'intersect'),b);
  assert.deepEqual(gdsRectOp(a,b,'subtract'),[[0,0,2,6],[3,0,5,6]]);
});
test('Do not approximate a diagonal, expand a reference cycle or open partial data',()=>{
  assert.throws(()=>gdsRead(lib(cell('AA',box)).subarray(0,-2)),/Missing/);
  assert.throws(()=>gdsRead(lib(cell('AA',ref('AA',0,0)))),/cycle/);
  assert.throws(()=>gdsExtract(gdsRead(lib(cell('AA',ref('BB',0,0)))),map),/Missing reference/);
  assert.throws(()=>gdsExtract(gdsRead(lib(cell('AA',shape(1,0,0,20,0,30,10,0,10,0,0)))),map),/vertical/);
  assert.throws(()=>gdsExtract(gdsRead(lib(cell('AA',box))),{sd:'99/0'}),/No matching/);
  assert.deepEqual(gdsExtract(gdsRead(lib(cell('AA',box,wire))),{sd:'1/0'}).outside,['5/0']);
});
test('Both synthetic cells use the demonstration profile',()=>{
  const {processProfile}=require('../engine/gds-layout.js');
  const p=processProfile(require('../examples/process.json'));
  const lib=gdsRead(fs.readFileSync(path.join(__dirname,'../examples/Studio-demo.gds')));
  assert.deepEqual(lib.roots,['Single_gate','Two_fingers']);
  for(const [index,top] of lib.roots.entries()){
    const data=gdsExtract(lib,p.layers,top),m=gdsLayout(data,p.stack);
    assert.deepEqual(m.info,[]);
    assert.equal(m.channel.length,index+1);
    assert.equal(data.shapes.metal.length,index+3);
    assert.equal(data.shapes.via.length,11+6*index);
    assert.equal(m.solids.filter(s=>s.id==='via'&&s.low===m.polyTop).length,index+1);
  }
  assert.throws(()=>processProfile({...p,stack:{...p.stack,m1Bottom:0.01}}),/stack/);
});
test('Published fixture has valid GDSII library and cell timestamps',()=>{
  const b=require('node:fs').readFileSync(require('node:path').join(__dirname,'../examples/Studio-demo.gds'));
  const starts=[];
  for(let i=0;i<b.length;){
    const n=b.readUInt16BE(i);
    assert.ok(n>=4 && i+n<=b.length);
    if([1,5].includes(b[i+2])){assert.equal(n,28);starts.push(b.readUInt16BE(i+2));}
    i+=n;
  }
  assert.deepEqual(starts,[0x0102,0x0502,0x0502]);
});


const {gdsProfile,gdsProfiles}=require('../engine/gds-profiles.js');
const {gdsCircuit,gdsClip}=require('../engine/gds-circuit.js');
const {gdsIdentify,gdsReference}=require('../engine/gds-netlist.js');
const {gdsInspect,gdsHierarchy}=require('../engine/gds-worker.js');
const demo=gdsProfile(require('../examples/process.json'));
const fixture=gdsRead(fs.readFileSync(path.join(__dirname,'../examples/Studio-bank.gds')));
const spice=fs.readFileSync(path.join(__dirname,'../examples/Inverter.spice'),'utf8');
test('The inverter maps both sources, both bodies, a gate and a dual-level output',()=>{
  const c=gdsInspect(fixture,demo,{cell:'Inverter',netlist:spice});
  assert.deepEqual([c.physical,c.devices.length,c.nets.length-1],[2,2,4]);
  assert.deepEqual(c.warnings,[]);
  const [p,n]=c.inverter.map(i=>c.devices[i-1]);
  for(const [d,pin] of [[p,'VDD'],[n,'VSS']]){
    assert.equal(c.nets[d.B].name,pin);assert.equal(d.S,d.B);
    assert.equal(d.W,1.84);assert.equal(d.L,.4);
    assert.equal(c.nets[d.G].name,'A');assert.equal(c.nets[d.D].name,'Y');
  }
  for(const id of ['sd','via','metal','v1','m2'])assert.ok(c.parts[id].some(r=>r[4]===n.D),id);
  assert.equal(c.parts.channel.length,2);assert.ok(c.parts.sti.length);
});
test('An open via splits a real net even when its two metals overlap',()=>{
  const raw=gdsExtract(fixture,demo.layers,'Inverter');raw.shapes.v1=[];
  const c=gdsCircuit(raw,demo);
  assert.notEqual(c.devices[0].D,c.devices[1].D);
  assert.throws(()=>gdsIdentify(c,spice),/differ/);
  assert.equal(c.reference,undefined);
});
test('Excluding poly from eligible contact landings opens the gate, without joining diffusion',()=>{
  const p=gdsProfile({...demo,landings:{via:['sd','tap']}});
  const c=gdsInspect(fixture,p,{cell:'Inverter'});
  assert.deepEqual(c.warnings,['1 open cuts']);
  assert.notEqual(c.devices[0].G,c.nets.find(n=>n?.names.includes('A')).id);
  assert.throws(()=>gdsProfile({...demo,landings:{v1:['gate']}}),/landing/);
});
test('Synthetic crossings follow the complete via sequence in each preset',()=>{
  const ps=gdsProfiles();
  assert.deepEqual(ps.map(p=>p.levels.length),[6,7,5]);
  for(const p of ps){
    const shapes=Object.fromEntries(Object.keys(p.layers).map(k=>[k,[]]));
    shapes.sd=[[0,0,1,1]];
    for(const [key,,,,,cut] of p.levels){
      shapes[key]=[[.1,.1,.9,.9]];shapes[cut]=[[.2,.2,.6,.6]];
    }
    const c=gdsCircuit({top:'A',shapes},p);
    assert.equal(c.nets.length,2);
    assert.equal(c.nets[1].count,1+p.levels.length*2);
    assert.deepEqual(c.warnings,[]);
    assert.deepEqual(gdsProfile(p),p);
  }
  assert.throws(()=>gdsProfile({...demo,levels:[...demo.levels].reverse()}),/order/);
  assert.throws(()=>gdsProfile({...demo,colors:{metal:['red','#aabbcc']}}),/colors/);
});
test('A plate landing stays separate from the routing layer underneath it',()=>{
  const p=gdsProfiles()[0],shapes=Object.fromEntries(Object.keys(p.layers).map(k=>[k,[]]));
  for(const key of ['m3','m4','cap'])shapes[key]=[[0,0,4,4]];
  shapes.v3=[[1,1,3,3]];
  const c=gdsCircuit({shapes},p);
  assert.equal(c.parts.cap[0][4],c.parts.m4[0][4]);
  assert.notEqual(c.parts.m3[0][4],c.parts.m4[0][4]);
});
test('The cell library retains a compact array description and its child master',()=>{
  const b=gdsInspect(fixture,demo,{mode:'blocks'});
  assert.equal(b.overview,true);assert.equal(b.parts.blocks.length,1);
  assert.equal(b.hierarchy.instances,12);assert.equal(b.hierarchy.children[0].cols,4);
  const c=gdsInspect(fixture,demo,{mode:'detail'});
  assert.equal(c.physical,24);assert.equal(c.nets.length,49);
  assert.equal(c.hierarchy.count,300);
  assert.ok(c.library.includes('Inverter'));
  for(const i of [0,1,2,3])assert.ok(Math.abs(b.bounds[i]-c.bounds[i])<1e-8);
});
test('A giant array opens in block mode and never expands beyond the detail budget',()=>{
  const array=join(rec(0xb00),rec(0x1206,Buffer.from('AA')),rec(0x1302,shorts(2000,2000)),rec(0x1003,ints(0,0,2000000,0,0,2000000)),end);
  const l=gdsRead(lib(cell('AA',box),cell('BB',array)));
  const c=gdsInspect(l,demo,{});
  assert.equal(c.overview,true);assert.equal(c.hierarchy.count,4000000);
  assert.equal(c.parts.blocks.length,1);assert.equal(c.hierarchy.instances,4000000);
  assert.throws(()=>gdsInspect(l,demo,{mode:'detail'}),/child/);
  assert.equal(gdsInspect(l,demo,{cell:'AA'}).parts.sd.length,1);
});
test('A path with finite width has a nonzero block bounding box',()=>{
  const g=gdsRead(lib(cell('AA',wire),cell('BB',ref('AA',0,500))));
  const h=gdsHierarchy(g,'BB',{layers:map});
  for(const [i,v] of [-.03,.48,.15,.54].entries())assert.ok(Math.abs(h.box[i]-v)<1e-9);
});
test('Gate selection is bounded by the window and explicitly reversible without a body tie',()=>{
  assert.deepEqual(gdsClip([-3,1,4,5],[1,0,3,6]),[1,1,3,5]);
  const g=gdsRead(fs.readFileSync(path.join(__dirname,'../examples/Studio-demo.gds')));
  const c=gdsInspect(g,demo,{cell:'Single_gate'});
  assert.equal(c.devices[0].orientation,'interchangeable');
  assert.ok(c.devices[0].B<0);
  assert.equal(c.parts.channel[0][5],1);
  assert.equal(c.parts.channel[0][4],c.devices[0].G);
});
test('Five-transistor topology follows connectivity despite shuffled IDs and reversed diffusion ends',()=>{
  const nets=[null,...Array.from({length:8},()=>({names:[]}))];
  const rows=[['p',6,2,4,6],['n',3,8,4,7],['n',7,5,3,7],['p',6,2,2,6],['n',2,1,3,7]];
  const devices=rows.map(([kind,D,G,S,B],i)=>({id:i+1,kind,D,G,S,B,L:1,W:2}));
  const c=gdsIdentify({nets,devices});
  assert.deepEqual(c.ota,{M1:5,M2:2,M3:4,M4:1,M5:3});
  assert.equal(c.nets[4].name,'vctrl');assert.equal(devices[2].D,3);
  assert.equal(devices[3].G,devices[3].D);
});
test('CDL finger groups, units and mismatch paths are deterministic',()=>{
  const ref=gdsReference('.SUBCKT test a b c d\nXM1a a b c d nch W=2u L=180n\nXM1b a b c d nch W=2u L=180n\n.ENDS','test');
  const [d]=ref.devices;
  assert.equal(d.name,'M1');assert.equal(d.W,4);assert.equal(d.L,.18);
  assert.throws(()=>gdsInspect(fixture,demo,{cell:'Inverter',netlist:spice.replace('1.84u','4u')}),/differs/);
  assert.throws(()=>gdsReference('Rtest a b 200','test'),/flat MOS/);
});
