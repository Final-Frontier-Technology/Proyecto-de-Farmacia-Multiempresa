# Farmacia Multiempresa

Demostración comercial de Final Frontier Technology (FFT).

Desde la raíz del proyecto, con Docker Desktop activo:

```powershell
docker compose up -d --build --wait
docker compose ps
npm test
```

Para revisar la configuración, ejecuta `docker compose config`. Los ajustes opcionales están en `.env.example`. `npm start` inicia el servidor local de desarrollo desde `frontend/`; libera el puerto o usa `$env:PORT=8081` si Docker sigue activo.

Abre [la tienda](http://localhost:8080/) o [Gestión farmacéutica](http://localhost:8080/admin.html). Si el puerto está ocupado, configura `$env:FARMACIA_PORT='8081'` antes de iniciar. El acceso predeterminado se limita a la máquina local. Para una revisión en una red privada controlada, configura `FARMACIA_BIND` con la IP privada del equipo. Esta demostración carece de autenticación de producción.

PostgreSQL usa el volumen `fft-farmacia_datos` y los archivos publicados usan `fft-farmacia_archivos`. Para detener los servicios conservando ambos, usa `docker compose stop`.

Si el navegador tiene datos de la versión anterior, ábrelos desde la misma dirección y puerto que usaba esa versión. En Administración, abre la cuenta y elige **Descargar registro anterior**. La carga inicial de PostgreSQL arranca con datos ficticios y la importación del registro anterior es manual y queda pendiente.
