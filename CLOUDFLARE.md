# Publicar KaffeePlatz en Cloudflare

**Obsidiana II** es el sitio, y vive en la raíz del repo. En Cloudflare se
publica como **Worker con assets estáticos** llamado `kaffeeplatz`, igual que
los demás proyectos de la cuenta (psicoformando, lex-pretor). Cloudflare
recomienda Workers en lugar de Pages para proyectos nuevos: Pages sigue
funcionando, pero las novedades llegan a Workers.

| | |
|---|---|
| Cuenta | 16ballcreations@gmail.com |
| Worker | `kaffeeplatz` |
| Sitio | **https://kaffeeplatz.co** (y `www.`), en producción desde 2026-09-30 |
| URL de pruebas | https://kaffeeplatz.16ballcreations.workers.dev |
| DNS | Cloudflare (nameservers `gail` y `houston.ns.cloudflare.com`; registrador GoDaddy) |
| Configuración | `wrangler.jsonc` (`main` propio con el cron; el build genera `dist/server/wrangler.json` con los assets de `dist/client/`) |
| Versiones | Astro 7.4.13 (Vite 8), `@astrojs/cloudflare` 14.4.9, wrangler 4.166, Node ≥ 22.23.4 (`.node-version`: 24.22.1) |

## Astro 7 (20 nov 2026)

Paso 1 de `planes/plataforma-16bc/kaffeeplatz.md`: KaffeePlatz pasa de Astro
5.18.2 + adaptador 12 a **Astro 7.4.13 + adaptador 14**, que es lo que exige el
paquete `16bc-plataforma`. Es un cambio de envoltorio: **nada de lo que se ve
ni de cómo funciona cambió**. City Roads Wear ya había hecho la misma subida
(`C:\Dev\city-roads-wear\LEEME.md`).

| | Astro 5 + adaptador 12 | Astro 7 + adaptador 14 |
|---|---|---|
| Bindings y secretos | `Astro.locals.runtime.env` | `import { env } from 'cloudflare:workers'`, todo en `src/datos/worker.ts` |
| `waitUntil` | `Astro.locals.runtime.ctx` | `Astro.locals.cfContext` (mismo fichero) |
| `Astro.locals.runtime` | existe | **lanza** «removed in Astro v6» |
| `astro dev` | Node + `platformProxy` | workerd; lee la configuración de wrangler y la misma `.wrangler/state` |
| `main` del Worker | `src/worker/entrada.ts` importaba `dist/_worker.js/index.js` | `src/worker/entrada.ts` envuelve `handle` de `@astrojs/cloudflare/handler`; ya no depende de un build previo |
| Salida del build | `dist/` + `dist/_worker.js` + `_routes.json` | `dist/client/` (lo estático) + `dist/server/` (el Worker y su `wrangler.json`) |
| `wrangler deploy` | leía `wrangler.jsonc` | lee `dist/server/wrangler.json` (lo indica `.wrangler/deploy/config.json`) |
| Disparar el cron en local | `/__scheduled` | `/cdn-cgi/handler/scheduled` |

Lo que hubo que fijar en `astro.config.mjs` para que todo saliera igual:

- **`session: false`.** El adaptador 14 activa las sesiones de Astro sobre un
  KV `SESSION` y `wrangler deploy` **crearía ese KV** en la cuenta. El sitio no
  usa `Astro.session` (las sesiones del panel están en D1).
- **`compressHTML: true`.** El nuevo valor por defecto (`'jsx'`) borra los
  espacios entre elementos en línea y pega textos.
- **`vite.build.target` y `cssTarget`** con los navegadores de Vite 6
  (Chrome 87, Safari 14…). Vite 8 apunta a Safari 16.4 y escribía las media
  queries en sintaxis de rango (`width<=860px`): en un iPhone con iOS ≤ 16.3 el
  sitio se vería desarmado.
- **`configPath`** por la variable `KP_WRANGLER`: el build empaqueta el Worker
  con UNA configuración de wrangler (producción por defecto; pruebas con
  `npm run deploy:dev`), y un build de pruebas solo puede publicarse en el
  Worker de pruebas.
- Sin `platformProxy` (ya no existe) y sin `assets.directory` en los
  `wrangler*.jsonc` (lo pone el adaptador).

Otros cambios: `z` sale de `astro/zod`; `@astrojs/markdown-remark` 7 queda como
dependencia de desarrollo para `d1:sembrar` / `d1:comparar` (los 16 artículos
dan el mismo HTML que con la 6); `deploy:dev` pasa a `scripts/publicar-dev.mjs`;
`verificar-puerta` comprueba además que el Worker generado lleve el cron y no
pida un KV de sesiones. El adaptador añade un `_headers` con caché inmutable
para `/_astro/*` (ficheros con hash: es seguro y antes faltaba).

