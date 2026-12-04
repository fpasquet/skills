#!/usr/bin/env node
/**
 * Assemble les livrables construits d'un projet en un site statique, à déployer sur n'importe quel hébergement de
 * fichiers (bucket Cloud Storage derrière IAP, S3, GitHub Pages, serveur interne…), sans artifact claude.ai.
 *
 * Usage : node stage.mjs <projet> <out> [--url <adresse du site déployé>] [--changes [<ref>]]
 *
 *   <projet>   dossier du projet : ui/ (specs), prototype/ et requirements/ s'ils existent, déjà construits
 *              (build.mjs de chaque skill ; --changes et --status pour les vues de revue), dossiers/ et
 *              calculateurs/ s'ils existent (pages HTML autonomes, copiées telles quelles)
 *   <out>      dossier produit, vidé à chaque fois (refusé s'il contient autre chose qu'un précédent assemblage)
 *   --url      adresse où <out> sera servi : rend absolus les liens de changes.md (commentaire de PR)
 *   --changes  référence git de la branche de destination (défaut : la branche par défaut) : les dossiers et les
 *              calculateurs ajoutés, modifiés ou retirés depuis le point de départ de la branche vont dans changes.md
 *
 * Produit :
 *   <out>/index.html                  accueil : livrables et vues de revue présents
 *   <out>/ui/                         site des specs (site/ sans ses fichiers de suivi), avec _changes/ et _status/
 *   <out>/prototype/                  prototype (prototype/site/), s'il est construit
 *   <out>/requirements/index.html     cahier des charges (page locale, diagrammes rendus), et changes.html s'il existe
 *   <out>/dossiers/, <out>/calculateurs/  une page par sujet, avec un bandeau (retour à l'accueil, date, code lu)
 *   <out>/changes.md                  résumé des changements (specs et cahier des charges), s'il y en a
 *   <out>/.stage.json                 marque du dossier (le prochain assemblage peut le vider)
 *
 * Les pages chargent Tailwind, les polices et les icônes depuis un CDN : le navigateur du lecteur doit y accéder.
 * Les fichiers .published.json (suivi des artifacts) ne sont pas copiés : le déploiement statique ne les change pas.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { resolveBase } from './views.mjs';

const args = process.argv.slice(2);
const valueOf = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : null);
// Arguments positionnels (projet, sortie), --url <adresse> et --changes [<ref>] : la référence suit --changes si
// les deux positionnels sont déjà là ou si ce qui suit n'est ni une option ni le dossier de sortie attendu
const positional = [];
let changesRef = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--url') i++;
  else if (args[i] === '--changes') {
    const next = args[i + 1];
    const rest = args.slice(i + 2).filter((a) => !a.startsWith('--'));
    if (next && !next.startsWith('--') && (positional.length >= 2 || positional.length + rest.length >= 2)) {
      changesRef = next;
      i++;
    }
  } else if (!args[i].startsWith('--')) positional.push(args[i]);
}
const [projectArg, outArg] = positional;
const project = projectArg && resolve(projectArg);
if (!project || !outArg || !existsSync(project)) {
  console.error('Usage: node stage.mjs <projet> <out> [--url <url>] [--changes [<ref>]]');
  process.exit(2);
}
const out = resolve(outArg);
const url = valueOf('--url') ? valueOf('--url').replace(/\/?$/, '/') : '';
const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : null);
const rel = (p) => relative(process.cwd(), p) || '.';

// Dossier de sortie : vide, absent, ou un précédent assemblage ; jamais le projet lui-même
if (out === project || project.startsWith(out + '/') || out.startsWith(project + '/')) {
  console.error(`${rel(out)}: the output folder must be outside the project folder.`);
  process.exit(2);
}
if (existsSync(out) && readdirSync(out).length && !existsSync(join(out, '.stage.json'))) {
  console.error(`${rel(out)} is not empty and was not made by stage.mjs: choose an empty folder.`);
  process.exit(2);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// Copie récursive sans les fichiers de suivi (.published.json, .build.json…)
let copied = 0;
function copyTree(from, to) {
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const source = join(from, entry.name);
    const target = join(to, entry.name);
    if (entry.isDirectory()) copyTree(source, target);
    else {
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(source, target);
      copied++;
    }
  }
}

// Date ISO (2026-12-04) en français ; une autre forme reste telle quelle
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
function formatDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : value;
}

// Bandeau d'une page de dossier ou de calculateur, posé juste après <body> : retour à l'accueil, nature de la page,
// date de mise à jour et ce qui a été lu. Ses styles sont limités à sa classe et ne touchent pas la page. Le body de
// la page a souvent ses marges et son padding : un script les compense, pour que le bandeau colle au haut de la
// fenêtre, sur toute sa largeur, et rend sous lui l'espace que la page avait en haut. Sans script, il reste en place.
function withBar(html, kind, page) {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const facts = [kind, page.updated && `mis à jour le ${formatDate(page.updated)}`, page.sources && `lu dans ${page.sources}`].filter(Boolean);
  const bar = `<nav class="specs-stage-bar" aria-label="Site des specs"><style>
.specs-stage-bar{all:initial;display:flex;flex-wrap:wrap;gap:4px 16px;align-items:baseline;padding:8px 16px;border-bottom:1px solid #dcdcd5;background:#f4f4f1;color:#62625b;font:13px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
.specs-stage-bar a{color:#4f46e5;text-decoration:none;font-weight:600}
.specs-stage-bar a:hover,.specs-stage-bar a:focus-visible{text-decoration:underline}
@media (prefers-color-scheme:dark){.specs-stage-bar{background:#1e1e1c;border-color:#33332f;color:#a3a39c}.specs-stage-bar a{color:#a5b4fc}}
</style><a href="../index.html">← ${esc(title)}</a><span>${esc(facts.join(' · '))}</span></nav>
<script>(() => {
  const bar = document.currentScript.previousElementSibling;
  const fit = () => {
    const css = getComputedStyle(document.body);
    const n = (name) => parseFloat(css[name]) || 0;
    const side = (s) => n('margin' + s) + n('border' + s + 'Width') + n('padding' + s);
    bar.style.margin = '-' + side('Top') + 'px -' + side('Right') + 'px ' + (n('marginTop') + n('paddingTop')) + 'px -' + side('Left') + 'px';
  };
  fit();
  addEventListener('resize', fit);
})();</script>`;
  return /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, (tag) => `${tag}\n${bar}`) : `${bar}\n${html}`;
}

const deliverables = [];
const views = [];
const warnings = [];
const site = JSON.parse(read(join(project, 'ui', 'sources', 'site.json')) ?? '{}');
const title = site.title ?? project.split('/').pop();

// Specs
const uiSite = join(project, 'ui', 'site');
if (existsSync(join(project, 'ui', 'sources'))) {
  if (!existsSync(join(uiSite, 'index.html'))) warnings.push('specs not built: run build.mjs <projet>/ui first');
  else {
    copyTree(uiSite, join(out, 'ui'));
    deliverables.push({ href: 'ui/index.html', label: 'Specs UI', text: 'Écrans desktop et mobile annotés, règles, parcours, points ouverts.' });
    if (existsSync(join(uiSite, '_changes', 'index.html'))) views.push({ href: 'ui/_changes/index.html', label: 'Changements des specs', text: 'Seuls les états d\'écran ajoutés, modifiés ou retirés, avec leur version d\'avant.' });
    if (existsSync(join(uiSite, '_status', 'index.html'))) views.push({ href: 'ui/_status/index.html', label: 'À développer et écarts', text: 'Les états d\'écran qui ne sont pas encore livrés, et les écarts.' });
  }
}
// Prototype
const prototypeSite = join(project, 'prototype', 'site');
if (existsSync(join(project, 'prototype'))) {
  if (!existsSync(join(prototypeSite, 'index.html'))) warnings.push('prototype not built: run build.mjs of prototype-ui first');
  else {
    copyTree(prototypeSite, join(out, 'prototype'));
    deliverables.push({ href: 'prototype/index.html', label: 'Prototype', text: 'Prototype cliquable, données simulées, scénarios de test.' });
  }
}
// Cahier des charges
const requirementsDir = join(project, 'requirements');
if (existsSync(requirementsDir)) {
  const config = JSON.parse(read(join(requirementsDir, 'requirements.json')) ?? read(join(requirementsDir, 'cdc.json')) ?? '{}');
  const page = join(requirementsDir, (config.output ?? 'requirements.md').replace(/\.md$/, '.html'));
  if (!existsSync(page)) warnings.push('requirements not built: run build.mjs of requirements-doc first');
  else {
    mkdirSync(join(out, 'requirements'), { recursive: true });
    copyFileSync(page, join(out, 'requirements', 'index.html'));
    copied++;
    deliverables.push({ href: 'requirements/index.html', label: 'Cahier des charges', text: 'Critères d\'acceptation, exigences, architecture, stack, estimations.' });
    if (existsSync(join(requirementsDir, 'changes.html'))) {
      copyFileSync(join(requirementsDir, 'changes.html'), join(out, 'requirements', 'changes.html'));
      copied++;
      views.push({ href: 'requirements/changes.html', label: 'Changements du cahier des charges', text: 'Règles, critères et exigences ajoutés, modifiés ou retirés.' });
    }
  }
}
// Dossiers (un sujet précis, détaillé, lu dans le code) et calculateurs (une page interactive) : des pages HTML
// autonomes, avec leur style et leurs scripts, copiées telles quelles avec un bandeau commun. Leurs métadonnées sont
// dans <head> : <title>, <meta name="description">, <meta name="specs:updated"> (date) et
// <meta name="specs:sources"> (ce qui a été lu, par exemple « application@5549bef »).
const COLLECTIONS = [
  { dir: 'dossiers', label: 'Dossiers', kind: 'Dossier' },
  { dir: 'calculateurs', label: 'Calculateurs', kind: 'Calculateur' },
];
const metaOf = (html, name) => {
  const tag = html.match(new RegExp(`<meta\\s+(?:[^>"']|"[^"]*"|'[^']*')*name=["']${name}["'](?:[^>"']|"[^"]*"|'[^']*')*>`, 'i'))?.[0];
  // La valeur s'arrête au guillemet qui l'ouvre : une apostrophe dans content="…" en fait partie
  return tag ? decode(tag.match(/content=(["'])(.*?)\1/is)?.[2] ?? '') : null;
};
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const titleOf = (html) => decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? '');
const collections = [];
for (const collection of COLLECTIONS) {
  const from = join(project, collection.dir);
  if (!existsSync(from)) continue;
  const pages = [];
  for (const entry of readdirSync(from, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    const source = join(from, entry.name);
    const target = join(out, collection.dir, entry.name);
    // Les fichiers à côté des pages (images, données) suivent tels quels
    if (entry.isDirectory()) {
      copyTree(source, target);
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    if (!entry.name.endsWith('.html')) {
      copyFileSync(source, target);
      copied++;
      continue;
    }
    const html = readFileSync(source, 'utf8');
    const page = {
      href: `${collection.dir}/${entry.name}`,
      label: titleOf(html) || entry.name.replace(/\.html$/, ''),
      text: metaOf(html, 'description') ?? '',
      updated: metaOf(html, 'specs:updated'),
      sources: metaOf(html, 'specs:sources'),
    };
    const missing = [!titleOf(html) && '<title>', !page.text && 'description', !page.updated && 'specs:updated'].filter(Boolean);
    if (missing.length) warnings.push(`${collection.dir}/${entry.name}: missing ${missing.join(', ')} in <head>`);
    writeFileSync(target, withBar(html, collection.kind, page));
    copied++;
    pages.push(page);
  }
  if (pages.length) collections.push({ ...collection, pages });
}

if (!deliverables.length && !collections.length) {
  console.error(`Nothing to stage in ${rel(project)}${warnings.length ? `: ${warnings.join('; ')}` : ' (no ui/, prototype/ or requirements/ built)'}.`);
  rmSync(out, { recursive: true, force: true });
  process.exit(1);
}

// Résumé des changements (commentaire de PR) : liens rendus relatifs à <out>, ou absolus avec --url
const summaries = [];
const uiSummary = read(join(uiSite, '_changes', 'summary.md'));
if (uiSummary && views.some((v) => v.href.startsWith('ui/_changes'))) summaries.push(uiSummary.replace(/\]\((?!https?:|#)([^)]+)\)/g, `](${url}ui/_changes/$1)`).trim());
// Cahier des charges : son en-tête seulement (titre, référence, décompte), le détail pèse souvent des centaines de Ko
const requirementsSummary = read(join(requirementsDir, 'changes.md'));
if (requirementsSummary && views.some((v) => v.href === 'requirements/changes.html')) {
  const head = requirementsSummary.split(/^## /m)[0].replace(/^# (.*)$/m, '### $1').trim();
  summaries.push(`${head}\n\n[Détail des changements du cahier des charges](${url}requirements/changes.html)`);
}
// Dossiers et calculateurs ajoutés, modifiés ou retirés depuis le point de départ de la branche (--changes)
if (args.includes('--changes')) {
  try {
    const base = resolveBase(project, changesRef ?? undefined);
    const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: project, encoding: 'utf8' }).trim();
    // Chemins relatifs à la racine du dépôt, d'où git est lancé
    const git = (...a) => execFileSync('git', a, { cwd: top, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
    const prefix = relative(top, project).split('\\').join('/');
    const paths = COLLECTIONS.map(({ dir }) => (prefix ? `${prefix}/${dir}` : dir));
    // Commits de la branche et modifications non commitées, comme les vues de revue
    const lines = git('diff', '--name-status', '--no-renames', base.sha, '--', ...paths).split('\n').filter(Boolean);
    const untracked = git('ls-files', '--others', '--exclude-standard', '--', ...paths).split('\n').filter(Boolean);
    const entries = [...lines.map((l) => l.split('\t')), ...untracked.map((f) => ['A', f])]
      .map(([status, file]) => ({ status: status[0], file: prefix ? file.slice(prefix.length + 1) : file }))
      .filter(({ file }) => file.endsWith('.html') && !file.split('/').some((part) => part.startsWith('.') || part.startsWith('_')));
    if (entries.length) {
      const words = { A: 'ajouté', M: 'modifié', D: 'retiré' };
      const byFile = new Map(collections.flatMap((c) => c.pages.map((p) => [p.href, p])));
      const items = entries.map(({ status, file }) => {
        const page = byFile.get(file);
        const name = page ? `[${page.label}](${url}${file})` : `\`${file}\``;
        return `- ${name} · ${words[status] ?? 'modifié'}`;
      });
      summaries.push(`### Dossiers et calculateurs · changements depuis \`${base.ref}\` (${base.short})\n\n${items.join('\n')}`);
    }
  } catch (e) {
    warnings.push(`changes of dossiers and calculateurs not computed: ${e.message.split('\n')[0]}`);
  }
}
// Un commentaire de PR GitHub ne dépasse pas 65 536 caractères
const LIMIT = 60000;
let summary = summaries.join('\n\n---\n\n');
if (summary.length > LIMIT) summary = `${summary.slice(0, summary.lastIndexOf('\n', LIMIT))}\n\n… (résumé tronqué : voir les vues de revue)`;
if (summaries.length) writeFileSync(join(out, 'changes.md'), `${summary}\n`);

const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const card = (d) => `<li><a href="${d.href}"><strong>${escape(d.label)}</strong><span>${escape(d.text)}</span></a></li>`;
const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)} · Specs</title>
<style>
  :root { --bg: #f4f4f1; --fg: #1c1c1a; --muted: #62625b; --line: #dcdcd5; --card: #fff; --accent: #4f46e5; color-scheme: light; }
  @media (prefers-color-scheme: dark) { :root { --bg: #151514; --fg: #ececea; --muted: #a3a39c; --line: #33332f; --card: #1e1e1c; --accent: #a5b4fc; color-scheme: dark; } }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 48px 16px 64px; }
  .kicker { font: 600 12px/1.4 ui-monospace, monospace; letter-spacing: .08em; text-transform: uppercase; color: var(--accent); margin: 0; }
  h1 { font-size: 30px; line-height: 1.2; margin: 4px 0 12px; text-wrap: balance; }
  h2 { font-size: 18px; margin: 36px 0 12px; }
  p { color: var(--muted); margin: 0; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
  a { color: inherit; text-decoration: none; display: block; padding: 16px 20px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
  a:hover, a:focus-visible { border-color: var(--accent); }
  strong { display: block; font-size: 17px; }
  span { display: block; color: var(--muted); font-size: 14px; margin-top: 2px; }
</style>
</head>
<body>
<main>
  <p class="kicker">${escape(title)}</p>
  <h1>${escape(site.heading ?? title)}</h1>
  <p>Specs, prototype et cahier des charges du projet, construits depuis leurs sources.</p>
${deliverables.length ? `  <h2>Livrables</h2>\n  <ul>${deliverables.map(card).join('')}</ul>\n` : ''}${collections.map((c) => `  <h2>${escape(c.label)}</h2>\n  <ul>${c.pages.map((p) => card({ ...p, text: [p.text, p.updated && `mis à jour le ${formatDate(p.updated)}`].filter(Boolean).join(' · ') })).join('')}</ul>\n`).join('')}${views.length ? `  <h2>Revue</h2>\n  <ul>${views.map(card).join('')}</ul>\n` : ''}</main>
</body>
</html>
`;
writeFileSync(join(out, 'index.html'), html);
writeFileSync(join(out, '.stage.json'), JSON.stringify({ project: relative(out, project), deliverables: deliverables.map((d) => d.href), pages: collections.flatMap((c) => c.pages.map((p) => p.href)), views: views.map((v) => v.href) }, null, 2) + '\n');
const staged = [...deliverables.map((d) => d.label), ...collections.map((c) => `${c.label} (${c.pages.length})`)];
console.log(`Staged ${rel(project)} in ${rel(out)}: ${staged.join(', ')}${views.length ? `; review views: ${views.map((v) => v.label).join(', ')}` : ''} (${copied + 1} files).`);
if (summaries.length) console.log(`Changes summary (pull request comment): ${rel(join(out, 'changes.md'))}`);
for (const w of warnings) console.log(`WARNING: ${w}.`);
