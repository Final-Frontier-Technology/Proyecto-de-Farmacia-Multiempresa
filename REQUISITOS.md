# Matriz de requisitos — Farmacia (Cruz / Videz)

Fuente: lista de requisitos proporcionada por el usuario (imagen). Se excluye el bloque de restaurante, correspondiente a otro equipo. Las decisiones funcionales de esta versión son propuestas del prototipo, no aprobación de producción.

| Requisito original | Implementación v2 | Pendiente real |
|---|---|---|
| Inventario | Stock físico/vendible, lotes, vencimiento, baja, edición y alta de productos nuevos; persistencia relacional en PostgreSQL | Unidades compuestas, transferencias entre almacenes |
| Alertas de bajo stock | Vendible <= mínimo editable | Notificaciones de servidor |
| Alertas de vencimiento | Vencidos y próximos 30 días; bloqueo de venta | Notificaciones programadas |
| Kardex de inventario | Apertura, compra, venta, baja, saldo físico por SKU, CSV, tabla `kardex_moves` | Auditoría con firma/anulación contable |
| Autorrelleno de formulario (recibo/inventario) por QR/cód. barras | SKU/código registrado selecciona producto, costo sugerido, lector USB/manual; cámara opcional | Verificación física, GS1, lote y vencimiento si el código los codifica |
| Sección de ofertas | Edición de precio y oferta con vigencias por fecha (desde/hasta), permisos por rol y catálogo público sincronizado | Campañas por segmento y cupones administrables |
| Dashboard | Indicadores, alertas, gráfico de ventas por sucursal activa desde PostgreSQL | Comparativos consolidados multiempresa |
| Compras (proveedores) | Alta de proveedor, recepciones multilínea con N° de factura, costo, historial y detalle | Devoluciones a proveedor, órdenes de compra |
| Ventas (clientes) | Caja, ventas web, directorio/alta de clientes (NIT/CI, teléfono), recibo no fiscal, FEFO, login con 3 roles | Pasarela de pagos, facturación fiscal |
| Edición de elementos de la página | Textos de portada, logotipo, color, contacto, banners y productos en PostgreSQL | CMS multimedia y publicaciones versionadas |
| Banco común de medicamentos (existencias) | Consulta real en PostgreSQL del stock vendible entre sucursales de la empresa | API y acuerdos entre farmacias externas |
| Conexión a hospital (recetas digitales) | Bandeja ficticia, validación de prueba y control de uso compatible | Integración autorizada, identidad, firma, seguridad, validación profesional |

## Decisiones

Stock vendible = suma de cantidades de lotes no vencidos (fecha de vencimiento incluida); stock físico incluye vencidos hasta registrar baja. Umbral inicial 5, editable. Alertas de vencimiento 30 días. No se venden productos marcados como consulta desde la tienda; caja solo permite una receta ficticia validada compatible por operación, cuando corresponda. Es una demostración de flujo y no determina requisitos regulatorios reales de medicamentos. Códigos de prueba no representan GTIN oficiales. Sin datos personales reales.