**Cómo se comprobó (en local, con la D1 y la R2 locales):** las 10 páginas
públicas (`/`, catálogo, dos fichas, diario, un artículo, carrito, nosotros,
contacto y la 404) a 375 y 1440 px, comparadas con la versión anterior
corriendo a la vez: geometría de cada elemento, colores, fuentes y píxeles
idénticos; mismas cabeceras y estados en 22 rutas (301, 303 del panel,
`_redirects` de Shopify, sitemap, robots, `/api/carrito/catalogo.json`). El
HTML cambia solo de forma (espacios del `<head>`, `generator`, CSS reagrupado y
minificado de otra manera). Las 11 pantallas del panel, idénticas igual. De
punta a punta en el Worker compilado y en `astro dev`: entrar, editar un
producto y verlo en la tienda, subir una foto (se cuadra, va a R2 y `/medios`
la sirve) y quitarla, entrada de mercancía, venta por WhatsApp, despacho «Ya
salió», corregir la cuenta, editar un artículo del diario y salir. El cron
caducó una reserva vencida (y una segunda pasada no hizo nada). `astro check`
0/0, `probar:saneador`, `contraste` y `d1:comparar` en verde.

### Publicar este cambio en producción: después del deploy, purgar la caché

El middleware sirve copias de las páginas guardadas en la Cache API (hasta 5
minutos, `copiaFresca`) y guarda otras de respaldo para cuando D1 falle. Esas
copias apuntan a los `/_astro/*.css` y `.js` de la versión que las guardó, y
**esta subida cambia el nombre de todos**: tras el deploy, una copia vieja
saldría sin estilos. Por eso, justo después de `npm run deploy`:

**Cloudflare → kaffeeplatz.co → Caching → Configuration → Purge Everything.**

Borra todo lo cacheado de la zona en todos los centros de datos, Cache API
incluida (Cloudflare: «How the cache works»). Las copias se rehacen solas con
las primeras visitas. Lo mismo vale para cualquier deploy que cambie CSS o JS,
y para un Rollback. (El paquete `16bc-plataforma` lo resuelve con la
construcción en la clave de caché; KaffeePlatz lo heredará al pasar a él.)

### Volver atrás de Astro 7

1. **Workers & Pages → kaffeeplatz → Deployments → Rollback** a la versión
   `0f4674b4-ae95-4e1f-8534-bbf2d6d3045d` (commit `02de381`, 6 nov 2026, la
   última de Astro 5), o `npx wrangler rollback 0f4674b4-ae95-4e1f-8534-bbf2d6d3045d --name kaffeeplatz`.
2. **Purge Everything** (ver arriba), por la misma razón en sentido contrario.
3. En el repo: `git revert` del commit de la subida. La D1 no cambió de
   esquema, así que el rollback del Worker basta para volver.

## Modo servidor (fase 1 del panel de administración)

El sitio se construye en **modo servidor** con `@astrojs/cloudflare` en vez de
como sitio estático puro. Está en `main` y en producción desde noviembre de
2026 (la tienda lee el catálogo y el diario de D1). La fase 1 fue un cambio de
**envoltorio**, no de contenido: el objetivo era que el sitio saliera idéntico.

**Qué cambió y por qué:**

| Fichero | Cambio | Por qué |
|---|---|---|
| `package.json` | `@astrojs/cloudflare@12.6.13` | Era la última rama del adaptador compatible con Astro 5. Desde el 20 nov 2026 es la 14 con Astro 7 (ver «Astro 7» arriba) |
| `astro.config.mjs` | `output: 'server'` + `adapter: cloudflare(...)` | Lo que pide la opción B del plan. `site` y `base` se conservan tal cual, con su parametrización por `SITE_URL` / `BASE_PATH` |
| `astro.config.mjs` | `imageService: 'compile'` | `sharp` no corre en un Worker. Con `compile` las imágenes se optimizan en el build (en Node) y en ejecución no se intenta nada. Es lo correcto mientras todo esté prerrenderizado |
| Las 10 páginas | `export const prerender = true` | En esta fase **nada** es dinámico: el build sigue generando las mismas 47 páginas y el Worker solo las sirve |
| `wrangler.jsonc` | `main`, `compatibility_flags`, `assets.binding` | `main` apunta al Worker que genera el adaptador. `nodejs_compat` lo necesita el renderizador de Astro. El bloque `routes` **no se tocó** |

**Lo que NO cambió:** la fuente de datos. Las páginas siguen leyendo de
`getCollection`; D1 llega en la fase 2.

### Cómo volver atrás

**Revertir el despliegue desde Cloudflare (~1 min).** No necesita el
repositorio: en el panel, **Workers & Pages → kaffeeplatz → Deployments**, se
elige el despliegue anterior y **Rollback**. Es el camino a usar si el sitio
está caído. Cada despliegue lleva su commit como mensaje (`npm run deploy`),
así que se sabe a qué código corresponde.

