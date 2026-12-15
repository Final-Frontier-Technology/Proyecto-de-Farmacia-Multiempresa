/* Aurora: reglas de negocio demostrativas, sin datos personales ni servicios externos. */
(function(root){'use strict';
const KEY='aurora.v2.database', DAY=86400000;
const calendar=new Intl.DateTimeFormat('en',{timeZone:'America/La_Paz',year:'numeric',month:'2-digit',day:'2-digit'});
function businessDate(value){
  const parts=Object.fromEntries(calendar.formatToParts(new Date(value)).map(part=>[part.type,part.value]));
  return parts.year+'-'+parts.month+'-'+parts.day;
}
const date=(offset=0)=>businessDate(Date.now()+offset*DAY);
const copy=x=>JSON.parse(JSON.stringify(x));
const fail=m=>{throw Error(m)};
const int=(n,min=0)=>{if(!Number.isSafeInteger(n)||n<min)fail('Cantidad o importe inválido');return n};
const txt=(v)=>{if(typeof v!=='string'||!v.trim()||v.length>120)fail('Texto obligatorio (máx. 120 caracteres)');return v.trim()};
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const product=(s,id)=>s.products.find(p=>p.id===id)||fail('Producto no encontrado');
const stock=(s,id,available=false)=>s.lots.filter(l=>l.id===id&&(!available||l.expiry>=date())).reduce((n,l)=>n+l.qty,0);
const price=p=>p.offer>0?p.offer:p.price;
const code=(s,v)=>s.products.find(p=>[p.id,p.barcode].some(c=>c.toLowerCase()===String(v).trim().toLowerCase()));
function seed(catalog){let s={version:2,seq:0,products:catalog.map((p,i)=>({...p,barcode:'DEMO'+String(i+1).padStart(5,'0'),min:5,offer:p.old>p.price?p.price:0,price:p.old>p.price?p.old:p.price})),lots:[],moves:[],purchases:[],sales:[],suppliers:['Distribuidora Demo Norte','Laboratorio Demo Sur','Mayorista Demo Central'],content:{headline:'Tu salud merece lo mejor.',subtitle:'Encuentra lo que necesitas para cuidar de ti y de quienes más quieres.',banner:'CUIDAMOS DE TI'},rx:[{id:'RX-DEMO-001',product:catalog.find(p=>p.consult)?.id,qty:2,status:'pendiente',origin:'Hospital ficticio de demostración'}],};for(let [i,p] of s.products.entries()){if(p.stock){let l={id:p.id,lot:'INI-'+p.id,expiry:date(i%9===0?20:i%13===0?-3:180+i),qty:p.stock,cost:Math.round(p.price*.65)};s.lots.push(l);move(s,p.id,l.lot,'Apertura',l.qty,'Inicial',l.cost)}}return s}
function move(s,id,lot,type,delta,ref,cost){s.moves.unshift({id:++s.seq,at:new Date().toISOString(),product:id,lot,type,delta,ref,cost,balance:stock(s,id)})}
function purchase(s,input){let d=copy(s),p=product(d,input.id),qty=int(input.qty,1),cost=int(input.cost),lot=txt(input.lot),supplier=txt(input.supplier);if(!d.suppliers.includes(supplier))fail('Proveedor no registrado');if(!validDate(input.expiry)||input.expiry<date())fail('Vencimiento inválido o pasado');let l=d.lots.find(x=>x.id===p.id&&x.lot===lot);if(l&&(l.expiry!==input.expiry||l.cost!==cost))fail('El lote existente tiene otro vencimiento o costo');if(l)l.qty+=qty;else d.lots.push({id:p.id,lot,expiry:input.expiry,qty,cost});let ref='C-'+String(d.seq+1).padStart(5,'0');d.purchases.unshift({ref,at:new Date().toISOString(),supplier,id:p.id,lot,qty,cost,total:int(cost*qty),expiry:input.expiry});move(d,p.id,lot,'Compra',qty,ref,cost);return d}
function sale(s,items,opts={}){let d=copy(s);if(!items.length)fail('Añade productos');let combined={};for(let i of items){product(d,i.id);combined[i.id]=(combined[i.id]||0)+int(i.qty,1)}let rx=opts.rx?d.rx.find(r=>r.id===opts.rx&&r.status==='validada'):null;let restricted=Object.keys(combined).filter(id=>product(d,id).consult);if(restricted.length&&(restricted.length!==1||!rx||rx.product!==restricted[0]||combined[rx.product]>rx.qty))fail('Producto de consulta: requiere receta DEMO validada compatible');let ref='V-'+String(d.seq+1).padStart(5,'0'), lines=[];for(let [id,qty] of Object.entries(combined)){let p=product(d,id);if(!price(p))fail('Precio pendiente');if(stock(d,id,true)<qty)fail('Stock disponible insuficiente: '+p.name);let remain=qty;for(let l of d.lots.filter(l=>l.id===id&&l.qty>0&&l.expiry>=date()).sort((a,b)=>a.expiry.localeCompare(b.expiry))){let q=Math.min(l.qty,remain);l.qty-=q;remain-=q;move(d,id,l.lot,'Venta',-q,ref,l.cost);if(!remain)break}lines.push({id,qty,price:price(p),name:p.name})}let subtotal=lines.reduce((n,l)=>n+l.price*l.qty,0),discount=int(opts.discount||0),shipping=int(opts.shipping||0);if(discount>subtotal)fail('Descuento inválido');if(restricted.length)rx.status='utilizada';d.sales.unshift({ref,at:new Date().toISOString(),channel:opts.channel==='web'?'Tienda':'Mostrador',customer:(d.customers||['Consumidor final','Cliente genérico']).includes(opts.customer)?opts.customer:'Consumidor final',items:lines,subtotal,discount,shipping,total:int(subtotal-discount+shipping)});return d}
function adjust(s,{id,lot,qty,reason}){let d=copy(s),l=d.lots.find(l=>l.id===id&&l.lot===lot);if(!l)fail('Lote no encontrado');qty=int(qty,1);if(qty>l.qty)fail('Cantidad supera existencias');l.qty-=qty;move(d,id,lot,'Baja: '+txt(reason),-qty,'A-'+(d.seq+1),l.cost);return d}
function edit(s,{id,name,price:base,offer,min}){let d=copy(s),p=product(d,id);p.name=txt(name);p.price=int(base);p.offer=int(offer);p.min=int(min);if(p.offer&&p.offer>=p.price)fail('Oferta debe ser inferior al precio normal');return d}
function validateRx(s,id){let d=copy(s),r=d.rx.find(x=>x.id===id&&x.status==='pendiente');if(!r)fail('Receta demo no pendiente');r.status='validada';return d}
function load(catalog){let raw=localStorage.getItem(KEY);if(raw){let s=JSON.parse(raw);if(s.version!==2)fail('Versión de datos incompatible');return s}let s=seed(catalog);save(s);return s}
function save(s){localStorage.setItem(KEY,JSON.stringify(s));return s}
function sync(catalog,s){for(let p of catalog){let x=product(s,p.id);p.name=x.name;p.price=price(x);p.old=x.offer?x.price:0;p.stock=stock(s,p.id,true);p.image=x.image}}
const api={KEY,date,businessDate,seed,stock,price,code,purchase,sale,adjust,edit,validateRx,load,save,sync,copy,product};if(typeof module!=='undefined')module.exports=api;else root.Aurora=api;
})(typeof window==='undefined'?globalThis:window);
