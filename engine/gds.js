// Read Manhattan GDSII in a browser or Node. Keep coordinates in database
// units while applying the instance transforms, then convert once to µm.
'use strict';
const gdsLimit = {bytes: 96 * 1024 * 1024, vertices: 6000000, items: 1200000, depth: 64, boxes: 650000};
function gdsCheck(ok,message='Incomplete GDSII record.'){
  if(!ok)throw new Error(message);
}
function gdsRead(bytes){
  gdsCheck(bytes.byteLength<=gdsLimit.bytes,'Choose a smaller cell export (up to 96 MB).');
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u=i=>v.getUint16(i),i32=i=>v.getInt32(i);
  function real8(i){
    const head=v.getUint8(i);
    let m=0;
    for(let j=1;j<=7;j++)m=256*m+v.getUint8(i+j);
    return (head&128?-1:1)*m*2**(4*((head&127)-64)-56);
  }
  const cells=new Map(),refs=new Set();
  const name=(a,n)=>{
    gdsCheck(n>0&&n<=512,'Invalid GDSII cell name.');
    const s=String.fromCharCode(...bytes.subarray(a,a+n)).replace(/\0+$/,'');
    gdsCheck(s&&/^[ -~]+$/.test(s),'Invalid GDSII cell name.');
    return s;
  };
  let unit,cell,part,ended=false,count=0,points=0,header=false;
  for(let p=0;p+4<=v.byteLength;){
    const len=u(p),tag=v.getUint8(p+2),start=p+4,n=len-4;
    gdsCheck(len>=4&&!(len%2)&&p+len<=v.byteLength,'Invalid or truncated GDSII stream.');
    if(!p)gdsCheck(tag===0&&n===2,'Choose a GDSII stream.');
    p+=len;
    if(tag===0){gdsCheck(!header);header=true;}
    else if(tag===3){gdsCheck(n===16&&!unit);unit=real8(start+8)*1e6;gdsCheck(unit>0&&unit<1e4,'Invalid GDS units.');}
    else if(tag===4){gdsCheck(!cell&&!part);ended=true;break;}
    else if(tag===5){gdsCheck(!cell&&!part);cell=[];}
    else if(tag===6){
      const key=name(start,n);
      gdsCheck(cell&&!cell.named&&!cells.has(key)&&cells.size<10000,'Duplicate or invalid cell.');
      cell.named=true;cells.set(key,cell);
    }
    else if(tag===7){gdsCheck(cell?.named&&!part);cell=null;}
    else if([8,9,10,11,12,20,21,45].includes(tag)){
      gdsCheck(cell?.named&&!part&&++count<=gdsLimit.items,'Invalid or oversized cell.');
      part={tag};
    }else if(tag===17){
      gdsCheck(part);
      if([10,11].includes(part.tag)){
        gdsCheck(part.ref&&part.xy?.length===(part.tag===10?1:3));
        if(part.tag===11)gdsCheck(part.cols>0&&part.rows>0,'Invalid array pitch.');
        refs.add(part.ref);cell.push(part);
      }else if(part.tag===12){
        if(part.text&&part.xy?.length)cell.push(part);
      }else if([8,9,45].includes(part.tag)){
        gdsCheck(part.layer!=null&&part.type!=null&&part.xy?.length>1,'Incomplete GDSII geometry.');
        cell.push(part);
      }
      part=null;
    }else if(part){
      const short=()=>{gdsCheck(n===2);return u(start)};
      const wide=()=>{gdsCheck(n===4);return i32(start)};
      switch(tag){
        case 13:part.layer=short();break;
        case 25:
          if(n>0&&n<=512)part.text=String.fromCharCode(...bytes.subarray(start,start+n)).replace(/[^ -~]/g,'').trim();
          break;
        case 22:case 14:case 46:part.type=short();break;
        case 15:part.width=wide();break;
        case 16:
          gdsCheck(n%8===0&&!part.xy&&(points+=n/8)<=gdsLimit.vertices,'Invalid or oversized XY data.');
          part.xy=Array.from({length:n/8},(_,i)=>[i32(start+i*8),i32(start+i*8+4)]);
          break;
        case 18:part.ref=name(start,n);break;
        case 19:gdsCheck(n===4);part.cols=u(start);part.rows=u(start+2);break;
        case 26:part.transform=short();break;
        case 27:case 28:gdsCheck(n===8);part[tag===27?'mag':'angle']=real8(start);break;
        case 33:part.ends=short();break;
        case 48:part.begin=wide();break;
        case 49:part.end=wide();break;
      }
    }
  }
  gdsCheck(header&&ended&&unit&&cells.size,'Missing GDSII library, units or end record.');
  const roots=[...cells.keys()].filter(k=>!refs.has(k));
  gdsCheck(roots.length,'No top cell. Check for a reference cycle.');
  return {cells,unit,roots};
}

