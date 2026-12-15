const http = require('node:http');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Pool } = require('pg');
const core = require('./core.js');
const demo = require('../database/demo.cjs');

const pool = new Pool();
const branch = process.env.FARMACIA_BRANCH || 'central';
const uploads = process.env.FARMACIA_UPLOAD_DIR || path.resolve('uploads');
const company = 'fft-demo';
const destinations = new Set(['all','offers','solar','medicamentos','dermo','higiene','bebe','vitaminas','botiquin','equipos','bienestar']);
const categories = [...new Set(require('../database/catalogo.json').map(product => product.category))];
if (!/^[a-z0-9_-]{1,30}$/.test(branch)) throw Error('Sucursal inválida');

function problem(status, message) {
  throw Object.assign(new Error(message), { status });
}



async function initialize() {
  await fs.mkdir(uploads, { recursive: true });
  await pool.query(await fs.readFile(path.join(__dirname,'../database/schema.sql'),'utf8'));
  await pool.query('INSERT INTO companies VALUES ($1,$2) ON CONFLICT DO NOTHING', [company, 'Farmacia']);
  const exists = await pool.query('SELECT 1 FROM branches WHERE id=$1', [branch]);
  if (!exists.rowCount) {
    await pool.query('INSERT INTO branches (id,company_id,name,city,state) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
      [branch, company, branch === 'central' ? 'Sucursal Central' : 'Sucursal de pruebas', 'Yacuiba', demo()]);
  }
}

function publicState(row) {
  const state = row.state;
  return {
    revision: row.revision,
    branch: { name: row.name, city: row.city },
    categories,
    content: state.content,
    products: state.products.map(({ barcode, min, price, offer, ...product }) => ({
      ...product, price: offer || price, old: offer ? price : 0, stock: core.stock(state, product.id, true)
    }))
  };
}

function adminState(row) {
  return { revision: row.revision, state: row.state, branch: { name: row.name, city: row.city, company: row.company_name } };
}

async function current(db = pool, lock = false) {
  const result = await db.query(`SELECT b.*, c.name AS company_name FROM branches b JOIN companies c ON c.id=b.company_id
    WHERE b.id=$1 ${lock ? 'FOR UPDATE OF b' : ''}`, [branch]);
  return result.rows[0];
}

function bounded(value, max, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) problem(400, 'Revisa los campos de texto.');
  return value.trim();
}

async function storeImage(db, value, purpose) {
  if (!value) return '';
  if (typeof value !== 'string') problem(400, 'Imagen inválida.');
  if (/^assets\/[a-z0-9/_-]+\.svg$/i.test(value)) return value;
  const old = /^\/api\/media\/([a-f0-9]{64})$/.exec(value);
  if (old) {
    const exists = await db.query('SELECT 1 FROM assets WHERE branch_id=$1 AND id=$2', [branch, old[1]]);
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
  const folder = path.join(uploads, branch);
  await fs.mkdir(folder, { recursive: true });
  const output = path.join(folder, id);
  await fs.writeFile(output, data, { flag: 'wx' }).catch(error => { if (error.code !== 'EEXIST') throw error; });
  await db.query('INSERT INTO assets (branch_id,id,format,bytes,purpose,original_name) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',
    [branch, id, format, data.length, purpose, purpose.replace(/[^a-z0-9-]/g, '-') + '.' + format]);
  return '/api/media/' + id;
}

async function commercial(db, input) {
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
      image: await storeImage(db, item.image, 'banner-' + id)
    });
  }
  if (!ids.has('hero')) problem(400, 'Falta la portada principal.');
  return { name: bounded(input.name, 45), color, logo: await storeImage(db, input.logo, 'logotipo'), contact, banners };
}

function domain(operation) {
  try { return operation(); } catch (error) { problem(409, error.message); }
}

