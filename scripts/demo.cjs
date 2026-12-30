'use strict';
// Original educational mask geometry in 1 nm database units. No PDK input.
const fs=require('node:fs'),path=require('node:path');
const u16=(...xs)=>{const b=Buffer.alloc(xs.length*2);xs.forEach((x,i)=>b.writeUInt16BE(x,i*2));return b};
const xy=(...xs)=>{const b=Buffer.alloc(xs.length*4);xs.forEach((x,i)=>b.writeInt32BE(x,i*4));return b};
const concat=(...a)=>Buffer.concat(a);
const rec=(tag,data=Buffer.alloc(0))=>concat(u16(4+data.length,tag),data);
const word=(tag,s)=>rec(tag,Buffer.from(s.length%2?s+'\0':s));
const time=u16(...[2026,12,1,0,0,0,2026,12,1,0,0,0]);
const begin=label=>concat(rec(0x502,time),word(0x606,label));
const rect=(id,x,y,r,t)=>concat(rec(0x800),rec(0xd02,u16(id)),rec(0xe02,u16(0)),
  rec(0x1003,xy(x,y,r,y,r,t,x,t,x,y)),rec(0x1100));
function sample(label,fingers){
  const last=1600*fingers,shapes=[begin(label),rect(1,-360,0,last+360,2800),
    rect(5,-520,-140,last+520,2980),rect(6,-360,0,last+360,2800)];
  for(let i=0;i<=fingers;i++){
    const x=1600*i;
    shapes.push(rect(4,x-175,80,x+175,2720));
    for(const y of [300,850,1400,1950,2500])shapes.push(rect(3,x-110,y-110,x+110,y+110));
    if(i===fingers)break;
    shapes.push(rect(2,x+480,-300,x+1120,3600),rect(3,x+690,3170,x+910,3390));
  }
  shapes.push(rect(4,520,3100,last-520,3460),rec(0x700));
  return concat(...shapes);
}
const buffer=concat(rec(2,u16(600)),rec(0x102,time),word(0x206,'Studio'),
  rec(0x305,Buffer.from('3e4189374bc6a7f03944b82fa09b5a54','hex')),
  sample('Single_gate',1),sample('Two_fingers',2),rec(0x400));
fs.writeFileSync(path.resolve(__dirname,'../examples/Studio-demo.gds'),buffer);
// Separate two-metal test. Keep the earlier fixtures byte-for-byte stable.
const label=(s,x,y)=>concat(rec(0xc00),rec(0xd02,u16(4)),rec(0x1602,u16(0)),rec(0x1003,xy(x,y)),word(0x1906,s),rec(0x1100));
const contact=(x,y)=>rect(3,x-95,y-95,x+95,y+95);
const inverter=[begin('Inverter'),rect(7,-1140,2500,2560,5580),
  rect(5,-375,-100,2150,1920),rect(8,-375,2850,2150,5140),
  rect(2,700,-240,1100,5260),rect(4,740,2270,1060,2590),contact(900,2430),label('A',900,2430)];
for(const y of [0,3040]){
  const p=y>0,Y=y+920;
  inverter.push(rect(1,-260,y,2060,y+1840),rect(1,-1000,y+580,-540,y+1260),
    rect(p?5:8,-1060,y+480,-460,y+1340),rect(4,-925,Y-180,210,Y+180),
    label(p?'VDD':'VSS',0,Y),contact(-760,Y),contact(0,Y),
    rect(4,1610,Y-180,1990,Y+180),contact(1800,Y),rect(9,1700,Y-100,1900,Y+100));
}
inverter.push(rect(10,1620,700,1980,4180),label('Y',1800,920),rec(0x700));
const bank=concat(begin('Bank'),rec(0xb00),word(0x1206,'Inverter'),rec(0x1302,u16(4,3)),
  rec(0x1003,xy(0,0,18000,0,0,20400)),rec(0x1100),rec(0x700));
fs.writeFileSync(path.resolve(__dirname,'../examples/Studio-bank.gds'),concat(buffer.subarray(0,buffer.indexOf(begin('Single_gate'))),...inverter,bank,rec(0x400)));
