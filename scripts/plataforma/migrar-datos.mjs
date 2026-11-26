/**
 * migrar-datos.mjs — pasa los datos de KaffeePlatz (esquema propio 0001–0011)
 * al esquema de 16bc-plataforma, para cargarlos en una base D1 NUEVA.
 *
 * Por qué una base nueva y no renombrar tablas en la de siempre (26 nov 2026):
 * la tienda vieja sigue leyendo su base intacta hasta el minuto del cambio, y
 * volver atrás es publicar la versión anterior del Worker, que apunta a la base
 * vieja. Nada se pierde ni se reescribe en la base de producción.
 *
 * Uso:
 *   node scripts/plataforma/migrar-datos.mjs <export-de-la-base-vieja.sql> [--salida tmp/plataforma/datos.sql]
 *
 * 1. Carga el export (wrangler d1 export) en una base SQLite en memoria.
 * 2. Crea otra con las migraciones de `migrations-plataforma/`.
 * 3. Copia, convierte y comprueba (totales, stock, claves foráneas).
 * 4. Escribe los INSERT para la base nueva, que ya tiene las migraciones:
 *      npx wrangler d1 migrations apply <base-nueva> --remote
 *      npx wrangler d1 execute <base-nueva> --remote --file tmp/plataforma/datos.sql
 *
 * Se detiene (código 1) ante lo que no sabe convertir sin perder algo: un
 * precio 0, una reserva viva, una descripción con imagen o tabla.
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { htmlAMarkdownConAvisos } from '16bc-plataforma/html-a-markdown';

const args = process.argv.slice(2);
const origen = args.find((a) => !a.startsWith('--'));
const iSalida = args.indexOf('--salida');
const salida = iSalida >= 0 ? args[iSalida + 1] : 'tmp/plataforma/datos.sql';
if (!origen) {
  console.error('Uso: node scripts/plataforma/migrar-datos.mjs <export.sql> [--salida tmp/plataforma/datos.sql]');
  process.exit(1);
}

const problemas = [];
const avisos = [];
const parar = (m) => problemas.push(m);

/* ----------------------------------------------------------------- bases */
const viejo = new DatabaseSync(':memory:');
viejo.exec('PRAGMA foreign_keys = OFF;');
viejo.exec(readFileSync(origen, 'utf8'));
const v = (sql, ...p) => viejo.prepare(sql).all(...p);
const v1 = (sql, ...p) => viejo.prepare(sql).get(...p);

const nuevo = new DatabaseSync(':memory:');
nuevo.exec('PRAGMA foreign_keys = ON;');
const dirMig = 'migrations-plataforma';
for (const f of readdirSync(dirMig).filter((x) => x.endsWith('.sql')).sort()) {
  nuevo.exec(readFileSync(join(dirMig, f), 'utf8'));
}
const n = (sql, ...p) => nuevo.prepare(sql).run(...p);
const n1 = (sql, ...p) => nuevo.prepare(sql).get(...p);

/* ------------------------------------------------------- condiciones previas */
const cero = v1('SELECT (SELECT COUNT(*) FROM productos WHERE precio = 0) + (SELECT COUNT(*) FROM variantes WHERE precio = 0) AS n').n;
if (cero) parar(`Hay ${cero} precios en 0. Renne decidió (26 nov) que no debería haber ninguno: revisar antes de migrar.`);
const reservado = v1('SELECT COUNT(*) AS n FROM variantes WHERE stock_reservado <> 0').n;
if (reservado) parar(`Hay ${reservado} versiones con stock reservado. El paquete no tiene reservas.`);
try {
  const vivas = v1("SELECT COUNT(*) AS n FROM reservas WHERE estado NOT IN ('liberada', 'confirmada', 'vencida', 'caducada')").n;
  if (vivas) parar(`Hay ${vivas} reservas vivas.`);
} catch {
  /* sin tabla de reservas: nada que comprobar */
}