**La última versión estática** (sin D1 ni modo servidor) quedó marcada con la
etiqueta `archivo-ultimo-estatico` (commit `058154c`, 2026-10-23). Volver a ella
ya no es un simple rollback: la tienda, el panel y el inventario viven en D1 y
en el Worker, y esa versión no los tiene.

```bash
git checkout archivo-ultimo-estatico   # para consultarla, no para publicar a ciegas
```

## Publicar

```bash
npm run deploy
```

Construye con `astro build` (que deja `dist/client` y `dist/server`), corre
`verificar-puerta`, comprueba que el build salió para el Worker `kaffeeplatz` y
publica con `wrangler deploy`, que usa la configuración generada en
`dist/server/wrangler.json`. Hace falta haber iniciado sesión una vez con
`npx wrangler login` en la cuenta de 16ballcreations. Si el deploy cambia CSS o
JS, después: **Purge Everything** (ver «Astro 7»).

**Entorno de pruebas:** `npm run deploy:dev` (`scripts/publicar-dev.mjs`)
construye con `wrangler.dev.jsonc` y el dominio de pruebas, comprueba el
`noindex` y publica en el Worker `kaffeeplatz-dev`. Ese Worker **no existe hoy
en la cuenta** (20 nov 2026; su D1 `kaffeeplatz-dev` y su bucket
`kaffeeplatz-medios-dev` sí): el primer `deploy:dev` lo crea, y hay que darle
su propio `ADMIN_CLAVE_HASH` con `npx wrangler secret put ADMIN_CLAVE_HASH
--name kaffeeplatz-dev`.

**Solo se publica lo que está en GitHub** (`scripts/publicar.mjs`): si hay
cambios sin commit (también ficheros nuevos sin añadir) o el commit no se ha
subido a `origin`, el despliegue se niega antes de construir. Cada versión
lleva el commit como mensaje, visible en Workers & Pages → kaffeeplatz →
Deployments. Así producción siempre se puede reconstruir desde el repo, desde
cualquier equipo. Para una emergencia está `KP_PUBLICAR_SIN_GIT=1 npm run
deploy`, que lo deja marcado como `[SIN GIT]`; para volver atrás basta el
Rollback del panel.

`SITE_URL` vale `https://kaffeeplatz.co` por defecto (`astro.config.mjs`):
canonical, Open Graph, datos estructurados y sitemap apuntan al dominio sin
www. `BASE_PATH` no hace falta: en Cloudflare el sitio va en la raíz.

GitHub Pages sigue publicándose solo con cada push a `main`, bajo
`/kaffeeplatz/` (el workflow le pasa su propio `BASE_PATH` y `SITE_URL`).

Antes de publicar: si cambiaron fotos, `npm run imagenes`; si cambiaron
productos o artículos del respaldo de Shopify, `npm run redirecciones`.

## Dominio: cómo quedó

- **Las rutas** de `wrangler.jsonc` conectan `kaffeeplatz.co` y
  `www.kaffeeplatz.co` al Worker. Cloudflare gestiona sus registros DNS y el
  certificado: no hay que crear registros a mano para el sitio.
- **Redirecciones 301** desde las URL de Shopify en `public/_redirects`
  (lo genera `npm run redirecciones`): productos, diario, colecciones,
  páginas fijas, carrito, cuenta y políticas.
- **Buscadores:** `/sitemap.xml` y `/robots.txt`. Se quitó el `noindex` de la
  etapa de evaluación.
- **Shopify** se retira: sus registros (`A @`, `www`, `pagos`, verificación)
  ya no existen.

Pendiente en el panel de Cloudflare: **SSL/TLS → Edge Certificates → Always
Use HTTPS**, para que `http://` redirija a `https://`.

## D1: la base del catálogo y el diario

Desde la fase 2 del plan del panel, el catálogo y el diario viven en **D1**.
El sitio los lee en cada petición (con caché de borde delante), no del build.

**En esta rama todo es LOCAL.** No se ha creado nada en Cloudflare: el
`database_id` de `wrangler.jsonc` es un marcador a propósito, para que un
despliegue accidental falle en vez de escribir en una base equivocada.

```bash
npm run d1:migrar     # aplica migrations/ a la base local (.wrangler/state/)
npm run d1:sembrar    # genera tmp/semilla.sql y lo carga
npm run d1:comparar   # verifica campo a campo contra los JSON/MD
```

### Lo que falta para publicar (fases 0 y 8 del plan)

1. `npx wrangler d1 create kaffeeplatz` y pegar el `database_id` real en
   `wrangler.jsonc`, sustituyendo el marcador.
