/**
 * contenido.ts — lo que KaffeePlatz añade al módulo de contenido del paquete.
 *
 * `enLinea(html)`: un `textoRico` llega como HTML saneado envuelto en <p>
 * (`markdownASanado`). Los títulos y párrafos del sitio YA son un <h2> o un
 * <p> con sus clases, así que se pinta solo lo de dentro, con `set:html`: el
 * HTML de la página queda igual que antes de que el texto fuera editable.
 * Si la dueña escribió dos párrafos donde cabe uno, se unen con un salto.
 */
export function enLinea(html: string): string {
  return html
    .trim()
    .replace(/^<p>/, '')
    .replace(/<\/p>$/, '')
    .replace(/<\/p>\s*<p>/g, '<br>');
}
