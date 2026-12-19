// Copie de shared/scripts/mdx.mjs du dépôt fpasquet/screenspec (format des sources de ui-specs) : ne pas modifier ici,
// reprendre la version de screenspec, qui définit le format.
/**
 * Sources d'état d'écran en MDX : le texte de la spec dans <lot>/NNN-<id>.mdx, chaque maquette dans un fichier à part
 * (<lot>/<id>/desktop.html, <lot>/<id>/mobile.html). Le build rend la même section HTML qu'une source .html : le reste
 * du site (pages, liens, vues) ne voit pas la différence.
 *
 * Format (sous-ensemble strict de MDX, lu sans dépendance ; tout écart est une erreur avec fichier et ligne) :
 *
 *   ---
 *   id: e2                                    identifiant de l'état (celui du nom de fichier)
 *   title: Détail d'une demande               titre de l'état
 *   badge: Nouveau                            Nouveau, Modifié ou Existant (facultatif)
 *   from: "[E1](#e1) au clic sur une ligne"   Depuis (facultatif, Markdown en ligne, entre guillemets)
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
 * Markdown en ligne : **gras**, [lien](#e1), `code`. Interdits dans le texte : balises HTML, accolades (une maquette
 * va dans son fichier ; le texte reste lisible et du MDX valide).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const KEYS = ['id', 'title', 'badge', 'from', 'next'];
const BADGES = {
  Nouveau: 'bg-doc-new/15 px-1.5 py-0.5 font-doc text-xs font-semibold text-doc-new',
  Modifié: 'bg-doc-changed/15 px-1.5 py-0.5 font-doc text-xs font-semibold text-doc-changed',
  Existant: 'bg-doc-line px-1.5 py-0.5 font-doc text-xs font-semibold text-doc-muted',
};
const SIZES = { desktop: 'Desktop', mobile: 'Mobile' };

export class MdxError extends Error {}

// ---------- Lecture ----------

/** Lit une source MDX : { data, intro: [paragraphes], frames: [{ src, line }], annotations: [{ n, text }], notes: [paragraphes] }. */
export function parseMdx(text, file) {
  const fail = (line, message) => {
    throw new MdxError(`${file}:${line}: ${message}`);
  };
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines[0] !== '---') fail(1, 'the file must start with a frontmatter (---).');
  const end = lines.indexOf('---', 1);
  if (end < 0) fail(1, 'frontmatter not closed (---).');
  const data = {};
  for (let i = 1; i < end; i++) {
    const m = lines[i].match(/^([a-z]+):\s*(.*)$/);
    if (!m) fail(i + 1, `expected "key: value" in the frontmatter, got "${lines[i]}".`);
    const [, key, raw] = m;
    if (!KEYS.includes(key)) fail(i + 1, `unknown key "${key}" (expected: ${KEYS.join(', ')}).`);
    if (key in data) fail(i + 1, `key "${key}" given twice.`);
    let value = raw.trim();
    if (value.startsWith('"')) {
      try {
        value = JSON.parse(value);
      } catch {
        fail(i + 1, `invalid quoted value for "${key}" (double quotes, escaped like JSON).`);
      }
    } else if (/^[[{'>|&*!%@`]/.test(value) || /\s#/.test(value)) fail(i + 1, `quote the value of "${key}" ("…"): it starts with a YAML symbol or holds " #".`);
    if (/[<>{}]/.test(value)) fail(i + 1, `no HTML tag nor braces in "${key}".`);
    data[key] = value;
  }
  for (const key of ['id', 'title']) if (!data[key]) fail(1, `missing "${key}" in the frontmatter.`);
  if (!/^e\d+[a-z0-9-]*$/.test(data.id)) fail(1, `invalid id "${data.id}" (e2, e3b…).`);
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
  const doc = { data, intro: [], frames: [], annotations: [], notes: [] };
  let section = 'intro';
  for (const block of blocks) {
    const first = block.lines[0];
    const checkText = (text, line) => {
      if (/[<>{}]/.test(text)) fail(line, 'no HTML tag nor braces in the text: a mockup goes in its own file (<Frame src="…" />).');
    };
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
    block.lines.forEach((line, k) => checkText(line, block.line + k));
    const paragraph = block.lines.map((l) => l.trim()).join(' ');
    if (section === 'intro') {
      if (doc.frames.length) fail(block.line, 'the note goes before the mockups; after them, only "## Annotations".');
      doc.intro.push(paragraph);
    } else doc.notes.push(paragraph);
  }
  if (!doc.intro.length) fail(end + 2, 'missing note: one to three sentences before the mockups.');
  return doc;
}

// ---------- Maquettes ----------

/** Lit et vérifie les maquettes d'une source : [{ size, html, width, height, markers }]. */
export function loadFrames(doc, dir, file) {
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
/** Markdown en ligne → HTML, avec les classes de l'habillage du document selon l'endroit. */
export function inline(md, { bold = 'text-doc-fg', link = 'text-doc-accent hover:underline' } = {}) {
  return escapeText(md)
    .replace(/`([^`]+)`/g, '<code class="font-mono text-[0.9em]">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, `<b class="${bold}">$1</b>`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, `<a href="$2" class="${link}">$1</a>`);
}
const indent = (html, prefix) => html.split('\n').map((l) => (l ? prefix + l : l)).join('\n');
const label = (f) => `${SIZES[f.size]}${f.width && f.height ? ` · ${f.width} × ${f.height}` : ''}`;

/** Section HTML d'un état d'écran, identique à celle qu'on écrirait à la main dans une source .html. */
export function renderMdx(doc, frames) {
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

// ---------- Comparaison ----------

const squash = (html) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim();
/** Ce qu'on compare d'une version à l'autre : textes (un par unité lisible) et maquettes (normalisées). */
export function partsOf(doc, frames) {
  const { data } = doc;
  const texts = [
    ['title', `Titre : ${data.title}${data.badge ? ` (${data.badge})` : ''}`],
    ...doc.intro.map((p, i) => [`intro${i}`, `Note : ${p}`]),
    ...(data.from ? [['from', `Depuis : ${data.from}`]] : []),
    ...(data.next ? [['next', `Ensuite : ${data.next}`]] : []),
    ...doc.annotations.map((a) => [`annotation${a.n}`, `${a.n}. ${a.text}`]),
    ...doc.notes.map((p, i) => [`note${i}`, p]),
  ];
  return { texts: new Map(texts), frames: new Map(frames.map((f) => [f.size, squash(f.html)])) };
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
