#!/usr/bin/env node
/**
 * Assemble le cahier des charges à partir de ses sources.
 *
 * Usage : node build.mjs <projet>/requirements [--changes [<ref>]]
 *
 * Lit <projet>/requirements/sources/*.md dans l'ordre de leur préfixe numérique (00-, 10-, 20-…), remplace chaque
 * <!-- include: generated/feature-sessions.md --> par le fichier indiqué (chemin relatif à <projet>/requirements/sources/),
 * génère la table des matières à l'emplacement <!-- toc --> (titres de niveau 2 et 3) et écrit
 * <projet>/requirements/<output> (requirements.json → output, par défaut requirements.md). Les titres inclus sont décalés pour rester sous le titre qui les inclut :
 * <!-- include: generated/feature-sessions.md shift=0 --> pour ne pas décaler.
 * Ne pas lire le fichier produit : travailler dans les sources, puis lancer check.mjs.
 *
 * --changes [<ref>] : fait le build, puis écrit changes.md et changes.html dans <projet>/requirements/ : ce qui a
 * changé dans le cahier des charges entre une référence git et l'arbre de travail (y compris les modifications
 * pas encore dans un commit), identifiant par identifiant (RF, CA, NF, DT, RQ : ajouté, modifié, retiré, restauré, supprimé), plus
 * les sections dont le texte a changé hors identifiants. Pour la revue d'une pull request de specs, ou pour savoir
 * ce qu'il reste à développer. Comparaison avec la base commune de <ref> et de HEAD, comme une pull request
 * GitHub ; sans <ref>, la branche par défaut du dépôt (origin/HEAD, sinon origin/main, sinon main). Ces deux
 * fichiers ne se committent pas.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadConfig } from './config.mjs';
import { anchorHeadings, assembleSources, sourceFiles } from './assemble.mjs';
import { buildPage } from './page.mjs';
import { writeChanges } from './changes.mjs';

// Arguments : le dossier, puis --changes [<ref>] (ou --changes=<ref>)
const args = process.argv.slice(2);
const positional = [];
let changes = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--changes') {
    changes = { ref: null };
    if (positional.length && args[i + 1] && !args[i + 1].startsWith('-')) changes.ref = args[++i];
  } else if (args[i].startsWith('--changes=')) changes = { ref: args[i].slice('--changes='.length) || null };
  else positional.push(args[i]);
}
if (changes && !changes.ref && positional[1]) changes.ref = positional[1];
const root = positional[0] && resolve(positional[0]);
if (!root || !existsSync(join(root, 'sources'))) {
  console.error('Usage: node build.mjs <projet>/requirements [--changes [<ref>]]   (the folder must contain sources/)');
  process.exit(2);
}
const sourcesDir = join(root, 'sources');
const config = loadConfig(root);
const files = sourceFiles(sourcesDir);
const missing = [];

// Titres de niveau 2 et 3 : ancre explicite <a id> devant le texte, puis table des matières vers ces ancres
const source = assembleSources(sourcesDir, missing);
const assembled = anchorHeadings(source);
let doc = assembled.text;
const headings = assembled.headings;
const toc = headings.map((h) => `${h.level === 3 ? '  ' : ''}- [${h.text.replace(/<[^>]+>/g, '')}](#${h.id})`).join('\n');
const docWithoutToc = doc.replace(/<!--\s*toc\s*-->/, '');
doc = doc.replace(/<!--\s*toc\s*-->/, `**Sommaire**\n\n${toc}`);

// Nom du fichier produit : il devient le titre de l'artifact Markdown (requirements.json → output)
const target = join(root, config.output ?? 'requirements.md');
const before = existsSync(target) ? readFileSync(target, 'utf8') : '';
const output = `${doc.trim()}\n`;
writeFileSync(target, output);
console.log(`Built ${target}: ${Math.round(output.length / 1024)} Ko, ${files.length} source file(s), ${headings.length} heading(s) in the table of contents${before === output ? ', no change' : ''}.`);
if (missing.length) console.log(`WARNING: missing included files: ${[...new Set(missing)].join(', ')}`);

// ---------- Page HTML (lecture dans l'artifact) ----------
// Même contenu que le Markdown, converti au build : sommaire latéral, pastilles d'identifiants, diagrammes,
// copie du Markdown (complet ou par partie). Deux fichiers : <nom>.html (document complet, ouvrable en
// local, diagrammes rendus par mermaid) et publish/<nom>.html (sans enveloppe, pour l'outil Artifact, qui
// rend les diagrammes lui-même).
const product = (config.title ?? 'Produit').split('·')[0].trim();
const { page, local } = buildPage({ markdown: output, body: docWithoutToc, headings, title: `Cahier des charges ${product}`, product });
const htmlName = (config.output ?? 'requirements.md').replace(/\.md$/, '.html');
mkdirSync(join(root, 'publish'), { recursive: true });
writeFileSync(join(root, 'publish', htmlName), page);
writeFileSync(join(root, htmlName), local);
console.log(`Built ${join(root, htmlName)} (local) and publish/${htmlName} (artifact): ${Math.round(page.length / 1024)} Ko.`);
if (config.artifacts.requirements) console.log(`Publish: same file, same artifact (${config.artifacts.requirements}), with prepare-publish.mjs.`);

// ---------- Changements depuis une référence git (--changes) ----------
if (changes) {
  try {
    writeChanges({ root, sourcesDir, after: source, ref: changes.ref, product, output: config.output ?? 'requirements.md', html: htmlName });
  } catch (error) {
    console.error(`ERROR (--changes): ${error.message}`);
    process.exit(1);
  }
}
