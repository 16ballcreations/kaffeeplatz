-- Copiada de 16bc-plataforma 0.5.2 (contenido/0400_contenido). NO EDITAR: si hace falta un cambio, va en una migración nueva.
-- 16bc-plataforma · contenido · 0400 — los textos e imágenes editables de las
-- páginas (contrato-contenido.md §4).
--
-- Numerada desde el 0400 y no desde el 0110: cada módulo usa su centena
-- (núcleo 01xx, catálogo 02xx, inventario 03xx, contenido 04xx) y así el
-- núcleo puede crecer sin chocar. No depende del catálogo.
--
-- UNA FILA POR BLOQUE. El bloque es la unidad de guardado, de cerrojo y de
-- historial: dos personas editando secciones distintas no se estorban, y dos
-- pestañas en la misma sección sí se detectan (409).
--
--   publicado  lo que ve todo el mundo. JSON válido según el esquema.
--   borrador   lo que se está editando. NULL = sin cambios pendientes. La
--              vista previa lo pinta; la página pública, nunca.
--   version    el cerrojo: UPDATE … WHERE version = ?.
--   esquema    la versión del esquema con que se escribió (para las
--              migraciones de contenido, §9).
--
-- Si no hay fila, la página pinta la SEMILLA del sitio (src/contenido/
-- semilla.json, empaquetada en el Worker). `contenido-sembrar` las crea.

CREATE TABLE IF NOT EXISTS contenido (
  pagina          TEXT    NOT NULL,
  bloque          TEXT    NOT NULL,
  publicado       TEXT    NOT NULL CHECK (json_valid(publicado)),
  borrador        TEXT    CHECK (borrador IS NULL OR json_valid(borrador)),
  version         INTEGER NOT NULL DEFAULT 1,
  esquema         INTEGER NOT NULL,
  actualizado_en  TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (pagina, bloque)
);

-- Lo que quedó publicado cada vez. «Restaurar» copia una de estas al
-- borrador, nunca directo a la página.
CREATE TABLE IF NOT EXISTS contenido_historial (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  pagina        TEXT    NOT NULL,
  bloque        TEXT    NOT NULL,
  datos         TEXT    NOT NULL CHECK (json_valid(datos)),
  version       INTEGER NOT NULL,
  esquema       INTEGER NOT NULL,
  publicado_en  TEXT    NOT NULL DEFAULT (datetime('now')),
  nota          TEXT                               -- 'publicar' | 'semilla' | 'migración 3' | 'forzar semilla'
);
CREATE INDEX IF NOT EXISTS historial_bloque ON contenido_historial (pagina, bloque, id DESC);
