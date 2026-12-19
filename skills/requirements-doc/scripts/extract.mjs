#!/usr/bin/env node
/**
 * Extrait des specs (skill ui-specs) la matière fonctionnelle et UI du cahier des charges, en Markdown,
 * sans que le modèle ait à lire le HTML des specs.
 *
 * Usage : node extract.mjs <projet>/requirements            (lit <projet>/requirements/requirements.json → specs, artifacts.specs)
 *
 * Écrit dans <projet>/requirements/sources/generated/ (régénéré à chaque fois, ne pas modifier à la main) :
 *   inventaire.md        tous les écrans et états, par groupe (lot ou fonctionnalité), avec le lien vers les specs
 *   lot-<nom>.md         par groupe : règles fonctionnelles, puis chaque écran (états, contexte, parcours,
 *                        règles annotées, portée mobile)
 *   a-livrer.md          états qui restent à livrer (statut d'implémentation autre que « Livré »), par groupe
 *   points-ouverts.md    points ouverts de tous les groupes (question, recommandé, à trancher par, écrans)
 *   identite.md          tokens de l'identité visuelle (couleurs, polices, formes) depuis tokens.css
 * Affiche la taille de chaque fichier : c'est ce que liront le modèle et les rédacteurs, à la place du HTML.
 *
 * Une règle marquée data-rf="CONN-03" dans les specs (regroupement d'écrans ; en MDX, « - `CONN-03` … ») garde cet
 * identifiant (RF-CONN-03).
 * Une source MDX (état d'écran NNN-<id>.mdx et ses maquettes dans <id>/, en-tête, règles, points ouverts, journal) est
 * rendue comme par le build des specs (mdx.mjs), puis lue comme une source HTML : l'extraction ne dépend pas du format.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { configPath, loadConfig, specsDirOf } from './config.mjs';
import { loadFrames, MdxError, parseMdx, renderMdx } from './mdx.mjs';
import { readSpecs, ruleIds, stateCode, STATUS_LABELS } from './specs.mjs';

const root = process.argv[2] && resolve(process.argv[2]);
if (!root || !configPath(root)) {
  console.error('Usage: node extract.mjs <projet>/requirements   (the folder must contain requirements.json)');
  process.exit(2);
}
const config = loadConfig(root);
const specsDir = specsDirOf(root, config);
const sourcesDir = join(specsDir, 'sources');
if (!existsSync(join(sourcesDir, 'site.json'))) {
  console.error(`specs sources not found: ${join(sourcesDir, 'site.json')} (set "specs" in requirements.json)`);
  process.exit(1);
}
const specs = readSpecs(specsDir);
const { site, words } = specs;
// Lien vers les specs : page de l'écran sur le site statique (site.json → url), sinon l'artifact
const specsUrl = config.artifacts?.specs || site.artifact || '';
const siteUrl = site.url ? site.url.replace(/\/?$/, '/') : '';
const outDir = join(root, 'sources', 'generated');
mkdirSync(outDir, { recursive: true });

// ---------- HTML → Markdown (texte des specs : gras, liens internes, identifiants) ----------
const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
function md(html) {
  return decode(
    html
      .replace(/<script[\s\S]*?<\/script>|<template[\s\S]*?<\/template>/gi, '')
      .replace(/<(b|strong)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, t) => `**${t.trim()}**`)
      .replace(/<span\b[^>]*font-mono[^>]*>([\s\S]*?)<\/span>/gi, (_, t) => '`' + t.replace(/<[^>]+>/g, '') + '`')
      // Renvoi vers un état d'écran : ancre du cahier des charges
      .replace(/<a\b[^>]*href="[^"]*#(e\d+[a-z]?)"[^>]*>([\s\S]*?)<\/a>/gi, (_, id, t) => `[${t.replace(/<[^>]+>/g, '').trim()}](#${id.toLowerCase()})`)
      .replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, '$1')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\*\*\s*\*\*/g, '')
    .replace(/\s+/g, ' ')
    // Trois accents graves dans le texte des specs ouvriraient un bloc de code dans le Markdown : échappés
    .replace(/`{3,}/g, (run) => '\\`'.repeat(run.length))
    .trim();
}
// e13a → E13a (écran en capitales, état en minuscule, comme dans les specs)
const label = (id) => id.replace(/^e/i, 'E');
const items = (html) => [...html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => md(m[1].replace(/^\s*<b\b[^>]*>\d+<\/b>/, '')));
// Règles : texte et identifiant posé dans les specs (data-rf), s'il y en a un
const ruleItems = (html) => [...html.matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/gi)].map((m) => ({ mark: m[1].match(/\bdata-rf="([^"]+)"/)?.[1] ?? null, text: md(m[2].replace(/^\s*<b\b[^>]*>\d+<\/b>/, '')) }));

// Source MDX (état d'écran, en-tête, section d'index) : le HTML qu'en tire le build des specs (skill ui-specs)
function fromMdx(lotDir, lotName, file) {
  const where = `${lotName}/${file}`;
  try {
    const doc = parseMdx(readFileSync(join(lotDir, file), 'utf8'), where);
    return renderMdx(doc, loadFrames(doc, lotDir, where));
  } catch (e) {
    if (!(e instanceof MdxError)) throw e;
    console.error(`${e.message} (fix the specs source, then extract again)`);
    process.exit(1);
  }
}

// ---------- Lots ----------
const lots = [];
const openPoints = [];
for (const name of site.lots ?? []) {
  const lotDir = join(sourcesDir, name);
  if (!existsSync(join(lotDir, 'lot.json'))) continue;
  const lot = JSON.parse(readFileSync(join(lotDir, 'lot.json'), 'utf8'));
  const files = readdirSync(lotDir).filter((f) => /^\d+-.*\.(?:html|mdx)$/.test(f)).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  const rules = [];
  const states = [];
  for (const f of files) {
    const html = f.endsWith('.mdx') ? fromMdx(lotDir, name, f) : readFileSync(join(lotDir, f), 'utf8');
    if (/^\d+-regles/.test(f)) {
      rules.push(...ruleItems(html));
      continue;
    }
    if (/^\d+-ouverts/.test(f)) {
      // Colonnes lues par leur en-tête (Question, Recommandé, À trancher par, Écrans ; une colonne « # » est ignorée).
      // Sans en-tête : Question, À trancher par, Écrans, dans cet ordre.
      const head = [...(html.match(/<thead\b[\s\S]*?<\/thead>/i)?.[0] ?? '').matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map((m) => md(m[1]).toLowerCase());
      const col = (re) => head.findIndex((h) => re.test(h));
      const recommended = col(/recommand/);
      const at = (re, fallback) => (col(re) >= 0 ? col(re) : fallback);
      const index = { question: at(/question/, 0), owner: at(/trancher|qui/, recommended >= 0 ? 2 : 1), screens: at(/écran/, recommended >= 0 ? 3 : 2) };
      const body = html.match(/<tbody\b[\s\S]*?<\/tbody>/i)?.[0] ?? html;
      for (const tr of body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const cells = [...tr[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => md(m[1]));
        if (!cells.length) continue;
        openPoints.push({
          lot: lot.label ?? name,
          question: cells[index.question] ?? '',
          recommended: recommended >= 0 ? cells[recommended] ?? '' : '',
          owner: cells[index.owner] ?? '',
          screens: cells[index.screens] ?? '',
        });
      }
      continue;
    }
    const id = html.match(/^\s*<section\b[^>]*\bid="(e\d+[a-z-]*)"/i)?.[1];
    if (!id) continue;
    const h2 = html.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1] ?? '';
    const title = md(h2.replace(/<span\b[^>]*font-mono[^>]*>[\s\S]*?<\/span>/i, '').replace(/<span\b[^>]*rounded[^>]*>(Nouveau|Modifié|Nouveau badge)[^<]*<\/span>/gi, ''));
    const afterH2 = html.slice(html.indexOf('</h2>') + 5);
    const intro = afterH2.match(/^\s*<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1];
    const path = html.match(/<p\b[^>]*>(\s*<span><b[^>]*>Depuis[\s\S]*?)<\/p>/i)?.[1];
    const from = path?.match(/<b[^>]*>Depuis<\/b>([\s\S]*?)<\/span>/i)?.[1];
    const next = path?.match(/<b[^>]*>Ensuite<\/b>([\s\S]*?)<\/span>/i)?.[1];
    // Annotations : la dernière liste numérotée de la section (après les maquettes)
    const ols = [...html.matchAll(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi)];
    const notes = ols.length ? items(ols[ols.length - 1][1]) : [];
    const mobile = html.match(/<p\b[^>]*>\s*<b[^>]*>Mobile<\/b>([\s\S]*?)<\/p>/i)?.[1];
    states.push({ id: id.toLowerCase(), screen: id.match(/^e\d+/i)[0].toLowerCase(), title, intro: intro && md(intro), from: from && md(from), next: next && md(next), notes, mobile: mobile && md(mobile).replace(/^[\s:]+/, '').replace(/^\(([^)]*)\)\s*:\s*/, '$1. ') });
  }
  lots.push({ name, label: lot.label ?? name, screens: lot.screens ?? {}, status: lot.status ?? {}, rules, states });
}

// ---------- Écriture ----------
const written = [];
const write = (file, content) => {
  writeFileSync(join(outDir, file), content);
  written.push(`${file} (${Math.round(content.length / 1024)} Ko)`);
};
const header = (what) => `<!-- Généré par extract.mjs depuis les specs (${what}) : ne pas modifier, relancer l'extraction. -->\n\n`;
const specsLink = (lot, screen) => (siteUrl ? `[specs](${siteUrl}${lot}/${screen}.html) · \`${lot}/${screen}.html\`` : specsUrl ? `[specs](${specsUrl}) · \`${lot}/${screen}.html\`` : `\`${lot}/${screen}.html\``);

// Inventaire
// Statut d'implémentation des écrans (specs : site.json → implementation, lot.json → status)
const { tracking } = specs;
const statusOf = (lot, screen) => {
  const raw = lot.status[screen] ?? 'todo';
  const code = typeof raw === 'string' ? raw : raw.status;
  const note = typeof raw === 'object' && raw.note ? ` (${raw.note})` : '';
  return `${STATUS_LABELS[code] ?? code}${note}`;
};
let inv = header('inventaire');
inv += tracking ? `| ${words.column} | Écran | Titre | États | Implémentation | Specs |\n|---|---|---|---|---|---|\n` : `| ${words.column} | Écran | Titre | États | Specs |\n|---|---|---|---|---|\n`;
for (const lot of lots) {
  const byScreen = new Map();
  for (const s of lot.states) {
    if (!byScreen.has(s.screen)) byScreen.set(s.screen, []);
    byScreen.get(s.screen).push(s);
  }
  for (const [screen, list] of byScreen) {
    inv += `| ${lot.label} | ${label(screen)} | ${lot.screens[screen] ?? list[0].title} | ${list.map((s) => `[${label(s.id)}](#${s.id})`).join(', ')} |${tracking ? ` ${statusOf(lot, screen)} |` : ''} ${specsLink(lot.name, screen)} |\n`;
  }
}
write('inventaire.md', inv);

// Un fichier par lot. Les RF portent le numéro de la règle dans les specs : une règle ne change jamais
// de numéro (une nouvelle règle va à la fin, une règle supprimée reste « retirée »), car le code et les
// tests citent ces identifiants (trace.mjs)
for (const lot of lots) {
  let out = header(lot.name);
  if (lot.rules.length) {
    const ids = ruleIds(lot.rules.map((r) => r.mark), lot.name);
    out += `#### Règles fonctionnelles ${words.of}\n\n${lot.rules.map((r, i) => `- **${ids[i]}** · ${r.text}`).join('\n')}\n\n`;
  }
  let currentScreen = null;
  for (const s of lot.states) {
    if (s.screen !== currentScreen) {
      currentScreen = s.screen;
      // Ancre de l'écran entier (renvois « E9 ») quand aucun état ne porte déjà cet identifiant
      const screenAnchor = lot.states.some((x) => x.id === s.screen) ? '' : `<a id="${s.screen}"></a>`;
      out += `#### ${screenAnchor}${label(s.screen)} · ${lot.screens[s.screen] ?? s.title}\n\n${specsLink(lot.name, s.screen)}${tracking ? ` · implémentation : **${statusOf(lot, s.screen)}**` : ''}\n\n`;
    }
    out += `##### <a id="${s.id}"></a>${label(s.id)} · ${s.title}\n\n`;
    if (s.intro) out += `${s.intro}\n\n`;
    if (s.from || s.next) out += [s.from && `- **Depuis** ${s.from}`, s.next && `- **Ensuite** ${s.next}`].filter(Boolean).join('\n') + '\n\n';
    if (s.notes.length) out += `Règles de l'écran :\n\n${s.notes.map((n, i) => `${i + 1}. ${n}`).join('\n')}\n\n`;
    if (s.mobile) out += `**Mobile** : ${s.mobile}\n\n`;
  }
  write(`lot-${lot.name}.md`, out);
}

// États à livrer : statut d'implémentation autre que « Livré » (partie 9 d'un produit découpé par fonctionnalités)
let todo = header('états à livrer');
const pending = lots.flatMap((lot) => {
  const group = specs.groups.find((g) => g.name === lot.name) ?? { status: lot.status };
  return lot.states.map((s) => ({ lot, s, code: tracking ? stateCode(group, s.id, s.screen) : 'todo' })).filter((x) => x.code !== 'done');
});
if (!tracking) todo += `_Implémentation non suivie dans les specs (site.json → implementation) : tous les états comptent comme à livrer._\n\n`;
todo += pending.length
  ? `| ${words.column} | État | Titre | Statut |\n|---|---|---|---|\n${pending.map(({ lot, s, code }) => `| ${lot.label} | [${label(s.id)}](#${s.id}) | ${s.title} | ${STATUS_LABELS[code] ?? code} |`).join('\n')}\n`
  : 'Aucun état à livrer : tous les écrans des specs sont livrés.\n';
write('a-livrer.md', todo);

// Points ouverts
let open = header('points ouverts');
const cell = (text) => (text || '—').replace(/\|/g, '\\|');
open += `| ${words.column} | Question | Recommandé | À trancher par | Écrans |\n|---|---|---|---|---|\n`;
open += openPoints.map((p) => `| ${p.lot} | ${cell(p.question)} | ${cell(p.recommended)} | ${cell(p.owner)} | ${cell(p.screens)} |`).join('\n') + '\n';
write('points-ouverts.md', open);

// Identité visuelle (tokens)
const tokens = existsSync(join(specsDir, 'tokens.css')) ? readFileSync(join(specsDir, 'tokens.css'), 'utf8') : '';
const theme = tokens.match(/@theme\s*\{[\s\S]*?\n\}/)?.[0] ?? '';
// Seul le commentaire qui suit la déclaration sur sa ligne la décrit : celui de la ligne suivante est un titre de
// section. Un commentaire sur plusieurs lignes tient dans une seule cellule.
const rows = [...theme.matchAll(/--([\w-]+)\s*:\s*([^;]+);[ \t]*(?:\/\*([\s\S]*?)\*\/)?/g)].map(
  (m) => `| \`${m[1]}\` | \`${m[2].trim()}\` | ${(m[3] ?? '').replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|')} |`,
);
write('identite.md', header('tokens.css') + (rows.length ? `| Token | Valeur | Usage |\n|---|---|---|\n${rows.join('\n')}\n` : '_Aucun tokens.css trouvé._\n'));

console.log(`Extracted ${lots.length} ${specs.grouping === 'features' ? 'feature' : 'lot'}(s), ${lots.reduce((n, l) => n + l.states.length, 0)} screen state(s) (${pending.length} to deliver), ${openPoints.length} open point(s) into ${outDir}:`);
written.forEach((w) => console.log(`  - ${w}`));
