'use strict';
(()=>{
  const el=id=>document.getElementById(id),fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:4});
  const {choices,profiles,files}=deviceData;
  const blank={top:'',overview:true,parts:{blocks:[]},bounds:[0,0,6,4],hierarchy:{children:[],count:0,instances:0},library:[],devices:[],nets:[null]};
  let current=deviceData.initial||blank,p=files[0].p,palette,viewport,batch,plane;
  let state={device:null,pin:null,net:null,solo:false},pick;
  const table=new Map(profiles.flatMap(p=>gdsPalette(p).layers.map(row=>[row[0],row])));
  const spec={
    title:'GDSII to 3D',layers:[...table.values()],cut:0,fullPlan:true,baseLayer:'body',
    gridStep:1.05,maxZoom:130,alwaysExpandLayers:true,home:{az:.40,el:.66,lens:0,zoom:1.04},controls:bind,
    build(api,front){
      const cell=current;
      plane=front;batch=gdsBatches(api,cell,p,viewport,palette,front,()=>state);
      return {slice(next){if(current!==cell)return false;plane=next;batch.update(next,true);return true;}};
    },
    pick(ray,view){if(batch)pick(batch.hitTest(ray,view==='top'));}
  };
  function configure(){
    palette=gdsPalette(p);viewport=gdsViewport(current,p);
    const {width,depth,base,top}=viewport;
    for(const row of palette.layers)Object.assign(table.get(row[0]),row);
    const {devices,physical,hierarchy:h}=current;
    let subtitle=fmt(devices.length)+' MOS · '+fmt(physical)+' finger'+(physical===1?'':'s')+' · '+fmt(current.nets.length-1)+' nets';
    if(current.overview)subtitle=fmt(h.instances)+' instances · '+fmt(h.count)+' shapes';
    Object.assign(spec,{width,depth,base,top,plan:palette.plan,technology:p.technology,subtitle});
  }
  configure();
  function bind({rows,panel,redraw,setSubtitle}){
    const selector=el('cell'),process=el('profile'),details=panel.querySelector('details');
    const tabs=[...panel.querySelectorAll('[data-tab]')],badges={};
    let index=0,job=choices[0].job,trail=[],ticket=0,worker,custom=-1,serial=0;
    let catalog=[],query='',rowLimit=70,resident=[];
    const options=(select,names)=>select.replaceChildren(...names.map((s,i)=>new Option(s,String(i))));
    const button=(s,fn)=>{const b=document.createElement('button');b.textContent=s;b.onclick=fn;return b;};
    function message(text,loading=false){
      el('import-note').textContent=text;el('import-note').hidden=!text;
      el('cancel').hidden=!loading;
    }
    function tab(active){
      for(const b of tabs)b.setAttribute('aria-pressed',b.dataset.tab===active);
      el('circuit').hidden=active!=='circuit';el('cells').hidden=active!=='cells';
      details.hidden=active!=='layers';details.open=true;
      if(active==='layers')updateRows();
    }
    for(const b of tabs)b.onclick=()=>tab(b.dataset.tab);
    for(const [id,row] of Object.entries(rows)){
      badges[id]=document.createElement('small');badges[id].className='count';
      row.querySelector('span').after(badges[id]);
    }
    function updateRows(){
      const plan=panel.classList.contains('plan');
      for(const row of Object.values(rows))row.hidden=true;
      for(const [id,label,color,help] of palette.layers){
        const row=rows[id],mp=palette.plan[id];
        const size=current.parts[id]?.length||(id==='gateOx'?current.parts.channel?.length:0);
        const hidden=plan?!mp:['implant','pimp','wellbody','res'].includes(id);
        row.hidden=!!hidden||(!size&&!(id==='body'||id==='sti'&&!current.overview));
        row.title=plan&&mp?mp[4]:help;
        row.querySelector('span').textContent=plan&&mp?mp[0]:label;
        row.style.setProperty('--color',plan&&mp?mp[1]:color);
        badges[id].textContent=size?fmt(size):'';
        el('layers').append(row);
      }
    }
    function selectDevice(id){
      if(!id)return;
      if(el('cancel').hidden)message('');
      state.device=id;state.pin=id;state.net=null;refresh();
    }
    function selectNet(id){
      if(!id)return;
      if(id<0){message('No unique body tie in this cell.');return;}
      if(el('cancel').hidden)message('');
      const relevant=d=>d&&['D','G','S','B'].some(k=>d[k]===id);
      const keep=current.devices[(state.pin||0)-1];
      state.pin=(relevant(keep)?keep:current.devices.find(relevant))?.id;
      state.net=id;state.device=null;refresh();
    }
    function clear(reset=false){
      if(el('cancel').hidden)message('');
      state.net=null;state.pin=null;state.device=null;state.block=null;
      if(reset){el('solo').checked=state.solo=false;query=el('search').value='';}
      refresh();
    }
    function list(){
      const selected=state.net?'n'+state.net:state.device?'m'+state.device:'';
      const opts=[new Option(query?'Choose a result':'Select a device or net','')];
      let found=false;
      for(const [key,label] of catalog){
        if(key!==selected&&(opts.length>=151||(query&&!label.toLowerCase().includes(query))))continue;
        opts.push(new Option(label,key));found||=key===selected;
        if(opts.length>=151&&(!selected||found))break;
      }
      el('probe').replaceChildren(...opts);el('probe').value=selected;
    }
    function refresh(render=true){
      const c=current,net=state.net,d=c.devices[(state.pin||(net?0:c.ota?.M1||1))-1];
      if(render&&batch){batch.update(plane);redraw();}
      el('see-cells').hidden=!c.overview;
      const empty=!catalog.length;
      for(const id of ['probe','selection','focus'])el(id).hidden=empty;
      el('search').hidden=catalog.length<=40;
      el('pins').replaceChildren();el('related').replaceChildren();el('pin-summary').textContent='';
      el('match').textContent=c.overview?'Open a block to inspect its contents.':
        (c.ota?'Five-transistor OTA':c.inverter?'CMOS inverter':d?'MOS terminals':'Interconnect')+
        (c.reference?'  ·  '+(c.reference==='5T topology'?'Topology':'SPICE linked'):'');
      el('match').title=c.reference||'';
      el('net-name').textContent=net?gdsNetName(c,net)+' · '+fmt(c.nets[net].count)+' shapes':
        state.device?d.name+' · '+d.kind.toUpperCase()+'MOS':'Pick a wire or transistor';
      el('clear').hidden=!(state.net||state.device);
      list();
      gdsDiagram(el('schematic'),c,state,selectNet,selectDevice);
      if(!d){if(net)el('pin-summary').textContent='No MOS terminal on this net in this view.';return;}
      let info=d.name+' · W/L '+fmt(d.W)+' / '+fmt(d.L)+' µm · '+d.fingers.length+'×';
      if(d.orientation==='interchangeable')info+=' · S/D reversible';
      el('pin-summary').textContent=info;
      for(const pin of ['G','D','S','B']){
        const id=d[pin],name=gdsNetName(c,id);
        const b=button(pin,()=>selectNet(id));
        const s=document.createElement('span');s.textContent=name;b.append(s);
        b.setAttribute('aria-pressed',net===id);b.dataset.pin=pin;
        b.title=id<0?'No unique body tie':pin+' · '+name;
        el('pins').append(b);
      }
      if(net){
        const related=c.devices.filter(x=>[x.G,x.D,x.S,x.B].includes(net));
        for(const x of related.slice(0,12)){
          const pins=['D','G','S','B'].filter(k=>x[k]===net).join('/');
          el('related').append(button(x.name+' '+pins,()=>selectDevice(x.id)));
        }
        if(related.length>12)el('related').append('+'+fmt(related.length-12));
      }
    }
    el('search').oninput=e=>{query=e.target.value.toLowerCase().trim();list();};
    el('probe').onchange=e=>{
      const v=e.target.value;if(!v)return clear();
      if(v[0]==='n')selectNet(+v.slice(1));else selectDevice(+v.slice(1));
    };
    el('clear').onclick=()=>clear(true);
    el('solo').onchange=e=>{state.solo=e.target.checked;refresh();};
    el('see-cells').onclick=()=>tab('cells');
    function children(){
      const needle=el('filter').value.trim().toLowerCase();
      const container=el('children');container.replaceChildren();
      const found=current.hierarchy.children.filter(x=>(x.ref+' #'+x.id).toLowerCase().includes(needle));
      for(const x of found.slice(0,rowLimit)){
        const b=button(x.ref+'  #'+x.id,()=>descend(x));
        b.dataset.instance=x.id;
        const info=document.createElement('span');
        info.textContent=fmt(x.x)+', '+fmt(x.y)+' µm'+(x.mirror?' · Mirror':'')+(x.angle?' · '+x.angle+'°':'')+
          (x.cols*x.rows>1?' · '+x.cols+' × '+x.rows:'')+(x.mag!==1?' · '+fmt(x.mag)+'×':'');
        b.append(info);b.disabled=!x.rect;container.append(b);
        if(current.overview){
          const mark=id=>{if(batch&&current.overview){state.block=id;batch.update(plane);redraw();}};
          b.onmouseenter=b.onfocus=()=>mark(x.id);
          b.onmouseleave=b.onblur=()=>mark(null);
        }
      }
      if(found.length>rowLimit)container.append(button('More…',()=>{rowLimit+=70;children();}));
    }
    function bookmarked(cell){
      const source=choices[index].file;
      return choices.find(x=>x.file===source&&x.job.cell===cell&&x.job.netlist&&!x.job.window)?.job||{cell};
    }
    function cells(){
      const c=current,h=c.hierarchy;
      el('up').disabled=trail.length===0;
      el('up').title=trail.length?'Back to '+trail.at(-1).cell:'Top level';
      el('mode').hidden=!h.children.some(x=>x.rect)||!!job.window;
      el('mode').textContent=c.overview?'Show detail':'Show blocks';
      const label=j=>(j.cell||'Root')+(j.instance!=null?' #'+j.instance:'');
      el('crumbs').textContent=[...trail,job].map(label).join('  /  ')+(job.window?' · Window':'');
      el('outside').hidden=!c.outside?.length;
      el('outside').textContent=c.outside?.length?'Unmapped · '+c.outside.join(', '):'';
      el('scope').textContent=fmt(c.library.length)+' cells · '+fmt(h.children.length)+' references'+(c.warnings?.length?' · '+c.warnings.join(' · '):'');
      const master=el('master');
      const names=c.library;
      master.replaceChildren(new Option('Jump to cell…',''),...names.map(s=>new Option(s,s)));
      const links=el('windows');links.replaceChildren();
      if(job.window){
        links.append(button('Open full cell',()=>request(index,{cell:c.top},[...trail,job])));
      }else{
        for(const entry of choices){
          if(entry.file===choices[index].file&&entry.job.cell===c.top&&entry.job.window){
            links.append(button(entry.label+' →',()=>request(index,entry.job,[...trail,job])));
          }
        }
      }
      el('filter').hidden=!h.children.length;
      el('filter').value='';rowLimit=70;children();el('children').scrollTop=0;
    }
    el('filter').oninput=()=>{rowLimit=70;children();};
    function descend(x){
      if(x)request(index,{...bookmarked(x.ref),instance:x.id},[...trail,job]);
    }
    el('master').onchange=e=>{if(e.target.value)request(index,bookmarked(e.target.value),[...trail,job]);};
    el('mode').onclick=()=>request(index,{...job,mode:current.overview?'detail':'blocks'},trail);
    el('up').onclick=()=>{if(trail.length)request(index,trail.at(-1),trail.slice(0,-1));};
    pick=hit=>{
      if(!hit){clear();return;}
      if(hit.id==='blocks'){descend(current.hierarchy.children[hit.instance]);return;}
      tab('circuit');if(hit.device)selectDevice(hit.device);else selectNet(hit.net);
    };
    function loadView(initial=false){
      const c=current;
      setSubtitle(spec.subtitle);el('process').textContent=p.technology;el('process').title=p.technology;
      selector.value=String(index);selector.title=choices[index].label;
      previous=profiles.includes(p)?profiles.indexOf(p):profiles.findIndex(a=>a.technology===p.technology);process.value=String(previous);
      el('open-spice').disabled=!!c.overview;
      catalog=[...c.devices.map(d=>['m'+d.id,d.name+' · '+d.kind.toUpperCase()+'MOS · '+d.fingers.length+'×']),
        ...c.nets.slice(1).map(n=>['n'+n.id,gdsNetName(c,n.id)+' · Net '+n.id])];
      if(catalog.length<=100)catalog.sort((a,b)=>b[0][0].localeCompare(a[0][0])||a[1].localeCompare(b[1],'en',{numeric:true}));
      state={device:null,net:null,pin:null,solo:false};
      el('search').value=query='';el('solo').checked=false;
      refresh(false);cells();updateRows();
      const activeTab=panel.querySelector('[data-tab][aria-pressed=true]')?.dataset.tab;
      tab(c.overview?'cells':initial||!trail.length||c.reference?'circuit':activeTab||'circuit');
      if(!initial)el('cut').dispatchEvent(new Event('input'));
    }
    function fail(text){selector.value=String(index);message(text);}
    function stop(){ticket++;worker?.terminate();worker=null;resident=[];selector.value=String(index);message('');}
    el('cancel').onclick=stop;
    function request(next,newJob,history=[],upload=null){
      if(worker&&!el('cancel').hidden)stop();
      const t=++ticket,source=upload||files[choices[next].file];
      message('Reading '+(newJob.cell||source.name)+'…',true);
      if(!worker){
        const code=Uint8Array.from(atob(deviceData.kernel),s=>s.charCodeAt(0));
        const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
        worker=new Worker(url);URL.revokeObjectURL(url);
      }
      worker.onerror=e=>{if(ticket===t){stop();fail(e.message||'Unable to read the file.');}};
      worker.onmessage=({data:result})=>{
        if(result.ticket!==ticket)return;
        resident=result.resident;
        if(result.error){fail(result.error);return;}
        if(upload){
          if(custom<0){custom=choices.length;choices.push(null);files.push(null);}
          files[files.length-1]=upload;
          choices[custom]={file:files.length-1,job:{cell:result.model.top},label:upload.name};
          options(selector,choices.map(x=>x.label));next=custom;
        }
        index=next;trail=history;job={...newJob,cell:result.model.top};current=result.model;p=source.p;
        configure();batch=null;message('');showImports(false);loadView();
      };
      const key=source.key??choices[next].file;
      const payload=resident.includes(key)?{}:{bytes:source.bytes,raw:source.raw};
      worker.postMessage({ticket:t,key,job:newJob,profile:source.p,...payload});
    }
    function showImports(on){el('imports').hidden=!on;el('import').setAttribute('aria-expanded',on);}
    el('import').onclick=()=>showImports(el('imports').hidden);
    selector.onchange=()=>{const i=selector.selectedIndex;request(i,choices[i].job);};
    options(selector,choices.map(x=>x.label));
    function processOptions(i=0){
      options(process,profiles.map(p=>p.technology));process.add(new Option('Load map…','file'));process.value=String(i);
    }
    processOptions();
    let previous=0;
    process.onchange=()=>{if(process.value==='file'){process.value=String(previous);el('load-profile').click();}else previous=process.selectedIndex;};
    async function open(file,type){
      if(!file)return;
      if(!el('cancel').hidden)stop();
      const t=++ticket;
      try{
        if(type==='load-profile'){
          if(file.size>65536)throw Error('Choose a small process JSON.');
          const map=gdsProfile(JSON.parse(await file.text()));
          if(t!==ticket)return;
          profiles.push(map);processOptions(previous=profiles.length-1);message('');showImports(true);
        }else if(type==='spice'){
          if(current.overview)throw Error('Open detail first.');
          if(file.size>3000000)throw Error('Choose a smaller subcircuit.');
          const netlist=await file.text();
          if(t===ticket)request(index,{...job,netlist,subckt:undefined},trail);
        }else{
          gdsCheck(file.size<=gdsLimit.bytes,'Choose a file up to 96 MiB.');
          const profile=profiles[process.selectedIndex],bytes=await file.arrayBuffer();
          if(t===ticket)request(-1,{},[],{key:'upload'+ ++serial,p:profile,bytes,name:file.name});
        }
      }catch(e){if(t===ticket)fail(e.message);}
    }
    for(const name of ['stream','spice','load-profile']){
      const input=el(name);input.onchange=()=>{const [file]=input.files;input.value='';open(file,name);};
    }
    el('open-gds').onclick=()=>el('stream').click();
    el('open-spice').onclick=()=>el('spice').click();
    document.addEventListener('dragover',event=>event.preventDefault());
    document.addEventListener('drop',event=>{
      event.preventDefault();const f=event.dataTransfer.files[0];if(!f)return;
      open(f,/\.json$/i.test(f.name)?'load-profile':/\.(cdl|cir|sp|spi|spice|net)$/i.test(f.name)?'spice':'stream');
    });
    loadView(true);if(!deviceData.initial)request(0,job);
    return {reset(){clear(true);queueMicrotask(updateRows);},view(){queueMicrotask(updateRows);}};
  }
  createViewer(spec);
})();
