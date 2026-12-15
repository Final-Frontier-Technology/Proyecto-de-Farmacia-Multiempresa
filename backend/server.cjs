const http = require('node:http');
const { createHash, randomBytes, scryptSync, timingSafeEqual } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const core = require('./core.js');
const catalogData = require('../database/catalogo.json');
const demo = require('../database/demo.cjs');

let pool;
const defaultBranch = process.env.FARMACIA_BRANCH || 'central';
const uploads = process.env.FARMACIA_UPLOAD_DIR || path.resolve('uploads');
const company = 'fft-demo';
const destinations = new Set(['all','offers','solar','medicamentos','dermo','higiene','bebe','vitaminas','botiquin','equipos','bienestar']);
const categories = [...new Set(catalogData.map(product => product.category))];
if (!/^[a-z0-9_-]{1,30}$/.test(defaultBranch)) throw Error('Sucursal inválida');

const SESSION_COOKIE = 'farmacia_session';
const SESSION_DAYS = 7;
const ROLE_PERMISSIONS = {
  cajero: new Set(['sale', 'customer']),
  encargado: new Set(['purchase', 'adjust', 'validate-rx', 'edit', 'create-product', 'supplier', 'customer', 'sale']),
  admin_empresa: new Set(['purchase', 'adjust', 'validate-rx', 'edit', 'create-product', 'supplier', 'customer', 'sale', 'commerce', 'import-state', 'create-branch', 'switch-branch', 'create-user'])
};
const canPerform = (role, operation) => Boolean(ROLE_PERMISSIONS[role]?.has(operation));

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const hashToken = token => createHash('sha256').update(token).digest('hex');

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function cookieHeader(token, maxAge) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

const validCoupons = new Set(['FARMACIA10', 'AURORA10']);
const isValidCoupon = code => typeof code === 'string' && validCoupons.has(code.trim().toUpperCase());

function originHost(value) {
  try { return new URL(value).host; } catch { return ''; }
}

function problem(status, message) {
  throw Object.assign(new Error(message), { status });
}