async function apply(db, state, operation, input) {
  switch (operation) {
    case 'purchase': return domain(() => core.purchase(state, input));
    case 'adjust': return domain(() => core.adjust(state, input));
    case 'validate-rx': return domain(() => core.validateRx(state, input.id));
    case 'edit': {
      const next = domain(() => core.edit(state, input));
      if (input.image) core.product(next, input.id).image = await storeImage(db, input.image, 'producto-' + input.id.toLowerCase());
      return next;
    }
    case 'supplier': {
      const name = bounded(input.name, 120);
      if (state.suppliers.some(supplier => supplier.toLowerCase() === name.toLowerCase())) problem(409, 'Proveedor duplicado.');
      return { ...state, suppliers: [...state.suppliers, name] };
    }
    case 'commerce': return { ...state, content: { ...state.content, commerce: await commercial(db, input) } };
    case 'sale':
    case 'checkout': {
      if (!Array.isArray(input.items) || input.items.length > 56 || input.items.some(item => !item || typeof item.id !== 'string')) problem(400, 'Ticket inválido.');
      if (operation === 'sale') return domain(() => core.sale(state, input.items, { customer: input.customer, rx: input.rx }));
      return domain(() => {
        let subtotal = 0;
        for (const line of input.items) {
          const product = core.product(state, line.id);
          if (product.consult || core.price(product) !== line.price || core.stock(state, line.id, true) < line.qty) throw Error('El precio o las existencias cambiaron. Revisa tu carrito.');
          subtotal += line.price * line.qty;
        }
        return core.sale(state, input.items, {
          channel: 'web', discount: input.coupon === true ? Math.round(subtotal * .1) : 0,
          shipping: input.mode !== 'pickup' && subtotal < 20000 && subtotal > 0 ? 1200 : 0
        });
      });
    }
    default: problem(400, 'Operación desconocida.');
  }
}

async function transact(operation, input, id) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) problem(400, 'Identificador de operación inválido.');
  const fingerprint = createHash('sha256').update(JSON.stringify([operation, input])).digest('hex');
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const row = await current(db, true);
    const previous = await db.query('SELECT fingerprint,result FROM requests WHERE branch_id=$1 AND id=$2', [branch, id]);
    if (previous.rowCount) {
      if (previous.rows[0].fingerprint !== fingerprint) problem(409, 'La operación ya se usó con datos diferentes.');
      await db.query('COMMIT');
      return { row, result: previous.rows[0].result };
    }
    const state = await apply(db, row.state, operation, input);
    const result = { sale: ['sale', 'checkout'].includes(operation) ? state.sales[0] : null };
    await db.query('UPDATE branches SET state=$2,revision=revision+1 WHERE id=$1', [branch, state]);
    await db.query('INSERT INTO requests VALUES ($1,$2,$3,$4)', [branch, id, fingerprint, result]);
    await db.query('COMMIT');
    return { row: { ...row, state, revision: row.revision + 1 }, result };
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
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
      const { rows: [file] } = await pool.query('SELECT format,bytes FROM assets WHERE branch_id=$1 AND id=$2', [branch, media[1]]);
      if (!file) problem(404, 'Imagen no encontrada.');
      const data = await fs.readFile(path.join(uploads, branch, media[1]));
      res.writeHead(200, { 'Content-Type': 'image/' + file.format, 'Content-Length': file.bytes, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
      return res.end(data);
    }
    if (route === '/api/catalog') return json(res, 200, publicState(await current()));
    if (route === '/api/state') return json(res, 200, adminState(await current()));
  }
  if (req.method === 'POST' && ['/api/actions', '/api/checkout'].includes(route)) {
    const origin = req.headers.origin;
    if (origin && URL.parse(origin)?.host !== req.headers.host) problem(403, 'Origen de solicitud inválido.');
    const { operation, input, id } = await body(req);
    if (!input || typeof input !== 'object' || Array.isArray(input)) problem(400, 'Faltan los datos de la operación.');
    const checkout = route === '/api/checkout';
    if (!checkout && operation === 'checkout') problem(400, 'Operación inválida.');
    const { row, result } = await transact(checkout ? 'checkout' : operation, input, id || '');
    return json(res, 200, { ...(checkout ? publicState(row) : adminState(row)), ...result });
  }
  problem(404, 'Ruta no encontrada.');
}

initialize().then(() => {
  http.createServer((req, res) => request(req, res).catch(error => {
    if (!error.status) console.error(error);
    if (!res.headersSent) json(res, error.status || 500, { error: error.status ? error.message : 'No se pudo completar la operación.' });
  })).listen(3000, '0.0.0.0');
}).catch(error => {
  console.error(error);
  process.exit(1);
});