// Sweep horizontal strips and rejoin consecutive equal runs. The inputs use
// fill parity within a polygon and union across separate stream elements.
function gdsScan(edges,inside){
  const events=new Map(),active=new Map(),boxes=[];
  function add(y,x,f){
    if(!events.has(y))events.set(y,[]);
    events.get(y).push([x,f]);
  }
  for(const [x,y0,y1,f] of edges){add(y0,x,f);add(y1,x,-f);}
  const ys=[...events.keys()].sort((a,b)=>a-b);
  let prev=new Map(),work=0;
  for(let j=0;j+1<ys.length;j++){
    const y=ys[j],end=ys[j+1],next=new Map();
    for(const [x,f] of events.get(y)){
      const d=(active.get(x)||0)+f;
      if(d)active.set(x,d);else active.delete(x);
    }
    gdsCheck((work+=active.size)<60000000,'Use a smaller cell for this preview.');
    let a=0,left;
    for(const x of [...active.keys()].sort((a,b)=>a-b)){
      const before=inside(a);a+=active.get(x);
      if(!before&&inside(a))left=x;
      if(before&&!inside(a)){
        const key=left+','+x;
        let b=prev.get(key);
        if(b)b[3]=end;
        else{
          b=[left,y,x,end];boxes.push(b);
          gdsCheck(boxes.length<=gdsLimit.boxes,'Too many layout regions for this preview.');
        }
        next.set(key,b);
      }
    }
    gdsCheck(!inside(a),'Unclosed boundary.');
    prev=next;
  }
  return boxes;
}
function gdsRectOp(rects,other=[],op='union'){
  // One count for each set. At most gdsLimit.boxes rectangles per operand.
  const edges=[],stride=gdsLimit.boxes+1;
  for(const [set,weight] of [[rects,1],[other,stride]]){
    gdsCheck(set.length<stride,'Use a smaller cell for this preview.');
    for(const [l,b,r,t] of set){edges.push([l,b,t,weight],[r,b,t,-weight]);}
  }
  return gdsScan(edges,n=>op==='subtract'?n>0&&n<stride:op==='intersect'?n>=stride&&n%stride!==0:n>0);
}
function gdsBoxes(part,points,scale){
  const path=part.tag===9;
  if(!path){
    gdsCheck(points.length>=5&&points[0][0]===points.at(-1)[0]&&points[0][1]===points.at(-1)[1],'Open or unsupported boundary.');
  }else{
    gdsCheck(part.width&&[0,2,4].includes(part.ends||0),'Use a nonzero, square-ended path.');
    if(part.ends===4)gdsCheck(part.begin!=null&&part.end!=null,'Missing path extensions.');
  }
  if(!path&&points.length===5){
    const [[a,b],[c,d],[e,f],[g,h]]=points;
    if(a!==e&&b!==f&&((a===c&&d===f&&e===g&&h===b)||(a===g&&h===f&&e===c&&d===b)))
      return [[Math.min(a,e),Math.min(b,f),Math.max(a,e),Math.max(b,f)]];
  }
  const edges=[],out=[];
  for(let j=1;j<points.length;j++){
    const [x,y]=points[j-1],[X,Y]=points[j],dx=Math.sign(X-x),dy=Math.sign(Y-y);
    gdsCheck(!dx||!dy,'This preview reads horizontal and vertical edges.');
    if(!dx&&!dy)continue;
    if(!path){
      if(!dx)edges.push([x,Math.min(y,Y),Math.max(y,Y),1]);
      continue;
    }
    const h=Math.abs(part.width)*(part.width<0?1:scale)/2;
    const ext=d=>part.ends===2?h:part.ends===4?d*scale:0;
    const a=j===1?ext(part.begin):h,b=j===points.length-1?ext(part.end):h;
    const u=x-a*dx,v=y-a*dy,U=X+b*dx,V=Y+b*dy;
    gdsCheck((U-u)*dx+(V-v)*dy>0,'Invalid path extensions.');
    out.push([Math.min(u,U)-h*Math.abs(dy),Math.min(v,V)-h*Math.abs(dx),
      Math.max(u,U)+h*Math.abs(dy),Math.max(v,V)+h*Math.abs(dx)]);
  }
  const rects=path?out:gdsScan(edges,n=>n%2!==0);
  gdsCheck(rects.length,'Empty layout boundary.');
  return rects;
}

