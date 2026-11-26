/**
 * Esquema del contenido editable de KaffeePlatz (módulo de contenido de
 * 16bc-plataforma, paso 8 del plan, 26 nov 2026).
 *
 * Andreina edita TEXTOS: no cambia el orden de las secciones ni el diseño.
 * Cada `max` deja margen sobre el texto de hoy (≈ 1,4×); lo comprueba
 * `npx 16bc-plataforma contenido-estres` a 375 y 1440 px.
 *
 * Los títulos con una palabra en cursiva («Café bien hecho, en tu propia
 * *cocina*») son `textoRico` con solo cursiva: la palabra entre asteriscos sale
 * en `<em>`, como hoy. Los párrafos con un enlace o una negrita llevan además
 * esos permisos. Todos se pintan EN LÍNEA (sin <p> nuevo): ver `enLinea()` en
 * src/datos/contenido.ts.
 *
 * NO se declara (sigue en el código): los nombres y la descripción de los
 * métodos del buscador (src/datos/guias.ts), los productos, los precios y los
 * artículos (los edita el panel), el número de WhatsApp y el correo
 * (src/datos/sitio.ts), los plazos de envío y el emblema animado.
 *
 * Solo TypeScript «borrable» (sin enum): lo cargan con Node los comandos del paquete.
 */
import { definirContenido, bloque, texto, textoRico, seo } from '16bc-plataforma/contenido/esquema';

const enfasis = { permite: ['cursiva'] as const, ayuda: 'La palabra entre *asteriscos* sale en cursiva.' };
const parrafo = (max: number, etiqueta = 'Texto') => textoRico({ etiqueta, max, permite: ['negrita', 'cursiva', 'enlace'] });
const titulo = (max: number, etiqueta = 'Título') => textoRico({ etiqueta, max, ...enfasis });
const boton = (etiqueta = 'Botón') => texto({ etiqueta, max: 32 });

