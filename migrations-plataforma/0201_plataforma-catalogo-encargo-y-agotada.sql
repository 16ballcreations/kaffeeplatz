-- Copiada de 16bc-plataforma 0.5.2 (catalogo/0201_encargo_y_agotada). NO EDITAR: si hace falta un cambio, va en una migración nueva.
-- 16bc-plataforma · catálogo · 0201 — lo que KaffeePlatz ya tenía y le faltaba
-- al catálogo del paquete (sus 0010 y 0011).
--
--   productos.por_encargo / dias_encargo
--     El producto se vende aunque no haya en bodega: se pide al proveedor y se
--     entrega en `dias_encargo` días. Sus versiones no tienen tope de stock en
--     el carrito ni se agotan solas. Mismos valores por defecto que KP (15
--     días, de 1 a 120).
--
--   variantes.agotada_auto
--     1 = la sacó de la venta el INVENTARIO porque se quedó en 0 (no la dueña).
--     Cuando vuelven unidades, vuelve sola a la venta; si la dueña la apagó a
--     mano (agotada_auto = 0), no. Solo actúa con el inventario encendido
--     (ajustes.inventario_activo = '1'); al apagarlo, todo lo agotado
--     automáticamente vuelve a la venta. La lógica está en src/inventario/agotado.ts.

ALTER TABLE productos ADD COLUMN por_encargo INTEGER NOT NULL DEFAULT 0 CHECK (por_encargo IN (0, 1));
ALTER TABLE productos ADD COLUMN dias_encargo INTEGER NOT NULL DEFAULT 15 CHECK (dias_encargo BETWEEN 1 AND 120);
ALTER TABLE variantes ADD COLUMN agotada_auto INTEGER NOT NULL DEFAULT 0 CHECK (agotada_auto IN (0, 1));
