// Copie de shared/scripts/mdx.mjs du dépôt fpasquet/screenspec (format des sources de ui-specs) : ne pas modifier ici,
// reprendre la version de screenspec, qui définit le format.
/**
 * Sources MDX des specs : le texte dans un fichier .mdx, chaque maquette dans un fichier à part. Le build rend la même
 * section HTML qu'une source .html : le reste du site (pages, liens, vues) ne voit pas la différence.
 *
 * Le nom du fichier dit ce qu'il décrit :
 *   <feature>/NNN-<id>.mdx     un état d'écran (e2, e3b…), ses maquettes dans <feature>/<id>/desktop.html et
 *                              mobile.html
 *   <feature>/000-header.mdx   l'en-tête de la fonctionnalité : surtitre, titre, pastilles, contexte, parcours
 *   <feature>/NNN-regles.mdx   les règles fonctionnelles
 *   <feature>/NNN-ouverts.mdx  les points ouverts
 *   <feature>/NNN-journal.mdx  le journal des itérations
 * Les autres sections (écarts…) restent en HTML.
 *
 * Sous-ensemble strict de MDX, lu sans dépendance : tout écart est une erreur avec fichier et ligne. Frontmatter : une
 * clé par ligne ; une valeur qui commence par un symbole YAML (# [ " …), ou qui contient un deux-points suivi d'une
 * espace ou un # précédé d'une espace, s'écrit entre guillemets doubles (échappée comme du JSON). Markdown en ligne : **gras**, [lien](#e1), `code`. Interdits dans le texte : balises
 * HTML et accolades (une maquette va dans son fichier ; le texte reste lisible et du MDX valide).
 *
 * État d'écran :
 *
 *   ---
 *   id: e2                                    identifiant de l'état (celui du nom de fichier)
 *   title: Détail d'une demande               titre de l'état
 *   badge: Nouveau                            Nouveau, Modifié ou Existant (facultatif)
 *   from: "[E1](#e1) au clic sur une ligne"   Depuis (facultatif, Markdown en ligne)
 *   next: "[E1](#e1) après « Résoudre »"      Ensuite (facultatif)
 *   ---
 *
 *   Note : un ou plusieurs paragraphes.
 *
 *   <Frame src="e2/desktop.html" />           maquette : un fichier par cadre, élément racine data-frame="e2-desktop"
 *   <Frame src="e2/mobile.html" />
 *
 *   ## Annotations
 *
 *   1. Une annotation par point numéroté, dans l'ordre ; le numéro répond à une pastille de la maquette
 *      (<span class="anno …">1</span>). Une ligne de suite s'indente de trois espaces.
 *   2. …
 *
 *   **Mobile** : paragraphe facultatif après la liste.
 *
 * En-tête :
 *
 *   ---
 *   kicker: Orbe · Specs UI                   surtitre
 *   title: Traitement des demandes clients
 *   pills:                                    pastilles (facultatif), une par ligne
 *     - Itération 1 · 13 oct. 2026
 *     - "Interface : proposition A · [voir l'identité](#identite)"
 *   ---
 *
 *   Contexte : un ou plusieurs paragraphes, avec l'exemple fil rouge.
 *
 *   ## Parcours
 *
 *   - **Traiter une demande** : [E1 Liste](#e1) → [E2 Détail](#e2) → [E1](#e1)
 *
 * Règles, points ouverts, journal : le titre de la section dans le frontmatter (title: Règles fonctionnelles), puis :
 *   - règles : une liste à puces sans ligne vide, une règle par puce, son point clé en gras ; une ligne de suite
 *     s'indente de deux espaces. L'identifiant d'une règle (data-rf, repris par le cahier des charges) ouvre la puce
 *     entre accents graves : « - `DEMA-01` **Une demande a un seul statut** : … » ;
 *   - points ouverts : un tableau aux colonnes Question, Recommandé, À trancher par, Écrans, dans cet ordre ; une
 *     barre verticale dans une cellule s'écrit \| ;
 *   - journal : une entrée par titre de niveau 2 (« ## Itération 2 · 3 nov. 2026 »), suivi d'un ou plusieurs paragraphes.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Clés du frontmatter de chaque genre de source ; « pills » est une liste
const KEYS = {
  state: ['id', 'title', 'badge', 'from', 'next'],
  header: ['kicker', 'title', 'pills'],
  regles: ['title'],
  ouverts: ['title'],
  journal: ['title'],
};
const REQUIRED = { state: ['id', 'title'], header: ['kicker', 'title'], regles: ['title'], ouverts: ['title'], journal: ['title'] };
const LISTS = new Set(['pills']);
const OPEN_COLUMNS = ['Question', 'Recommandé', 'À trancher par', 'Écrans'];
const BADGES = {
  Nouveau: 'bg-doc-new/15 px-1.5 py-0.5 font-doc text-xs font-semibold text-doc-new',
  Modifié: 'bg-doc-changed/15 px-1.5 py-0.5 font-doc text-xs font-semibold text-doc-changed',
  Existant: 'bg-doc-line px-1.5 py-0.5 font-doc text-xs font-semibold text-doc-muted',
};
const SIZES = { desktop: 'Desktop', mobile: 'Mobile' };

export class MdxError extends Error {}

/** Genre d'une source MDX d'après son nom : state, header, regles, ouverts, journal ; null pour un autre nom. */
export function mdxKind(file) {
  const name = file.split('/').pop();
  if (/^0+-/.test(name)) return 'header';
  const rest = name.replace(/^\d+-/, '');
  if (/^e\d/.test(rest)) return 'state';
  return ['regles', 'ouverts', 'journal'].find((k) => rest.startsWith(k)) ?? null;
}

