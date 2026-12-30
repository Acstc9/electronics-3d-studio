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
