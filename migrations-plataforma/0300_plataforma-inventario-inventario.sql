-- Copiada de 16bc-plataforma 0.5.2 (inventario/0300_inventario). NO EDITAR: si hace falta un cambio, va en una migración nueva.
-- 16bc-plataforma · inventario · 0300 — el libro del stock, la venta manual y
-- «Para despachar». Sale de la 0004 de KaffeePlatz SIN las reservas: la venta
-- en línea con reservas nunca tuvo quién la llamara (Bold se descartó) y la
-- venta es por Mercado Libre y a mano. Sin reservas no hay cron.
--
-- El stock vive en el catálogo (`variantes.stock_fisico`, `contada_en`,
-- `agotada_auto`): este módulo solo ESCRIBE en él, siempre con su movimiento.
--
-- DIFERENCIAS CON KAFFEEPLATZ
--   - `motivo` ya no nombra el canal ('venta_whatsapp', 'venta_bold'): es
--     'venta' y el canal va en `canal`, que es configurable (WhatsApp,
--     Mercado Libre, DM…). Un canal nuevo no obliga a reconstruir la tabla.
--   - `despachos.origen` ('bold' | 'whatsapp') pasa a `canal` libre.
--   - Sin `afecta` (solo hay stock físico) ni `reserva_id` / `pedido_id`.

CREATE TABLE IF NOT EXISTS movimientos (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  -- RESTRICT: una versión con historial no se borra (se apaga).
  variante_id  INTEGER NOT NULL REFERENCES variantes (id) ON DELETE RESTRICT,
  cantidad     INTEGER NOT NULL CHECK (cantidad <> 0),
  motivo       TEXT    NOT NULL CHECK (motivo IN (
                 'entrada',     -- + llegó mercancía
                 'venta',       -- - se vendió (por `canal`)
                 'devolucion',  -- + volvió un cliente
                 'ajuste',      -- ± conteo, rotura, pérdida. Nota obligatoria
                 'anulacion'    -- + se anuló un paquete: vuelven sus unidades
               )),
  canal        TEXT,               -- solo en 'venta': 'whatsapp', 'mercadolibre', 'dm'…
  quien        TEXT    NOT NULL DEFAULT 'panel',
  despacho_id  INTEGER,
  nota         TEXT,
  CHECK ((motivo = 'venta') = (canal IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS movimientos_por_variante ON movimientos (variante_id, created_at DESC);
CREATE INDEX IF NOT EXISTS movimientos_por_fecha ON movimientos (created_at DESC);

-- «Para despachar»: lo vendido que falta mandar.
CREATE TABLE IF NOT EXISTS despachos (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  canal          TEXT    NOT NULL,
  cliente        TEXT,
  nota           TEXT,
  estado         TEXT    NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'despachado', 'anulado')),
  despachado_en  TEXT,
  version        INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS despachos_pendientes ON despachos (created_at) WHERE estado = 'pendiente';

CREATE TABLE IF NOT EXISTS despacho_items (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  despacho_id      INTEGER NOT NULL REFERENCES despachos (id) ON DELETE CASCADE,
  variante_id      INTEGER NOT NULL REFERENCES variantes (id) ON DELETE RESTRICT,
  cantidad         INTEGER NOT NULL CHECK (cantidad > 0),
  titulo           TEXT    NOT NULL,       -- «Busso Medellín — Negro / M», como era al vender
  precio_unitario  INTEGER CHECK (precio_unitario IS NULL OR precio_unitario >= 0)
);
CREATE INDEX IF NOT EXISTS despacho_items_por_despacho ON despacho_items (despacho_id);

-- El interruptor. Apagado al instalar: hasta que no se cuenta la bodega, el
-- stock no dice la verdad y no puede agotar nada.
INSERT OR IGNORE INTO ajustes (clave, valor) VALUES ('inventario_activo', '0');
