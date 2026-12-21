/**
 * Changements du cahier des charges entre une référence git et l'arbre de travail (build.mjs --changes).
 *
 * « Avant » : les sources (sources/, generated/ et features/ compris) lues dans git à la base commune de la référence
 * et de HEAD, copiées dans un dossier temporaire et assemblées comme au build. « Après » : le document assemblé
 * depuis l'arbre de travail. Comparaison identifiant par identifiant : une définition est un élément de liste ou
 * un paragraphe qui commence par **ID**, **ID · titre** ou ~~**ID**~~ (retiré), ou une ligne de tableau dont la
 * première cellule porte l'identifiant en gras ; elle s'étend aux lignes de suite (indentées pour un élément de
 * liste, jusqu'à la ligne vide pour un paragraphe). Le reste du texte est comparé section par section, pour ne
 * rien taire. Écrit changes.md et changes.html (même gabarit que requirements.html) et résume sur la sortie.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { anchorHeadings, assembleSources } from './assemble.mjs';
import { buildPage } from './page.mjs';

// ---------- Git ----------
const git = (args, cwd, encoding = 'utf8') => {
  const out = execFileSync('git', args, { cwd, encoding, maxBuffer: 512 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  return encoding ? out.trim() : out;
};
const tryGit = (args, cwd) => {
  try {
    return git(args, cwd);
  } catch {
    return null;
  }
};
const isCommit = (ref, cwd) => tryGit(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], cwd);

// Base de la comparaison : base commune de la référence (sinon branche par défaut) et de HEAD
function resolveBase(cwd, ref) {
  let name = ref;
  if (!name) {
    const remoteHead = tryGit(['rev-parse', '--abbrev-ref', 'origin/HEAD'], cwd);
    name = [remoteHead, 'origin/main', 'main'].find((r) => r && r !== 'origin/HEAD' && isCommit(r, cwd));
    if (!name) throw new Error('no default branch found (origin/HEAD, origin/main, main): give a ref, e.g. --changes main');
  } else if (!isCommit(name, cwd)) throw new Error(`unknown git ref: ${name}`);
  const sha = tryGit(['merge-base', name, 'HEAD'], cwd);
  if (!sha) throw new Error(`no common ancestor between ${name} and HEAD`);
  return { name, sha, short: git(['rev-parse', '--short', sha], cwd) };
}

/** Sources telles qu'à la base, assemblées comme au build ; exists : false si le dossier n'existait pas. */
function assembleAt(sourcesDir, sha) {
  const top = git(['rev-parse', '--show-toplevel'], dirname(sourcesDir));
  const prefix = `${git(['rev-parse', '--show-prefix'], dirname(sourcesDir))}sources/`;
  const paths = git(['ls-tree', '-r', '-z', '--name-only', sha, '--', prefix], top).split('\0').filter(Boolean);
  const tmp = mkdtempSync(join(tmpdir(), 'requirements-changes-'));
  try {
    const dir = join(tmp, 'sources');
    mkdirSync(dir, { recursive: true });
    for (const path of paths) {
      const file = join(dir, path.slice(prefix.length));
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, git(['cat-file', 'blob', `${sha}:${path}`], top, null));
    }
    return { exists: paths.length > 0, markdown: assembleSources(dir) };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------- Analyse du document assemblé ----------
const ID = '(?:RF|CA|NF|DT|RQ)-(?:[A-Z]{2,5}-)?\\d{2,3}';
// Élément de liste ou paragraphe : indentation, marqueur, ~~, **ID** ou **ID · titre**, ~~, suite de la ligne
const ITEM_DEF = new RegExp(`^( *)(?:[-*+]|\\d+[.)]) +(~~)?\\*\\*(${ID})(?:\\s+·\\s+([^*]+?))?\\*\\*(~~)?(.*)$`);
const PARA_DEF = new RegExp(`^()(~~)?\\*\\*(${ID})(?:\\s+·\\s+([^*]+?))?\\*\\*(~~)?(.*)$`);
const ROW_DEF = new RegExp(`^\\s*\\|\\s*(~~)?\\*\\*(${ID})\\*\\*(~~)?\\s*\\|(.*)$`);
const MARKER = /^(?:[-*+]|\d+[.)])\s+/;
const RETIRED = /^Retirée?(?!\p{L})/u;

