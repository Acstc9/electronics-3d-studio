'use strict';
// Walk the actual diamond bond graph. A waypoint constrains the path,
// never substitutes for a vacancy at a bond site.
function bondRoutes(bonds){
  const used=new Set();
  function path(points){
    const route=[];
    let start;
    for(const [x,y,z] of points){
      let goal,d=Infinity;
      for(const b of bonds){
        const cost=(b.x-x)**2+(b.y-y)**2+1.5*(b.z-z)**2;
        if(cost<d&&!used.has(b)){d=cost;goal=b;}
      }
      if(!goal)throw Error('No unoccupied site');
      if(start===goal)continue;
      if(!start){route.push(goal);start=goal;continue;}
      const parent=new Map([[start,null]]),queue=[start];
      const lo=Math.min(start.z,goal.z)-.62,hi=Math.max(start.z,goal.z)+.62;
      for(let j=0;j<queue.length&&!parent.has(goal);j++){
        const p=queue[j];
        for(const {to:b} of p.nb){
          if(b.z<lo||b.z>hi||parent.has(b)||used.has(b))continue;
          parent.set(b,p);queue.push(b);
        }
      }
      if(!parent.has(goal))throw Error('No bond path near '+[x,y,z]);
      const part=[];
      for(let b=goal;b!==start;b=parent.get(b))part.push(b);
      for(const b of part.reverse()){
        const repeat=route.indexOf(b);
        if(repeat<0)route.push(b);
        else route.length=repeat+1;
      }
      start=goal;
    }
    for(const b of route)used.add(b);
    return route;
  }
  const holes=[];
  function clear(){
    for(const h of holes){
      h.b.missing=-1;
      if(h.next)h.next.to.missing=-1;
    }
    holes.length=0;
  }
  function vacancy(route,t,mark=false){
    const u=(route.length-1)*Math.max(0,Math.min(t,1)),i=Math.floor(u),b=route[i];
    const side=i?route[i-1].nb.find(e=>e.to===b).side:0;
    const next=i+1<route.length?b.nb.find(e=>e.to===route[i+1]):null;
    if(b.missing>=0||next?.to.missing>=0)return;
    b.missing=side;if(next)next.to.missing=next.side;
    const h={b,side,next,f:u-i,mark};
    holes.push(h);
    return h;
  }
  return {path,used,holes,clear,vacancy};
}

// Smooth positions for mobile electrons. t spans the whole contact path.
function chargeCurve(points,t,phase=0){
  const u=Math.max(0,Math.min(1,t))*(points.length-1);
  const i=Math.min(points.length-2,Math.floor(u)),f=u-i;
  const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(i+2,points.length-1)];
  const jitter=.053*Math.sin(Math.PI*t);
  const at=k=>b[k]+.5*f*(c[k]-a[k]+f*(2*a[k]-5*b[k]+4*c[k]-d[k]+f*(3*(b[k]-c[k])+d[k]-a[k])))+
    jitter*Math.sin((42+k*17)*t+phase+2*k);
  return {x:at(0),y:at(1),z:at(2)};
}
