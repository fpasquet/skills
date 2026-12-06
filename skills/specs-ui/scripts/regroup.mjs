#!/usr/bin/env node
/**
 * Regroupe les écrans d'un projet de specs dans de nouveaux groupes, en général pour passer d'un découpage par lots
 * (produit à construire) à un découpage par fonctionnalités (produit livré). Les identifiants des écrans et de leurs
 * états, les ancres et les identifiants des règles (RF du cahier des charges) ne changent pas.
 *
 * Usage : node regroup.mjs <projet>/ui --plan          écrit <projet>/ui/regroup.json (un groupe par lot actuel), à éditer,
 *                                                       et liste les règles de chaque lot avec leur identifiant
 *         node regroup.mjs <projet>/ui --dry-run       dit ce que ferait le plan, sans rien écrire
 *         node regroup.mjs <projet>/ui                 applique le plan
 *
 * regroup.json : {
 *   "grouping": "features",                      découpage cible : « features » (défaut) ou « lots »
 *   "groups": [{ "name": "conversation",         dossier du groupe ([a-z0-9-]), dans l'ordre du site
 *                "label": "Conversation",        libellé affiché
 *                "screens": ["e1", "e2", "e7"],   écrans du groupe, dans l'ordre ; chaque écran dans un seul groupe
 *                "intro": "…" }],                (facultatif) introduction de la page du groupe
 *   "rules": {                                   (facultatif) où vont les règles d'un ancien lot :
 *     "connexion": "compte",                       toutes dans ce groupe (il devient l'héritier du lot) ;
 *     "points": { "saisons": ["POIN-01"] }         ou celles-ci dans ce groupe, les autres à l'héritier
 *   },
 *   "open": { "acces": "compte" }                (facultatif) tous les points ouverts d'un lot dans ce groupe, sans
 *                                                 les répartir par écran (points communs à plusieurs groupes)
 * }
 *
 * Chaque ancien lot a un héritier : le groupe qui reçoit le plus de ses écrans (ou celui que désigne "rules"). Il
 * reçoit ses règles (hors celles que le plan envoie ailleurs), ses sections propres (écarts, annexes…), le texte libre
 * de ses points ouverts et ses points ouverts sans écran. Ailleurs :
 *   - écrans : leurs fichiers suivent l'écran, renumérotés dans l'ordre du groupe ;
 *   - règles : chaque <li> garde son identifiant d'origine dans data-rf="CONN-03" (lu par extract.mjs du skill
 *     requirements-doc) ; les règles de plusieurs lots se fusionnent dans la liste du premier ;
 *   - renvois « règle 4 », « règles 7 et 8 », « règles 9–13 » des fichiers d'un lot : réécrits au rang de la règle dans
 *     son groupe, suivis de « de « Groupe » » si elle est partie ailleurs ; un renvoi qui nomme un lot (« règle 14 du
 *     lot 1 ») et un renvoi vers plusieurs groupes sont signalés, à reprendre à la main. Le journal n'est pas réécrit ;
 *   - points ouverts : une entrée (ligne de tableau, élément de liste, bloc <div>) va au groupe des écrans qu'elle cite
 *     s'ils sont tous dans le même ; sinon, ou sans écran, à l'héritier de son lot. Les points d'un lot répartis entre
 *     plusieurs groupes sont signalés : "open" les garde ensemble ;
 *   - journal : chaque groupe reprend les entrées de ses lots d'origine, plus une entrée « Maintenance » datée ;
 *   - identité, <template> (propres aux lots) et style.css : repris des lots d'origine ;
 *   - lot.json : libellé, titre, polices, écrans et statuts (écran et états) ;
 *   - liens : « ancien.html#e12 » devient « #e12 », « ancien.html#ouverts » vise l'héritier ; dans sources/shared/
 *     et dans site.json (« ancien/index.html », « ancien/e3.html ») aussi.
 * Un lot sans écran que le plan ne cite pas reste tel quel. site.json reçoit le nouvel ordre et "grouping".
 * Le projet doit être commité avant : les dossiers des anciens lots sont remplacés.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, rmSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const root = args[0] && !args[0].startsWith('--') && resolve(args[0]);
if (!root || !existsSync(join(root, 'sources', 'site.json'))) {
  console.error('Usage: node regroup.mjs <projet>/ui [--plan | --dry-run]   (the folder must contain sources/site.json)');
  process.exit(2);
}
const sourcesDir = join(root, 'sources');
const planFile = join(root, 'regroup.json');
const read = (path) => readFileSync(path, 'utf8');
const site = JSON.parse(read(join(sourcesDir, 'site.json')));
const product = site.title ?? 'Produit';
const screenOf = (id) => id.match(/^e\d+/i)?.[0].toLowerCase() ?? null;
const prefixOf = (file) => parseInt(file, 10);
const textOf = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- Outils HTML ----------
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
// Élément complet à partir de sa balise ouvrante, en comptant les éléments imbriqués du même nom
function outerElement(html, start) {
  const tag = html.slice(start).match(/^<(\w+)/)[1];
  if (VOID.has(tag.toLowerCase())) return html.slice(start, html.indexOf('>', start) + 1);
  const re = new RegExp(`<${tag}\\b|</${tag}>`, 'gi');
  re.lastIndex = start;
  let depth = 0;
  for (let m; (m = re.exec(html)); ) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return html.slice(start, m.index + m[0].length);
  }
  return html.slice(start);
}
// Enfants directs <tag> du premier élément <container> : [début du contenu, fin du contenu, enfants]
function childrenOf(html, container, tag) {
  const open = html.search(new RegExp(`<${container}\\b`, 'i'));
  if (open < 0) return null;
  const whole = outerElement(html, open);
  const innerStart = open + whole.indexOf('>') + 1;
  const innerEnd = open + whole.lastIndexOf('<');
  const items = [];
  const re = new RegExp(`<${tag}\\b`, 'gi');
  re.lastIndex = innerStart;
  for (let m; (m = re.exec(html)) && m.index < innerEnd; ) {
    const el = outerElement(html, m.index);
    items.push(el);
    re.lastIndex = m.index + el.length;
  }
  return { innerStart, innerEnd, items };
}
const replaceInner = (html, found, inner) => `${html.slice(0, found.innerStart)}${inner}${html.slice(found.innerEnd)}`;
// Remplace les enfants d'une liste par d'autres, avec les espaces de la liste d'origine (indentation, séparateur)
function innerWith(html, found, items) {
  const first = found.items.length ? html.indexOf(found.items[0], found.innerStart) : -1;
  const lead = first >= 0 ? html.slice(found.innerStart, first) : '\n    ';
  const lastEnd = found.items.length ? html.lastIndexOf(found.items.at(-1), found.innerEnd) + found.items.at(-1).length : found.innerStart;
  const trail = found.items.length ? html.slice(lastEnd, found.innerEnd) : '\n  ';
  const gap = found.items.length > 1 ? html.slice(first + found.items[0].length, html.indexOf(found.items[1], first + found.items[0].length)) : lead;
  return `${lead}${items.join(gap)}${trail}`;
}
const replaceItems = (html, found, items) => replaceInner(html, found, innerWith(html, found, items));
// Éléments enfants directs entre deux positions, sans le texte ni les commentaires
function elementsBetween(html, start, end) {
  const items = [];
  for (let i = start; i < end; ) {
    const lt = html.indexOf('<', i);
    if (lt < 0 || lt >= end) break;
    if (html.startsWith('<!--', lt)) {
      i = html.indexOf('-->', lt) + 3;
      continue;
    }
    if (html[lt + 1] === '/' || !/\w/.test(html[lt + 1])) {
      i = lt + 1;
      continue;
    }
    const el = outerElement(html, lt);
    items.push({ tag: el.match(/^<(\w+)/)[1].toLowerCase(), html: el });
    i = lt + el.length;
  }
  return items;
}

// Identifiants des règles, comme extract.mjs du skill requirements-doc : une règle marquée data-rf garde le sien ;
// les autres sont numérotées dans l'ordre avec le préfixe du lot, en sautant les numéros déjà pris
const LI = /<li\b([^>]*)>([\s\S]*?)<\/li>/gi;
function tagRules(html, lotName) {
  const prefix = lotName.toUpperCase().slice(0, 4);
  const items = [...html.matchAll(LI)];
  const taken = new Set(items.map((m) => m[1].match(/\bdata-rf="([^"]+)"/)?.[1]).filter(Boolean));
  let n = 0;
  const next = () => {
    let id;
    do id = `${prefix}-${String(++n).padStart(2, '0')}`;
    while (taken.has(id));
    return id;
  };
  return html.replace(LI, (li, attrs) => (/\bdata-rf=/.test(attrs) ? li : li.replace(/^<li\b/i, `<li data-rf="${next()}"`)));
}
const kindOf = (file) => {
  const rest = file.replace(/^\d+-/, '');
  if (/^e\d+/i.test(rest)) return 'screen';
  return ['header', 'regles', 'ouverts', 'journal', 'identite'].find((k) => rest.startsWith(k)) ?? 'other';
};

// ---------- Anciens lots ----------
const oldLots = (site.lots ?? [])
  .filter((name) => existsSync(join(sourcesDir, name, 'lot.json')))
  .map((name) => {
    const dir = join(sourcesDir, name);
    const json = JSON.parse(read(join(dir, 'lot.json')));
    const files = readdirSync(dir).filter((f) => /^\d+-.*\.html$/.test(f)).sort((a, b) => prefixOf(a) - prefixOf(b));
    const screenFiles = files.filter((f) => /^\d+-e\d+/i.test(f));
    const screens = [...new Set([...Object.keys(json.screens ?? {}).map((s) => s.toLowerCase()), ...screenFiles.map((f) => screenOf(f.replace(/^\d+-/, '')))])];
    return { name, dir, json, files, screenFiles, screens, label: json.label ?? name };
  });
const lotByName = new Map(oldLots.map((l) => [l.name, l]));
const ownerOf = new Map(oldLots.flatMap((l) => l.screens.map((s) => [s, l])));
const fileOf = (lot, kind) => lot.files.find((f) => kindOf(f) === kind);

// Règles de chaque lot, identifiées : le fichier marqué, sa liste et ses règles dans l'ordre (le rang d'une règle est
// le numéro qu'un renvoi « règle 4 » lui donne)
const rulesOf = new Map();
for (const lot of oldLots) {
  const file = fileOf(lot, 'regles');
  if (!file) continue;
  const html = tagRules(read(join(lot.dir, file)), lot.name);
  const list = childrenOf(html, 'ol', 'li') ?? childrenOf(html, 'ul', 'li');
  if (!list) continue;
  rulesOf.set(lot, { html, list, items: list.items.map((li) => ({ id: li.match(/\bdata-rf="([^"]+)"/)?.[1], html: li })) });
}

// ---------- --plan : un groupe par lot actuel, à éditer ----------
if (args.includes('--plan')) {
  if (existsSync(planFile) && !args.includes('--force')) {
    console.error(`${planFile} already exists (use --force to overwrite).`);
    process.exit(1);
  }
  const plan = {
    grouping: 'features',
    groups: oldLots.map((l) => ({ name: l.name, label: l.label.replace(/^Lot\s+\d+\s*·\s*/i, ''), screens: l.screens })),
  };
  writeFileSync(planFile, JSON.stringify(plan, null, 2) + '\n');
  console.log(`Wrote ${planFile}: ${plan.groups.length} groups (one per current lot), ${ownerOf.size} screens.`);
  console.log('Edit the groups (name, label, screens), then run regroup.mjs --dry-run, then regroup.mjs.');
  if (rulesOf.size) {
    console.log('A lot split between groups gives its rules to its heir; to send some elsewhere: "rules": { "<lot>": { "<group>": ["<id>", …] } }.');
    for (const [lot, rules] of rulesOf) {
      console.log(`  ${lot.name}:`);
      rules.items.forEach((r, i) => console.log(`    ${r.id} (règle ${i + 1}) ${textOf(r.html).slice(0, 90)}`));
    }
  }
  process.exit(0);
}

