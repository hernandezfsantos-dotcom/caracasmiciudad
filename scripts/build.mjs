import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const assets = {};
function include(url, path) {
  assets[url] = readFileSync(path).toString('base64');
}

function includeDirectory(path, url) {
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const source = path + '/' + entry.name;
    const target = url + '/' + entry.name;
    if (entry.isDirectory()) includeDirectory(source, target);
    if (entry.isFile()) include(target, source);
  }
}

includeDirectory('web', '');
include('/index.html', 'index.html');
include('/demo.html', 'demo.html');
includeDirectory('assets', '/assets');

mkdirSync('dist/server', { recursive: true });
writeFileSync('dist/server/index.js', 'const assets=' + JSON.stringify(assets) + ';\n' + readFileSync('worker/index.js', 'utf8'));
