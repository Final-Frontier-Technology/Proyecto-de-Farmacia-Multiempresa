(function () {
  'use strict';

  const defaults = {
    name: 'Farmacia',
    logo: '',
    color: '#244D3E',
    contact: { phone: '', whatsapp: '', hours: '' },
    banners: [
      { id: 'hero', title: 'El cuidado, más cerca.', subtitle: 'Salud, cuidado personal y bienestar para cada día, desde tu farmacia.', note: '', image: 'assets/hero.svg', button: 'Explorar catálogo', destination: 'all', order: 0, active: true },
      { id: 'season', title: 'Días de sol', subtitle: 'Protección solar para tus planes al aire libre.', image: 'assets/campaign-sun.svg', button: 'Ver cuidado solar', destination: 'solar', order: 10, active: true },
      { id: 'category', title: 'Tu rutina, a tu medida', subtitle: 'Encuentra básicos de higiene y cuidado personal.', image: '', button: 'Ver cuidado personal', destination: 'higiene', order: 20, active: true },
      { id: 'offers', title: 'Selección en oferta', subtitle: 'Consulta los descuentos del catálogo de demostración.', image: '', button: 'Ver ofertas', destination: 'offers', order: 30, active: true }
    ]
  };

  const destinations = [
    ['all', 'Catálogo completo'], ['offers', 'Ofertas'], ['solar', 'Protección solar'],
    ['medicamentos', 'Medicamentos'], ['dermo', 'Dermocosmética'], ['higiene', 'Cuidado personal'],
    ['bebe', 'Mamá y bebé'], ['vitaminas', 'Vitaminas y suplementos'], ['botiquin', 'Primeros auxilios'],
    ['equipos', 'Equipos médicos'], ['bienestar', 'Bienestar y hogar']
  ];
  const imagePattern = /^(?:assets\/[a-z0-9/_-]+\.svg|\/api\/media\/[a-f0-9]{64}|data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+=*)$/i;
  const image = value => typeof value === 'string' && value.length <= 500000 && imagePattern.test(value) ? value : '';
  const color = value => typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value) ? value : defaults.color;
  const displayBrand = brand => /^Aurora (Care|Med|Nutri)$/.test(brand) ? 'Marca de demostración' : brand;

  function foreground(background) {
    const linear = background.slice(1).match(/../g).map(pair => {
      const channel = parseInt(pair, 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    return luminance > 0.179 ? '#000000' : '#FFFFFF';
  }

  function settings(content = {}) {
    const current = content.commerce;
    if (!current || !Array.isArray(current.banners)) {
      const [hero, ...others] = defaults.banners;
      const legacy = content.headline && content.headline !== 'Tu salud merece lo mejor.';
      return {
        ...defaults,
        banners: [{
          ...hero,
          title: legacy ? content.headline : hero.title,
          note: content.banner && content.banner !== 'CUIDAMOS DE TI' ? content.banner : '',
          subtitle: content.subtitle && content.subtitle !== 'Encuentra lo que necesitas para cuidar de ti y de quienes más quieres.' ? content.subtitle : hero.subtitle
        }, ...others]
      };
    }
    return {
      name: current.name?.trim() || defaults.name,
      logo: image(current.logo),
      color: color(current.color),
      contact: { ...defaults.contact, ...current.contact },
      banners: current.banners.map(banner => ({ ...banner, image: image(banner.image) }))
    };
  }

  function applyBrand(brand, admin = false) {
    document.title = admin ? 'Gestión farmacéutica' : brand.name + ' | Salud y cuidado personal';
    document.documentElement.style.setProperty('--brand-action', brand.color);
    document.documentElement.style.setProperty('--brand-contrast', foreground(brand.color));
    document.querySelectorAll('[data-brand-name]').forEach(node => { node.textContent = brand.name; });
    document.querySelectorAll('[data-brand-logo]').forEach(node => { node.src = brand.logo || (node.hasAttribute('data-brand-dark') ? 'assets/logo-light.svg' : 'assets/favicon.svg'); });
    document.querySelector('link[rel="icon"]').href = brand.logo || 'assets/favicon.svg';
  }

  window.FarmaciaCommerce = { settings, applyBrand, destinations, foreground, image, displayBrand };
})();