// ---------- Plan ----------
if (!existsSync(planFile)) {
  console.error(`${planFile} not found: run regroup.mjs <projet>/ui --plan first, then edit it.`);
  process.exit(1);
}
const plan = JSON.parse(read(planFile));
const grouping = plan.grouping ?? 'features';
const errors = [];
const warnings = [];
if (!['features', 'lots'].includes(grouping)) errors.push(`grouping must be "features" or "lots", not "${grouping}"`);
const groups = (plan.groups ?? []).map((g) => ({ ...g, screens: (g.screens ?? []).map((s) => s.toLowerCase()) }));
const seenNames = new Set();
for (const g of groups) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(g.name ?? '') || g.name === 'shared') errors.push(`invalid group name "${g.name}" ([a-z0-9-], not "shared")`);
  if (seenNames.has(g.name)) errors.push(`group "${g.name}" listed twice`);
  seenNames.add(g.name);
  if (!g.label) errors.push(`group "${g.name}" has no label`);
}
const groupOfScreen = new Map();
for (const g of groups) {
  for (const s of g.screens) {
    if (!ownerOf.has(s)) errors.push(`group "${g.name}": unknown screen ${s}`);
    else if (groupOfScreen.has(s)) errors.push(`screen ${s} is in "${groupOfScreen.get(s).name}" and "${g.name}"`);
    groupOfScreen.set(s, g);
  }
}
const unassigned = [...ownerOf.keys()].filter((s) => !groupOfScreen.has(s));
if (unassigned.length) errors.push(`screens in no group: ${unassigned.join(', ')}`);
const groupByName = new Map(groups.map((g) => [g.name, g]));
// "rules" → lot → groupe (tout le lot), ou → { groupe: [identifiants] } (ces règles-là)
const ruleTarget = new Map(); // `${lot}/${id}` → groupe
const wholeRulesTarget = new Map(); // lot → groupe
for (const [lotName, target] of Object.entries(plan.rules ?? {})) {
  const lot = lotByName.get(lotName);
  if (!lot) {
    errors.push(`rules: unknown lot "${lotName}"`);
    continue;
  }
  if (typeof target === 'string') {
    if (!groupByName.has(target)) errors.push(`rules: unknown group "${target}"`);
    else wholeRulesTarget.set(lot, groupByName.get(target));
    continue;
  }
  if (!target || typeof target !== 'object' || Array.isArray(target)) {
    errors.push(`rules: "${lotName}" must name a group, or map groups to rule identifiers`);
    continue;
  }
  const ids = new Set((rulesOf.get(lot)?.items ?? []).map((r) => r.id));
  for (const [groupName, list] of Object.entries(target)) {
    if (!groupByName.has(groupName)) errors.push(`rules: unknown group "${groupName}"`);
    if (!Array.isArray(list)) {
      errors.push(`rules: "${lotName}" → "${groupName}" must be a list of rule identifiers`);
      continue;
    }
    for (const id of list) {
      if (!ids.has(id)) errors.push(`rules: "${lotName}" has no rule ${id} (regroup.mjs --plan lists them)`);
      else if (ruleTarget.has(`${lotName}/${id}`)) errors.push(`rules: ${id} is sent to two groups`);
      else ruleTarget.set(`${lotName}/${id}`, groupByName.get(groupName));
    }
  }
}
// "open" → lot → groupe qui reçoit tous ses points ouverts
const openTarget = new Map();
for (const [lotName, target] of Object.entries(plan.open ?? {})) {
  if (!lotByName.has(lotName)) errors.push(`open: unknown lot "${lotName}"`);
  else if (!groupByName.has(target)) errors.push(`open: unknown group "${target}"`);
  else openTarget.set(lotByName.get(lotName), groupByName.get(target));
}
if (errors.length) {
  console.error(`regroup.json is not valid:\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}

// Héritier d'un ancien lot : groupe désigné par "rules" pour tout le lot, sinon celui qui reçoit le plus de ses écrans,
// sinon le groupe du même nom. Un lot sans héritier (sans écran, absent du plan) reste tel quel.
const heirOf = new Map();
const kept = [];
for (const lot of oldLots) {
  const counts = new Map();
  for (const s of lot.screens) counts.set(groupOfScreen.get(s), (counts.get(groupOfScreen.get(s)) ?? 0) + 1);
  const best = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  const heir = wholeRulesTarget.get(lot) ?? best ?? groupByName.get(lot.name);
  if (heir) heirOf.set(lot.name, heir);
  else kept.push(lot);
}
const keptClash = kept.filter((l) => groupByName.has(l.name));
if (keptClash.length) errors.push(`lots kept as is clash with a group name: ${keptClash.map((l) => l.name).join(', ')}`);
if (errors.length) {
  console.error(`regroup.json is not valid:\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}

// Groupe et nouveau rang de chaque règle : `${lot}/${ancien rang}` → { group, rank, id }
const groupOfRule = (lot, id) => ruleTarget.get(`${lot.name}/${id}`) ?? heirOf.get(lot.name);
const rulesOfGroup = new Map(groups.map((g) => [g, []]));
const newRule = new Map();
for (const [lot, rules] of rulesOf) {
  if (!heirOf.has(lot.name)) continue;
  rules.items.forEach((r, i) => {
    const g = groupOfRule(lot, r.id);
    rulesOfGroup.get(g).push({ lot, ...r });
    newRule.set(`${lot.name}/${i + 1}`, { group: g, rank: rulesOfGroup.get(g).length, id: r.id });
  });
}

// ---------- Réécritures ----------
// Liens des sources vers une page d'un ancien lot
const oldNames = new Set(oldLots.map((l) => l.name));
const targetOf = (lotName) => heirOf.get(lotName)?.name ?? lotName;
function rewriteLinks(html) {
  return html.replace(/href="([\w-]+)\.html(#[\w-]+)?"/g, (link, file, anchor) => {
    if (!oldNames.has(file)) return link;
    const screen = anchor && screenOf(anchor.slice(1));
    if (screen && groupOfScreen.has(screen)) return `href="${anchor}"`; // ancres d'écran : uniques dans tout le site
    return `href="${targetOf(file)}.html${anchor ?? ''}"`;
  });
}
// Liens écrits sous leur forme construite (site.json → intro) : « ancien/index.html », « ancien/e3.html »
function rewriteBuiltLinks(text) {
  return text.replace(/\b([\w-]+)\/(index|e\d+)\.html/g, (link, dir, page) => {
    if (!oldNames.has(dir)) return link;
    if (page === 'index') return `${targetOf(dir)}/index.html`;
    return `${groupOfScreen.get(page)?.name ?? targetOf(dir)}/${page}.html`;
  });
}

// Renvois aux règles par leur rang : « règle 4 », « règles 7 et 8 », « règles 9–13 », « règles 2, 5 et 6 ». Un renvoi
// qui nomme un lot (« règle 14 du lot 1 », « règle 14, lot Accès ») vise un autre lot : il est signalé, pas réécrit.
// Les nombres se lisent d'un bloc (capture dans une anticipation, puis référence) : « règles 7 et 8 du lot » ne doit
// pas se réduire à « règles 7 » pour échapper au refus d'un renvoi qualifié.
const RULE_REF = /\b(r[èe]gles?)(\s+)(?=(\d+(?:\s*(?:,|et|à|–|—|-)\s*\d+)*))\3(?!\s*(?:,\s*lot\b|du lot\b|des lots\b|de la fonctionnalité\b|de\s+(?:«|[A-ZÀ-Ý])))/g;
const QUALIFIED_REF = /\br[èe]gles?\s+\d+(?:\s*(?:,|et|à|–|-)\s*\d+)*(?:,\s*lot\b|\s+du lot\b|\s+des lots\b)[^.;)<]{0,40}/gi;
// Renvoi qui nomme son lot, réécrit quand le lot se retrouve : « règle 16 du lot 1 » (lot numéroté, retrouvé par son
// libellé « Lot 1 · … ») ou « règle 4 du lot » (le lot du fichier). « du lot Accès » ou « du lot « Accès » » restent
// signalés.
const LOT_REF = /\b(r[èe]gles?)(\s+)(\d+(?:\s*(?:,|et|à|–|—|-)\s*\d+)*)\s+du lot(?:\s+(\d+)\b|(?![ \t]+(?:«|[A-ZÀ-Ý])))/g;
const lotByNumber = new Map(oldLots.flatMap((l) => {
  const number = l.label.match(/^Lot\s+(\d+)\b/i)?.[1];
  return number ? [[number, l]] : [];
}));
const refsRewritten = new Map(); // groupe → nombre
function ranksOf(expression) {
  const parts = expression.split(/\s*(,|et|à|–|—|-)\s*/);
  const ranks = [];
  let range = null;
  for (let i = 0; i < parts.length; i += 2) {
    const n = Number(parts[i]);
    const sep = parts[i - 1];
    if (sep && /^(à|–|—|-)$/.test(sep)) {
      range = sep;
      for (let k = ranks.at(-1) + 1; k <= n; k++) ranks.push(k);
    } else ranks.push(n);
  }
  return { ranks, range };
}
function listOf(numbers, range) {
  const consecutive = numbers.length > 2 && numbers.every((n, i) => i === 0 || n === numbers[i - 1] + 1);
  if (range && consecutive) return `${numbers[0]}${range === '-' ? '–' : range}${numbers.at(-1)}`;
  return numbers.length === 1 ? `${numbers[0]}` : `${numbers.slice(0, -1).join(', ')} et ${numbers.at(-1)}`;
}
// Renvoi aux règles de rangs `expression` du lot `lot`, lu depuis le groupe g (null : sources partagées) : le texte
// réécrit, null si un rang est inconnu, ou les groupes visés s'ils sont plusieurs
function translateRuleRef(word, space, expression, lot, g) {
  const { ranks, range } = ranksOf(expression);
  const targets = ranks.map((r) => newRule.get(`${lot.name}/${r}`));
  if (targets.some((t) => !t)) return null;
  const targetGroups = [...new Set(targets.map((t) => t.group))];
  if (targetGroups.length > 1) return { groups: targetGroups };
  const numbers = targets.map((t) => t.rank);
  const elsewhere = targetGroups[0] !== g;
  const capital = word[0] === 'R' ? 'R' : 'r';
  const owner = grouping === 'features' ? 'de la fonctionnalité' : 'du lot';
  const text = `${capital}${numbers.length > 1 ? 'ègles' : 'ègle'}${space}${listOf(numbers, range)}${elsewhere ? ` ${owner} « ${targetGroups[0].label} »` : ''}`;
  return { text, same: !elsewhere && numbers.join() === ranks.join() };
}
const manyGroups = (where, ref, groups) => `${where}: « ${textOf(ref)} » cites rules now in ${groups.map((t) => `"${t.name}"`).join(' and ')}, rewrite it by hand`;
// Renvois qui nomment leur lot (LOT_REF), après ceux qui ne le nomment pas : un renvoi réécrit n'est pas relu
function rewriteLotRefs(html, lot, g, where) {
  html = html.replace(LOT_REF, (ref, word, space, expression, number) => {
    const target = number ? lotByNumber.get(number) : lot;
    const t = target && rulesOf.has(target) && heirOf.has(target.name) ? translateRuleRef(word, space, expression, target, g) : null;
    if (!t || t.groups) return ref; // signalé ci-dessous
    refsRewritten.set(g, (refsRewritten.get(g) ?? 0) + 1);
    return t.text;
  });
  for (const m of html.matchAll(QUALIFIED_REF)) warnings.push(`${where}: « ${textOf(m[0])} » cites a rule of a lot, rewrite it by hand`);
  return html;
}
function rewriteRuleRefs(html, lot, g, where) {
  if (rulesOf.has(lot)) {
    html = html.replace(RULE_REF, (ref, word, space, expression) => {
      const t = translateRuleRef(word, space, expression, lot, g);
      if (!t) return ref; // rang inconnu : ce n'est sans doute pas un renvoi
      if (t.groups) {
        warnings.push(manyGroups(where, ref, t.groups));
        return ref;
      }
      if (t.same) return ref;
      refsRewritten.set(g, (refsRewritten.get(g) ?? 0) + 1);
      return t.text;
    });
  }
  return rewriteLotRefs(html, lot, g, where);
}
// Contenu venu d'un ancien lot, placé dans le groupe g
const fromLot = (lot, html, g, where) => rewriteRuleRefs(rewriteLinks(html), lot, g, where);

