#!/usr/bin/env node
/**
 * Assemble les livrables construits d'un projet en un site statique, à déployer sur n'importe quel hébergement de
 * fichiers (bucket Cloud Storage derrière IAP, S3, GitHub Pages, serveur interne…), sans artifact claude.ai.
 *
 * Usage : node stage.mjs <projet> <out> [--url <adresse du site déployé>]
 *
 *   <projet>   dossier du projet : ui/ (specs), prototype/ et requirements/ s'ils existent, déjà construits
 *              (build.mjs de chaque skill ; --changes et --status pour les vues de revue)
 *   <out>      dossier produit, vidé à chaque fois (refusé s'il contient autre chose qu'un précédent assemblage)
 *   --url      adresse où <out> sera servi : rend absolus les liens de changes.md (commentaire de PR)
 *
 * Produit :
 *   <out>/index.html                  accueil : livrables et vues de revue présents
 *   <out>/ui/                         site des specs (site/ sans ses fichiers de suivi), avec _changes/ et _status/
 *   <out>/prototype/                  prototype (prototype/site/), s'il est construit
 *   <out>/requirements/index.html     cahier des charges (page locale, diagrammes rendus), et changes.html s'il existe
 *   <out>/changes.md                  résumé des changements (specs et cahier des charges), s'il y en a
 *   <out>/.stage.json                 marque du dossier (le prochain assemblage peut le vider)
 *
 * Les pages chargent Tailwind, les polices et les icônes depuis un CDN : le navigateur du lecteur doit y accéder.
 * Les fichiers .published.json (suivi des artifacts) ne sont pas copiés : le déploiement statique ne les change pas.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';

const args = process.argv.slice(2);
const valueOf = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : null);
const [projectArg, outArg] = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--url');
const project = projectArg && resolve(projectArg);
if (!project || !outArg || !existsSync(project)) {
  console.error('Usage: node stage.mjs <projet> <out> [--url <url>]');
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
if (!deliverables.length) {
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
  <h2>Livrables</h2>
  <ul>${deliverables.map(card).join('')}</ul>
${views.length ? `  <h2>Revue</h2>\n  <ul>${views.map(card).join('')}</ul>\n` : ''}</main>
</body>
</html>
`;
writeFileSync(join(out, 'index.html'), html);
writeFileSync(join(out, '.stage.json'), JSON.stringify({ project: relative(out, project), deliverables: deliverables.map((d) => d.href), views: views.map((v) => v.href) }, null, 2) + '\n');
console.log(`Staged ${rel(project)} in ${rel(out)}: ${deliverables.map((d) => d.label).join(', ')}${views.length ? `; review views: ${views.map((v) => v.label).join(', ')}` : ''} (${copied + 1} files).`);
if (summaries.length) console.log(`Changes summary (pull request comment): ${rel(join(out, 'changes.md'))}`);
for (const w of warnings) console.log(`WARNING: ${w}.`);
