const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const pub = path.join(__dirname, '..', 'public');
const html = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(pub, 'sw.js'), 'utf8');
const version = sw.match(/const VERSION = '(\d+)'/)[1];

test('index.html and the service worker use the same asset version', () => {
  const used = [...html.matchAll(/(?:src|href)="\/(?:js|css)\/[^"?]+(?:\?v=(\d+))?"/g)].map(m => m[1]);
  assert.ok(used.length > 5);
  assert.deepEqual([...new Set(used)], [version]);
});

test('every script the page loads exists and is available offline', () => {
  const page = [...html.matchAll(/src="\/js\/([\w-]+)\.js/g)].map(m => m[1]);
  const cached = [...sw.match(/const SCRIPTS = \[([^\]]*)\]/)[1].matchAll(/'([\w-]+)'/g)].map(m => m[1]);
  assert.deepEqual([...page].sort(), [...cached].sort());
  page.forEach(name => assert.ok(fs.existsSync(path.join(pub, 'js', name + '.js')), name));
});
