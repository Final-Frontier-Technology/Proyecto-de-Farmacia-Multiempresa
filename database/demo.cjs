const core = require('../backend/core.js');
const catalog = require('./catalogo.json');

function demo() {
  let state = core.seed(catalog);
  state.customers = ['Consumidor final', 'Cliente genérico', 'Cliente demo 018', 'Cliente demo 024', 'Cliente demo 036'];
  const moment = (day, hour) => {
    const local = core.date(day) + 'T' + String(hour).padStart(2, '0') + ':00:00-04:00';
    return new Date(Math.min(Date.now(), Date.parse(local))).toISOString();
  };
  state.moves.forEach(move => { move.at = moment(-20, 12); });
  const stamp = (entries, day, hour) => {
    const entry = entries[0];
    entry.at = moment(day, hour);
    state.moves.filter(move => move.ref === entry.ref).forEach(move => { move.at = entry.at; });
  };

  const supplies = ['FA-001', 'FA-002', 'FA-003', 'FA-004', 'FA-005', 'FA-006', 'FA-008', 'FA-017', 'FA-025', 'FA-026', 'FA-032', 'FA-047'];
  for (const [i, id] of supplies.entries()) {
    const product = core.product(state, id);
    state = core.purchase(state, {
      id, qty: 18 + i * 2, lot: 'REC-' + id.slice(3),
      cost: Math.round(product.price * .57), expiry: core.date(110 + i * 4),
      supplier: state.suppliers[i % state.suppliers.length]
    });
    stamp(state.purchases, -16 + i, 13);
  }
  for (const [day, orders] of [3, 5, 4, 7, 4, 7, 6].entries()) {
    for (let i = 0; i < orders; i++) {
      const id = supplies[(day * 3 + i * 5) % supplies.length];
      const alternatives = supplies.filter(item => item !== id && core.stock(state, item, true) > 2);
      const other = alternatives[(day + i) % alternatives.length];
      state = core.sale(state, [{id, qty: 1 + i % 2}, {id: other, qty: 1}], {
        channel: i % 3 === 0 ? 'web' : 'pos', customer: state.customers[(i + day) % state.customers.length]
      });
      stamp(state.sales, day - 6, 13 + i);
    }
  }
  const product = core.product(state, 'FA-004');
  const lot = state.lots.find(item => item.id === product.id && item.qty > 2);
  state = core.adjust(state, { id: product.id, lot: lot.lot, qty: 1, reason: 'Envase dañado (demo)' });
  state.moves[0].at = moment(0, 19);
  state.rx.push(
    { id: 'RX-DEMO-002', product: 'FA-010', qty: 1, status: 'validada', origin: 'Centro de salud ficticio' },
    { id: 'RX-DEMO-003', product: 'FA-012', qty: 2, status: 'validada', origin: 'Hospital ficticio de demostración' }
  );
  state = core.sale(state, [{ id: 'FA-012', qty: 2 }], { rx: 'RX-DEMO-003', customer: state.customers[2] });
  stamp(state.sales, 0, 20);
  return state;
}

module.exports = demo;
