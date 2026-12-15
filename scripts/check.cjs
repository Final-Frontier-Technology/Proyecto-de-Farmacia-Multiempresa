const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const cp = require('node:child_process');

const root = path.resolve(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'database/catalogo.json'), 'utf8'));
assert.equal(new Set(data.map(p => p.id)).size, data.length);
const cats = new Set(['medicamentos', 'dermo', 'higiene', 'bebe', 'vitaminas', 'botiquin', 'equipos', 'bienestar']);
for (const p of data) {
  assert(cats.has(p.category));
  assert(Number.isSafeInteger(p.price) && p.price >= 0);
  assert(Number.isSafeInteger(p.stock) && p.stock >= 0);
  assert(Number.isSafeInteger(p.old) && p.old >= 0);
  assert(p.old === 0 || p.old > p.price);
  assert(fs.existsSync(path.join(root, 'frontend', p.image)));
  if (['medicamentos', 'vitaminas'].includes(p.category)) assert(p.consult);
  if (p.priceType === 'referencia') assert(p.source);
  if (p.priceType === 'consulta') assert(p.consult && p.price === 0);
}

const scripts = [
  'backend/core.js',
  'backend/server.cjs',
  'backend/test/core-test.cjs',
  'backend/test/api-test.cjs',
  'database/demo.cjs',
  'frontend/dev-server.cjs',
  'frontend/js/app.js',
  'frontend/js/admin.js',
  'frontend/js/commerce.js',
  'frontend/js/commerce-editor.js',
  'frontend/js/data.js'
];
for (const file of scripts) {
  cp.execFileSync(process.execPath, ['--check', path.join(root, file)]);
}

const core = require('../backend/core.js');
const demo = require('../database/demo.cjs')();
assert.equal(demo.products.length, data.length);
assert(demo.purchases.length > 0 && demo.sales.length > 0);
for (const product of demo.products) {
  const kardexBalance = demo.moves.filter(m => m.product === product.id).reduce((total, m) => total + m.delta, 0);
  assert.equal(core.stock(demo, product.id), kardexBalance);
}

console.log(`OK: ${data.length} productos únicos, ${cats.size} categorías, imágenes locales, seed demo reconciliado y sintaxis de ${scripts.length} scripts JS.`);
