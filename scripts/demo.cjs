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
