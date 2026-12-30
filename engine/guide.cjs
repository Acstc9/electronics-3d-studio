'use strict';
// Reuse the numbered walkthrough in the public Markdown file offline.
// Keep the full derivations, source links and tests available on GitHub.
function walkthrough(md) {
  const start = '<!-- walkthrough -->', end = '<!-- /walkthrough -->';
  const a = md.indexOf(start), b = md.indexOf(end);
  if (a < 0 || b <= a || a !== md.lastIndexOf(start) || b !== md.lastIndexOf(end))
    throw Error('Expected one bounded walkthrough');
  const escape = t => t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const inline = t => escape(t).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>');
  return md.slice(a+start.length,b).trim().split(/\n\n+/).map(block=>{
    if (block.startsWith('## ')) return '<h3>'+inline(block.slice(3))+'</h3>';
    if (/^1\. /.test(block)) {
      return '<ol>'+block.split('\n').map((line,i)=>{
        const prefix=(i+1)+'. ';
        if (!line.startsWith(prefix)) throw Error('Check step '+(i+1)+' in '+block);
        return '<li>'+inline(line.slice(prefix.length))+'</li>';
      }).join('')+'</ol>';
    }
    return '<p>'+inline(block)+'</p>';
  }).join('\n');
}
function guideMarkup(model,md) {
  if (!model) return {help:'',link:'',dialog:''};
  const {title,guide} = model;
  const file = 'docs/'+guide+'.md';
  if (model.local) {
    const data='data:text/markdown;charset=utf-8;base64,'+Buffer.from(md,'utf8').toString('base64');
    const download='href="'+data+'" download="'+guide+'.md"';
    return {
      help:'<link rel="help" title="'+file+'" type="text/markdown" href="'+data+'">',
      link:'<a class="guide" id="guide" title="'+file+'" href="#study">Documentation <span aria-hidden="true">↗</span></a>',
      dialog:'<dialog id="study" aria-labelledby="lesson-title">'+
        '<form method="dialog"><h2 id="lesson-title">'+title+'</h2><button autofocus>Close</button></form>'+
        '<section>'+walkthrough(md)+'</section><footer><a '+download+'>Download full guide ↓</a></footer></dialog>'
    };
  }
  const github = 'https://github.com/Acstc9/3d-silicon/blob/main/'+file;
  const plain = 'https://raw.githubusercontent.com/Acstc9/3d-silicon/main/'+file;
  const help = '<link rel="help" type="text/markdown" href="'+plain+'">';
  const link = '<a class="guide" id="guide" href="'+github+'" target="_blank" rel="noopener noreferrer">Documentation <span aria-hidden="true">↗</span></a>';
  const dialog = '<dialog id="study" aria-labelledby="lesson-title">'+
    '<form method="dialog"><h2 id="lesson-title">'+title+'</h2><button autofocus>Close</button></form>'+
    '<section>'+walkthrough(md)+'</section>'+
    '<footer><a href="'+github+'" target="_blank" rel="noopener noreferrer">Full guide on GitHub ↗</a>'+
    '<a class="plain" href="'+plain+'" target="_blank" rel="noopener noreferrer">Markdown ↗</a></footer></dialog>';
  return {help,link,dialog};
}
module.exports={guideMarkup,walkthrough};
