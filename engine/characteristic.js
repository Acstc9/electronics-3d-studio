'use strict';
// Each independent quantity can keep one reference. The owner replaces
// traces instead of mutating them, so a pinned result never follows a sweep.
function characteristicControls({pin,scale,cycle,read,write,changed,setPlaying,defaultLog=[]}){
  const pins=new Map(),logs=new Set(defaultLog);
  let active=null,clock=0,sign=1,running=false;
  const hold=()=>{running=false;cycle.setAttribute('aria-pressed','false');};
  function select(key,trace,{allowLog=false,allowPin=true}={}){
    if(key!==active?.key||!trace)hold();
    active=trace?{key,trace}:null;
    cycle.hidden=!trace;
    if(scale)scale.hidden=!trace||!allowLog;
    if(pin)pin.hidden=!trace||!allowPin;
    const ref=allowPin&&trace?pins.get(key):null;
    const log=allowLog&&logs.has(key);
    if(pin){
      pin.setAttribute('aria-pressed',String(!!ref));
      pin.textContent=ref?'Unpin':'Pin';
      pin.title=ref?'Remove reference curve':'Hold a reference curve';
    }
    if(scale)scale.setAttribute('aria-pressed',String(log));
    return {ref,log};
  }
  function seek(fraction){
    if(!active)return;
    hold();
    const {lo,hi}=active.trace;
    write(lo+(hi-lo)*Math.min(1,Math.max(0,fraction)));changed();
  }
  if(pin)pin.onclick=()=>{
    if(!active||pin.hidden)return;
    if(pins.has(active.key))pins.delete(active.key);
    else pins.set(active.key,active.trace);
    changed();
  };
  if(scale)scale.onclick=()=>{
    if(!active||scale.hidden)return;
    if(logs.has(active.key))logs.delete(active.key);else logs.add(active.key);
    changed();
  };
  cycle.onclick=()=>{
    if(running||!active)return hold();
    clock=read();sign=clock>=active.trace.hi?-1:1;
    running=true;cycle.setAttribute('aria-pressed','true');setPlaying(true);
  };
  function advance(dt){
    if(!running||!active||dt<=0)return;
    const {lo,hi}=active.trace;
    clock+=dt*sign*(hi-lo)/6;
    if(clock>=hi||clock<=lo){sign*=-1;clock=Math.max(lo,Math.min(hi,clock));}
    write(clock);
  }
  function reset(){
    hold();pins.clear();logs.clear();for(const key of defaultLog)logs.add(key);
    active=null;
  }
  return {select,seek,advance,hold,reset,get running(){return running;}};
}

// Draw each signed branch separately on a log scale. A zero has no log
// coordinate. A change of sign must never look like a peak or a straight line.
function characteristicScale(values,log,floor=0){
  const project=v=>!Number.isFinite(v)?NaN:log?(Math.abs(v)>0&&Math.abs(v)>=floor?Math.log10(Math.abs(v)):NaN):v;
  let min=Infinity,max=-Infinity;
  for(const value of values){
    const y=project(value);if(Number.isFinite(y)){min=Math.min(min,y);max=Math.max(max,y);}
  }
  const empty=min===Infinity;
  const lo=empty?0:log?Math.floor(min):Math.min(0,min);
  let hi=empty?1:log?Math.ceil(max):Math.max(0,max);
  if(hi===lo)hi=lo+1;
  return {lo,hi,empty,project,normalized:v=>(project(v)-lo)/(hi-lo)};
}
function characteristicPath(ctx,points,x,y,log){
  ctx.beginPath();
  let prior;
  for(const [u,v] of points){
    const sy=y(v);
    if(!Number.isFinite(sy)){prior=undefined;continue;}
    if(prior===undefined||(log&&v*prior<0))ctx.moveTo(x(u),sy);
    else ctx.lineTo(x(u),sy);
    prior=v;
  }
  ctx.stroke();
}
