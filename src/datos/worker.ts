/**
 * worker.ts — el ÚNICO sitio que sabe de dónde salen los bindings y el
 * `waitUntil` del Worker.
 *
 * ASTRO 7 + `@astrojs/cloudflare` 14
 * ===========================================================================
 *   - Los bindings (DB, MEDIOS) y los secretos (ADMIN_CLAVE_HASH) llegan por
 *     `import { env } from 'cloudflare:workers'`. Vale igual en `astro dev`
 *     (que ya corre en workerd), en el build y en producción.
 *   - El contexto de la petición (`waitUntil`) está en `Astro.locals.cfContext`.
 *   - `Astro.locals.runtime` sigue existiendo pero sus getters LANZAN («has
 *     been removed in Astro v6»): no se toca nunca.
 *
 * En Astro 5 era `locals.runtime.env` y `locals.runtime.ctx`, repetido en siete
 * ficheros. Las funciones conservan el parámetro `locals` aunque `env` ya no
 * salga de ahí, para no cambiar la firma de `base(locals)`, `medios(locals)`...
 * que usa todo el sitio. Es la misma forma que `src/nucleo/entorno.ts` del
 * paquete 16bc-plataforma, al que KaffeePlatz pasa después.
 */

import { env } from 'cloudflare:workers';

/** Las variables y bindings del Worker. `locals` no se usa (ver la cabecera). */
export function envDe(_locals?: unknown): Record<string, unknown> | undefined {
  return env as unknown as Record<string, unknown> | undefined;
}

type ConContexto = { cfContext?: { waitUntil?: (p: Promise<unknown>) => void } };

/** `ctx.waitUntil`, ya atado a su contexto, o `undefined` (p. ej. en el prerender). */
export function esperarDe(locals: unknown): ((p: Promise<unknown>) => void) | undefined {
  const ctx = (locals as ConContexto | undefined)?.cfContext;
  return ctx?.waitUntil ? ctx.waitUntil.bind(ctx) : undefined;
}
