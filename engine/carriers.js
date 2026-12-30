'use strict';
// A neighbor supplies a valence electron. A single vacancy marker travels
// back along the same two bonds. The marker represents the change of
// occupancy, independent of which carrier layers the viewer has enabled.
function bondExchange(empty,filled,via,f){
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const first=dist(filled,via),last=dist(via,empty);
  const t=Math.min(1,Math.max(0,f)),u=t*t*(3-2*t);
  const mix=(a,b,k)=>({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,z:a.z+(b.z-a.z)*k});
  function at(s){
    if(s<=0)return filled;
    if(s>=1)return empty;
    const d=s*(first+last);
    return d<first?mix(filled,via,d/first):mix(via,empty,(d-first)/last);
  }
  return {electron:at(u),vacancy:at(1-u),progress:u};
}

// Keep one set of meshes and materials for the lifetime of a specimen.
// begin() paints occupied valence slots. The project adds its mobile charges
// and contact exchanges, then end() flushes the instance buffers once.
function carrierRenderer(api,sample,options){
  const make=()=>carrierBuffers(api,sample,options);
  return api.retain?api.retain('carriers',make):make();
}
function carrierBuffers(api,{atoms,bonds,holes},{latticeDepth=Infinity,extent:[X,Y,Z],radius,capacity,size=1,latticeFade=false,separateBonds=false,waveLayer='lattice'}){
  const {T,add,paint}=api;
  let camera,plane=Infinity,back=-Infinity;
  const visible=p=>p.z<=plane;
  const transform=new T.Matrix4(),up=new T.Vector3(0,1,0),q=new T.Quaternion();
  const diff=new T.Vector3(),center=new T.Vector3(),scale=new T.Vector3();
  const v=p=>new T.Vector3(p.x,p.y,p.z);
  const sat=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>{x=sat(x);return x*x*(3-2*x);};
  const at=(place,point,r,energy=0)=>{
    if(r>.0005&&visible(point))place(transform.makeScale(r,r,r).setPosition(point.x,point.y,point.z),energy);
  };
  function arc(from,to,t,lift){
    const p=v(from).lerp(to,t);
    p.y+=lift*Math.sin(Math.PI*t);
    p.z+=.52*lift*Math.sin(Math.PI*t);
    return p;
  }
  const batches=[];
  function batch(layer,geometry,capacity,shader,order,fade=true){
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,toneMapped:false,
      uniforms:{zoom:{value:0},lit:{value:0}},
      vertexShader:`
        attribute float energy;
        varying float heat,z;
        varying vec3 n;
        varying vec2 st;
        void main(){
          vec4 pos=modelViewMatrix*instanceMatrix*vec4(position,1.);
          // Keep the outline readable when it passes in front of its
          // exchanging electron. The two symbol centers still coincide.
          ${layer==='holes'?'pos.z += '+(1.07*radius).toFixed(6)+';':''}
          n=normalize(normalMatrix*mat3(instanceMatrix)*normal);
          st=uv*2.-1.;
          heat=energy;
          vec3 eye=normalize(cameraPosition);
          float span=dot(abs(eye),vec3(${X},${Y},${Z}));
          z=clamp(.5+.5*(length(cameraPosition)+pos.z)/span,0.,1.);
          gl_Position=projectionMatrix*pos;
        }`,
      fragmentShader:`
        uniform float zoom,lit;
        varying float heat,z;
        varying vec3 n;
        varying vec2 st;
        void main(){
          vec3 N=normalize(n),sun=normalize(vec3(-.43,.62,.77));
          float key=clamp(.24+.76*dot(N,sun),0.,1.);
          float gloss=pow(max(dot(N,normalize(vec3(-.34,.47,.93))),0.),24.);
          float rim=pow(1.-clamp(N.z,0.,1.),1.7);
          vec3 ink;float alpha;
          ${shader}
          gl_FragColor=vec4(ink,clamp(alpha*${fade&&latticeFade&&['lattice','valence'].includes(layer)?'(.21+.98*z*z)':'1.'},0.,1.));
        }`
    });
    const attr=new T.InstancedBufferAttribute(new Float32Array(capacity),1);
    attr.setUsage(T.DynamicDrawUsage);geometry.setAttribute('energy',attr);
    const mesh=new T.InstancedMesh(geometry,mat,capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;mesh.renderOrder=order;mesh.raycast=()=>{};
    mesh.userData.passThrough=true;add(layer,mesh,0,0,0);
    batches.push({mesh,attr,mat,layer});
    return (matrix,power=0)=>{
      attr.setX(mesh.count,power);mesh.setMatrixAt(mesh.count++,matrix);
    };
  }
  const bead=()=>new T.SphereGeometry(1,16,12);
  const wires=batch('lattice',new T.CylinderGeometry(1,1,1,9,1,true),bonds.length,`
    ink=mix(vec3(.22,.28,.43),vec3(.63,.72,.86),.7*key);
    ink=mix(ink,vec3(.98,.64,.15),heat);
    alpha=.115+.24*z+.16*zoom+.24*lit+.52*heat;`,2);
  const silicon=batch('lattice',bead(),atoms.length,`
    ink=mix(vec3(.19,.22,.38),vec3(.80,.82,.97),key);
    ink=mix(ink,vec3(.96,.975,1.),.76*gloss+.19*rim);
    ink=mix(ink,vec3(1.,.68,.23),heat*.84);
    alpha=.33+.36*z+.14*zoom+.18*lit+.38*heat;`,3);
  const dopant=batch('dopants',new T.SphereGeometry(1,26,18),atoms.length,`
    float donor=step(0.,heat);
    vec3 tone=mix(vec3(.87,.49,.025),vec3(.013,.58,.44),donor);
    ink=mix(tone*.54,tone*1.23,key);
    ink=mix(ink,vec3(1.),.84*gloss+.48*rim);
    vec2 uv=abs(N.xy);float aa=max(.025,fwidth(N.x)*.44);
    float bar=max(uv.x-.42,uv.y-.094);
    if(donor>.5)bar=min(bar,max(uv.x-.094,uv.y-.42));
    ink=mix(ink,vec3(1.),1.-smoothstep(-aa,aa,bar));
    alpha=.81+.12*z+.13*lit;`,4);
  const bound=separateBonds?null:batch('valence',bead(),2*bonds.length+2*holes.length+4,`
    ink=mix(vec3(.065,.18,.51),vec3(.20,.61,.91),key);
    ink=mix(ink,vec3(.98,1.,1.),.66*gloss+.20*rim);
    ink=mix(ink,vec3(.055,.29,.85)+.5*gloss,heat);
    alpha=.23+.37*z+.21*zoom+.42*lit+.69*heat;`,4.3);
  // One full outline per hopping vacancy. Generation, contact exchange
  // and recombination have their own lifetimes in the device scene.
  const vacant=batch('holes',new T.PlaneGeometry(2,2),Math.max(capacity,2*holes.length+4),`
    float d=length(st);
    if(d>1.)discard;
    float aa=clamp(.53*fwidth(d),.012,.15);
    float ring=smoothstep(.40-aa,.40+aa,d)*(1.-smoothstep(.74-aa,.74+aa,d));
    float gleam=exp(-pow(abs(d-.59)/.077,2.))*max(0.,st.y-st.x);
    ink=mix(vec3(.76,.038,.07),vec3(1.,.245,.14),.5+.55*st.y);
    ink=mix(ink,vec3(1.,.84,.69),gleam*.87);
    alpha=heat*ring;`,5);
  const wave=batch(waveLayer,new T.PlaneGeometry(2,2),64,`
    float d=length(st);if(d>1.)discard;
    float ridge=exp(-pow(abs(d-.73)/(heat>0. ? .077 : .078),2.));
    float pulse=exp(-d*d*5.);
    vec3 tint=heat>0.?vec3(1.,.52,.026):vec3(.0,.56,.70);
    ink=mix(tint,vec3(1.),(heat>0. ? .42 : .22)*exp(-pow(abs(d-.73)/.026,2.)));
    alpha=abs(heat)*((heat>0. ? 1.06 : 1.04)*ridge+.24*pulse);`,5.2,false);
  // One thin locator follows the selected carrier, with no motion trail.
  function locator(layer,color){
    const shader='float d=length(st);if(d>1.)discard;float peak=abs(d-.76);'+
      'ink='+color+';alpha=heat*(.77*exp(-pow(peak/.072,2.))+.17*exp(-d*d*2.));';
    return batch(layer,new T.PlaneGeometry(2,2),6,shader,5.4);
  }
  const electronMark=locator('electrons','vec3(.015,.42,.97)');
  const holeMark=locator('holes','vec3(.95,.20,.13)');
  const billboard=(place,p,r,energy,camera)=>{
    if(Math.abs(energy)<.001||r<=0||!visible(p))return;
    center.set(p.x,p.y,p.z);scale.setScalar(r);
    place(transform.compose(center,camera.quaternion,scale),energy);
  };
  const sphere=new T.SphereGeometry(radius,28,20);
  const mat=paint('electrons',0x0068ff,.64,.095,1.26,.78,.049);
  mat.map=null;
  mat.customProgramCacheKey=()=>'electrons';
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <colorspace_fragment>',`#include <colorspace_fragment>
      vec3 n=normalize(normal),eye=normalize(geometryViewDir);
      vec3 side=normalize(cross(vec3(0.,1.,0.),eye));
      vec2 pt=vec2(dot(n,side),dot(n,cross(eye,side)));
      float facing=clamp(dot(n,eye),0.,1.);
      vec3 core=vec3(.015,.145,.71);
      vec3 gem=vec3(.01,.55,1.);
      vec3 fire=vec3(.35,.98,1.);
      vec3 lit=gl_FragColor.rgb;
      float rim=1.-facing;
      float radial=length(pt);
      float crescent=exp(-pow(abs(radial-.766)/.172,2.))*smoothstep(.14,.84,-pt.y+.32*pt.x);
      float window=exp(-dot((pt-vec2(-.34,.51))*vec2(4.3,7.2),(pt-vec2(-.34,.51))*vec2(4.3,7.2)));
      float rimLight=exp(-pow(abs(radial-.901)/.080,2.));
      vec3 base=mix(core,gem,.32+.35*pt.y+.20*rim);
      vec3 vivid=mix(base,lit,.38+.24*rim);
      vivid=mix(vivid,fire,.64*crescent+.21*rimLight);
      vivid=mix(vivid,vec3(1.),clamp(.96*window+.27*rimLight+.16*pow(rim,3.),0.,.94));
      gl_FragColor.rgb=vivid;
    `);
  };
  const balls=new T.InstancedMesh(sphere,mat,capacity);
  balls.instanceMatrix.setUsage(T.DynamicDrawUsage);balls.frustumCulled=false;
  add('electrons',balls,0,0,0);
  // Each luminous shell shares the exact instance transforms of its
  // spheres. It sits behind the opaque fragments.
  const bloom=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{size:{value:radius}},
    vertexShader:`
      uniform float size;
      varying vec2 offset;
      void main(){
        vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        offset=position.xy*5.2;
        center.xy+=offset*size*instanceMatrix[0][0];
        gl_Position=projectionMatrix*center;
        gl_Position.z=.99999*gl_Position.w;
      }`,
    fragmentShader:`
      varying vec2 offset;
      void main(){
        float d=length(offset);
        if(d>2.59)discard;
        float distanceToSurface=max(0.,d-1.);
        float core=exp(-distanceToSurface*8.);
        vec3 light=vec3(.025,.53,1.);
        vec3 edge=vec3(.66,1.,1.);
        float scatter=exp(-pow(distanceToSurface/.58,2.));
        gl_FragColor=vec4(mix(light,edge,core),.21*scatter+.43*core);
      }`
  });
  const glow=new T.InstancedMesh(new T.PlaneGeometry(1,1),bloom,capacity);
  glow.instanceMatrix=balls.instanceMatrix;glow.frustumCulled=false;glow.renderOrder=4.7;
  glow.raycast=()=>{};glow.userData.passThrough=true;
  add('electrons',glow,0,0,0);
  // Opt-in split for cutaways with separate bond and transfer switches.
  // Every electron has the same radius and surface. Geometry distinguishes
  // transfer via the shared atom from free motion between lattice sites.
  function bondPopulation(layer,count){
    if(!separateBonds)return null;
    const finish=paint(layer,0x0068ff,.64,.095,1.26,.78,.049);
    finish.map=null;finish.onBeforeCompile=mat.onBeforeCompile;
    finish.customProgramCacheKey=mat.customProgramCacheKey;
    const mesh=new T.InstancedMesh(new T.SphereGeometry(radius,16,12),finish,count);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;mesh.raycast=()=>{};
    add(layer,mesh,0,0,0);
    return mesh;
  }
  const paired=bondPopulation('valence',2*bonds.length);
  const movingBond=bondPopulation('transfer',Math.max(capacity,holes.length+4));
  function occupy(mesh,p){
    if(!visible(p))return;
    mesh.setMatrixAt(mesh.count++,transform.makeTranslation(p.x,p.y,p.z));
  }
  // Follow the instantaneous bond positions through a local lattice vibration.
  for(const a of atoms)a.p=v(a);
  for(const b of bonds){b.points=b.slots.map(v);b.axis=new T.Vector3();}
  let used=0;
  function mobile(p,f=1){
    if(f<.005||!visible(p))return;
    transform.makeScale(f,f,f).setPosition(p.x,p.y,p.z);
    balls.setMatrixAt(used++,transform);
  }
  function begin(eye,state,active,waves=[],snapshot=null){
    camera=eye;
    plane=api.plane??Infinity;
    back=Number.isFinite(latticeDepth)&&Number.isFinite(plane)?plane-latticeDepth:-Infinity;
    for(const {mesh,mat,layer} of batches){
      mesh.count=0;
      mat.uniforms.zoom.value=sat((state.zoom-1)/2.3);
      mat.uniforms.lit.value=active===layer?1:0;
    }
    used=0;
    if(separateBonds)paired.count=movingBond.count=0;
    // A shallow layer of bonds keeps the exposed crystal legible. Charge
    // transport continues throughout the volume behind the cut.
    for(const a of atoms){
      if(a.z<back-.5||a.z>plane+.5)continue;
      a.p.set(a.x,a.y,a.z);a.heat=0;
      for(const w of waves){
        diff.subVectors(a.p,w.origin);
        const d=diff.length(),age=w.t-(w.heat ? .096*d:.035+.18*Math.max(0,2-d));
        if(d<1e-7||d>2.06||age<=0)continue;
        const amp=Math.exp(-d*.98-age*3.7)*sat(age*24);
        a.p.addScaledVector(diff,.146*amp*Math.sin(age*34)/d);
        a.heat=Math.max(a.heat,(w.heat?1.65:.73)*amp);
      }
      if(a.p.z<back)continue;
      const ion=a.dopant?(snapshot?snapshot.ionization.get(a):1):0;
      if(ion)at(dopant,a.p,.122*size*Math.sqrt(ion),a.dopant==='B'?-1:1);
      if(!ion||ion<.5)at(silicon,a.p,(.084+.015*a.heat)*size*(1-ion),a.heat);
    }
    for(const w of waves){
      if(w.heat){
        const t=w.t/1.05;
        billboard(wave,w.origin,.265+1.11*t,sat(14*t)*(1-t),camera);
      }else{
        const t=sat(w.t/.86);
        billboard(wave,w.origin,1.02-.75*smooth(t),-.97*Math.sin(Math.PI*t),camera);
      }
    }
    for(const b of bonds){
      if(b.z<back-.25||b.z>plane+.25)continue;
      const a=b.a.p,c=b.b.p,heat=Math.max(b.a.heat,b.b.heat);
      b.axis.subVectors(c,a);const len=b.axis.length();b.axis.normalize();
      // Trim a straddling bond at the plane instead of dropping both atoms.
      const lo=Math.min(a.z,c.z),hi=Math.max(a.z,c.z);
      if(lo>plane||hi<back)continue;
      const first=hi===lo?0:sat((back-lo)/(hi-lo)),last=hi===lo?1:sat((plane-lo)/(hi-lo));
      if(last>first){
        center.lerpVectors(a,c,a.z<c.z?(first+last)/2:1-(first+last)/2);
        q.setFromUnitVectors(up,b.axis);scale.set(.016*size,len*(last-first),.016*size);
        wires(transform.compose(center,q,scale),heat);
      }
      for(let j=0;j<2;j++){
        const p=b.points[j].lerpVectors(a,c,j ? .603:.397);
        if(p.z<back)continue;
        if((snapshot?snapshot.missing.get(b):b.missing)!==j){
          if(separateBonds){
            if(paired.parent.visible)occupy(paired,p);
            continue;
          }
          const energy=waves.reduce((val,w)=>w.heat&&w.b===b&&w.origin===b.slots[j]?1-sat(w.t/.86):val,0);
          at(bound,p,size*(.035+.009*heat+.013*energy),.36*heat+.95*energy);
        }
      }
    }
  }
  const hole=(p,f=1,scale=1)=>billboard(vacant,p,scale*radius/.74,f,camera);
  const track=(p,isHole=false,amount=1)=>billboard(isHole?holeMark:electronMark,p,.274,amount,camera);
  function showHole(h,mark=false){
    const p=h.b.points[h.side??h.b.missing];
    if(!h.next){hole(p);if(mark)track(p,true);return;}
    const {to,side,via}=h.next;
    const {electron,vacancy,progress}=bondExchange(p,to.points[side],via.p,h.f);
    if(separateBonds)occupy(movingBond,electron);
    else{
      const mid=Math.sin(Math.PI*progress);
      at(bound,electron,.035*size+(radius-.035*size)*mid,mid);
    }
    hole(vacancy);
    if(mark)track(vacancy,true);
  }
  function end(){
    function upload(buffer,n){
      if(!n)return;
      if(buffer.clearUpdateRanges){
        buffer.clearUpdateRanges();buffer.addUpdateRange(0,n*buffer.itemSize);
      }
      buffer.needsUpdate=true;
    }
    if(separateBonds){
      upload(paired.instanceMatrix,paired.count);
      upload(movingBond.instanceMatrix,movingBond.count);
    }
    glow.count=balls.count=used;
    upload(balls.instanceMatrix,used);balls.boundingSphere=null;
    for(const {mesh,attr} of batches){
      upload(mesh.instanceMatrix,mesh.count);upload(attr,mesh.count);
    }

  }
  return {begin,end,mobile,hole,showHole,track,arc,at,bound,wave,billboard,sat,smooth};
}
