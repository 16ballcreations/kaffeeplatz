/**
 * cambio-produccion.mjs — la ventana del cambio de KaffeePlatz a 16bc-plataforma.
 *
 * Hace, en orden y deteniéndose al primer fallo:
 *   1. export de la base VIEJA de producción (`kaffeeplatz`), solo lectura;
 *   2. conversión al esquema del paquete (migrar-datos.mjs: si algo no cuadra, se detiene);
 *   3. comprueba que la base NUEVA (`kaffeeplatz-plataforma`) está vacía de datos;
 *   4. carga los datos y los textos editables en la base nueva.
 *
 * NO publica: después se corre `npm run deploy` (desde la rama subida a GitHub).
 * Mientras no se publique, kaffeeplatz.co sigue leyendo la base vieja, que este
 * script nunca modifica. Volver atrás = no publicar, o Rollback del Worker.
 *
 * Uso (desde la carpeta del sitio, con Andreina avisada de no usar el panel):
 *   node scripts/plataforma/cambio-produccion.mjs
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const bin = (paquete, ruta) => join(dirname(require.resolve(`${paquete}/package.json`)), ruta);
const WRANGLER = bin('wrangler', 'bin/wrangler.js');
const PLATAFORMA = bin('16bc-plataforma', 'bin/16bc-plataforma.mjs');
const node = (args, opciones = {}) => execFileSync(process.execPath, args, { stdio: 'inherit', ...opciones });
const sello = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const exportado = `tmp/plataforma/prod-${sello}.sql`;
const datos = `tmp/plataforma/datos-prod-${sello}.sql`;

const paso = (n, texto) => console.log(`\n── ${n}. ${texto}`);

paso(1, 'Export de la base vieja (kaffeeplatz), solo lectura');
node([WRANGLER, 'd1', 'export', 'kaffeeplatz', '--remote', '--output', exportado]);

paso(2, 'Conversión al esquema del paquete');
node(['scripts/plataforma/migrar-datos.mjs', exportado, '--salida', datos]); // sale con 1 si algo no cuadra

paso(3, 'La base nueva tiene que estar sin datos');
const salida = execFileSync(
  process.execPath,
  [WRANGLER, 'd1', 'execute', 'kaffeeplatz-plataforma', '--remote', '--json', '--command', 'SELECT (SELECT COUNT(*) FROM productos) + (SELECT COUNT(*) FROM articulos) + (SELECT COUNT(*) FROM contenido) AS n'],
  { encoding: 'utf8' },
);
const n = JSON.parse(salida)[0].results[0].n;
if (n !== 0) {
  console.error(`\nDETENIDO: kaffeeplatz-plataforma ya tiene ${n} filas de datos. No se carga encima.`);
  process.exit(1);
}

paso(4, 'Carga de datos y textos en kaffeeplatz-plataforma');
node([WRANGLER, 'd1', 'execute', 'kaffeeplatz-plataforma', '--remote', '--file', datos]);
node([PLATAFORMA, 'contenido-sembrar', '--remoto']);

console.log(`
Listo. La base nueva tiene los datos de ${exportado}.
Ahora: npm run deploy  (kaffeeplatz.co pasa a la versión nueva al publicar).
Volver atrás: Cloudflare → Workers → kaffeeplatz → Deployments → versión anterior → Rollback.`);