async function writeBranchRelational(db, branchId, state) {
  await db.query('DELETE FROM products WHERE branch_id=$1', [branchId]);
  await db.query('DELETE FROM kardex_moves WHERE branch_id=$1', [branchId]);
  await db.query('DELETE FROM purchases WHERE branch_id=$1', [branchId]);
  await db.query('DELETE FROM sales WHERE branch_id=$1', [branchId]);
  await db.query('DELETE FROM suppliers WHERE branch_id=$1', [branchId]);
  await db.query('DELETE FROM customers WHERE branch_id=$1', [branchId]);
  await db.query('DELETE FROM rx_requests WHERE branch_id=$1', [branchId]);
  await db.query('DELETE FROM branch_settings WHERE branch_id=$1', [branchId]);

  for (let i = 0; i < (state.products || []).length; i++) {
    const p = state.products[i];
    await db.query(
      `INSERT INTO products (branch_id,id,position,category,name,brand,format,barcode,price,old,offer,offer_from,offer_to,min_stock,consult,price_type,image,source)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [branchId, p.id, i, p.category, p.name, p.brand, p.format, p.barcode || '', p.price || 0, p.old || 0, p.offer || 0,
        p.offerFrom || '', p.offerTo || '', p.min ?? 5, Boolean(p.consult), p.priceType || 'simulado', p.image || '', p.source || '']
    );
  }
  for (const l of state.lots || []) {
    await db.query(
      'INSERT INTO lots (branch_id,product_id,lot,expiry,qty,cost) VALUES ($1,$2,$3,$4,$5,$6)',
      [branchId, l.id, l.lot, l.expiry, l.qty, l.cost]
    );
  }
  for (const m of state.moves || []) {
    await db.query(
      'INSERT INTO kardex_moves (branch_id,id,at,product_id,lot,type,delta,ref,cost,balance) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [branchId, m.id, m.at, m.product, m.lot, m.type, m.delta, m.ref, m.cost, m.balance]
    );
  }
  for (const pur of state.purchases || []) {
    await db.query(
      'INSERT INTO purchases (branch_id,ref,at,supplier,invoice,qty,total) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [branchId, pur.ref, pur.at, pur.supplier, pur.invoice || '', pur.qty, pur.total]
    );
    const lines = Array.isArray(pur.items) ? pur.items : [{ id: pur.id, name: pur.name || '', lot: pur.lot, expiry: pur.expiry, qty: pur.qty, cost: pur.cost, total: pur.total }];
    for (const line of lines) {
      await db.query(
        'INSERT INTO purchase_items (branch_id,purchase_ref,product_id,product_name,lot,expiry,qty,cost,total) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [branchId, pur.ref, line.id, line.name || '', line.lot, line.expiry, line.qty, line.cost, line.total]
      );
    }
  }
  for (const s of state.sales || []) {
    await db.query(
      'INSERT INTO sales (branch_id,ref,at,channel,customer,subtotal,discount,shipping,total) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [branchId, s.ref, s.at, s.channel, s.customer, s.subtotal, s.discount, s.shipping, s.total]
    );
    for (const item of s.items || []) {
      await db.query(
        'INSERT INTO sale_items (branch_id,sale_ref,product_id,product_name,qty,price) VALUES ($1,$2,$3,$4,$5,$6)',
        [branchId, s.ref, item.id, item.name, item.qty, item.price]
      );
    }
  }
  for (const sup of state.suppliers || []) {
    await db.query('INSERT INTO suppliers (branch_id,name) VALUES ($1,$2) ON CONFLICT DO NOTHING', [branchId, sup]);
  }
  const custList = Array.isArray(state.customers) && state.customers.length ? state.customers : ['Consumidor final', 'Cliente genérico'];
  const profiles = state.customerProfiles || {};
  for (const cust of custList) {
    const prof = profiles[cust] || {};
    await db.query('INSERT INTO customers (branch_id,name,doc,phone) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [branchId, cust, prof.doc || '', prof.phone || '']);
  }
  for (const r of state.rx || []) {
    await db.query('INSERT INTO rx_requests (branch_id,id,product_id,qty,status,origin) VALUES ($1,$2,$3,$4,$5,$6)', [branchId, r.id, r.product, r.qty, r.status, r.origin]);
  }
  await db.query('INSERT INTO branch_settings (branch_id,content) VALUES ($1,$2)', [branchId, state.content || {}]);
  await db.query('UPDATE branches SET seq=$2, relational_migrated=true WHERE id=$1', [branchId, state.seq || 0]);
}

async function readBranchRelational(db, branchId, seq) {
  const [prods, lotsRes, movesRes, purRes, purItemsRes, salesRes, saleItemsRes, supRes, custRes, rxRes, setRes] = await Promise.all([
    db.query('SELECT * FROM products WHERE branch_id=$1 ORDER BY position, id', [branchId]),
    db.query('SELECT product_id AS id, lot, expiry, qty, cost FROM lots WHERE branch_id=$1', [branchId]),
    db.query('SELECT id, at, product_id AS product, lot, type, delta, ref, cost, balance FROM kardex_moves WHERE branch_id=$1 ORDER BY id DESC', [branchId]),
    db.query('SELECT ref, at, supplier, invoice, qty, total FROM purchases WHERE branch_id=$1 ORDER BY at DESC, ref DESC', [branchId]),
    db.query('SELECT purchase_ref, product_id AS id, product_name AS name, lot, expiry, qty, cost, total FROM purchase_items WHERE branch_id=$1 ORDER BY id', [branchId]),
    db.query('SELECT ref, at, channel, customer, subtotal, discount, shipping, total FROM sales WHERE branch_id=$1 ORDER BY at DESC, ref DESC', [branchId]),
    db.query('SELECT sale_ref, product_id AS id, product_name AS name, qty, price FROM sale_items WHERE branch_id=$1 ORDER BY id', [branchId]),
    db.query('SELECT name FROM suppliers WHERE branch_id=$1 ORDER BY name', [branchId]),
    db.query('SELECT name, doc, phone FROM customers WHERE branch_id=$1', [branchId]),
    db.query('SELECT id, product_id AS product, qty, status, origin FROM rx_requests WHERE branch_id=$1 ORDER BY id', [branchId]),
    db.query('SELECT content FROM branch_settings WHERE branch_id=$1', [branchId])
  ]);
  const purItemsMap = new Map();
  for (const item of purItemsRes.rows) {
    if (!purItemsMap.has(item.purchase_ref)) purItemsMap.set(item.purchase_ref, []);
    purItemsMap.get(item.purchase_ref).push({ id: item.id, name: item.name, lot: item.lot, expiry: item.expiry, qty: item.qty, cost: item.cost, total: item.total });
  }
  const saleItemsMap = new Map();
  for (const item of saleItemsRes.rows) {
    if (!saleItemsMap.has(item.sale_ref)) saleItemsMap.set(item.sale_ref, []);
    saleItemsMap.get(item.sale_ref).push({ id: item.id, name: item.name, qty: item.qty, price: item.price });
  }
  const customerProfiles = {};
  for (const c of custRes.rows) {
    if (c.doc || c.phone) customerProfiles[c.name] = { doc: c.doc, phone: c.phone };
  }
  return {
    version: 2,
    seq,
    products: prods.rows.map(r => ({
      id: r.id, category: r.category, name: r.name, brand: r.brand, format: r.format, barcode: r.barcode,
      price: r.price, old: r.old, offer: r.offer, offerFrom: r.offer_from, offerTo: r.offer_to,
      min: r.min_stock, consult: r.consult, priceType: r.price_type, image: r.image,
      ...(r.source ? { source: r.source } : {})
    })),
    lots: lotsRes.rows,
    moves: movesRes.rows.map(m => ({ ...m, at: new Date(m.at).toISOString() })),
    purchases: purRes.rows.map(p => {
      const items = purItemsMap.get(p.ref) || [];
      if (items.length === 1 && !p.invoice) {
        const [only] = items;
        return { ref: p.ref, at: new Date(p.at).toISOString(), supplier: p.supplier, id: only.id, lot: only.lot, qty: only.qty, cost: only.cost, total: p.total, expiry: only.expiry };
      }
      return { ref: p.ref, at: new Date(p.at).toISOString(), supplier: p.supplier, invoice: p.invoice, items, qty: p.qty, total: p.total };
    }),
    sales: salesRes.rows.map(s => ({
      ref: s.ref, at: new Date(s.at).toISOString(), channel: s.channel, customer: s.customer,
      items: saleItemsMap.get(s.ref) || [], subtotal: s.subtotal, discount: s.discount, shipping: s.shipping, total: s.total
    })),
    suppliers: supRes.rows.map(r => r.name),
    customers: custRes.rows.map(r => r.name),
    customerProfiles,
    content: setRes.rows[0]?.content || {},
    rx: rxRes.rows
  };
}

async function syncRelational(db, branchId, operation, prevState, nextState) {
  if (operation === 'import-state') return writeBranchRelational(db, branchId, nextState);
  if (operation === 'create-product') {
    const p = nextState.products[nextState.products.length - 1];
    await db.query(
      `INSERT INTO products (branch_id,id,position,category,name,brand,format,barcode,price,old,offer,offer_from,offer_to,min_stock,consult,price_type,image,source)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [branchId, p.id, nextState.products.length - 1, p.category, p.name, p.brand, p.format, p.barcode || '', p.price || 0, p.old || 0, p.offer || 0,
        p.offerFrom || '', p.offerTo || '', p.min ?? 5, Boolean(p.consult), p.priceType || 'simulado', p.image || '', p.source || '']
    );
    return;
  }
  if (operation === 'edit') {
    const changed = nextState.products.find((p, i) => JSON.stringify(p) !== JSON.stringify(prevState.products[i]));
    if (changed) {
      await db.query(
        'UPDATE products SET name=$3, price=$4, offer=$5, offer_from=$6, offer_to=$7, min_stock=$8, image=$9 WHERE branch_id=$1 AND id=$2',
        [branchId, changed.id, changed.name, changed.price, changed.offer, changed.offerFrom || '', changed.offerTo || '', changed.min, changed.image || '']
      );
    }
    return;
  }
  if (operation === 'supplier') {
    const name = nextState.suppliers[nextState.suppliers.length - 1];
    await db.query('INSERT INTO suppliers (branch_id,name) VALUES ($1,$2) ON CONFLICT DO NOTHING', [branchId, name]);
    return;
  }
  if (operation === 'customer') {
    const name = nextState.customers[nextState.customers.length - 1];
    const prof = (nextState.customerProfiles || {})[name] || {};
    await db.query('INSERT INTO customers (branch_id,name,doc,phone) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [branchId, name, prof.doc || '', prof.phone || '']);
    return;
  }
  if (operation === 'commerce') {
    await db.query(
      'INSERT INTO branch_settings (branch_id,content) VALUES ($1,$2) ON CONFLICT (branch_id) DO UPDATE SET content=EXCLUDED.content',
      [branchId, nextState.content]
    );
    return;
  }
  if (operation === 'validate-rx') {
    const rx = nextState.rx.find((r, i) => r.status !== prevState.rx[i]?.status);
    if (rx) await db.query('UPDATE rx_requests SET status=$3 WHERE branch_id=$1 AND id=$2', [branchId, rx.id, rx.status]);
    return;
  }
  if (['purchase', 'adjust', 'sale', 'checkout'].includes(operation)) {
    for (const l of nextState.lots) {
      await db.query(
        `INSERT INTO lots (branch_id,product_id,lot,expiry,qty,cost) VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (branch_id,product_id,lot) DO UPDATE SET qty=EXCLUDED.qty`,
        [branchId, l.id, l.lot, l.expiry, l.qty, l.cost]
      );
    }
    const newMoves = nextState.moves.filter(m => m.id > (prevState.seq || 0));
    for (const m of newMoves) {
      await db.query(
        'INSERT INTO kardex_moves (branch_id,id,at,product_id,lot,type,delta,ref,cost,balance) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        [branchId, m.id, m.at, m.product, m.lot, m.type, m.delta, m.ref, m.cost, m.balance]
      );
    }
    if (operation === 'purchase') {
      const pur = nextState.purchases[0];
      await db.query(
        'INSERT INTO purchases (branch_id,ref,at,supplier,invoice,qty,total) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [branchId, pur.ref, pur.at, pur.supplier, pur.invoice || '', pur.qty, pur.total]
      );
      const lines = Array.isArray(pur.items) ? pur.items : [{ id: pur.id, name: core.product(nextState, pur.id).name, lot: pur.lot, expiry: pur.expiry, qty: pur.qty, cost: pur.cost, total: pur.total }];
      for (const line of lines) {
        await db.query(
          'INSERT INTO purchase_items (branch_id,purchase_ref,product_id,product_name,lot,expiry,qty,cost,total) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [branchId, pur.ref, line.id, line.name || '', line.lot, line.expiry, line.qty, line.cost, line.total]
        );
      }
    }
    if (['sale', 'checkout'].includes(operation)) {
      const s = nextState.sales[0];
      await db.query(
        'INSERT INTO sales (branch_id,ref,at,channel,customer,subtotal,discount,shipping,total) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [branchId, s.ref, s.at, s.channel, s.customer, s.subtotal, s.discount, s.shipping, s.total]
      );
      for (const item of s.items) {
        await db.query(
          'INSERT INTO sale_items (branch_id,sale_ref,product_id,product_name,qty,price) VALUES ($1,$2,$3,$4,$5,$6)',
          [branchId, s.ref, item.id, item.name, item.qty, item.price]
        );
      }
      const usedRx = nextState.rx.find((r, i) => r.status === 'utilizada' && prevState.rx[i]?.status !== 'utilizada');
      if (usedRx) await db.query('UPDATE rx_requests SET status=$3 WHERE branch_id=$1 AND id=$2', [branchId, usedRx.id, 'utilizada']);
    }
    await db.query('UPDATE branches SET seq=$2 WHERE id=$1', [branchId, nextState.seq]);
  }
}

async function initialize() {
  await fs.mkdir(uploads, { recursive: true });
  await pool.query(await fs.readFile(path.join(__dirname,'../database/schema.sql'),'utf8'));
  await pool.query('INSERT INTO companies VALUES ($1,$2) ON CONFLICT DO NOTHING', [company, 'Farmacia']);
  const exists = await pool.query('SELECT 1 FROM branches WHERE id=$1', [defaultBranch]);
  if (!exists.rowCount) {
    await pool.query('INSERT INTO branches (id,company_id,name,city,state) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
      [defaultBranch, company, defaultBranch === 'central' ? 'Sucursal Central' : 'Sucursal de pruebas', 'Yacuiba', demo()]);
  }
  if (defaultBranch === 'central') {
    const north = await pool.query('SELECT 1 FROM branches WHERE id=$1', ['norte']);
    if (!north.rowCount) {
      const northState = core.seed(catalogData);
      for (const lot of northState.lots) lot.qty = Math.max(1, Math.round(lot.qty * 0.7));
      await pool.query('INSERT INTO branches (id,company_id,name,city,state) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
        ['norte', company, 'Sucursal Norte', 'Tarija', northState]);
    }
  }
  const unmigrated = await pool.query('SELECT id, state FROM branches WHERE relational_migrated = false');
  for (const row of unmigrated.rows) {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await writeBranchRelational(db, row.id, row.state);
      await db.query('COMMIT');
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    } finally {
      db.release();
    }
  }
  const initialUsers = [
    ['usr-admin', company, null, process.env.FARMACIA_ADMIN_USER || 'admin', 'Administrador de empresa', 'admin_empresa', process.env.FARMACIA_ADMIN_PASSWORD || 'admin123'],
    ['usr-encargado', company, defaultBranch, 'encargado', 'Encargado de sucursal', 'encargado', 'encargado123'],
    ['usr-cajero', company, defaultBranch, 'cajero', 'Cajero de mostrador', 'cajero', 'cajero123']
  ];
  for (const [id, comp, br, username, name, role, pass] of initialUsers) {
    await pool.query(
      'INSERT INTO users (id,company_id,branch_id,username,name,role,password_hash) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (username) DO NOTHING',
      [id, comp, br, username, name, role, hashPassword(pass)]
    );
  }
}

