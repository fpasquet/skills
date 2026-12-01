/**
 * Page HTML de lecture, partagée par build.mjs (requirements.html) et changes.mjs (changes.html) : même gabarit
 * (templates/page.html), même conversion Markdown → HTML (render.mjs), sommaire latéral, copie du Markdown.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, inline } from './render.mjs';

const skillDir = join(dirname(fileURLToPath(import.meta.url)), '..');

export const ID_LEGEND = `<p class="legend"><span><strong class="id id-rf">RF</strong> règle fonctionnelle</span><span><strong class="id id-ca">CA</strong> critère d'acceptation</span><span><strong class="id id-nf">NF</strong> exigence non fonctionnelle</span><span><strong class="id id-dt">DT</strong> décision technique</span><span><strong class="id id-rq">RQ</strong> risque</span></p>`;

/**
 * markdown : document complet (bouton « Copier le Markdown complet ») ; body : le même sans sommaire, découpé en
 * parties aux titres de niveau 2 ; headings : titres ancrés par anchorHeadings, pour le sommaire latéral ;
 * transform : retouche du HTML du contenu, copy : du Markdown copié par partie (changes.mjs). Renvoie page (sans
 * enveloppe, pour l'outil Artifact, qui rend les diagrammes lui-même) et local (document complet, ouvrable en local, diagrammes rendus par mermaid).
 */
export function buildPage({ markdown, body, headings, title, product, legend = ID_LEGEND, transform = (html) => html, copy = (text) => text }) {
  const template = readFileSync(join(skillDir, 'templates', 'page.html'), 'utf8');
  const parts = body.split(/^(?=## )/m);
  const intro = parts.shift();
  let partIndex = 0;
  const content = transform(
    [
      render(intro),
      legend,
      ...parts.map((part) => {
        const html = render(part).replace(/^(<h2[^>]*>[\s\S]*?<\/h2>)/, `<div class="part-head">$1<button type="button" class="btn btn-small" data-copy-part="${partIndex}">Copier cette partie</button></div>`);
        partIndex++;
        return `<section class="part">${html}</section>`;
      }),
    ].join('\n'),
  );
  const nav = [];
  for (const h of headings) {
    const label = inline(h.text.replace(/<[^>]+>/g, ''));
    if (h.level === 2) nav.push({ link: `<a href="#${h.id}">${label}</a>`, children: [] });
    else nav[nav.length - 1]?.children.push(`<li><a href="#${h.id}">${label}</a></li>`);
  }
  const navHtml = nav.map((n) => `<li>${n.link}${n.children.length ? `<ul>${n.children.join('')}</ul>` : ''}</li>`).join('');
  const data = JSON.stringify({ markdown, parts: parts.map((p) => copy(p.trim() + '\n')) }).replace(/</g, '\\u003c');
  const page = template
    .replace('{{TITLE}}', () => title)
    .replaceAll('{{PRODUCT}}', () => product)
    .replace('{{INITIAL}}', () => product.charAt(0).toUpperCase())
    .replaceAll('{{NAV}}', () => navHtml)
    .replace('{{CONTENT}}', () => content)
    .replace('{{DATA}}', () => data);
  const local = `<!doctype html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n${page.replace(/<script type="application\/json"/, '<script src="https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js"></script>\n<script>mermaid.initialize({ startOnLoad: true, theme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "neutral" });</script>\n<script type="application/json"')}\n</html>\n`;
  return { page, local };
}
