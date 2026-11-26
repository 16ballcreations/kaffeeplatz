-- Copiada de 16bc-plataforma 0.5.2 (nucleo/0102_ajustes). NO EDITAR: si hace falta un cambio, va en una migración nueva.
-- 16bc-plataforma · núcleo · 0102 — ajustes del sitio editables desde el panel.
--
-- En KaffeePlatz esta tabla nació dentro de la migración de inventario (0004)
-- para guardar `inventario_activo`. Es genérica: cualquier módulo guarda aquí
-- sus interruptores y valores sueltos (clave → valor), así que sube al núcleo.
-- Misma forma que en KP, para que su línea base la dé por aplicada. Sin
-- `version`: un ajuste se cambia con `UPDATE … WHERE clave = ? AND valor = ?`
-- (el valor anterior hace de versión), como el interruptor de inventario de KP.

CREATE TABLE IF NOT EXISTS ajustes (
  clave       TEXT    PRIMARY KEY,
  valor       TEXT    NOT NULL,
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
