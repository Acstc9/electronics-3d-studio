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
  const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.1a11.2 11.2 0 0 0-3.55 21.83c.56.1.77-.24.77-.54v-2.1c-3.14.68-3.8-1.34-3.8-1.34-.5-1.31-1.25-1.66-1.25-1.66-1.03-.7.08-.69.08-.69 1.14.08 1.74 1.17 1.74 1.17 1.01 1.73 2.64 1.23 3.28.94.1-.73.4-1.23.72-1.51-2.5-.28-5.14-1.25-5.14-5.55 0-1.23.45-2.23 1.17-3.01-.12-.28-.51-1.42.11-2.96 0 0 .95-.3 3.08 1.15a10.66 10.66 0 0 1 5.62 0c2.13-1.45 3.08-1.15 3.08-1.15.62 1.54.23 2.68.11 2.96.73.78 1.17 1.78 1.17 3.01 0 4.31-2.64 5.26-5.16 5.54.41.35.77 1.03.77 2.09v3.11c0 .3.2.65.78.54A11.2 11.2 0 0 0 12 1.1Z"/></svg>';
  const action='<a class="guide" id="guide" aria-label="Documentation" title="Documentation" ';
  if (model.local) {
    const data='data:text/markdown;charset=utf-8;base64,'+Buffer.from(md,'utf8').toString('base64');
    const download='href="'+data+'" download="'+guide+'.md"';
    return {
      help:'<link rel="help" title="'+file+'" type="text/markdown" href="'+data+'">',
      link:action+'data-guide="'+file+'" href="#study">'+icon+'</a>',
      dialog:'<dialog id="study" aria-labelledby="lesson-title">'+
        '<form method="dialog"><h2 id="lesson-title">'+title+'</h2><button autofocus>Close</button></form>'+
        '<section>'+walkthrough(md)+'</section><footer><a '+download+'>Download full guide ↓</a></footer></dialog>'
    };
  }
  const github = 'https://github.com/Acstc9/3d-silicon/blob/main/'+file;
  const plain = 'https://raw.githubusercontent.com/Acstc9/3d-silicon/main/'+file;
  const help = '<link rel="help" type="text/markdown" href="'+plain+'">';
  const link = action+'href="'+github+'" target="_blank" rel="noopener noreferrer">'+icon+'</a>';
  const dialog = '<dialog id="study" aria-labelledby="lesson-title">'+
    '<form method="dialog"><h2 id="lesson-title">'+title+'</h2><button autofocus>Close</button></form>'+
    '<section>'+walkthrough(md)+'</section>'+
    '<footer><a href="'+github+'" target="_blank" rel="noopener noreferrer">Full guide on GitHub ↗</a>'+
    '<a class="plain" href="'+plain+'" target="_blank" rel="noopener noreferrer">Markdown ↗</a></footer></dialog>';
  return {help,link,dialog};
}
module.exports={guideMarkup,walkthrough};