async function companyBranches(companyId) {
  const res = await pool.query('SELECT id, name, city FROM branches WHERE company_id=$1 ORDER BY id', [companyId]);
  return res.rows;
}

async function companyUsers(companyId) {
  const res = await pool.query('SELECT id, username, name, role, branch_id, active FROM users WHERE company_id=$1 ORDER BY created_at', [companyId]);
  return res.rows;
}

async function publicState(row) {
  const state = row.state;
  const branches = await companyBranches(row.company_id);
  return {
    revision: row.revision,
    branch: { id: row.id, name: row.name, city: row.city },
    branches,
    categories,
    content: state.content,
    products: state.products.map(({ barcode, min, price, offer, offerFrom, offerTo, ...product }) => {
      const active = core.offerActive({ offer, offerFrom, offerTo });
      return { ...product, price: active ? offer : price, old: active ? price : 0, stock: core.stock(state, product.id, true) };
    })
  };
}

async function adminState(row, sessionUser) {
  const branches = await companyBranches(row.company_id);
  const users = sessionUser?.role === 'admin_empresa' ? await companyUsers(row.company_id) : undefined;
  return {
    revision: row.revision,
    state: row.state,
    branch: { id: row.id, name: row.name, city: row.city, company: row.company_name },
    branches,
    user: sessionUser ? { id: sessionUser.id, username: sessionUser.username, name: sessionUser.name, role: sessionUser.role, companyId: sessionUser.company_id } : undefined,
    users
  };
}

