/**
 * inventario.ts — lo que la TIENDA necesita del stock: los topes por versión.
 *
 * Desde el 26 nov 2026 el inventario lo lleva 16bc-plataforma (módulo
 * `inventario`: el interruptor, las ventas, los despachos, el historial y el
 * cuadre viven en su panel). Aquí queda solo la lectura pública, sobre las
 * tablas del paquete y con la misma forma de siempre:
 *
 *   - con el inventario APAGADO, los productos salen tal cual: ningún campo
 *     `stockDisponible`, y el carrito usa su tope de sensatez;
 *   - ENCENDIDO, cada versión trae `stockDisponible` (lo que hay en bodega,
 *     nunca negativo, y 0 si está retirada de la venta). Lo «por encargo» no lo
 *     lleva: lo que hay en bodega no es el tope de un encargo.
 *
 * El paquete no tiene reservas (la venta se cierra por WhatsApp): lo pedible
 * es `stock_fisico`.
 */

import type { Producto } from './formas';
import type { BaseD1 } from './consultas/productos';
import { envDe } from './worker';

function base(locals: unknown): BaseD1 {
  const db = envDe(locals)?.DB as BaseD1 | undefined;
  if (!db?.prepare) throw new Error('El binding DB no está disponible. Comprueba `d1_databases` en wrangler.jsonc.');
  return db;
}

async function inventarioActivo(db: BaseD1): Promise<boolean> {
  const fila = await db.prepare("SELECT valor FROM ajustes WHERE clave = 'inventario_activo'").first<{ valor: string }>();
  return fila?.valor === '1';
}

/** Los productos con el stock pedible de cada versión, si el inventario está encendido. Nunca lanza. */
export async function conStock(locals: unknown, productos: Producto[]): Promise<Producto[]> {
  try {
    const db = base(locals);
    if (!(await inventarioActivo(db))) return productos;
    const { results } = await db
      .prepare('SELECT p.handle, v.clave, v.a_la_venta, v.stock_fisico FROM variantes v JOIN productos p ON p.id = v.producto_id')
      .all<{ handle: string; clave: string; a_la_venta: number; stock_fisico: number }>();
    const stock = new Map(results.map((s) => [`${s.handle}\u0000${s.clave}`, s.a_la_venta ? Math.max(0, s.stock_fisico) : 0]));
    return productos.map((p) => ({
      ...p,
      variantes: p.variantes.map((v) => {
        if (v.encargo) return v;
        const n = stock.get(`${p.handle}\u0000${v.id}`);
        return n === undefined ? v : { ...v, stockDisponible: n };
      }),
    }));
  } catch (fallo) {
    console.error('[inventario] no se pudo leer el stock para los topes; se usa el tope de hoy:', fallo instanceof Error ? fallo.message : fallo);
    return productos;
  }
}
