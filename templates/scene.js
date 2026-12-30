'use strict';
// Two 10 mm square plates in air. Geometry units are millimetres.
function capacitancePF(gapMM){return 8.8541878128e-12*1e-4/(gapMM*1e-3)*1e12;}
const spec={
  title:'Parallel Plates',subtitle:'',orbitOnly:true,cut:0,width:11,depth:11,
  base:-2,top:2,baseLayer:'lower',gridStep:1,home:{az:.54,el:.33},
  layers:[['upper','Upper plate','#f4bc6c'],['lower','Lower plate','#58c8d0']],
  controls({setSubtitle}){
    const gap=document.getElementById('gap');
    const setGap=editableRange(gap,document.getElementById('distance'),{unit:'mm',commit:mm=>{
      update(mm);document.getElementById('cut').dispatchEvent(new Event('input'));
    }});
    function update(mm){
      setGap(mm);
      setSubtitle('Capacitance  ·  '+capacitancePF(mm).toFixed(3)+' pF');
    }
    update(gap.valueAsNumber);
    return {reset(){update(.5);}};
  },
  build({paint,pad,mark}){
    const h=Number(document.getElementById('gap').value)/2;
    const top=paint('brass',0xf3af53,.68,.22,.88),bottom=paint('blue',0x42bdc5,.53,.21,.8);
    pad('upper',top,-5,5,h,h+.27,-5,5,.065);
    pad('lower',bottom,-5,5,-h-.27,-h,-5,5,.065);
    mark('upper','10 × 10 mm','#fff5dc',0,h+.275,3.9,3.65,.55);
    mark('lower','10 × 10 mm','#e4fbff',0,-h+.005,3.9,3.65,.55);
  }
};
createViewer(spec);
