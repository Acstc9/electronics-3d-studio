'use strict';
function gdsNetName(c,id){
  const n=c.nets[id];
  if(!n)return id===-1?'P substrate':id<0?'N-well':'—';
  return n.name||n.names[0]||'N'+id;
}
// All wires and symbols reference extracted IDs, including repeated terminals.
// Targets have wider transparent strokes for precise mouse and touch picking.
function gdsDiagram(host,c,state,onNet,onDevice){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  function node(tag,attributes,parent=svg,text){
    const n=document.createElementNS(svg.namespaceURI,tag);
    for(const [key,value] of Object.entries(attributes))n.setAttribute(key,value);
    if(text!==undefined)n.textContent=text;
    parent.append(n);return n;
  }
  function interactive(type,id,name){
    const g=node('g',{role:'button',tabindex:0,'aria-label':name,['data-'+type]:id,
      class:type+(state[type]===id?' selected':'' )});
    node('title',{},g,name);
    g.onclick=()=>type==='net'?onNet(id):onDevice(id);
    g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();g.onclick();}};
    return g;
  }
  function text(g,x,y,s,anchor='middle'){
    node('text',{x,y,'text-anchor':anchor},g,s.length>13?s.slice(0,11)+'…':s);
  }
  const line=(g,d,w)=>node('path',{d,'stroke-width':w||1.45},g);
  function wire(id,path,x,y,anchor='middle',dots=[]){
    const s=gdsNetName(c,id),g=interactive('net',id,s);
    line(g,path,12).setAttribute('stroke','transparent');
    line(g,path);
    for(const [cx,cy] of dots)node('circle',{cx,cy,r:2.5,fill:'currentColor',stroke:'none'},g);
    if(x!=null)text(g,x,y,s,anchor);
  }
  function mos(d,x,y,side=-1,extra=false){
    const g=interactive('device',d.id,d.name+' · '+d.kind.toUpperCase()+'MOS');
    node('rect',{x:x-17,y:y-16,width:34,height:32,rx:4,fill:'transparent',stroke:'none'},g);
    line(g,'M'+x+' '+(y-19)+' v8 h'+side*8+' v22 h'+-side*8+' v8');
    line(g,'M'+(x+side*12)+' '+(y-10)+' v20',2);
    if(d.kind==='p')node('circle',{cx:x+side*15.5,cy:y,r:3},g);
    line(g,'M'+(x+side*(d.kind==='p'?19:12))+' '+y+' H'+(x+side*23));
    text(g,x-side*7,y+(extra?-5:4),d.name,side<0?'start':'end');
    if(extra)line(g,'M'+(x+side*6)+' '+(y+1)+' h12');
  }
  let H=200;
  const get=id=>c.devices[id-1],d=get(state.device||state.pin||(state.net&&!c.ota&&!c.inverter?0:1));
  if(c.ota){
    const [a,b,u,v,s]=['M1','M2','M3','M4','M5'].map(k=>get(c.ota[k]));
    H=234;
    wire(u.S,'M74 32 V21 H194 V32',134,15);
    wire(u.G,'M74 70 V81 H110 V51 H97 M110 51 H171 M74 81 V99',84,76,'start',[[74,81],[110,51]]);
    wire(b.D,'M194 70 V99 M194 83 H250',247,77,'end',[[194,83]]);
    wire(a.G,'M10 118 H51',10,110,'start');
    wire(b.G,'M217 118 H258',258,110,'end');
    wire(a.S,'M74 137 V149 H194 V137 M134 149 V161',144,144,'start',[[134,149]]);
    wire(s.G,'M54 180 H111',54,173,'start');
    wire(s.S,'M134 199 V211 M124 211 H144',134,226);
    mos(u,74,51,1);mos(v,194,51,-1);mos(a,74,118);mos(b,194,118,1);mos(s,134,180);
  }else if(c.inverter){
    H=180;
    const [u,a]=c.inverter.map(get);
    wire(u.S,'M136 31 V20 M125 20 H147',136,14);
    wire(a.G,'M113 50 H78 V126 H113 M78 88 H25',25,81,'start',[[78,88]]);
    wire(a.D,'M136 69 V107 M136 88 H242',242,81,'end',[[136,88]]);
    wire(a.S,'M136 145 V157 M125 157 H147',136,172);
    mos(u,136,50);mos(a,136,126);
  }else if(d){
    H=132;
    wire(d.kind==='n'?d.D:d.S,'M134 47 V26',134,18);
    wire(d.kind==='n'?d.S:d.D,'M134 85 V106',134,120);
    wire(d.G,'M111 66 H18',18,59,'start');
    wire(d.B,'M140 67 H250',250,59,'end');
    mos(d,134,66,-1,true);
  }
  svg.setAttribute('viewBox','0 0 268 '+H);
  svg.setAttribute('aria-label','Linked schematic');
  host.replaceChildren(...(d?[svg]:[]));
}
