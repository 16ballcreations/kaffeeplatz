-- Copiada de 16bc-plataforma 0.5.2 (catalogo/0200_catalogo). NO EDITAR: si hace falta un cambio, va en una migración nueva.
-- 16bc-plataforma · catálogo · 0200 — productos con VARIAS opciones.
--
-- Sale del modelo de KaffeePlatz (0001, 0006, 0009, 0011), con lo que el mapa
-- (sección 6) dice que le falta para City Roads Wear:
--
--   - Varias opciones por producto (Color × Talla). En KP el título de la
--     variante ERA el valor de su única opción. Aquí cada opción tiene sus
--     valores (`opcion_valores`, con hex para los colores) y cada variante
--     apunta a un valor por opción (`variante_valores`).
--   - Ids estables: `opcion_valores.clave` y `variantes.clave` se fijan al
--     crear y NO cambian al renombrar («Azul» → «Azul rey» sigue siendo
--     `camiseta-bogota-azul-m`). Son el id público (carrito, enlaces, el JSON
--     que lee la tienda). En KP el id público podía ser el título.
--   - Fotos ligadas a un valor de opción (el color), no a cada variante: con
--     color × talla, la foto del negro no se repite en S, M, L y XL.
--   - Precio NULL = «por confirmar» (en KP era NOT NULL y 0).
--   - Atributos libres por producto (material, ciudad…) y enlaces por canal
--     (Mercado Libre).
--   - Las columnas de stock viven aquí y no en el inventario (recomendación
--     del mapa): el catálogo se instala solo y el inventario solo las usa.
--     `contada_en` NULL = sin contar (CRW todavía no contó).
--   - Sin DEFAULT de marca en ningún campo (en KP, `vendor` decía
--     'KaffeePlatz' para cualquier producto nuevo).
--
-- Todo lo editable lleva `version` para el cerrojo del núcleo.

