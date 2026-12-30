'use strict';
// The worker keeps parsed libraries by file, then flattens one requested cell.
// An oversized repeated hierarchy can be explored without expanding its arrays.
function gdsHierarchy(lib,top,p){
  const cache=new Map(),path=new Set(),pairs=new Set(Object.values(p.layers));
  const api=typeof module!=='undefined'?require('./gds.js'):{gdsInstances,gdsBoxes};
  function bounds(){
    return [Infinity,Infinity,-Infinity,-Infinity];
  }
  function extend(b,x,y){b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y);}
  function visit(name){
    if(cache.has(name))return cache.get(name);
    if(path.has(name)||path.size>=64)throw Error('Cyclic or too deeply nested cell.');
    if(!lib.cells.has(name))throw Error('Missing reference to '+name);
    path.add(name);
    const box=bounds();let count=0,instances=0;
    for(const r of lib.cells.get(name)){
      if(r.ref||r.tag===12||!pairs.has(r.layer+'/'+r.type))continue;
      count++;
      if(r.tag===9){
        for(const [l,b,x,y] of api.gdsBoxes(r,r.xy,1)){
          extend(box,l*lib.unit,b*lib.unit);extend(box,x*lib.unit,y*lib.unit);
        }
      }else for(const [x,y] of r.xy)extend(box,x*lib.unit,y*lib.unit);
    }
    const children=api.gdsInstances(lib,name);
    for(const inst of children){
      if(inst.angle%90!==0||inst.mag<=0||inst.mag>=1e8)throw Error('Use orthogonal references and positive magnification.');
      const child=visit(inst.ref),copies=inst.rows*inst.cols;
      instances=Math.min(1e12,instances+(child.instances+1)*copies);
      count=Math.min(1e12,count+child.count*copies);
      if(!child.count)continue;
      const [l,b,r,t]=child.box,R=inst.angle*Math.PI/180,C=Math.cos(R)*inst.mag,S=Math.sin(R)*inst.mag;
      const rect=bounds();
      for(const x of [l,r])for(const Y of [b,t])for(const i of [0,inst.cols-1])for(const j of [0,inst.rows-1]){
        const y=inst.mirror?-Y:Y;
        const u=inst.x+x*C-y*S+i*inst.dx[0]+j*inst.dy[0],v=inst.y+x*S+y*C+i*inst.dx[1]+j*inst.dy[1];
        extend(box,u,v);extend(rect,u,v);
      }
      inst.rect=rect;
    }
    path.delete(name);
    const node={name,box,children,count,instances};
    cache.set(name,node);return node;
  }
  return visit(top);
}
function gdsInspect(lib,p,task){
  const a=typeof module!=='undefined'?Object.assign({},require('./gds.js'),require('./gds-circuit.js'),require('./gds-netlist.js')):{gdsExtract,gdsCircuit,gdsIdentify};
  let top=task.cell||lib.roots[0],h=gdsHierarchy(lib,top,p);
  if(!task.cell&&!h.count)for(const root of lib.roots.slice(1)){
    top=root;h=gdsHierarchy(lib,top,p);if(h.count)break;
  }
  if(!h.count)throw Error('No mapped shapes in '+top+'. Check the process.');
  const blocks=h.children.filter(c=>c.rect);
  let c;
  if(blocks.length&&(task.mode==='blocks'||(task.mode!=='detail'&&(h.count>350000||h.instances>120000)))){
    c={top,overview:true,bounds:h.box,parts:{blocks:blocks.map(b=>[...b.rect,0,b.id])},
      devices:[],nets:[null],warnings:[],outside:[],physical:0};
  }else{
    if(h.count>1200000||h.instances>1200000)throw Error('Open a child instance for detail.');
    const data=a.gdsExtract(lib,p.layers,top);
    c=a.gdsCircuit(data,p,task.window);
    a.gdsIdentify(c,task.netlist,task.subckt);
  }
  const roots=new Set(lib.roots);
  c.hierarchy=h;c.library=[...roots,...[...lib.cells.keys()].filter(k=>!roots.has(k))];
  return c;
}
function gdsWorker(){
  const sources=new Map(),cache=new Map();
  self.onmessage=({data:q})=>{
    try{
      const {key,profile,job}=q;
      if(!sources.has(key)){
        if(!q.raw&&!q.bytes)throw Error('Reopen the file.');
        const b=q.raw?Uint8Array.from(atob(q.raw),ch=>ch.charCodeAt(0)):new Uint8Array(q.bytes);
        const lib=gdsRead(b);sources.set(key,lib);
        if(sources.size>3)sources.delete(sources.keys().next().value);
      }
      const lib=sources.get(key);
      const id=JSON.stringify([key,profile,job.cell,job.window,job.mode,job.subckt]);
      let model=!job.netlist&&cache.get(id);
      if(!model){
        model=gdsInspect(lib,profile,job);
        if(!job.netlist&&model.hierarchy.count<=65000){
          cache.set(id,model);if(cache.size>3)cache.delete(cache.keys().next().value);
        }
      }
      self.postMessage({ticket:q.ticket,model,resident:[...sources.keys()]});
    }catch(e){self.postMessage({ticket:q.ticket,resident:[...sources.keys()],error:e.message||'Unable to open layout.'});}
  };
}
if(typeof module!=='undefined')module.exports={gdsInspect,gdsHierarchy};
