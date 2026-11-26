# KaffeePlatz sobre 16bc-plataforma: cómo se pasa a pruebas y a producción

Rama `plataforma` (26 nov 2026). El panel, el inventario, el diario y el editor de textos son los de `16bc-plataforma` v0.5.2. La tienda pública sigue siendo la de KaffeePlatz y se ve igual. Ver `planes/plataforma-16bc/` en el repo de Marketing.

## Qué cambia

- **Base de datos NUEVA.** Los datos se copian de la base de siempre a una base D1 nueva con el esquema del paquete (`migrations-plataforma/`). La base vieja no se toca: volver atrás es publicar la versión anterior del Worker, que sigue apuntando a ella.

  | Entorno | Base vieja (no se toca) | Base nueva |
  |---|---|---|
  | Pruebas | `kaffeeplatz-dev` | `kaffeeplatz-dev-plataforma` |
  | Producción | `kaffeeplatz` | `kaffeeplatz-plataforma` |

- **El panel cambia de cookie** (`kp_sesion` → `16bc_sesion`). Andreina entra una vez de nuevo con la misma clave.
- **El cron** pasa de cada 5 minutos (reservas, que ya no existen) a una vez al día (limpieza de sesiones).
- **Las fotos** siguen en el mismo bucket R2 y con las mismas direcciones.
- **Los carritos guardados** en el navegador de los clientes siguen valiendo: las versiones conservan el id de Shopify como clave.

## Pruebas (`kaffeeplatz-dev`)

Desde `C:\Dev\Proyectos\kaffeeplatz`, en la rama `plataforma`:

1. **Crear la base nueva** (una vez):

   ```powershell
   npx wrangler d1 create kaffeeplatz-dev-plataforma
   ```

   Copia el `database_id` que imprime en `wrangler.dev.jsonc`, en lugar de `PENDIENTE`.

2. **Aplicarle las migraciones del paquete:**

   ```powershell
   npx wrangler d1 migrations apply kaffeeplatz-dev-plataforma --remote --config wrangler.dev.jsonc
   ```

3. **Exportar la base vieja y convertir los datos:**

   ```powershell
   npx wrangler d1 export kaffeeplatz-dev --remote --output tmp/plataforma/dev-export.sql
   ```

   ```powershell
   node scripts/plataforma/migrar-datos.mjs tmp/plataforma/dev-export.sql --salida tmp/plataforma/datos-dev.sql
   ```

   Tiene que terminar con todas las líneas en `OK`. Si dice `DETENIDO`, no se sigue.

4. **Cargar los datos y los textos:**

   ```powershell
   npx wrangler d1 execute kaffeeplatz-dev-plataforma --remote --config wrangler.dev.jsonc --file tmp/plataforma/datos-dev.sql
   ```

   ```powershell
   npx 16bc-plataforma contenido-sembrar
   ```

   ```powershell
   npx wrangler d1 execute kaffeeplatz-dev-plataforma --remote --config wrangler.dev.jsonc --file tmp/contenido-semilla.sql
   ```

   `contenido-sembrar` sin `--local` ni `--remoto` solo escribe el `.sql`. Sus INSERT no pisan bloques que ya existan.

5. **Publicar en pruebas:**

   ```powershell
   npm run deploy:dev
   ```

   La clave del panel de pruebas (`ADMIN_CLAVE_HASH`) es del Worker, así que se conserva.

6. **Prueba general, ronda 2**, en `planes/plataforma-16bc/prueba-general-kp.md`.

## Producción (`kaffeeplatz.co`)

Solo después de la ronda 2 y con el sí de Renne. Hay que avisarle a Andreina que no use el panel durante unos 15 minutos: lo que cambie en la base vieja después de exportarla no pasa a la nueva.

1. Fusionar `plataforma` en `main` y subir a GitHub. `npm run deploy` solo publica lo que está en GitHub.
2. Crear la base: `npx wrangler d1 create kaffeeplatz-plataforma`. Poner su id en `wrangler.jsonc`, y luego commit y push.
3. Aplicar las migraciones: `npx wrangler d1 migrations apply kaffeeplatz-plataforma --remote`.
4. **En la ventana de cambio:**
   1. Exportar: `npx wrangler d1 export kaffeeplatz --remote --output tmp/plataforma/prod-export.sql`.
   2. Convertir: `node scripts/plataforma/migrar-datos.mjs tmp/plataforma/prod-export.sql --salida tmp/plataforma/datos-prod.sql`. Todo debe salir `OK`.
   3. Cargar: `npx wrangler d1 execute kaffeeplatz-plataforma --remote --file tmp/plataforma/datos-prod.sql`.
   4. Cargar los textos: `npx 16bc-plataforma contenido-sembrar --remoto`.
   5. Publicar: `npm run deploy`.
5. Comprobar: comparar la tienda con la copia de pruebas y entrar al panel.

**Volver atrás:** Cloudflare → Workers → `kaffeeplatz` → Deployments → la versión anterior → Rollback. Esa versión apunta a la base vieja, que no se tocó. Lo que Andreina haya cambiado en el panel nuevo después del cambio queda en la base nueva y no vuelve solo.

## Lo que se probó en local (26 nov)

- **Los datos.** `migrar-datos.mjs` sobre la copia de pruebas da totales iguales: 26 productos, 33 versiones, 43 fotos, 17 artículos, 18 movimientos, stock 29 y la misma suma de precios. No rompe ninguna clave foránea y no hay descuadres.
- **Las descripciones.** Las 26 pasan a Markdown y vuelven a HTML con el mismo texto y las mismas negritas, listas y enlaces.
- **La tienda.** Las 51 rutas tienen el mismo texto visible, los mismos enlaces, las mismas fotos, los mismos datos estructurados y las mismas etiquetas meta. El JSON del carrito sale igual byte a byte.
- **El panel.**
  - Entrar.
  - La portada, con sus avisos.
  - Productos y fichas; guardar una descripción se ve al instante en la tienda.
  - Inventario, cuadre, despachos, diario, temas e imágenes.
- **El editor de textos.** Las 4 páginas y 32 campos editables en la portada. La vista previa cambia en vivo, cursiva incluida.
