'use strict';
// A range and a numeric editor share one physical value. Indexed controls
// expose only characterized settings. Reject unavailable sizes explicitly.
function editableRange(range,editor,{unit,values,commit,hold=()=>{},digits=2}){
  const options=values?.map(v=>Number(v.toFixed(digits)));
  if(options){
    range.min='0';range.max=String(options.length-1);range.step='1';
    editor.title=options.join(', ')+' '+unit;
  }
  let current;
  function show(value){
    const index=options?options.indexOf(value):value;
    if(options&&index<0)throw RangeError('Unavailable setting');
    current=value;
    range.value=String(index);
    range.style.setProperty('--progress',(index-range.min)*100/(range.max-range.min)+'%');
    const label=value.toFixed(digits);
    range.setAttribute('aria-valuetext',label+' '+unit);
    if(document.activeElement!==editor)editor.value=label;
  }
  range.onpointerdown=hold;
  range.onkeydown=e=>{if(/^(Home|End|Arrow|Page)/.test(e.key))hold();};
  range.oninput=()=>{hold();commit(options?options[range.valueAsNumber]:range.valueAsNumber);};
  editor.onfocus=()=>{hold();editor.select();};
  editor.oninput=()=>editor.setCustomValidity('');
  editor.onkeydown=e=>{
    if(e.key==='Escape'){editor.value=current.toFixed(digits);editor.setCustomValidity('');editor.blur();}
    if(e.key==='Enter'){e.preventDefault();if(apply())editor.blur();else editor.reportValidity();}
  };
  function apply(){
    const v=Number(editor.value.trim().replace('−','-').replace(',','.'));
    const valid=editor.value.trim()!==''&&Number.isFinite(v)&&(options?options.includes(v):v>=+range.min&&v<=+range.max);
    if(!valid){
      editor.setCustomValidity(options?'Choose '+editor.title:'Enter '+range.min+' to '+range.max+' '+unit);
      return false;
    }
    const step=Number(range.step),min=Number(range.min);
    const snap=!options&&step>0&&Number.isFinite(min)?min+Math.round((v-min)/step)*step:v;
    const next=+snap.toFixed(digits);
    if(next!==current){hold();commit(next);}
    editor.value=current.toFixed(digits);
    return true;
  }
  editor.onblur=()=>{if(!apply()){editor.setCustomValidity('');editor.value=current.toFixed(digits);}};
  return show;
}