function gdsExtract(library,layers,top=library.roots[0],options={}){
  const names=Object.keys(layers),labels=[];
  const role=new Map(names.map(k=>[layers[k],k]));
  gdsCheck(role.size===names.length,'Check the layer map.');
  const result=Object.fromEntries(names.map(k=>[k,[]])),outside=new Set(),route=new Set();
  let budget=gdsLimit.items,vertices=gdsLimit.vertices;
  const micron=d=>Math.round(d*library.unit*1e9)/1e9;
  function visit(name,[a,b,c,d,x,y],scale){
    gdsCheck(!route.has(name)&&route.size<gdsLimit.depth,'Cyclic or too deeply nested cell.');
    const cell=library.cells.get(name);
    gdsCheck(cell,'Missing reference to '+name+'.');
    gdsCheck((budget-=1+cell.length)>=0,'Use a smaller cell for this preview.');
    route.add(name);
    const at=([u,v])=>[x+a*u+b*v,y+c*u+d*v];
    for(const item of cell){
      if(item.ref){
        const {cols=1,rows=1,mag=1,angle=0,transform=0}=item;
        gdsCheck(angle%90===0&&!(transform&6)&&mag>0,'Use relative transforms in 90° steps.');
        gdsCheck(cols*rows<=budget,'Use a smaller array for this preview.');
        const m=scale*mag;
        gdsCheck(m>0&&m<1e8,'Invalid instance magnification.');
        const k=(angle/90%4+4)%4,C=[1,0,-1,0][k]*mag,S=[0,1,0,-1][k]*mag,F=transform&0x8000?-1:1;
        const step=[a*C+b*S,(-a*S+b*C)*F,c*C+d*S,(-c*S+d*C)*F];
        const [p,q=p,r=p]=item.xy;
        // GDSII array endpoints are already transformed in the parent frame.
        for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
          const origin=at(p.map((v,h)=>v+(q[h]-v)*i/cols+(r[h]-v)*j/rows));
          visit(item.ref,[...step,...origin],m);
        }
        continue;
      }
      if(item.tag===12){
        if(name===top||options.childLabels){
          const [x,y]=at(item.xy[0]);
          labels.push({pair:item.layer+'/'+item.type,x:micron(x),y:micron(y),text:item.text});
        }
        continue;
      }
      const pair=item.layer+'/'+item.type,key=role.get(pair);
      if(!key){outside.add(pair);continue;}
      gdsCheck((vertices-=item.xy.length)>=0,'Use a smaller cell for this preview.');
      const rects=gdsBoxes(item,item.xy.map(at),scale);
      gdsCheck(result[key].length+rects.length<=gdsLimit.boxes,'Use a smaller cell for this preview.');
      for(const box of rects){
        const rect=box.map(micron);
        gdsCheck(rect.every(x=>Number.isFinite(x)&&Math.abs(x)<1e7)&&rect[2]>rect[0]&&rect[3]>rect[1],'Check coordinates and units.');
        result[key].push(rect);
      }
    }
    route.delete(name);
  }
  visit(top,[1,0,0,1,0,0],1);
  for(const k of names)if(result[k].length>1)result[k]=gdsRectOp(result[k]);
  gdsCheck(names.some(key=>result[key]?.length),'No matching device layers. Check the process map.');
  return {top,unit:library.unit,labels,shapes:result,outside:[...outside].sort()};
}
// AREF coordinates are offsets in the parent, including the array orientation.
function gdsInstances(lib,top){
  const cell=lib.cells.get(top);
  gdsCheck(cell,'Missing cell '+top);
  return cell.filter(a=>a.ref).map(({ref,xy,cols=1,rows=1,angle=0,transform=0,mag=1},id)=>{
    const [p,q=p,r=p]=xy,um=lib.unit;
    return {ref,id,cols,rows,angle,mirror:!!(transform&32768),mag,
      x:p[0]*um,y:p[1]*um,dx:q.map((v,i)=>(v-p[i])*um/cols),dy:r.map((v,i)=>(v-p[i])*um/rows)};
  });
}
if(typeof module!=='undefined')module.exports={gdsRead,gdsExtract,gdsRectOp,gdsCheck,gdsLimit,gdsInstances,gdsBoxes};
