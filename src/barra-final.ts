/**
 * barra-final.ts — /catalogo → /catalogo/ con 301.
 *
 * Es lo único que queda del middleware propio de KaffeePlatz: la puerta del
 * panel, la caché con respaldo y las cabeceras las pone 16bc-plataforma desde
 * el 26 nov 2026. Va como middleware 'pre' ANTES de los del paquete (ver
 * astro.config.mjs): si la caché respondiera primero, /catalogo sin barra
 * saldría con la copia de /catalogo/, que comparte clave, y Google vería dos
 * direcciones para la misma página.
 *
 * La regla es la de siempre: solo GET/HEAD, ni el panel, ni ficheros (con
 * extensión), ni rutas internas (/__…), ni lo prerenderizado en el build.
 */
import { defineMiddleware } from 'astro:middleware';
import { esRutaDelPanel } from '16bc-plataforma/nucleo';

function sinBarraFinal(request: Request, url: URL): string | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const p = url.pathname;
  if (p === '/' || p.endsWith('/') || esRutaDelPanel(p)) return null;
  if (/\.[a-z0-9]+$/i.test(p.split('/').pop() ?? '')) return null;
  if (p.startsWith('/__')) return null;
  return `${p}/${url.search}`;
}

export const onRequest = defineMiddleware((context, next) => {
  const conBarra = context.isPrerendered ? null : sinBarraFinal(context.request, context.url);
  if (conBarra) return new Response(null, { status: 301, headers: { Location: conBarra } });
  return next();
});
