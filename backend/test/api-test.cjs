const http = require('node:http');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const core = require('../core.js');
const catalog = require('../../database/catalogo.json');
const server = require('../server.cjs');

function createMockPool() {
  const centralState = core.seed(catalog);
  const northState = core.seed(catalog);
  for (const l of northState.lots) l.qty = Math.max(1, Math.round(l.qty * 0.7));

  const dbState = {
    companies: [{ id: 'fft-demo', name: 'Farmacia' }],
    branches: [
      { id: 'central', company_id: 'fft-demo', name: 'Sucursal Central', city: 'Yacuiba', revision: 0, state: centralState, seq: 0, relational_migrated: false },
      { id: 'norte', company_id: 'fft-demo', name: 'Sucursal Norte', city: 'Tarija', revision: 0, state: northState, seq: 0, relational_migrated: false }
    ],
    users: [
      { id: 'usr-admin', company_id: 'fft-demo', branch_id: null, username: 'admin', name: 'Administrador de empresa', role: 'admin_empresa', password_hash: server.hashPassword('admin123'), active: true },
      { id: 'usr-cajero', company_id: 'fft-demo', branch_id: 'central', username: 'cajero', name: 'Cajero de mostrador', role: 'cajero', password_hash: server.hashPassword('cajero123'), active: true }
    ],
    sessions: [],
    requests: [],
    assets: []
  };

  async function query(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();
    if (q === 'SELECT 1') return { rowCount: 1, rows: [{ '?column?': 1 }] };
    if (q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK') return { rowCount: 0, rows: [] };
    if (q.startsWith('SELECT id, name, city FROM branches WHERE company_id=$1')) {
      const rows = dbState.branches.filter(b => b.company_id === params[0]).map(({ id, name, city }) => ({ id, name, city }));
      return { rowCount: rows.length, rows };
    }
    if (q.startsWith('SELECT id, name, city, state, relational_migrated FROM branches WHERE company_id=$1')) {
      const rows = dbState.branches.filter(b => b.company_id === params[0]);
      return { rowCount: rows.length, rows };
    }
    if (q.startsWith('SELECT id, username, name, role, branch_id, active FROM users WHERE company_id=$1')) {
      const rows = dbState.users.filter(u => u.company_id === params[0]);
      return { rowCount: rows.length, rows };
    }
    if (q.startsWith('SELECT b.*, c.name AS company_name FROM branches b JOIN companies c ON c.id=b.company_id WHERE b.id=$1')) {
      const b = dbState.branches.find(x => x.id === params[0]);
      if (!b) return { rowCount: 0, rows: [] };
      const c = dbState.companies.find(x => x.id === b.company_id);
      return { rowCount: 1, rows: [{ ...b, company_name: c.name }] };
    }
    if (q.startsWith('SELECT s.token_hash, s.branch_id AS active_branch_id')) {
      const s = dbState.sessions.find(x => x.token_hash === params[0] && x.expires_at > new Date());
      if (!s) return { rowCount: 0, rows: [] };
      const u = dbState.users.find(x => x.id === s.user_id && x.active);
      if (!u) return { rowCount: 0, rows: [] };
      const c = dbState.companies.find(x => x.id === u.company_id);
      return { rowCount: 1, rows: [{ token_hash: s.token_hash, active_branch_id: s.branch_id, ...u, company_name: c.name }] };
    }
    if (q.startsWith('SELECT * FROM users WHERE lower(username)=$1')) {
      const rows = dbState.users.filter(u => u.username.toLowerCase() === params[0] && u.active);
      return { rowCount: rows.length, rows };
    }
    if (q.startsWith('SELECT id FROM branches WHERE company_id=$1 ORDER BY id LIMIT 1')) {
      const rows = dbState.branches.filter(b => b.company_id === params[0]).slice(0, 1).map(b => ({ id: b.id }));
      return { rowCount: rows.length, rows };
    }
    if (q.startsWith('SELECT id FROM branches WHERE id=$1 AND company_id=$2')) {
      const rows = dbState.branches.filter(b => b.id === params[0] && b.company_id === params[1]).map(b => ({ id: b.id }));
      return { rowCount: rows.length, rows };
    }
    if (q.startsWith('INSERT INTO sessions')) {
      dbState.sessions.push({ token_hash: params[0], user_id: params[1], branch_id: params[2], expires_at: params[3] });
      return { rowCount: 1, rows: [] };
    }
    if (q.startsWith('DELETE FROM sessions WHERE token_hash=$1')) {
      dbState.sessions = dbState.sessions.filter(s => s.token_hash !== params[0]);
      return { rowCount: 1, rows: [] };
    }
    if (q.startsWith('UPDATE sessions SET branch_id=$1 WHERE token_hash=$2')) {
      const s = dbState.sessions.find(x => x.token_hash === params[1]);
      if (s) s.branch_id = params[0];
      return { rowCount: 1, rows: [] };
    }
    if (q.startsWith('SELECT fingerprint,result FROM requests WHERE branch_id=$1 AND id=$2')) {
      const rows = dbState.requests.filter(r => r.branch_id === params[0] && r.id === params[1]);
      return { rowCount: rows.length, rows };
    }
    if (q.startsWith('UPDATE branches SET state=$2,revision=revision+1 WHERE id=$1')) {
      const b = dbState.branches.find(x => x.id === params[0]);
      if (b) { b.state = params[1]; b.revision += 1; }
      return { rowCount: 1, rows: [] };
    }
    if (q.startsWith('INSERT INTO requests')) {
      dbState.requests.push({ branch_id: params[0], id: params[1], fingerprint: params[2], result: params[3] });
      return { rowCount: 1, rows: [] };
    }
    throw new Error('Unhandled mock SQL: ' + q);
  }

  return {
    query,
    connect: async () => ({ query, release: () => {} })
  };
}

async function run() {
  const mockPool = createMockPool();
  server.setPool(mockPool);
  const httpServer = http.createServer((req, res) => server.request(req, res).catch(err => {
    res.writeHead(err.status || 500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err.message }));
  }));
  await new Promise(resolve => httpServer.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${httpServer.address().port}`;

  try {
    // 1. Health & public catalog
    let res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    res = await fetch(`${base}/api/catalog`);
    assert.equal(res.status, 200);
    const cat = await res.json();
    assert.equal(cat.products.length, 56);
    assert.equal(cat.branches.length, 2);

    // 2. Unauthenticated protection
    res = await fetch(`${base}/api/state`);
    assert.equal(res.status, 401);
    res = await fetch(`${base}/api/network`);
    assert.equal(res.status, 401);

    // 3. Login failure & cajero login
    res = await fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'cajero', password: 'wrong' })
    });
    assert.equal(res.status, 401);

    res = await fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'cajero', password: 'cajero123' })
    });
    assert.equal(res.status, 200);
    const cajeroCookie = res.headers.get('set-cookie').split(';')[0];

    // 4. RBAC: cajero blocked from commerce, allowed for sale
    res = await fetch(`${base}/api/actions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cajeroCookie },
      body: JSON.stringify({ operation: 'commerce', input: {}, id: randomUUID() })
    });
    assert.equal(res.status, 403);

    const opId = randomUUID();
    const saleBody = { operation: 'sale', input: { items: [{ id: 'FA-001', qty: 1 }], customer: 'Consumidor final' }, id: opId };
    res = await fetch(`${base}/api/actions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cajeroCookie },
      body: JSON.stringify(saleBody)
    });
    assert.equal(res.status, 200);
    const sale1 = await res.json();
    assert.equal(sale1.revision, 1);

    // 5. Idempotency: same ID + same payload -> 200 without incrementing revision; same ID + diff payload -> 409
    res = await fetch(`${base}/api/actions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cajeroCookie },
      body: JSON.stringify(saleBody)
    });
    assert.equal(res.status, 200);
    const saleReplay = await res.json();
    assert.equal(saleReplay.revision, 1);

    res = await fetch(`${base}/api/actions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cajeroCookie },
      body: JSON.stringify({ ...saleBody, input: { items: [{ id: 'FA-002', qty: 1 }], customer: 'Consumidor final' } })
    });
    assert.equal(res.status, 409);

    // 6. Admin login, switch-branch, and /api/network
    res = await fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    assert.equal(res.status, 200);
    const adminCookie = res.headers.get('set-cookie').split(';')[0];

    res = await fetch(`${base}/api/actions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ operation: 'switch-branch', input: { branchId: 'norte' }, id: randomUUID() })
    });
    assert.equal(res.status, 200);
    const switched = await res.json();
    assert.equal(switched.branch.id, 'norte');

    res = await fetch(`${base}/api/network`, { headers: { Cookie: adminCookie } });
    assert.equal(res.status, 200);
    const net = await res.json();
    assert.equal(net.branches.length, 2);
    assert(net.items.length > 0);

    // 7. Image magic-bytes rejection
    res = await fetch(`${base}/api/actions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        operation: 'edit',
        input: { id: 'FA-001', name: 'Test', price: 1000, offer: 0, min: 5, image: 'data:image/png;base64,bm90YXBuZw==' },
        id: randomUUID()
      })
    });
    assert.equal(res.status, 400);

    // 8. Public checkout: coupon calculation, consult rejection, tampered price rejection
    const p1 = cat.products.find(p => p.id === 'FA-002');
    res = await fetch(`${base}/api/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: { items: [{ id: p1.id, qty: 1, price: p1.price }], coupon: 'FARMACIA10', mode: 'pickup' }, id: randomUUID() })
    });
    assert.equal(res.status, 200);
    const checkoutRes = await res.json();
    assert.equal(checkoutRes.sale.discount, Math.round(p1.price * 0.1));

    res = await fetch(`${base}/api/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: { items: [{ id: p1.id, qty: 1, price: 1 }], mode: 'pickup' }, id: randomUUID() })
    });
    assert.equal(res.status, 409);

    console.log('OK: pruebas HTTP de API (auth, RBAC, idempotencia, multisucursal, network, imágenes y checkout).');
  } finally {
    httpServer.close();
  }
}

run().catch(err => { console.error(err); process.exit(1); });
