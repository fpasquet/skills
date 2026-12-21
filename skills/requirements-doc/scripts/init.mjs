#!/usr/bin/env node
/**
 * Prépare le dossier du cahier des charges à partir d'un projet de specs (skill ui-specs).
 *
 * Usage : node init.mjs --specs <projet>/ui --out <projet>/requirements [--prototype <projet>/prototype]
 *
 * Crée, sans écraser un fichier existant :
 *   <projet>/requirements/requirements.json                 titre, chemins, liens des artifacts (specs, prototype, cahier des charges)
 *   <projet>/requirements/REQUIREMENTS.md                   mémoire du cahier des charges
 *   <projet>/requirements/sources/NN-*.md          une source par partie, avec les valeurs connues déjà remplies et des
 *                                gabarits {{…}} à rédiger (check.mjs les signale tant qu'il en reste)
 *   <projet>/requirements/sources/30-specs.md      partie fonctionnelle et UI : un chapitre par fonctionnalité des
 *                                specs, qui inclut l'extraction
 *   <projet>/requirements/sources/features/<feature>-criteres.md   critères d'acceptation de la fonctionnalité, à rédiger
 * Puis lance extract.mjs (matière des specs en Markdown, dans <projet>/requirements/sources/generated/).
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { criteriaTemplate, readSpecs } from './specs.mjs';

const args = process.argv.slice(2);
const valueOf = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : null);
const specsDir = valueOf('--specs') && resolve(valueOf('--specs'));
const outDir = valueOf('--out') && resolve(valueOf('--out'));
const prototypeDir = valueOf('--prototype') && resolve(valueOf('--prototype'));
if (!specsDir || !outDir || !existsSync(join(specsDir, 'sources', 'site.json'))) {
  console.error('Usage: node init.mjs --specs <projet>/ui --out <projet>/requirements [--prototype <projet>/prototype]   (the specs folder must contain sources/site.json)');
  process.exit(2);
}
const skillDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = JSON.parse(readFileSync(join(specsDir, 'sources', 'site.json'), 'utf8'));
const prototypeConfig = prototypeDir && existsSync(join(prototypeDir, 'src', 'prototype.json')) ? JSON.parse(readFileSync(join(prototypeDir, 'src', 'prototype.json'), 'utf8')) : null;
const product = site.title ?? 'Produit';
const date = new Date().toLocaleDateString('fr-FR');
const written = [];
const writeIfMissing = (path, content) => {
  const target = join(outDir, path);
  if (existsSync(target)) return;
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
  written.push(path);
};

// Fonctionnalités, écrans et états des specs
const specs = readSpecs(specsDir);
const features = specs.groups;
const screens = features.reduce((n, f) => n + Object.keys(f.screens).length, 0);
const states = features.reduce((n, f) => n + readdirSync(join(specsDir, 'sources', f.name)).filter((file) => /^\d+-e\d/i.test(file)).length, 0);

const links = {
  specs: site.artifact ?? '',
  prototype: prototypeConfig?.artifact ?? '',
  requirements: '',
};
writeIfMissing(
  'requirements.json',
  JSON.stringify({ title: `${product} · Cahier des charges`, output: 'requirements.md', specs: relative(outDir, specsDir), prototype: prototypeDir ? relative(outDir, prototypeDir) : null, artifacts: links }, null, 2) + '\n',
);

// Sources : gabarits du skill, valeurs connues remplies
const fill = (text) =>
  text
    .replaceAll('{{PRODUCT}}', product)
    .replaceAll('{{DATE}}', date)
    // Adresse de lecture : site statique (url) s'il est déployé, sinon artifact
    .replaceAll('{{SPECS_LINK}}', site.url ? `[site des specs](${site.url})` : links.specs ? `[artifact des specs](${links.specs})` : 'dossier `ui/` du projet')
    .replaceAll('{{PROTOTYPE_LINK}}', prototypeConfig?.url ? `[site du prototype](${prototypeConfig.url})` : links.prototype ? `[artifact du prototype](${links.prototype})` : 'aucun')
    .replaceAll('{{GROUPS}}', `${features.length} ${features.length > 1 ? 'fonctionnalités' : 'fonctionnalité'}`)
    .replaceAll('{{SCREENS}}', String(screens))
    .replaceAll('{{STATES}}', String(states));
const templates = join(skillDir, 'templates', 'sources');
for (const f of readdirSync(templates)) {
  writeIfMissing(join('sources', f), fill(readFileSync(join(templates, f), 'utf8')));
}
writeIfMissing('REQUIREMENTS.md', fill(readFileSync(join(skillDir, 'templates', 'memory.md'), 'utf8')));

// Partie fonctionnelle et UI : un chapitre par fonctionnalité
let specsPart = `## 3. Spécifications fonctionnelles et UI\n\nCette partie reprend les specs UI, fonctionnalité par fonctionnalité. Chaque écran renvoie à sa page dans les specs, où se trouvent les maquettes desktop et mobile. Les règles fonctionnelles de la fonctionnalité (**RF-…**) et les règles de chaque écran sont celles des specs. Les critères d'acceptation (**CA-…**) les traduisent en vérifications pour la recette.\n`;
features.forEach((feature, i) => {
  specsPart += `\n### 3.${i + 1} ${feature.label}\n\n<!-- include: generated/feature-${feature.name}.md -->\n\n<!-- include: features/${feature.name}-criteres.md -->\n`;
  writeIfMissing(join('sources', 'features', `${feature.name}-criteres.md`), criteriaTemplate(feature));
});
writeIfMissing(join('sources', '30-specs.md'), specsPart);

console.log(`Initialized ${outDir}${written.length ? `: ${written.join(', ')}` : ' (nothing new, all files exist)'}`);
execFileSync(process.execPath, [join(skillDir, 'scripts', 'extract.mjs'), outDir], { stdio: 'inherit' });
console.log('Next: read REQUIREMENTS.md, then follow SKILL.md (cadrage, architecture questions, writing the sources).');
