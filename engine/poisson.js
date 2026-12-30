'use strict';
// Finite-volume Poisson equation in a uniform material. Coordinates are µm,
// depth is positive into the cut. The upper boundary is oxide, insulation or
// a contact. The bottom is a neutral reservoir, both sides are insulating.
// Potential is in V. Net doping and electron/hole densities are in cm^-3.
// A quasi-Fermi potential can be specified per column or per grid node.
function siliconPoisson({half,columns,grid,depth,dopant,top,vt=.02585,ni=1e10}){
  const n=columns,m=depth.length,dx=2*half/(n-1);
  const eps=11.7*8.8541878e-14,q=1.602176634e-19,charge=q/eps*1e-8;
  const array=()=>new Float64Array(n*m);
  const psi=array(),rho=array(),fixed=array(),diag=array(),west=array(),east=array();
  const up=array(),down=array(),area=array(),ratio=new Float64Array(Math.max(n,m)),rhs=ratio.slice();
  const x=grid||Float64Array.from({length:n},(_,i)=>dx*(i-(n-1)/2)),edge=[],electron=new Float64Array(n);
  const width=i=>.5*(x[Math.min(n-1,i+1)]-x[Math.max(0,i-1)]);
  // Map the adaptive grid onto equally spaced texels only for display.
  const mapping=Array.from({length:n},(_,i)=>{
    const px=dx*(i-(n-1)/2);let a=0;
    while(a<n-2&&x[a+1]<px)a++;
    return [a,(px-x[a])/(x[a+1]-x[a])];
  });
  const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
  for(let i=0;i<n;i++){
    const w=width(i);
    const face=edge[i]=top(x[i]);
    for(let j=0;j<m-1;j++){
      const k=i*m+j;
      const above=j?depth[j]-depth[j-1]:0,below=depth[j+1]-depth[j];
      const h=.5*(above+below);
      west[k]=i?h/(x[i]-x[i-1]):0;
      east[k]=i<n-1?h/(x[i+1]-x[i]):0;
      up[k]=j?w/above:0;
      down[k]=w/below;
      area[k]=charge*w*h;
      fixed[k]=area[k]*dopant(x[i],depth[j]);
      diag[k]=west[k]+east[k]+up[k]+down[k]+(j?0:w*(face.oxide||0));
    }
    face.weight=w*(face.oxide||0);
  }
  let iterations=0,error=0;
  // Line Newton relaxation resolves the tightly spaced vertical nodes as a
  // tridiagonal block. Use the last converged solution for the next frame.
  function solve(gate,body,ref,quasi,final=true,tolerance=2e-6){
    const nodes=typeof quasi==='function'?null:quasi;
    for(let i=0;i<n;i++){
      const p=i*m,face=edge[i];
      electron[i]=nodes?nodes[p]:quasi(x[i]);
      if(face.contact)psi[p]=electron[i]+face.offset;
      psi[p+m-1]=ref;
      rho[p]=fixed[p]+face.weight*gate;
    }
    const exp=Math.exp,inv=1/vt;
    for(iterations=1;iterations<=480;iterations++){
      error=0;
      // Alternate the sweep direction every few passes to keep the SOR gain.
      const step=(iterations&8)?-1:1;
      for(let i=step>0?0:n-1;i>=0&&i<n;i+=step){
        const p=i*m,vn=electron[i],begin=edge[i].contact?1:0;
        for(let j=begin;j<m-1;j++){
          const k=p+j,u=psi[k];
          const a=(body-u)*inv,b=(u-(nodes?nodes[k]:vn))*inv;
          const holes=ni*exp(a>34?34:a),el=ni*exp(b>34?34:b);
          let r=(j?fixed[k]:rho[k])+area[k]*(holes-el)-diag[k]*u+down[k]*psi[k+1];
          if(j)r+=up[k]*psi[k-1];
          if(i)r+=west[k]*psi[k-m];
          if(i<n-1)r+=east[k]*psi[k+m];
          let d=diag[k]+area[k]*(holes+el)*inv;
          if(j!==begin){d-=up[k]*ratio[j-1];r+=up[k]*rhs[j-1];}
          ratio[j]=down[k]/d;
          rhs[j]=r/d;
        }
        let delta=0;
        for(let j=m-2;j>=begin;j--){
          delta=rhs[j]+ratio[j]*delta;
          const ab=Math.abs(delta);
          if(ab>error)error=ab;
          const v=ab>.018?delta:1.62*delta;
          psi[p+j]+=v>.09?.09:v<-.09?-.09:v;
        }
      }
      if(error<tolerance)break;
      // Near a gate edge the fine lateral cells are much narrower than
      // the deeper cells. Relax along these rows too to avoid a slow mode.
      if((iterations&1)===0)for(let j=1;j<m-1;j++){
        if(depth[j+1]-depth[j-1]<.012)continue;
        for(let i=0;i<n;i++){
          const k=i*m+j,u=psi[k],a=(body-u)*inv,b=(u-(nodes?nodes[k]:electron[i]))*inv;
          const holes=ni*exp(a>34?34:a),el=ni*exp(b>34?34:b);
          let r=fixed[k]+area[k]*(holes-el)-diag[k]*u+down[k]*psi[k+1]+up[k]*psi[k-1];
          let d=diag[k]+area[k]*(holes+el)*inv;
          if(i){r+=west[k]*(psi[k-m]+rhs[i-1]);d-=west[k]*ratio[i-1];}
          if(i<n-1)r+=east[k]*psi[k+m];
          ratio[i]=east[k]/d;rhs[i]=r/d;
        }
        let advance=0;
        for(let i=n-1;i>=0;i--){
          advance=rhs[i]+ratio[i]*advance;
          const v=Math.abs(advance)>.018?advance:1.5*advance;
          psi[i*m+j]+=v>.09?.09:v<-.09?-.09:v;
        }
      }
    }
    if(!Number.isFinite(error)||error>=tolerance)throw Error('Unconverged cross section');
    if(final)prepare();
    return {iterations,error};
  }
  // One C1 potential surface. Take both derivatives analytically from the
  // same Hermite patches as the potential, even in cells at the N+ edges.
  // Shape-preserving nodal slopes suppress ringing across abrupt junctions.
  function scalar(psi,reflect=false){
    const sx=array(),sh=array(),sxh=array();
    const limited=(a,b,l,r)=>a*b>0?3*(l+r)/((l+2*r)/a+(2*l+r)/b):0;
    function prepare(){
      for(let i=0;i<n;i++)for(let j=0;j<m;j++){
        const k=i*m+j;
        if(i&&i<n-1){
          const l=x[i]-x[i-1],r=x[i+1]-x[i];
          sx[k]=limited((psi[k]-psi[k-m])/l,(psi[k+m]-psi[k])/r,l,r);
        }
        if(reflect&&((!j&&!edge[i].contact)||j===m-1))sh[k]=0;
        else if(!j)sh[k]=(psi[k+1]-psi[k])/(depth[1]-depth[0]);
        else if(j===m-1)sh[k]=(psi[k]-psi[k-1])/(depth[j]-depth[j-1]);
        else{
          const l=depth[j]-depth[j-1],r=depth[j+1]-depth[j];
          sh[k]=limited((psi[k]-psi[k-1])/l,(psi[k+1]-psi[k])/r,l,r);
        }
      }
      for(let i=1;i<n-1;i++)for(let j=1;j<m-1;j++){
        const k=i*m+j;
        const ax=(sh[k+m]-sh[k-m])/(x[i+1]-x[i-1]),ay=(sx[k+1]-sx[k-1])/(depth[j+1]-depth[j-1]);
        sxh[k]=sx[k]&&sh[k]&&ax*ay>0?Math.sign(ax)*Math.min(Math.abs(ax),Math.abs(ay)):0;
      }
    }
    function cubic(t,w,a,b,p,q){
      const diff=b-a;
      return a+t*(w*p+t*(3*diff-w*(2*p+q)+t*(w*(p+q)-2*diff)));
    }
    function derivative(t,w,a,b,p,q){
      return p+t*((6*(b-a)/w-4*p-2*q)+t*(3*(p+q)-6*(b-a)/w));
    }
    function sample(u,d){
      let i=0,end=n-1;
      while(end-i>1){
        const mid=(i+end)>>1;
        if(x[mid]<=u)i=mid;else end=mid;
      }
      const span=x[i+1]-x[i],a=clamp((u-x[i])/span,0,1);
      let j=0;
      while(j<m-2&&depth[j+1]<d)j++;
      const k=i*m+j,w=depth[j+1]-depth[j],b=clamp((d-depth[j])/w,0,1);
      const row=(op,y,vals,slopes)=>op(a,span,vals[y],vals[y+m],slopes[y],slopes[y+m]);
      const top=row(cubic,k,psi,sx),bottom=row(cubic,k+1,psi,sx);
      const st=row(cubic,k,sh,sxh),sb=row(cubic,k+1,sh,sxh);
      // Depth increases down into the cut. World y points up.
      return {psi:cubic(b,w,top,bottom,st,sb),
        ex:-cubic(b,w,row(derivative,k,psi,sx),row(derivative,k+1,psi,sx),
          row(derivative,k,sh,sxh),row(derivative,k+1,sh,sxh)),
        ey:derivative(b,w,top,bottom,st,sb)};
    }
    function atColumn(i,j,t){
      const k=i*m+j;
      return cubic(t,depth[j+1]-depth[j],psi[k],psi[k+1],sh[k],sh[k+1]);
    }
    return {prepare,sample,atColumn,sx,sh};
  }
  const {prepare,sample,atColumn,sx,sh}=scalar(psi);
  // Resample onto a uniform display texture without rebuilding geometry.
  function raster(lines,put,depthAt=d=>d){
    for(let r=0,j=0;r<lines;r++){
      const d=depthAt(depth[m-1]*r/(lines-1));
      while(j<m-2&&depth[j+1]<d)j++;
      const w=depth[j+1]-depth[j],b=(d-depth[j])/w;
      for(let i=0;i<n;i++){
        const [k,t]=mapping[i];
        put(r*n+i,(1-t)*atColumn(k,j,b)+t*atColumn(k+1,j,b),j,b,k,t);
      }
    }
  }
  return {solve,sample,dx,x,depth,raster,columns:n,psi,sx,sh,prepare,scalar,reset:()=>psi.fill(0)};
}