async function current(branchId = defaultBranch, db = pool, lock = false) {
  const result = await db.query(`SELECT b.*, c.name AS company_name FROM branches b JOIN companies c ON c.id=b.company_id
    WHERE b.id=$1 ${lock ? 'FOR UPDATE OF b' : ''}`, [branchId]);
  if (!result.rowCount) problem(404, 'Sucursal no encontrada.');
  const row = result.rows[0];
  if (row.relational_migrated) row.state = await readBranchRelational(db, row.id, row.seq);
  return row;
}

async function authenticate(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const res = await pool.query(
    `SELECT s.token_hash, s.branch_id AS active_branch_id, u.id, u.company_id, u.branch_id, u.username, u.name, u.role, c.name AS company_name
     FROM sessions s JOIN users u ON u.id = s.user_id JOIN companies c ON c.id = u.company_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active = true`,
    [hashToken(token)]
  );
  return res.rows[0] || null;
}

function resolveBranchId(value) {
  const target = (value || defaultBranch).trim();
  if (!/^[a-z0-9_-]{1,30}$/.test(target)) problem(400, 'Sucursal inválida.');
  return target;
}

function bounded(value, max, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) problem(400, 'Revisa los campos de texto.');
  return value.trim();
}

async function storeImage(db, branchId, value, purpose) {
  if (!value) return '';
  if (typeof value !== 'string') problem(400, 'Imagen inválida.');
  if (/^assets\/[a-z0-9/_-]+\.svg$/i.test(value)) return value;
  const old = /^\/api\/media\/([a-f0-9]{64})$/.exec(value);
  if (old) {
    const exists = await db.query('SELECT 1 FROM assets WHERE id=$1', [old[1]]);
    if (!exists.rowCount) problem(400, 'No se encontró la imagen publicada.');
    return value;
  }
  if (value.length > 500000) problem(400, 'La imagen optimizada supera el límite permitido.');
  const match = /^data:image\/(png|jpeg|webp);base64,([a-z0-9+/]+=*)$/i.exec(value);
  if (!match) problem(400, 'Selecciona una imagen JPG, PNG o WebP.');
  const format = match[1].toLowerCase();
  const data = Buffer.from(match[2], 'base64');
  const valid = format === 'png' ? data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
    : format === 'jpeg' ? data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))
    : data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP';
  if (!valid) problem(400, 'El contenido no coincide con el formato de imagen.');
  const id = createHash('sha256').update(data).digest('hex');
  const folder = path.join(uploads, branchId);
  await fs.mkdir(folder, { recursive: true });
  const output = path.join(folder, id);
  await fs.writeFile(output, data, { flag: 'wx' }).catch(error => { if (error.code !== 'EEXIST') throw error; });
  await db.query('INSERT INTO assets (branch_id,id,format,bytes,purpose,original_name) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',
    [branchId, id, format, data.length, purpose, purpose.replace(/[^a-z0-9-]/g, '-') + '.' + format]);
  return '/api/media/' + id;
}