// ---------- Lecture ----------

// Une valeur sans guillemets que YAML lirait autrement (symbole en tête, « : » ou « # » qui suivent un espace)
const plainOk = (v) => Boolean(v) && v === v.trim() && !/^[[\]{}'"#>|&*!%@`,]|^[-?:](?:\s|$)|\s#|:(?:\s|$)/.test(v);

/**
 * Lit une source MDX ; file est son chemin (<feature>/<fichier>.mdx), dont le nom dit le genre. Rend { kind, data, … } :
 * état : intro, frames [{ src, line }], annotations [{ n, text }], notes ; en-tête : intro, journeys
 * [{ label, steps: [{ text, href }] }] ; règles : rules [{ id, text }] ; points ouverts : rows [[cellules]] ; journal :
 * entries [{ title, date, paragraphs }].
 */
export function parseMdx(text, file) {
  const fail = (line, message) => {
    throw new MdxError(`${file}:${line}: ${message}`);
  };
  const kind = mdxKind(file);
  if (!kind) fail(1, 'an MDX source is a screen state (NNN-e2.mdx), the header (000-header.mdx) or an index section (NNN-regles.mdx, NNN-ouverts.mdx, NNN-journal.mdx); write other sections in HTML.');
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines[0] !== '---') fail(1, 'the file must start with a frontmatter (---).');
  const end = lines.indexOf('---', 1);
  if (end < 0) fail(1, 'frontmatter not closed (---).');
  const keys = KEYS[kind];
  const scalar = (raw, key, line) => {
    let value = raw.trim();
    if (value.startsWith('"')) {
      try {
        value = JSON.parse(value);
      } catch {
        fail(line, `invalid quoted value for "${key}" (double quotes, escaped like JSON).`);
      }
    } else if (value && !plainOk(value)) fail(line, `quote the value of "${key}" ("…"): it starts with a YAML symbol or holds ": " or " #".`);
    if (/[<>{}]/.test(value)) fail(line, `no HTML tag nor braces in "${key}".`);
    return value;
  };
  const data = {};
  for (let i = 1; i < end; i++) {
    const m = lines[i].match(/^([a-z]+):\s*(.*)$/);
    if (!m) fail(i + 1, `expected "key: value" in the frontmatter, got "${lines[i]}".`);
    const [, key, raw] = m;
    if (!keys.includes(key)) fail(i + 1, `unknown key "${key}" (expected: ${keys.join(', ')}).`);
    if (key in data) fail(i + 1, `key "${key}" given twice.`);
    if (LISTS.has(key)) {
      if (raw.trim()) fail(i + 1, `"${key}" is a list: write "${key}:", then one "  - value" line per item.`);
      data[key] = [];
      while (i + 1 < end && lines[i + 1].startsWith('  - ')) data[key].push(scalar(lines[++i].slice(4), key, i + 1));
      if (!data[key].length) fail(i + 1, `"${key}" is empty: one "  - value" line per item, or no "${key}" at all.`);
      continue;
    }
    data[key] = scalar(raw, key, i + 1);
  }
  for (const key of REQUIRED[kind]) if (!data[key]) fail(1, `missing "${key}" in the frontmatter.`);
  if (kind === 'state' && !/^e\d+[a-z0-9-]*$/.test(data.id)) fail(1, `invalid id "${data.id}" (e2, e3b…).`);
  if (data.badge && !BADGES[data.badge]) fail(1, `unknown badge "${data.badge}" (expected: ${Object.keys(BADGES).join(', ')}).`);

  // Corps : blocs séparés par des lignes vides
  const blocks = [];
  let current = null;
  for (let i = end + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      current = null;
      continue;
    }
    if (!current) blocks.push((current = { line: i + 1, lines: [] }));
    current.lines.push(line);
  }
  const checkText = (text, line) => {
    if (/[<>{}]/.test(text)) fail(line, `no HTML tag nor braces in the text${kind === 'state' ? ': a mockup goes in its own file (<Frame src="…" />)' : ''}.`);
  };
  // Paragraphe : ni composant, ni titre, ni liste, ni tableau, ni retrait
  const paragraph = (block, where) => {
    const first = block.lines[0];
    if (first.startsWith('<')) fail(block.line, `unknown component or syntax: "${first}"${kind === 'state' ? ' (only <Frame src="…" />, alone on its line)' : ` (no component in ${where})`}.`);
    if (/^\s/.test(first) || /^[-*+] /.test(first) || /^\d+\. /.test(first) || first.startsWith('|')) fail(block.line, `unexpected indentation, list or table in ${where}: "${first}".`);
    block.lines.forEach((line, k) => checkText(line, block.line + k));
    return block.lines.map((l) => l.trim()).join(' ');
  };
  const parse = { state: parseState, header: parseHeader, regles: parseRules, ouverts: parseOpen, journal: parseJournal }[kind];
  return { kind, data, ...parse(blocks, { fail, checkText, paragraph, end }) };
}

