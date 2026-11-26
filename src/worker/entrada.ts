/**
 * entrada.ts — el Worker de KaffeePlatz: el `fetch` de Astro y las tareas
 * programadas del núcleo de 16bc-plataforma (limpiar sesiones e intentos).
 *
 * Hasta el 26 nov 2026 aquí corría cada 5 minutos el barrido de reservas del
 * inventario propio. El paquete no tiene reservas (la venta se cierra por
 * WhatsApp): el cron pasa a una vez al día (wrangler.jsonc).
 */
import { handle } from '@astrojs/cloudflare/handler';
import { crearWorker, tareasDelNucleo } from '16bc-plataforma/worker';

export default crearWorker({ fetch: handle, tareas: tareasDelNucleo() });
