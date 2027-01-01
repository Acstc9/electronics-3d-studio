'use strict';
// One demonstration second for every four seconds of real time at 1×.
// Only carrier playback uses this clock. Camera moves and inputs are live.
const playbackTime=(seconds,rate=1,secondsPerUnit=4)=>seconds*rate/secondsPerUnit;
const cutPlane=(depth,percent)=>depth*(.5-percent/100);
const cutForView=(value,home,reset)=>reset?home:value;

// The learner starts the handoff. The copy button sends no page state.
function lessonHelp(el,isPlaying) {
  const agent=el('agent-dialog'),prompt=el('agent-prompt'),status=el('agent-status');
  function connect(trigger,dialog){
    if(!trigger||!dialog?.showModal)return;
    let resume=false;
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.onclick=event=>{
      if(trigger.tagName==='A'&&(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey))return;
      event.preventDefault();
      resume=isPlaying();
      if(resume)el('play').click();
      if(dialog===agent)status.textContent='';
      dialog.showModal();
      if(dialog===agent)prompt.scrollTop=0;
      dialog.scrollTop=0;
    };
    dialog.onclose=()=>{
      if(resume&&!isPlaying())el('play').click();
      resume=false;
      trigger.focus({preventScroll:true});
    };
  }
  connect(el('guide'),el('study'));
  if(!agent)return;
  connect(el('connect-agent'),agent);
  agent.addEventListener('click',event=>{
    if(event.target!==agent)return;
    const r=agent.getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)agent.close();
  });
  el('agent-copy').onclick=async()=>{
    status.textContent='';
    try{
      await navigator.clipboard.writeText(prompt.textContent);
      status.textContent='Copied!';
    }catch{
      if(!agent.open)return;
      prompt.focus();
      const selection=window.getSelection();
      selection.selectAllChildren(prompt);
      status.textContent='Text selected. Use Copy on your device.';
    }
  };
}