async function commercial(db, branchId, input) {
  const color = bounded(input.color, 7);
  if (!/^#[a-f0-9]{6}$/i.test(color)) problem(400, 'Color inválido.');
  const contact = {
    whatsapp: bounded(input.contact?.whatsapp || '', 20, false),
    phone: bounded(input.contact?.phone || '', 24, false),
    hours: bounded(input.contact?.hours || '', 120, false)
  };
  if ((contact.whatsapp && !/^\+?[1-9][0-9]{6,14}$/.test(contact.whatsapp)) ||
      (contact.phone && !/^\+?[0-9][0-9 ()-]{5,22}$/.test(contact.phone))) problem(400, 'Revisa el formato de WhatsApp o teléfono.');
  if (!Array.isArray(input.banners) || input.banners.length < 1 || input.banners.length > 8) problem(400, 'Usa entre uno y ocho banners.');
  const banners = [];
  const ids = new Set();
  for (const item of input.banners) {
    const id = bounded(item.id, 40);
    if (!/^[a-z0-9-]+$/.test(id) || ids.has(id) || !destinations.has(item.destination) ||
        !Number.isInteger(item.order) || item.order < 0 || item.order > 999 || typeof item.active !== 'boolean') problem(400, 'Revisa la configuración de los banners.');
    ids.add(id);
    banners.push({
      id, title: bounded(item.title, 120), subtitle: bounded(item.subtitle, 120), note: bounded(item.note || '', 60, false),
      button: bounded(item.button, 32), destination: item.destination, order: item.order, active: item.active,
      image: await storeImage(db, branchId, item.image, 'banner-' + id)
    });
  }
  if (!ids.has('hero')) problem(400, 'Falta la portada principal.');
  return { name: bounded(input.name, 45), color, logo: await storeImage(db, branchId, input.logo, 'logotipo'), contact, banners };
}

function domain(operation) {
  try { return operation(); } catch (error) { problem(409, error.message); }
}

async function apply(db, branchId, state, operation, input) {
  switch (operation) {
    case 'purchase': return domain(() => core.purchase(state, input));
    case 'adjust': return domain(() => core.adjust(state, input));
    case 'validate-rx': return domain(() => core.validateRx(state, input.id));
    case 'create-product': {
      const next = domain(() => core.create(state, input));
      if (input.image) {
        const created = next.products[next.products.length - 1];
        created.image = await storeImage(db, branchId, input.image, 'producto-' + created.id.toLowerCase());
      }
      return next;
    }
    case 'edit': {
      const next = domain(() => core.edit(state, input));
      if (input.image) core.product(next, input.id).image = await storeImage(db, branchId, input.image, 'producto-' + input.id.toLowerCase());
      return next;
    }
    case 'customer': return domain(() => core.customer(state, input));
    case 'import-state': {
      const next = domain(() => core.restore(state, input));
      for (const item of next.products) {
        if (typeof item.image === 'string' && item.image.startsWith('data:image/')) {
          item.image = await storeImage(db, branchId, item.image, 'producto-' + item.id.toLowerCase());
        } else if (typeof item.image !== 'string' || !item.image) {
          item.image = 'assets/favicon.svg';
        }
      }
      if (next.content?.commerce) {
        next.content.commerce = await commercial(db, branchId, next.content.commerce);
      }
      return next;
    }
    case 'supplier': {
      const name = bounded(input.name, 120);
      if (state.suppliers.some(supplier => supplier.toLowerCase() === name.toLowerCase())) problem(409, 'Proveedor duplicado.');
      return { ...state, suppliers: [...state.suppliers, name] };
    }
    case 'commerce': return { ...state, content: { ...state.content, commerce: await commercial(db, branchId, input) } };
    case 'sale':
    case 'checkout': {
      if (!Array.isArray(input.items) || input.items.length > 200 || input.items.some(item => !item || typeof item.id !== 'string')) problem(400, 'Ticket inválido.');
      if (operation === 'sale') return domain(() => core.sale(state, input.items, { customer: input.customer, rx: input.rx }));
      return domain(() => {
        let subtotal = 0;
        for (const line of input.items) {
          const product = core.product(state, line.id);
          if (product.consult || core.price(product) !== line.price || core.stock(state, line.id, true) < line.qty) throw Error('El precio o las existencias cambiaron. Revisa tu carrito.');
          subtotal += line.price * line.qty;
        }
        return core.sale(state, input.items, {
          channel: 'web', discount: isValidCoupon(input.coupon) ? Math.round(subtotal * .1) : 0,
          shipping: input.mode !== 'pickup' && subtotal < 20000 && subtotal > 0 ? 1200 : 0
        });
      });
    }
    default: problem(400, 'Operación desconocida.');
  }
}

async function transact(branchId, operation, input, id) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) problem(400, 'Identificador de operación inválido.');
  const fingerprint = createHash('sha256').update(JSON.stringify([operation, input])).digest('hex');
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const row = await current(branchId, db, true);
    const previous = await db.query('SELECT fingerprint,result FROM requests WHERE branch_id=$1 AND id=$2', [branchId, id]);
    if (previous.rowCount) {
      if (previous.rows[0].fingerprint !== fingerprint) problem(409, 'La operación ya se usó con datos diferentes.');
      await db.query('COMMIT');
      return { row, result: previous.rows[0].result };
    }
    const state = await apply(db, branchId, row.state, operation, input);
    const result = { sale: ['sale', 'checkout'].includes(operation) ? state.sales[0] : null };
    if (row.relational_migrated) await syncRelational(db, branchId, operation, row.state, state);
    await db.query('UPDATE branches SET state=$2,revision=revision+1 WHERE id=$1', [branchId, state]);
    await db.query('INSERT INTO requests VALUES ($1,$2,$3,$4)', [branchId, id, fingerprint, result]);
    await db.query('COMMIT');
    return { row: { ...row, state, revision: row.revision + 1 }, result };
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

