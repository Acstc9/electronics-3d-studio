'use strict';
// Bind one live range control. Keep the thumb, track and reading in sync,
// including after a programmatic reset.
function rangeControl(input,update){
  const el=typeof input==='string'?document.getElementById(input):input;
  if(el?.type!=='range')throw Error('Expected a range input.');
  function refresh(){
    const min=Number(el.min||0),max=Number(el.max||100),value=el.valueAsNumber;
    el.style.setProperty('--progress',100*(value-min)/(max-min)+'%');
    const reading=update(value);
    if(reading!=null)el.setAttribute('aria-valuetext',String(reading));
  }
  el.addEventListener('input',refresh);
  refresh();
  return value=>{el.value=String(value);refresh();};
}