const date = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const MONTHS = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];
const entryDate = (li) => {
  const m = li.match(/(\d{1,2})\s+(janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)[a-zé]*\.?\s+(\d{4})/i);
  return m ? Number(m[3]) * 10000 + (MONTHS.indexOf(m[2].toLowerCase()) + 1) * 100 + Number(m[1]) : null;
};
// Un <template> emporte tous les commentaires qui le précèdent sans rien entre eux (un en-tête de fichier peut en
// aligner plusieurs : n'en garder qu'un perdait les autres)
const extractTemplates = (html) => [...html.matchAll(/(?:<!--(?:(?!-->)[\s\S])*-->\s*)*<template id="([^"]+)">[\s\S]*?<\/template>/g)].map((m) => ({ id: m[1], html: m[0] }));
const link = (id) => `<a href="#${id}" class="text-doc-accent hover:underline">${id.toUpperCase()}</a>`;
// Dans un découpage par fonctionnalités, un texte qui parle encore de « ce lot » est à reprendre
// (« ce lot », « au lot 1 », « Le lot a onze règles », « (lot 5) »)
const LOT_WORDING = /\b(?:ce|du|des|un|au|aux|le|les|plusieurs|chaque|autres?) lots?\b|\blots?\s+\d+\b/i;

// Points ouverts d'un lot : le titre, le texte libre (<p>), les entrées (blocs) et les tableaux ou listes d'entrées
function openPointsOf(lot) {
  const file = fileOf(lot, 'ouverts');
  if (!file) return null;
  const html = read(join(lot.dir, file));
  const open = html.search(/<section\b/i);
  if (open < 0) return null;
  const section = outerElement(html, open);
  const innerStart = section.indexOf('>') + 1;
  const innerEnd = section.lastIndexOf('<');
  const parts = elementsBetween(section, innerStart, innerEnd).map((el) => {
    if (/^h\d$/.test(el.tag)) return { kind: 'title', html: el.html };
    if (el.tag === 'p') return { kind: 'prose', html: el.html };
    const body = childrenOf(el.html, 'tbody', 'tr') ?? (/^[ou]l$/.test(el.tag) ? childrenOf(el.html, el.tag, 'li') : null);
    if (body) return { kind: 'list', html: el.html, body, head: textOf(el.html.match(/<thead\b[\s\S]*?<\/thead>/i)?.[0] ?? el.tag) };
    return { kind: 'entry', html: el.html };
  });
  return { opening: section.slice(0, innerStart), closing: section.slice(innerEnd), parts };
}
const openPoints = new Map(oldLots.map((l) => [l, openPointsOf(l)]));
// Groupe d'une entrée : celui que désigne "open", sinon celui des écrans qu'elle cite s'ils sont tous dans le même,
// sinon l'héritier de son lot
const openHeirOf = (lot) => openTarget.get(lot) ?? heirOf.get(lot.name);
function groupOfEntry(html, lot) {
  if (openTarget.has(lot)) return openTarget.get(lot);
  const cited = new Set([...html.matchAll(/href="[^"]*#(e\d+)[a-z-]*"/gi)].map((m) => groupOfScreen.get(m[1].toLowerCase())).filter(Boolean));
  return cited.size === 1 ? [...cited][0] : heirOf.get(lot.name);
}
// Points d'un lot répartis entre plusieurs groupes : à garder ensemble s'ils sont communs à plusieurs groupes
for (const [lot, op] of openPoints) {
  if (!op || openTarget.has(lot) || !heirOf.has(lot.name)) continue;
  const targets = new Set(op.parts.flatMap((part) => {
    if (part.kind === 'prose') return [heirOf.get(lot.name)];
    if (part.kind === 'entry') return [groupOfEntry(part.html, lot)];
    if (part.kind === 'list') return part.body.items.map((item) => groupOfEntry(item, lot));
    return [];
  }));
  if (targets.size > 1) warnings.push(`open points of "${lot.name}" are split between ${[...targets].map((t) => `"${t.name}"`).join(', ')}, by the screens they cite; to keep them together: "open": { "${lot.name}": "${heirOf.get(lot.name).name}" }`);
}

// ---------- Construction des groupes ----------
const output = new Map(); // groupe → Map(fichier → contenu)
const report = [];
for (const g of groups) {
  const files = new Map();
  const heirLots = oldLots.filter((l) => heirOf.get(l.name) === g);
  const origins = oldLots.filter((l) => heirLots.includes(l) || l.screens.some((s) => groupOfScreen.get(s) === g));
  const identityLot = [...heirLots, ...origins].find((l) => fileOf(l, 'identite'));

  // En-tête : celui de l'héritier (introduction, parcours), avec le libellé du groupe et une pastille « Regroupement »
  const fromText = origins
    .map((l) => {
      const moved = g.screens.filter((s) => ownerOf.get(s) === l);
      return moved.length ? `${moved.map(link).join(', ')} (repris de « ${l.label} »)` : null;
    })
    .filter(Boolean)
    .join(', ');
  const eyebrow = `${product} · ${grouping === 'features' ? g.label : `Lot · ${g.label}`}`;
  const chip = `<span class="rounded-full border border-doc-line bg-doc-card px-2.5 py-0.5">Regroupement · ${date}</span>`;
  const headerLot = heirLots.find((l) => fileOf(l, 'header'));
  let header;
  if (headerLot) {
    header = read(join(headerLot.dir, fileOf(headerLot, 'header')))
      .replace(/(<p\b[^>]*\buppercase\b[^>]*>)[\s\S]*?(<\/p>)/, `$1${eyebrow}$2`)
      .replace(/(<h1\b[^>]*>)[\s\S]*?(<\/h1>)/, `$1${g.label}$2`)
      .replace(/(<div\b[^>]*\bflex-wrap gap-2\b[^>]*>)/, `$1${chip}`);
    if (g.intro) header = header.replace(/(<p\b[^>]*\bmt-4\b[^>]*>)[\s\S]*?(<\/p>)/, `$1${g.intro}$2`);
    const skipped = origins.filter((l) => l !== headerLot && fileOf(l, 'header'));
    if (skipped.length) warnings.push(`${g.name}: header of "${headerLot.name}" kept; the header of ${skipped.map((l) => `"${l.name}"`).join(', ')} (introduction, journeys) is not merged`);
    const gone = headerLot.screens.filter((s) => groupOfScreen.get(s) !== g);
    if (gone.length && !g.intro) warnings.push(`${g.name}: header of "${headerLot.name}" kept, but ${gone.map((s) => s.toUpperCase()).join(', ')} went to other groups: rewrite its introduction and journeys`);
    header = fromLot(headerLot, header, g, `${g.name}/000-header.html`);
  } else {
    const intro = g.intro ?? (g.screens.length ? `Écrans ${g.screens.map((s) => s.toUpperCase()).join(', ')}.` : '');
    if (!g.intro && g.screens.length) warnings.push(`${g.name}: no header to take over, write its introduction and journeys ("intro" in the plan, or 000-header.html)`);
    // Pastille de l'identité, reprise de l'en-tête d'un lot d'origine quand l'annexe suit
    const identityChip = identityLot && origins.map((l) => fileOf(l, 'header') && read(join(l.dir, fileOf(l, 'header')))).filter(Boolean).map((h) => h.match(/<span\b[^>]*>(?:(?!<\/span>)[\s\S])*?href="#identite"[\s\S]*?<\/span>/)?.[0]).find(Boolean);
    header = `<header>
  <p class="font-mono text-xs font-medium tracking-wider text-doc-accent uppercase">${eyebrow}</p>
  <h1 class="mt-1 text-3xl font-semibold tracking-tight text-balance">${g.label}</h1>
  <div class="mt-3 flex flex-wrap gap-2 text-sm text-doc-muted">${chip}${identityChip ? `\n    ${identityChip}\n  ` : ''}</div>
  ${intro ? `<p class="mt-4 max-w-[75ch] text-doc-muted">${intro}</p>\n` : ''}</header>
`;
  }
  if (grouping === 'features' && LOT_WORDING.test(textOf(header))) warnings.push(`${g.name}: its header still speaks of a lot (« ce lot »…), reword it`);
  files.set('000-header.html', rewriteLinks(header));

  // Règles : la section du lot qui en donne le plus (l'héritier d'abord), sa liste remplie des règles du groupe, chaque
  // règle marquée de son identifiant
  const groupRules = rulesOfGroup.get(g);
  if (groupRules.length) {
    const contributors = [...new Set(groupRules.map((r) => r.lot))];
    const wrapperLot = contributors.find((l) => heirLots.includes(l)) ?? contributors[0];
    const wrapper = rulesOf.get(wrapperLot);
    const items = groupRules.map((r) => fromLot(r.lot, r.html, g, `${g.name}/010-regles.html (${r.id})`));
    // Le texte autour de la liste est réécrit à part : les règles, déjà réécrites, ne doivent pas l'être deux fois
    const marker = '\u0000rules\u0000';
    const around = fromLot(wrapperLot, replaceInner(wrapper.html, wrapper.list, marker), g, `${g.name}/010-regles.html`);
    files.set('010-regles.html', around.replace(marker, () => innerWith(wrapper.html, wrapper.list, items)));
    for (const l of contributors.filter((l) => l !== wrapperLot)) {
      const { html: other, list } = rulesOf.get(l);
      const rest = textOf(other.slice(0, list.innerStart).replace(/<h\d\b[\s\S]*?<\/h\d>/i, '') + other.slice(list.innerEnd)).replace(/\s+/g, '');
      if (rest) warnings.push(`${g.name}: the rules section of "${l.name}" has text outside its list, not taken over`);
    }
  }

  // Sections propres aux lots d'origine (écarts, annexes…) : avant ou après les écrans, comme dans le lot
  const others = heirLots.flatMap((l) => l.files.filter((f) => kindOf(f) === 'other').map((f) => ({ lot: l, file: f, before: !l.screenFiles.length || prefixOf(f) < prefixOf(l.screenFiles[0]) })));
  others.filter((o) => o.before).forEach((o, i) => {
    const name = `${String(11 + i).padStart(3, '0')}-${o.file.replace(/^\d+-/, '')}`;
    files.set(name, fromLot(o.lot, read(join(o.lot.dir, o.file)), g, `${g.name}/${name}`));
  });

  // Un en-tête peut se fermer dans le fichier des règles (après les parcours) : fermer ce qui reste ouvert à la fin de
  // la dernière section avant les écrans, retirer une fermeture en trop venue des règles d'un autre lot
  const pre = [...files.keys()].sort();
  const count = (re) => pre.reduce((n, f) => n + (files.get(f).replace(/<!--[\s\S]*?-->/g, '').match(re) ?? []).length, 0);
  const balance = count(/<header[\s>]/g) - count(/<\/header>/g);
  if (balance > 0) files.set(pre.at(-1), `${files.get(pre.at(-1)).trimEnd()}\n${'</header>\n'.repeat(balance)}`);
  if (balance < 0 && files.has('010-regles.html')) {
    let html = files.get('010-regles.html');
    for (let i = 0; i < -balance && html.includes('</header>'); i++) html = html.slice(0, html.lastIndexOf('</header>')) + html.slice(html.lastIndexOf('</header>') + 9);
    files.set('010-regles.html', html);
  }

  // Écrans, dans l'ordre du groupe, chaque écran avec ses fichiers dans leur ordre
  const screenFiles = g.screens.flatMap((s) => ownerOf.get(s).screenFiles.filter((f) => screenOf(f.replace(/^\d+-/, '')) === s).map((f) => ({ lot: ownerOf.get(s), file: f })));
  const step = Math.max(1, Math.min(10, Math.floor(850 / Math.max(1, screenFiles.length))));
  screenFiles.forEach((sf, i) => {
    const name = `${String(20 + i * step).padStart(3, '0')}-${sf.file.replace(/^\d+-/, '')}`;
    const html = fromLot(sf.lot, read(join(sf.lot.dir, sf.file)), g, `${g.name}/${name}`);
    if (grouping === 'features' && LOT_WORDING.test(textOf(html))) warnings.push(`${g.name}/${name}: its text still speaks of a lot (« lot 5 »…), reword it`);
    files.set(name, html);
  });
  others.filter((o) => !o.before).forEach((o, i) => {
    const name = `${String(880 + i).padStart(3, '0')}-${o.file.replace(/^\d+-/, '')}`;
    files.set(name, fromLot(o.lot, read(join(o.lot.dir, o.file)), g, `${g.name}/${name}`));
  });

  // Points ouverts : le texte libre des lots dont le groupe hérite, et les entrées qui lui reviennent (blocs, lignes de
  // tableau, éléments de liste), dans l'ordre des lots ; un tableau par en-tête de colonnes
  const where = `${g.name}/900-ouverts.html`;
  let title = null;
  let frame = null;
  const prose = new Map(); // texte → html, sans doublon
  const entries = [];
  const lists = new Map(); // en-tête → { html, body, items }
  for (const lot of oldLots) {
    const op = openPoints.get(lot);
    if (!op) continue;
    const heir = openHeirOf(lot) === g;
    let gave = false;
    for (const part of op.parts) {
      if (part.kind === 'title') {
        if (heir) title = part.html;
        continue;
      }
      if (part.kind === 'prose' && heir) {
        prose.set(textOf(part.html), fromLot(lot, part.html, g, where));
        gave = true;
      } else if (part.kind === 'entry' && groupOfEntry(part.html, lot) === g) {
        entries.push(fromLot(lot, part.html, g, where));
        gave = true;
      } else if (part.kind === 'list') {
        const mine = part.body.items.filter((item) => groupOfEntry(item, lot) === g).map((item) => fromLot(lot, item, g, where));
        if (!mine.length) continue;
        if (!lists.has(part.head)) lists.set(part.head, { html: part.html, body: part.body, items: [] });
        lists.get(part.head).items.push(...mine);
        gave = true;
      }
    }
    if (gave && (heir || !frame)) {
      frame = heir ? op : (frame ?? op);
      title ??= op.parts.find((p) => p.kind === 'title')?.html ?? null;
    }
  }
  const openCount = entries.length + [...lists.values()].reduce((n, l) => n + l.items.length, 0);
  if (frame && (prose.size || openCount)) {
    const blocks = [
      title ?? '<h2 class="text-xl font-semibold">Points ouverts</h2>',
      ...prose.values(),
      ...entries,
      ...[...lists.values()].map((l) => rewriteLinks(replaceItems(l.html, l.body, l.items))),
    ];
    files.set('900-ouverts.html', `${frame.opening}\n  ${blocks.join('\n  ')}\n${frame.closing}\n`);
    if (grouping === 'features' && [...prose.keys()].some((t) => LOT_WORDING.test(t))) warnings.push(`${where}: its text still speaks of a lot (« ce lot »…), reword it`);
  }

  // Journal : entrées des lots d'origine, plus une entrée « Maintenance » qui dit d'où viennent les écrans. Les renvois
  // aux règles n'y sont pas réécrits : une entrée dit ce qui était vrai à sa date.
  const journals = origins.map((l) => fileOf(l, 'journal') && read(join(l.dir, fileOf(l, 'journal')))).filter(Boolean);
  const entry = `<li class="rounded-xl border border-doc-line bg-doc-card px-4 py-3"><b class="font-semibold">Maintenance</b> <span class="text-doc-muted">· ${date}</span><p class="mt-1 text-doc-muted">Écrans regroupés ${grouping === 'features' ? 'par fonctionnalité' : 'dans de nouveaux lots'}${fromText ? ` : ${fromText}` : ''}. Identifiants des écrans, des états et des règles inchangés.</p></li>`;
  const journalLists = journals.map((html) => ({ html, list: childrenOf(html, 'ol', 'li') })).filter((j) => j.list);
  if (journalLists.length) {
    // Même ordre que le journal du premier lot : la nouvelle entrée en tête, ou à la fin s'il va du plus ancien au plus récent
    const all0 = journalLists.flatMap((j) => j.list.items);
    const dates = journalLists[0].list.items.map(entryDate).filter((d) => d !== null);
    const ascending = dates.length > 1 && dates[0] < dates[dates.length - 1];
    const all = ascending ? [...all0, entry] : [entry, ...all0];
    files.set('910-journal.html', rewriteLinks(replaceItems(journalLists[0].html, journalLists[0].list, all)));
  } else {
    files.set('910-journal.html', `<section id="journal" class="mt-16 scroll-mt-16">\n  <h2 class="text-xl font-semibold">Journal des itérations</h2>\n  <ol class="mt-3 flex flex-col gap-3 text-[15px]">\n    ${entry}\n  </ol>\n</section>\n`);
  }

  // Identité : celle de l'héritier, sinon du premier lot d'origine
  if (identityLot) files.set('920-identite.html', rewriteLinks(read(join(identityLot.dir, fileOf(identityLot, 'identite')))));

  // <template> propres aux lots d'origine, sans doublon
  const templates = new Map();
  for (const l of origins) {
    if (!existsSync(join(l.dir, 'templates.html'))) continue;
    for (const t of extractTemplates(read(join(l.dir, 'templates.html')))) {
      if (templates.has(t.id) && templates.get(t.id).html !== t.html) warnings.push(`${g.name}: <template id="${t.id}"> differs between lots, kept the one of "${templates.get(t.id).lot}"`);
      if (!templates.has(t.id)) templates.set(t.id, { ...t, lot: l.name });
    }
  }
  if (templates.size) {
    files.set('templates.html', rewriteLinks([...templates.values()].map((t) => t.html).join('\n\n') + '\n'));
    const comments = [...templates.values()].map((t) => t.html.match(/^<!--([\s\S]*?)-->/)?.[1] ?? '').join(' ');
    if (grouping === 'features' && /\blots?\b/.test(comments)) warnings.push(`${g.name}/templates.html: a comment still speaks of a lot, reword it`);
  }
  const styles = [...new Set(origins.filter((l) => existsSync(join(l.dir, 'style.css'))).map((l) => read(join(l.dir, 'style.css')).trim()))];
  if (styles.length) files.set('style.css', styles.join('\n\n') + '\n');

  // lot.json
  const status = {};
  for (const s of g.screens) {
    const owner = ownerOf.get(s);
    for (const [key, value] of Object.entries(owner.json.status ?? {})) if (screenOf(key) === s) status[key] = value;
  }
  const lotJson = {
    label: g.label,
    title: `${product} · ${g.label}`,
    fonts: origins.find((l) => l.json.fonts)?.json.fonts ?? '',
    screens: Object.fromEntries(g.screens.map((s) => [s, ownerOf.get(s).json.screens?.[s] ?? s.toUpperCase()])),
    ...(Object.keys(status).length ? { status } : {}),
  };
  files.set('lot.json', JSON.stringify(lotJson, null, 2) + '\n');
  output.set(g, files);
  const ruleLots = [...new Set(groupRules.map((r) => r.lot.name))];
  report.push(`${g.name} (${g.label}): ${g.screens.length} screens${g.screens.length ? ` ${g.screens.map((s) => s.toUpperCase()).join(', ')}` : ''}; from ${origins.map((l) => l.name).join(', ') || '—'}; ${groupRules.length} rules${ruleLots.length ? ` of ${ruleLots.join(', ')}` : ''}; ${openCount} open points; ${others.length} other sections${refsRewritten.get(g) ? `; ${refsRewritten.get(g)} rule references rewritten` : ''}`);
}

// Aucune règle ni aucun point ouvert ne doit se perdre
const rulesBefore = [...rulesOf].filter(([l]) => heirOf.has(l.name)).reduce((n, [, r]) => n + r.items.length, 0);
const rulesAfter = [...rulesOfGroup.values()].reduce((n, r) => n + r.length, 0);
const countOpen = (html) => {
  const section = html.slice(html.search(/<section\b/i));
  return elementsBetween(section, section.indexOf('>') + 1, section.lastIndexOf('<')).reduce((n, el) => {
    if (/^h\d$|^p$/.test(el.tag)) return n;
    const body = childrenOf(el.html, 'tbody', 'tr') ?? (/^[ou]l$/.test(el.tag) ? childrenOf(el.html, el.tag, 'li') : null);
    return n + (body ? body.items.length : 1);
  }, 0);
};
const openBefore = oldLots.filter((l) => heirOf.has(l.name) && fileOf(l, 'ouverts')).reduce((n, l) => n + countOpen(read(join(l.dir, fileOf(l, 'ouverts')))), 0);
const openAfter = [...output.values()].reduce((n, files) => n + (files.has('900-ouverts.html') ? countOpen(files.get('900-ouverts.html')) : 0), 0);
if (rulesBefore !== rulesAfter || openBefore !== openAfter) {
  console.error(`Nothing written: ${rulesBefore} rules and ${openBefore} open points before, ${rulesAfter} and ${openAfter} after.`);
  process.exit(1);
}

// ---------- Rapport ou application ----------
const newSite = { ...site, lots: [...groups.map((g) => g.name), ...kept.map((l) => l.name)] };
if (grouping === 'features') newSite.grouping = 'features';
else delete newSite.grouping;
for (const key of ['intro', 'heading']) {
  if (typeof newSite[key] === 'string') newSite[key] = rewriteBuiltLinks(newSite[key]);
  else if (Array.isArray(newSite[key])) newSite[key] = newSite[key].map(rewriteBuiltLinks);
}
// Sources partagées : liens réécrits, renvois qui nomment un lot numéroté réécrits (les autres signalés)
const sharedDir = join(sourcesDir, 'shared');
const sharedFiles = existsSync(sharedDir) ? readdirSync(sharedDir).filter((f) => f.endsWith('.html')) : [];
const sharedOutput = new Map(sharedFiles.map((f) => [f, rewriteLotRefs(rewriteLinks(read(join(sharedDir, f))), null, null, `shared/${f}`)]));

console.log(`Regroup ${oldLots.length} lots into ${groups.length} groups (${grouping}): ${rulesAfter} rules, ${openAfter} open points, none lost.\n  ${report.join('\n  ')}`);
if (kept.length) console.log(`Kept as is (no screen, not in the plan): ${kept.map((l) => l.name).join(', ')}`);
warnings.forEach((w) => console.log(`WARNING: ${w}`));
if (args.includes('--dry-run')) {
  console.log('Dry run: nothing written.');
  process.exit(0);
}

// Écrit les groupes à côté, puis remplace les anciens dossiers : un échec en cours de route ne laisse rien à moitié
const staging = join(sourcesDir, '.regroup');
rmSync(staging, { recursive: true, force: true });
for (const [g, files] of output) {
  mkdirSync(join(staging, g.name), { recursive: true });
  for (const [file, content] of files) writeFileSync(join(staging, g.name, file), content);
}
for (const lot of oldLots) if (!kept.includes(lot)) rmSync(lot.dir, { recursive: true, force: true });
for (const g of groups) renameSync(join(staging, g.name), join(sourcesDir, g.name));
rmSync(staging, { recursive: true, force: true });
for (const [f, rewritten] of sharedOutput) if (rewritten !== read(join(sharedDir, f))) writeFileSync(join(sharedDir, f), rewritten);
writeFileSync(join(sourcesDir, 'site.json'), JSON.stringify(newSite, null, 2) + '\n');
console.log(`Done. Next: node build.mjs ${args[0]} (it reports links left to fix), check with capture.mjs, update CONTEXTE.md (groups table, screen inventory, grouping), then delete regroup.json.`);
console.log('With a requirements document: node <requirements-doc>/scripts/regroup.mjs <projet>/requirements. With a prototype: drift.mjs, then --mark once checked.');
