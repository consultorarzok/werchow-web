# Werchow: carga de homenajes (obituarios). Estado al 28/11/2026, 08:40 Jujuy

## EN VIVO
- Panel del personal: https://consultorarzok.github.io/werchow-web/panel.html (también "Acceso del personal" al pie de la web)
- Página pública: https://consultorarzok.github.io/werchow-web/homenajes.html
- Commit `e2f711f` en `consultorarzok/werchow-web` (main).

## Cómo funciona
Personal → `panel.html` (clave) → n8n `MzIODIN7SBPsRB0t` "Werchow Web - Homenajes (panel y publicación)", ACTIVO → base "Supabase Werchow", tabla `web_homenajes` → `homenajes.html`.

- Datos: nombre, fecha de nacimiento (opcional), fecha de fallecimiento, texto (opcional, 800 caracteres), foto.
- La foto se recorta en el navegador (900 px + miniatura 320 px, JPG, ~10-60 KB).
- Acciones: publicar (con confirmación), editar, ocultar / volver a publicar, eliminar (con confirmación), buscar.
- Clave: credencial n8n `Werchow Web - Clave panel de homenajes` (`uN2R3LEMBh6u4wKF`, cabecera `X-Clave`). Copia local: `clave.txt`. Para cambiarla: editar esa credencial en n8n y avisar al personal.
- Webhooks: `werchow-homenajes` (lista pública), `werchow-homenajes-foto` (fotos), `werchow-homenajes-admin` (panel, con clave). Solo aceptan pedidos de consultorarzok.github.io y werchow.com.ar.
- La lista pública se guarda en caché 60 s: un cambio puede tardar hasta un minuto en verse. Las fotos, 1 hora.
- Sin homenajes cargados, o con el servicio caído, la página pública muestra las tarjetas de ejemplo.
- La tabla está cerrada a la API pública de Supabase (RLS activo, sin permisos para anon/authenticated).

## Verificado
- Esquema y circuito completo en base descartable (celular 390 px y PC 1440 px, claro y oscuro).
- En producción: clave mala y sin clave → 403; carga, lista, foto, foto inexistente (404), dato inválido rechazado, eliminar.
- En vivo desde el panel publicado (celular): ingresar, publicar, verlo en la pública, eliminar. Las pruebas se quitaron; la tabla quedó vacía.

## Pendiente de decidir con Werchow
- **Neo Homenajes**: hoy cargan los obituarios en `werchow.neo.hn` (lo muestra sepelios.werchow.com; el último es del 27/11/2026). ¿Usan este panel o siguen con Neo? No cargar en los dos.
- Si cambian: ¿se traen los homenajes anteriores de Neo?
- Entregar la clave al personal que va a cargar.
- Datos que difieren con www.werchow.com.ar: horarios, dirección de Palpalá (allí Juan José Paso 300, acá O'Higgins 62), teléfonos de San Pedro y El Carmen, "57 años" vs "más de 60".

## Dominio (antes de conectarlo)
- `werchow.com` redirige a `www.werchow.com.ar`, que ya tiene OTRO sitio en Vercel ("Grupo Werchow", modificado el 24/11/2026). Averiguar quién lo hizo y quién maneja el DNS.
- DNS: `werchow.com` en Cloudflare, `werchow.com.ar` en Donweb. **No tocar los registros MX** (correo sepelios@werchow.com).
- Al conectar: archivo `CNAME` + DNS, cambiar `BASE` en `build.py`, `python3 build.py`; si se usa otro dominio, sumarlo a "allowedOrigins" de los 3 webhooks.

## Límites conocidos / fase siguiente
- Una sola clave compartida, sin registro de quién cargó ni límite de intentos.
- Fase 3 pedida por Facu: QR y condolencias de la familia (requiere moderación).
- Pendientes chicos de la auditoría: Sepelios en PC se corre 0,10 al cargar la tipografía.