CREATE TABLE IF NOT EXISTS categorias (
  id          TEXT    PRIMARY KEY,                 -- slug estable: 'camiseta'
  nombre      TEXT    NOT NULL,
  orden       INTEGER NOT NULL DEFAULT 0,
  version     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS productos (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  handle             TEXT    NOT NULL UNIQUE,      -- la dirección pública
  titulo             TEXT    NOT NULL,
  categoria_id       TEXT    REFERENCES categorias (id) ON DELETE RESTRICT,
  descripcion        TEXT    NOT NULL DEFAULT '',  -- texto plano de la dueña
  -- Precio del producto. Una variante sin precio propio usa este. NULL = por confirmar.
  precio             INTEGER CHECK (precio IS NULL OR precio >= 0),
  destacado          INTEGER NOT NULL DEFAULT 0 CHECK (destacado IN (0, 1)),
  orden              INTEGER NOT NULL DEFAULT 0,
  archivado_en       TEXT,
  version            INTEGER NOT NULL DEFAULT 1,
  -- Cerrojo aparte para opciones, valores, variantes y fotos: editar la
  -- descripción no tiene por qué chocar con quien está subiendo fotos.
  version_variantes  INTEGER NOT NULL DEFAULT 1,
  created_at         TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS productos_por_categoria ON productos (categoria_id, orden);

-- Atributos libres: material.composicion, material.gramaje, ciudad…
CREATE TABLE IF NOT EXISTS producto_atributos (
  producto_id  INTEGER NOT NULL REFERENCES productos (id) ON DELETE CASCADE,
  clave        TEXT    NOT NULL CHECK (clave GLOB '[a-z]*' AND clave NOT GLOB '*[^a-z0-9._-]*'),
  valor        TEXT    NOT NULL,
  orden        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (producto_id, clave)
);
CREATE INDEX IF NOT EXISTS atributos_por_valor ON producto_atributos (clave, valor);

-- Dónde más se vende: 'mercadolibre' (y lo que venga).
CREATE TABLE IF NOT EXISTS producto_enlaces (
  producto_id  INTEGER NOT NULL REFERENCES productos (id) ON DELETE CASCADE,
  canal        TEXT    NOT NULL,
  url          TEXT    NOT NULL CHECK (url LIKE 'https://%'),
  PRIMARY KEY (producto_id, canal)
);

CREATE TABLE IF NOT EXISTS opciones (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  producto_id  INTEGER NOT NULL REFERENCES productos (id) ON DELETE CASCADE,
  nombre       TEXT    NOT NULL,                   -- 'Color', 'Talla'
  tipo         TEXT    NOT NULL DEFAULT 'otro' CHECK (tipo IN ('color', 'talla', 'otro')),
  orden        INTEGER NOT NULL DEFAULT 0,
  UNIQUE (producto_id, nombre)
);

CREATE TABLE IF NOT EXISTS opcion_valores (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  opcion_id  INTEGER NOT NULL REFERENCES opciones (id) ON DELETE CASCADE,
  valor      TEXT    NOT NULL,                     -- 'Azul', 'M' (lo que se ve; se puede renombrar)
  clave      TEXT    NOT NULL,                     -- 'azul', 'm' (estable: no cambia al renombrar)
  -- '#RRGGBB'. Sin un GLOB largo: D1 rechaza patrones LIKE/GLOB de más de
  -- 50 bytes («pattern too complex»), y SQLite a secas no avisa.
  hex        TEXT    CHECK (hex IS NULL OR (length(hex) = 7 AND substr(hex, 1, 1) = '#' AND lower(substr(hex, 2)) NOT GLOB '*[^0-9a-f]*')),
  orden      INTEGER NOT NULL DEFAULT 0,
  -- Nota visible para la dueña: «color por confirmar».
  pendiente  TEXT,
  -- Foto de cuerpo entero de ese color (CRW). La pone 16 Ball; el panel la
  -- enseña pero no la edita.
  persona    TEXT,
  UNIQUE (opcion_id, clave),
  UNIQUE (opcion_id, valor)
);

CREATE TABLE IF NOT EXISTS variantes (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  producto_id   INTEGER NOT NULL REFERENCES productos (id) ON DELETE CASCADE,
  clave         TEXT    NOT NULL UNIQUE,           -- id público estable: 'camiseta-bogota-azul-m'
  titulo        TEXT    NOT NULL,                  -- derivado: 'Azul / M'
  precio        INTEGER CHECK (precio IS NULL OR precio >= 0),  -- NULL = el del producto
  a_la_venta    INTEGER NOT NULL DEFAULT 1 CHECK (a_la_venta IN (0, 1)),
  sku           TEXT,
  orden         INTEGER NOT NULL DEFAULT 0,
  -- Stock: lo usa el módulo de inventario (fase 3). Sin CHECK >= 0 a
  -- propósito, como en KP: un descuadre se ve, no se esconde.
  stock_fisico  INTEGER NOT NULL DEFAULT 0,
  contada_en    TEXT,                              -- NULL = sin contar
  version       INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS variantes_por_producto ON variantes (producto_id, orden);

-- Una variante = un valor por opción. El UNIQUE está donde tiene que estar.
CREATE TABLE IF NOT EXISTS variante_valores (
  variante_id  INTEGER NOT NULL REFERENCES variantes (id) ON DELETE CASCADE,
  opcion_id    INTEGER NOT NULL REFERENCES opciones (id) ON DELETE CASCADE,
  valor_id     INTEGER NOT NULL REFERENCES opcion_valores (id) ON DELETE CASCADE,
  PRIMARY KEY (variante_id, opcion_id)
);
CREATE INDEX IF NOT EXISTS variante_valores_por_valor ON variante_valores (valor_id);

-- Fotos del producto. Una foto es del producto (valor_id NULL) o de un valor
-- de opción, normalmente un color. La imagen está en `medios` (subida desde el
-- panel) o es una ruta estática del sitio (`ruta`, lo que trae la importación
-- de un sitio que ya tenía sus fotos en public/).
CREATE TABLE IF NOT EXISTS producto_imagenes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  producto_id  INTEGER NOT NULL REFERENCES productos (id) ON DELETE CASCADE,
  valor_id     INTEGER REFERENCES opcion_valores (id) ON DELETE SET NULL,
  medio_id     INTEGER REFERENCES medios (id) ON DELETE RESTRICT,
  ruta         TEXT,
  rol          TEXT    NOT NULL DEFAULT 'foto',    -- 'frente', 'espalda', 'detalle'…
  alt          TEXT,
  orden        INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  CHECK ((medio_id IS NULL) <> (ruta IS NULL))
);
CREATE INDEX IF NOT EXISTS imagenes_por_producto ON producto_imagenes (producto_id, valor_id, orden);
