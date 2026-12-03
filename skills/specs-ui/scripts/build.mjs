#!/usr/bin/env node
/**
 * Construit le site de specs d'un projet à partir de ses sources : une page d'accueil, une page
 * d'index par lot et une page par écran (tous les états d'un écran sur la même page).
 *
 * Usage : node build.mjs <projet>/ui [--changes [<ref>]] [--status [<statuts>]] [--url <adresse de _changes/>]
 *
 * Modes (le site complet est toujours construit ; une vue partielle s'y ajoute dans un sous-dossier, que les liens
 * relient au site complet : elle se déploie avec lui, et ne se publie jamais dans l'artifact) :
 *   (aucun)                 site complet, site/ ; supprime les vues partielles d'un build précédent
 *   --changes [<ref>]       site/_changes/ : ce qui a changé depuis <ref> (défaut : la branche par défaut du dépôt,
 *                           origin/HEAD), comparé au point de départ de la branche comme une PR : états d'écran
 *                           ajoutés, modifiés (maquette, composant partagé, statut), déplacés ou retirés, avec leur
 *                           version d'avant, et sections des index de groupe modifiées. Les modifications non
 *                           commitées comptent. site/_changes/summary.md résume en Markdown (commentaire de PR) ;
 *                           --url <adresse de site/_changes/ une fois déployé> y rend les liens absolus.
 *   --status [<statuts>]    site/_status/ : états à développer et écarts (défaut : gap,change,doing,todo ; statut
 *                           d'implémentation activé)
 *
 * Sources (voir SKILL.md, « Sources et site ») :
 *   ui/tokens.css                   bloc @theme du produit, injecté dans chaque page
 *   ui/propositions.html            (facultatif) copié tel quel dans le site
 *   ui/sources/site.json            { "title", "heading", "intro" (texte ou liste de paragraphes), "artifact" (URL de
 *                                   l'artifact), "url" (adresse du site statique déployé, lue par le cahier des charges),
 *                                   "lots": ["connexion", …], "implementation": true (statut d'implémentation affiché),
 *                                   "assets": "../../apps/web/public/assets" (facultatif : dossier des images, voir plus bas),
 *                                   "daisyui": "5.7.50" ou { "version", "theme" } (facultatif : le produit emploie daisyUI),
 *                                   "grouping": "features" (facultatif : découpage affiché, voir plus bas) }
 *   ui/sources/shared/*.html        <template> partagés par tous les lots : shells.html (coquilles),
 *                                   components.html (composants communs : en-tête de projet…)
 *   ui/sources/<lot>/lot.json       { "label", "title", "fonts", "screens": { "e13": "titre court" },
 *                                   "status": { "e13": "done", "e14": { "status": "gap", "note": "…" },
 *                                               "e15": "change", "e15c": "todo" } } (un état peut avoir le sien)
 *                                   Un lot sans écran (revue, décisions à prendre) n'a que des sections ; "summary"
 *                                   le décrit sur l'accueil du site.
 *   ui/sources/<lot>/style.css      (facultatif) CSS propre au lot
 *   ui/sources/<lot>/NNN-*.html     000-header.html, une section par fichier (ordre numérique) :
 *                                   les sections eN… vont sur la page de l'écran N, les autres
 *                                   (règles, points ouverts, journal, identité) sur l'index du lot
 *   ui/sources/<lot>/templates.html (facultatif) <template> propres au lot (même id = remplace le partagé)
 *
 * Images (logos, illustrations, photos du produit) : les sources les citent par « assets/<chemin> »
 * (src, href, poster, url(…)). Le dossier vient de site.json → assets (chemin relatif à ui/, par exemple le
 * dossier public de l'application, pour reprendre ses vraies images) ou, par défaut, ui/assets/. Seules les
 * images citées sont copiées dans site/assets/, et chaque page les cite par un chemin relatif.
 *
 * Statut d'implémentation (site.json → implementation) : todo (défaut), doing, done, gap. Le badge remplace
 * le badge « Nouveau » de chaque état, et l'avancement apparaît dans la navigation, l'index du lot et l'accueil.
 *
 * Découpage (site.json → grouping) : « lots » par défaut (produit à construire, un lot par étape de livraison),
 * « features » pour un produit existant ou livré (un groupe par fonctionnalité, sans ordre de livraison). Il change
 * seulement les libellés affichés (« Lots », « Écrans du lot ») ; les dossiers et lot.json gardent leur nom.
 *
 * daisyUI (site.json → daisyui, version exacte) : chaque page intègre les feuilles des composants de
 * daisyUI qu'elle emploie, et un thème daisyUI pointé sur les tokens (scripts/daisyui.mjs). Un produit dont le
 * thème s'en écarte déclare ses écarts dans daisyui.theme ({ "--color-success": "var(--color-success-soft)" }).
 *
 * Sortie : ui/site/index.html, site/<lot>/index.html, site/<lot>/eN.html, site/propositions.html.
 * Le build est déterministe (aucune date) : le site construit peut être commité avec ses sources.
 * Les liens « #e13b », « sessions.html#e13b » ou « propositions.html#retenu » sont réécrits vers la bonne page.
 * L'habillage, le script et la version viennent du template du skill ; la typographie française est appliquée.
 * Affiche la liste des pages modifiées depuis la construction précédente.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, rmSync, mkdtempSync, unlinkSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { applyTypography } from './typography.mjs';
import { STATUSES, compileSite, version } from './site.mjs';
import { DEFAULT_STATUS_FILTER, VIEW_DIRS, changesView, diffSites, extractTree, resolveBase, statusView } from './views.mjs';

const args = process.argv.slice(2);
const root = args[0] && !args[0].startsWith('--') && resolve(args[0]);
if (!root || !existsSync(join(root, 'sources', 'site.json'))) {
  console.error('Usage: node build.mjs <projet>/ui [--changes [<ref>]] [--status [<statuses>]] [--url <url>]   (the folder must contain sources/site.json)');
  process.exit(2);
}
// Valeur facultative d'une option : l'argument suivant, s'il n'est pas lui-même une option
const optional = (flag) => {
  const i = args.indexOf(flag);
  if (i < 0) return undefined;
  const next = args[i + 1];
  return next && !next.startsWith('--') ? next : null;
};
const changesRef = optional('--changes');
const statusArg = optional('--status');
const url = optional('--url') ?? '';
const read = (path, fallback = '') => (existsSync(path) ? readFileSync(path, 'utf8') : fallback);
const outDir = join(root, 'site');

let ctx;
try {
  ctx = compileSite(root);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
const { pages, hasPropositions, assetsDir, usedAssets, tracking, lots } = ctx;
const { unresolved, unbalanced, duplicates, invalidStatuses } = ctx.warnings;

// ---------- Vues partielles ----------
const views = new Map(); // chemin → html (sous site/_changes/ ou site/_status/)
const viewReports = [];
if (changesRef !== undefined) {
  let base = null;
  let target;
  const tmp = mkdtempSync(join(tmpdir(), 'specs-ui-base-'));
  try {
    target = resolveBase(root, changesRef ?? undefined);
    // Référence compilée depuis ses sources, avec les images de la version courante
    if (extractTree(root, target.sha, tmp)) base = compileSite(tmp, { assetsDir });
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const diff = diffSites(ctx, base);
  const view = changesView(ctx, base, diff, { ...target, url });
  for (const [path, html] of view.pages) views.set(path, html);
  views.set('_changes/summary.md', view.summary);
  const n = (kind) => diff.states.filter((c) => c.kind === kind).length;
  viewReports.push(
    `Changes since ${target.ref} (${target.short}${base ? '' : ', project not there yet'}): ${view.empty ? 'none' : `${n('added')} added, ${n('modified')} modified, ${n('moved')} moved, ${n('removed')} removed state(s), ${diff.sections.length} group section(s)${diff.notes.length ? `, ${diff.notes.length} global note(s)` : ''}`} → ${relative(process.cwd(), join(outDir, '_changes', 'index.html'))}, summary in _changes/summary.md.`,
  );
}
if (statusArg !== undefined) {
  const filter = statusArg ? statusArg.split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_STATUS_FILTER;
  const unknown = filter.filter((s) => !STATUSES[s]);
  if (unknown.length) {
    console.error(`Unknown status in --status: ${unknown.join(', ')} (expected: ${Object.keys(STATUSES).join(', ')}).`);
    process.exit(2);
  }
  if (!tracking) {
    console.error('--status needs the implementation status: set "implementation": true in sources/site.json.');
    process.exit(2);
  }
  const view = statusView(ctx, filter);
  for (const [path, html] of view.pages) views.set(path, html);
  viewReports.push(`Status view (${filter.join(', ')}): ${view.count} screen(s) → ${relative(process.cwd(), join(outDir, '_status', 'index.html'))}.`);
}

// Écriture, avec typographie et liste des pages modifiées
const finalize = (html, path) => applyTypography(ctx.rewriteAssets(html, path)).html;
const changed = [];
for (const [path, html] of pages) {
  const output = finalize(html, path);
  const target = join(outDir, path);
  mkdirSync(dirname(target), { recursive: true });
  if (read(target) !== output) changed.push(path);
  writeFileSync(target, output);
}
if (hasPropositions) {
  const target = join(outDir, 'propositions.html');
  if (read(target) !== read(join(root, 'propositions.html'))) changed.push('propositions.html');
  writeFileSync(target, read(join(root, 'propositions.html')));
}
// Vues partielles : toujours réécrites en entier (une vue d'un build précédent ne doit pas rester en ligne)
for (const dir of VIEW_DIRS) rmSync(join(outDir, dir), { recursive: true, force: true });
const viewOutputs = [...views].map(([path, content]) => [path, path.endsWith('.html') ? finalize(content, path) : content]);
// Images citées : copiées si elles ont changé ; les autres sortent du site (jamais publiées par erreur)
const missingAssets = [];
for (const [path, page] of usedAssets) {
  const source = join(assetsDir, path);
  if (!existsSync(source)) {
    missingAssets.push(`assets/${path} (in ${page})`);
    continue;
  }
  const target = join(outDir, 'assets', path);
  const before = existsSync(target) ? readFileSync(target) : null;
  const content = readFileSync(source);
  if (before && before.equals(content)) continue;
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
  if (!page.startsWith('_')) changed.push(`assets/${path}`);
}
const listFiles = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listFiles(join(dir, e.name)) : [join(dir, e.name)])) : []);
const removedAssets = [];
for (const file of listFiles(join(outDir, 'assets'))) {
  const path = relative(join(outDir, 'assets'), file).split('\\').join('/');
  if (!usedAssets.has(path)) {
    unlinkSync(file);
    removedAssets.push(`assets/${path}`);
  }
}
// Pages sans source (écran retiré, lot retiré) : supprimées, pour ne jamais les publier par erreur
const listPages = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listPages(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : []));
const removed = [];
for (const file of listPages(outDir)) {
  const path = relative(outDir, file).split('\\').join('/');
  if (!pages.has(path) && !(path === 'propositions.html' && hasPropositions)) {
    unlinkSync(file);
    removed.push(path);
  }
}
for (const [path, content] of viewOutputs) {
  const target = join(outDir, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}
// Changement de version du template entre deux constructions : toutes les pages changent, le dire.
// Aucune date dans ce fichier : deux builds des mêmes sources donnent un site identique (commitable).
const buildInfoPath = join(outDir, '.build.json');
const previousVersion = existsSync(buildInfoPath) ? JSON.parse(readFileSync(buildInfoPath, 'utf8')).version : null;
writeFileSync(buildInfoPath, JSON.stringify({ version }, null, 2) + '\n');
if (previousVersion && previousVersion !== version) console.log(`NOTE: template changed from ${previousVersion} to ${version} since the last build (skill updated): every page is rebuilt.`);
const sizes = [...pages.values()].map((h) => h.length);
console.log(`Built ${relative(process.cwd(), outDir) || outDir}: ${pages.size + (hasPropositions ? 1 : 0)} pages (largest ${Math.round(Math.max(...sizes) / 1024)} KB), template ${version}.`);
console.log(changed.length ? `Changed pages (${changed.length}): ${changed.join(', ')}` : 'No page changed.');
for (const report of viewReports) console.log(report);
if (duplicates.size) console.log(`WARNING: screen ids used in several lots (links will be wrong): ${[...duplicates].join(', ')}`);
if (removed.length) console.log(`Removed pages without source: ${removed.join(', ')}`);
if (usedAssets.size) console.log(`Images: ${usedAssets.size} cited, copied from ${relative(process.cwd(), assetsDir) || assetsDir}.`);
if (removedAssets.length) console.log(`Removed images no page cites: ${removedAssets.join(', ')}`);
if (missingAssets.length) console.log(`WARNING: images not found in ${relative(process.cwd(), assetsDir) || assetsDir} (${missingAssets.length}): ${missingAssets.join(', ')}`);
if (invalidStatuses.size) console.log(`WARNING: unknown implementation status (todo, doing, done, change, gap): ${[...invalidStatuses].join(', ')}`);
// Écran « À faire évoluer » sans aucun état marqué : tous ses états s'affichent « Livré », et rien ne dit ce qui reste à développer
const changeWithoutStates = tracking
  ? lots.flatMap((lot) => lot.pages.filter((p) => p.status?.code === 'change' && !p.sections.some((s) => s.id && s.id !== p.screen && lot.status?.[s.id] !== undefined)).map((p) => `${lot.name}/${p.screen}`))
  : [];
if (changeWithoutStates.length) console.log(`WARNING: screens to evolve (change) without any state marked, all their states show as delivered: ${changeWithoutStates.join(', ')}. Mark the added states "todo" and the retouched ones "change" in lot.json → status (e.g. "e4d": "todo").`);
if (unbalanced.size) console.log(`WARNING: unclosed or extra tags, the layout breaks after them (${unbalanced.size}): ${[...unbalanced].join(', ')}`);
if (unresolved.size) console.log(`WARNING: unresolved links (${unresolved.size}): ${[...unresolved].slice(0, 15).join(', ')}${unresolved.size > 15 ? ', …' : ''}`);