const slug = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'valor';

const PREFIJO_DIARIO = 'diario:';
const inventarioActivo = v1("SELECT valor, updated_at FROM ajustes WHERE clave = 'inventario_activo'");

nuevo.exec('PRAGMA defer_foreign_keys = ON;');
nuevo.exec('BEGIN');

/* ------------------------------------------------------------- categorías */
for (const c of v("SELECT id, nombre, orden FROM categorias WHERE ambito = 'producto' ORDER BY orden, id")) {
  n('INSERT INTO categorias (id, nombre, orden) VALUES (?, ?, ?)', c.id, c.nombre, c.orden);
}
for (const c of v("SELECT id, nombre, descripcion, orden FROM categorias WHERE ambito = 'diario' ORDER BY orden, id")) {
  const id = c.id.startsWith(PREFIJO_DIARIO) ? c.id.slice(PREFIJO_DIARIO.length) : c.id;
  n('INSERT INTO temas (id, nombre, descripcion, orden) VALUES (?, ?, ?, ?)', id, c.nombre, c.descripcion, c.orden);
}
const idsCategoria = new Set(v("SELECT id FROM categorias WHERE ambito = 'producto'").map((c) => c.id));

/* -------------------------------------------------------------- productos */
for (const p of v('SELECT * FROM productos ORDER BY id')) {
  const { markdown, avisos: av } = htmlAMarkdownConAvisos(p.descripcion_html ?? '');
  if (av?.length) parar(`${p.handle}: la descripción no se convierte sin pérdida (${av.join(', ')}).`);
  n(
    `INSERT INTO productos (id, handle, titulo, categoria_id, descripcion, precio, destacado, orden, archivado_en,
                            version, version_variantes, created_at, updated_at, por_encargo, dias_encargo)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`,
    p.id, p.handle, p.titulo, idsCategoria.has(p.categoria) ? p.categoria : null, markdown, p.precio, p.destacado,
    p.archivado_en, p.version, p.version_variantes ?? 1, p.created_at, p.updated_at, p.por_encargo ?? 0, p.dias_encargo ?? 15,
  );
  if (p.vendor && p.vendor !== 'KaffeePlatz') n('INSERT INTO producto_atributos (producto_id, clave, valor) VALUES (?, ?, ?)', p.id, 'marca', p.vendor);
  if (p.coleccion) n('INSERT INTO producto_atributos (producto_id, clave, valor, orden) VALUES (?, ?, ?, 1)', p.id, 'coleccion', p.coleccion);
}

/* -------------------------------------------------- opciones y variantes */
/* En KP cada producto tiene como mucho una opción, y sus valores son los
   títulos de sus versiones (comprobado el 26 nov). Si eso deja de ser cierto,
   se detiene: no se inventa una matriz. */
const valorDeVariante = new Map(); // variante KP id → opcion_valores.id
const ultimoMovimiento = new Map(v("SELECT variante_id, MAX(created_at) AS f FROM movimientos WHERE afecta = 'fisico' GROUP BY variante_id").map((r) => [r.variante_id, r.f]));
const encendidoEn = inventarioActivo?.valor === '1' ? inventarioActivo.updated_at : null;