function parseState(blocks, { fail, checkText, paragraph, end }) {
  const doc = { intro: [], frames: [], annotations: [], notes: [] };
  let section = 'intro';
  for (const block of blocks) {
    const first = block.lines[0];
    if (first.startsWith('<')) {
      const m = first.match(/^<Frame src="([^"]+)" \/>$/);
      if (!m || block.lines.length > 1) fail(block.line, `unknown component or syntax: "${first}" (only <Frame src="…" />, alone on its line).`);
      if (section !== 'intro') fail(block.line, '<Frame /> goes before "## Annotations".');
      doc.frames.push({ src: m[1], line: block.line });
      continue;
    }
    if (first.startsWith('#')) {
      if (first !== '## Annotations' || block.lines.length > 1) fail(block.line, `unknown heading "${first}" (only "## Annotations").`);
      if (section === 'annotations') fail(block.line, '"## Annotations" given twice.');
      section = 'annotations';
      continue;
    }
    if (/^\d+\. /.test(first)) {
      if (section !== 'annotations') fail(block.line, 'a numbered list goes under "## Annotations".');
      if (doc.notes.length) fail(block.line, 'annotations go before the paragraphs that follow them.');
      let item = null;
      block.lines.forEach((line, k) => {
        const m = line.match(/^(\d+)\. (.+)$/);
        if (m) {
          const n = Number(m[1]);
          if (n !== doc.annotations.length + 1) fail(block.line + k, `annotation ${n} out of order (expected ${doc.annotations.length + 1}).`);
          checkText(m[2], block.line + k);
          doc.annotations.push((item = { n, text: m[2].trim() }));
        } else if (/^ {3}\S/.test(line) && item) {
          checkText(line, block.line + k);
          item.text += ` ${line.trim()}`;
        } else fail(block.line + k, `expected "N. text" or a continuation indented by three spaces, got "${line}".`);
      });
      continue;
    }
    if (/^\s/.test(first) || /^[-*+] /.test(first)) fail(block.line, `unexpected indentation or bullet list: "${first}".`);
    const text = paragraph(block, 'the state');
    if (section === 'intro') {
      if (doc.frames.length) fail(block.line, 'the note goes before the mockups; after them, only "## Annotations".');
      doc.intro.push(text);
    } else doc.notes.push(text);
  }
  if (!doc.intro.length) fail(end + 2, 'missing note: one to three sentences before the mockups.');
  return doc;
}

