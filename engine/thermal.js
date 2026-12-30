'use strict';
// A persistent ensemble, in scene coordinates and playback seconds. Potentials
// are in kT. The force callback returns -d(U/kT)/dx for a single carrier.
// The two kinds of charge may have different visual time scales.
function thermalEnsemble({count,bounds,sigma,correlation,seed,energy,force,flow}){
  const dt=1/120, damp=Math.exp(-dt/correlation), noise=sigma*Math.sqrt(1-damp*damp);
  const halfKick=.5*dt*sigma*sigma;
  const pos=new Float64Array(3*count),vel=new Float64Array(3*count);
  let spare,carry=0;
  function uniform(){
    seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
    return ((seed>>>0)+.5)/4294967296;
  }
  function normal(){
    if(spare!==undefined){const g=spare;spare=undefined;return g;}
    const r=Math.sqrt(-2*Math.log(uniform())),a=2*Math.PI*uniform();
    spare=r*Math.sin(a);return r*Math.cos(a);
  }
  // Draw the initial state directly from the stationary Boltzmann distribution.
  for(let i=0;i<pos.length;i+=3){
    do{pos[i]=(2*uniform()-1)*bounds[0];}while(uniform()>Math.exp(-energy(pos[i])));
    pos[i+1]=(2*uniform()-1)*bounds[1];pos[i+2]=(2*uniform()-1)*bounds[2];
    for(let k=i;k<i+3;k++)vel[k]=sigma*normal();
  }
  // Interpolate at render time, including slow playback on high refresh screens.
  const previous=pos.slice(),display=pos.slice();
  // Visual boundaries are reflecting. There is no wall at the metallurgical
  // junction or either edge of the depletion zone.
  function drift(k,r){
    let x=pos[k]+.5*dt*vel[k];
    if(flow&&k%3===0)x+=.5*dt*flow(pos[k]);
    if(x>r){x=2*r-x;vel[k]=-Math.abs(vel[k]);}
    else if(x< -r){x=-2*r-x;vel[k]=Math.abs(vel[k]);}
    pos[k]=x;
  }
  // BAOAB splitting: force / free flight / thermal bath / flight / force.
  // Fixed timesteps keep scattering independent of frame rate and playback.
  function step(){
    previous.set(pos);
    for(let i=0;i<pos.length;i+=3){
      vel[i]+=halfKick*force(pos[i]);
      for(let j=0;j<3;j++){
        const k=i+j;
        drift(k,bounds[j]);
        vel[k]=damp*vel[k]+noise*normal();
        drift(k,bounds[j]);
      }
      vel[i]+=halfKick*force(pos[i]);
    }
  }
  function advance(seconds){
    carry+=seconds;
    while(carry+1e-12>=dt){
      step();carry-=dt;
    }
    const phase=Math.max(0,Math.min(1,carry/dt));
    for(let i=0;i<pos.length;i++)display[i]=previous[i]+phase*(pos[i]-previous[i]);
  }
  // An entering sample must not interpolate from the last occupant of its slot.
  function enter(i,x,y,z,vx,vy,vz){
    const k=3*i;
    pos[k]=x;pos[k+1]=y;pos[k+2]=z;
    vel[k]=vx;vel[k+1]=vy;vel[k+2]=vz;
    for(let j=k;j<k+3;j++)display[j]=previous[j]=pos[j];
  }
  return {count,pos,vel,display,advance,enter};
}

// Use the same thermal clock for independent devices. Paused time is never
// accumulated. An optional continuous bath can interpolate between steps.
function thermalClock(dt,step,interpolate){
  let carry=0;
  return {
    advance(seconds){
      while(seconds>1e-12){
        const d=Math.min(dt-carry,seconds);
        interpolate?.(d);carry+=d;seconds-=d;
        if(carry+1e-12>=dt){carry=Math.max(0,carry-dt);step(dt);}
      }
    },
    get remainder(){return carry;}
  };
}