const indentOf = (line) => line.match(/^ */)[0].length;
const clean = (line) => line.replace(/<a id="[^"]*"><\/a>/g, '').replace(/\s+/g, ' ').trim();
// Clé d'un titre : sans numéro (« 3.1 », « 5. ») ni « Lot 2 · » (libellé d'avant la version 4.0.0), pour qu'une
// renumérotation ne change rien
const headingKey = (text) => text.replace(/^\d+(?:\.\d+)*\.?\s+/, '').replace(/^Lot \d+\s*·\s*/i, '').toLowerCase();

function matchDefinition(line) {
  const row = line.match(ROW_DEF);
  if (row) {
    const cells = row[4]
      .replace(/\|\s*$/, '')
      .split(/(?<!\\)\|/)
      .map((c) => c.trim().replace(/\\\|/g, '|'))
      .filter(Boolean);
    return { type: 'row', id: row[2], struck: !!(row[1] && row[3]), first: cells.join(' · ') };
  }
  const item = line.match(ITEM_DEF);
  const m = item ?? line.match(PARA_DEF);
  if (!m) return null;
  const rest = m[6].replace(/^\s*·?\s*/, '');
  return {
    type: item ? 'item' : 'para',
    indent: m[1].length,
    id: m[3],
    struck: !!(m[2] && m[5]),
    first: m[4] ? `**${m[4]}**${m[6]}` : rest,
  };
}

/**
 * Définitions (identifiant → { id, retired, lines, text, section }) et texte hors définitions par section
 * (clé → { part, group, lines }). Une section : la partie (titre de niveau 2) et le groupe (titre de niveau 3,
 * puis le titre le plus proche en dessous : écran, liste de critères).
 */