export default definirContenido({
  version: 1,
  paginas: {
    inicio: {
      etiqueta: 'Inicio',
      ruta: '/',
      bloques: {
        seo: seo(),
        hero: bloque('Portada', {
          eyebrow: texto({ etiqueta: 'Línea pequeña (título para Google)', max: 60 }),
          lema: titulo(48, 'Lema grande'),
          entradilla: texto({ etiqueta: 'Entradilla', max: 150, lineas: 3 }),
          botonCatalogo: boton('Botón del catálogo'),
          botonWhatsapp: boton('Botón de WhatsApp'),
        }),
        confianza: bloque('Por qué comprar aquí', {
          envioTitulo: texto({ etiqueta: 'Envíos: título', max: 32 }),
          envioTexto: texto({ etiqueta: 'Envíos: texto', max: 70 }),
          atencionTitulo: texto({ etiqueta: 'Atención: título', max: 32 }),
          atencionTexto: texto({ etiqueta: 'Atención: texto', max: 70 }),
          asesoriaTitulo: texto({ etiqueta: 'Asesoría: título', max: 36 }),
          asesoriaTexto: texto({ etiqueta: 'Asesoría: texto', max: 70 }),
          guiasTitulo: texto({ etiqueta: 'Guías: título', max: 32, ayuda: 'Debajo va solo el número de artículos del diario.' }),
        }),
        metodo: bloque('Encuentra tu método', {
          eyebrow: texto({ etiqueta: 'Línea pequeña', max: 32 }),
          titulo: titulo(40),
          sub: texto({ etiqueta: 'Subtítulo', max: 80 }),
        }),
        categorias: bloque('Categorías', {
          titulo: texto({ etiqueta: 'Título', max: 32 }),
        }),
        destacados: bloque('Selección destacada', {
          titulo: titulo(36),
        }),
        compra: bloque('Así compras', {
          titulo: titulo(40),
          texto: texto({ etiqueta: 'Texto', max: 110 }),
          boton: boton('Botón de WhatsApp'),
          paso1Titulo: texto({ etiqueta: 'Paso 1: título', max: 20 }),
          paso1Texto: texto({ etiqueta: 'Paso 1: texto', max: 110 }),
          paso2Titulo: texto({ etiqueta: 'Paso 2: título', max: 20 }),
          paso2Texto: texto({ etiqueta: 'Paso 2: texto', max: 110 }),
          paso3Titulo: texto({ etiqueta: 'Paso 3: título', max: 20 }),
          paso3Texto: texto({ etiqueta: 'Paso 3: texto', max: 110 }),
        }),
        diario: bloque('Del diario', {
          titulo: titulo(32),
          enlace: texto({ etiqueta: 'Enlace a todos', max: 28 }),
        }),
        cierre: bloque('Cierre', {
          titulo: titulo(48),
          texto: texto({ etiqueta: 'Texto', max: 220, lineas: 4 }),
          boton: boton('Botón de WhatsApp'),
          mensaje: texto({ etiqueta: 'Mensaje que se abre en WhatsApp', max: 200, ayuda: 'Lo que le llega escrito a KaffeePlatz cuando la persona pulsa el botón.' }),
          enlace: texto({ etiqueta: 'Enlace a Nosotros', max: 24 }),
        }),
      },
    },
    nosotros: {
      etiqueta: 'Nosotros',
      ruta: '/nosotros/',
      bloques: {
        seo: seo(),
        encabezado: bloque('Encabezado', {
          eyebrow: texto({ etiqueta: 'Línea pequeña', max: 24 }),
          titulo: titulo(56),
          texto: texto({ etiqueta: 'Texto', max: 320, lineas: 5 }),
        }),
        criterio: bloque('Cómo elegimos', {
          titulo: titulo(48),
          sub: texto({ etiqueta: 'Subtítulo', max: 220 }),
          punto1Titulo: texto({ etiqueta: 'Punto 1: título', max: 40 }),
          punto1Texto: parrafo(300, 'Punto 1: texto'),
          punto2Titulo: texto({ etiqueta: 'Punto 2: título', max: 40 }),
          punto2Texto: parrafo(220, 'Punto 2: texto'),
          punto3Titulo: texto({ etiqueta: 'Punto 3: título', max: 40 }),
          punto3Texto: parrafo(220, 'Punto 3: texto'),
        }),
        ritual: bloque('El café como ritual', {
          titulo: titulo(56),
          parrafo1: parrafo(300, 'Párrafo 1'),
          parrafo2: parrafo(340, 'Párrafo 2'),
          parrafo3: parrafo(200, 'Párrafo 3'),
        }),
        trabajo: bloque('Cómo trabajamos', {
          titulo: titulo(36),
          hecho1Titulo: texto({ etiqueta: '1: título', max: 30 }),
          hecho1Texto: parrafo(140, '1: texto'),
          hecho2Titulo: texto({ etiqueta: '2: título', max: 30 }),
          hecho2Texto: parrafo(160, '2: texto'),
          hecho3Titulo: texto({ etiqueta: '3: título', max: 30 }),
          hecho3Texto: parrafo(200, '3: texto'),
          hecho4Titulo: texto({ etiqueta: '4: título', max: 30 }),
          hecho4Texto: parrafo(190, '4: texto'),
        }),
        cierre: bloque('Cierre', {
          titulo: titulo(36),
          texto: texto({ etiqueta: 'Texto', max: 260, lineas: 4 }),
          boton: boton('Botón de WhatsApp'),
          mensaje: texto({ etiqueta: 'Mensaje que se abre en WhatsApp', max: 200 }),
          enlace: texto({ etiqueta: 'Enlace al catálogo', max: 24 }),
        }),
      },
    },
    contacto: {
      etiqueta: 'Contacto',
      ruta: '/contacto/',
      bloques: {
        seo: seo(),
        encabezado: bloque('Encabezado', {
          titulo: texto({ etiqueta: 'Título', max: 24 }),
          texto: texto({ etiqueta: 'Texto', max: 220, lineas: 3 }),
        }),
        canales: bloque('Canales', {
          whatsappTitulo: texto({ etiqueta: 'WhatsApp: título', max: 20 }),
          whatsappTexto: texto({ etiqueta: 'WhatsApp: texto', max: 80 }),
          whatsappBoton: boton('WhatsApp: botón'),
          correoTitulo: texto({ etiqueta: 'Correo: título', max: 24 }),
          correoTexto: texto({ etiqueta: 'Correo: texto', max: 100 }),
          horarioTitulo: texto({ etiqueta: 'Horario: título', max: 28 }),
          horarioTexto: texto({ etiqueta: 'Horario: texto', max: 100 }),
          ubicacionTitulo: texto({ etiqueta: 'Dónde estamos: título', max: 24 }),
          ubicacionTexto: texto({ etiqueta: 'Dónde estamos: texto', max: 110 }),
        }),
        envios: bloque('Envíos', {
          titulo: titulo(40),
          parrafo1: parrafo(140, 'Párrafo 1'),
          parrafo2: parrafo(300, 'Párrafo 2'),
        }),
        formulario: bloque('Formulario', {
          titulo: titulo(40),
          texto: texto({ etiqueta: 'Texto', max: 110 }),
        }),
      },
    },
    catalogo: {
      etiqueta: 'Catálogo',
      ruta: '/catalogo/',
      bloques: {
        seo: seo(),
        encabezado: bloque('Encabezado', {
          titulo: texto({ etiqueta: 'Título', max: 24 }),
          invitacion: texto({ etiqueta: 'Después del número de productos', max: 100, ayuda: 'Antes va «N accesorios para preparar café en casa, N disponibles hoy.»' }),
        }),
      },
    },
  },
});
