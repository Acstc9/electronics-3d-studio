'use strict';
// Small flat MOS subcircuits. No expression evaluation or include processing.
function gdsReference(text,cell){
  if(typeof text!=='string'||text.length>3000000)throw Error('Use a smaller CDL or SPICE file.');
  const sets=[],top={name:'',lines:[],params:Object.create(null)};
  let cur=top;
  const parameters=(line,dict)=>{
    for(const m of line.matchAll(/\b([\w$]+)\s*=\s*([^\s]+)/gi))dict[m[1].toLowerCase()]=m[2];
  };
  for(const raw of text.replace(/\r?\n[ \t]*\+/g,' ').split(/\r?\n/)){
    const line=raw.replace(/\s+\$.*/,'').trim();
    if(!line||line.startsWith('*'))continue;
    const [tag,name]=line.split(/\s+/);
    if(/^\.subckt$/i.test(tag)){cur={name,lines:[],params:Object.create(null)};parameters(line,cur.params);sets.push(cur);}
    else if(/^\.ends$/i.test(tag))cur=top;
    else if(/^\.param$/i.test(tag))parameters(line,cur.params);
    else if(!line.startsWith('.'))cur.lines.push(line);
  }
  let ref=sets.find(x=>x.name?.toLowerCase()===cell?.toLowerCase())||(sets.length===1?sets[0]:top);
  if(!ref.lines.length)throw Error('Select a cell matching a flat MOS subcircuit.');
  const groups=new Map();
  for(const line of ref.lines){
    const [name,D,G,S,B,model]=line.split(/\s+/);
    if(!/^[mx]/i.test(name)||!model)throw Error('Use a flat MOS subcircuit.');
    const kind=/pfet|pmos|pch|^p(?:$|_)/i.test(model)?'p':/nfet|nmos|nch|^n(?:$|_)/i.test(model)?'n':'';
    if(!kind)throw Error('Unknown MOS model '+model.slice(0,55));
    const values=Object.create(null);parameters(line,values);
    function dim(v){
      if(v==null)return null;
      const key=v.replace(/[{}']/g,'').toLowerCase();
      const raw=ref.params[key]??top.params[key]??key;
      const a=String(raw).toLowerCase().match(/^(\d*\.?\d+(?:e[-+]?\d+)?)([unpµm]?)m?$/);
      if(!a)throw Error('Provide numeric widths and lengths.');
      const n=Number(a[1]);return n*({'u':1,'µ':1,n:.001,p:.000001,m:1000,'':n<.0001?1e6:1}[a[2]]);
    }
    const W=dim(values.w),L=dim(values.l),m=Number(values.m??1);
    if(!Number.isFinite(m)||m<=0)throw Error('Check MOS multiplicity.');
    const key=JSON.stringify([kind,D,G,S,B,L]);
    if(!groups.has(key))groups.set(key,{name:name.replace(/^x(?=m)/i,''),kind,D,G,S,B,L,W:0,instances:[]});
    const d=groups.get(key);d.W+=W*m;d.instances.push(name);
  }
  for(const d of groups.values())if(d.instances.length>1&&d.instances.every(s=>/^x?m[0-9]+[a-z]$/i.test(s)&&s.slice(0,-1)===d.instances[0].slice(0,-1)))d.name=d.name.slice(0,-1);
  return {name:ref.name,devices:[...groups.values()]};
}
function gdsMatch(circuit,ref){
  const left=ref.devices,right=circuit.devices;
  const fail=message=>({ok:false,message});
  if(!left.length||left.length!==right.length)return fail('MOS group count differs.');
  if(left.length>96)return fail('Compare a smaller subcircuit.');
  const byName=new Map(),byId=new Map(),used=new Set(),pairs=[],solutions=[];
  const sizeOK=(r,d)=>d.kind===r.kind&&(!r.L||Math.abs(r.L-d.L)<.0011)&&(!r.W||Math.abs(r.W-d.W)<.0011);
  const options=left.map(r=>({r,choices:right.filter(d=>sizeOK(r,d))})).sort((a,b)=>a.choices.length-b.choices.length);
  if(options.some(x=>!x.choices.length))return fail('Width, length or MOS type differs.');
  if(right.some(d=>d.B<=0))return fail('Unresolved body connection.');
  let steps=0;
  function search(i){
    if(solutions.length>1||steps>50000)return;
    if(i===options.length){solutions.push({pairs:[...pairs],ids:new Map(byId)});return;}
    const {r,choices}=options[i];
    for(const d of choices){
      if(used.has(d.id))continue;
      for(const flip of d.D===d.S?[false]:[false,true]){
        if(++steps>50000)return;
        const undo=[];let valid=true;
        for(const pin of ['G','B','D','S']){
          const id=d[flip&&pin==='D'?'S':flip&&pin==='S'?'D':pin];
          const name=r[pin].toLowerCase();
          const aliases=circuit.nets[id].names.map(n=>n.toLowerCase());
          if((aliases.length&&!aliases.includes(name))||(byId.has(id)&&byId.get(id).toLowerCase()!==name)||(byName.has(name)&&byName.get(name)!==id)){
            valid=false;break;
          }
          if(!byName.has(name)){byName.set(name,id);byId.set(id,r[pin]);undo.push([name,id]);}
        }
        if(valid){
          used.add(d.id);pairs.push({r,d,flip});search(i+1);pairs.pop();used.delete(d.id);
        }
        for(const [name,id] of undo){byName.delete(name);byId.delete(id);}
        if(solutions.length>1)return;
      }
    }
  }
  search(0);
  if(steps>50000)return fail('Too many possible assignments.');
  if(solutions.length!==1)return fail(solutions.length?'Ambiguous matching. Add pin labels.':'Connections or pin names differ.');
  return {ok:true,...solutions[0]};
}
const gdsOTANetlist=[
  ['M1','n','x','vref','t','gnd'],['M2','n','vctrl','vg','t','gnd'],
  ['M3','p','x','x','vdd','vdd'],['M4','p','vctrl','x','vdd','vdd'],['M5','n','t','vbn','gnd','gnd']
];
function gdsApplyReference(c,source,subckt){
  const ref=source?gdsReference(source,subckt||c.top):{devices:gdsOTANetlist.map(([name,kind,D,G,S,B])=>({name,kind,D,G,S,B}))};
  const match=gdsMatch(c,ref);
  if(!match.ok){if(source)throw Error(match.message);return false;}
  for(const [id,name] of match.ids)c.nets[id].name=name;
  for(const {r,d,flip} of match.pairs){
    if(flip)[d.S,d.D]=[d.D,d.S];
    d.originals=r.instances;d.name=r.name;d.orientation=source?'netlist':'topology';
  }
  c.reference=source?ref.name||'SPICE':'5T topology';
  return true;
}
function gdsIdentify(c,source,subckt){
  if(source)gdsApplyReference(c,source,subckt);
  if(c.devices.length===5){
    if(!source)gdsApplyReference(c);
    if(c.reference){
      // Match by connectivity even if the imported source uses other names.
      const m=gdsMatch({...c,nets:c.nets.map(x=>x&&{names:[]})},
        {devices:gdsOTANetlist.map(([name,kind,D,G,S,B])=>({name,kind,D,G,S,B}))});
      if(m.ok)c.ota=Object.fromEntries(m.pairs.map(({r,d})=>[r.name,d.id]));
    }
  }
  if(c.devices.length===2){
    const n=c.devices.find(d=>d.kind==='n'),p=c.devices.find(d=>d.kind==='p');
    if(n&&p&&n.G===p.G&&n.D===p.D&&n.S!==p.S&&n.S===n.B&&p.S===p.B&&new Set([n.S,p.S,n.D,n.G]).size===4)c.inverter=[p.id,n.id];
  }
  return c;
}
if(typeof module!=='undefined')module.exports={gdsReference,gdsMatch,gdsIdentify};
