# Farmacia Multiempresa

Demostración comercial de Final Frontier Technology (FFT).

Desde la raíz del proyecto, con Docker Desktop activo:

```powershell
docker compose up -d --build --wait
docker compose ps
npm test
```

Para revisar la configuración, ejecuta `docker compose config`. Los ajustes opcionales están en `.env.example`. `npm start` inicia el servidor local de desarrollo desde `frontend/`; libera el puerto o usa `$env:PORT=8081` si Docker sigue activo.

Abre [la tienda](http://localhost:8080/) o [Gestión farmacéutica](http://localhost:8080/admin.html). Si el puerto está ocupado, configura `$env:FARMACIA_PORT='8081'` antes de iniciar. El acceso predeterminado se limita a la máquina local. Para una revisión en una red privada controlada, configura `FARMACIA_BIND` con la IP privada del equipo.

El panel administrativo requiere inicio de sesión con sesiones en PostgreSQL y control por roles (`admin_empresa`, `encargado` y `cajero`). Usuarios de demostración iniciales (configura `FARMACIA_ADMIN_USER` y `FARMACIA_ADMIN_PASSWORD` antes del primer arranque para personalizar el administrador):
- `admin` / `admin123` (`admin_empresa`: acceso completo, cambio/alta de sucursales y usuarios)
- `encargado` / `encargado123` (`encargado`: inventario, compras, ofertas, recetas y caja)
- `cajero` / `cajero123` (`cajero`: ventas y caja, clientes y consulta de stock)

PostgreSQL usa el volumen `fft-farmacia_datos` (con esquema relacional para productos, lotes, Kardex, compras, ventas, sucursales y usuarios; la carga inicial crea `Sucursal Central` en Yacuiba y `Sucursal Norte` en Tarija) y los archivos publicados usan `fft-farmacia_archivos`. Para detener los servicios conservando ambos, usa `docker compose stop`.

Si el navegador tiene datos de la versión anterior, ábrelos desde la misma dirección y puerto que usaba esa versión. En Administración (`admin_empresa`), abre la cuenta y elige **Descargar registro anterior** para exportarlo, o usa **Importar registro anterior (.json)** para cargarlo en PostgreSQL.
