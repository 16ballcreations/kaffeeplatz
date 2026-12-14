// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';
import plataforma16bc from '16bc-plataforma';

// Variables de entorno del build. Se leen via globalThis para que el
// chequeo de tipos no exija @types/node solo por esta linea.
const entorno = /** @type {Record<string, string | undefined>} */ (
  /** @type {any} */ (globalThis).process?.env ?? {}
);

// https://astro.build/config
export default defineConfig({
  // El sitio vive en la RAIZ de su dominio. Ambos valores son parametrizables
  // por entorno para poder publicarlo tambien bajo un subdirectorio (GitHub
  // Pages) sin mantener dos configs divergentes.
  site: entorno.SITE_URL ?? 'https://kaffeeplatz.co',
  base: entorno.BASE_PATH ?? '/',

  // FASE 1 de planes/kaffeeplatz-panel-admin.md (opcion B de B.3).
  // El modo pasa a 'server' SOLO para cambiar el envoltorio: el sitio se
  // despliega como un Worker en vez de assets puros. El contenido no cambia.
  //
  // Hoy TODAS las paginas llevan `export const prerender = true`, asi que el
  // build sigue generando las mismas 47 paginas en disco y el Worker solo las
  // sirve. El prerenderizado selectivo (quitar el flag de /catalogo, las
  // fichas y el diario) llega en la fase 3, cuando esas paginas lean de D1.
  output: 'server',
  adapter: cloudflare({
    // ASTRO 7 + adaptador 14: `astro dev` corre en workerd con
    // @cloudflare/vite-plugin y lee los bindings de la configuracion de
    // wrangler (ya no existe `platformProxy`). `configPath` elige CUAL: la de
    // produccion por defecto, la de pruebas con KP_WRANGLER=wrangler.dev.jsonc
    // (lo pone `npm run deploy:dev`). El build copia esa configuracion a
    // dist/server/wrangler.json, y es la que usa `wrangler deploy`: un build
    // de pruebas solo puede publicarse en el Worker de pruebas.
    configPath: entorno.KP_WRANGLER ?? 'wrangler.jsonc',

    // `sharp` NO corre en un Worker. Con "compile" las imagenes se optimizan
    // en el build (en Node) y en tiempo de ejecucion no se intenta nada. Las
    // paginas que leen de D1 usan las variantes ya generadas por
    // `npm run imagenes` (src/datos/imagenes.json), no `<Image>`.
    imageService: 'compile',
  }),
  // El adaptador 14 activa por defecto las sesiones de Astro sobre un KV
  // `SESSION`, y `wrangler deploy` crearia ese KV en la cuenta. El sitio no
  // usa `Astro.session` (las sesiones del panel viven en D1): se apagan.
  session: false,
  // Astro 7 cambio el valor por defecto a 'jsx', que borra los espacios entre
  // elementos en linea (enlaces y textos seguidos se pegan). `true` es el
  // comportamiento de Astro 5: los textos salen igual que antes.
  compressHTML: true,
  trailingSlash: 'ignore',
  integrations: [
    /* La política de barra final (/catalogo → /catalogo/) es SEO del sitio y
       va ANTES de la puerta y de la caché del paquete: si no, la caché serviría
       /catalogo sin barra con la copia de /catalogo/ (comparten clave). */
    {
      name: 'kp-barra-final',
      hooks: {
        'astro:config:setup': ({ addMiddleware }) =>
          addMiddleware({ entrypoint: new URL('./src/barra-final.ts', import.meta.url), order: 'pre' }),
      },
    },
    /* El panel /admin, la puerta, la caché con respaldo, las fotos de R2, el
       inventario, el diario y el editor de textos (desde el 26 nov 2026).
       planes/plataforma-16bc/ en el repo de Marketing. */
    plataforma16bc({
      marca: {
        nombre: 'KaffeePlatz',
        logo: '/img/marca/emblema-sm.webp',
        acento: '#dec185',
        // WhatsApp de 16 Ball (soporte del panel), no el de la tienda.
        soporte: '573104949979',
        dominio: 'kaffeeplatz.co',
      },
      panel: { saludo: 'Andreina' },
      modulos: ['catalogo', 'inventario', 'diario', 'contenido'],
      // Esquema y semilla en src/contenido/ (las rutas por defecto del paquete).
      contenido: {},
      catalogo: {
        rutas: {
          producto: '/producto/[handle]',
          catalogo: '/catalogo',
          /* El JSON del carrito PROPIO de KP (no el módulo carrito del paquete):
             se borra de la caché en cada cambio de producto o de stock (v0.5.3). */
          extra: ['/api/carrito/catalogo.json'],
        },
        /* KP vende con su carrito propio (cierra por WhatsApp): el enlace de
           Mercado Libre es opcional y no es un aviso de «atención». */
        compra: 'propio',
        roles: ['armado', 'desarmado', 'en-uso', 'detalle', 'empaque'],
        canales: [{ id: 'mercadolibre', etiqueta: 'Mercado Libre' }],
      },
      inventario: {
        canales: [
          { id: 'whatsapp', etiqueta: 'WhatsApp' },
          { id: 'mercadolibre', etiqueta: 'Mercado Libre' },
          { id: 'dm', etiqueta: 'Mensaje directo' },
        ],
      },
      diario: {
        autor: 'KaffeePlatz',
        vistaPrevia: 'src/components/ArticuloVistaPrevia.astro',
        rutas: { articulo: '/diario/[handle]', diario: '/diario' },
      },
    }),
  ],
  image: {
    // Las imagenes de origen son locales (public/img + src/assets), no hay
    // dominios remotos. `sharp` NO corre en un Worker, pero aqui no hace
    // falta que corra: al estar todo prerenderizado, las imagenes se procesan
    // en el build (en Node) y lo que se despliega son los ficheros ya hechos.
    // Si en la fase 3 alguna pagina con <Imagen> deja de prerenderizarse,
    // habra que pasar a las transformaciones de Cloudflare Images (B.4).
    service: { entrypoint: 'astro/assets/services/sharp' },
  },
  vite: {
    plugins: [tailwindcss()],
    // Vite 8 apunta por defecto a navegadores de 2023 en adelante (Safari
    // 16.4) y reescribe el CSS en consecuencia: las media queries salen en
    // sintaxis de rango (`width<=860px`), que un iPhone con iOS 16.3 o anterior
    // no entiende, y el sitio se le veria desarmado. Estos son los objetivos
    // por defecto de Vite 6 (Astro 5), sin el 'es2020' que Rolldown no acepta
    // junto a la lista de navegadores: el sitio sigue sirviendo a los mismos
    // navegadores que antes de la subida.
    build: {
      target: ['edge88', 'firefox78', 'chrome87', 'safari14'],
      cssTarget: ['edge88', 'firefox78', 'chrome87', 'safari14'],
    },
  },
});