function createViewer(spec) {
  const T = THREE, el = id => document.getElementById(id);
  const stage=el('stage'), panel=el('panel'), cut=el('cut'), details=panel.querySelector('details');
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const compact=matchMedia('(max-width:760px) and (orientation:portrait)');
  const small=matchMedia('(max-height:490px)');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  document.title=[spec.title,spec.subtitle].filter(Boolean).join(' · ');
  el('title').textContent=spec.title;
  panel.classList.toggle('has-views',!spec.orbitOnly);
  if(spec.technology){
    el('process').textContent=spec.technology;
    el('process').title=spec.device||spec.technology;
    el('process').hidden=false;
    document.title=spec.title+' · '+spec.technology+' · '+spec.subtitle;
  }
  el('subtitle').textContent=spec.subtitle;
  stage.setAttribute('aria-label',document.title+'. Drag to rotate. Scroll to zoom. Shift-drag to pan.');
  details.open=spec.alwaysExpandLayers||!(compact.matches||small.matches);
  let playing=false;
  lessonHelp(el,()=>playing);
  let renderer;
  try { renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'}); }
  catch(e){el('fail').hidden=false; throw e;}
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.02;
  // Keep layer boundaries free of shadows cast by neighboring parts.
  // Direct lighting and the environment still shade each surface.
  renderer.shadowMap.enabled=false;
  stage.append(renderer.domElement);
  const scene=new T.Scene(), device=new T.Group();
  scene.add(device);
  const persp=new T.PerspectiveCamera(30,1,.08,250), ortho=new T.OrthographicCamera(-1,1,1,-1,.08,250);
  let camera=persp;
  const groups={}, rows={}, paints=new Map(), accents=[];
  const eye='<svg class="on" viewBox="0 0 24 24"><path d="M2 12Q6 4.8 12 4.8T22 12Q18 19.2 12 19.2T2 12Z"/><circle cx="12" cy="12" r="3.05"/></svg><svg class="off" viewBox="0 0 24 24"><path d="M3 3l18 18M9 5q8-2 13 7l-2.6 3.6M5 7.5 2 12q5 9 14.5 6M9.5 10a3 3 0 004 4"/></svg>';
  for(const [key,name,tone,help,visible=true,symbol] of spec.layers){
    const group=groups[key]=new T.Group();
    group.name=key; group.visible=visible; group.userData.initial=visible; device.add(group);
    const b=rows[key]=document.createElement('button');
    if(help)b.title=help;
    b.className='layer'; b.setAttribute('aria-pressed',visible);
    b.style.setProperty('--color',tone); b.innerHTML='<i></i><span></span>'+eye;
    if(symbol){
      const swatch=b.querySelector('i');
      swatch.setAttribute('aria-hidden','true');
      swatch.dataset.charge=symbol;swatch.textContent=symbol;
    }
    b.querySelector('span').textContent=name; el('layers').append(b);
    b.onclick=()=>{group.visible=!group.visible; b.setAttribute('aria-pressed',group.visible); lightUp(null); redraw();};
    b.onpointerenter=e=>{if(e.pointerType==='mouse'&&group.visible)lightUp(key)};
    b.onpointerleave=()=>lightUp(null);
  }
  function texture(w,h,paint) {
    const c=document.createElement('canvas'); c.width=w; c.height=h;
    paint(c.getContext('2d'),w,h);
    const tx=new T.CanvasTexture(c); tx.colorSpace=T.SRGBColorSpace;
    tx.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy()); return tx;
  }
  // A floating-point environment lets a narrow highlight stay brighter than
  // the diffuse sky. The strip lights remain fixed while the camera orbits.
  function studioMap(){
    const w=1024,h=512,data=new Float32Array(w*h*4);
    const soft=(a,b,x)=>{const s=clamp((x-a)/(b-a),0,1);return s*s*(3-2*s)};
    const band=(x,k,width,fade)=>1-soft(width,width+fade,Math.abs(x-k));
    let k=0;
    for(let j=0;j<h;j++){
      const lat=Math.PI*((j+.5)/h-.5),y=Math.sin(lat),v=Math.cos(lat);
      for(let i=0;i<w;i++){
        const lon=Math.PI*2*((i+.5)/w-.5),x=v*Math.cos(lon),z=v*Math.sin(lon);
        const lift=soft(-.25,.6,y),base=.10+.37*lift+.11*soft(-.45,-.95,y);
        const high=x+.69*y,low=x+.38*y;
        const back=soft(-.24,-.67,z)*soft(-.16,.16,y);
        const face=soft(.28,.69,z)*(1-soft(-.2,.15,y));
        const lamps=back*(3.7*band(high,-.254,.017,.026)+2.7*band(high,-.121,.008,.019)
          +.32*band(high,.094,.235,.08)+3*band(high,.166,.024,.036)+6*band(high,.42,.012,.02))
          +face*(2.95*band(low,-.415,.018,.045)+.63*band(low,-.74,.16,.08)+4.2*band(low,-.22,.01,.024))
          +soft(.55,.8,x)*band(y+.42*z,.06,.08,.09)*3.8
          +soft(-.59,-.86,x)*band(z-.6*y,.37,.15,.065)*5.4
          +band(y,.038,.012,.012)*1.95+soft(.86,.99,y)*1.5;
        const gold=soft(-.18,-.56,z)*band(y,-.515,.04,.12)*1.8;
        data[k++]=base*.9+lamps*.94+gold;
        data[k++]=base+lamps+gold*.86;
        data[k++]=base*1.15+lamps*1.07+gold*.72;
        data[k++]=1;
      }
    }
    const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType);
    tex.mapping=T.EquirectangularReflectionMapping;
    tex.needsUpdate=true;
    return tex;
  }
  const studio=studioMap();
  const pm=new T.PMREMGenerator(renderer);
  scene.environment=pm.fromEquirectangular(studio).texture;
  pm.dispose();studio.dispose();
  scene.add(new T.HemisphereLight(0xfffefe,0x91a6ba,.98));
  const key=new T.DirectionalLight(0xfff9ef,1.88);
  key.position.set(-6,13,10);
  scene.add(key);
  const rim=new T.DirectionalLight(0xc5deff,1.25);rim.position.set(7,6,-9);scene.add(rim);
  const side=new T.DirectionalLight(0xd4e7ff,.40);side.position.set(9,2,4);scene.add(side);
  const grain=texture(512,512,(ctx,w,h)=>{
    let seed=305001;
    const px=ctx.createImageData(w,h);
    for(let i=0;i<px.data.length;i+=4){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const v=240+((seed>>>24)%16);
      px.data[i]=px.data[i+1]=px.data[i+2]=v;px.data[i+3]=255;
    }
    ctx.putImageData(px,0,0);
  });
  grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(.6,.6);
  const brushed=texture(512,512,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,h*.35);
    for(const [p,v] of [[0,232],[.28,255],[.54,228],[.82,255],[1,232]])g.addColorStop(p,'rgb('+[v,v,v]+')');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    for(let i=0;i<h;i++){c.fillStyle='rgba(30,55,80,'+(.012+.010*Math.sin(i*43.477))+')';c.fillRect(0,i,w,1);}
  });
  brushed.wrapS=brushed.wrapT=T.MirroredRepeatWrapping;brushed.repeat.set(.32,.45);
  // Frozen at the approved 40% finish. Base pigments are independent of gloss.
  // This is the exact response of the former control at g = 0.40.
  function paint(id,color,metalness=.1,roughness=.32,envMapIntensity=.58,coat=.64,finish=.085){
    if(!paints.has(id)){
      const metallic=metalness>.4;
      const mat=new T.MeshPhysicalMaterial({
        map:metallic?brushed:grain,color,metalness,ior:1.53,
        roughness:roughness+(metallic ? .16 : .32)*6/7,
        envMapIntensity:envMapIntensity*(metallic ? .6388 : .5464),
        specularIntensity:.508,clearcoat:coat*.064,
        clearcoatRoughness:.366+.4*finish
      });
      mat.userData.baseGlow=mat.emissive.clone();
      paints.set(id,mat);
    }
    return paints.get(id);
  }
  const unitBox=new T.BoxGeometry(), unitPlane=new T.PlaneGeometry();
  function add(layer,mesh,x,y,z){
    mesh.position.set(x,y,z);mesh.userData.layer=layer;
    groups[layer].add(mesh);return mesh;
  }
  function box(layer,mat,x1,x2,y1,y2,z1,z2){
    z2=Math.min(z2,front);
    if(z2-z1<.0001)return;
    const m=add(layer,new T.Mesh(unitBox,mat),(x1+x2)/2,(y1+y2)/2,(z1+z2)/2);
    m.scale.set(x2-x1,y2-y1,z2-z1);
    return m;
  }
  // Extruding a closed section to the cut plane produces an actual filled cut surface.
  function profile(layer,mat,path,z1,z2){
    z2=Math.min(z2,front);
    if(z2-z1<.0001)return;
    const shape=new T.Shape();
    if(typeof path==='function')path(shape);
    else path.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));
    shape.closePath();
    const g=new T.ExtrudeGeometry(shape,{curveSegments:16,depth:z2-z1,bevelEnabled:false});
    return add(layer,new T.Mesh(g,mat),0,0,z1);
  }
  const pads=new Map();
  let used;
  function pad(layer,mat,x1,x2,y1,y2,z1,z2,r=.04){
    z2=Math.min(z2,front);
    if(z2-z1<.0001)return;
    const d=Math.min(r,(x2-x1)*.22,(z2-z1)*.2,(y2-y1)*.24);
    const key=[x2-x1,y2-y1,z2-z1,d].map(v=>v.toFixed(6)).join('/');
    used.add(key);
    const b=d*.42;
    let g=pads.get(key);
    if(!g){
      const s=new T.Shape();
      const l=b,h=x2-x1-b,t=b,u=z2-z1-b;
      s.moveTo(l+d,t);s.lineTo(h-d,t);s.quadraticCurveTo(h,t,h,t+d);
      s.lineTo(h,u-d);s.quadraticCurveTo(h,u,h-d,u);s.lineTo(l+d,u);s.quadraticCurveTo(l,u,l,u-d);
      s.lineTo(l,t+d);s.quadraticCurveTo(l,t,l+d,t);
      g=new T.ExtrudeGeometry(s,{depth:y2-y1-2*b,bevelThickness:b,bevelSize:b,bevelSegments:3,curveSegments:5});
      g.userData.cached=true;
      pads.set(key,g);
    }
    const m=add(layer,new T.Mesh(g,mat),x1,y1+b,z2);
    m.rotation.x=-Math.PI/2;return m;
  }
  const stamps=new Map();
  function mark(layer,text,ink,x,y,z,w,h,where='top'){
    if(where==='top'&&z+h/2>front-.01)return;
    const id=[text,ink,w,h,where].join(':');
    if(!stamps.has(id)){
      const map=texture(Math.round(240*w/h),240,(c,u,v)=>{
        c.fillStyle=ink;c.font='600 174px "Helvetica Neue", Arial, sans-serif';
        c.textAlign='center';c.textBaseline='middle';
        // An etched edge keeps lettering legible on specular highlights.
        c.lineJoin='round';c.lineWidth=where==='top'?11:where==='front'?13:7;
        c.strokeStyle=where==='top'?'rgba(11,40,98,.64)':where==='front'?'rgba(17,32,53,.68)':'rgba(17,39,53,.38)';
        c.shadowColor='rgba(13,35,68,.32)';c.shadowBlur=7;c.shadowOffsetY=4;
        c.strokeText(text,u/2,v*.55,u*.97);c.shadowColor='transparent';
        c.fillText(text,u/2,v*.55,u*.97);
      });
      stamps.set(id,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
    }
    const m=add(layer,new T.Mesh(unitPlane,stamps.get(id)),x,y,z);m.scale.set(w,h,1);
    if(where==='top'||where==='plan')m.rotation.x=-Math.PI/2;
    if(where==='plan'){m.userData.plan=true;m.visible=false;}
    else if(layer==='metal'&&spec.plan)m.userData.label=where;
    m.renderOrder=5;return m;
  }
  // The grid is anchored to the sample in the same X-Z coordinate system.
  // Screen-space derivatives keep the line weight stable during zoom.
  const step=spec.gridStep||spec.width/14;
  const grid=new T.Mesh(new T.PlaneGeometry(spec.width*16,spec.width*16),new T.ShaderMaterial({
    transparent:true,depthWrite:false,extensions:{derivatives:true},toneMapped:false,
    uniforms:{spacing:{value:step},strength:{value:1.0},extent:{value:spec.width}},
    vertexShader:[
      'varying vec2 pos;',
      'void main(){',
      '  vec4 world=modelMatrix*vec4(position,1.0);',
      '  pos=world.xz;',
      '  gl_Position=projectionMatrix*viewMatrix*world;',
      '}'
    ].join('\n'),
    fragmentShader:[
      'varying vec2 pos;',
      'uniform float spacing, strength, extent;',
      'float lines(vec2 uv, float radius){',
      '  vec2 grad=max(fwidth(uv),vec2(0.0001));',
      '  vec2 d=abs(fract(uv-.5)-.5)/grad;',
      '  vec2 cov=(1.-smoothstep(vec2(0.),vec2(radius),d))*(1.-smoothstep(vec2(.14),vec2(.50),grad));',
      '  return max(cov.x,cov.y);',
      '}',
      'void main(){',
      '  vec2 q=pos/spacing;',
      '  float fade=1.-smoothstep(.48,1.72,length(pos)/extent);',
      '  float alpha=(.19*lines(q,1.05)+.129*lines(q/4.,1.23))*fade*strength;',
      '  gl_FragColor=vec4(.67,.70,.76,alpha);',
      '}'
    ].join('\n')
  }));
  grid.rotation.x=-Math.PI/2; grid.position.y=spec.base-.058;
  grid.renderOrder=-3;
  device.add(grid);

  // Only a faint, soft footprint below the substrate anchors the 3D view.
  const floorOpacity=.115;
  const shadowTex=texture(512,512,(c,w,h)=>{
    c.filter='blur(31px)';c.fillStyle='#233349';c.fillRect(77,73,w-154,h-146);
  });
  const shadow=new T.Mesh(unitPlane,new T.MeshBasicMaterial({map:shadowTex,transparent:true,opacity:floorOpacity,depthWrite:false,toneMapped:false}));
  shadow.rotation.x=-Math.PI/2;shadow.renderOrder=-2;scene.add(shadow);
  let front,active;
  // Layout hues for the patterned layers. Physical regions use their own
  // palette so the field isolation, spacer and thin oxide stay distinct.
  const materials={
    body: paint('silicon',0x9988df,.17,.27,.7,.96,.063),
    sd: paint('implant',0xff3836,.13,.265,.52,.76,.060),
    oxide: paint('isolation',0xcddce5,.055,.30,.59,.92,.074),
    gateOx: paint('gateOx',0xffdc67,.015,.23,.70,.81,.077),
    gate: paint('poly',0x2e52fa,.165,.25,.5,.87,.050),
    spacer: paint('spacer',0xabc6e9,.025,.24,.65,.94,.058),
    metal: paint('Al',0x00eefa,.49,.162,.64,.92,.047),
    liner: paint('Ti',0x1b728e,.61,.25,.74,.65,.08),
    plug: paint('plug',0xffcc06,.78,.153,1.03,.75,.056)
  };
  // A little warm fill keeps the gold visible on the sides of each plug.
  materials.plug.emissive.setHex(0x9d5602);
  materials.plug.userData.baseGlow.copy(materials.plug.emissive);
  materials.metal.emissive.setHex(0x003b44);
  materials.metal.userData.baseGlow.copy(materials.metal.emissive);
  // Orthographic plan. Keep the displayed packet RGB independent of the
  // studio lights. Stipple and fine outlines reveal the cuts through M1.
  const inks=new Map();
  function footprint(layer,x1,x2,z1,z2,y){
    if(!spec.fullPlan)z2=Math.min(front,z2);
    if(z2-z1<.0001||!spec.plan?.[layer])return;
    const [,tone,pattern,order]=spec.plan[layer];
    if(!inks.has(layer)){
      const rgb=new T.Color(tone).convertLinearToSRGB();
      const ink=new T.ShaderMaterial({
        transparent:true,depthWrite:false,toneMapped:false,extensions:{derivatives:true},
        uniforms:{rgb:{value:rgb},pattern:{value:pattern},hover:{value:0}},
        vertexShader:`
          varying vec2 pos;
          void main(){
            pos=uv;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }`,
        fragmentShader:`
          varying vec2 pos;
          uniform vec3 rgb;
          uniform int pattern;
          uniform float hover;
          void main(){
            vec2 px=max(fwidth(pos),vec2(.000001));
            vec2 edge=min(pos,1.-pos)/px;
            float line=1.-smoothstep(1.,2.,min(edge.x,edge.y));
            vec2 v=(pos-.5)/px;
            vec2 diag=vec2(v.x+v.y,v.x-v.y);
            vec2 q=abs(fract(diag/12.+.5)-.5)*12.;
            float crosshatch=1.-smoothstep(.3,1.45,min(q.x,q.y));
            float hatch=1.-smoothstep(.4,1.6,q.x);
            float dot4=1.-smoothstep(.65,1.4,length((fract(v/6.+.5)-.5)*6.));
            float shade=pattern==1?hatch:pattern==2?crosshatch:dot4;
            // Draw the contact marks last. Keep exact packet RGB in the
            // lines and dots, without mixing overlapping red and cyan.
            vec3 tint=mix(rgb,vec3(1.),.205+.1*hover);
            gl_FragColor=vec4(mix(tint,rgb,max(line,shade)),1.);
          }`
      });
      inks.set(layer,ink);
    }
    const plane=add(layer,new T.Mesh(unitPlane,inks.get(layer)),(x1+x2)/2,y,(z2+z1)/2);
    plane.rotation.x=-Math.PI/2;plane.scale.set(x2-x1,z2-z1,1);
    plane.userData.plan=true;plane.visible=false;plane.renderOrder=order;
  }
  let planMode=false;
  function showPlan(enabled,rebuilt=false){
    if(!spec.plan || (enabled===planMode&&!rebuilt))return;
    const changed=planMode!==enabled;
    planMode=enabled;
    if(spec.fullPlan&&changed){panel.classList.toggle('plan',enabled);controls?.view?.(enabled);}
    for(const [id,name,tone,help] of spec.layers){
      const layer=spec.plan[id];
      if(!layer){
        if(spec.fullPlan){rows[id].hidden=enabled;groups[id].visible=!enabled&&rows[id].getAttribute('aria-pressed')==='true';}
        continue;
      }
      for(const mesh of groups[id].children){
        if(mesh.userData.label)continue;
        mesh.visible=enabled===!!mesh.userData.plan;
      }
      if(!changed)continue;
      const row=rows[id];
      row.style.setProperty('--color',enabled?layer[1]:tone);
      row.querySelector('span').textContent=enabled?layer[0]:name;
      row.title=enabled?layer[4]:help;
    }
  }
  // The cut changes the exposed solids only. Keep the same simulation, clocks
  // and instance buffers when the user scrubs, including on a paused frame.
  const retained=new Map();
  function retain(id,make){
    if(!retained.has(id)){
      const sizes=Object.values(groups).map(g=>g.children.length);
      retained.set(id,make());
      Object.values(groups).forEach((g,i)=>{
        for(const m of g.children.slice(sizes[i]))m.userData.retained=true;
      });
    }
    return retained.get(id);
  }
  // Screen-facing labels can cross the backdrop, grid and translucent silicon.
  const captionColors={text:'#f0f3f8',p:'#ffc2b2',n:'#b4dbff',junction:'#d3bcff',outline:'rgba(9,14,23,.83)'};
  const api={T,box,paint,profile,pad,mark,materials,footprint,texture,add,groups,retain,captionColors,
    get plane(){return spec.fullPlan?front:Infinity;}};
  const slicing=el('slicing');
  slicing.hidden=!spec.fullPlan;
  panel.querySelector('[data-cutaway]')?.replaceWith(slicing);
  let dynamics=null,rate=1,lastTime=null;
  if(spec.animation){
    el('playback').hidden=false;
    const btn=el('play'),slider=el('rate');
    const play=enabled=>{
      playing=enabled;lastTime=null;
      btn.querySelector('span').textContent=playing?'Pause':'Play';
      btn.classList.toggle('still',!playing);
      el('playIcon').setAttribute('d',playing?'M3 2h3v12H3zM10 2h3v12h-3z':'M3 1.5l11 6.5L3 14.5z');
      if(dynamics)redraw();
    };
    btn.onclick=()=>play(!playing);
    play(!reduced.matches);
    slider.oninput=()=>{
      rate=slider.valueAsNumber;
      el('speed').textContent=rate+'×';
      slider.setAttribute('aria-valuetext',rate+' times normal speed');
      slider.style.setProperty('--progress',100*(rate-slider.min)/(slider.max-slider.min)+'%');
    };
    slider.oninput();
    window.addEventListener('keydown',e=>{
      if(e.code!=='Space'||e.repeat||e.target.closest('button,summary,input,select,dialog')||(spec.fullPlan&&planMode))return;
      e.preventDefault();play(!playing);
    });
    document.addEventListener('visibilitychange',()=>{
      lastTime=null;if(!document.hidden)redraw();
    });
  }
  // Occasional settings stay compact until edited. Their native slider
  // still owns the range, step and any lesson-specific event handlers.
  function editReadout(id,range,title){
    const output=el(id),holder=document.createElement('span'),input=document.createElement('input');
    if(!output||!range)return;
    holder.className='readback';
    input.hidden=true;input.type='text';input.inputMode='decimal';
    input.setAttribute('aria-label',title);input.autocomplete='off';
    output.before(holder);holder.append(input,output);
    output.title='Edit '+title;output.tabIndex=0;output.setAttribute('role','button');
    output.setAttribute('aria-label','Edit '+title);
    const open=()=>{input.value=range.value;input.hidden=false;input.focus();input.select();};
    output.onclick=open;
    output.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();open();}};
    function end(apply,focus){
      if(input.hidden)return;
      const raw=input.value.trim().replace('−','-').replace(',','.'),v=Number(raw);
      if(apply&&(!raw||!Number.isFinite(v)||v<Number(range.min)||v>Number(range.max))){
        if(focus){input.setCustomValidity('Enter '+range.min+' to '+range.max);input.reportValidity();return;}
        apply=false;
      }
      input.hidden=true;input.setCustomValidity('');
      if(apply&&v!==range.valueAsNumber){range.value=v;range.dispatchEvent(new Event('input',{bubbles:true}));}
      if(focus)output.focus({preventScroll:true});
    }
    input.oninput=()=>input.setCustomValidity('');
    input.onblur=()=>end(true,false);
    input.onkeydown=e=>{
      if(e.key==='Escape'||e.key==='Enter'){e.preventDefault();e.stopPropagation();end(e.key==='Enter',true);}
    };
  }
  editReadout('depth',cut,'Cutaway depth in percent');
  if(spec.animation)editReadout('speed',el('rate'),'Playback speed');
  // A different specimen invalidates geometry and retained particle buffers.
  // Coalesce changes within one frame and preserve camera, layer and clock state.
  let replacing=false;
  function rebuild(){
    replacing=true;needCut=true;redraw();
  }
  const controls=spec.controls?.({panel,reduced,redraw,rebuild,rows,setPlaying:on=>{if(playing!==on)el('play').click();},setSubtitle(text){
    if(el('subtitle').textContent===text)return;
    el('subtitle').textContent=text;
    document.title=[spec.title,spec.technology,text].filter(Boolean).join(' · ');
    stage.setAttribute('aria-label',document.title+'. Drag to rotate. Scroll to zoom. Shift-drag to pan.');
  }});
  function build(){
    lightUp(null);
    front=cutPlane(spec.depth,Number(cut.value));
    cut.setAttribute('aria-valuetext',cut.value+'%');
    el('depth').textContent=Number(cut.value)+'%';
    cut.style.setProperty('--progress',Number(cut.value)*100/Number(cut.max)+'%');
    // Large static scenes can update the cut in their existing GPU buffers.
    if(replacing){
      for(const value of retained.values())value?.dispose?.();
      retained.clear();lastTime=null;
    }
    if(!replacing&&dynamics?.slice?.(front)){
      shadow.scale.set(spec.width*1.44,(spec.depth/2+front)*1.46,1);
      shadow.position.set(.03,spec.base-.035,(front-spec.depth/2)/2-.05);
      redraw();return;
    }
    used=new Set();
    const shared=new Set([...paints.values(),...inks.values(),...stamps.values()]);
    const transient=new Set();
    for(const group of Object.values(groups)){
      for(const m of [...group.children]){
        if(m.userData.retained&&!replacing)continue;
        group.remove(m);
        if(m.geometry!==unitBox&&m.geometry!==unitPlane&&!m.geometry.userData.cached)m.geometry.dispose();
        if(!shared.has(m.material))transient.add(m.material);
        if(m.isInstancedMesh)m.dispose();
      }
    }
    for(const mat of transient){
      mat.map?.dispose();
      for(const u of Object.values(mat.uniforms||{}))if(u.value?.isTexture&&(replacing||!u.value.userData.retained))u.value.dispose();
      mat.dispose();
    }
    if(spec.gridStep)grid.material.uniforms.spacing.value=spec.gridStep;
    grid.position.y=spec.base-.058;
    replacing=false;
    dynamics=spec.build(api,front);
    showPlan(planMode,true);
    for(const [id,g] of pads)if(!used.has(id)){g.dispose();pads.delete(id)}
    shadow.scale.set(spec.width*1.44,(spec.depth/2+front)*1.46,1);
    shadow.position.set(.03,spec.base-.035,(front-spec.depth/2)/2-.05);
    redraw();
  }
  function lightUp(id){
    if(active===id)return;
    for(const [key,ink] of inks)ink.uniforms.hover.value=key===id?1:0;
    for(const m of accents)m.emissive.copy(m.userData.baseGlow);
    accents.length=0;
    if(rows[active])rows[active].classList.remove('hit');
    active=id;
    if(id){
      rows[id].classList.add('hit');
      for(const child of groups[id].children)if(child.material?.userData.baseGlow){
        const mat=child.material;
        mat.emissive.copy(mat.userData.baseGlow).add(new T.Color(.047,.068,.09));accents.push(mat);
      }
    }
    redraw();
  }
  const home={az:.175,el:.51,zoom:1,dx:0,dy:0,focusX:0,focusY:0,lens:1,reveal:0,...spec.home};
  let state={...home},raf=0,view='orbit',size,needCut=false;
  function resize(){
    const w=stage.clientWidth,h=stage.clientHeight,rect=panel.getBoundingClientRect();
    const left=compact.matches?0:rect.right, top=compact.matches?rect.bottom:0;
    size={w,h,aw:w-left,ah:h-top,cx:(w+left)/2,cy:(h+top)/2};
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,2.4));renderer.setSize(w,h,false);
    redraw();
  }
  function frame(){
    const {w,h,aw,ah,cx,cy}=size,{el,az,zoom,dx,dy,lens}=state;
    const reveal=spec.fullPlan?state.reveal:0;
    const visibleFront=front+(spec.depth/2-front)*reveal;
    const mid=(visibleFront-spec.depth/2)/2;
    const centre=new T.Vector3(state.focusX,state.focusY+(spec.base+spec.top)/2,mid);
    // Fit the entire cut volume before applying user zoom. Use projected corners
    // to keep a full-depth sample clear of the controls even in a narrow window.
    const t=Math.tan(T.MathUtils.degToRad(14))*lens;
    const ca=Math.cos(az),sa=Math.sin(az),ce=Math.cos(el),se=Math.sin(el);
    const span=(visibleFront+spec.depth/2)/2,halfH=(spec.top-spec.base)/2;
    const overhead=se*span*2;
    let fit=Math.max(spec.width*1.28*h/aw,Math.max(spec.width*.66,overhead*1.12)*1.04*h/ah);
    const lift=.061*ce*lens*clamp(el*4,0,1);
    for(const x of [-spec.width/2,spec.width/2])for(const z of [-span,span]){
      const horizontal=ca*x-sa*z,d=sa*x+ca*z;
      for(const y of [-halfH,halfH]){
        const near=d*ce+y*se,up=y*ce-d*se;
        fit=Math.max(fit,2*t*near+Math.abs(horizontal)*h/(.46*aw),
          2*t*near+Math.abs(up)*h/((.44-Math.sign(up)*lift)*ah));
      }
    }
    const worldH=fit/zoom,dist=t<.007?55:worldH/(2*t);
    const xo=w/2-cx-dx,yo=h/2-cy-dy+ah*lift;
    if(t<.007){
      camera=ortho;
      const k=worldH/h;
      Object.assign(camera,{left:(-w/2+xo)*k,right:(w/2+xo)*k,top:(h/2-yo)*k,bottom:(-h/2-yo)*k});
    }else{
      camera=persp;camera.far=dist+125;
      camera.fov=T.MathUtils.radToDeg(2*Math.atan(t));camera.setViewOffset(w,h,xo,yo,w,h);
    }
    camera.position.set(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)).multiplyScalar(dist).add(centre);
    camera.lookAt(centre);camera.updateProjectionMatrix();
    grid.material.uniforms.strength.value=clamp((el-.012)*5,0,1);
    shadow.visible=el>.035&&view!=='top'&&groups[spec.baseLayer].visible;
    shadow.material.opacity=floorOpacity*clamp(el*3,0,1);
    showPlan(view==='top' && lens<.001 && se>.9999);
    if(spec.plan && groups.metal){
      const onFace=ca*ce>se*.90 && ca>.45;
      for(const mesh of groups.metal.children){
        if(mesh.userData.label)mesh.visible=!(spec.fullPlan&&planMode)&&mesh.userData.label===(onFace?'end':'top');
      }
    }
    if(!spec.fullPlan||!planMode)dynamics?.present?.(camera,state,view,active);
    renderer.render(scene,camera);
  }
  function redraw(){
    if(!raf)raf=requestAnimationFrame(tick);
  }
  function tick(now){
    if(needCut){needCut=false;build();}
    const adjusting=controls?.update?.(now);
    const running=playing&&!document.hidden&&!(spec.fullPlan&&view==='top');
    if(running&&lastTime!==null)dynamics.advance(playbackTime(clamp((now-lastTime)/1000,0,.075),rate,spec.secondsPerUnit));
    lastTime=running?now:null;
    frame();raf=0;
    if(running||adjusting)redraw();
  }
  function updateButtons(){
    for(const b of panel.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===view);
  }
  function setView(next,reset=false){
    view=next;updateButtons();
    const to={...home};
    if(next==='front')Object.assign(to,{az:0,el:0,lens:0,zoom:1.09},spec.front);
    if(next==='top')Object.assign(to,{az:0,el:Math.PI/2-.00001,lens:0,zoom:1.04,reveal:1},spec.topView);
    const endCut=cutForView(Number(cut.value),spec.cut,reset);
    Object.assign(state,to);
    if(endCut!==Number(cut.value)){cut.value=endCut;needCut=true;}
    redraw();
  }
  if(spec.orbitOnly)panel.querySelector('nav').remove();
  else {
    for(const b of panel.querySelectorAll('[data-view]'))b.onclick=()=>setView(b.dataset.view);
    panel.querySelector('[data-view=front]').title='Front projection at the current cut';
    panel.querySelector('[data-view=top]').title=spec.plan?'Top view · Layout colors':'Top view of the full device';
  }
  el('reset').onclick=()=>{
    for(const [id,g] of Object.entries(groups)){g.visible=g.userData.initial;rows[id].setAttribute('aria-pressed',g.visible);}
    controls?.reset?.();setView('orbit',true);lightUp(null);redraw();
  };
  cut.oninput=()=>{
    // Dragging the cut during a camera move takes over the cut only.
    needCut=true;redraw();
  };
  const pointers=new Map(),ray=new T.Raycaster();
  const sep=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function point(e){return {x:e.clientX,y:e.clientY}}
  function magnify(f,x,y){
    const k=clamp(state.zoom*f,.55,spec.maxZoom??(spec.orbitOnly?7:Math.min(4,(size.ah/size.h)*3.4+.6)))/state.zoom;
    state.dx=(state.dx+size.cx-x)*k+x-size.cx;state.dy=(state.dy+size.cy-y)*k+y-size.cy;
    state.zoom*=k;
  }
  let press=null;
  stage.onpointerdown=e=>{
    if(spec.pick)press=pointers.size===0&&e.button===0&&!e.shiftKey?point(e):null;
    stage.setPointerCapture(e.pointerId);lightUp(null);pointers.set(e.pointerId,point(e));
  };
  stage.onpointermove=e=>{
    if(press&&sep(press,point(e))>4)press=null;
    if(!pointers.has(e.pointerId)){
      if(spec.pick)return;
      if(e.pointerType==='mouse'&&pointers.size===0){
        ray.setFromCamera({x:e.clientX/size.w*2-1,y:1-2*e.clientY/size.h},camera);
        const obj=ray.intersectObjects(Object.values(groups).filter(g=>g.visible),true).find(hit=>hit.object.visible&&!hit.object.userData.passThrough)?.object;
        lightUp(obj?.userData.layer||null);
      }
      return;
    }
    if(press)return;
    const was=pointers.get(e.pointerId),p=point(e),dx=p.x-was.x,dy=p.y-was.y;
    pointers.set(e.pointerId,p);
    if(pointers.size===2){
      const other=Array.from(pointers.values()).find(x=>x!==p);
      magnify(sep(other,p)/Math.max(sep(other,was),1),(p.x+other.x)/2,(p.y+other.y)/2);
      state.dx+=dx/2;state.dy+=dy/2;
    }else if(e.shiftKey||e.buttons!==1){
      state.dx+=dx;state.dy+=dy;
    }else{
      state.az-=dx*.0075;state.el=clamp(state.el+dy*.007,0,Math.PI/2-.00001);
      if(view!=='orbit'){view='orbit';state.reveal=0;updateButtons();}
    }
    redraw();
  };
  stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=e=>{
    if(e.type==='pointerup'&&press&&pointers.has(e.pointerId)&&sep(press,point(e))<=4){
      const b=stage.getBoundingClientRect();
      ray.setFromCamera({x:(e.clientX-b.left)/b.width*2-1,y:1-2*(e.clientY-b.top)/b.height},camera);
      spec.pick(ray.ray,view);
    }
    press=null;pointers.delete(e.pointerId);
  };
  stage.onpointerleave=()=>lightUp(null);
  stage.oncontextmenu=e=>e.preventDefault();
  stage.addEventListener('wheel',e=>{
    e.preventDefault();
    magnify(Math.exp(-clamp(e.deltaY*(e.deltaMode?14:1),-200,200)*(e.ctrlKey ? .008 : .0016)),e.clientX,e.clientY);
    redraw();
  },{passive:false});
  cut.value=spec.cut;updateButtons();build();resize();
  compact.onchange=small.onchange=()=>{details.open=spec.alwaysExpandLayers||!(compact.matches||small.matches);resize()};
  new ResizeObserver(resize).observe(panel);
  window.addEventListener('resize',resize);
}
