/**
 * publicar-dev.mjs — `npm run deploy:dev`: publica en el Worker de PRUEBAS
 * (kaffeeplatz-dev.16ballcreations.workers.dev). Nunca toca producción.
 * ===========================================================================
 * Antes era una línea de package.json:
 *
 *   SITE_URL=… astro build && verificar-puerta && verificar-noindex
 *     && wrangler deploy --config wrangler.dev.jsonc
 *
 * Con Astro 7 + adaptador 14 eso ya no vale por dos motivos:
 *
 *   1. El build EMPAQUETA el Worker con la configuración de wrangler que se le
 *      indica (`configPath` en astro.config.mjs, aquí KP_WRANGLER) y deja una
 *      copia en dist/server/wrangler.json. `wrangler deploy --config
 *      wrangler.dev.jsonc` se saltaría ese paquete y subiría src/ sin compilar.
 *      Lo correcto es `wrangler deploy` a secas, que encuentra la generada.
 *   2. `VAR=valor comando` no funciona en la consola de Windows.
 *
 * No exige que el commit esté en GitHub (eso es para producción, ver
 * publicar.mjs): el entorno de pruebas está para probar antes de subir.
 *
 * Los argumentos extra pasan a wrangler (`npm run deploy:dev -- --dry-run`).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const bin = (paquete, ruta) => join(dirname(require.resolve(`${paquete}/package.json`)), ruta);
const correr = (entrada, args) => execFileSync(process.execPath, [entrada, ...args], { stdio: 'inherit' });

process.env.SITE_URL = 'https://kaffeeplatz-dev.16ballcreations.workers.dev';
process.env.KP_WRANGLER = 'wrangler.dev.jsonc';
delete process.env.BASE_PATH;

correr(bin('astro', 'bin/astro.mjs'), ['build']);
correr(bin('16bc-plataforma', 'bin/16bc-plataforma.mjs'), ['verificar-puerta']);
correr('scripts/verificar-noindex.mjs', []);

const generada = JSON.parse(readFileSync('dist/server/wrangler.json', 'utf8'));
if (generada.name !== 'kaffeeplatz-dev') {
  console.error(`\nNO SE PUBLICA: el build salió para «${generada.name}», no para «kaffeeplatz-dev».\n`);
  process.exit(1);
}

let commit = '';
try {
  commit = execFileSync('git', ['log', '-1', '--format=%h %s'], { encoding: 'utf8' }).trim();
} catch {}
correr(bin('wrangler', 'bin/wrangler.js'), [
  'deploy',
  ...(commit ? ['--message', `[pruebas] ${commit}`.slice(0, 100)] : []),
  ...process.argv.slice(2),
]);
