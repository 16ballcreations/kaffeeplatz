/**
 * consultas/categorias.ts — las categorías de producto que pinta la tienda.
 *
 * Mismo criterio que `consultas/productos.ts`: solo SQL y conversión de filas.
 * La resiliencia (try/catch, respaldo a `CATEGORIAS`) vive en
 * `src/datos/catalogo.ts`.
 *
 * Desde el 26 nov 2026 lee la tabla `categorias` de 16bc-plataforma, que no
 * tiene `descripcion` ni `ambito`: el nombre y el orden los pone la dueña en el
 * panel, y la descripción (la frase bajo la categoría en la portada) sigue
 * saliendo de `CATEGORIAS` por id, como antes de que existiera la base.
 */

import { CATEGORIAS, type Categoria } from '../categorias';
import type { BaseD1 } from './productos';

interface FilaCategoria {
  id: string;
  nombre: string;
  orden: number;
}

export async function categoriasDeProducto(db: BaseD1): Promise<Categoria[]> {
  const { results } = await db
    .prepare('SELECT id, nombre, orden FROM categorias ORDER BY orden, id')
    .all<FilaCategoria>();
  const descripciones = new Map(CATEGORIAS.map((c) => [c.id, c.descripcion]));
  return results.map((f) => {
    const descripcion = descripciones.get(f.id);
    return { id: f.id, nombre: f.nombre, orden: f.orden, ...(descripcion ? { descripcion } : {}) };
  });
}
