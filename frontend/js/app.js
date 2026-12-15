'use strict';
(async function () {
const initialBranch = new URLSearchParams(location.search).get('sucursal') || (() => { try { return JSON.parse(localStorage.getItem('aurora.v1.branch')) || ''; } catch { return ''; } })();
const data = await window.FarmaciaData.open(false, initialBranch);
const $=s=>document.querySelector(s), byId=id=>P.find(p=>p.id===id);
let P=data.current.products;
const commerce = window.FarmaciaCommerce;
let shared = data.current, ordering = false, addedTimer;

function syncPublic() {
  shared = data.current;
  P = shared.products;
  const settings = commerce.settings(shared.content);
  commerce.applyBrand(settings);
  const hero = settings.banners.find(banner => banner.id === 'hero');
  const heroSection = $('.hero');
  heroSection.hidden = !hero?.active;
  if (hero?.active) {
    const action = $('.hero button');
    const image = $('.hero img');
    const note = $('.hero-note');
    $('.hero h1').textContent = hero.title;
    $('.hero p').textContent = hero.subtitle;
    const noteText = hero.note || 'Envío gratis desde Bs 200 · Retiro en sucursal';
    note.textContent = noteText;
    note.hidden = false;
    action.textContent = hero.button;
    action.dataset.action = 'campaign';
    action.dataset.destination = hero.destination;
    image.hidden = !hero.image;
    if (hero.image) image.src = hero.image;
  }
  const secondary = settings.banners.filter(banner => banner.active && banner.id !== 'hero').sort((a, b) => a.order - b.order);
  $('.campaign-section').hidden = !secondary.length;
  $('#campaigns').innerHTML = secondary.map(banner => `<article class="campaign ${banner.image ? 'has-image' : ''}" data-destination="${esc(banner.destination)}">
    <div class="campaign-copy"><h3>${esc(banner.title)}</h3><p>${esc(banner.subtitle)}</p>
    <button class="secondary" data-action="campaign" data-destination="${esc(banner.destination)}">${esc(banner.button)}</button></div>
    ${banner.image ? `<img alt="" loading="lazy" src="${esc(banner.image)}">` : ''}
  </article>`).join('');
}
const icons={pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',heart:'<path d="M20.8 8.4c0 4.3-8.8 10-8.8 10S3.2 12.7 3.2 8.4a4.5 4.5 0 0 1 8.8-1.2 4.5 4.5 0 0 1 8.8 1.2Z"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',bag:'<rect x="4" y="7" width="16" height="14" rx="2"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',truck:'<path d="M2 5h13v12H2zM15 9h4l3 4v4h-7"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/>',shield:'<path d="M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6Z"/><path d="m8 12 3 3 5-6"/>',store:'<path d="M3 10v11h18V10M2 10l3-7h14l3 7M2 10c0 4 5 4 5 0 0 4 5 4 5 0 0 4 5 4 5 0 0 4 5 4 5 0M9 21v-6h6v6"/>',chat:'<path d="M21 11a9 9 0 0 1-9 9H3l2-4a9 9 0 1 1 16-5Z"/><path d="M8 11h8M8 14h5"/>',pill:'<path d="M5 19a5.7 5.7 0 0 1 0-8L11 5a5.7 5.7 0 0 1 8 8l-6 6a5.7 5.7 0 0 1-8 0Z M8 8l8 8"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',drop:'<path d="M12 2C9 7 5 10 5 15a7 7 0 0 0 14 0c0-5-4-8-7-13Z"/><path d="M8 15a4 4 0 0 0 4 4"/>',baby:'<circle cx="12" cy="13" r="8"/><path d="M12 5c0-4 5-3 3 0M9 12h.1m6 0h.1M9 16q3 3 6 0"/>',spark:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z"/>',kit:'<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V3h8v4M12 11v6m-3-3h6"/>',activity:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',leaf:'<path d="M20 3C7 2 3 8 4 15c1 5 6 6 10 3 5-4 6-10 6-15ZM3 21 14 10"/>',home:'<path d="m3 10 9-8 9 8v11h-6v-7H9v7H3Z"/>',plus:'<path d="M12 5v14M5 12h14"/>'};
const icon=name=>`<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24">${icons[name]||icons.grid}</svg></span>`;
const cats = [
  ['dermo', 'Dermocosmética', 'sun', 'FA-001'],
  ['higiene', 'Cuidado personal', 'drop', 'FA-026'],
  ['bebe', 'Mamá y bebé', 'baby', 'FA-033'],
  ['medicamentos', 'Medicamentos', 'pill', 'FA-009'],
  ['vitaminas', 'Vitaminas y suplementos', 'spark'],
  ['botiquin', 'Primeros auxilios', 'kit'],
  ['equipos', 'Equipos médicos', 'activity'],
  ['bienestar', 'Bienestar y hogar', 'leaf']
];
const catName=id=>cats.find(c=>c[0]===id)?.[1]||'Todos los productos';
const { displayBrand } = commerce;
const money=n=>'Bs '+(n/100).toLocaleString('es-BO',{minimumFractionDigits:2,maximumFractionDigits:2});const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem('aurora.v1.'+k))??f}catch{return f}};const save=(k,v)=>{try{localStorage.setItem('aurora.v1.'+k,JSON.stringify(v))}catch{}};
const rawCart=read('cart',{});let cart=Object.fromEntries(Object.entries(rawCart&&typeof rawCart==='object'?rawCart:{}).filter(([id,n])=>byId(id)&&!byId(id).consult&&byId(id).stock>0&&Number.isInteger(n)&&n>0).map(([id,n])=>[id,Math.min(n,byId(id).stock)]));let favorites=new Set((Array.isArray(read('favorites',[]))?read('favorites',[]):[]).filter(byId));let orders=read('orders',[]);if(!Array.isArray(orders))orders=[];const cities=['Yacuiba','Tarija','Santa Cruz','La Paz','Cochabamba','Sucre','Oruro','Potosí','Trinidad','Cobija'];let city=read('city','Yacuiba');if(!cities.includes(city))city='Yacuiba';
const catalogMax = () => Math.max(35000, Math.ceil(Math.max(0, ...P.map(p => p.price || 0)) / 500) * 500);
let maxBound = catalogMax();
let state={cat:'all',query:'',max:maxBound,stock:false,sale:false,sort:'featured',fav:false,limit:12};let mode='delivery',coupon='',toastTimer,view='';
function notify(t){const feedback=$('.panel-feedback');if(feedback)feedback.textContent=t;$('#toast').textContent=t;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2500)}
function counts(){let n=Object.values(cart).reduce((a,b)=>a+b,0);$('#cart-count').textContent=n;$('.dock-cart').setAttribute('aria-label','Carrito, '+n+' '+(n===1?'unidad':'unidades'));$('#favorite-count').textContent=favorites.size;$('#favorite-count').hidden=!favorites.size;$('#city-label').textContent=city+', Bolivia';save('cart',cart);save('favorites',[...favorites])}
const scrollBehavior = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
function go(){ $('#catalog').scrollIntoView({behavior:scrollBehavior(),block:'start'}) }
function reset(){maxBound=catalogMax();state={cat:'all',query:'',max:maxBound,stock:false,sale:false,sort:'featured',fav:false,limit:12};$('#search').value='';render()}
function filtered(){let a=P.filter(p=>(state.cat==='all'||p.category===state.cat)&&(!state.query||norm([p.name,displayBrand(p.brand),p.format,catName(p.category)].join(' ')).includes(norm(state.query)))&&(p.price===0||p.price<=state.max)&&(!state.stock||p.stock>0)&&(!state.sale||p.old>p.price)&&(!state.fav||favorites.has(p.id)));if(state.sort==='low')a.sort((a,b)=>(a.price||Infinity)-(b.price||Infinity));if(state.sort==='high')a.sort((a,b)=>b.price-a.price);if(state.sort==='name')a.sort((a,b)=>a.name.localeCompare(b.name,'es'));if(state.sort==='discount')a.sort((a,b)=>discount(b)-discount(a));return a}
const discount=p=>p.old>p.price?Math.round((1-p.price/p.old)*100):0;
function card(p){return `<article class="product" data-category="${esc(p.category)}"><button class="product-image" data-detail="${esc(p.id)}" aria-label="Ver ${esc(p.name)}"><img src="${esc(p.image)}" alt="${p.image.startsWith('/api/media/')?'Imagen':'Ilustración'} de ${esc(p.name)}" loading="lazy" width="320" height="270"></button>${p.consult?'<span class="product-badge rx">Consulta</span>':discount(p)?`<span class="product-badge">−${discount(p)}%</span>`:p.stock===0?'<span class="product-badge rx">Sin stock</span>':''}<button class="heart-btn ${favorites.has(p.id)?'active':''}" data-fav="${esc(p.id)}" aria-label="${favorites.has(p.id)?'Quitar de':'Añadir a'} favoritos" aria-pressed="${favorites.has(p.id)}">${icon('heart')}</button><div class="product-body"><div class="brand">${esc(displayBrand(p.brand))}</div><h3 class="product-title"><a class="product-name" href="?producto=${esc(p.id)}" data-detail="${esc(p.id)}">${esc(p.name)}</a></h3><div class="format">${esc(p.format)}</div><div class="price-line"><span class="price">${p.price?money(p.price):'A consultar'}</span>${p.old>p.price?`<span class="old">${money(p.old)}</span>`:''}${!p.consult&&p.stock>0&&p.stock<=5?`<span class="stock-pill">Últimas ${p.stock} u.</span>`:''}</div><div class="price-note">${p.priceType==='referencia'?'Precio referencial':p.priceType==='consulta'?'Sin precio publicado':'Precio simulado'}</div><button class="${p.consult?'secondary':'primary'}" ${p.consult?`data-consult="${esc(p.id)}"`:`data-add="${esc(p.id)}" ${p.stock===0?'disabled':''}`}>${p.consult?'Consultar':p.stock===0?'Sin stock':icon('plus')+' Agregar'}</button></div></article>`}
function renderChips(){
  let bar=$('#active-filters');
  if(!bar){bar=document.createElement('div');bar.id='active-filters';bar.className='active-filters';$('#product-grid').before(bar);}
  const chips=[];
  if(state.cat!=='all') chips.push(['cat','Categoría: '+catName(state.cat)]);
  if(state.query) chips.push(['query','Búsqueda: '+state.query]);
  if(state.sale) chips.push(['sale','Solo ofertas']);
  if(state.stock) chips.push(['stock','Solo disponibles']);
  if(state.fav) chips.push(['fav','Favoritos']);
  if(state.max<maxBound) chips.push(['max','Hasta Bs '+(state.max/100)]);
  bar.innerHTML=chips.map(([key,label])=>`<button type="button" class="filter-chip" data-clear-filter="${key}">${esc(label)} <span aria-hidden="true">×</span></button>`).join('');
}
function render(){let a=filtered();$('#catalog-title').textContent=state.fav?'Mis favoritos':state.query?'Resultados de búsqueda':state.sale?'Ofertas destacadas':state.cat!=='all'?catName(state.cat):'Productos destacados';$('#catalog-count').textContent=`${a.length} producto${a.length===1?'':'s'} · Catálogo de muestra`;$('#active-label').textContent=state.query?`Búsqueda: ${state.query}`:state.fav?'Favoritos':catName(state.cat);renderChips();$('#product-grid').innerHTML=a.length?a.slice(0,state.limit).map(card).join(''):'<div class="empty"><h3>No encontramos productos</h3><p>Prueba otra búsqueda o modifica los filtros.</p><button class="secondary" data-action="reset">Restablecer filtros</button></div>';$('#load-more').hidden=a.length<=state.limit;$('#price-range').max=maxBound/100;$('#price-range').value=state.max/100;$('#range-value').textContent='Bs '+state.max/100;$('#in-stock').checked=state.stock;$('#on-sale').checked=state.sale;$('#sort').value=state.sort;document.querySelectorAll('[name="catfilter"]').forEach(el=>el.checked=el.value===state.cat);document.querySelectorAll('.category-card').forEach(el=>el.classList.toggle('active',el.dataset.cat===state.cat));counts()}
function choose(cat){reset();state.cat=cat;render();go()}
function toggleFav(id) {
  if (!byId(id)) return;
  const focused = document.activeElement?.dataset.fav === id;
  if (favorites.has(id)) favorites.delete(id);
  else favorites.add(id);
  render();
  if (focused && !$('#panel').open) {
    const control = $('#product-grid [data-fav="' + id + '"]') || $('#product-grid .empty button') || $('.head-actions [data-action="favorites"]');
    control?.focus({ preventScroll: true });
  }
}
function add(id){const p=byId(id);if(!p||p.consult||!p.stock)return;if((cart[id]||0)>=p.stock){notify('Alcanzaste el stock simulado');return}cart[id]=(cart[id]||0)+1;counts();const trigger=$('.dock-cart');trigger.dataset.added='true';clearTimeout(addedTimer);addedTimer=setTimeout(()=>delete trigger.dataset.added,340);notify('Producto agregado al carrito');if(view==='cart')showCart()}
function qty(id,d){if(!cart[id])return;let n=cart[id]+d;if(n<=0)delete cart[id];else if(n<=byId(id).stock)cart[id]=n;else { notify('Alcanzaste el stock simulado'); return; }counts();showCart()}
function panel(title, body, name) {
  const previousView = view;
  view = name;
  const dialog = $('#panel');
  const scroll = previousView === name ? dialog.scrollTop : 0;
  const focused = document.activeElement;
  const focusData = focused?.closest('#panel') ? Object.entries(focused.dataset)[0] : null;
  const delta = focused?.dataset.delta;
  $('#panel-title').textContent = title;
  $('#panel-body').innerHTML = body + '<div class="panel-feedback" role="status"></div>';
  dialog.toggleAttribute('data-drawer', ['cart', 'checkout', 'success'].includes(name));
  if (!dialog.open) dialog.showModal();
  if (focusData && previousView === name) {
    const [key, value] = focusData;
    const replacement = [...dialog.querySelectorAll('button')].find(button => button.dataset[key] === value && button.dataset.delta === delta);
    if (replacement) replacement.focus({preventScroll:true});
    else if (key === 'remove' || key === 'qty') dialog.querySelector('.close').focus({preventScroll:true});
  }
  dialog.scrollTop = scroll;
  document.body.style.overflow = 'hidden';
}
function close(){if($('#panel').open)$('#panel').close();view='';document.body.style.overflow=''}
$('#panel').addEventListener('close',()=>{view='';document.body.style.overflow=''});$('#panel').addEventListener('click',e=>{if(e.target===$('#panel'))close()});
function detail(id){let p=byId(id);if(!p)return;panel(p.name,`<img class="detail-image" src="${esc(p.image)}" alt="Ilustración del producto"><p>${esc(displayBrand(p.brand))} · ${esc(p.format)}</p><div class="detail-meta"><span>${catName(p.category)}</span><span>SKU ${esc(p.id)}</span><span>${p.consult?'Validación profesional':p.stock?'Stock simulado: '+p.stock:'Sin stock'}</span></div><h3>${p.price?`<span class="detail-price">${money(p.price)}</span>`:'Precio a consultar'}</h3><p>${p.priceType==='referencia'?'Precio tomado como referencia comercial, sujeto a cambios.':p.priceType==='simulado'?'Precio ficticio para demostración.':'Precio pendiente de validación.'} Imágenes ilustrativas, no representan el envase comercial exacto.</p>${p.source?`<a class="textbtn" href="${esc(p.source)}" target="_blank" rel="noopener noreferrer">Ver referencia comercial ↗</a>`:''}${p.consult?'<div class="notice">No se ofrecen indicaciones, dosis ni venta directa. Consulta al farmacéutico para validar presentación y requisitos.</div>':''}<button class="primary full" ${p.consult?`data-consult="${esc(id)}"`:`data-add="${esc(id)}" ${p.stock?'':'disabled'}`}>${p.consult?'Solicitar orientación (demo)':p.stock?'Agregar al carrito':'Sin stock'}</button><button class="secondary full" data-fav="${esc(id)}">${favorites.has(id)?'Quitar de favoritos':'Guardar en favoritos'}</button><button class="textbtn" data-support="${esc(id)}">Consultar disponibilidad</button>`,'detail')}
function consult(id){let p=byId(id);if(!p||!p.consult)return;panel('Consulta farmacéutica',`<h3>${esc(p.name)}</h3><p>${esc(displayBrand(p.brand))} · ${esc(p.format)}</p><div class="notice">Este prototipo no envía consultas reales, no diagnostica ni procesa recetas. En producción, un farmacéutico debe verificar las condiciones de venta y la documentación correspondiente.</div><button class="primary full" data-support="${id}">Consultar disponibilidad</button>`,'consult')}
function totals(){let subtotal=Object.entries(cart).reduce((sum,[id,n])=>sum+byId(id).price*n,0),off=coupon?Math.round(subtotal*.1):0,shipping=mode==='delivery'&&subtotal>0&&subtotal<20000?1200:0;return{subtotal,off,shipping,total:subtotal-off+shipping}}
function summary(){let t=totals();return `<div class="summary"><div><span>Subtotal</span><b>${money(t.subtotal)}</b></div>${t.off ? `<div><span>Descuento demo</span><b>− ${money(t.off)}</b></div>` : ''}<div><span>Entrega ${mode==='pickup'?'(retiro)':''}</span><b>${t.shipping?money(t.shipping):'Gratis'}</b></div><div class="total"><span>Total estimado</span><span>${money(t.total)}</span></div></div>`}
function showCart(){let entries=Object.entries(cart);panel('Mi carrito',entries.length?`${entries.map(([id,n])=>{let p=byId(id);return `<div class="cart-row"><img src="${esc(p.image)}" alt=""><div><b>${esc(p.name)}</b><small>${esc(p.format)}, ${money(p.price)} c/u</small><div class="qty"><button data-qty="${esc(id)}" data-delta="-1" aria-label="Restar">−</button><span>${n}</span><button data-qty="${esc(id)}" data-delta="1" aria-label="Sumar">+</button></div></div><div><b>${money(p.price*n)}</b><button class="remove" data-remove="${esc(id)}">Eliminar</button></div></div>`}).join('')}<label for="delivery-mode">Forma de entrega</label><select id="delivery-mode"><option value="delivery" ${mode==='delivery'?'selected':''}>Entrega a domicilio (demo)</option><option value="pickup" ${mode==='pickup'?'selected':''}>Retiro en sucursal (demo)</option></select><form id="coupon-form"><label for="coupon">Cupón de prueba: FARMACIA10</label><div class="coupon-controls"><input id="coupon" placeholder="Ingresa el código" value="${esc(coupon)}"><button class="secondary full" type="submit">${coupon?'Actualizar cupón':'Aplicar cupón'}</button></div>${coupon?'<button class="textbtn" data-action="remove-coupon" type="button">Quitar cupón</button>':''}</form>${summary()}<button class="primary full" data-action="checkout">Continuar pedido de prueba</button><p>Sin pagos reales. Envío simulado Bs 12, gratuito desde Bs 200 de subtotal.</p>`:'<div class="empty"><h3>Tu carrito está vacío</h3><p>Explora nuestro catálogo y añade los productos que necesites.</p><button class="primary" data-action="browse">Explorar catálogo</button></div>','cart')}
function checkout(){if(!Object.keys(cart).length)return showCart();panel('Finalizar pedido de prueba',`<div class="notice">Simulación: no se solicita dirección, información personal ni datos de pago. No se envía ningún pedido.</div><h3>Resumen de entrega</h3><p>${esc(city)}, Bolivia · ${mode==='delivery'?'Entrega a domicilio':'Retiro en sucursal'}</p><label for="payment">Forma de pago simulada</label><select id="payment"><option>QR (simulado)</option><option>Efectivo (simulado)</option><option>Tarjeta (simulada)</option></select>${summary()}<button class="primary full" data-action="confirm">Confirmar pedido de prueba</button><button class="secondary full" data-action="cart">Volver al carrito</button>`,'checkout')}
async function confirmOrder() {
  if (view !== 'checkout' || !Object.keys(cart).length || ordering) return;
  ordering = true;
  const button = $('[data-action=confirm]');
  button.disabled = true;
  const items = Object.entries(cart).map(([id, qty]) => ({ id, qty, price: byId(id).price }));
  const payment = $('#payment').value;
  try {
    const { sale } = await data.update('checkout', { items, mode, coupon });
    syncPublic();
    orders.unshift({id:sale.ref,date:sale.at,total:sale.total,items:items.map(line=>({id:line.id,n:line.qty})),mode,city,payment});
    orders = orders.slice(0,30);
    save('orders',orders);
    cart={};
    coupon='';
    render();
    panel('Pedido de prueba registrado',`<div class="empty"><h3>${sale.ref}</h3><p>Total simulado: ${money(sale.total)}.</p><button class="primary" data-action="account">Ver mis pedidos</button><button class="secondary" data-action="browse">Seguir explorando</button></div>`,'success');
  } catch (error) {
    await data.refresh().catch(() => {});
    updatePublic();
    showCart();
    notify(error.message);
  } finally {
    ordering = false;
  }
}
function account(){panel('Mi cuenta · Demostración',`<p>Sin inicio de sesión real. Tus favoritos y el historial personal se consultan desde este navegador.</p><h3>Mis pedidos de prueba</h3>${orders.length?orders.map(o=>`<div class="order"><b>${esc(o.id)}</b><p>${esc(new Date(o.date).toLocaleDateString('es-BO'))} · ${esc(o.city)} · ${money(o.total)} · ${o.items.reduce((s,x)=>s+x.n,0)} unidades</p><small>Pedido de demostración · Sin despacho</small></div>`).join(''):'<p>Aún no tienes pedidos de prueba.</p>'}<button class="secondary full" data-action="favorites">Ver mis favoritos</button>${orders.length?'<button class="textbtn" data-action="clear-orders">Eliminar historial local</button>':''}`,'account')}
function locationPanel(){
  const branches=Array.isArray(shared.branches)&&shared.branches.length>1?shared.branches:null;
  panel('Elige tu sucursal y ciudad',`<p>Selecciona la sucursal de atención o la ciudad para simular la entrega.</p><form id="city-form">
    ${branches?`<label for="branch-select">Sucursal</label><select id="branch-select">${branches.map(b=>`<option value="${esc(b.id)}" ${b.id===shared.branch?.id?'selected':''}>${esc(b.name)} (${esc(b.city)})</option>`).join('')}</select>`:''}
    <label for="city-select">Ciudad</label><select id="city-select">${cities.map(c=>`<option ${c===city?'selected':''}>${c}</option>`).join('')}</select><button class="primary full">Guardar ubicación</button></form>`,'location');
}
function support(id) {
  const product=byId(id);
  const contact=commerce.settings(shared.content).contact;
  const {name,city:branchCity}=shared.branch;
  const whatsapp=/^\+?[1-9][0-9]{6,14}$/.test(contact.whatsapp)?contact.whatsapp.replace(/\D/g,''):'';
  const phone=/^\+?[0-9][0-9 ()-]{5,22}$/.test(contact.phone)?contact.phone.replace(/[^+0-9]/g,''):'';
  const message=product
    ? 'Hola, quisiera consultar la disponibilidad de '+product.name+' ('+product.format+').'
    : 'Hola, quisiera consultar la disponibilidad de un producto.';
  const channels=whatsapp||phone
    ? `<div class="support-links">${whatsapp?`<a class="primary" href="https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}" target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>`:''}${phone?`<a class="secondary" href="tel:${phone}">Llamar a la farmacia</a>`:''}</div>`
    : '<div class="support-unavailable"><b>Contacto por configurar</b><p>En esta tienda de demostración, puedes revisar la disponibilidad en el catálogo.</p></div>';
  panel('Atención al cliente',`<div class="support-branch">${icon('store')}<div><b>${esc(name)}</b><p>${esc(branchCity)}, Bolivia</p></div></div>
    ${product?`<div class="support-product"><b>${esc(product.name)}</b><p>${esc(product.format)}</p><span>${product.stock>0?'Disponibilidad en catálogo: '+product.stock+' unidades':'Agotado en el catálogo'}</span></div>`
      : '<div class="support-catalog"><p>Consulta disponibilidad desde la ficha de cada producto.</p><button class="textbtn" data-action="browse">Consultar catálogo</button></div>'}
    ${channels}<div class="support-hours"><h3>Horario de atención</h3><p>${esc(contact.hours||'Por configurar')}</p></div>`,'support');
}
function help(){panel('Ayuda y servicios',`<h3>¿Puedo comprar realmente?</h3><p>No. La tienda comparte existencias con el panel administrativo. Los pagos y envíos son demostrativos.</p><h3>¿Cómo se determina el precio?</h3><p>Hay referencias de tiendas bolivianas y valores de ejemplo. Los precios son referenciales o simulados.</p><h3>¿Cómo consulto medicamentos?</h3><p>El catálogo tiene un flujo de consulta informativo. No transmite datos de salud. Para atención real, acude a una farmacia habilitada.</p><h3>Entrega y retiro</h3><p>Son opciones de simulación configurables. El prototipo no ofrece servicios de emergencia ni atención sanitaria real.</p>`,'help')}
function about(){panel('Acerca del catálogo',`<p>Concepto ficticio diseñado para un e-commerce de farmacia en Bolivia. Los envases son ilustraciones locales, no fotografías oficiales.</p><h3>Referencias</h3><p><a href="https://farmacorp.com/" target="_blank" rel="noopener">Farmacorp ↗</a><br><a href="https://www.farmaciaschavez.com.bo/" target="_blank" rel="noopener">Farmacias Chávez ↗</a><br><a href="https://farmaciaecofarma.com.bo/subcategorias/1" target="_blank" rel="noopener">Ecofarma ↗</a></p><p>Consulta de referencia: 14/12/2026. Stock, cobertura y descuentos demostrativos; sin conexión a comercios externos.</p><button class="secondary full" data-action="close">Cerrar</button>`,'about')}
function openCampaign(destination) {
  if (destination === 'solar') {
    reset();
    state.cat = 'dermo';
    state.query = 'solar';
    $('#search').value = 'solar';
    render();
    go();
  } else if (destination === 'offers') {
    actions.offers();
  } else if (destination === 'all' || cats.some(([id]) => id === destination)) {
    choose(destination);
  }
}
const actions={support,campaign:openCampaign,home:()=>{close();reset();window.scrollTo({top:0,behavior:scrollBehavior()})},all:()=>{close();choose('all')},browse:()=>{close();choose('all')},favorites:()=>{close();reset();state.fav=true;render();go()},offers:()=>{close();reset();state.sale=true;render();go()},reset:()=>{reset();go()},more:()=>{state.limit+=12;render()},filters:()=>{const open=$('#filters').classList.toggle('open');$('.filter-toggle').setAttribute('aria-expanded',String(open))},cart:showCart,checkout,confirm:confirmOrder,close,account,location:locationPanel,help,about,'remove-coupon':()=>{coupon='';showCart()},'clear-orders':()=>{panel('Eliminar historial local','<p>Se eliminarán los pedidos de prueba guardados en este navegador.</p><button class="primary full" data-action="confirm-clear">Eliminar historial</button><button class="secondary full" data-action="account">Cancelar</button>','clear')},'confirm-clear':()=>{orders=[];save('orders',orders);account();notify('Historial eliminado')}};
document.addEventListener('click',e=>{let b=e.target.closest('[data-action],[data-cat],[data-detail],[data-fav],[data-add],[data-consult],[data-qty],[data-remove],[data-support],[data-clear-filter]');if(!b||b.disabled)return;let d=b.dataset;e.preventDefault();if(d.clearFilter){if(d.clearFilter==='cat')state.cat='all';if(d.clearFilter==='query'){state.query='';$('#search').value='';}if(d.clearFilter==='sale')state.sale=false;if(d.clearFilter==='stock')state.stock=false;if(d.clearFilter==='fav')state.fav=false;if(d.clearFilter==='max')state.max=maxBound;state.limit=12;render();return;}if(d.action)actions[d.action]?.(d.destination);else if(d.cat)choose(d.cat);else if(d.detail)detail(d.detail);else if(d.support)support(d.support);else if(d.fav){let detailView=view==='detail';toggleFav(d.fav);if(detailView)detail(d.fav)}else if(d.add)add(d.add);else if(d.consult)consult(d.consult);else if(d.qty)qty(d.qty,Number(d.delta));else if(d.remove){delete cart[d.remove];counts();showCart()}});
document.addEventListener('submit',async e=>{if(e.target.id==='search-form'){e.preventDefault();state.cat='all';state.fav=false;state.sale=false;state.stock=false;state.max=maxBound;state.query=$('#search').value.trim();state.limit=12;render();go()}else if(e.target.id==='coupon-form'){e.preventDefault();let code=$('#coupon').value.trim().toUpperCase();coupon=['FARMACIA10','AURORA10'].includes(code)?code:'';showCart();notify(coupon?'Cupón aplicado: 10% demo':'Cupón no válido')}else if(e.target.id==='city-form'){e.preventDefault();const branchSelect=$('#branch-select');if(branchSelect&&branchSelect.value!==shared.branch?.id){try{await data.setBranch(branchSelect.value);save('branch',branchSelect.value);city=data.current.branch?.city||$('#city-select').value;save('city',city);updatePublic();close();notify('Sucursal cambiada a '+data.current.branch?.name)}catch(err){notify(err.message)}return}city=$('#city-select').value;save('city',city);counts();close();notify('Ubicación guardada')}});
document.addEventListener('change',e=>{let t=e.target;if(t.name==='catfilter'){state.cat=t.value;state.limit=12;render()}else if(t.id==='in-stock'){state.stock=t.checked;state.limit=12;render()}else if(t.id==='on-sale'){state.sale=t.checked;state.limit=12;render()}else if(t.id==='sort'){state.sort=t.value;render()}else if(t.id==='delivery-mode'){mode=t.value;showCart()}});$('#price-range').addEventListener('input',e=>{state.max=Number(e.target.value)*100;state.limit=12;render()});
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[el.dataset.icon]||icons.grid}</svg>`);$('#category-grid').innerHTML = cats.map(([id,name,ic,illustration]) => {
  const product = illustration && byId(illustration);
  return `<button class="category-card${product ? ' featured' : ''}" data-cat="${id}">
    ${product ? `<img src="${esc(product.image)}" alt="" width="320" height="270">` : icon(ic)}<b>${name}</b>
  </button>`;
}).join('');
$('#category-filters').innerHTML=[['all','Todas'],...cats].map(([id,name])=>`<label><input type="radio" name="catfilter" value="${id}"> ${name}</label>`).join('');

function updatePublic() {
  const wasAtMax = state.max >= maxBound;
  syncPublic();
  maxBound = catalogMax();
  if (wasAtMax) state.max = maxBound;
  cart = Object.fromEntries(Object.entries(cart)
    .filter(([id])=>byId(id)?.stock>0 && !byId(id).consult)
    .map(([id,qty])=>[id,Math.min(qty,byId(id).stock)]));
  render();
  if (view==='cart') showCart();
}
updatePublic();
const linkedProduct=new URLSearchParams(location.search).get('producto');
if (linkedProduct&&byId(linkedProduct)) detail(linkedProduct);
data.subscribe(updatePublic);
})().catch(error => {
  const grid = document.querySelector('#product-grid');
  grid.textContent = error.message;
  grid.classList.add('empty');
});
