'use strict';
(async function () {
const A=window.Aurora,$=s=>document.querySelector(s),money=n=>'Bs '+(n/100).toLocaleString('es-BO',{minimumFractionDigits:2,maximumFractionDigits:2}),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const data=await window.FarmaciaData.open(true);
let db=data.current.state,page='dashboard',query='',filter='all',cart=[],timer,stream,scanTimer;const p=id=>A.product(db,id),sum=(a,f)=>a.reduce((n,x)=>n+f(x),0),avail=id=>A.stock(db,id,true),days=l=>Math.round((Date.parse(l.expiry)-Date.parse(A.date()))/86400000),low=()=>db.products.filter(x=>avail(x.id)<=x.min),expiring=()=>db.lots.filter(l=>l.qty&&days(l)<=30).sort((a,b)=>days(a)-days(b));
const commerce=window.FarmaciaCommerce, editor=window.FarmaciaEditor;
const {displayBrand}=commerce;
let saleSelection='', saleQty=1, saleCustomer='Consumidor final', saleRx='';
const groups=[['General',[['dashboard','Resumen','grid'],['alerts','Alertas','bell']]],['Operaciones',[['inventory','Inventario','box'],['kardex','Kardex','list'],['purchases','Compras','truck'],['sales','Ventas y caja','cart'],['suppliers','Proveedores','users']]],['Comercio',[['offers','Ofertas','tag'],['content','Editor comercial','edit']]],['Red de salud',[['network','Banco de medicamentos','network'],['rx','Recetas digitales','file']]]];
const icons={grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',bell:'<path d="M5 17h14l-2-4V8a5 5 0 0 0-10 0v5zM10 21h4"/>',box:'<path d="m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10"/>',list:'<path d="M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1"/>',truck:'<path d="M2 5h12v12H2zM14 9h4l4 5v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',cart:'<path d="M2 3h3l3 12h11l3-9H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>',users:'<circle cx="9" cy="7" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2M17 4a3 3 0 0 1 0 6m2 3q3 2 3 7"/>',tag:'<path d="M3 3h9l9 9-9 9-9-9z"/><circle cx="8" cy="8" r="1"/>',edit:'<path d="m4 16 12-12 4 4-12 12H4zM14 6l4 4"/>',network:'<circle cx="12" cy="4" r="2"/><circle cx="4" cy="19" r="2"/><circle cx="20" cy="19" r="2"/><path d="M12 6v7M4 17v-4h16v4"/>',file:'<path d="M5 2h9l5 5v15H5zM14 2v6h5M8 13h8M8 17h6"/>'};
const svg=i=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[i]}</svg>`;
const button=(label,action,cls='',id='')=>`<button type="button" class="btn ${cls}" data-act="${action}" data-id="${esc(id)}">${label}</button>`;
const tag=(label,cls='')=>`<span class="tag ${cls}">${esc(label)}</span>`;
const head=(title,desc,action='')=>`<div class="pagehead"><div><h1 tabindex="-1">${title}</h1><p>${desc}</p></div>${action}</div>`;
const numericColumns = new Set(['Cantidad', 'Físico', 'Vendible', 'Saldo físico', 'Precio', 'Precio normal', 'Oferta', 'Subtotal', 'Importe', 'Total', 'Total ilustrativo']);
function table(headers, rows) {
  const numeric = headers.map(header => numericColumns.has(header) ? ' class="numeric"' : '');
  const heading = headers.map((header, index) => `<th scope="col"${numeric[index]}>${header}</th>`).join('');
  const body = rows.length
    ? rows.map(row => `<tr>${row.map((value, index) => `<td${numeric[index]}>${value}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${headers.length}" class="empty">Sin registros para mostrar</td></tr>`;
  return `<div class="tablewrap" tabindex="0" aria-label="Tabla desplazable"><table><thead><tr>${heading}</tr></thead><tbody>${body}</tbody></table></div>`;
}
const prod=x=>`<div class="prod"><img src="${x.image}" alt=""><div><b>${esc(x.name)}</b><small>${esc(x.id)} · ${esc(displayBrand(x.brand))}</small></div></div>`;
const search=(placeholder='Buscar por producto, marca o código')=>`<input class="search" id="query" type="search" placeholder="${placeholder}" aria-label="Buscar" value="${esc(query)}">`;
const match=x=>norm([x.name,displayBrand(x.brand),x.id,x.barcode].join(' ')).includes(norm(query));
const f=(label,name,value='',type='text',extra='')=>`<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra} required></label>`;
const select=(label,name,opts,selected='')=>`<label class="field">${label}<select name="${name}" ${name==='rx'?'':'required'}>${opts.map(([v,t])=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
const form=(id,body,label='Guardar')=>`<form id="${id}"><div class="formgrid">${body}</div><div class="actions"><button class="btn primary">${label}</button></div></form>`;
const displayDate = value => value ? (value.length === 10 ? value : A.businessDate(value)).split('-').reverse().join('/') : '—';
function notify(t,error=false){let e=$('#toast');e.textContent=t;e.className='show'+(error?' error':'');let m=$('#modal-message');if(m){m.textContent=t;m.hidden=false;m.dataset.error=String(error)}clearTimeout(timer);timer=setTimeout(()=>e.className='',3500)}
async function commit(operation, input, refreshView=true) {
  const result = await data.update(operation,input);
  db = data.current.state;
  if (refreshView) render();
  return result;
}
function go(id) {
  page=id; query=''; filter='all';
  render();
  window.scrollTo(0,0);
  $('#content h1')?.focus({preventScroll:true});
}
function nav() {
  const active=groups.find(([,items])=>items.some(([id])=>id===page));
  $('#nav').innerHTML=`<div class="nav-categories"><div class="nav-inner">${groups.map(([title,items])=>
    `<button data-act="nav" data-id="${items[0][0]}" aria-pressed="${items===active[1]}">${title}</button>`).join('')}</div></div>
    <div class="nav-modules"><div class="nav-inner">${active[1].map(([id,label,icon])=>
    `<button data-act="nav" data-id="${id}" ${id===page?'aria-current="page"':''}>${svg(icon)}<span>${label}</span></button>`).join('')}</div></div>`;
  const {branch}=data.current;
  $('#branch-name').textContent=branch.name;
  $('#branch-city').textContent=branch.city;
  $('#badge').textContent=low().length+expiring().length;
}
function filterTabs(options) {
  return `<div class="filter-tabs" aria-label="Filtrar registros">${options.map(([id,label,count])=>
    `<button type="button" data-act="filter-tab" data-id="${id}" aria-pressed="${filter===id}">${label}${count===undefined?'':` <span>${count}</span>`}</button>`).join('')}</div>`;
}
function summaryLine(items) {
  return `<dl class="summary-line">${items.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}
function alertList(kind = 'all') {
  const lotRow = (lot, expired) => `<div class="alertrow ${expired ? 'critical' : ''}">
    <span class="alerticon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></svg></span>
    <div><b>${esc(p(lot.id).name)}</b><small>${esc(lot.lot)} · ${lot.qty} unidades · ${displayDate(lot.expiry)}</small></div>
    ${tag(expired ? 'Vencido' : 'Vence en ' + days(lot) + ' días', expired ? 'bad' : 'warn')}
  </div>`;
  const stockRow = (product, empty) => `<div class="alertrow ${empty ? 'critical' : ''}">
    <span class="alerticon" aria-hidden="true">${empty ? '×' : '↓'}</span>
    <div><b>${esc(product.name)}</b><small>Disponible ${avail(product.id)} · mínimo ${product.min}</small></div>
    ${tag(empty ? 'Agotado' : 'Bajo stock', empty ? 'bad' : 'warn')}
  </div>`;
  const lots = expiring();
  const products = low();
  if(kind==='expired') return lots.filter(lot=>days(lot)<0).map(lot=>lotRow(lot,true));
  if(kind==='empty') return products.filter(product=>!avail(product.id)).map(product=>stockRow(product,true));
  if(kind==='due') return lots.filter(lot=>days(lot)>=0).map(lot=>lotRow(lot,false));
  if(kind==='low') return products.filter(product=>avail(product.id)).map(product=>stockRow(product,false));
  return [
    ...lots.filter(lot => days(lot)<0).map(lot => lotRow(lot,true)),
    ...products.filter(product => !avail(product.id)).map(product => stockRow(product,true)),
    ...lots.filter(lot => days(lot)>=0).map(lot => lotRow(lot,false)),
    ...products.filter(product => avail(product.id)).map(product => stockRow(product,false))
  ];
}
function dashboard() {
  const series=Array.from({length:7},(_,index)=>{
    const date=A.date(index-6);
    const sales=db.sales.filter(sale=>A.businessDate(sale.at)===date);
    return {date, sales, amount:sum(sales,sale=>sale.total)};
  });
  const last=series.at(-1);
  const weekly=sum(series,day=>day.amount);
  const max=Math.max(1,...series.map(day=>day.amount));
  const values=series.map((day,index)=>[15+95*index,148-day.amount/max*112]);
  const points=values.map(([x,y])=>x+','+y).join(' ');
  const out=db.products.filter(item=>avail(item.id)===0).length;
  const lowCount=low().length-out;
  const good=db.products.length-lowCount-out;
  const label=date=>date.slice(8)+'/'+date.slice(5,7);
  const chart=`<div class="period-chart">
    <svg viewBox="0 0 600 160" preserveAspectRatio="none" role="img" aria-label="${series.map(day=>label(day.date)+': '+money(day.amount)).join('; ')}">
      <path class="plot-grid" d="M0 36H600 M0 92H600 M0 148H600"/>
      <polygon class="plot-area" points="15,148 ${points} 585,148"/>
      <polyline class="plot-line" points="${points}"/>
      ${values.map(([x,y],index)=>`<circle class="plot-point" cx="${x}" cy="${y}" r="4"><title>${label(series[index].date)} · ${money(series[index].amount)}</title></circle>`).join('')}
    </svg>
    <div class="chart-days">${series.map(day=>`<span>${label(day.date)}</span>`).join('')}</div>
  </div>`;
  return head('Centro de operaciones',esc(data.current.branch.name)+' · '+label(series[0].date)+' al '+label(last.date),
      `<div class="tools">${button('Registrar compra','purchase')}${button('Abrir caja','nav','primary','sales')}</div>`)
    + `<div class="operations-overview">
      <section class="sales-surface" aria-labelledby="surface-title">
        <div class="sales-heading"><div><h2 id="surface-title">Ventas de los últimos 7 días</h2><strong>${money(weekly)}</strong></div>
          <div class="sales-today"><span>Hoy</span><b>${money(last.amount)}</b><small>${last.sales.length} operaciones</small></div></div>
        ${chart}
      </section>
      <section class="operations-stock" aria-label="Inventario y alertas">
        <h2>Estado de existencias</h2>
        <p><b>${sum(db.products,item=>avail(item.id))}</b> unidades vendibles</p>
        <div class="distribution" aria-hidden="true"><span style="--part:${good}"></span><span style="--part:${lowCount}"></span><span style="--part:${out}"></span></div>
        ${summaryLine([['Disponibles',good],['Bajo stock',lowCount],['Agotados',out]])}
        <div class="priority-heading"><h2>Atención prioritaria</h2>${button('Ver bandeja','nav','','alerts')}</div>
        ${alertList().slice(0,3).join('')||'<p class="empty">Sin incidencias pendientes</p>'}
      </section>
    </div>
    <section class="module-section"><div class="toolbar"><h2>Actividad reciente</h2>${button('Abrir Kardex','nav','','kardex')}</div>${moveTable(db.moves.slice(0,6))}</section>`;
}
function moveTable(rows){return table(['Fecha','Producto','Lote','Movimiento','Cantidad','Saldo físico','Referencia'],rows.map(m=>[displayDate(m.at),esc(p(m.product).name),esc(m.lot),tag(m.type,m.type==='Venta'?'movement-sale':m.type==='Compra'?'movement-purchase':m.type.startsWith('Baja:')?'movement-adjust':'neutral'),`<b>${m.delta>0?'+':''}${m.delta}</b>`,m.balance,esc(m.ref)]))}
function inventory(){let rows=db.products.filter(match).filter(x=>filter==='all'||(filter==='low'&&avail(x.id)>0&&avail(x.id)<=x.min)||(filter==='empty'&&!avail(x.id))||(filter==='expired'&&db.lots.some(l=>l.id===x.id&&l.qty&&days(l)<0)));return head('Inventario','Existencias físicas y vendibles, con control por lote y vencimiento.',button('+ Entrada de inventario','purchase','primary'))+`<div class="module-section inventory-bench"><div class="toolbar">${search()}<div class="tools"><select id="filter" aria-label="Estado"><option value="all">Todos los estados</option><option value="low" ${filter==='low'?'selected':''}>Bajo stock</option><option value="empty" ${filter==='empty'?'selected':''}>Agotados</option><option value="expired" ${filter==='expired'?'selected':''}>Con vencidos</option></select>${button('Escanear código','scan','','purchase')}</div></div><p class="sub">${rows.length} productos · stock vendible excluye lotes vencidos.</p>${table(['Producto','Código demo','Físico','Vendible','Próx. vencimiento','Precio','Estado','Acciones'],rows.map(x=>[prod(x),esc(x.barcode),A.stock(db,x.id),`<b>${avail(x.id)}</b>`,displayDate(db.lots.filter(l=>l.id===x.id&&l.qty&&days(l)>=0).map(l=>l.expiry).sort()[0]),x.price?money(A.price(x)):'Consultar',!avail(x.id)?tag('Agotado','bad'):avail(x.id)<=x.min?tag('Bajo stock','warn'):tag('Disponible'),`<div class="tools">${button('Lotes','lots','',x.id)}${button('Editar','edit','',x.id)}</div>`]))}</div>`}
function alerts() {
  const groups=[['expired','Vencidos'],['empty','Agotados'],['due','Próximos a vencer'],['low','Bajo stock']];
  const visible=alertList(filter);
  return head('Bandeja de incidencias','Revisa por gravedad el stock vendible y los vencimientos.')
    + `<section class="module-section">${filterTabs([['all','Todas',alertList().length],...groups.map(([id,name])=>[id,name,alertList(id).length])])}
      <div class="incident-list">${visible.join('')||'<p class="empty">Sin incidencias en este grupo.</p>'}</div></section>`;
}
function kardex() {
  const rows=db.moves.filter(move=>norm([p(move.product).name,move.product,move.lot,move.ref].join(' ')).includes(norm(query)));
  const visible=rows.filter(move=>filter==='all'||(filter==='in'&&move.delta>0)||(filter==='sale'&&move.type==='Venta')||(filter==='down'&&move.type.startsWith('Baja:')));
  return head('Kardex','Historial de existencias por producto, lote y referencia.',button('Exportar CSV','export'))
    + `<section class="module-section"><div class="toolbar">${search('Buscar producto, lote o referencia')}</div>
    ${filterTabs([['all','Todos'],['in','Entradas'],['sale','Salidas'],['down','Bajas']])}
    ${summaryLine([['Movimientos',visible.length],['Unidades de entrada',sum(visible.filter(item=>item.delta>0),item=>item.delta)],['Unidades de salida',-sum(visible.filter(item=>item.delta<0),item=>item.delta)]])}
    ${moveTable(visible)}</section>`;
}
function purchaseTable(rows, showSupplier = true) {
  const headers=['Referencia','Fecha',...(showSupplier?['Proveedor']:[]),'Producto','Lote','Cantidad','Total'];
  return table(headers,rows.map(item=>[esc(item.ref),displayDate(item.at),...(showSupplier?[esc(item.supplier)]:[]),esc(p(item.id).name),esc(item.lot),item.qty,money(item.total)]));
}
function purchases() {
  return head('Compras','Recepciones registradas y trazabilidad de los lotes.',button('Nueva compra','purchase','primary'))
    + `<section class="module-section purchase-ledger">${summaryLine([['Importe acumulado',money(sum(db.purchases,item=>item.total))],['Recepciones',db.purchases.length],['Unidades recibidas',sum(db.purchases,item=>item.qty)]])}
    <h2>Historial de recepciones</h2>${purchaseTable(db.purchases)}</section>`;
}
function suppliers() {
  const rows=db.suppliers.map(name=>{
    const purchases=db.purchases.filter(item=>item.supplier===name);
    return [`<b>${esc(name)}</b>`,tag('Distribuidor demo','neutral'),purchases.length,purchases[0]?displayDate(purchases[0].at):'—',button('Ver historial','supplier-detail','',name)];
  });
  return head('Directorio de proveedores','Consulta recepciones y actividad por distribuidor.',button('Nuevo proveedor','supplier','primary'))
    + `<section class="module-section">${table(['Empresa','Tipo','Recepciones','Última compra','Detalle'],rows)}</section>`;
}
function saleResults() {
  const matches=db.products.filter(match);
  const visible=matches.slice(0, query ? 24 : 8);
  if (!visible.some(item=>item.id===saleSelection && avail(item.id) && A.price(item))) {
    saleSelection=visible.find(item=>avail(item.id) && A.price(item))?.id || '';
  }
  return visible.length ? `<div class="pos-result-meta">${visible.length} de ${matches.length} productos</div>`
    + visible.map(item=>`<label class="pos-product">
      <input type="radio" name="id" value="${esc(item.id)}" ${saleSelection===item.id?'checked':''} ${!avail(item.id)||!A.price(item)?'disabled':''} required>
      ${prod(item)}<span class="pos-item-meta"><b>${A.price(item)?money(A.price(item)):'Sin precio'}</b><small>${avail(item.id)} disp.${item.consult?' · Receta':''}</small></span>
    </label>`).join('')
    : '<p class="empty">No se encontraron productos. Prueba por nombre o SKU.</p>';
}
function saleLines() {
  if (!cart.length) return '<div class="ticket-empty"><div aria-hidden="true">'+svg('cart')+'</div><b>El ticket está vacío</b><p>Selecciona un producto o escanea un código.</p></div>';
  return cart.map(line=>{
    const item=p(line.id);
    return `<div class="ticket-line">${prod(item)}
      <label class="field"><span>Cantidad</span><input class="ticket-quantity" aria-label="Cantidad de ${esc(item.name)}" data-ticket-qty="${esc(item.id)}" type="number" min="1" max="${avail(item.id)}" step="1" value="${line.qty}"></label>
      <div class="ticket-price"><b>${money(A.price(item)*line.qty)}</b>${button('Quitar','remove-cart','danger',line.id)}</div>
    </div>`;
  }).join('');
}
function sales() {
  const total=sum(cart,line=>A.price(p(line.id))*line.qty);
  const units=sum(cart,line=>line.qty);
  const recipes=db.rx.filter(r=>r.status==='validada').map(r=>[r.id,r.id+' · '+p(r.product).name]);
  const results=saleResults();
  return head('Ventas y caja','Punto de venta de mostrador. El stock se descuenta por vencimiento más próximo (FEFO).')
    + `<div class="pos-layout">
      <section class="card pos-catalog" aria-labelledby="pos-catalog-title">
        <h2 id="pos-catalog-title">Productos</h2>
        <div class="scanline"><input id="sale-code" placeholder="SKU o código de barras" aria-label="SKU o código de barras">${button('Añadir por código','sale-code')}${button('Escáner','scan','','sale')}</div>
        ${search('Buscar por nombre, marca o código')}
        <form id="cart-form">
          <div class="pos-results" id="pos-results">${results}</div>
          <div class="pos-add">${f('Cantidad','qty',saleQty,'number','min="1" step="1"')}<button class="btn primary" ${saleSelection?'':'disabled'}>Añadir al ticket</button></div>
        </form>
      </section>
      <section class="card pos-ticket" aria-labelledby="ticket-title">
        <header class="ticket-head"><h2 id="ticket-title">Ticket actual</h2><span>${units} ${units===1?'unidad':'unidades'}</span></header>
        <div class="ticket-lines">${saleLines()}</div>
        ${form('sale-form', select('Cliente','customer',(db.customers||['Consumidor final','Cliente genérico']).map(name=>[name,name]),saleCustomer)
          + select('Receta de prueba','rx',[['','Sin receta'],...recipes],saleRx)
          + `<div class="ticket-total"><span>Total a cobrar</span><strong>${money(total)}</strong></div>`,'Registrar cobro demo')}
        <p class="sub">Cobro simulado. Los productos de consulta requieren una receta demo compatible.</p>
      </section>
    </div>
    <section class="module-section"><h2>Historial de ventas</h2>${table(['Referencia','Fecha','Canal','Cliente','Total','Recibo'],db.sales.map(x=>[esc(x.ref),displayDate(x.at),esc(x.channel),esc(x.customer),money(x.total),button('Ver recibo','receipt','',x.ref)]))}</section>`;
}
function offers() {
  const active=db.products.filter(item=>item.offer>0);
  const rows=db.products.filter(match).filter(item=>filter!=='active'||item.offer>0);
  return head('Ofertas y precios','Consulta los descuentos publicados en la tienda.')
    + `<section class="module-section offers-ledger"><div class="toolbar">${search()}${filterTabs([['all','Catálogo',db.products.length],['active','En oferta',active.length]])}</div>
    ${table(['Producto','Precio normal','Oferta','Descuento','Estado','Acción'],rows.map(item=>[prod(item),money(item.price),item.offer?money(item.offer):'—',item.offer?'−'+Math.round((1-item.offer/item.price)*100)+'%':'—',item.offer?tag('Publicada'):tag('Sin oferta','neutral'),button('Editar precio','edit','',item.id)]))}</section>`;
}
function content() {
  return head('Editor comercial','Personaliza el aspecto de la tienda y prepara cada campaña.',
    '<a class="btn" href="index.html" target="_blank" rel="noopener">Ver tienda pública</a>')
    + editor.render(db.content,esc);
}
function network() {
  const count=quantity=>quantity?tag(String(quantity)):tag('Agotado','neutral');
  return head('Banco de medicamentos','Disponibilidad de la sucursal y comparación con establecimientos ficticios.')
    + `<section class="module-section"><div class="toolbar">${search('Buscar medicamento o código')}<span class="tag neutral">Sedes externas simuladas</span></div>
      ${table(['Medicamento',esc(data.current.branch.name),'Farmacia Demo Norte','Farmacia Demo Sur'],db.products.filter(item=>item.category==='medicamentos'&&match(item)).map(item=>{const index=db.products.indexOf(item);return [prod(item),count(avail(item.id)),count((index*7+3)%21),count((index*5+1)%14)];}))}</section>`;
}
function rx() {
  const states=[['pendiente','Pendientes'],['validada','Validadas'],['utilizada','Utilizadas']];
  const list=db.rx.filter(item=>filter==='all'||item.status===filter);
  return head('Recetas digitales','Bandeja de solicitudes ficticias para revisión farmacéutica.')
    + `<section class="module-section">${filterTabs([['all','Todas',db.rx.length],...states.map(([id,label])=>[id,label,db.rx.filter(item=>item.status===id).length])])}
      ${table(['Solicitud','Origen ficticio','Producto','Cantidad','Estado','Revisión'],list.map(item=>[esc(item.id),esc(item.origin),esc(p(item.product).name),item.qty,tag(item.status,item.status==='pendiente'?'warn':item.status==='utilizada'?'neutral':''),button('Ver solicitud','rx-detail','',item.id)]))}</section>`;
}
function rxDetail(id){
  const item=db.rx.find(recipe=>recipe.id===id);
  modal('Solicitud '+item.id,`<p>${esc(item.origin)}</p><p><b>${esc(p(item.product).name)}</b> · ${item.qty} unidades</p>
  <p class="notice">Solicitud ficticia · ${esc(item.status)}</p>${item.status==='pendiente'?button('Validar receta demo','validate-rx','primary',item.id):''}`);
}
const views={dashboard,inventory,alerts,kardex,purchases,suppliers,sales,offers,content,network,rx};
function render(){
  commerce.applyBrand(commerce.settings(db.content),true);
  nav();
  $('#content').innerHTML=views[page]();
  if(page==='content') editor.preview();
  if(page==='sales') $('#sale-form button[type=submit], #sale-form .actions button').disabled=!cart.length;
}
function modal(title,html){stopCamera();$('#modal-title').textContent=title;$('#modal-body').innerHTML=html+'<p id="modal-message" class="sub" role="status" hidden></p>';if(!$('#modal').open)$('#modal').showModal()}
function close(){stopCamera();$('#modal').close()}
function purchaseModal(id=''){let opts=db.products.map(x=>[x.id,x.name+' · '+x.id]);if(id)opts.sort((a,b)=>Number(b[0]===id)-Number(a[0]===id));modal('Registrar compra / recepción',`<p class="sub">Selecciona producto o lee un código para autocompletarlo.</p><div class="scanline"><input id="purchase-code" placeholder="SKU o código demo" aria-label="Código de producto">${button('Buscar código','purchase-code')}${button('Cámara','scan','','purchase')}</div>${form('purchase-form',select('Producto','id',opts)+select('Proveedor','supplier',db.suppliers.map(s=>[s,s]))+f('Lote','lot','','text','maxlength="50"')+f('Vencimiento','expiry',A.date(180),'date',`min="${A.date()}"`)+f('Cantidad','qty',1,'number','min="1" step="1"')+f('Costo unitario (Bs)','cost',id?((p(id).price*.65)/100).toFixed(2):0,'number','min="0" step="0.01"'),'Registrar entrada')}`)}
function editModal(id){let x=p(id);modal('Editar producto',prod(x)+form('edit-form',`<input type="hidden" name="id" value="${esc(id)}">`+f('Nombre','name',x.name,'text','maxlength="120"')+f('Precio normal (Bs)','price',x.price/100,'number','min="0" step="0.01"')+f('Precio oferta (0 = sin oferta)','offer',x.offer/100,'number','min="0" step="0.01"')+f('Stock mínimo','min',x.min,'number','min="0" step="1"')+'<label class="field full">Imagen del producto<input type="file" name="productImage" accept="image/jpeg,image/png,image/webp"></label>'))}
function lots(id){let x=p(id);modal('Lotes · '+x.name,`<p class="sub">Físico ${A.stock(db,id)} · Vendible ${avail(id)}</p>`+table(['Lote','Vencimiento','Cantidad','Estado','Acción'],db.lots.filter(l=>l.id===id).map(l=>[esc(l.lot),displayDate(l.expiry),l.qty,tag(days(l)<0?'Vencido':days(l)<=30?'Próximo':'Vigente',days(l)<0?'bad':days(l)<=30?'warn':''),l.qty?`<button class="btn danger" data-act="adjust" data-id="${esc(id)}" data-lot="${esc(l.lot)}">Baja</button>`:'—']))+`<div class="actions">${button('+ Entrada','purchase','primary',id)}</div>`)}
function addCart(id,qty=1){let x=p(id),old=cart.find(z=>z.id===id);if(!Number.isSafeInteger(qty)||qty<1||qty+(old?.qty||0)>avail(id))throw Error('Cantidad supera stock vendible o es inválida');if(!A.price(x))throw Error('Precio pendiente');if(old)old.qty+=qty;else cart.push({id,qty});render();notify('Producto añadido')}
function findCode(v){let x=A.code(db,v);if(!x)throw Error('Código no registrado. Prueba DEMO00001 o FA-001.');return x}
function applyCode(v,mode){let x=findCode(v);if(mode==='sale'){close();addCart(x.id)}else{purchaseModal(x.id);notify('Producto autocompletado')}}
function stopCamera(){clearInterval(scanTimer);stream?.getTracks().forEach(t=>t.stop());stream=null}
async function camera(mode){modal('Lectura de códigos',`<p class="sub">Escáner USB: escribe o escanea el código y pulsa Buscar. Cámara: depende de BarcodeDetector y permisos del navegador. <a href="assets/codes/DEMO00001.svg" target="_blank" rel="noopener" style="text-decoration:underline">Abrir QR de prueba ↗</a></p><div class="scanline"><input id="scan-code" placeholder="DEMO00001" aria-label="Código">${button('Buscar','apply-code','primary',mode)}</div><video id="video" autoplay playsinline muted></video><p id="camera-msg" class="sub"></p>`);$('#scan-code').focus();if(!('BarcodeDetector'in window)||!navigator.mediaDevices?.getUserMedia){$('#camera-msg').textContent='Cámara no compatible en este navegador; usa lector USB o entrada manual.';return}try{let detector=new BarcodeDetector({formats:await BarcodeDetector.getSupportedFormats()});let s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});if(!$('#video')||!$('#modal').open){s.getTracks().forEach(t=>t.stop());return}stream=s;$('#video').srcObject=stream;scanTimer=setInterval(async()=>{try{let video=$('#video');if(!video||video.readyState<2)return;let hits=await detector.detect(video);if(hits.length){stopCamera();$('#scan-code').value=hits[0].rawValue;applyCode(hits[0].rawValue,mode)}}catch(e){notify(e.message,true)}},500)}catch(e){if($('#camera-msg'))$('#camera-msg').textContent='No se pudo activar la cámara. Usa entrada manual.'}}
function receipt(id){let x=db.sales.find(s=>s.ref===id);const brand=commerce.settings(db.content);modal('Recibo no fiscal',`<div class="preview"><div class="receipt-brand"><img src="${esc(brand.logo||'assets/favicon.svg')}" alt=""><b>${esc(brand.name)}</b></div><h2>${esc(x.ref)}</h2><p>${displayDate(x.at)} · ${esc(x.channel)} · ${esc(x.customer)}</p>${table(['Producto','Cantidad','Importe'],x.items.map(i=>[esc(i.name),i.qty,money(i.price*i.qty)]))}<p>Subtotal ${money(x.subtotal)} · Descuento ${money(x.discount)} · Envío ${money(x.shipping)}</p><div class="money">${money(x.total)}</div><p class="sub">Recibo simulado, no factura fiscal.</p></div><div class="actions">${button('Imprimir','print','primary')}</div>`)}
function downloadLegacy() {
  const state=localStorage.getItem(A.KEY);
  if (!state) throw Error('Este navegador no contiene un registro anterior.');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([state],{type:'application/json'}));
  link.download='farmacia-registro-anterior.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
function exportCSV(){let safe=v=>'"'+String(v).replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"';let csv='\ufeff'+[['fecha','producto','lote','tipo','cantidad','saldo','referencia'],...db.moves.map(m=>[m.at,m.product,m.lot,m.type,m.delta,m.balance,m.ref])].map(r=>r.map(safe).join(';')).join('\n');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='farmacia-kardex.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
document.addEventListener('click',async e=>{let b=e.target.closest('[data-act]');if(!b)return;let {act,id,lot}=b.dataset;try{switch(act){case'nav':go(id);break;case'filter-tab':filter=id;render();$('.filter-tabs [aria-pressed="true"]')?.focus();break;case'account':modal('Cuenta de administración','<p>Administración de la sucursal. Perfil de demostración.</p>'+(localStorage.getItem(A.KEY)?'<p class="sub">Hay un registro comercial anterior en este navegador.</p>'+button('Descargar registro anterior','legacy-export') : ''));break;case'legacy-export':downloadLegacy();break;case'supplier-detail':modal(id,purchaseTable(db.purchases.filter(item=>item.supplier===id),false));break;case'rx-detail':rxDetail(id);break;case'editor-add':case'editor-remove':case'editor-reset-image':case'editor-reset-logo':case'editor-device':editor.command(act,id);render();if(act==='editor-device') $('.device-switch [aria-pressed=true]')?.focus({preventScroll:true});break;case'purchase':purchaseModal(id);break;case'edit':editModal(id);break;case'lots':lots(id);break;case'adjust':modal('Baja de lote',form('adjust-form',`<input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="lot" value="${esc(lot)}">`+f('Cantidad a retirar','qty',1,'number','min="1" step="1"')+f('Motivo','reason','Vencimiento','text','maxlength="120"'),'Registrar baja'));break;case'supplier':modal('Nuevo proveedor ficticio',form('supplier-form',f('Nombre del proveedor demo','name','','text','maxlength="120"')));break;case'purchase-code':applyCode($('#purchase-code').value,'purchase');break;case'sale-code':applyCode($('#sale-code').value,'sale');break;case'scan':camera(id);break;case'apply-code':applyCode($('#scan-code').value,id);break;case'remove-cart':cart=cart.filter(x=>x.id!==id);render();break;case'validate-rx':await commit('validate-rx',{id});close();notify('Receta ficticia validada');break;case'receipt':receipt(id);break;case'print':window.print();break;case'export':exportCSV();break}}catch(err){notify(err.message,true)}});
let submitting=false;
document.addEventListener('submit', async e => {
  e.preventDefault();
  if (submitting) return;
  const form=e.target;
  const values=Object.fromEntries(new FormData(form));
  const cents=value=>Math.round(Number(value)*100);
  const button=e.submitter;
  submitting=true;
  if(button) button.disabled=true;
  try {
    switch(form.id) {
      case 'purchase-form':
        await commit('purchase',{...values,qty:Number(values.qty),cost:cents(values.cost)});
        close();
        break;
      case 'edit-form': {
        const { id, name, price, offer, min, productImage }=values;
        const image=productImage?.size ? await editor.prepareImage(productImage,960) : '';
        await commit('edit',{id,name,price:cents(price),offer:cents(offer),min:Number(min),image});
        close();
        break;
      }
      case 'adjust-form':
        await commit('adjust',{...values,qty:Number(values.qty)});
        close();
        break;
      case 'supplier-form':
        await commit('supplier',{name:values.name.trim()});
        close();
        break;
      case 'cart-form':
        addCart(values.id,Number(values.qty));
        $('#cart-form input[name=qty]')?.focus({preventScroll:true});
        return;
      case 'sale-form': {
        const {sale}=await commit('sale',{items:cart,customer:values.customer,rx:values.rx},false);
        cart=[];
        saleQty=1;
        saleRx='';
        render();
        receipt(sale.ref);
        break;
      }
      case 'content-form':
        await commit('commerce',editor.value(),false);
        editor.reset();
        render();
        return notify(data.legacy?'Cambios publicados en este navegador':'Cambios publicados en la tienda');
      default: return;
    }
    notify('Operación registrada');
  } catch(error) { notify(error.message,true); }
  finally {
    if(button?.isConnected) button.disabled=false;
    submitting=false;
  }
});
document.addEventListener('input', e => {
  const input=e.target;
  if (input.closest('#content-form') && input.type!=='file') {
    if (input.tagName!=='SELECT' && input.type!=='checkbox') editor.change(input);
  } else if (page==='sales' && input.closest('#cart-form') && input.name==='qty') {
    saleQty=input.value;
  } else if (input.id==='query') {
    query=input.value;
    if (page==='sales') {
      $('#pos-results').innerHTML=saleResults();
      $('#cart-form button').disabled=!saleSelection;
    } else {
      const position=input.selectionStart;
      $('#content').innerHTML=views[page]();
      $('#query').focus();
      $('#query').setSelectionRange(position,position);
    }
  }
});

document.addEventListener('change', async e => {
  const input=e.target;
  try {
    if (input.closest('#content-form')) {
      if (input.type==='file') {
        await editor.upload(input);
        if (page==='content') render();
      } else if (editor.change(input)) {
        render();
        $('#banner-select').focus();
      }
    } else if (input.id==='filter') {
      filter=input.value;
      render();
      $('#filter').focus();
    } else if (input.closest('#cart-form') && input.name==='id') {
      saleSelection=input.value;
    } else if (input.closest('#sale-form') && input.name==='customer') {
      saleCustomer=input.value;
    } else if (input.closest('#sale-form') && input.name==='rx') {
      saleRx=input.value;
    } else if (input.dataset.ticketQty) {
      const line=cart.find(item=>item.id===input.dataset.ticketQty);
      const quantity=Number(input.value);
      if (!Number.isSafeInteger(quantity)||quantity<1||quantity>avail(line.id)) {
        input.value=line.qty;
        throw Error('Cantidad inválida o superior al stock vendible.');
      }
      line.qty=quantity;
      render();
      document.querySelector('[data-ticket-qty="'+line.id+'"]')?.focus({preventScroll:true});
    }
  } catch (error) { notify(error.message,true); }
});

document.addEventListener('keydown', e => {
  if(e.key!=='Enter'||!['sale-code','purchase-code','scan-code'].includes(e.target.id)) return;
  e.preventDefault();
  const mode=e.target.id==='sale-code'?'sale':e.target.id==='purchase-code'?'purchase':$('#modal [data-act="apply-code"]').dataset.id;
  try { applyCode(e.target.value,mode); if (mode==='sale') $('#sale-code')?.focus(); }
  catch(error) { notify(error.message,true); }
});
$('#bell').onclick=()=>go('alerts');
$('#close').onclick=close;
$('#modal').addEventListener('close',stopCamera);
data.subscribe(({state})=>{
  db=state;
  if (!submitting && !$('#modal').open && page!=='content' && !document.activeElement?.matches('input,select')) render();
});
render();
})().catch(error => {
  document.querySelector('#content').textContent = error.message;
});
