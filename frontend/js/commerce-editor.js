(function () {
  'use strict';

  const commerce = window.FarmaciaCommerce;
  const types = ['image/jpeg', 'image/png', 'image/webp'];
  let draft;
  let dirty = false;
  let selected = 'hero';
  let pending = 0;
  const fileNames = new Map();
  let viewport = 'desktop';
  let previewObserver;
  const labels = { hero: 'Portada principal', season: 'Temporada', category: 'Categoría', offers: 'Ofertas' };

  function open(content) {
    if (!draft || !dirty) draft = structuredClone(commerce.settings(content));
    if (!draft.banners.some(banner => banner.id === selected)) selected = 'hero';
  }

  function render(content, escape) {
    open(content);
    const banner = draft.banners.find(item => item.id === selected);
    return `<div class="editor-layout">
      <form id="content-form" class="card editor-form">
        <fieldset><legend>Identidad de la tienda</legend>
          <label class="field">Nombre comercial<input name="name" maxlength="45" required value="${escape(draft.name)}"></label>
          <div class="brand-fields">
            <label class="field">Color de acción<input name="color" type="color" value="${escape(draft.color)}"></label>
            ${fileField('Logotipo','logo','logo',draft.logo,escape)}
          </div>
          ${draft.logo ? '<button type="button" class="btn" data-act="editor-reset-logo">Usar logotipo predeterminado</button>' : ''}
        </fieldset>
        <details class="contact-settings"><summary>Atención al cliente</summary>
          <label class="field">WhatsApp internacional<input type="tel" name="whatsapp" maxlength="20" placeholder="+591…" value="${escape(draft.contact.whatsapp)}"></label>
          <label class="field">Teléfono<input type="tel" name="phone" maxlength="24" value="${escape(draft.contact.phone)}"></label>
          <label class="field">Horario de atención<input name="hours" maxlength="120" value="${escape(draft.contact.hours)}"></label>
        </details>
        <fieldset><legend>Campañas y portada</legend>
          <label class="field">Banner seleccionado<select id="banner-select">${draft.banners.map(item =>
            `<option value="${escape(item.id)}" ${item.id === selected ? 'selected' : ''}>${escape(labels[item.id] || item.title || 'Nueva campaña')}</option>`).join('')}</select></label>
          <div class="banner-tools">
            <button class="btn" type="button" data-act="editor-add" ${draft.banners.length >= 8 ? 'disabled' : ''}>Añadir campaña</button>
            ${selected === 'hero' ? '' : '<button class="btn danger" type="button" data-act="editor-remove">Quitar este banner</button>'}
          </div>
          <label class="field">Título<input name="title" required maxlength="75" value="${escape(banner.title)}"></label>
          <label class="field">Subtítulo<textarea name="subtitle" rows="3" required maxlength="120">${escape(banner.subtitle)}</textarea></label>
          ${selected === 'hero' ? `<label class="field">Nota de portada (opcional)<input name="note" maxlength="60" value="${escape(banner.note)}"></label>` : ''}
          <div class="formgrid">
            <label class="field">Texto del botón<input name="button" required maxlength="32" value="${escape(banner.button)}"></label>
            <label class="field">Destino<select name="destination">${commerce.destinations.map(([value, text]) =>
              `<option value="${value}" ${value === banner.destination ? 'selected' : ''}>${text}</option>`).join('')}</select></label>
          </div>
          ${fileField('Imagen del banner','image',banner.id,banner.image,escape)}
          ${banner.image ? '<button type="button" class="btn" data-act="editor-reset-image">Quitar imagen</button>' : ''}
          <small>JPG, PNG o WebP. Los archivos se optimizan al seleccionarlos.</small>
          <div class="banner-options">
            ${selected === 'hero' ? '' : `<label class="field">Orden<input name="order" type="number" min="0" max="999" step="1" value="${banner.order}" required></label>`}
            <label class="check"><input name="active" type="checkbox" ${banner.active ? 'checked' : ''}> Mostrar en la tienda</label>
          </div>
        </fieldset>
        <div class="actions"><button class="btn primary" type="submit">Publicar en la tienda</button></div>
      </form>
      <section class="card editor-preview" aria-labelledby="preview-title">
        <div class="toolbar"><h2 id="preview-title">Vista previa</h2><div class="device-switch" aria-label="Tamaño de vista previa">
          <button class="btn" type="button" data-act="editor-device" data-id="desktop" aria-pressed="${viewport==='desktop'}">Escritorio</button>
          <button class="btn" type="button" data-act="editor-device" data-id="mobile" aria-pressed="${viewport==='mobile'}">Móvil</button>
        </div></div>
        <div class="preview-stage"><iframe title="Previsualización de la tienda" tabindex="-1" srcdoc='<!doctype html><html lang="es-BO"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="styles.css"><body><div id="preview-root"></div></body></html>'></iframe></div>
        <div id="commerce-preview"></div>
      </section>
    </div>`;
  }

  function preview() {
    const target = document.getElementById('commerce-preview');
    if (!target) return;
    const banner = draft.banners.find(item => item.id === selected);
    const stage = document.querySelector('.preview-stage');
    const frame = stage.querySelector('iframe');
    const width = viewport === 'mobile' ? 390 : 1280;
    const height = viewport === 'mobile' ? 650 : 590;
    const sizeFrame = () => {
      const scale = Math.min(1, stage.clientWidth / width);
      frame.style.width = width + 'px';
      frame.style.height = height + 'px';
      frame.style.transform = 'scale(' + scale + ')';
      stage.style.height = height * scale + 'px';
      stage.style.setProperty('--frame-offset', (stage.clientWidth - width * scale) / 2 + 'px');
    };
    previewObserver?.disconnect();
    previewObserver = new ResizeObserver(sizeFrame);
    previewObserver.observe(stage);
    sizeFrame();

    function paint() {
      const doc=frame.contentDocument;
      const root=doc?.getElementById('preview-root');
      if (!root) return;
      root.innerHTML=`<header class="site-head preview-site-head"><div class="wrap"><span class="logo"><img alt=""><b></b></span></div></header>
        <div class="wrap"><section class="${banner.id==='hero'?'hero':'campaign has-image'}"><div class="${banner.id==='hero'?'hero-copy':'campaign-copy'}">
        <h${banner.id==='hero'?1:3}></h${banner.id==='hero'?1:3}><p></p><span class="primary"></span><small></small></div><img alt=""></section></div>`;
      root.querySelector('.logo img').src=draft.logo||'assets/favicon.svg';
      root.querySelector('.logo b').textContent=draft.name||'Farmacia';
      root.querySelector('h1,h3').textContent=banner.title;
      root.querySelector('p').textContent=banner.subtitle;
      root.querySelector('.primary').textContent=banner.button;
      root.querySelector('small').textContent=banner.note||'';
      root.querySelector('small').hidden=!banner.note;
      const section=root.querySelector('section');
      const image=section.querySelector('img');
      image.hidden=!banner.image;
      if (banner.image) image.src=banner.image;
      else section.classList.remove('has-image');
      doc.documentElement.style.setProperty('--brand-action',draft.color);
      doc.documentElement.style.setProperty('--brand-contrast',commerce.foreground(draft.color));
    }
    frame.onload=paint;
    paint();

    const sequence = document.createElement('ol');
    sequence.className = 'preview-order';
    const ordered = [...draft.banners].sort((a, b) => Number(b.id === 'hero') - Number(a.id === 'hero') || a.order - b.order);
    for (const item of ordered) {
      const entry = document.createElement('li');
      entry.textContent = (item.title || labels[item.id] || 'Nueva campaña') + (item.active ? '' : ' · Oculto');
      if (item.id === selected) entry.setAttribute('aria-current', 'true');
      sequence.append(entry);
    }
    target.replaceChildren(sequence);
    if (!banner.active) {
      const message = document.createElement('p');
      message.className = 'notice';
      message.textContent = 'Este banner está desactivado.';
      target.prepend(message);
    }
  }

  function change(input) {
    if (input.id === 'banner-select') {
      selected = input.value;
      return true;
    }
    const banner = draft.banners.find(item => item.id === selected);
    switch (input.name) {
      case 'name': case 'color': draft[input.name] = input.value; dirty = true; break;
      case 'phone': case 'whatsapp': case 'hours': draft.contact[input.name] = input.value; dirty = true; break;
      case 'title': case 'subtitle': case 'note': case 'button': case 'destination': banner[input.name] = input.value; dirty = true; break;
      case 'active': banner.active = input.checked; dirty = true; break;
      case 'order': banner.order = input.value === '' ? NaN : Number(input.value); dirty = true; break;
    }
    preview();
    return false;
  }

  function command(action, id) {
    const banner = draft.banners.find(item => item.id === selected);
    if (action === 'editor-add' && draft.banners.length < 8) {
      selected = window.FarmaciaData.id();
      draft.banners.push({ id: selected, title: '', subtitle: '', button: 'Ver catálogo', destination: 'all', image: '', order: draft.banners.length * 10, active: true });
      dirty = true;
    }
    if (action === 'editor-remove' && selected !== 'hero') {
      draft.banners = draft.banners.filter(item => item.id !== selected);
      selected = 'hero';
      dirty = true;
    }
    if (action === 'editor-reset-image') { banner.image = ''; dirty = true; }
    if (action === 'editor-reset-logo') { draft.logo = ''; dirty = true; }
    if (action === 'editor-device') viewport = id === 'mobile' ? 'mobile' : 'desktop';
  }

  function fileField(label, kind, key, image, escape) {
    const name = image ? fileNames.get(key) || 'Imagen publicada' : 'Ningún archivo seleccionado';
    return `<label class="field file-picker">${label}<input data-upload="${kind}" type="file"
      accept="image/png,image/jpeg,image/webp" aria-describedby="upload-${kind}-name">
      <small id="upload-${kind}-name" title="${escape(name)}">${escape(name)}</small></label>`;
  }

  async function upload(input) {
    const [file] = input.files;
    if (!file) return;
    const banner = draft.banners.find(item => item.id === selected);
    const isLogo = input.dataset.upload === 'logo';
    pending++;
    try {
      const image = await prepareImage(file, isLogo ? 320 : 1280);
      fileNames.set(isLogo ? 'logo' : banner.id, file.name);
      if (isLogo) draft.logo = image;
      else banner.image = image;
      dirty = true;
    } finally {
      pending--;
    }
  }

  async function prepareImage(file, max) {
    if (!types.includes(file.type) || file.size > 8 * 1024 * 1024) throw Error('Selecciona un JPG, PNG o WebP de hasta 8 MB.');
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const image = commerce.image(canvas.toDataURL('image/webp', .8));
      if (!image) throw Error('La imagen optimizada supera el espacio permitido. Prueba otra imagen.');
      return image;
    } finally {
      bitmap.close();
    }
  }

  function value() {
    if (pending) throw Error('Espera a que termine la carga de la imagen.');
    if (!draft.name.trim()) throw Error('Escribe un nombre comercial.');
    const contact=Object.fromEntries(Object.entries(draft.contact).map(([key,value])=>[key,value.trim()]));
    if ((contact.whatsapp&&!/^\+?[1-9][0-9]{6,14}$/.test(contact.whatsapp)) ||
        (contact.phone&&!/^\+?[0-9][0-9 ()-]{5,22}$/.test(contact.phone))) throw Error('Revisa el formato del teléfono o WhatsApp.');
    const banners = draft.banners.map(banner => {
      const { title, subtitle, button } = banner;
      if (![title, subtitle, button].every(text => text.trim())) throw Error('Completa el título, subtítulo y botón de cada banner.');
      if (!Number.isInteger(banner.order) || banner.order < 0 || banner.order > 999) throw Error('Usa un número entero entre 0 y 999 para el orden de cada banner.');
      return { ...banner, title: title.trim(), subtitle: subtitle.trim(), note: banner.note?.trim(), button: button.trim() };
    });
    return { ...draft, name: draft.name.trim(), contact, banners };
  }

  window.FarmaciaEditor = { render, preview, change, command, upload, prepareImage, value, reset: () => { draft = null; dirty = false; fileNames.clear(); } };
})();
