const assert = require('node:assert/strict');
const A = require('../core.js');
const catalog = require('../../database/catalogo.json');

let s = A.seed(catalog);
const p = s.products.find(p => !p.consult && p.price && A.stock(s, p.id, true) > 1);
const id = p.id;
const original = A.stock(s, id);
assert.equal(A.code(s, p.barcode).id, id);

let input = { id, qty: 7, cost: 125, lot: 'TEST', expiry: A.date(5), supplier: s.suppliers[0] };
let d = A.purchase(s, input);
assert.equal(A.stock(d, id), original + 7);
assert.equal(A.stock(s, id), original);
assert.equal(d.moves[0].delta, 7);
assert.equal(d.purchases[0].total, 875);
assert.throws(() => A.purchase(d, { ...input, expiry: A.date(-1) }));
assert.throws(() => A.purchase(d, { ...input, cost: 999 }));

let e = A.sale(d, [{ id, qty: 2 }]);
assert.equal(A.stock(e, id), original + 5);
assert.equal(e.lots.find(l => l.lot === 'TEST').qty, 5);
assert.equal(e.sales[0].total, A.price(p) * 2);
assert.throws(() => A.sale(e, [{ id, qty: 9999 }]));
assert.throws(() => A.sale(e, [{ id, qty: -1 }]));
assert.equal(A.stock(d, id), original + 7);

let a = A.adjust(e, { id, lot: 'TEST', qty: 2, reason: 'Prueba' });
assert.equal(A.stock(a, id), original + 3);
assert.throws(() => A.adjust(a, { id, lot: 'TEST', qty: 999, reason: 'Prueba' }));

let o = A.edit(a, { id, name: 'Prueba', price: 1000, offer: 800, min: 5 });
assert.equal(A.price(A.product(o, id)), 800);
assert.throws(() => A.edit(o, { id, name: 'Prueba', price: 1000, offer: 1000, min: 5 }));

let rx = o.rx[0];
assert.throws(() => A.sale(o, [{ id: rx.product, qty: 1 }]));
let r = A.validateRx(o, rx.id);
assert.equal(r.rx[0].status, 'validada');
assert.throws(() => A.validateRx(r, rx.id));

let expired = s.lots.find(l => l.expiry < A.date());
assert(expired);
assert(A.stock(s, expired.id, true) < A.stock(s, expired.id));

// Alta de producto nuevo
let c = A.create(r, {
  name: 'Crema hidratante demo',
  category: 'dermo',
  brand: 'Marca Prueba',
  format: '100 ml',
  price: 5500,
  offer: 4900,
  min: 4,
  consult: false
});
const created = c.products[c.products.length - 1];
assert.equal(created.id, 'FA-057');
assert.equal(created.barcode, 'DEMO00057');
assert.equal(A.stock(c, created.id), 0);
assert.throws(() => A.create(c, { name: 'X', category: 'invalida', price: 100 }));
assert.throws(() => A.create(c, { name: 'Duplicado', category: 'dermo', barcode: 'DEMO00057', price: 100 }));
assert.throws(() => A.create(c, { name: 'Mala oferta', category: 'dermo', price: 100, offer: 100 }));

// Compra multilínea
const second = c.products.find(x => !x.consult && x.id !== id && x.id !== created.id);
const secondBefore = A.stock(c, second.id);
let m = A.purchase(c, {
  supplier: c.suppliers[1],
  invoice: 'FAC-2026-99',
  items: [
    { id: created.id, lot: 'NEW-1', expiry: A.date(90), qty: 5, cost: 3000 },
    { id: second.id, lot: 'ML-2', expiry: A.date(120), qty: 3, cost: 1000 }
  ]
});
assert.equal(A.stock(m, created.id), 5);
assert.equal(A.stock(m, second.id), secondBefore + 3);
assert.equal(m.purchases[0].invoice, 'FAC-2026-99');
assert.equal(m.purchases[0].items.length, 2);
assert.equal(m.purchases[0].qty, 8);
assert.equal(m.purchases[0].total, 18000);
assert.equal(m.moves[0].ref, m.moves[1].ref);
assert.throws(() => A.purchase(m, { supplier: c.suppliers[0], items: [] }));

// Venta del producto recién creado
let soldCreated = A.sale(m, [{ id: created.id, qty: 2 }]);
assert.equal(A.stock(soldCreated, created.id), 3);

// Vigencia de ofertas
let futureOffer = A.edit(soldCreated, { id, name: 'Prueba', price: 1000, offer: 750, offerFrom: A.date(2), offerTo: A.date(5), min: 5 });
assert.equal(A.offerActive(A.product(futureOffer, id)), false);
assert.equal(A.price(A.product(futureOffer, id)), 1000);

let expiredOffer = A.edit(futureOffer, { id, name: 'Prueba', price: 1000, offer: 750, offerFrom: A.date(-5), offerTo: A.date(-1), min: 5 });
assert.equal(A.offerActive(A.product(expiredOffer, id)), false);
assert.equal(A.price(A.product(expiredOffer, id)), 1000);

let activeOffer = A.edit(expiredOffer, { id, name: 'Prueba', price: 1000, offer: 750, offerFrom: A.date(-1), offerTo: A.date(3), min: 5 });
assert.equal(A.offerActive(A.product(activeOffer, id)), true);
assert.equal(A.price(A.product(activeOffer, id)), 750);
assert.throws(() => A.edit(activeOffer, { id, name: 'Prueba', price: 1000, offer: 750, offerFrom: A.date(5), offerTo: A.date(1), min: 5 }));

// Clientes
let withCust = A.customer(activeOffer, { name: 'Clínica Demo Sur', doc: '1234567019', phone: '70012345' });
assert(withCust.customers.includes('Clínica Demo Sur'));
assert.equal(withCust.customerProfiles['Clínica Demo Sur'].doc, '1234567019');
assert.throws(() => A.customer(withCust, { name: 'clínica demo sur' }));
let custSale = A.sale(withCust, [{ id, qty: 1 }], { customer: 'Clínica Demo Sur' });
assert.equal(custSale.sales[0].customer, 'Clínica Demo Sur');

// Importación de registro anterior
let restored = A.restore(s, JSON.parse(JSON.stringify(custSale)));
assert.equal(restored.products.length, custSale.products.length);
assert.equal(restored.sales[0].customer, 'Clínica Demo Sur');
assert.throws(() => A.restore(s, { version: 1 }));
assert.throws(() => A.restore(s, { version: 2, products: [] }));

for (let x of custSale.products) {
  assert.equal(A.stock(custSale, x.id), custSale.moves.filter(mv => mv.product === x.id).reduce((t, mv) => t + mv.delta, 0));
}

// Autenticación y permisos por rol
const server = require('../server.cjs');
const hashed = server.hashPassword('clave-segura-123');
assert.equal(server.verifyPassword('clave-segura-123', hashed), true);
assert.equal(server.verifyPassword('otra-clave', hashed), false);
assert.equal(server.canPerform('cajero', 'sale'), true);
assert.equal(server.canPerform('cajero', 'commerce'), false);
assert.equal(server.canPerform('encargado', 'purchase'), true);
assert.equal(server.canPerform('encargado', 'create-branch'), false);
assert.equal(server.canPerform('admin_empresa', 'create-branch'), true);
assert.equal(server.canPerform('admin_empresa', 'create-user'), true);

console.log('OK: compras simples y multilínea, alta de productos, vigencias, clientes, importación, auth/roles, lotes, FEFO, saldos, ventas, bajas, recetas demo y vencimientos.');
