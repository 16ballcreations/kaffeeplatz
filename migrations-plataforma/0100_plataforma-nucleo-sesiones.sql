-- Copiada de 16bc-plataforma 0.5.2 (nucleo/0100_sesiones). NO EDITAR: si hace falta un cambio, va en una migración nueva.
-- 16bc-plataforma · núcleo · 0100 — sesiones del panel y límite de intentos.
--
-- Igual que `0002_sesiones.sql` de KaffeePlatz: el esquema resultante es el
-- mismo, así que en KP esta migración se marca como ya aplicada en la línea
-- base del lock y no se vuelve a correr.
--
-- `intentos` crece con cada intento de entrada, incluidos los de un ataque, y
-- D1 cobra por filas escritas: por eso tiene un índice por fecha para que el
-- barrido (src/nucleo/intentos.ts) no escanee la tabla.

CREATE TABLE IF NOT EXISTS sesiones (
  id          TEXT    PRIMARY KEY,                 -- 256 bits aleatorios, hex
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  expires_at  TEXT    NOT NULL,
  ultima_ip   TEXT,
  ultima_ua   TEXT
);
CREATE INDEX IF NOT EXISTS sesiones_por_caducidad ON sesiones (expires_at);

CREATE TABLE IF NOT EXISTS intentos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ip          TEXT    NOT NULL,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  ok          INTEGER NOT NULL DEFAULT 0 CHECK (ok IN (0, 1))
);
-- Contar los fallos recientes de UNA ip.
CREATE INDEX IF NOT EXISTS intentos_por_ip ON intentos (ip, created_at DESC);
-- Barrer los viejos sin escanear la tabla.
CREATE INDEX IF NOT EXISTS intentos_por_fecha ON intentos (created_at);
