/**
 * env.d.ts — qué hay en `Astro.locals`.
 *
 * POR QUE ESTE FICHERO EXISTE
 * ===========================================================================
 * `Astro.locals` es el saco donde el adaptador deja el contexto de Cloudflare
 * (`cfContext`) y donde las páginas dejan sus etiquetas de caché. Sin declararlo, TypeScript
 * no sabe qué deja ahí cada página y `astro check` da error en el middleware.
 *
 * Pero el motivo de fondo es mejor que callar un error: este fichero es EL
 * CONTRATO de lo que una página puede esperar en `locals` y de lo que puede
 * dejar ahí. Es el sitio donde se lee, de un vistazo, qué atraviesa la petición.
 */

declare namespace App {
  interface Locals {
    /*
     * Los bindings de Cloudflare (DB, MEDIOS) y los secretos YA NO están aquí:
     * desde Astro 7 + adaptador 14 llegan por `import { env } from
     * 'cloudflare:workers'`, y `locals.runtime` lanza si se lee. El contexto de
     * la petición (`waitUntil`) es `locals.cfContext`, que declara el propio
     * adaptador. Ninguna página los toca: la única frontera es
     * `src/datos/worker.ts` (y, para D1, `catalogo.ts` y `diario.ts`, regla F.1).
     */

    /**
     * De qué depende esta página, para poder purgar solo lo que cambió cuando
     * la dueña guarde (R2/R9) en vez de tirar la caché entera.
     *
     * La página la escribe con `marcarEtiquetas(Astro.locals, [...])` y el
     * middleware la lee. Una página dinámica que NO la ponga no se cachea, que
     * es el valor por defecto seguro: cachear algo que no debía es peor que no
     * cachear algo que podía.
     */
    etiquetasCache?: string[];

    /**
     * La página pinta un «Queda 1»: el middleware le da un `s-maxage` corto
     * (R15, `SEGUNDOS_CACHE_CORTA`). Lo pone `marcarCacheCorta` desde quien
     * pinta el aviso, y el middleware lo lee DESPUÉS de tener el HTML entero,
     * porque las tarjetas lo marcan mientras se renderizan.
     */
    cacheCorta?: boolean;

    /**
     * FASE 4. La sesión del panel, puesta por la puerta (`src/admin/puerta.ts`).
     *
     * Una página de `/admin` puede dar por hecho que esto EXISTE: si no hubiera
     * sesión, la puerta habría cortado la petición en el middleware y la página
     * no se estaría renderizando. Es opcional en el tipo porque en las rutas
     * públicas no está, no porque una página del panel deba comprobarlo.
     */
    panel?: {
      sesion: { id: string; expira: Date };
    };

    /**
     * La cookie de sesión renovada, si la puerta decidió estirar la caducidad
     * en esta petición. La entrega el middleware; ninguna página la toca.
     */
    cookieRenovada?: string;
  }
}

/**
 * Lo que el sitio usa de `cloudflare:workers` (ver src/datos/worker.ts). Basta
 * con `env`: cada frontera (`base()`, `medios()`, `secreto()`) comprueba su
 * binding antes de usarlo, así que aquí no hace falta el tipo completo de
 * Workers (`wrangler types` genera 14.000 líneas para esto).
 */
declare module 'cloudflare:workers' {
  export const env: Record<string, unknown>;
}
