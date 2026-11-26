-- Copiada de 16bc-plataforma 0.5.2 (nucleo/0103_medios). NO EDITAR: si hace falta un cambio, va en una migración nueva.
-- 16bc-plataforma · núcleo · 0103 — las imágenes subidas a R2.
--
-- R2 guarda los bytes (imágenes y videos); esta tabla guarda lo que la dueña ve y edita (la
-- descripción, el nombre original) y permite listar sin recorrer el bucket.
-- No existía en KaffeePlatz: allí las fotos vivían solo en `imagenes`, atadas
-- a un producto. Los módulos (catálogo, contenido) apuntarán aquí.
--
-- `clave` es la clave en R2 (`general/<uuid>-800x600.jpg`) y `url` la ruta
-- pública (`/medios/general/…`). La miniatura es la misma clave con `-mini`:
-- no se guarda aparte. Las medidas también van en la clave (ver
-- src/nucleo/medios.ts); aquí se repiten para poder consultar por ellas.
--
-- `version` es la del cerrojo: editar la descripción usa
-- `UPDATE … WHERE id = ? AND version = ?` y la auditoría en el mismo batch.

CREATE TABLE IF NOT EXISTS medios (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  clave            TEXT    NOT NULL UNIQUE,
  url              TEXT    NOT NULL,
  prefijo          TEXT    NOT NULL,               -- 'general', 'productos', 'contenido'…
  -- Imágenes y, desde la fase 4 (módulo de contenido), videos MP4 o WebM.
  -- (Ampliado el 20 nov 2026 ANTES de que ningún sitio aplicara esta
  -- migración: un CHECK no se cambia con ALTER y reconstruir `medios` con
  -- claves foráneas apuntándola es la operación más delicada de D1.)
  tipo             TEXT    NOT NULL CHECK (tipo IN ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm')),
  ancho            INTEGER NOT NULL CHECK (ancho > 0),
  alto             INTEGER NOT NULL CHECK (alto > 0),
  bytes            INTEGER NOT NULL CHECK (bytes > 0),
  nombre_original  TEXT,
  alt              TEXT,
  version          INTEGER NOT NULL DEFAULT 1,
  created_at       TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT    NOT NULL DEFAULT (datetime('now')),
  archivado_en     TEXT
);
CREATE INDEX IF NOT EXISTS medios_por_prefijo ON medios (prefijo, id DESC);