2. `npx wrangler d1 migrations apply kaffeeplatz --remote`.
3. Revisar `tmp/semilla.sql` **antes** de cargarlo, y
   `npx wrangler d1 execute kaffeeplatz --remote --file tmp/semilla.sql`.
4. **Workers Paid** antes de abrir al público (R4 del plan): son 5 USD al mes y
   quitan de encima el modo de fallo "la tienda se apaga a mediodía porque se
   acabó la cuota del plan gratuito". Desde el 1 sep 2026 las consultas
   **fallan** al pasarse, no se degradan.
5. Probar en `kaffeeplatz.16ballcreations.workers.dev` antes de tocar el
   dominio.

### Si D1 se cae, el sitio NO se cae (R1)

Tres capas, probadas: (1) D1 responde y la página se guarda en la Cache API;
(2) D1 falla y se sirve **la copia aunque esté vencida**, registrando el fallo;
(3) no hay copia → página de cortesía con el WhatsApp de Andreina y **503 con
`Retry-After`**. Nunca un 500 desnudo ni un 200 con la tienda vacía.

Para distinguirlo desde fuera, las respuestas de emergencia llevan la cabecera
`X-KP-Origen` (`cache-vencida` o `cortesia`). Si aparece en producción, algo
pasa aunque la tienda se vea bien.

## Cron de reservas (fase 9, inventario)

Las reservas de un pago en curso duran 30 minutos (sección G.2 del plan del
panel). Cada 5 minutos, un **Cron Trigger** las caduca y devuelve esas unidades
al catálogo; una vez al día, a las 5:00 UTC (medianoche en Colombia), comprueba
además que la cuenta de cada producto cuadra con su historial.

El `main` por defecto del adaptador solo exporta `fetch`. Por eso el `main` es
**`src/worker/entrada.ts`**: exporta el `handle` del adaptador **intacto** (el
sitio no se entera) y añade `scheduled()`. Producción y pruebas lo tienen, con
`triggers.crons: ["*/5 * * * *"]`.

(Con Astro 5 el envoltorio importaba `dist/_worker.js/index.js` y necesitaba un
build previo. Con el adaptador 14 el build lo empaqueta él mismo en
`dist/server/`.)

### Cómo comprobarlo en local

```bash
npm run preview      # build + wrangler dev con --test-scheduled (puerto 8787)
# en otra terminal:
curl "http://localhost:8787/cdn-cgi/handler/scheduled?cron=*/5+*+*+*+*"   # → "ok"
```

(Hasta wrangler 4.145 la ruta era `/__scheduled`.) Comprobado el 9 oct 2026 y
otra vez el 20 nov 2026 con Astro 7: una reserva vencida pasa a `caducada`,
`stock_reservado` baja lo que tenía y queda su movimiento `reserva_caducada`
(quien = `cron`). Una segunda pasada no hace nada (la condición va en el
`WHERE`). En el log: `[cron] 1 reserva(s) caducada(s)`.

Nota: en local la ruta del cron usa la hora del reloj, así que el cuadre diario
no se puede forzar desde ahí. Usa la misma consulta que el aviso de la pantalla
de inventario del panel, que sí se probó.

### Quitar el cron

Quitar el bloque `triggers` de `wrangler.jsonc` (y, si se quiere, el `main`:
sin él el adaptador usa `@astrojs/cloudflare/entrypoints/server`) y desplegar.
El inventario sigue funcionando sin cron: la lectura descuenta solo las
reservas vigentes y el checkout caduca las de sus variantes antes de reservar
(G.2); lo único que se pierde es que `stock_reservado` baje solo.

## Despliegue automático (opcional)

Si se quiere que cada push a `main` publique también en Cloudflare, se puede
conectar el repo desde el panel: **Workers & Pages → kaffeeplatz → Settings →
Builds → Connect**, con `npm run build` como comando de build y
`npx wrangler deploy` como comando de despliegue. Workers Builds trae Node
24.22.1, la versión de `.node-version`.

## Las propuestas anteriores

A · Imprenta, B · Galería y C · Obsidiana están archivadas en la etiqueta
`archivo-propuestas-abc`, y la propuesta D tal como se presentó en
`archivo-propuesta-obsidiana-v2`. Ya no se publican; para consultarlas:

```bash
git checkout archivo-propuestas-abc
```

## Ramas

| Rama | Para qué |
|---|---|
| `main` | Lo que está en producción. Publicar siempre desde aquí (`npm run deploy` exige que el commit esté en GitHub) |
| `integracion/dev` | Donde se juntan los cambios antes de pasar a `main` |
| `borrador/privacidad-clarity` | Página de privacidad (Ley 1581) y medición con Clarity. **Pendiente de aprobación de Andreina**: no mezclar en `main` hasta entonces |

Las ramas de trabajo (`feature/...`) se borran cuando su contenido entra en
`main`. Los hitos que vale la pena conservar quedan como etiquetas `archivo-*`.
