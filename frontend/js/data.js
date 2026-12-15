(function () {
  'use strict';
  const core = window.Aurora;

  function id() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
  }

  function localView(admin, state) {
    const branch = { name: 'Sucursal Central', city: 'Yacuiba', company: 'Farmacia' };
    if (admin) return { state, branch };
    return {
      branch, content: state.content,
      products: state.products.map(product => ({
        ...product, price: core.price(product), old: product.offer ? product.price : 0,
        stock: core.stock(state, product.id, true)
      }))
    };
  }

  async function read(response) {
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw Error(data?.error || 'El servicio de Farmacia no está disponible.');
    return data;
  }

  async function open(admin = false) {
    const url = admin ? '/api/state' : '/api/catalog';
    const response = await fetch(url, { cache: 'no-store' });
    const legacy = response.status === 404 && !(response.headers.get('content-type') || '').includes('application/json');
    const catalog = legacy ? await read(await fetch('/catalogo.json')) : null;
    let current = legacy ? localView(admin, core.load(catalog)) : await read(response);
    let refreshing = false;
    const update = async (operation, input) => {
      if (legacy) {
        const state = core.load(catalog);
        let next;
        switch (operation) {
          case 'purchase': next = core.purchase(state, input); break;
          case 'adjust': next = core.adjust(state, input); break;
          case 'edit':
            next = core.edit(state, input);
            if (input.image) core.product(next, input.id).image = input.image;
            break;
          case 'supplier':
            if (!input.name || state.suppliers.includes(input.name)) throw Error('Nombre inválido o duplicado');
            next = { ...state, suppliers: [...state.suppliers, input.name] };
            break;
          case 'validate-rx': next = core.validateRx(state, input.id); break;
          case 'commerce': next = { ...state, content: { ...state.content, commerce: input } }; break;
          case 'sale': next = core.sale(state, input.items, input); break;
          case 'checkout': {
            const subtotal = input.items.reduce((sum, line) => {
              const product = core.product(state, line.id);
              if (product.consult || core.price(product) !== line.price) throw Error('El precio o las existencias cambiaron. Revisa tu carrito.');
              return sum + line.price * line.qty;
            }, 0);
            next = core.sale(state, input.items, {
              channel: 'web', discount: input.coupon ? Math.round(subtotal * .1) : 0,
              shipping: input.mode !== 'pickup' && subtotal > 0 && subtotal < 20000 ? 1200 : 0
            });
            break;
          }
        }
        core.save(next);
        current = localView(admin, next);
        return { ...current, sale: next !== state && ['sale','checkout'].includes(operation) ? next.sales[0] : null };
      }
      const next = await read(await fetch(operation === 'checkout' ? '/api/checkout' : '/api/actions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operation, input, id: id() })
      }));
      if (next.revision >= current.revision) current = next;
      return next;
    };

    const refresh = async () => {
      if (legacy) {
        current = localView(admin, core.load(catalog));
        return true;
      }
      if (refreshing) return false;
      refreshing = true;
      try {
        const next = await read(await fetch(url, { cache: 'no-store' }));
        if (next.revision <= current.revision) return false;
        current = next;
        return true;
      } finally { refreshing = false; }
    };

    function subscribe(callback) {
      const run = () => refresh().then(changed => { if (changed) callback(current); }).catch(() => {});
      if (legacy) window.addEventListener('storage', event => { if (event.key === core.KEY) run(); });
      else {
        window.addEventListener('focus', run);
        setInterval(() => { if (!document.hidden) run(); }, 5000);
      }
    }

    return { get current() { return current; }, legacy, update, refresh, subscribe };
  }

  window.FarmaciaData = { open, id };
})();
