'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const {technology,examples}=deviceData;
  const original=processProfile(deviceData);
  let active=original,custom=null;
  const reference={
    layers:[['metal','Metal 1','#00cddd'],['via','Contacts','#ffca18'],
      ['gate','Polysilicon','#395cff'],['gateOx','Gate oxide','#ffe67c','Display thickness enlarged'],
      ['sd','Active','#ff4b48'],['sti','STI','#dfebed'],['body','Substrate','#9886d6']],
    plan:{metal:['METAL1','#00e6e6',3,3],via:['CONT','#00cc66',2,4],
      gate:['POLY1','#0000ff',2,2],sd:['DIFF','#ff0000',1,1]}
  };
  const masks=[
    ['implant','NIMP','#ccccd9','N-type implant mask',false],
    ['wellbody','WELLBODY','#ffffcc','Body marker',false]
  ];
  const controls=reference.layers;
  const labels={metal:'First metal',via:'Contact openings',gate:'Gate and routing',sd:'Active silicon'};
  const plan=Object.fromEntries(Object.entries(reference.plan).map(([id,row])=>[id,[...row]]));
  for(const [id,text,color,help] of masks)plan[id]=[text,color,3,id==='implant'?5:6,help];
  for(const row of controls){
    const id=row[0];
    if(plan[id])row[3]=plan[id][4]=plan[id][0]+' · '+labels[id];
  }
  const spec={
    title:'GDSII to 3D',technology,device:'Drawing layers through Metal 1',
    plan,layers:[...controls,...masks],cut:50,fullPlan:true,baseLayer:'body',
    gridStep:1.1,home:{az:.43,el:.53},controls:bind,build:api=>gdsDraw(current,api,plan)
  };
  function description(layout){
    const {channel,bounds:[l,b,r,t],data:{shapes:s}}=layout;
    if(channel.length===1&&s.sd.length===1&&s.gate.length===1){
      const [x,y,u,v]=channel[0],[a,c,e,f]=s.sd[0],[g,h,i,j]=s.gate[0];
      const um=value=>value.toFixed(5).replace(/(\.\d{2}\d*?)0+$/,'$1');
      if(x>a&&u<e&&y===c&&v===f&&h<c&&j>f)
        return 'W '+um(v-y)+' µm   ·   L '+um(u-x)+' µm';
      if(y>c&&v<f&&x===a&&u===e&&g<a&&i>e)
        return 'W '+um(u-x)+' µm   ·   L '+um(v-y)+' µm';
    }
    return (r-l).toFixed(3)+' × '+(t-b).toFixed(3)+' µm';
  }
  function use(model,profile=original){
    const {stack}=profile;
    const layout=gdsLayout(model,stack),k=layout.scale;
    Object.assign(spec,{width:layout.width*k,depth:layout.depth*k,base:-stack.body*k,
      top:(stack.m1Bottom+stack.m1)*k,subtitle:description(layout)});
    return layout;
  }
  let current=use(examples[0]);
  function bind({rows,setSubtitle}){
    const selector=el('cell'),upload=el('stream'),note=el('import-note');
    const counts={};
    for(const id of ['gate','sd','via','metal']){
      const badge=counts[id]=document.createElement('small');
      badge.className='count';rows[id].querySelector('span').after(badge);
    }
    for(const [id] of masks)rows[id].classList.add('mask-row');
    function message(text){note.textContent=text;note.hidden=!text;}
    function update(){
      setSubtitle(spec.subtitle);
      for(const [id,badge] of Object.entries(counts))badge.textContent=current.data.shapes[id].length;
      message(current.info.join(' '));
    }
    const choices=examples.map(data=>({label:data.top,read:()=>data}));
    let selected=0,loading=0;
    function populate(){
      selector.replaceChildren(...choices.map(({label},i)=>new Option(label,String(i))));
      selector.selectedIndex=selected;
    }
    function apply(next,index,profile=original){
      current=use(next,profile);
      spec.technology=profile.technology;
      el('process').textContent=profile.technology;
      selected=index;
      update();
      // Invalidate the slice through the viewer’s native input path. Keep
      // the view, orbit, zoom, layer visibility and cut on a cell change.
      el('cut').dispatchEvent(new Event('input'));
    }
    function reject(err){
      selector.selectedIndex=selected;
      message(err.message||'Unable to read this layout.');
    }
    selector.onchange=()=>{
      loading++;
      const index=selector.selectedIndex;
      try{apply(choices[index].read(),index,choices[index].profile);}catch(err){reject(err);}
    };
    async function open(file){
      if(!file)return;
      const ticket=++loading;
      try{
        gdsCheck(file.size<=gdsLimit.bytes,'Choose a smaller cell export (up to 24 MB).');
        const bytes=new Uint8Array(await file.arrayBuffer());
        if(ticket!==loading)return;
        const lib=gdsRead(bytes);
        const roots=new Set(lib.roots);
        const source=[...roots,...[...lib.cells.keys()].filter(k=>!roots.has(k))];
        const profile=active;
        const imported=source.map(top=>({label:file.name+' · '+top,read:()=>gdsExtract(lib,profile.layers,top),profile}));
        const next=imported[0].read();
        apply(next,examples.length,profile);
        choices.splice(examples.length,choices.length-examples.length,...imported);
        populate();
      }catch(err){if(ticket===loading)reject(err);}
    }
    const process=el('profile'),mapInput=el('load-profile');
    process.options[0].textContent=technology;
    function pickActive(){process.value=active===original?'original':'custom';}
    process.onchange=()=>{
      if(process.value==='file'){pickActive();mapInput.click();return;}
      active=process.value==='custom'?custom:original;
      message('Open a GDS for '+active.technology+'.');
    };
    mapInput.onchange=async()=>{
      try{
        const [file]=mapInput.files;mapInput.value='';
        if(!file)return;
        if(file.size>32768)throw Error('Choose a small process map.');
        const profile=processProfile(JSON.parse(await file.text()));
        custom=active=profile;
        if(!process.querySelector('[value=custom]'))process.add(new Option('', 'custom'),1);
        process.querySelector('[value=custom]').textContent=custom.technology;
        pickActive();message('Open a GDS for '+active.technology+'.');
      }catch(e){message(e instanceof SyntaxError?'Choose a JSON process map.':e.message);}
    };
    el('open-gds').onclick=()=>upload.click();
    upload.onchange=()=>{const [file]=upload.files;upload.value='';open(file);};
    document.addEventListener('dragover',event=>event.preventDefault());
    document.addEventListener('drop',event=>{event.preventDefault();open(event.dataTransfer.files[0]);});
    populate();update();
  }
  createViewer(spec);
})();
