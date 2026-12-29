'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

/**
 * Loads index.html and virtually inlines linked css/*.css and js/*.js bundles
 * in exact tag order so contract tests keep passing cleanly without monolith bloat.
 */
function loadAppHtml(rootDir) {
  const base = rootDir || ROOT;
  let html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  const cssRe = /<link\s+rel="stylesheet"\s+href="(css\/[^"?]+)(?:\?[^"]*)?"\s*>/g;
  const cssParts = [];
  html = html.replace(cssRe, (_m, rel) => {
    const fp = path.join(base, rel);
    if (fs.existsSync(fp)) cssParts.push(fs.readFileSync(fp, 'utf8'));
    return '';
  });
  if (cssParts.length) {
    html = html.replace('</head>', '<style>\n' + cssParts.join('\n') + '\n</style>\n</head>');
  }
  const jsRe = /<script\s+src="(js\/[^"?]+)(?:\?[^"]*)?"\s*><\/script>/g;
  html = html.replace(jsRe, (_m, rel) => {
    const fp = path.join(base, rel);
    if (fs.existsSync(fp)) return '<script>\n' + fs.readFileSync(fp, 'utf8') + '\n</script>';
    return _m;
  });
  return html;
}

module.exports = { ROOT, loadAppHtml };