for (const p of v('SELECT id, handle, created_at FROM productos ORDER BY id')) {
  const opciones = v('SELECT * FROM opciones WHERE producto_id = ? ORDER BY orden, id', p.id);
  const variantes = v('SELECT * FROM variantes WHERE producto_id = ? ORDER BY orden, id', p.id);
  if (opciones.length > 1) parar(`${p.handle}: tiene ${opciones.length} opciones; la migración espera una como mucho.`);
  let porTitulo = new Map();
  if (opciones.length === 1) {
    const o = opciones[0];
    const valores = JSON.parse(o.valores || '[]');
    const tipo = o.nombre.trim().toLowerCase() === 'color' ? 'color' : 'otro';
    const { lastInsertRowid: opcionId } = n('INSERT INTO opciones (id, producto_id, nombre, tipo, orden) VALUES (?, ?, ?, ?, ?)', o.id, p.id, o.nombre, tipo, o.orden ?? 0);
    const claves = new Set();
    valores.forEach((valor, i) => {
      let clave = slug(valor);
      while (claves.has(clave)) clave += '-2';
      claves.add(clave);
      const { lastInsertRowid } = n('INSERT INTO opcion_valores (opcion_id, valor, clave, orden) VALUES (?, ?, ?, ?)', opcionId, valor, clave, i);
      porTitulo.set(valor, { opcionId, valorId: Number(lastInsertRowid) });
    });
    for (const va of variantes) if (!porTitulo.has(va.titulo)) parar(`${p.handle}: la versión «${va.titulo}» no es un valor de su opción «${o.nombre}».`);
  } else if (variantes.length > 1) {
    parar(`${p.handle}: tiene ${variantes.length} versiones y ninguna opción.`);
  }
  for (const va of variantes) {
    const clave = va.id_externo || `${p.handle}-${slug(va.titulo)}`;
    n(
      `INSERT INTO variantes (id, producto_id, clave, titulo, precio, a_la_venta, sku, orden, stock_fisico, contada_en,
                              version, created_at, updated_at, agotada_auto)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      va.id, p.id, clave, va.titulo, va.precio, va.disponible, va.sku, va.orden ?? 0, va.stock_fisico ?? 0,
      ultimoMovimiento.get(va.id) ?? encendidoEn, va.version ?? 1, p.created_at, p.created_at, va.agotada_auto ?? 0,
    );
    const vv = porTitulo.get(va.titulo);
    if (vv) {
      n('INSERT INTO variante_valores (variante_id, opcion_id, valor_id) VALUES (?, ?, ?)', va.id, vv.opcionId, vv.valorId);
      valorDeVariante.set(va.id, vv.valorId);
    }
  }
}

/* --------------------------------------------------------------- imágenes */
for (const i of v('SELECT * FROM imagenes WHERE por_revisar = 0 ORDER BY producto_id, orden, id')) {
  n(
    'INSERT INTO producto_imagenes (id, producto_id, valor_id, ruta, rol, alt, orden, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    i.id, i.producto_id, i.variante_id ? valorDeVariante.get(i.variante_id) ?? null : null, i.clave, i.rol ?? 'foto', i.alt, i.orden ?? 0, i.created_at,
  );
  if (i.variante_id && !valorDeVariante.has(i.variante_id)) avisos.push(`imagen ${i.id}: su versión no tiene valor de opción; queda para todo el producto.`);
}
const sinRevisar = v1('SELECT COUNT(*) AS n FROM imagenes WHERE por_revisar = 1').n;
if (sinRevisar) avisos.push(`${sinRevisar} fotos «por revisar» no se copian (la tienda tampoco las mostraba).`);

/* -------------------------------------------------------------- artículos */
const idsTema = new Set(nuevo.prepare('SELECT id FROM temas').all().map((t) => t.id));
for (const a of v('SELECT * FROM articulos ORDER BY id')) {
  const tema = a.categoria?.startsWith(PREFIJO_DIARIO) ? a.categoria.slice(PREFIJO_DIARIO.length) : a.categoria;
  n(
    `INSERT INTO articulos (id, handle, titulo, fecha, autor, resumen, cuerpo_md, cuerpo_html, tema_id, portada_ruta,
                            publicado, archivado_en, version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    a.id, a.handle, a.titulo, a.fecha, a.autor, a.resumen ?? '', a.cuerpo_md ?? '', a.cuerpo_html ?? '',
    idsTema.has(tema) ? tema : null, a.imagen || null, a.publicado, a.archivado_en, a.version ?? 1, a.created_at, a.updated_at,
  );
}

/* ---------------------------------------------------- despachos y libro */
for (const d of v('SELECT * FROM despachos ORDER BY id')) {
  const nota = [d.nota, d.pedido_id ? `Pedido ${d.pedido_id}` : null, d.sin_stock ? 'Vendido sin stock' : null].filter(Boolean).join(' · ') || null;
  n(
    'INSERT INTO despachos (id, created_at, canal, cliente, nota, estado, despachado_en, version) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
    d.id, d.created_at, d.origen, d.cliente, nota, d.estado, d.despachado_en,
  );
}
for (const it of v('SELECT * FROM despacho_items ORDER BY id')) {
  n('INSERT INTO despacho_items (id, despacho_id, variante_id, cantidad, titulo, precio_unitario) VALUES (?, ?, ?, ?, ?, ?)',
    it.id, it.despacho_id, it.variante_id, it.cantidad, it.titulo, it.precio_unitario);
}
const canalDeDespacho = new Map(v('SELECT id, origen FROM despachos').map((d) => [d.id, d.origen]));
const canalesUsados = new Set();
for (const m of v("SELECT * FROM movimientos WHERE afecta = 'fisico' ORDER BY id")) {
  let motivo = m.motivo;
  let canal = null;
  if (motivo === 'venta_whatsapp') { motivo = 'venta'; canal = 'whatsapp'; }
  else if (motivo === 'venta_bold') { motivo = 'venta'; canal = 'bold'; }
  else if (motivo === 'despacho') { motivo = 'venta'; canal = canalDeDespacho.get(m.despacho_id) ?? 'whatsapp'; }
  else if (!['entrada', 'devolucion', 'ajuste', 'anulacion'].includes(motivo)) parar(`movimiento ${m.id}: motivo «${m.motivo}» sin equivalente.`);
  if (canal) canalesUsados.add(canal);
  const nota = [m.nota, m.pedido_id ? `Pedido ${m.pedido_id}` : null].filter(Boolean).join(' · ') || null;
  n('INSERT INTO movimientos (id, created_at, variante_id, cantidad, motivo, canal, quien, despacho_id, nota) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    m.id, m.created_at, m.variante_id, m.cantidad, motivo, canal, m.quien ?? 'panel', m.despacho_id, nota);
}
if (canalesUsados.has('bold')) avisos.push("Hay ventas por Bold: agregar { id: 'bold', etiqueta: 'Bold' } a inventario.canales.");

/* ------------------------------------------------------ ajustes, auditoría */
for (const a of v("SELECT * FROM ajustes WHERE clave <> 'reserva_minutos'")) {
  n('INSERT INTO ajustes (clave, valor, updated_at) VALUES (?, ?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor, updated_at = excluded.updated_at', a.clave, a.valor, a.updated_at);
}
for (const a of v('SELECT * FROM auditoria ORDER BY id')) {
  n('INSERT INTO auditoria (id, created_at, entidad, entidad_id, accion, antes, nota) VALUES (?, ?, ?, ?, ?, ?, ?)',
    a.id, a.created_at, a.entidad, String(a.entidad_id), a.accion, a.antes, a.nota);
}
n("INSERT INTO auditoria (entidad, entidad_id, accion, nota) VALUES ('sistema', 'plataforma', 'migrar', ?)",
  `Datos copiados del esquema propio de KaffeePlatz a 16bc-plataforma (${new Date().toISOString().slice(0, 10)}).`);

nuevo.exec('COMMIT');

/* ------------------------------------------------------------ comprobaciones */
const cuenta = (db, t, w = '') => db.prepare(`SELECT COUNT(*) AS n FROM ${t} ${w}`).get().n;
const comparar = [
  ['productos', cuenta(viejo, 'productos'), cuenta(nuevo, 'productos')],
  ['variantes', cuenta(viejo, 'variantes'), cuenta(nuevo, 'variantes')],
  ['imágenes', cuenta(viejo, 'imagenes', 'WHERE por_revisar = 0'), cuenta(nuevo, 'producto_imagenes')],
  ['artículos', cuenta(viejo, 'articulos'), cuenta(nuevo, 'articulos')],
  ['categorías', cuenta(viejo, 'categorias', "WHERE ambito = 'producto'"), cuenta(nuevo, 'categorias')],
  ['temas', cuenta(viejo, 'categorias', "WHERE ambito = 'diario'"), cuenta(nuevo, 'temas')],
  ['movimientos', cuenta(viejo, 'movimientos', "WHERE afecta = 'fisico'"), cuenta(nuevo, 'movimientos')],
  ['despachos', cuenta(viejo, 'despachos'), cuenta(nuevo, 'despachos')],
  ['stock total', v1('SELECT COALESCE(SUM(stock_fisico), 0) AS n FROM variantes').n, n1('SELECT COALESCE(SUM(stock_fisico), 0) AS n FROM variantes').n],
  ['precios (suma)', v1('SELECT SUM(precio) AS n FROM variantes').n, n1('SELECT SUM(precio) AS n FROM variantes').n],
];
for (const [qué, a, b] of comparar) if (a !== b) parar(`${qué}: ${a} en la base vieja, ${b} en la nueva.`);

const fk = nuevo.prepare('PRAGMA foreign_key_check').all();
if (fk.length) parar(`Claves foráneas rotas: ${JSON.stringify(fk.slice(0, 5))}`);
const descuadres = nuevo
  .prepare('SELECT v.clave, v.stock_fisico, COALESCE(SUM(m.cantidad), 0) AS suma FROM variantes v LEFT JOIN movimientos m ON m.variante_id = v.id GROUP BY v.id HAVING v.stock_fisico <> suma')
  .all();
if (descuadres.length) avisos.push(`${descuadres.length} versiones cuyo stock no es la suma de su historial (el cuadre del panel las mostrará).`);

console.log('Comparación (vieja → nueva):');
for (const [qué, a, b] of comparar) console.log(`  ${a === b ? 'OK ' : 'MAL'} ${qué}: ${a} → ${b}`);
for (const a of avisos) console.log(`AVISO: ${a}`);
if (problemas.length) {
  for (const p of problemas) console.error(`DETENIDO: ${p}`);
  process.exit(1);
}

/* -------------------------------------------------------- escribir los INSERT */
const ORDEN = [
  'ajustes', 'auditoria', 'categorias', 'productos', 'producto_atributos', 'producto_enlaces', 'opciones', 'opcion_valores',
  'variantes', 'variante_valores', 'producto_imagenes', 'temas', 'articulos', 'despachos', 'despacho_items', 'movimientos',
];
const lit = (x) => (x === null || x === undefined ? 'NULL' : typeof x === 'number' || typeof x === 'bigint' ? String(x) : `'${String(x).replace(/'/g, "''")}'`);
const lineas = [
  '-- Datos de KaffeePlatz en el esquema de 16bc-plataforma.',
  `-- Generado por scripts/plataforma/migrar-datos.mjs desde ${origen} el ${new Date().toISOString()}.`,
  '-- Se aplica sobre una base NUEVA que ya tiene las migraciones de migrations-plataforma/.',
  'PRAGMA defer_foreign_keys = true;',
  // La 0300 siembra inventario_activo = 0: se reemplaza por el valor real.
  "DELETE FROM ajustes WHERE clave = 'inventario_activo';",
];
for (const t of ORDEN) {
  const filas = nuevo.prepare(`SELECT * FROM ${t}`).all();
  if (!filas.length) continue;
  const cols = Object.keys(filas[0]);
  for (const f of filas) lineas.push(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map((c) => lit(f[c])).join(', ')});`);
}
mkdirSync(dirname(salida), { recursive: true });
writeFileSync(salida, lineas.join('\n') + '\n');
console.log(`Escrito ${salida} (${lineas.length} líneas).`);
