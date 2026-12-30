'use strict';
// Steady electron continuity on the Poisson control volumes. Linear potential
// on each face gives the exponentially fitted (Scharfetter–Gummel) flux.
// u=exp(-Vn/VT) is harmonic with positive edge weights. Both contacts are
// reservoirs. No electron flux crosses the oxide, side walls or deep P base.
// Holes are in equilibrium with the body. Separate thermal markers are not
// microscopic source terms in this DC problem.
// An isotropic field-dependent effective mobility. Use the same mobility
// for both terms and on each face so a uniform Vn gives zero net current.
function mobilityReduction(mobility,saturation,ex,ey){
  const c=100*mobility/saturation;
  return Math.sqrt(1+c*c*(ex*ex+ey*ey));
}
function electronContinuity({columns:n,depth,dx,grid,vt,top,offset,mobility=0,saturation=Infinity}){
  const m=depth.length,N=n*m,boundary=new Int8Array(N),order=[];
  const X=grid?i=>grid[i]:i=>dx*(i-(n-1)/2);
  for(let i=0;i<n;i++)if(top(X(i)).contact)boundary[i*m]=X(i)>0?1:-1;

  // Nested dissection makes repeated small sparse solves inexpensive. The
  // star-mesh updates only add positive conductances, even across depleted Si.
  function split(a,b,c,d){
    if(a>=b||c>=d)return;
    if(b-a>=d-c){
      const i=(a+b)>>1;
      split(a,i,c,d);split(i+1,b,c,d);
      for(let j=c;j<d;j++)if(!boundary[i*m+j])order.push(i*m+j);
    }else{
      const j=(c+d)>>1;
      split(a,b,c,j);split(a,b,j+1,d);
      for(let i=a;i<b;i++)if(!boundary[i*m+j])order.push(i*m+j);
    }
  }
  split(0,n,0,m);
  const K=order.length,rank=new Int32Array(N),graph=Array.from({length:K+2},()=>new Map());
  order.forEach((p,i)=>rank[p]=i);
  for(let k=0;k<N;k++)if(boundary[k])rank[k]=K+(boundary[k]>0?1:0);
  let size=0;
  function link(i,j){
    if(i>j){const tmp=i;i=j;j=tmp;}
    const links=graph[i];
    if(!links.has(j))links.set(j,size++);
    return links.get(j);
  }
  const from=[],to=[],slots=[],geometry=[];
  function edge(p,q,g){
    if(rank[p]===rank[q])return;
    from.push(p);to.push(q);slots.push(link(rank[p],rank[q]));geometry.push(g);
  }
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const k=i*m+j;
    if(i+1<n)edge(k,k+m,.5*(depth[Math.min(j+1,m-1)]-depth[Math.max(0,j-1)])/(X(i+1)-X(i)));
    if(j+1<m)edge(k,k+1,(.5*(X(Math.min(n-1,i+1))-X(Math.max(i-1,0))))/(depth[j+1]-depth[j]));
  }
  const start=new Int32Array(K+1),targets=[],indices=[],updates=[];
  for(let k=0;k<K;k++){
    start[k]=indices.length;
    for(const [i,slot] of graph[k]){targets.push(i);indices.push(slot);}
    for(let i=start[k];i<indices.length;i++)for(let j=i+1;j<indices.length;j++)
      updates.push(link(targets[i],targets[j]));
  }
  start[K]=indices.length;
  const terminal=link(K,K+1),neighbor=Int32Array.from(targets),id=Int32Array.from(indices);
  const fill=Int32Array.from(updates),g=new Float64Array(size),weights=new Float64Array(N);
  const solution=new Float64Array(K+2),mirror=solution.slice(),conductance=new Float64Array(from.length);
  const profile=new Float64Array(n-1);
  // Signed contributions through one central vertical face, already weighted
  // by cell depth. Their sum recovers profile[mid] without differentiating
  // an interpolated potential or mixing units with the screen depth.
  const mid=Math.floor((n-1)/2),byDepth=new Float64Array(m);
  const result={profile,total:0,byDepth};
  const inverse=new Float64Array(N);
  function solve(psi,vd,out,sx,sh){
    g.fill(0);
    for(let k=0;k<N;k++)inverse[k]=mobility?mobilityReduction(mobility,saturation,sx[k],sh[k]):1;
    for(let k=0;k<from.length;k++){
      const a=psi[from[k]],b=psi[to[k]],z=Math.abs(a-b)/vt;
      const G=2*geometry[k]/(inverse[from[k]]+inverse[to[k]])*Math.exp((Math.min(a,b)-offset)/vt)*(z<1e-7?1+.5*z:z/(-Math.expm1(-z)));
      conductance[k]=G;g[slots[k]]+=G;
    }
    let next=0;
    for(let k=0;k<K;k++){
      const end=start[k+1];let sum=0;
      for(let i=start[k];i<end;i++)sum+=g[id[i]];
      for(let i=start[k];i<end;i++){
        const share=g[id[i]]/=sum;
        for(let j=i+1;j<end;j++)g[fill[next++]]+=share*g[id[j]];
      }
    }
    // Solve for both complementary weights directly. Subtracting two
    // almost-unit numbers would erase the off-state drain current.
    solution[K]=0;solution[K+1]=1;mirror[K]=1;mirror[K+1]=0;
    for(let k=K-1;k>=0;k--){
      let r=0,l=0;
      for(let i=start[k];i<start[k+1];i++){
        const j=neighbor[i],c=g[id[i]];r+=c*solution[j];l+=c*mirror[j];
      }
      const norm=1/(r+l);
      solution[k]=r*norm;mirror[k]=l*norm;
    }
    const span=-Math.expm1(-vd/vt),reverse=Math.expm1(vd/vt);
    for(let k=0;k<N;k++){
      const w=weights[k]=solution[rank[k]];
      out[k]=w<.5?-vt*Math.log1p(-span*w):vd-vt*Math.log1p(reverse*mirror[rank[k]]);
    }
    // Flux expressed per unit device width, normalized by mobility and
    // contact density. Positive means electrons moving toward +x / +depth.
    profile.fill(0);byDepth.fill(0);
    for(let k=0;k<from.length;k++){
      const p=from[k],q=to[k];
      const delta=weights[p]+weights[q]<1?weights[q]-weights[p]:mirror[rank[p]]-mirror[rank[q]];
      const flux=vt*span*conductance[k]*delta;
      if(q===p+m){
        const face=Math.floor(p/m);
        profile[face]+=flux;
        if(face===mid)byDepth[p%m]+=flux;
      }
    }
    result.total=vt*span*g[terminal];
    return result;
  }
  return {solve,boundary};
}

