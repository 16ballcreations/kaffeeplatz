-- Copiada de 16bc-plataforma 0.5.2 (diario/0500_diario). NO EDITAR: si hace falta un cambio, va en una migración nueva.
-- 16bc-plataforma · diario · 0500 — un diario (blog) con temas, borradores y
-- portadas. Sale de `articulos` y de las categorías de ámbito 'diario' de la
-- 0001 de KaffeePlatz.
--
-- UN SOLO DIARIO por sitio (no hay «varios blogs»): si un sitio necesitara
-- dos, los temas son la manera de separarlos.
--
-- DIFERENCIAS CON KAFFEEPLATZ
--   - Los temas tienen su tabla. En KP eran `categorias` con `ambito =
--     'diario'`, mezcladas con las del catálogo; aquí el diario se instala sin
--     catálogo y un tema no aparece por error entre las categorías de producto.
--   - Portada de dos formas, nunca las dos a la vez: una imagen subida al
--     panel (`portada_medio_id`, en Imágenes) o una ruta estática del sitio
--     (`portada_ruta`, lo que KP ya tiene en /img/diario/).
--   - Un artículo nuevo nace BORRADOR (`publicado = 0`). En KP nacía publicado.
--   - Sin DEFAULT de autor: lo pone la config del sitio (`diario.autor`).

CREATE TABLE IF NOT EXISTS temas (
  id           TEXT    PRIMARY KEY,                -- slug estable: 'metodos'
  nombre       TEXT    NOT NULL,
  descripcion  TEXT,
  orden        INTEGER NOT NULL DEFAULT 0,
  version      INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS articulos (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  handle            TEXT    NOT NULL UNIQUE,         -- /diario/<handle>
  titulo            TEXT    NOT NULL,
  -- YYYY-MM-DD de verdad: ordena el diario y alimenta el sitemap. (42 bytes de
  -- patrón: D1 rechaza GLOB de más de 50.)
  fecha             TEXT    NOT NULL CHECK (length(fecha) = 10 AND fecha GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  autor             TEXT    NOT NULL,
  resumen           TEXT    NOT NULL DEFAULT '',
  cuerpo_md         TEXT    NOT NULL DEFAULT '',
  -- Renderizado y SANEADO al guardar (markdownASanado), no al leer: lo que
  -- llega al público ya pasó por el saneador. `cuerpo_md` se guarda para reeditar.
  cuerpo_html       TEXT    NOT NULL DEFAULT '',
  tema_id           TEXT    REFERENCES temas (id) ON DELETE RESTRICT,
  portada_medio_id  INTEGER REFERENCES medios (id) ON DELETE RESTRICT,
  portada_ruta      TEXT    CHECK (portada_ruta IS NULL OR portada_ruta LIKE '/%'),
  portada_alt       TEXT,
  publicado         INTEGER NOT NULL DEFAULT 0 CHECK (publicado IN (0, 1)),
  archivado_en      TEXT,
  version           INTEGER NOT NULL DEFAULT 1,
  created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  CHECK (portada_medio_id IS NULL OR portada_ruta IS NULL)
);
CREATE INDEX IF NOT EXISTS articulos_por_fecha ON articulos (publicado, archivado_en, fecha DESC);
CREATE INDEX IF NOT EXISTS articulos_por_tema ON articulos (tema_id, fecha DESC);
