# Verificación v2

`npm test` pasó: catálogo original de 56 productos, 8 categorías, imágenes, restricciones de consulta, importes enteros y sintaxis; reglas de compra, vencimiento, conflicto de lotes, venta FEFO, stock insuficiente, bajas, ofertas, validación de receta ficticia y reconciliación de saldos.

Chromium (1440 y 390 px): cargó las 11 vistas administrativas, registró compra por código DEMO00001, venta de caja y recibo, edición de portada reflejada en tienda cargada con estado transferido, y venta web. No hubo errores JS en dichos casos. Se comprobó ausencia de desbordamiento horizontal de la página en dashboard e inventario móvil. Se revisó visualmente el dashboard.

Limitación: el entorno bloqueó navegación HTTP localhost y otros orígenes. Las pruebas Chromium usaron HTML/CSS/JS/SVG del proyecto cargados en memoria, con almacenamiento emulado; no se comprobó persistencia real, eventos storage entre pestañas, escáner/cámara, impresión física ni servidor en un navegador normal. Verificar en el equipo antes de entregar. Sin pruebas de infraestructura de producción, que no existe.
