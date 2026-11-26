-- Copiada de 16bc-plataforma 0.5.2 (nucleo/0101_auditoria). NO EDITAR: si hace falta un cambio, va en una migración nueva.
-- 16bc-plataforma · núcleo · 0101 — qué se cambió y cuándo.
--
-- DIFERENCIA CON KAFFEEPLATZ (0003 y 0008)
-- ===========================================================================
-- En KP, `entidad` y `accion` tenían un CHECK que enumeraba las entidades de
-- todos los módulos, y cada módulo nuevo obligaba a reconstruir la tabla (eso
-- fue su 0008). Aquí son texto libre: los valida el código
-- (src/nucleo/auditoria.ts) y un módulo nuevo no toca esta tabla.
--
-- EL CERROJO USA EL `NOT NULL` DE `entidad`
-- ---------------------------------------------------------------------------
-- KP forzaba el fallo del batch escribiendo `entidad = 'conflicto'`, que su
-- CHECK rechazaba. Sin CHECK, el cerrojo escribe `entidad = NULL` cuando el
-- UPDATE con `version` no tocó ninguna fila, y el NOT NULL deshace el batch.
-- NO QUITAR el NOT NULL: es lo que hace funcionar el cerrojo.
--
-- `entidad_id` es TEXT porque unas entidades tienen id numérico y otras de
-- texto. Sin FK a propósito: el historial tiene que sobrevivir a lo que
-- describe (con CASCADE se borraría justo cuando más falta hace).
--
-- KP: su tabla tiene las mismas columnas, también con NOT NULL en `entidad`,
-- así que el cerrojo del paquete funciona allí sin cambios. Lo que su CHECK no
-- admite son entidades nuevas ('medio', 'ajuste'…): antes de montar KP sobre
-- el paquete hace falta una migración puente suya que reconstruya la tabla sin
-- el CHECK. En la línea base de su lock, esta migración se marca como aplicada.

CREATE TABLE IF NOT EXISTS auditoria (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  entidad     TEXT    NOT NULL,
  entidad_id  TEXT    NOT NULL,
  accion      TEXT    NOT NULL,
  antes       TEXT,                                -- JSON del estado anterior
  nota        TEXT
);
CREATE INDEX IF NOT EXISTS auditoria_por_fecha ON auditoria (created_at DESC);
CREATE INDEX IF NOT EXISTS auditoria_por_entidad ON auditoria (entidad, entidad_id, created_at DESC);