// Pastille d'un parcours : un lien vers un écran, ou un texte
const STEP = /^\[([^\]]+)\]\(([^)\s]+)\)$/;
function parseHeader(blocks, { fail, checkText, paragraph }) {
  const doc = { intro: [], journeys: [] };
  let journeys = false;
  for (const block of blocks) {
    const first = block.lines[0];
    if (first.startsWith('#')) {
      if (first !== '## Parcours' || block.lines.length > 1) fail(block.line, `unknown heading "${first}" (only "## Parcours").`);
      if (journeys) fail(block.line, '"## Parcours" given twice.');
      journeys = true;
      continue;
    }
    if (!journeys) {
      doc.intro.push(paragraph(block, 'the header'));
      continue;
    }
    if (doc.journeys.length) fail(block.line, 'the journeys are one list, with no blank line between them and nothing after.');
    block.lines.forEach((line, k) => {
      const m = line.match(/^- \*\*([^*]+)\*\* : (.+)$/);
      if (!m) fail(block.line + k, `expected "- **Journey** : [E1 …](#e1) → [E2 …](#e2)", got "${line}".`);
      checkText(line, block.line + k);
      const steps = m[2].split(' → ').map((step) => {
        const link = step.trim().match(STEP);
        if (!link && /[[\]()`*]/.test(step)) fail(block.line + k, `each step of a journey is a link "[E1 Liste](#e1)" or plain text, got "${step.trim()}".`);
        return link ? { text: link[1], href: link[2] } : { text: step.trim(), href: null };
      });
      doc.journeys.push({ label: m[1].trim(), steps });
    });
  }
  return doc;
}

// Identifiant d'une règle (data-rf) : « DEMA-01 », « CONN-12 »
const RULE_ID = /^`([A-Z0-9][A-Z0-9-]*-\d+)` (.+)$/;
function parseRules(blocks, { fail, checkText, end }) {
  if (!blocks.length) fail(end + 2, 'no rule: one bullet per rule ("- **Key point** : detail.").');
  if (blocks.length > 1) fail(blocks[1].line, 'the rules are one bullet list, with no blank line between them and nothing else.');
  const [block] = blocks;
  const rules = [];
  let item = null;
  block.lines.forEach((line, k) => {
    const m = line.match(/^- (.+)$/);
    if (m) {
      const marked = m[1].match(RULE_ID);
      const id = marked?.[1] ?? null;
      if (id && rules.some((r) => r.id === id)) fail(block.line + k, `rule id ${id} given twice.`);
      checkText(m[1], block.line + k);
      rules.push((item = { id, text: (marked?.[2] ?? m[1]).trim() }));
    } else if (/^ {2}\S/.test(line) && item) {
      checkText(line, block.line + k);
      item.text += ` ${line.trim()}`;
    } else fail(block.line + k, `expected "- rule" or a continuation indented by two spaces, got "${line}".`);
  });
  return { rules };
}

// Cellules d'une ligne de tableau « | a | b | » ; « \| » est une barre dans le texte
const cellsOf = (line) => line.trim().slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
function parseOpen(blocks, { fail, checkText, end }) {
  if (!blocks.length) fail(end + 2, `missing table: | ${OPEN_COLUMNS.join(' | ')} |, then | --- | per column, then one row per open point.`);
  if (blocks.length > 1) fail(blocks[1].line, 'the open points are one table, with no blank line in it and nothing else.');
  const [block] = blocks;
  block.lines.forEach((line, k) => {
    if (!/^\|.*\|$/.test(line.trim())) fail(block.line + k, `expected a table row "| … |", got "${line}".`);
  });
  const [head, separator = '', ...lines] = block.lines;
  if (cellsOf(head).join('|') !== OPEN_COLUMNS.join('|')) fail(block.line, `the columns are | ${OPEN_COLUMNS.join(' | ')} |, in this order.`);
  if (!cellsOf(separator).every((c) => /^:?-{3,}:?$/.test(c)) || cellsOf(separator).length !== OPEN_COLUMNS.length) fail(block.line + 1, 'expected the separator row "| --- | --- | --- | --- |" under the column names.');
  const rows = lines.map((line, k) => {
    const cells = cellsOf(line);
    if (cells.length !== OPEN_COLUMNS.length) fail(block.line + 2 + k, `${cells.length} cells, expected ${OPEN_COLUMNS.length} (a "|" in a cell is written "\\|").`);
    cells.forEach((c) => checkText(c, block.line + 2 + k));
    return cells;
  });
  return { rows };
}

function parseJournal(blocks, { fail, paragraph, end }) {
  const entries = [];
  const lines = []; // ligne du titre de chaque entrée
  for (const block of blocks) {
    const first = block.lines[0];
    if (first.startsWith('#')) {
      const m = first.match(/^## (\S.*)$/);
      if (!m || block.lines.length > 1) fail(block.line, `expected an entry title "## Itération 2 · 3 nov. 2026" alone on its line, got "${first}".`);
      const title = m[1].trim();
      if (/[<>{}]/.test(title)) fail(block.line, 'no HTML tag nor braces in the text.');
      const cut = title.lastIndexOf(' · ');
      lines.push(block.line);
      entries.push(cut > 0 ? { title: title.slice(0, cut), date: title.slice(cut + 3), paragraphs: [] } : { title, date: null, paragraphs: [] });
      continue;
    }
    if (!entries.length) fail(block.line, 'a journal entry starts with its title: "## Itération 1 · 13 oct. 2026".');
    entries.at(-1).paragraphs.push(paragraph(block, 'the journal'));
  }
  if (!entries.length) fail(end + 2, 'no entry: "## Itération 1 · 13 oct. 2026", then what changed.');
  const empty = entries.findIndex((e) => !e.paragraphs.length);
  if (empty >= 0) fail(lines[empty], `entry "${entries[empty].title}" has no text: say what changed, screen by screen.`);
  return { entries };
}

// ---------- Maquettes ----------

/** Lit et vérifie les maquettes d'une source : [{ size, html, width, height, markers }]. */
export function loadFrames(doc, dir, file) {
  // En-tête et sections d'index : pas de maquette
  if (doc.kind !== 'state') return [];
  const fail = (line, message) => {
    throw new MdxError(`${file}:${line}: ${message}`);
  };
  const seen = new Set();
  const frames = doc.frames.map(({ src, line }) => {
    const m = src.match(/^([a-z0-9-]+)\/(desktop|mobile)\.html$/);
    if (!m || m[1] !== doc.data.id) fail(line, `<Frame src="${src}" />: expected "${doc.data.id}/desktop.html" or "${doc.data.id}/mobile.html".`);
    const size = m[2];
    if (seen.has(size)) fail(line, `two ${size} mockups.`);
    seen.add(size);
    const path = join(dir, src);
    if (!existsSync(path)) fail(line, `mockup not found: ${src}.`);
    const html = readFileSync(path, 'utf8').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
    const root = html.replace(/^(?:\s*<!--[\s\S]*?-->)*\s*/, '').match(/^<div\b[^>]*>/)?.[0];
    if (!root) fail(line, `${src}: the mockup must be one <div data-frame="${doc.data.id}-${size}"> element (comments allowed before it).`);
    const frameId = root.match(/\bdata-frame="([^"]+)"/)?.[1];
    if (frameId !== `${doc.data.id}-${size}`) fail(line, `${src}: data-frame="${frameId ?? ''}" on the root element, expected "${doc.data.id}-${size}".`);
    const width = root.match(/\bw-\[(\d+)px\]/)?.[1];
    const height = root.match(/\bh-\[(\d+)px\]/)?.[1];
    const markers = [...html.matchAll(/<span class="anno\b[^"]*">(\d+)<\/span>/g)].map((x) => Number(x[1]));
    return { size, src, html, width, height, markers };
  });
  if (!frames.length) fail(1, 'no mockup: add <Frame src="…/desktop.html" /> and <Frame src="…/mobile.html" />.');
  // Pastilles et annotations : chaque numéro des maquettes a son annotation, et chaque annotation sa pastille
  const marked = new Set(frames.flatMap((f) => f.markers));
  const numbers = new Set(doc.annotations.map((a) => a.n));
  const orphans = [...marked].filter((n) => !numbers.has(n)).sort((a, b) => a - b);
  const unmarked = [...numbers].filter((n) => !marked.has(n));
  if (orphans.length) fail(1, `marker(s) ${orphans.join(', ')} in the mockups without an annotation.`);
  if (unmarked.length) fail(1, `annotation(s) ${unmarked.join(', ')} without a marker (<span class="anno …">N</span>) in the mockups.`);
  return frames;
}

// ---------- Rendu ----------

const escapeText = (s) => s.replace(/&(?!(?:[a-z]+|#\d+);)/g, '&amp;');
/** Markdown en ligne → HTML, avec les classes de l'habillage du document selon l'endroit (bold: '' : <b> sans classe). */
export function inline(md, { bold = 'text-doc-fg', link = 'text-doc-accent hover:underline' } = {}) {
  return escapeText(md)
    .replace(/`([^`]+)`/g, '<code class="font-mono text-[0.9em]">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, `<b${bold ? ` class="${bold}"` : ''}>$1</b>`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, `<a href="$2" class="${link}">$1</a>`);
}
const indent = (html, prefix) => html.split('\n').map((l) => (l ? prefix + l : l)).join('\n');
const label = (f) => `${SIZES[f.size]}${f.width && f.height ? ` · ${f.width} × ${f.height}` : ''}`;

/** HTML d'une source MDX, identique à celui qu'on écrirait à la main dans une source .html (frames : état d'écran). */
export function renderMdx(doc, frames = []) {
  return { state: renderState, header: renderHeader, regles: renderRules, ouverts: renderOpen, journal: renderJournal }[doc.kind](doc, frames);
}

function renderState(doc, frames) {
  const { data } = doc;
  const id = data.id;
  const badge = data.badge ? `<span class="rounded ${BADGES[data.badge]}">${data.badge}</span>` : '';
  const out = [`<section id="${id}" class="mt-16 scroll-mt-16">`];
  out.push(`  <h2 class="flex flex-wrap items-baseline gap-2.5 text-xl font-semibold"><span class="font-mono text-sm font-medium text-doc-accent">${id.replace(/^e/, 'E')}</span>${inline(data.title)}${badge}</h2>`);
  doc.intro.forEach((p, i) => out.push(`  <p class="${i ? 'mt-2' : 'mt-1'} max-w-[80ch] text-[15px] text-doc-muted">${inline(p)}</p>`));
  const flowItem = (word, md) => `<span><b class="font-semibold text-doc-fg">${word}</b> ${inline(md, { link: 'font-semibold text-doc-accent hover:underline' })}</span>`;
  const flow = [data.from && flowItem('Depuis', data.from), data.next && flowItem('Ensuite', data.next)].filter(Boolean);
  if (flow.length) out.push(`  <p class="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-doc-muted">${flow.join('')}</p>`);
  const desktop = frames.find((f) => f.size === 'desktop');
  const mobile = frames.find((f) => f.size === 'mobile');
  if (desktop) {
    out.push('', `  <p class="mt-4 mb-1.5 font-mono text-xs text-doc-muted">${label(desktop)}</p>`);
    out.push('  <div class="w-fit max-w-full overflow-x-auto rounded-xl border border-doc-line bg-doc-card">', indent(desktop.html, '    '), '  </div>');
  }
  const notes = [
    doc.annotations.length
      ? `<ol class="flex flex-col gap-3 text-[15px] text-doc-muted">\n${doc.annotations.map((a) => `  <li class="flex gap-3"><b class="grid size-6 flex-none place-items-center rounded-full bg-anno text-xs font-semibold text-anno-ink">${a.n}</b><span>${inline(a.text)}</span></li>`).join('\n')}\n</ol>`
      : '',
    ...doc.notes.map((p) => `<p class="mt-5 text-sm text-doc-muted">${inline(p, { bold: 'font-semibold text-doc-fg' })}</p>`),
  ].filter(Boolean).join('\n');
  if (mobile) {
    out.push('', '  <div class="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[auto_minmax(0,1fr)]">', '    <div class="min-w-0">');
    out.push(`      <p class="mb-1.5 font-mono text-xs text-doc-muted">${label(mobile)}</p>`, '      <div class="overflow-x-auto p-2">', indent(mobile.html, '        '), '      </div>', '    </div>');
    if (notes) out.push('    <div>', indent(notes, '      '), '    </div>');
    out.push('  </div>');
  } else if (notes) out.push('', '  <div class="mt-6 max-w-[100ch]">', indent(notes, '    '), '  </div>');
  out.push('</section>');
  return out.join('\n');
}

const CHIP = 'rounded-full border border-doc-line bg-doc-card px-2.5 py-0.5';
function renderHeader({ data, intro, journeys }) {
  const out = ['<header>', `  <p class="font-mono text-xs font-medium tracking-wider text-doc-accent uppercase">${inline(data.kicker)}</p>`, `  <h1 class="mt-1 text-3xl font-semibold tracking-tight text-balance">${inline(data.title)}</h1>`];
  if (data.pills?.length) out.push('  <div class="mt-3 flex flex-wrap gap-2 text-sm text-doc-muted">', ...data.pills.map((p) => `    <span class="${CHIP}">${inline(p)}</span>`), '  </div>');
  intro.forEach((p, i) => out.push(`  <p class="${i ? 'mt-2' : 'mt-4'} max-w-[75ch] text-doc-muted">${inline(p)}</p>`));
  if (journeys.length) {
    const step = (s) => (s.href ? `<a href="${s.href}" class="${CHIP} text-sm hover:border-doc-accent">${escapeText(s.text)}</a>` : `<span class="${CHIP} text-sm">${escapeText(s.text)}</span>`);
    const row = (j) => `    <div class="flex flex-wrap items-center gap-1.5"><span class="w-40 text-sm text-doc-muted">${escapeText(j.label)}</span>${j.steps.map(step).join('<span class="text-doc-muted">→</span>')}</div>`;
    out.push('', '  <div class="mt-6 flex flex-col gap-2 text-[15px]">', ...journeys.map(row), '  </div>');
  }
  out.push('</header>');
  return out.join('\n');
}

function renderRules({ data, rules }) {
  return [
    '<section id="regles" class="mt-6 max-w-[100ch] rounded-xl border border-doc-line border-l-4 border-l-doc-accent bg-doc-card px-5 py-4">',
    `  <h2 class="text-base font-semibold">${inline(data.title)}</h2>`,
    '  <ul class="mt-2 list-disc space-y-1 pl-5 text-[15px]">',
    ...rules.map((r) => `    <li${r.id ? ` data-rf="${r.id}"` : ''}>${inline(r.text, { bold: '' })}</li>`),
    '  </ul>',
    '</section>',
  ].join('\n');
}

function renderOpen({ data, rows }) {
  // La colonne « À trancher par » est en retrait, comme dans le gabarit
  const cell = (c, i) => `<td class="px-4 py-2.5${i === 2 ? ' text-doc-muted' : ''}">${inline(c)}</td>`;
  return [
    '<section id="ouverts" class="mt-16 scroll-mt-16">',
    `  <h2 class="text-xl font-semibold">${inline(data.title)}</h2>`,
    '  <div class="mt-3 overflow-x-auto rounded-xl border border-doc-line bg-doc-card">',
    '    <table class="w-full min-w-[760px] text-left text-[15px]">',
    `      <thead class="border-b border-doc-line text-sm text-doc-muted"><tr>${OPEN_COLUMNS.map((c) => `<th class="px-4 py-2 font-medium">${c}</th>`).join('')}</tr></thead>`,
    '      <tbody class="divide-y divide-doc-line">',
    ...rows.map((cells) => `        <tr>${cells.map(cell).join('')}</tr>`),
    '      </tbody>',
    '    </table>',
    '  </div>',
    '</section>',
  ].join('\n');
}

function renderJournal({ data, entries }) {
  const entry = (e) => `    <li class="rounded-xl border border-doc-line bg-doc-card px-4 py-3"><b class="font-semibold">${inline(e.title)}</b>${e.date ? ` <span class="text-doc-muted">· ${inline(e.date)}</span>` : ''}${e.paragraphs.map((p) => `<p class="mt-1 text-doc-muted">${inline(p)}</p>`).join('')}</li>`;
  return [
    '<section id="journal" class="mt-16 scroll-mt-16">',
    `  <h2 class="text-xl font-semibold">${inline(data.title)}</h2>`,
    '  <ol class="mt-3 flex flex-col gap-3 text-[15px]">',
    ...entries.map(entry),
    '  </ol>',
    '</section>',
  ].join('\n');
}

// ---------- Comparaison ----------

const squash = (html) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim();
/**
 * Ce qu'on compare d'une version à l'autre : textes (un par unité lisible : annotation, règle, point ouvert, entrée du
 * journal…) et maquettes (normalisées).
 */
export function partsOf(doc, frames = []) {
  const { data } = doc;
  const texts = {
    state: stateTexts,
    header: () => [
      ['kicker', `Surtitre : ${data.kicker}`],
      ['title', `Titre : ${data.title}`],
      ...(data.pills ?? []).map((p, i) => [`pill${i}`, `Pastille : ${p}`]),
      ...doc.intro.map((p, i) => [`intro${i}`, `Contexte : ${p}`]),
      ...doc.journeys.map((j, i) => [`journey${i}`, `Parcours : ${j.label} : ${j.steps.map((s) => s.text).join(' → ')}`]),
    ],
    // Une règle sans identifiant se compare sans son rang : en insérer une ne change pas les suivantes
    regles: () => [['title', `Titre : ${data.title}`], ...doc.rules.map((r, i) => [`rule${r.id ?? i}`, `Règle${r.id ? ` ${r.id}` : ''} : ${r.text}`])],
    ouverts: () => [['title', `Titre : ${data.title}`], ...doc.rows.map((cells, i) => [`open${i}`, `Point ouvert : ${cells.join(' | ')}`])],
    journal: () => [['title', `Titre : ${data.title}`], ...doc.entries.map((e, i) => [`entry${i}`, `${e.title}${e.date ? ` · ${e.date}` : ''} : ${e.paragraphs.join(' ')}`])],
  }[doc.kind](doc);
  return { texts: new Map(texts), frames: new Map(frames.map((f) => [f.size, squash(f.html)])) };
}
function stateTexts(doc) {
  const { data } = doc;
  return [
    ['title', `Titre : ${data.title}${data.badge ? ` (${data.badge})` : ''}`],
    ...doc.intro.map((p, i) => [`intro${i}`, `Note : ${p}`]),
    ...(data.from ? [['from', `Depuis : ${data.from}`]] : []),
    ...(data.next ? [['next', `Ensuite : ${data.next}`]] : []),
    ...doc.annotations.map((a) => [`annotation${a.n}`, `${a.n}. ${a.text}`]),
    ...doc.notes.map((p, i) => [`note${i}`, p]),
  ];
}

/** Raisons d'un changement entre deux versions MDX d'un état : ce qui a changé, nommé. */
export function mdxReasons(before, after) {
  const reasons = [];
  const changed = (key) => before.texts.get(key) !== after.texts.get(key);
  if (changed('title')) reasons.push('titre');
  const intro = (parts) => [...parts.texts.keys()].filter((k) => k.startsWith('intro')).map((k) => parts.texts.get(k)).join('\n');
  if (intro(before) !== intro(after)) reasons.push('note');
  if (changed('from') || changed('next')) reasons.push('parcours');
  const numbers = (parts) => [...parts.texts.keys()].filter((k) => k.startsWith('annotation')).map((k) => Number(k.slice(10)));
  const all = [...new Set([...numbers(before), ...numbers(after)])].sort((a, b) => a - b);
  const touched = all.filter((n) => changed(`annotation${n}`));
  if (touched.length) reasons.push(`annotation${touched.length > 1 ? 's' : ''} ${touched.join(', ')}`);
  const notes = (parts) => [...parts.texts.keys()].filter((k) => k.startsWith('note')).map((k) => parts.texts.get(k)).join('\n');
  if (notes(before) !== notes(after)) reasons.push('remarque mobile');
  for (const size of Object.keys(SIZES)) {
    if (before.frames.get(size) === after.frames.get(size)) continue;
    if (!before.frames.has(size)) reasons.push(`maquette ${size} ajoutée`);
    else if (!after.frames.has(size)) reasons.push(`maquette ${size} retirée`);
    else reasons.push(`maquette ${size}`);
  }
  return reasons;
}

/** Textes retirés et ajoutés entre deux versions MDX, unité par unité (titre, note, parcours, annotation). */
/**
 * Opérations mot à mot pour passer de a à b (plus longue sous-suite commune sur les mots, chacun avec l'espace qui
 * le suit : deux espaces ne s'apparient jamais seuls) : [{ op: 'same' | 'del' | 'ins', text }].
 */
export function wordOps(a, b) {
  const words = (t) => t.match(/^\s+|\S+\s*/g) ?? [];
  const x = words(a);
  const y = words(b);
  const n = x.length, m = y.length;
  const lcs = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  // Un mot est le même quel que soit l'espace qui le suit (fin de texte, retour à la ligne)
  const eq = (i, j) => x[i].trimEnd() === y[j].trimEnd();
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = eq(i, j) ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const ops = [];
  const push = (op, text) => (ops.at(-1)?.op === op ? (ops.at(-1).text += text) : ops.push({ op, text }));
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && eq(i, j)) (push('same', y[j++]), i++);
    else if (j >= m || (i < n && lcs[i + 1][j] >= lcs[i][j + 1])) push('del', x[i++]);
    else push('ins', y[j++]);
  }
  return ops;
}
// Part des mots communs à deux textes, numéro d'annotation mis à part (0 : rien de commun, 1 : identiques)
const similarity = (a, b) => {
  const ops = wordOps(body(a), body(b));
  const count = (list) => list.reduce((k, o) => k + o.text.split(/\s+/).filter(Boolean).length, 0);
  return (2 * count(ops.filter((o) => o.op === 'same'))) / Math.max(1, count(ops.filter((o) => o.op !== 'ins')) + count(ops.filter((o) => o.op !== 'del')));
};
const body = (t) => t.replace(/^\d+\. /, '');

/**
 * Textes changés entre deux versions d'un état MDX, sans les maquettes. Un texte identique est ignoré. Forment une paire
 * « modifié », dans cet ordre : une annotation qui change seulement de numéro ; un même champ (titre, note, annotation N)
 * assez proche de sa version d'avant ; le texte restant le plus proche, quel que soit son champ (annotation insérée plus
 * haut, qui renumérote les suivantes). Le reste est retiré ou ajouté.
 */
export function mdxTextDiff(before, after) {
  const a = [...before.texts].filter(([, t]) => ![...after.texts.values()].includes(t));
  const b = [...after.texts].filter(([, t]) => ![...before.texts.values()].includes(t));
  const changed = [];
  const pair = (score, min) => {
    for (const ea of [...a]) {
      const best = b.map((eb) => [eb, score(ea, eb)]).filter(([, k]) => k >= min).sort((p, q) => q[1] - p[1])[0];
      if (!best) continue;
      changed.push({ key: best[0][0], before: ea[1], after: best[0][1] });
      a.splice(a.indexOf(ea), 1);
      b.splice(b.indexOf(best[0]), 1);
    }
  };
  pair(([, ta], [, tb]) => (body(ta) === body(tb) ? 1 : 0), 1);
  pair(([ka, ta], [kb, tb]) => (ka === kb ? similarity(ta, tb) : 0), 0.4);
  pair(([, ta], [, tb]) => similarity(ta, tb), 0.5);
  const order = [...after.texts.keys()];
  changed.sort((p, q) => order.indexOf(p.key) - order.indexOf(q.key));
  return { removed: a.map(([, t]) => t), added: b.map(([, t]) => t), changed };
}

// ---------- Écriture ----------

// Valeur du frontmatter : sans guillemets si YAML la lit telle quelle
const yamlValue = (v) => (plainOk(v) ? v : JSON.stringify(v));

/** Texte MDX de l'en-tête ou d'une section d'index (l'inverse de parseMdx pour ces genres). */
export function stringifyMdx(doc) {
  if (doc.kind === 'state') throw new Error('stringifyMdx writes the header and the index sections, not a screen state.');
  const front = ['---'];
  for (const key of KEYS[doc.kind]) {
    const value = doc.data[key];
    if (value === undefined || value === '' || (Array.isArray(value) && !value.length)) continue;
    if (Array.isArray(value)) front.push(`${key}:`, ...value.map((v) => `  - ${yamlValue(v)}`));
    else front.push(`${key}: ${yamlValue(value)}`);
  }
  front.push('---');
  const step = (s) => (s.href ? `[${s.text}](${s.href})` : s.text);
  const blocks = {
    header: () => [...doc.intro, ...(doc.journeys.length ? ['## Parcours', doc.journeys.map((j) => `- **${j.label}** : ${j.steps.map(step).join(' → ')}`).join('\n')] : [])],
    regles: () => [doc.rules.map((r) => `- ${r.id ? `\`${r.id}\` ` : ''}${r.text}`).join('\n')],
    ouverts: () => {
      const row = (cells) => `| ${cells.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`;
      return [[row(OPEN_COLUMNS), row(OPEN_COLUMNS.map(() => '---')), ...doc.rows.map(row)].join('\n')];
    },
    journal: () => doc.entries.flatMap((e) => [`## ${e.title}${e.date ? ` · ${e.date}` : ''}`, ...e.paragraphs]),
  }[doc.kind]();
  return `${front.join('\n')}\n\n${blocks.join('\n\n')}\n`;
}

// HTML en ligne → Markdown : <b>, <a href>, <code> seulement ; null si autre chose reste
function toInline(html) {
  const md = html
    .replace(/<code class="font-mono text-\[0\.9em\]">([^<`]+)<\/code>/g, '`$1`')
    .replace(/<a href="([^"\s()]+)"(?: class="[^"]*")?>([^<[\]]+)<\/a>/g, '[$2]($1)')
    .replace(/<b(?: class="[^"]*")?>([^<*]+)<\/b>/g, '**$1**')
    .replace(/&amp;/g, '&')
    // Espaces insécables (typographie française) gardés : seuls les retours à la ligne et les espaces ordinaires se fondent
    .replace(/[ \t\n\r]+/g, ' ')
    .replace(/^ | $/g, '');
  return /[<>{}]/.test(md) ? null : md;
}
const all = (html, re) => [...html.matchAll(re)];
const flat = (html) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/>[ \t\n\r]+</g, '><').replace(/[ \t\n\r]+/g, ' ').replace(/^ | $/g, '');

/**
 * Source MDX tirée du HTML d'un en-tête ou d'une section d'index (file : <feature>/<fichier>.mdx, dont le nom dit le genre),
 * ou null si le HTML ne rentre pas dans le format. Le MDX rendu doit redonner ce HTML, aux espaces entre balises et aux
 * commentaires près : sinon, null aussi.
 */
export function htmlToMdx(html, file) {
  const kind = mdxKind(file);
  if (!kind || kind === 'state') return null;
  const src = html.replace(/<!--[\s\S]*?-->/g, '');
  const text = (fragment) => (fragment === undefined ? null : toInline(fragment));
  const title = text(src.match(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/)?.[1]);
  let doc;
  if (kind === 'header') {
    const pills = all(src.match(/<div class="mt-3 flex flex-wrap gap-2 text-sm text-doc-muted">([\s\S]*?)<\/div>/)?.[1] ?? '', /<span class="[^"]*\brounded-full\b[^"]*">([\s\S]*?)<\/span>/g).map((m) => text(m[1]));
    const journeys = all(src, /<div class="flex flex-wrap items-center gap-1\.5"><span class="w-40 text-sm text-doc-muted">([^<]*)<\/span>([\s\S]*?)<\/div>/g).map((m) => ({
      label: text(m[1]),
      steps: all(m[2], /<(a|span) (?:href="([^"]+)" )?class="[^"]*\brounded-full\b[^"]*">([^<]*)<\/\1>/g).map((s) => ({ text: text(s[3]), href: s[2] ?? null })),
    }));
    doc = {
      kind,
      data: { kicker: text(src.match(/<p\b[^>]*\buppercase\b[^>]*>([\s\S]*?)<\/p>/)?.[1]), title, ...(pills.length ? { pills } : {}) },
      intro: all(src, /<p class="mt-[24] max-w-\[75ch\] text-doc-muted">([\s\S]*?)<\/p>/g).map((m) => text(m[1])),
      journeys,
    };
    const values = [doc.data.kicker, title, ...pills, ...doc.intro, ...journeys.flatMap((j) => [j.label, ...j.steps.map((s) => s.text)])];
    if (values.some((v) => !v)) return null;
  } else if (kind === 'regles') {
    doc = { kind, data: { title }, rules: all(src, /<li\b(?: data-rf="([^"]+)")?>([\s\S]*?)<\/li>/g).map((m) => ({ id: m[1] ?? null, text: text(m[2]) })) };
    if (!title || doc.rules.some((r) => !r.text)) return null;
  } else if (kind === 'ouverts') {
    const columns = all(src.match(/<thead\b[\s\S]*?<\/thead>/)?.[0] ?? '', /<th\b[^>]*>([\s\S]*?)<\/th>/g).map((m) => text(m[1]));
    if (!title || columns.join('|') !== OPEN_COLUMNS.join('|')) return null;
    doc = { kind, data: { title }, rows: all(src.match(/<tbody\b[\s\S]*?<\/tbody>/)?.[0] ?? '', /<tr\b[^>]*>([\s\S]*?)<\/tr>/g).map((m) => all(m[1], /<td\b[^>]*>([\s\S]*?)<\/td>/g).map((c) => text(c[1]))) };
    if (doc.rows.some((cells) => cells.some((c) => c === null))) return null;
  } else {
    doc = {
      kind,
      data: { title },
      entries: all(src, /<li\b[^>]*><b class="font-semibold">([\s\S]*?)<\/b>(?: <span class="text-doc-muted">· ([\s\S]*?)<\/span>)?((?:<p class="mt-1 text-doc-muted">[\s\S]*?<\/p>)*)<\/li>/g).map((m) => ({
        title: text(m[1]),
        date: m[2] === undefined ? null : text(m[2]),
        paragraphs: all(m[3], /<p class="mt-1 text-doc-muted">([\s\S]*?)<\/p>/g).map((p) => text(p[1])),
      })),
    };
    if (!title || doc.entries.some((e) => !e.title || e.date === '' || e.paragraphs.some((p) => !p))) return null;
  }
  // Le MDX écrit doit se relire et redonner le même HTML : ce qui n'a pas été repris (texte libre, autre balisage) l'en empêche
  const mdx = stringifyMdx(doc);
  try {
    return flat(renderMdx(parseMdx(mdx, file))) === flat(src) ? mdx : null;
  } catch (e) {
    if (e instanceof MdxError) return null;
    throw e;
  }
}
