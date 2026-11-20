/**
 * worker/entrada.ts — el `main` del Worker: el sitio de Astro más el cron.
 * ===========================================================================
 * Enganchado en producción (`wrangler.jsonc`) y en pruebas
 * (`wrangler.dev.jsonc`): los dos tienen `"main": "./src/worker/entrada.ts"`
 * y `triggers.crons`.
 *
 * POR QUÉ HACE FALTA UN `main` PROPIO
 * ---------------------------------------------------------------------------
 * El Cron Trigger de Cloudflare invoca el export `scheduled()` del Worker. El
 * `main` por defecto del adaptador (`@astrojs/cloudflare/entrypoints/server`)
 * solo exporta `fetch`. Este módulo exporta el `fetch` de Astro INTACTO —el
 * `handle` del adaptador, la misma función que usaría el `main` por
 * defecto— y le añade `scheduled`. El sitio se sirve exactamente igual.
 *
 * Astro 5 + adaptador 12 (hasta nov 2026): el adaptador generaba
 * `dist/_worker.js/index.js` y este fichero lo importaba de ahí, con un
 * `@ts-ignore` porque `dist/` podía no existir al chequear. Con el adaptador
 * 14 el `main` es esto mismo y el build lo empaqueta en `dist/server/`: ya
 * no hay dependencia de un build previo. Es la forma que documenta el adaptador
 * (y la de `crearWorker` en el paquete 16bc-plataforma).
 *
 * POR QUÉ ESTE FICHERO NO ESTÁ EN `src/pages/` NI EN `src/datos/`
 * ---------------------------------------------------------------------------
 * No es una página ni es la capa de datos: es el punto de entrada del runtime,
 * que es una tercera cosa. `src/worker/` deja claro que lo que hay dentro
 * habla con Cloudflare y no con Astro.
 */

import { handle } from '@astrojs/cloudflare/handler';
import { barrerReservas, tocaElCuadre } from '../datos/barrido';
import type { BaseD1Escritura } from '../datos/consultas/inventario-formas';

interface EntornoWorker {
  DB?: BaseD1Escritura;
  [clave: string]: unknown;
}

interface ContextoCron {
  waitUntil?: (promesa: Promise<unknown>) => void;
}

export default {
  /* El `fetch` de Astro, intacto. El sitio no se entera de que esto existe. */
  fetch: handle,

  /**
   * El Cron Trigger. Cada 5 minutos, según `triggers.crons` de wrangler.jsonc.
   *
   * NO LANZA NUNCA. Un `scheduled` que revienta no deja constancia útil y esto
   * corre sin nadie delante; `barrerReservas` ya devuelve lo que hizo y
   * registra sus fallos. Aquí solo se atrapa lo que ni eso pudo prever (que no
   * haya binding, por ejemplo), para que el log diga la verdad.
   */
  async scheduled(
    evento: { cron?: string; scheduledTime?: number },
    env: EntornoWorker,
    _ctx: ContextoCron,
  ): Promise<void> {
    const db = env.DB;
    if (!db?.prepare) {
      console.error(
        '[cron] no hay binding DB: el barrido de reservas no corre. ' +
          'Comprueba `d1_databases` en wrangler.jsonc.',
      );
      return;
    }
    try {
      /* La hora PROGRAMADA de la pasada, no la de reloj: si el runtime la
         arranca con unos segundos de retraso, el cuadre de las 5:00 UTC no se
         salta. (En local `/__scheduled` ignora `?time=` y manda la hora de reloj:
         el cuadre se prueba desde el panel, que usa la misma `cuadre()`.) */
      await barrerReservas(db, tocaElCuadre(new Date(evento.scheduledTime ?? Date.now())));
    } catch (fallo) {
      console.error(
        '[cron] el barrido falló de forma inesperada:',
        fallo instanceof Error ? fallo.message : fallo,
      );
    }
  },
};