function parse(markdown) {
  const lines = markdown.replace(/<!--[\s\S]*?-->/g, '').split('\n');
  const definitions = new Map();
  const sections = new Map();
  const titles = {};
  let fence = false;
  let section = null;
  const enter = () => {
    const part = titles[2] ?? '';
    const deepest = [4, 5, 6].reverse().find((level) => titles[level]);
    const group = [titles[3], deepest && titles[deepest]].filter(Boolean).join(' › ');
    const key = [part, titles[3] ?? '', deepest ? titles[deepest] : ''].map(headingKey).join('\u0000');
    if (!sections.has(key)) sections.set(key, { key, part, group, lines: [] });
    section = sections.get(key);
  };
  enter();
  const addText = (line) => {
    const text = clean(line);
    if (text) section.lines.push(text);
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) fence = !fence;
    if (!fence) {
      const heading = line.match(/^(#{1,6}) +(.*)$/);
      if (heading) {
        const level = heading[1].length;
        titles[level] = clean(heading[2]);
        for (let l = level + 1; l <= 6; l++) delete titles[l];
        enter();
        continue;
      }
      const def = matchDefinition(line);
      if (def) {
        // Lignes de suite : indentées sous l'élément de liste, ou jusqu'à la ligne vide sous un paragraphe
        let j = i + 1;
        if (def.type === 'item')
          while (j < lines.length) {
            if (lines[j].trim()) {
              if (indentOf(lines[j]) <= def.indent) break;
            } else {
              const next = lines.slice(j + 1).find((l) => l.trim());
              if (next === undefined || indentOf(next) <= def.indent) break;
            }
            j++;
          }
        else if (def.type === 'para')
          while (j < lines.length && lines[j].trim() && !/^#{1,6} /.test(lines[j]) && !matchDefinition(lines[j])) j++;
        const block = [clean(def.first), ...lines.slice(i + 1, j).map((l) => clean(l).replace(MARKER, '')).filter(Boolean)];
        if (definitions.has(def.id)) lines.slice(i, j).forEach(addText);
        else
          definitions.set(def.id, {
            id: def.id,
            retired: def.struck || RETIRED.test(clean(def.first).replace(/^[^·]*·\s*(?=Retiré)/, '')),
            lines: block,
            text: block.join('\n'),
            section,
          });
        i = j - 1;
        continue;
      }
    }
    addText(line);
  }
  return { definitions, sections };
}

// Lignes de a absentes de b, en tenant compte des répétitions, dans l'ordre de a
function minus(a, b) {
  const counts = new Map();
  for (const line of b) counts.set(line, (counts.get(line) ?? 0) + 1);
  return a.filter((line) => {
    const n = counts.get(line) ?? 0;
    if (n) counts.set(line, n - 1);
    return !n;
  });
}

// ---------- Comparaison ----------
const KINDS = {
  added: { label: 'Ajouté', plural: 'ajoutés', singular: 'ajouté' },
  modified: { label: 'Modifié', plural: 'modifiés', singular: 'modifié' },
  retired: { label: 'Retiré', plural: 'retirés', singular: 'retiré' },
  restored: { label: 'Restauré', plural: 'restaurés', singular: 'restauré' },
  removed: { label: 'Supprimé', plural: 'supprimés', singular: 'supprimé' },
};
const TEXT_LABEL = 'Texte modifié';

export function compare(beforeMarkdown, afterMarkdown) {
  const before = parse(beforeMarkdown);
  const after = parse(afterMarkdown);
  const changes = [];
  for (const [id, a] of after.definitions) {
    const b = before.definitions.get(id);
    if (b && b.text === a.text) continue;
    const kind = !b ? (a.retired ? 'retired' : 'added') : a.retired && !b.retired ? 'retired' : b.retired && !a.retired ? 'restored' : 'modified';
    changes.push({ id, kind, before: b, after: a, section: a.section });
  }
  for (const [id, b] of before.definitions) if (!after.definitions.has(id)) changes.push({ id, kind: 'removed', before: b, section: b.section });
  // Sections dans l'ordre du document d'après, puis celles qui n'existent plus
  const order = [...after.sections.values(), ...[...before.sections.values()].filter((s) => !after.sections.has(s.key))];
  const texts = [];
  for (const s of order) {
    const was = before.sections.get(s.key)?.lines ?? [];
    const now = after.sections.get(s.key)?.lines ?? [];
    const removed = minus(was, now);
    const added = minus(now, was);
    if (removed.length || added.length) texts.push({ section: s, removed, added });
  }
  return { changes, texts, order };
}

// ---------- Surlignage des mots changés ----------
// Repères (caractères de contrôle) autour des mots changés d'une ligne modifiée : <mark> dans changes.html,
// retirés de changes.md
const OPEN = '\u0004';
const CLOSE = '\u0005';
const MARKS = /[\u0004\u0005]/g;

function highlight(a, b) {
  const ta = a.split(' ');
  const tb = b.split(' ');
  if (ta.length * tb.length > 4e6) return [a, b];
  // Plus longue sous-suite commune des mots
  const lcs = Array.from({ length: ta.length + 1 }, () => new Uint16Array(tb.length + 1));
  for (let i = ta.length - 1; i >= 0; i--)
    for (let j = tb.length - 1; j >= 0; j--) lcs[i][j] = ta[i] === tb[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const keepA = new Array(ta.length).fill(false);
  const keepB = new Array(tb.length).fill(false);
  for (let i = 0, j = 0; i < ta.length && j < tb.length; ) {
    if (ta[i] === tb[j]) keepA[i++] = keepB[j++] = true;
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) i++;
    else j++;
  }
  const mark = (tokens, keep) =>
    tokens
      .map((t, k) => `${!keep[k] && (k === 0 || keep[k - 1]) ? OPEN : ''}${t}${!keep[k] && (k === tokens.length - 1 || keep[k + 1]) ? CLOSE : ''}`)
      .join(' ');
  return [mark(ta, keepA), mark(tb, keepB)];
}

// Lignes avant et après : surlignées deux à deux quand il y en a autant de chaque côté
function pairs(removed, added) {
  if (removed.length !== added.length) return [removed, added];
  const marked = removed.map((l, i) => highlight(l, added[i]));
  return [marked.map((m) => m[0]), marked.map((m) => m[1])];
}

// Puce d'une ligne de texte : inutile à l'affichage (les numéros des règles restent)
const display = (line) => line.replace(/^[-*+]\s+/, '');

// ---------- Markdown ----------
const plural = (n, kind) => `${n} ${n > 1 ? KINDS[kind].plural : KINDS[kind].singular}`;
const MAX_TEXT_LINES = 20;

function entry(change) {
  const { id, kind, before, after } = change;
  const badge = `- **${id}** · **${KINDS[kind].label}**`;
  if (kind === 'added' || kind === 'restored') return [`${badge} · ${after.lines[0]}`, ...after.lines.slice(1).map((l) => `  - ${l}`)];
  if (kind === 'retired') return [`${badge} · ${after.lines[0].split(' · ~~')[0].replace(/^Retirée? \((.*)\)$/, '$1')}`];
  if (kind === 'removed') return [`${badge} · l'identifiant a disparu des sources`, ...before.lines.map((l, i) => `  - ${i ? '' : '*Avant* : '}${l}`)];
  // Modifié : lignes retirées puis lignes ajoutées ; la première ligne en contexte si elle n'a pas changé
  const removed = minus(before.lines, after.lines);
  const added = minus(after.lines, before.lines);
  const lines = [removed.includes(before.lines[0]) || added.includes(after.lines[0]) ? badge : `${badge} · ${after.lines[0]}`];
  const [was, now] = pairs(removed, added);
  was.forEach((l) => lines.push(`  - *Avant* : ${l}`));
  now.forEach((l) => lines.push(`  - *Après* : ${l}`));
  if (!removed.length && !added.length) lines.push('  - Ordre des lignes modifié');
  return lines;
}

function textEntry({ removed, added }) {
  const lines = [`- **${TEXT_LABEL}** · ${[removed.length && `${removed.length} ligne(s) retirée(s)`, added.length && `${added.length} ligne(s) ajoutée(s)`].filter(Boolean).join(', ')}`];
  const [was, now] = pairs(removed.map(display), added.map(display));
  for (const [label, list] of [
    ['Avant', was],
    ['Après', now],
  ]) {
    list.slice(0, MAX_TEXT_LINES).forEach((l) => lines.push(`  - *${label}* : ${l}`));
    if (list.length > MAX_TEXT_LINES) lines.push(`  - … et ${list.length - MAX_TEXT_LINES} autre(s) ligne(s) *${label.toLowerCase()}* (voir le diff des sources)`);
  }
  return lines;
}

function toMarkdown({ product, base, exists, changes, texts, order, output }) {
  const counts = Object.keys(KINDS)
    .map((kind) => [kind, changes.filter((c) => c.kind === kind).length])
    .filter(([, n]) => n);
  const md = [`# Changements du cahier des charges ${product}`, '', `Depuis ${base.name} (${base.short}), jusqu'à l'arbre de travail, y compris les modifications pas encore dans un commit.${exists ? '' : ' Le cahier des charges n\'existait pas à cette référence : tout est ajouté.'}`, ''];
  if (!changes.length && !texts.length) return `${md.join('\n')}\nAucun changement.\n`;
  md.push(
    `**${changes.length} identifiant${changes.length > 1 ? 's' : ''} ${changes.length > 1 ? 'changés' : 'changé'}**${counts.length ? ` : ${counts.map(([kind, n]) => plural(n, kind)).join(', ')}` : ''}. ${texts.length ? `Texte modifié hors identifiants dans ${texts.length} section${texts.length > 1 ? 's' : ''}.` : 'Aucun texte modifié hors identifiants.'}`,
    '',
  );
  const removed = changes.filter((c) => c.kind === 'removed');
  if (removed.length) md.push(`> **Attention** : ${removed.map((c) => c.id).join(', ')} ${removed.length > 1 ? 'ont disparu' : 'a disparu'} des sources. Un identifiant ne disparaît jamais : le barrer et le marquer comme retiré (« Retiré (date, raison) »).`, '');
  // Par partie, puis par groupe, dans l'ordre du document
  const parts = new Map();
  for (const section of order) {
    const items = [
      ...changes.filter((c) => c.section.key === section.key).flatMap(entry),
      ...texts.filter((t) => t.section.key === section.key).flatMap(textEntry),
    ];
    if (!items.length) continue;
    const partKey = section.key.split('\u0000')[0];
    if (!parts.has(partKey)) parts.set(partKey, { title: section.part || 'Début du document', groups: [] });
    parts.get(partKey).groups.push({ title: section.group, items });
  }
  for (const part of parts.values()) {
    md.push(`## ${part.title}`, '');
    for (const group of part.groups) {
      if (group.title) md.push(`### ${group.title}`, '');
      md.push(...group.items, '');
    }
  }
  // Renvois vers les écrans et les identifiants : dans le cahier des charges
  return `${md.join('\n').trim()}\n`.replace(/\]\(#([^)\s]+)\)/g, `](${output}#$1)`);
}

// ---------- Page HTML ----------
const STYLE = `<style>
  .kind { display: inline-block; padding: 0 6px; border-radius: 4px; font-size: 0.8em; font-weight: 500; line-height: 1.7; white-space: nowrap; vertical-align: 1px; }
  .kind-added { color: var(--ca); background: var(--ca-soft); }
  .kind-modified { color: var(--dt); background: var(--dt-soft); }
  .kind-retired { color: var(--muted); background: var(--surface-alt); }
  .kind-restored { color: var(--rf); background: var(--rf-soft); }
  .kind-removed { color: var(--rq); background: var(--rq-soft); }
  .kind-text { color: var(--nf); background: var(--nf-soft); }
  mark { background: var(--mark); color: inherit; border-radius: 2px; }
</style>`;
const KIND_CLASS = Object.fromEntries([...Object.entries(KINDS).map(([kind, { label }]) => [label, kind]), [TEXT_LABEL, 'text']]);

function decorate(html, output, htmlName) {
  // Pastilles de nature, après l'identifiant (ou en tête d'élément pour le texte modifié)
  let out = html.replace(new RegExp(`(<li>|</strong> · )<strong>(${Object.keys(KIND_CLASS).join('|')})</strong>`, 'g'), (_, before, label) => `${before}<span class="kind kind-${KIND_CLASS[label]}">${label}</span>`);
  // Renvois : vers la page du cahier des charges, sauf ce que cette page définit
  const anchors = new Set([...out.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  out = out
    .replaceAll(`href="${output}#`, `href="${htmlName}#`)
    .replace(/href="#([^"]+)"/g, (m, id) => (anchors.has(id) ? m : `href="${htmlName}#${id}"`))
    .replaceAll(OPEN, '<mark>')
    .replaceAll(CLOSE, '</mark>');
  return `${STYLE}\n${out}`;
}

// ---------- Point d'entrée ----------
/**
 * root : <projet>/requirements ; sourcesDir : ses sources ; after : document assemblé depuis l'arbre de travail
 * (assembleSources) ; ref : référence git ou null (branche par défaut) ; output et html : noms du cahier des
 * charges (requirements.md, requirements.html), cibles des renvois.
 */
export function writeChanges({ root, sourcesDir, after, ref, product, output, html }) {
  if (!tryGit(['rev-parse', '--is-inside-work-tree'], root)) throw new Error(`${root} is not inside a git repository`);
  const base = resolveBase(root, ref);
  const { exists, markdown: beforeMarkdown } = assembleAt(sourcesDir, base.sha);
  const { changes, texts, order } = compare(beforeMarkdown, after);
  const markdown = toMarkdown({ product, base, exists, changes, texts, order, output });
  const { text, headings } = anchorHeadings(markdown);
  const plain = text.replace(MARKS, '');
  writeFileSync(join(root, 'changes.md'), plain);
  const { local } = buildPage({
    markdown: plain,
    body: text,
    headings,
    title: `Changements du cahier des charges ${product}`,
    product,
    legend: '',
    transform: (content) => decorate(content, output, html),
    copy: (part) => part.replace(MARKS, ''),
  });
  writeFileSync(join(root, 'changes.html'), local);

  // Résumé sur la sortie
  const counts = Object.keys(KINDS)
    .map((kind) => [kind, changes.filter((c) => c.kind === kind).length])
    .filter(([, n]) => n);
  if (!changes.length && !texts.length) console.log(`Changes since ${base.name} (${base.short}): none.`);
  else {
    console.log(`Changes since ${base.name} (${base.short})${exists ? '' : ', requirements absent at that ref'}: ${changes.length} identifier(s)${counts.length ? ` (${counts.map(([kind, n]) => `${n} ${kind}`).join(', ')})` : ''}; text changed outside identifiers in ${texts.length} section(s).`);
    const shown = 15;
    for (const c of changes.slice(0, shown)) console.log(`  ${c.kind.padEnd(8)} ${c.id.padEnd(14)} ${(c.section.group || c.section.part).slice(0, 80)}`);
    if (changes.length > shown) console.log(`  … and ${changes.length - shown} more in changes.md`);
  }
  const removed = changes.filter((c) => c.kind === 'removed');
  if (removed.length) console.log(`WARNING: identifier(s) removed from the sources (never remove one: strike it and mark it retired): ${removed.map((c) => c.id).join(', ')}`);
  console.log(`Built ${join(root, 'changes.md')} and changes.html (local, not to commit).`);
  return { base, changes, texts };
}