function json(res, status, value, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(JSON.stringify(value));
}

async function body(req) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) problem(415, 'Envía datos JSON.');
  const buffers = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 6 * 1024 * 1024) problem(413, 'La solicitud supera el tamaño máximo.');
    buffers.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(buffers).toString()); } catch { problem(400, 'JSON inválido.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) problem(400, 'Datos inválidos.');
  return value;
}

async function request(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const route = url.pathname;
  if (req.method === 'GET') {
    if (route === '/api/health') {
      await pool.query('SELECT 1');
      return json(res, 200, { status: 'ok', persistence: 'postgresql' });
    }
    const media = /^\/api\/media\/([a-f0-9]{64})$/.exec(route);
    if (media) {
      const { rows: [file] } = await pool.query('SELECT branch_id,format,bytes FROM assets WHERE id=$1 LIMIT 1', [media[1]]);
      if (!file) problem(404, 'Imagen no encontrada.');
      const data = await fs.readFile(path.join(uploads, file.branch_id, media[1]));
      res.writeHead(200, { 'Content-Type': 'image/' + file.format, 'Content-Length': file.bytes, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
      return res.end(data);
    }
    if (route === '/api/catalog') {
      const branchId = resolveBranchId(url.searchParams.get('branch'));
      return json(res, 200, await publicState(await current(branchId)));
    }
    if (route === '/api/auth/me') {
      const session = await authenticate(req);
      if (!session) problem(401, 'Inicia sesión para continuar.');
      return json(res, 200, { user: { id: session.id, username: session.username, name: session.name, role: session.role, branchId: session.active_branch_id, companyId: session.company_id } });
    }
    if (route === '/api/state') {
      const session = await authenticate(req);
      if (!session) problem(401, 'Inicia sesión para continuar.');
      return json(res, 200, await adminState(await current(session.active_branch_id), session));
    }
    if (route === '/api/network') {
      const session = await authenticate(req);
      if (!session) problem(401, 'Inicia sesión para continuar.');
      const { rows: branchRows } = await pool.query('SELECT id, name, city, state, relational_migrated FROM branches WHERE company_id=$1 ORDER BY id', [session.company_id]);
      const branches = branchRows.map(r => ({ id: r.id, name: r.name, city: r.city }));
      const allMigrated = branchRows.every(r => r.relational_migrated);
      if (allMigrated) {
        const today = core.date();
        const { rows: prodRows } = await pool.query(
          "SELECT id, name, brand, format, image, barcode FROM products WHERE branch_id=$1 AND category='medicamentos' ORDER BY position, id",
          [session.active_branch_id]
        );
        const { rows: stockRows } = await pool.query(
          `SELECT l.branch_id, l.product_id, COALESCE(SUM(l.qty), 0)::int AS stock
           FROM lots l JOIN branches b ON b.id = l.branch_id
           WHERE b.company_id=$1 AND l.expiry >= $2
           GROUP BY l.branch_id, l.product_id`,
          [session.company_id, today]
        );
        const stockMap = new Map(stockRows.map(r => [`${r.branch_id}:${r.product_id}`, r.stock]));
        const items = prodRows.map(item => ({
          ...item,
          stockByBranch: Object.fromEntries(branches.map(b => [b.id, stockMap.get(`${b.id}:${item.id}`) || 0]))
        }));
        return json(res, 200, { branches, items });
      }
      const active = branchRows.find(r => r.id === session.active_branch_id) || branchRows[0];
      const items = active.state.products
        .filter(item => item.category === 'medicamentos')
        .map(item => ({
          id: item.id, name: item.name, brand: item.brand, format: item.format, image: item.image, barcode: item.barcode,
          stockByBranch: Object.fromEntries(branchRows.map(r => [r.id, core.stock(r.state, item.id, true)]))
        }));
      return json(res, 200, { branches, items });
    }
  }
  if (req.method === 'POST') {
    const origin = req.headers.origin;
    if (origin && originHost(origin) !== req.headers.host) problem(403, 'Origen de solicitud inválido.');

    if (route === '/api/auth/login') {
      const { username, password } = await body(req);
      const uname = bounded(username || '', 40).toLowerCase();
      if (typeof password !== 'string' || !password) problem(400, 'Ingresa tu contraseña.');
      const { rows: [user] } = await pool.query('SELECT * FROM users WHERE lower(username)=$1 AND active=true', [uname]);
      if (!user || !verifyPassword(password, user.password_hash)) problem(401, 'Usuario o contraseña incorrectos.');
      let targetBranch = user.branch_id;
      if (!targetBranch) {
        const { rows: [first] } = await pool.query('SELECT id FROM branches WHERE company_id=$1 ORDER BY id LIMIT 1', [user.company_id]);
        targetBranch = first?.id || defaultBranch;
      }
      const token = randomBytes(32).toString('hex');
      const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
      await pool.query('INSERT INTO sessions (token_hash, user_id, branch_id, expires_at) VALUES ($1,$2,$3,$4)',
        [hashToken(token), user.id, targetBranch, expires]);
      return json(res, 200, {
        user: { id: user.id, username: user.username, name: user.name, role: user.role, branchId: targetBranch, companyId: user.company_id }
      }, { 'Set-Cookie': cookieHeader(token, SESSION_DAYS * 86400) });
    }

    if (route === '/api/auth/logout') {
      const token = parseCookies(req)[SESSION_COOKIE];
      if (token) await pool.query('DELETE FROM sessions WHERE token_hash=$1', [hashToken(token)]);
      return json(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader('', 0) });
    }

    if (route === '/api/checkout') {
      const { input, id, branch: requestedBranch } = await body(req);
      if (!input || typeof input !== 'object' || Array.isArray(input)) problem(400, 'Faltan los datos de la operación.');
      const branchId = resolveBranchId(requestedBranch);
      const { row, result } = await transact(branchId, 'checkout', input, id || '');
      return json(res, 200, { ...(await publicState(row)), ...result });
    }

    if (route === '/api/actions') {
      const session = await authenticate(req);
      if (!session) problem(401, 'Inicia sesión para continuar.');
      const { operation, input, id } = await body(req);
      if (!input || typeof input !== 'object' || Array.isArray(input)) problem(400, 'Faltan los datos de la operación.');
      if (!canPerform(session.role, operation)) problem(403, 'Tu rol no tiene permiso para esta operación.');

      if (operation === 'switch-branch') {
        const target = resolveBranchId(input.branchId);
        const { rows: [br] } = await pool.query('SELECT id FROM branches WHERE id=$1 AND company_id=$2', [target, session.company_id]);
        if (!br) problem(404, 'Sucursal no encontrada en tu empresa.');
        await pool.query('UPDATE sessions SET branch_id=$1 WHERE token_hash=$2', [target, session.token_hash]);
        session.active_branch_id = target;
        return json(res, 200, await adminState(await current(target), session));
      }

      if (operation === 'create-branch') {
        const newId = bounded(input.id || '', 30).toLowerCase();
        if (!/^[a-z0-9_-]{2,30}$/.test(newId)) problem(400, 'ID de sucursal inválido (usa minúsculas, números, - o _).');
        const name = bounded(input.name, 80);
        const city = bounded(input.city, 60);
        const exists = await pool.query('SELECT 1 FROM branches WHERE id=$1', [newId]);
        if (exists.rowCount) problem(409, 'Ya existe una sucursal con ese identificador.');
        const seedState = core.seed(catalogData);
        if (!input.withDemo) {
          seedState.lots = [];
          seedState.moves = [];
          seedState.purchases = [];
          seedState.sales = [];
        }
        const db = await pool.connect();
        try {
          await db.query('BEGIN');
          await db.query('INSERT INTO branches (id,company_id,name,city,state,seq,relational_migrated) VALUES ($1,$2,$3,$4,$5,$6,true)',
            [newId, session.company_id, name, city, seedState, seedState.seq || 0]);
          await writeBranchRelational(db, newId, seedState);
          await db.query('UPDATE sessions SET branch_id=$1 WHERE token_hash=$2', [newId, session.token_hash]);
          await db.query('COMMIT');
        } catch (error) {
          await db.query('ROLLBACK');
          throw error;
        } finally {
          db.release();
        }
        session.active_branch_id = newId;
        return json(res, 200, await adminState(await current(newId), session));
      }

      if (operation === 'create-user') {
        const username = bounded(input.username || '', 40).toLowerCase();
        if (!/^[a-z0-9._-]{3,40}$/.test(username)) problem(400, 'Usuario inválido (mínimo 3 caracteres alfanuméricos).');
        const name = bounded(input.name, 80);
        const role = input.role;
        if (!['admin_empresa', 'encargado', 'cajero'].includes(role)) problem(400, 'Rol inválido.');
        if (typeof input.password !== 'string' || input.password.length < 6 || input.password.length > 100) problem(400, 'La contraseña debe tener entre 6 y 100 caracteres.');
        let userBranch = null;
        if (role !== 'admin_empresa') {
          userBranch = resolveBranchId(input.branchId || session.active_branch_id);
          const { rows: [br] } = await pool.query('SELECT id FROM branches WHERE id=$1 AND company_id=$2', [userBranch, session.company_id]);
          if (!br) problem(404, 'Sucursal asignada no válida.');
        }
        const exists = await pool.query('SELECT 1 FROM users WHERE lower(username)=$1', [username]);
        if (exists.rowCount) problem(409, 'Ese nombre de usuario ya existe.');
        await pool.query(
          'INSERT INTO users (id,company_id,branch_id,username,name,role,password_hash) VALUES ($1,$2,$3,$4,$5,$6,$7)',
          ['usr-' + randomBytes(6).toString('hex'), session.company_id, userBranch, username, name, role, hashPassword(input.password)]
        );
        return json(res, 200, await adminState(await current(session.active_branch_id), session));
      }

      const { row, result } = await transact(session.active_branch_id, operation, input, id || '');
      return json(res, 200, { ...(await adminState(row, session)), ...result });
    }
  }
  problem(404, 'Ruta no encontrada.');
}

if (require.main === module) {
  const { Pool } = require('pg');
  pool = new Pool();
  initialize().then(() => {
    http.createServer((req, res) => request(req, res).catch(error => {
      if (!error.status) console.error(error);
      if (!res.headersSent) json(res, error.status || 500, { error: error.status ? error.message : 'No se pudo completar la operación.' });
    })).listen(3000, '0.0.0.0');
  }).catch(error => {
    console.error(error);
    process.exit(1);
  });
}

function setPool(customPool) {
  pool = customPool;
}

module.exports = { hashPassword, verifyPassword, ROLE_PERMISSIONS, canPerform, request, setPool, writeBranchRelational, readBranchRelational };
