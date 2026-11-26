/**
 * consultas/productos.ts — el SQL del catálogo y la ficha, y nada más.
 *
 * DESDE EL 26 NOV 2026 LEE EL ESQUEMA DE 16bc-plataforma (migrations-plataforma/).
 * Las páginas y los componentes no cambian: esta capa devuelve EXACTAMENTE la
 * forma de `src/datos/formas.ts` que devolvía con el esquema propio de KP
 * (0001–0011). Lo que cambió es de dónde sale cada campo:
 *
 *   KP (antes)                        paquete (ahora)
 *   productos.descripcion_html     →  markdownASanado(productos.descripcion)
 *   productos.descripcion_texto    →  markdownATexto(productos.descripcion)
 *   productos.categoria            →  productos.categoria_id
 *   productos.vendor / coleccion   →  producto_atributos 'marca' / 'coleccion'
 *   variantes.id_externo           →  variantes.clave (la migración copió ahí el id de Shopify)
 *   variantes.disponible           →  variantes.a_la_venta
 *   stock_fisico − stock_reservado →  stock_fisico (el paquete no tiene reservas)
 *   opciones.valores (JSON)        →  opciones + opcion_valores
 *   imagenes.clave / variante_id   →  producto_imagenes.ruta / valor_id (el valor ES el título de la versión)
 *
 * Tres consultas planas (productos, variantes, imágenes) y no un JOIN grande:
 * en D1 se pagan las filas leídas. Todos los ORDER BY acaban en una columna
 * única: el orden es estable entre peticiones.
 */

import { markdownASanado, markdownATexto } from '16bc-plataforma/nucleo';
import type { Producto, Variante, Opcion, ImagenProducto } from '../formas';
import { formatearPrecio } from '../formas';

/** Lo que el Worker recibe como binding, tipado al mínimo que se usa. */
export interface BaseD1 {
  prepare(sql: string): {
    bind(...valores: unknown[]): {
      all<T = unknown>(): Promise<{ results: T[] }>;
      first<T = unknown>(): Promise<T | null>;
    };
    all<T = unknown>(): Promise<{ results: T[] }>;
    first<T = unknown>(): Promise<T | null>;
  };
}

const VENDOR = 'KaffeePlatz';

/* Con el inventario encendido, una versión se vende si está a la venta Y
   quedan unidades. Apagado, manda solo `a_la_venta` (lo de antes). */
const sqlVendible = (activo: boolean) => (activo ? '(v.a_la_venta = 1 AND v.stock_fisico > 0)' : 'v.a_la_venta');
/* «Encargable»: sin unidades pero no retirada a mano (o retirada sola por
   quedarse en 0). Solo importa en productos por encargo con inventario. */
const sqlEncargable = (activo: boolean) => (activo ? ', (v.a_la_venta = 1 OR v.agotada_auto = 1) AS encargable' : '');

async function miraElStock(db: BaseD1): Promise<boolean> {
  try {
    const fila = await db.prepare("SELECT valor FROM ajustes WHERE clave = 'inventario_activo'").first<{ valor: string }>();
    return fila?.valor === '1';
  } catch {
    return false;
  }
}

interface FilaProducto {
  id: number;
  handle: string;
  titulo: string;
  descripcion: string;
  precio: number | null;
  categoria_id: string | null;
  destacado: number;
  por_encargo: number;
  dias_encargo: number;
  vendor: string | null;
  coleccion: string | null;
}
interface FilaVariante {
  producto_id: number;
  clave: string;
  titulo: string;
  precio: number | null;
  disponible: number;
  sku: string | null;
  encargable?: number;
}
interface FilaImagen {
  producto_id: number;
  ruta: string | null;
  alt: string | null;
  variante_titulo: string | null;
}
interface FilaOpcion {
  producto_id: number;
  opcion_id: number;
  nombre: string;
  valor: string | null;
}

const CAMPOS = `p.id, p.handle, p.titulo, p.descripcion, p.precio, p.categoria_id, p.destacado, p.por_encargo, p.dias_encargo,
  (SELECT valor FROM producto_atributos a WHERE a.producto_id = p.id AND a.clave = 'marca') AS vendor,
  (SELECT valor FROM producto_atributos a WHERE a.producto_id = p.id AND a.clave = 'coleccion') AS coleccion`;

function relacionados(db: BaseD1, ids: number[], activo: boolean) {
  const marcas = ids.map(() => '?').join(', ');
  return Promise.all([
    db
      .prepare(
        `SELECT v.producto_id, v.clave, v.titulo, COALESCE(v.precio, p.precio) AS precio, v.sku,
                ${sqlVendible(activo)} AS disponible${sqlEncargable(activo)}
           FROM variantes v JOIN productos p ON p.id = v.producto_id
          WHERE v.producto_id IN (${marcas}) ORDER BY v.producto_id, v.orden, v.id`,
      )
      .bind(...ids)
      .all<FilaVariante>(),
    db
      .prepare(
        `SELECT o.producto_id, o.id AS opcion_id, o.nombre, ov.valor
           FROM opciones o LEFT JOIN opcion_valores ov ON ov.opcion_id = o.id
          WHERE o.producto_id IN (${marcas}) ORDER BY o.producto_id, o.orden, o.id, ov.orden, ov.id`,
      )
      .bind(...ids)
      .all<FilaOpcion>(),
    db
      .prepare(
        `SELECT i.producto_id, COALESCE(i.ruta, m.url) AS ruta, COALESCE(i.alt, m.alt) AS alt, ov.valor AS variante_titulo
           FROM producto_imagenes i
           LEFT JOIN opcion_valores ov ON ov.id = i.valor_id
           LEFT JOIN medios m ON m.id = i.medio_id
          WHERE i.producto_id IN (${marcas}) ORDER BY i.producto_id, i.orden, i.id`,
      )
      .bind(...ids)
      .all<FilaImagen>(),
  ]);
}

