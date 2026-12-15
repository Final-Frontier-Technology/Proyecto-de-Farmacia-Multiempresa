# Matriz de requisitos — Farmacia (Cruz / Videz)

Fuente: lista de requisitos proporcionada por el usuario (imagen). Se excluye el bloque de restaurante, correspondiente a otro equipo. Las decisiones funcionales de esta versión son propuestas del prototipo, no aprobación de producción.

| Requisito original | Implementación v2 | Pendiente real |
|---|---|---|
| Inventario | Stock físico/vendible, lotes, vencimiento, baja, edición de producto existente | Altas completas de productos, unidades, múltiples almacenes, BD |
| Alertas de bajo stock | Vendible <= mínimo editable | Notificaciones de servidor |
| Alertas de vencimiento | Vencidos y próximos 30 días; bloqueo de venta | Notificaciones programadas |
| Kardex de inventario | Apertura, compra, venta, baja, saldo físico por SKU, CSV | Auditoría inmutable, valoración contable |
| Autorrelleno de formulario (recibo/inventario) por QR/cód. barras | SKU/código registrado selecciona producto, costo sugerido, lector USB/manual; cámara opcional | Verificación física, GS1, lote y vencimiento si el código los codifica |
| Sección de ofertas | Edición de precio y oferta; catálogo público comparte cambios | Vigencias, campañas y permisos |
| Dashboard | Indicadores, alertas, gráfico de ventas reales del prototipo | KPIs históricos y por sucursal en servidor |
| Compras (proveedores) | Alta de proveedor ficticio, recepción de una línea, costo, historial | Facturas multilínea, devoluciones, órdenes de compra |
| Ventas (clientes) | Caja, ventas web, cliente genérico, recibo no fiscal, FEFO | Clientes reales, autenticación, pagos, facturación fiscal |
| Edición de elementos de la página | Textos de portada, nombre de producto, precios y ofertas | CMS multimedia y publicaciones versionadas |
| Banco común de medicamentos (existencias) | Consulta del stock local y columnas externas claramente ficticias | API y acuerdos entre farmacias, identificadores y permisos |
| Conexión a hospital (recetas digitales) | Bandeja ficticia, validación de prueba y control de uso compatible | Integración autorizada, identidad, firma, seguridad, validación profesional |

## Decisiones

Stock vendible = suma de cantidades de lotes no vencidos (fecha de vencimiento incluida); stock físico incluye vencidos hasta registrar baja. Umbral inicial 5, editable. Alertas de vencimiento 30 días. No se venden productos marcados como consulta desde la tienda; caja solo permite una receta ficticia validada compatible por operación, cuando corresponda. Es una demostración de flujo y no determina requisitos regulatorios reales de medicamentos. Códigos de prueba no representan GTIN oficiales. Sin datos personales reales.
