'use strict';
// Heights in µm relative to active silicon. The process data travels with an
// import, so switching a file cannot change an already open cell's stack.
function gdsProfile(raw){
  const core=typeof module!=='undefined'?require('./gds-layout.js').processProfile:processProfile;
  const p=core(raw);
  const keys=['well','pwell','pimp','tap','cap','res','li','mcon'];
  for(let i=1;i<=6;i++)keys.push('v'+i,'m'+(i+1));
  for(const id of keys)if(raw.layers[id]){
    if(!/^\d{1,5}\/\d{1,5}$/.test(raw.layers[id]))throw Error('Invalid layer for '+id);
    p.layers[id]=raw.layers[id];
  }
  const pairs=Object.values(p.layers);
  if(new Set(pairs).size!==pairs.length)throw Error('Use distinct layer pairs.');
  const defs=raw.levels||[['metal','Metal 1','Contacts',p.stack.m1Bottom,p.stack.m1Bottom+p.stack.m1]];
  if(!Array.isArray(defs)||!defs.length||defs.length>8)throw Error('Check the metal stack.');
  let low=p.stack.poly+p.stack.gateOxDrawn;
  p.levels=defs.map(([key,name,cutName,z0,z1],i)=>{
    const n=i+(p.layers.li?0:1);
    const id=n===0?'li':n===1?'metal':'m'+n;
    const cut=i===0?'via':n===1?'mcon':'v'+(n-1);
    if(key!==id||!p.layers[id]||!p.layers[cut]||!Number.isFinite(z0)||!Number.isFinite(z1)||z0<=low||z1<=z0||z1>100
       ||![name,cutName].every(x=>typeof x==='string'&&x.length>0&&x.length<32))throw Error('Check the order and cuts in the metal stack.');
    low=z1;return [id,name,cutName,z0,z1,cut];
  });
  if(!p.levels.some(x=>x[0]==='metal'))throw Error('Missing Metal 1.');
  for(const id of keys)if(p.layers[id]&&/^(?:li|mcon|[vm]\d)$/.test(id)&&!p.levels.some(row=>row[0]===id||row[5]===id))throw Error('Missing height for '+id);
  // The order of levels identifies the upper landing. A contact may only
  // join the lower materials listed here, even if other masks overlap it.
  p.landings={};
  for(const [i,row] of p.levels.entries()){
    const cut=row[5],allowed=i?[p.levels[i-1][0]]:['gate','sd','tap'];
    if(raw.layers.cap&&cut==='v3')allowed.push('cap');
    const selected=raw.landings?.[cut]??allowed;
    if(!Array.isArray(selected)||!selected.length||selected.some(k=>!allowed.includes(k)))throw Error('Check landings for '+cut);
    p.landings[cut]=[...new Set(selected)];
  }
  for(const k of Object.keys(raw.landings||{}))if(!Object.hasOwn(p.landings,k))throw Error('Unknown cut '+k);
  p.colors={};
  for(const [key,colors] of Object.entries(raw.colors||{})){
    if(!Object.hasOwn(p.layers,key)||!Array.isArray(colors)||colors.length!==2||!colors.every(x=>/^#[0-9a-f]{6}$/i.test(x)))
      throw Error('Use two hex colors per mapped layer.');
    p.colors[key]=colors;
  }
  p.labels={};
  for(const [pair,id] of Object.entries(raw.labels||{})){
    if(!/^\d+\/\d+$/.test(pair)||!Object.hasOwn(p.layers,id))throw Error('Invalid text mapping.');
    p.labels[pair]=id;
  }
  p.family=['sky','ihp','tsmc'].includes(raw.family)?raw.family:'generic';
  return p;
}
function gdsProfiles(){
  // Public stack references and process revisions are listed in the guide.
  const sky={technology:'SKY130A',family:'sky',
    layers:{well:'64/20',sd:'65/20',tap:'65/44',gate:'66/20',implant:'93/44',pimp:'94/20',wellbody:'64/16',
      via:'66/44',li:'67/20',mcon:'67/44',metal:'68/20',v1:'68/44',m2:'69/20',v2:'69/44',m3:'70/20',v3:'70/44',m4:'71/20',v4:'71/44',m5:'72/20',cap:'89/44',res:'66/13'},
    stack:{field:.32,body:1.12,poly:.18,gateOxDrawn:.025,junction:.14,m1Bottom:1.376,m1:.36},
    levels:[['li','LI1','LICON',.936,1.036],['metal','Metal 1','MCON',1.376,1.736],['m2','Metal 2','Via 1',2.006,2.366],['m3','Metal 3','Via 2',2.786,3.631],['m4','Metal 4','Via 3',4.471,5.316],['m5','Metal 5','Via 4',5.821,7.081]],
    labels:{'66/5':'gate','67/5':'li','68/5':'metal','69/5':'m2','70/5':'m3','71/5':'m4','72/5':'m5'}};
  function ihp(g2){
    return {technology:g2?'IHP SG13G2':'IHP SG13CMOS5L',family:'ihp',
      layers:{sd:'1/0',gate:'5/0',via:'6/0',metal:'8/0',implant:'7/0',pimp:'14/0',well:'31/0',wellbody:'31/2',
        v1:'19/0',m2:'10/0',v2:'29/0',m3:'30/0',v3:'49/0',m4:'50/0',...g2?
        {v4:'66/0',m5:'67/0',v5:'125/0',m6:'126/0',v6:'133/0',m7:'134/0'}:{v4:'125/0',m5:'126/0'}},
      stack:{field:.31,body:1.12,poly:.14,gateOxDrawn:.02,junction:.14,m1Bottom:.64,m1:.42},
      levels:[['metal','Metal 1','Cont',.64,1.06],['m2','Metal 2','Via 1',1.60,2.09],['m3','Metal 3','Via 2',2.63,3.12],['m4','Metal 4','Via 3',3.66,4.15],...g2?
        [['m5','Metal 5','Via 4',4.69,5.18],['m6','TopMetal 1','TopVia 1',6.03,8.03],['m7','TopMetal 2','TopVia 2',10.83,13.83]]:
        [['m5','TopMetal 1','TopVia 1',5,7]]],
      labels:{'8/25':'metal','10/25':'m2','30/25':'m3','50/25':'m4',...g2?{'67/25':'m5','126/25':'m6','134/25':'m7'}:{'126/25':'m5'}}};
  }
  return [sky,ihp(true),ihp(false)].map(gdsProfile);
}
if(typeof module!=='undefined')module.exports={gdsProfile,gdsProfiles};