export async function todosLosProductos(db: BaseD1): Promise<Producto[]> {
  const activo = await miraElStock(db);
  const productos = await db
    .prepare(`SELECT ${CAMPOS} FROM productos p WHERE p.archivado_en IS NULL ORDER BY p.handle`)
    .all<FilaProducto>();
  const ids = productos.results.map((p) => p.id);
  if (!ids.length) return [];
  const [variantes, opciones, imagenes] = await relacionados(db, ids, activo);
  return coser(productos.results, variantes.results, opciones.results, imagenes.results, activo);
}

export async function productoPorHandle(db: BaseD1, handle: string): Promise<Producto | null> {
  const activo = await miraElStock(db);
  const fila = await db
    .prepare(`SELECT ${CAMPOS} FROM productos p WHERE p.handle = ? AND p.archivado_en IS NULL`)
    .bind(handle)
    .first<FilaProducto>();
  if (!fila) return null;
  const [variantes, opciones, imagenes] = await relacionados(db, [fila.id], activo);
  return coser([fila], variantes.results, opciones.results, imagenes.results, activo)[0] ?? null;
}

/** La categoría de un producto ARCHIVADO (para redirigir ahí), o null si nunca existió (R3). */
export async function handleArchivado(db: BaseD1, handle: string): Promise<{ categoria: string } | null> {
  const f = await db
    .prepare('SELECT categoria_id FROM productos WHERE handle = ? AND archivado_en IS NOT NULL')
    .bind(handle)
    .first<{ categoria_id: string | null }>();
  return f ? { categoria: f.categoria_id ?? 'otros' } : null;
}

function porProducto<T extends { producto_id: number }>(filas: T[]) {
  const m = new Map<number, T[]>();
  for (const f of filas) {
    const lista = m.get(f.producto_id);
    if (lista) lista.push(f);
    else m.set(f.producto_id, [f]);
  }
  return m;
}

function coser(
  productos: FilaProducto[],
  variantes: FilaVariante[],
  opciones: FilaOpcion[],
  imagenes: FilaImagen[],
  inventarioActivo: boolean,
): Producto[] {
  const vs = porProducto(variantes);
  const os = porProducto(opciones);
  const is = porProducto(imagenes);
  return productos.map((p) => {
    /* Por encargo solo con el inventario encendido: apagado, la forma es la
       de antes y nada sabe que existe el encargo. */
    const encargo = inventarioActivo && p.por_encargo === 1;
    const variantesDe = (vs.get(p.id) ?? []).map((v) => aVariante(v, encargo));
    const precio = p.precio ?? 0;
    return {
      handle: p.handle,
      titulo: p.titulo,
      vendor: p.vendor ?? VENDOR,
      descripcionHtml: markdownASanado(p.descripcion ?? ''),
      descripcionTexto: markdownATexto(p.descripcion ?? ''),
      precio,
      precioFormateado: formatearPrecio(precio),
      /* El paquete no tiene `productos.disponible`: un producto está
         disponible si alguna de sus versiones lo está. Es lo que KP ya hacía
         con el inventario encendido, que es su estado desde el 2 nov. */
      disponible: variantesDe.some((v) => v.disponible),
      variantes: variantesDe,
      opciones: aOpciones(os.get(p.id) ?? []),
      imagenes: (is.get(p.id) ?? []).filter((i) => i.ruta).map((i) => aImagen(i, p.titulo)),
      ...(p.coleccion ? { coleccion: p.coleccion } : {}),
      categoria: p.categoria_id ?? 'otros',
      ...(p.destacado === 1 ? { destacado: true } : {}),
      ...(encargo ? { diasEncargo: p.dias_encargo } : {}),
    };
  });
}

function aVariante(v: FilaVariante, productoPorEncargo: boolean): Variante {
  /* Sin unidades vendibles y no retirada a mano, en un producto por encargo
     con el inventario encendido: se puede pedir, por encargo. */
  const encargo = productoPorEncargo && v.disponible !== 1 && v.encargable === 1;
  const precio = v.precio ?? 0;
  return {
    /* La clave pública. En las versiones que vinieron de KP es el id de
       Shopify: el mismo que guardan los carritos en el navegador. */
    id: v.clave,
    titulo: v.titulo,
    precio,
    precioFormateado: formatearPrecio(precio),
    disponible: v.disponible === 1 || encargo,
    sku: v.sku,
    ...(encargo ? { encargo: true as const } : {}),
  };
}

function aOpciones(filas: FilaOpcion[]): Opcion[] {
  const porOpcion = new Map<number, Opcion>();
  for (const f of filas) {
    let o = porOpcion.get(f.opcion_id);
    if (!o) porOpcion.set(f.opcion_id, (o = { nombre: f.nombre, valores: [] }));
    if (f.valor !== null) o.valores.push(f.valor);
  }
  return [...porOpcion.values()];
}

function aImagen(i: FilaImagen, titulo: string): ImagenProducto {
  return {
    src: i.ruta as string,
    alt: i.alt ?? titulo,
    /* El componente compara contra TÍTULOS de versión: el valor de la opción
       es ese título (la migración los dejó iguales y el panel los mantiene). */
    ...(i.variante_titulo ? { variante: i.variante_titulo } : {}),
  };
}
