// The footprint comes from the stream. Only the vertical stack and finish
// come from the reference device. Mask edges remain in µm until rendering.
'use strict';
function processProfile(p){
  const fields=['field','body','poly','gateOxDrawn','junction','m1Bottom','m1'];
  const layers={},stack={};
  for(const k of ['sd','gate','via','metal','implant','wellbody']){
    const pair=p?.layers?.[k];
    if(typeof pair!=='string'||!/^\d{1,5}\/\d{1,5}$/.test(pair))throw Error('Missing layer pair for '+k+'.');
    layers[k]=pair;
  }
  if(new Set(Object.values(layers)).size!==6)throw Error('Use distinct layer pairs.');
  for(const field of fields){
    const n=p.stack?.[field];
    if(!Number.isFinite(n)||n<=0||n>100)throw Error('Check the stack value for '+field+'.');
    stack[field]=n;
  }
  if(!(stack.body>stack.field&&stack.field>stack.junction&&stack.m1Bottom>stack.gateOxDrawn+stack.poly))
    throw Error('Check the order of the stack heights.');
  if(typeof p.technology!=='string'||!p.technology.trim()||p.technology.length>48)throw Error('Name the process.');
  return {technology:p.technology,layers,stack};
}
function gdsLayout(data,stack){
  const ops=typeof module!=='undefined'?require('./gds.js'):{gdsRectOp,gdsCheck,gdsLimit};
  return gdsSlice(data,stack,ops);
}
function gdsSlice(data,stack,{gdsRectOp,gdsCheck,gdsLimit}){
  const {shapes:s}=data;
  const {sd,gate,metal,via}=s;
  const intersect=(a,b)=>gdsRectOp(a,b,'intersect'),without=(a,b)=>gdsRectOp(a,b,'subtract');
  const all=[...sd,...gate,...metal,...via,...s.implant,...s.wellbody];
  gdsCheck(all.length&&all.length<=gdsLimit.boxes,'Choose a smaller cell.');
  const bounds=[0,1,2,3].map(j=>(j<2?Math.min:Math.max)(...all.map(b=>b[j])));
  const [xl,yb,xr,yt]=bounds;
  const cx=(xl+xr)/2,cy=(yb+yt)/2;
  const width=xr-xl+1.28,depth=yt-yb+.76;
  const frame=[cx-width/2,cy-depth/2,cx+width/2,cy+depth/2];
  const scale=Math.min(2.2,12/Math.max(width,depth));
  const polyTop=stack.gateOxDrawn+stack.poly;
  const channel=intersect(sd,gate),doped=without(sd,gate);
  const underGate=intersect(via,gate),underDiff=without(via,gate);
  const unattached=without(underDiff,sd).length||without(via,metal).length;
  const isolation=without([frame],sd);
  const bottom=-stack.body;
  const solids=[];
  function place(id,mat,rects,low,high,round=0){
    for(const rect of rects)solids.push({id,mat,rect,low,high,round});
  }
  place('body','body',[frame],bottom,-stack.field);
  place('body','body',sd,-stack.field,-stack.junction);
  place('body','body',channel,-stack.junction,0);
  place('sti','oxide',isolation,-stack.field,0);
  place('sd','sd',doped,-stack.junction,0);
  place('gateOx','gateOx',channel,0,stack.gateOxDrawn);
  place('sti','oxide',without(gate,sd),0,stack.gateOxDrawn);
  place('gate','gate',gate,stack.gateOxDrawn,polyTop,.026);
  place('via','plug',underGate,polyTop,stack.m1Bottom,.016);
  place('via','plug',underDiff,0,stack.m1Bottom,.016);
  place('metal','metal',metal,stack.m1Bottom,stack.m1Bottom+stack.m1,.024);
  const info=[];
  if(data.outside.length)info.push('Unmapped layers · '+data.outside.slice(0,6).join(', ')+(data.outside.length>6?' …':''));
  if(unattached)info.push('Check contact overlap.');
  if(underGate.length+underDiff.length!==via.length)info.push('Check contacts across poly edges.');
  return {data,bounds,width,depth,scale,cx,cy,solids,channel,info,polyTop};
}
// Cancel shared edges of adjoining strips, keeping just the mask perimeter.
function gdsPerimeter(boxes){
  const result=[];
  for(const vertical of [true,false]){
    const lines=new Map();
    for(const [l,b,r,t] of boxes){
      for(const axis of vertical?[l,r]:[b,t]){
        if(!lines.has(axis))lines.set(axis,[]);
        lines.get(axis).push(...(vertical?[b,t]:[l,r]));
      }
    }
    for(const [axis,ends] of lines){
      ends.sort((a,b)=>a-b);
      for(let i=0;i<ends.length;i+=2){
        const a=ends[i],b=ends[i+1];
        if(b>a)result.push(vertical?[axis,a,axis,b]:[a,axis,b,axis]);
      }
    }
  }
  return result;
}
function gdsDraw(layout,api,plan){
  const {scale,cx,cy,solids,data}=layout;
  const X=x=>scale*(x-cx),Z=y=>scale*(cy-y);
  for(const {id,mat,rect:[l,b,r,t],low,high,round} of solids){
    const draw=round?api.pad:api.box;
    draw(id,api.materials[mat],X(l),X(r),low*scale,high*scale,Z(t),Z(b),round*scale/2.2);
  }
  for(const [id,rects] of Object.entries(data.shapes)){
    if((id==='implant'||id==='wellbody')&&rects.length){
      const {T}=api,vertices=[];
      for(const [l,b,r,t] of gdsPerimeter(rects))vertices.push(X(l),0,Z(b),X(r),0,Z(t));
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      const ink=new T.LineBasicMaterial({color:plan[id][1],depthTest:false,depthWrite:false,toneMapped:false,transparent:true});
      const mask=api.add(id,new T.LineSegments(geo,ink),0,.005,0);
      mask.userData.plan=true;mask.userData.passThrough=true;mask.renderOrder=plan[id][3];mask.visible=false;
      continue;
    }
    for(const [l,b,r,t] of rects)api.footprint(id,X(l),X(r),Z(t),Z(b),.001);
  }
}
if(typeof module!=='undefined')module.exports={processProfile,gdsLayout,gdsDraw,gdsPerimeter};