// Iterate the carrier and potential equations together. Accelerate the
// fixed point in volts so the mixing remains well-scaled across the barrier.
function coupledSection(solver,transport,channelLength){
  const {psi,columns,depth}=solver,N=psi.length;
  const f=new Float64Array(N),next=f.slice(),r=f.slice(),field=solver.scalar(f,true);
  // Retain enough independent residual directions for a strongly inverted
  // channel at large lateral bias. Keep the same voltage tolerance.
  const history=Array.from({length:36},()=>({x:f.slice(),r:f.slice()}));
  // Reuse only fully converged frames. An automatic gate sweep revisits
  // these same voltages. A change in either other bias invalidates the table.
  const frames=new Map();
  let last=0,lastGate,lastBase;
  const previous=f.slice();
  let slopeStep=0;
  const dot=(a,b)=>{let s=0;for(let k=0;k<N;k++)s+=a[k]*b[k];return s;};
  function solve(gate,vd,body,base){
    const key=gate;
    if(vd!==last||base!==lastBase){frames.clear();slopeStep=0;}
    const cached=frames.get(key);
    if(cached){
      psi.set(cached.psi);f.set(cached.f);
      solver.prepare();field.prepare();
      slopeStep=0;lastGate=gate;
      return cached.stats;
    }
    const step=gate-lastGate;
    if(vd===0)f.fill(0);
    else if(slopeStep&&Math.abs(step/slopeStep)<=2&&Math.abs(step)<=.025){
      for(let k=0;k<N;k++){
        const predicted=f[k]+(step/slopeStep)*(f[k]-previous[k]);
        previous[k]=f[k];f[k]=Math.max(Math.min(0,vd),Math.min(Math.max(0,vd),predicted));
      }
    }
    else if(last){
      if(vd!==last)for(let k=0;k<N;k++)f[k]*=vd/last;
    }else{
      for(let k=0;k<N;k++)f[k]=vd*Math.max(0,Math.min(1,.5+solver.x[Math.floor(k/depth.length)]/channelLength));
    }
    if(!slopeStep||Math.abs(step/slopeStep)>2||Math.abs(step)>.025)previous.set(f);
    slopeStep=last===vd&&base===lastBase&&Math.abs(step)<=.025?step:0;
    let iterations=0,residual,solution,sweeps=0;
    for(let round=0;round<108;round++){
      // The conductivity depends on spatial derivatives. Resolve Poisson
      // more tightly than the outer tolerance, especially at strong bias.
      const stats=solver.solve(gate,body,base,f,false,round<14?7e-8:1e-9);
      sweeps+=stats.iterations;iterations=Math.max(iterations,stats.iterations);
      solver.prepare();
      solution=vd?transport.solve(psi,vd,next,solver.sx,solver.sh):{total:0,profile:new Float64Array(columns-1),byDepth:new Float64Array(depth.length)};
      if(!vd)next.fill(0);
      residual=0;
      for(let k=0;k<N;k++){
        r[k]=next[k]-f[k];residual=Math.max(residual,Math.abs(r[k]));
      }
      if(residual<3e-7){
        f.set(next);field.prepare();last=vd;
        lastGate=gate;lastBase=base;
        const stats={iterations,sweeps,rounds:round+1,residual,flux:{total:solution.total,profile:solution.profile.slice(),byDepth:solution.byDepth.slice()}};
        if(frames.size>=192)frames.delete(frames.keys().next().value);
        frames.set(key,{psi:psi.slice(),f:f.slice(),stats});
        return stats;
      }
      const len=round%history.length,slot=history[len];
      slot.x.set(next);slot.r.set(r);
      if(len){
        const prev=history[len-1];
        for(let k=0;k<N;k++){
          prev.x[k]-=next[k];prev.r[k]-=r[k];
        }
        // Modified Gram–Schmidt on differences of consecutive residuals.
        for(let i=0;i<len-1;i++){
          const v=history[i],a=dot(prev.r,v.r);
          for(let k=0;k<N;k++){prev.x[k]-=a*v.x[k];prev.r[k]-=a*v.r[k];}
        }
        const norm=Math.sqrt(dot(prev.r,prev.r));
        if(norm<1e-11){prev.x.fill(0);prev.r.fill(0);}
        else for(let k=0;k<N;k++){prev.x[k]/=norm;prev.r[k]/=norm;}
        for(let i=0;i<len;i++){
          const v=history[i],a=dot(r,v.r);
          for(let k=0;k<N;k++)next[k]-=a*v.x[k];
        }
      }
      for(let k=0;k<N;k++)f[k]=Math.min(Math.max(0,vd),Math.max(Math.min(0,vd),next[k]));
    }
    throw Error('Continuity did not converge: '+residual+' V');
  }
  return {solve,field,reset(){last=0;lastGate=lastBase=undefined;slopeStep=0;frames.clear();f.fill(0);solver.reset();}};
}
