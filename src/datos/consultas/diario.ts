/**
 * consultas/diario.ts — el SQL del diario, y nada más.
 *
 * Mismo criterio que `consultas/productos.ts`: aquí solo hay SQL y conversión
 * de filas. La resiliencia (try/catch, caché, respaldo) vive en
 * `src/datos/diario.ts`.
 *
 * Desde el 26 nov 2026 lee el esquema de 16bc-plataforma:
 *   articulos.imagen    → portada_ruta, o la URL del medio subido (portada_medio_id)
 *   articulos.categoria → tema_id (sin el prefijo 'diario:', que ya no existe)
 *   categorias (ambito 'diario') → temas
 *
 * EL CUERPO SOLO SE PIDE CUANDO SE VA A PINTAR: la lista no trae los cuerpos,
 * y `cuerpo_md` no sale nunca de esta capa (es para reeditar en el panel).
 * Lo que se pinta es `cuerpo_html`, que ya pasó por el saneador al guardarse.
 */

import type { Articulo } from '../formas';
import { aFecha } from '../formas';
import type { BaseD1 } from './productos';

/* Solo lo publicado y no archivado. */
const VIVOS = 'a.publicado = 1 AND a.archivado_en IS NULL';

const CAMPOS = `a.handle, a.titulo, a.fecha, a.autor, a.resumen,
  COALESCE(a.portada_ruta, m.url) AS imagen, COALESCE(a.tema_id, 'otros') AS categoria`;
const DESDE = 'articulos a LEFT JOIN medios m ON m.id = a.portada_medio_id';

interface FilaArticulo {
  handle: string;
  titulo: string;
  fecha: string;
  autor: string;
  resumen: string;
  imagen: string | null;
  categoria: string;
  cuerpo_html?: string;
}

/** Todos los artículos publicados, SIN su cuerpo, por fecha y con `handle` de desempate. */
export async function listaDeArticulos(db: BaseD1): Promise<Articulo[]> {
  const { results } = await db
    .prepare(`SELECT ${CAMPOS} FROM ${DESDE} WHERE ${VIVOS} ORDER BY a.fecha DESC, a.handle`)
    .all<FilaArticulo>();
  return results.map(aArticulo);
}

/** Un artículo con su cuerpo en HTML, o `null` si no existe o no está publicado. */
export async function articuloPorHandle(db: BaseD1, handle: string): Promise<Articulo | null> {
  const fila = await db
    .prepare(`SELECT ${CAMPOS}, a.cuerpo_html FROM ${DESDE} WHERE a.handle = ? AND ${VIVOS}`)
    .bind(handle)
    .first<FilaArticulo>();
  return fila ? aArticulo(fila) : null;
}

/** ¿Existe este handle aunque esté archivado o despublicado? (R3: nunca un 404 silencioso). */
export async function handleRetirado(db: BaseD1, handle: string): Promise<boolean> {
  const fila = await db
    .prepare(`SELECT 1 AS hay FROM articulos a WHERE a.handle = ? AND NOT (${VIVOS})`)
    .bind(handle)
    .first<{ hay: number }>();
  return fila !== null;
}

export interface Tema {
  id: string;
  nombre: string;
  descripcion?: string;
  orden: number;
}

/** Los temas del diario, en el orden del panel. */
export async function temasDelDiario(db: BaseD1): Promise<Tema[]> {
  const { results } = await db
    .prepare('SELECT id, nombre, descripcion, orden FROM temas ORDER BY orden, nombre')
    .all<{ id: string; nombre: string; descripcion: string | null; orden: number }>();
  return results.map((t) => ({ id: t.id, nombre: t.nombre, orden: t.orden, ...(t.descripcion ? { descripcion: t.descripcion } : {}) }));
}

function aArticulo(f: FilaArticulo): Articulo {
  return {
    handle: f.handle,
    titulo: f.titulo,
    fecha: aFecha(f.fecha),
    autor: f.autor,
    resumen: f.resumen,
    ...(f.imagen ? { imagen: f.imagen } : {}),
    categoria: f.categoria,
    cuerpoHtml: f.cuerpo_html ?? '',
  };
}
