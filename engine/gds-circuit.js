'use strict';
// A box index bounds contact searches to nearby conductors. Very long buses
// are kept in a separate list so their memory cost cannot grow quadratically.
function gdsIndex(rectangles){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const r of rectangles){x0=Math.min(x0,r[0]);y0=Math.min(y0,r[1]);x1=Math.max(x1,r[2]);y1=Math.max(y1,r[3]);}
  const n=Math.min(512,Math.max(1,Math.ceil(Math.sqrt(rectangles.length/4))));
  const ix=x=>Math.max(0,Math.min(n-1,Math.floor((x-x0)*n/(x1-x0))));
  const iy=y=>Math.max(0,Math.min(n-1,Math.floor((y-y0)*n/(y1-y0))));
  const bins=[],long=[],seen=new Uint32Array(rectangles.length);
  let tick=0;
  for(let i=0;i<rectangles.length;i++){
    const r=rectangles[i],a=ix(r[0]),b=iy(r[1]),c=ix(r[2]),d=iy(r[3]);
    if((c-a+1)*(d-b+1)>n*3){long.push(i);continue;}
    for(let y=b;y<=d;y++)for(let x=a;x<=c;x++)(bins[y*n+x]??=[]).push(i);
  }
  function near(q,visit){
    if(!rectangles.length)return;
    const stamp=++tick,a=ix(q[0]),b=iy(q[1]),c=ix(q[2]),d=iy(q[3]);
    function scan(ids){
      if(!ids)return;
      for(const i of ids){
        if(seen[i]===stamp)continue;
        seen[i]=stamp;
        const r=rectangles[i],w=Math.min(r[2],q[2])-Math.max(r[0],q[0]),h=Math.min(r[3],q[3])-Math.max(r[1],q[1]);
        if(w>=0&&h>=0)visit(r,w,h);
      }
    }
    scan(long);
    for(let y=b;y<=d;y++)for(let x=a;x<=c;x++)scan(bins[y*n+x]);
  }
  function at(x,y){let found;near([x,y,x,y],r=>{found=r});return found;}
  const centre=r=>at((r[0]+r[2])/2,(r[1]+r[3])/2);
  return {near,at,centre};
}
function gdsClip(box,frame){
  const [x,y,r,t]=frame;
  if(box[2]<=x||box[3]<=y||box[0]>=r||box[1]>=t)return null;
  return [Math.max(x,box[0]),Math.max(y,box[1]),Math.min(r,box[2]),Math.min(t,box[3]),...box.slice(4)];
}
function gdsBounds(shapes){
  const b=[Infinity,Infinity,-Infinity,-Infinity];
  for(const set of Object.values(shapes))for(const r of set){
    b[0]=Math.min(b[0],r[0]);b[1]=Math.min(b[1],r[1]);b[2]=Math.max(b[2],r[2]);b[3]=Math.max(b[3],r[3]);
  }
  return b;
}
// Extract connected MOS terminals from orthogonal masks. Index 4 on render
// boxes is a physical net ID. The source mask data is never mutated.
function gdsEnvelope(bounds){
  const [l,b,r,t]=bounds;
  const m=Math.max(.34,Math.max(r-l,t-b)*.026);
  return [l-m,b-m,r+m,t+m];
}
function gdsCircuit(data,p,frame){
  const op=typeof module!=='undefined'?require('./gds.js').gdsRectOp:gdsRectOp;
  const s={...data.shapes},clip=rs=>frame?rs.map(r=>gdsClip(r,frame)).filter(Boolean).map(r=>r.slice(0,4)):rs;
  if(frame)for(const k in s)s[k]=clip(s[k]);
  const bounds=gdsBounds(s);
  if(!Number.isFinite(bounds[0]))throw Error('No mapped shapes in this window.');
  const parts={},idx={},parent=[0],rank=[0],warnings=[];
  const find=i=>{while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  function link(i,j){
    i=find(i);j=find(j);if(i===j)return;
    if(rank[i]<rank[j])[i,j]=[j,i];
    parent[j]=i;if(rank[i]===rank[j])rank[i]++;
  }
  function add(key,boxes,connect=true){
    const items=parts[key]=boxes.map(r=>{
      const id=parent.length;parent.push(id);rank.push(0);return [...r.slice(0,4),id];
    });
    const index=idx[key]=gdsIndex(items);
    if(connect)for(const r of items)index.near(r,(q,w,h)=>{if(q[4]<r[4]&&(w>0||h>0))link(q[4],r[4]);});
    return items;
  }
  const well=add('well',s.well||[]),pimp=gdsIndex(s.pimp||[]),implant=gdsIndex(s.implant||[]);
  const active=[],taps=[...(s.tap||[])];
  for(const r of s.sd){
    const nw=idx.well.centre(r);
    const isTap=p.family!=='sky'&&((!nw&&pimp.centre(r))||(nw&&(implant.centre(r)||(p.family==='ihp'&&!pimp.centre(r)))));
    (isTap?taps:active).push(r);
  }
  // Only the gate separates the two diffusion nodes. A bulk contact
  // reaches the well or substrate, never an adjacent source by proximity.
  const poly=s.res?.length?op(s.gate,s.res,'subtract'):s.gate;
  const channels=op(active,poly,'intersect');
  add('sd',op(active,poly,'subtract'));
  add('tap',taps);add('gate',poly);
  if(s.cap?.length)add('cap',s.cap);
  let prev,openCuts=0;
  for(const [id,,,z0,z1,cut] of p.levels){
    add(id,s[id]||[]);
    const holes=add(cut,s[cut]||[],false);
    const targets=p.landings[cut];
    for(const h of holes){
      const bottom=prev?targets.filter(k=>k===(cut==='v3'&&idx.cap?.centre(h)?'cap':prev)):targets;
      let lo=false,hi=false;
      for(const lower of bottom)idx[lower].near(h,(r,w,d)=>{
        if(w>0&&d>0){link(r[4],h[4]);lo=true;h[5]=lower;}
      });
      idx[id].near(h,(r,w,d)=>{if(w>0&&d>0){link(h[4],r[4]);hi=true;}});
      if(!lo||!hi)openCuts++;
    }
    prev=id;
  }
  const ids=new Map(),nets=[null];
  function number(i){
    const key=find(i);
    if(!ids.has(key)){
      const id=nets.length;ids.set(key,id);nets.push({id,names:[],count:0});
    }
    return ids.get(key);
  }
  for(const [k,rs] of Object.entries(parts))if(k!=='well')for(const r of rs){r[4]=number(r[4]);nets[r[4]].count++;}
  // Different tap nets can bias the same distributed bulk. Uncertain body
  // connections stay explicit rather than joining isolated metal islands.
  const ties=new Map();
  for(const r of parts.tap){
    const w=idx.well.centre(r),key=w?find(w[4]):0;
    if(!ties.has(key))ties.set(key,new Set());
    ties.get(key).add(r[4]);
  }
  const body=key=>{const t=ties.get(key);return t?.size===1?t.values().next().value:-(key+1);};
  for(const r of well)r[4]=body(find(r[4]));
  for(const {pair,x,y,text} of data.labels||[]){
    const layer=p.labels[pair]||Object.keys(p.layers).find(k=>p.layers[k]===pair);
    const net=nets[idx[layer]?.at(x,y)?.[4]];
    if(net&&text&&!net.names.includes(text)&&net.names.length<8)net.names.push(text);
  }
  const fingers=[],round=v=>Math.round(v*1e6)/1e6;
  let irregular=0;
  for(const r of channels){
    const [x,y,X,Y]=r,cx=(x+X)/2,cy=(y+Y)/2;
    const left=idx.sd.at(x,cy),right=idx.sd.at(X,cy),bottom=idx.sd.at(cx,y),top=idx.sd.at(cx,Y);
    const xflow=!!(left&&right),yflow=!!(bottom&&top);
    if(xflow===yflow){irregular++;continue;}
    const w=idx.well.at(cx,cy),g=idx.gate.at(cx,cy)?.[4];
    const a=(xflow?left:bottom)[4],b=(xflow?right:top)[4];
    if(!g||!a||!b){irregular++;continue;}
    const kind=w?'p':'n',B=w?w[4]:body(0);
    fingers.push({kind,G:g,A:a,Z:b,B,W:round(xflow?Y-y:X-x),L:round(xflow?X-x:Y-y),
      box:r.slice(0,4),sides:xflow?'LR':'BT'});
  }
  fingers.sort((a,b)=>a.box[1]-b.box[1]||a.box[0]-b.box[0]);
  const groups=new Map(),devices=[];
  for(const f of fingers){
    const k=[f.kind,f.L,f.B,f.G,Math.min(f.A,f.Z),Math.max(f.A,f.Z)].join('/');
    if(!groups.has(k)){
      const id=devices.length+1;
      const isRail=n=>n===f.B||nets[n].names.some(a=>/^(?:vdd|vss|vcc|gnd|vgnd|vpwr|vdd!|gnd!)$/i.test(a));
      const definite=isRail(f.A)!==isRail(f.Z);
      const first=isRail(f.A);
      const d={id,name:'M'+id,kind:f.kind,W:0,L:f.L,G:f.G,B:f.B,S:first?f.A:f.Z,D:first?f.Z:f.A,
        orientation:definite?'rail':'interchangeable',fingers:[]};
      groups.set(k,d);devices.push(d);
    }
    const d=groups.get(k);
    f.device=d.id;d.fingers.push(f);d.W=round(d.W+f.W);
  }
  for(const r of parts.sd)r[5]=idx.well.centre(r)?'p':'n';
  for(const r of parts.tap)r[5]=idx.well.centre(r)?'n':'p';
  // Attach device IDs to the actual channel footprints for picking.
  parts.channel=fingers.map(f=>[...f.box,f.G,f.device]);
  for(const key of ['implant','pimp','wellbody','pwell','res'])if(s[key]?.length)parts[key]=s[key].map(r=>[...r,0]);
  // Compute insulating gaps here so a large mask sweep stays off the UI thread.
  parts.sti=op([gdsEnvelope(bounds)],[...active,...taps],'subtract');
  if(irregular)warnings.push(irregular+' unclassified gate regions');
  if(openCuts)warnings.push(openCuts+' open cuts');
  return {top:data.top,bounds,parts,devices,nets,warnings,outside:data.outside,physical:fingers.length,unit:data.unit};
}
if(typeof module!=='undefined')module.exports={gdsCircuit,gdsEnvelope,gdsBounds,gdsIndex,gdsClip};
