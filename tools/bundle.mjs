// Inlines site/data.js and site/app.js into one self-contained offline file: Find_Nemo.html
// It shows the built-in data only (no server). Usage, from the find_nemo folder: node tools/bundle.mjs
import fs from 'node:fs';
const html = fs.readFileSync('site/index.html', 'utf8');
const inline = (file) => `<script>\n${fs.readFileSync(file, 'utf8').replace(/<\/(script)/gi, '<\\/$1')}\n</script>`;
// the installable-app files only work when served over http, so the offline file leaves them out
const out = html.replace(/<link rel="(manifest|apple-touch-icon)"[^>]*>\n?/g, '').replace('<script src="data.js"></script>', () => inline('site/data.js')).replace('<script src="match.js"></script>', () => inline('site/match.js')).replace('<script src="cv.js"></script>', () => inline('site/cv.js')).replace('<script src="app.js"></script>', () => inline('site/app.js'));
if (/src="(data|match|cv|app)\.js"/.test(out)) throw new Error('script tags not found');
fs.writeFileSync('Find_Nemo.html', out);
console.log('wrote Find_Nemo.html', (out.length / 1024).toFixed(0) + ' KB');
