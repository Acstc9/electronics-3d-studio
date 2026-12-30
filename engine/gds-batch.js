'use strict';
// Layer style, plan pattern and draw order are independent of the input map.
function gdsPalette(p){
  const sky=p.family==='sky',ihp=p.family==='ihp';
  const layers=[],plan={};
  function entry(id,label,color,mask,tint=color,on=true,order=layers.length){
    if(p.colors[id])[color,tint]=p.colors[id];
    layers.push([id,label,color,mask||label,on]);
    if(mask)plan[id]=[mask,tint,1+layers.length%3,order,mask];
  }
  const metals=['#06ddea','#b084fa','#f99066','#65dbc3','#8aa8fa','#eed08c','#d7bdff'];
  const top=['#00e6e6','#b48bff','#ff9559','#50f9af','#859cff','#ffe04f','#dcaffc'];
  for(const [k,name,cutName,,,cut] of [...p.levels].reverse()){
    const index=k==='li'?-1:k==='metal'?0:Number(k.slice(1))-1;
    const code=sky?(index<0?'LI1':'MET'+(index+1)):ihp?name.replaceAll(' ',''):name.replaceAll(' ','').toUpperCase();
    entry(k,name,index<0?'#c399ff':metals[index],code,index<0?'#b77fff':top[index],true,13+2*index);
    entry(cut,cutName,'#ffca18',sky&&cut==='v1'?'VIA':cutName==='Contacts'?'CONT':cutName.replaceAll(' ','').toUpperCase(),cut==='via'?'#00cc66':'#ffe252',true,14+2*index);
  }
  entry('cap','MIM plate','#f3aa79','CAPM','#ffbe66',true,18);
  entry('gate','Polysilicon','#395cff',sky?'POLY':ihp?'GatPoly':'POLY1',ihp?'#f24c5a':'#3030ff',true,6);
  entry('gateOx','Gate oxide','#ffe67c',null);
  entry('sd','Active','#ff4b48',ihp?'Activ':'DIFF',ihp?'#3ddd78':'#ff4545',true,4);
  entry('tap','Body contacts','#ea8ca3',ihp?'Activ · taps':sky?'TAP':'DIFF · taps','#e98984',true,5);
  entry('well','N-well','#6792eb',ihp?'NWell':'NWELL','#6e91eb',true,1);
  entry('pwell','P-well','#ac86d5','PWELL','#ac86d5',true,1);
  entry('sti','STI','#cbd6e1',null);
  entry('body','Substrate','#9684cf',null);
  entry('implant','N implant','#cccce9',ihp?'nSD':sky?'NSDM':'NIMP','#ccccd9',false,2);
  entry('pimp','P implant','#eeacbe',ihp?'pSD':sky?'PSDM':'PIMP','#eeacbe',false,3);
  entry('wellbody','Body marker','#ffffcc',sky?'NWELL pin':ihp?'NWell pin':'WELLBODY','#ffffcc',false,2);
  entry('res','Resistor ID','#ef9eff','POLYRES','#ef9eff',false,7);
  entry('blocks','Instances','#b992ef','Instances','#a384f9',true,0);
  return {layers,plan};
}
function gdsViewport(c,p){
  const bounds=gdsEnvelope(c.bounds),[a,b,x,y]=bounds,width=x-a,depth=y-b;
  const height=Math.max(p.stack.poly+p.stack.gateOxDrawn,...p.levels.map(([id,,,z,h])=>c.parts[id]?.length?h:0));
  const k=Math.min(2.2,12/Math.max(width,depth,height+p.stack.body));

  return {k,width:k*width,depth:k*depth,base:-k*p.stack.body,top:k*height,cx:(x+a)/2,cy:(y+b)/2,bounds};
}
function gdsBatches(api,c,p,v,palette,firstFront,state){
  const {T,add,paint}=api,{k,cx,cy}=v,stack=p.stack;
  const src=c.parts,batches=[],base=[v.bounds];
  const polyTop=stack.poly+stack.gateOxDrawn;
  const neutral=paint('gds-metal',0xffffff,.54,.19,.84,.75);
  const satin=paint('gds-solid',0xffffff,.10,.28,.58,.54);
  const colors=Object.fromEntries(palette.layers.map(([k,,color])=>[k,color]));
  function make(id,items,y0,y1,{tone=colors[id],flat=false,metal=false,overlay=false,special=false,pass=false}={}){
    if(!items?.length)return;
    // Tile dense layers. Sorted bins and conservative bounds work across
    // all cuts and selections. Sparse layers still cost just one draw.
    if(items.length>4500&&items.tile===undefined){
      const tiles=new Map(),[l,b,x,y]=v.bounds;
      const n=Math.min(9,Math.ceil(Math.sqrt(items.length/1250)));
      for(const r of items){
        const key=n*Math.floor(n*((r[1]+r[3])/2-b)/(y-b))+Math.floor(n*((r[0]+r[2])/2-l)/(x-l));
        if(!tiles.has(key)){const list=[];list.tile=key;tiles.set(key,list);}
        tiles.get(key).push(r);
      }
      for(const list of tiles.values())make(id,list,y0,y1,{tone,flat,metal,overlay,special,pass});
      return;
    }
    const plan=palette.plan[id];
    const geom=flat?new T.PlaneGeometry(1,1).rotateX(-Math.PI/2):new T.BoxGeometry(1,1,1);
    const mat=flat?new T.ShaderMaterial({
      transparent:true,depthWrite:false,toneMapped:false,extensions:{derivatives:true},
      vertexShader:`varying vec2 pos; varying vec3 tint;
      void main(){pos=uv; tint=instanceColor; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`,
      fragmentShader:`varying vec2 pos; varying vec3 tint;
      void main(){
        vec2 px=max(fwidth(pos),vec2(.0000001));
        vec2 edge=min(pos,1.-pos)/px;
        float border=1.-smoothstep(.65,1.3,min(edge.x,edge.y));
        float hatch=1.-smoothstep(.45,1.1,abs(mod(gl_FragCoord.x+`+(plan[2]===1?'':'-')+`gl_FragCoord.y,10.)-5.));
        float hit=step(1.01,tint.r);
        float a=`+(id==='well'||id==='pwell'?'.12+.3*border':id==='implant'||id==='pimp'||id==='wellbody'?'.05+.85*border':'.52+.32*border+.14*hatch')+`;
        gl_FragColor=vec4(tint,min(1.,a+hit));
      }`
    }):metal?neutral:satin;
    const mesh=add(id,new T.InstancedMesh(geom,mat,items.length),0,0,0);
    mesh.frustumCulled=items.tile!==undefined;mesh.userData.plan=flat;mesh.visible=!flat;
    if(flat)mesh.renderOrder=overlay?80:plan[3];
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(items.length*3),3).setUsage(T.DynamicDrawUsage);
    const rgb=color=>{const r=new T.Color(color);if(flat)r.convertLinearToSRGB();return r;};
    const regular=rgb(flat?plan[1]:tone),warm=rgb(flat?plan[1]:'#ef779c');
    const packed=new Float32Array(items.length*6);
    for(let i=0;i<items.length;i++){
      const r=items[i],j=6*i;
      packed[j]=(r[0]-cx)*k;packed[j+1]=(r[2]-cx)*k;
      packed[j+2]=(cy-r[3])*k;packed[j+3]=(cy-r[1])*k;
      packed[j+4]=(typeof y0==='function'?y0(r):y0)*k;
      packed[j+5]=y1*k;
    }
    let box;
    if(mesh.frustumCulled){
      box=new T.Box3();
      const pos=new T.Vector3();
      for(let j=0;j<packed.length;j+=6){
        box.expandByPoint(pos.set(packed[j],flat?.001*mesh.renderOrder:packed[j+4],packed[j+2]));
        box.expandByPoint(pos.set(packed[j+1],flat?.001*mesh.renderOrder+.0001:packed[j+5],packed[j+3]));
      }
      mesh.boundingSphere=box.getBoundingSphere(new T.Sphere());
    }
    batches.push({items,id,flat,mesh,packed,regular,warm,overlay,special,pass,box});
  }
  function layer(id,items,lo,hi,options={}){
    make(id,items,lo,hi,options);
    if(palette.plan[id])make(id,items,0,0,{...options,flat:true});
  }
  if(c.overview){
    const colors=[[.20,.57,.62],[.48,.35,.73],[.62,.43,.20],[.22,.40,.76],[.43,.64,.42],[.64,.36,.45]];
    for(const inst of c.hierarchy.children){
      let hash=0;
      for(const letter of inst.ref)hash=(hash*31+letter.charCodeAt(0))>>>0;
      inst.tone=colors[hash%colors.length];
    }
    layer('blocks',src.blocks,0,.26);
    make('body',base,-stack.body,0);
  }else{
    const active=[...src.sd,...src.tap,...src.channel];
    const iso=src.sti;
    make('body',base,-stack.body,-stack.field);
    make('body',active,-stack.field,-stack.junction);
    make('body',src.channel,-stack.junction,0,{pass:true});
    layer('well',src.well,-stack.body+.035,-stack.junction);
    if(src.pwell?.length)layer('pwell',src.pwell,-stack.body+.03,-stack.junction);
    make('sti',iso,-stack.field,0);
    layer('sd',src.sd,-stack.junction,0,{special:true});
    layer('tap',src.tap,-stack.junction,0,{special:true});
    make('gateOx',src.channel,0,stack.gateOxDrawn);
    make('sd',src.channel,0,0,{flat:true,pass:true});
    layer('gate',src.gate,stack.gateOxDrawn,polyTop);
    // The selected device covers just its channel fingers. The poly strap
    // and other devices on that gate remain independently traceable.
    layer('gate',src.channel,0,polyTop+.006,{overlay:true});
    for(const mask of ['implant','pimp','wellbody','res'])make(mask,src[mask],0,0,{flat:true});
    let previous=0;
    for(const [id,,,lo,hi,cut] of p.levels){
      const floor=previous;
      layer(id,src[id],lo,hi,{metal:true});
      layer(cut,src[cut],r=>r[5]==='gate'?polyTop:r[5]==='cap'?3.871:floor,lo,{metal:true});
      previous=hi;
    }
    if(src.cap?.length)layer('cap',src.cap,3.671,3.871,{metal:true});
  }
  let plane;
  function update(front,cutOnly=false){
    plane=front;
    const {net,device,solo,block}=state(),focus=!!(net||device);
    const isolated=!!(focus&&solo);
    for(const B of batches){
      const {flat,id,items,packed:P,mesh,regular,warm}=B;
      if(cutOnly&&flat)continue;
      const M=mesh.instanceMatrix.array,C=mesh.instanceColor.array;
      const remap=B.overlay||isolated||B.wasSolo||B.previous!==front;
      B.wasSolo=isolated;B.previous=front;
      let count=0;
      for(let i=0;i<items.length;i++){
        const r=items[i],j=i*6;
        const hit=B.overlay?!!device&&r[5]===device:net?r[4]===net&&id!=='body'&&!B.pass:false;
        if(B.overlay&&!hit)continue;
        if(focus&&solo&&!hit)continue;
        const z0=P[j+2],z1=flat?P[j+3]:Math.min(front,P[j+3]);
        if(z1<=z0+1e-8)continue;
        const a=16*count,u=3*count++;
        if(remap){
          M[a]=P[j+1]-P[j];M[a+5]=flat?1:P[j+5]-P[j+4];M[a+10]=z1-z0;
          M[a+12]=(P[j]+P[j+1])*.5;M[a+13]=flat?.001*mesh.renderOrder:(P[j+4]+P[j+5])*.5;
          M[a+14]=(z0+z1)*.5;M[a+15]=1;
        }
        const col=B.special&&r[5]==='p'?warm:regular;
        const f=focus?(flat?.32:.115):id==='via'||id==='mcon'?1.32:1;
        if(id==='blocks'&&block===r[5]){
          C[u]=1.35;C[u+1]=.81;C[u+2]=.22;
        }else if(id==='blocks'){
          const tone=c.hierarchy.children[r[5]].tone;
          C[u]=tone[0];C[u+1]=tone[1];C[u+2]=tone[2];
        }else if(hit){C[u]=flat?1.08:2.5;C[u+1]=flat?.85:1.46;C[u+2]=flat?.27:.1;}
        else {C[u]=col.r*f;C[u+1]=col.g*f;C[u+2]=col.b*f;}
      }
      mesh.count=count;if(remap)mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
    }
  }
  function hitTest(ray,top){
    let result=null,distance=Infinity;
    const q=new T.Box3(),v=new T.Vector3();
    const {device,solo,net}=state();
    for(const B of batches){
      if(B.id==='body'||B.id==='sti'||(B.box&&!ray.intersectsBox(B.box))||B.flat!==top||!B.mesh.visible||!B.mesh.parent.visible||B.pass||B.mesh.count===0)continue;
      if(!['blocks','well'].includes(B.id)&&!B.overlay&&!B.items[0][4])continue;
      const P=B.packed;
      for(let i=0;i<B.items.length;i++){
        const j=i*6,r=B.items[i];
        if(B.overlay&&r[5]!==device)continue;
        if(solo&&(device||net)&&!B.overlay&&r[4]!==net)continue;
        const z=top?P[j+3]:Math.min(plane,P[j+3]);
        if(z<=P[j+2])continue;
        const y=.001*B.mesh.renderOrder;
        q.min.set(P[j],top?y:P[j+4],P[j+2]);q.max.set(P[j+1],top?y+.00002:P[j+5],z);
        if(!ray.intersectBox(q,v))continue;
        const d=v.distanceToSquared(ray.origin);
        if(d>=distance)continue;
        distance=d;result={id:B.id,net:r[4],instance:r[5],x:cx+v.x/k,y:cy-v.z/k};
      }
    }
    if(result?.id==='gate'||result?.id==='gateOx'){
      const {x,y}=result;
      result.device=src.channel.find(([l,b,r,t])=>x>=l&&x<=r&&y>=b&&y<=t)?.[5];
    }
    return result;
  }
  update(firstFront);
  return {update,hitTest,batches};
}
