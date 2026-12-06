/**
 * Vues partielles du site de specs, construites par build.mjs à côté du site complet, dans un sous-dossier :
 *
 *   site/_changes/   changements depuis une référence git (revue d'une PR de specs) : seuls les états d'écran
 *                    ajoutés, modifiés, déplacés ou retirés, avec leur version d'avant (<écran>.before.html), et les
 *                    sections des index de groupe (règles, points ouverts, journal) qui ont changé ;
 *                    summary.md résume les changements en Markdown (commentaire de PR).
 *   site/_status/    écrans et états qui ne sont pas livrés (à développer, en cours, à faire évoluer, écarts).
 *
 * Les liens d'une vue mènent au site complet (même dossier site/) : la vue se déploie avec lui.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { STATUSES, chip, relativeTo, statusBadge, statusDot, statusNote, stripTags, withStatus } from './site.mjs';

export const VIEW_DIRS = ['_changes', '_status'];

// ---------- Git ----------
const git = (cwd, args, input) => execFileSync('git', args, { cwd, input, maxBuffer: 1 << 30, stdio: ['pipe', 'pipe', 'pipe'] });
const gitText = (cwd, args) => git(cwd, args).toString('utf8').trim();

/** Référence de comparaison : le point de départ de la branche (merge-base), comme le diff d'une PR. */
export function resolveBase(dir, ref) {
  try {
    gitText(dir, ['rev-parse', '--show-toplevel']);
  } catch {
    throw new Error(`${dir} is not in a git repository: --changes compares with a git reference.`);
  }
  let target = ref;
  if (!target) {
    try {
      target = gitText(dir, ['rev-parse', '--abbrev-ref', 'origin/HEAD']);
    } catch {
      target = ['origin/main', 'origin/master', 'main', 'master'].find((c) => {
        try {
          return Boolean(gitText(dir, ['rev-parse', '--verify', '--quiet', `${c}^{commit}`]));
        } catch {
          return false;
        }
      });
    }
    if (!target) throw new Error('No default branch found (origin/HEAD, origin/main, main): pass the reference, e.g. --changes origin/main.');
  }
  let sha;
  try {
    sha = gitText(dir, ['rev-parse', '--verify', `${target}^{commit}`]);
  } catch {
    throw new Error(`Unknown git reference "${target}" (fetch it first, e.g. git fetch origin main).`);
  }
  try {
    sha = gitText(dir, ['merge-base', sha, 'HEAD']);
  } catch {
    // Pas d'ancêtre commun (historiques sans lien) : la référence elle-même
  }
  // Une empreinte complète s'affiche en court
  return { ref: /^[0-9a-f]{40}$/.test(target) ? target.slice(0, 7) : target, sha, short: sha.slice(0, 7) };
}

/** Écrit dans dest les fichiers de dir (sources, tokens, propositions) tels qu'au commit sha. false s'il n'y en avait pas. */
export function extractTree(dir, sha, dest) {
  const prefix = gitText(dir, ['rev-parse', '--show-prefix']);
  const paths = git(dir, ['ls-tree', '-r', '-z', '--full-name', '--name-only', sha, '--', '.'])
    .toString('utf8')
    .split('\0')
    .filter((p) => p && p.startsWith(prefix))
    .filter((p) => !/^(site|captures|design-system)\//.test(p.slice(prefix.length)));
  if (!paths.some((p) => p === `${prefix}sources/site.json`)) return false;
  // Un seul processus git pour tous les fichiers : en-tête « <oid> blob <taille> », contenu, saut de ligne
  const out = git(dir, ['cat-file', '--batch'], paths.map((p) => `${sha}:${p}`).join('\n') + '\n');
  let pos = 0;
  for (const path of paths) {
    const eol = out.indexOf(10, pos);
    const header = out.subarray(pos, eol).toString('utf8');
    pos = eol + 1;
    const size = Number(header.split(' ')[2]);
    if (!header.includes(' blob ')) continue;
    const target = join(dest, path.slice(prefix.length));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, out.subarray(pos, pos + size));
    pos += size + 1;
  }
  return true;
}

// ---------- Éléments communs ----------
const KINDS = {
  added: { label: 'Ajouté', color: 'doc-new' },
  modified: { label: 'Modifié', color: 'doc-changed' },
  moved: { label: 'Déplacé', color: 'doc-accent' },
  removed: { label: 'Retiré', color: 'doc-gap' },
};
const kindBadge = (kind) => `<span data-change="${kind}" class="rounded bg-${KINDS[kind].color}/15 px-1.5 py-0.5 font-doc text-xs font-semibold text-${KINDS[kind].color}">${KINDS[kind].label}</span>`;
const link = (href, label) => `<a href="${href}" class="text-doc-accent hover:underline">${label}</a>`;
// Ne compte pas comme un changement : un commentaire, que la page n'affiche pas, ni un lien vers l'ancre d'un écran
// qui nomme ou non la page de son groupe (« contexte.html#e20a » et « #e20a » se résolvent pareil : les ancres d'écran
// sont uniques dans le site, et regroup.mjs retire ce nom quand l'écran rejoint le groupe du lien)
const normalize = (html) => html
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/\s+data-source="[^"]*"/g, '')
  .replace(/href="[\w-]+\.html(#e\d+[a-z0-9-]*)"/gi, 'href="$1"')
  .replace(/\s+/g, ' ')
  .trim();
const h2Text = (html) => stripTags((html.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? '').replace(/<span\b[^>]*>[\s\S]*?<\/span>/g, ''));
// Textes visibles d'une source (un par nœud de texte), pour dire ce qui a changé sans comparer les maquettes à l'œil
const decode = (s) => s.replace(/&nbsp;|&#160;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, "'").replace(/&amp;/g, '&');
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const textsOf = (html) =>
  html
    .replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<svg\b[\s\S]*?<\/svg>/gi, '')
    // Balises de texte (lien, gras, code…) : la phrase reste d'un seul tenant
    .replace(/<\/?(?:a|b|strong|em|i|u|s|del|ins|span|code|kbd|small|abbr|mark|sup|sub|q|cite|time)\b[^>]*>/gi, '')
    .split(/<[^>]+>/)
    .map((t) => decode(t).replace(/\s+/g, ' ').trim())
    .filter((t) => t && /[\p{L}\p{N}]/u.test(t));
/** Textes retirés et ajoutés entre deux versions (plus longue sous-suite commune ; null si trop long à comparer). */
export function textDiff(before, after) {
  const a = textsOf(before);
  const b = textsOf(after);
  if (a.length * b.length > 4e6) return null;
  const n = a.length, m = b.length;
  const lcs = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const removed = [], added = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) (i++, j++);
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) removed.push(a[i++]);
    else added.push(b[j++]);
  }
  removed.push(...a.slice(i));
  added.push(...b.slice(j));
  return { removed, added };
}
function textDiffBlock(before, after) {
  const diff = textDiff(before, after);
  if (!diff || (!diff.removed.length && !diff.added.length)) return '';
  const items = [...diff.removed.map((t) => `<li class="text-doc-gap"><del>${escapeHtml(t)}</del></li>`), ...diff.added.map((t) => `<li class="text-doc-new">${escapeHtml(t)}</li>`)];
  return `<details class="mb-4 max-w-[100ch] rounded-xl border border-doc-line bg-doc-card px-4 py-2 text-sm"${items.length <= 12 ? ' open' : ''}><summary class="cursor-pointer font-semibold">Textes modifiés · ${diff.removed.length} retiré${diff.removed.length > 1 ? 's' : ''}, ${diff.added.length} ajouté${diff.added.length > 1 ? 's' : ''}</summary><ul class="mt-2 space-y-1">${items.join('')}</ul></details>`;
}
const statusText = (st) => (st ? `${st.label}${st.note ? ` (${stripTags(st.note)})` : ''}` : '');

function viewNav(ctx, { home, homeLabel, pagePath, lot, entries }) {
  const rel = (to) => relativeTo(pagePath, to);
  return `<nav aria-label="${homeLabel}" class="sticky top-[env(safe-area-inset-top,0px)] z-40 -mx-4 mb-6 flex flex-wrap items-center gap-2 bg-doc-bg/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6">
  <a href="${rel('index.html')}" class="text-sm text-doc-muted hover:text-doc-accent">${ctx.site.title}</a><span class="text-doc-muted">/</span>
  ${chip(rel(`${home}/index.html`), homeLabel, pagePath === `${home}/index.html`)}
  ${lot ? `<span class="text-doc-muted">/</span><span class="text-sm">${lot.label ?? lot.name}</span>` : ''}
  ${(entries ?? []).map((e) => chip(rel(e.path), e.label, pagePath === e.path)).join('\n  ')}
</nav>`;
}
function viewHeader(ctx, kicker, title, lines) {
  return `<header>
  <p class="font-mono text-xs font-medium tracking-wider text-doc-accent uppercase">${ctx.site.title} · ${kicker}</p>
  <h1 class="mt-1 text-3xl font-semibold tracking-tight text-balance">${title}</h1>
  ${lines.map((l) => `<p class="mt-3 text-doc-muted">${l}</p>`).join('\n  ')}
</header>`;
}

// ---------- Changements ----------
function stateMap(ctx) {
  const map = new Map();
  for (const lot of ctx.lots)
    for (const page of lot.pages)
      for (const s of page.sections) {
        const templates = ctx.usedTemplates(s.html, lot.allTemplates);
        map.set(s.id, {
          lot, page, section: s, title: h2Text(s.html) || s.id.toUpperCase(),
          markup: normalize(s.html), templates: new Map(templates.map((t) => [t.id, normalize(t.html)])),
          status: statusText(s.status),
        });
      }
  return map;
}
function lotSectionMap(ctx) {
  const map = new Map();
  for (const lot of ctx.lots) {
    if (lot.header) map.set(`${lot.name}/#header`, { lot, id: null, title: 'En-tête', html: lot.header, markup: normalize(lot.header) });
    for (const s of lot.sections.filter((x) => !x.screen)) map.set(`${lot.name}/${s.id}`, { lot, id: s.id, title: h2Text(s.html) || s.id, html: s.html, markup: normalize(s.html) });
  }
  return map;
}

/** Compare la version courante (head) à celle de la référence (base, null si le projet n'existait pas). */
export function diffSites(head, base) {
  const after = stateMap(head);
  const before = base ? stateMap(base) : new Map();
  const states = [];
  for (const [id, h] of after) {
    const b = before.get(id);
    if (!b) {
      states.push({ id, kind: 'added', head: h, reasons: [] });
      continue;
    }
    const reasons = [];
    if (h.markup !== b.markup) reasons.push('maquette ou texte');
    const shared = [...new Set([...h.templates.keys(), ...b.templates.keys()])].filter((t) => h.templates.get(t) !== b.templates.get(t));
    if (shared.length) reasons.push(`composant partagé (${shared.map((t) => t.replace(/^tpl-/, '')).join(', ')})`);
    if (h.status !== b.status) reasons.push(`statut : ${b.status || '—'} → ${h.status || '—'}`);
    const moved = h.lot.name !== b.lot.name;
    if (moved) reasons.push(`déplacé depuis « ${b.lot.label ?? b.lot.name} »`);
    if (reasons.length) states.push({ id, kind: moved && reasons.length === 1 ? 'moved' : 'modified', head: h, base: b, reasons });
  }
  for (const [id, b] of before) if (!after.has(id)) states.push({ id, kind: 'removed', base: b, reasons: [] });

  const lotAfter = lotSectionMap(head);
  const lotBefore = base ? lotSectionMap(base) : new Map();
  const sections = [];
  for (const [key, h] of lotAfter) {
    const b = lotBefore.get(key);
    if (!b) sections.push({ key, kind: 'added', head: h });
    else if (b.markup !== h.markup) sections.push({ key, kind: 'modified', head: h, base: b });
  }
  for (const [key, b] of lotBefore) if (!lotAfter.has(key)) sections.push({ key, kind: 'removed', base: b });

  // Changements globaux : ils touchent tous les écrans sans en modifier aucun
  const notes = [];
  if (base) {
    if (normalize(head.theme) !== normalize(base.theme)) notes.push('Identité modifiée (tokens.css) : tous les écrans changent d\'apparence.');
    const headLots = head.lots.map((l) => l.name);
    const baseLots = base.lots.map((l) => l.name);
    const addedLots = headLots.filter((l) => !baseLots.includes(l));
    const removedLots = baseLots.filter((l) => !headLots.includes(l));
    if (addedLots.length) notes.push(`${head.grouping.plural} ajoutés : ${addedLots.join(', ')}.`);
    if (removedLots.length) notes.push(`${base.grouping.plural} retirés : ${removedLots.join(', ')}.`);
    if (!addedLots.length && !removedLots.length && headLots.join() !== baseLots.join()) notes.push(`Ordre des ${head.grouping.plural.toLowerCase()} modifié.`);
    if ((head.site.grouping ?? 'lots') !== (base.site.grouping ?? 'lots')) notes.push(`Découpage : ${base.grouping.plural.toLowerCase()} → ${head.grouping.plural.toLowerCase()}.`);
    for (const lot of head.lots) {
      const old = base.lots.find((l) => l.name === lot.name);
      if (old && (old.label ?? old.name) !== (lot.label ?? lot.name)) notes.push(`« ${old.label ?? old.name} » renommé « ${lot.label ?? lot.name} ».`);
    }
    if (JSON.stringify([head.site.heading, head.site.intro]) !== JSON.stringify([base.site.heading, base.site.intro])) notes.push('Présentation du projet modifiée (accueil).');
    if (head.hasPropositions !== base.hasPropositions) notes.push(head.hasPropositions ? 'Propositions d\'interface ajoutées.' : 'Propositions d\'interface retirées.');
  }
  return { states, sections, notes };
}

const ORDER = { added: 0, modified: 1, moved: 2, removed: 3 };

/** Pages de site/_changes/ (chemin → html non encore typographié) et résumé Markdown. */
export function changesView(head, base, diff, { ref, short, url = '' }) {
  const home = '_changes';
  const pages = new Map();
  const label = 'Changements';
  // États regroupés par page : après (groupe et écran de la version courante), avant (ceux de la référence)
  const groups = new Map(); // chemin de la page « après » → { lot, screen, title, items }
  const keyOf = (c) => {
    const side = c.head ?? c.base;
    return `${home}/${side.lot.name}/${side.page.screen}`;
  };
  for (const c of diff.states) {
    const key = keyOf(c);
    const side = c.head ?? c.base;
    if (!groups.has(key)) groups.set(key, { key, lot: side.lot, page: side.page, items: [] });
    groups.get(key).items.push(c);
  }
  const byLot = new Map(); // nom du groupe → { lot, screens: [], sections: [] }
  const lotEntry = (lot) => {
    if (!byLot.has(lot.name)) byLot.set(lot.name, { lot, screens: [], sections: [] });
    return byLot.get(lot.name);
  };
  for (const g of groups.values()) lotEntry(g.lot).screens.push(g);
  for (const s of diff.sections) lotEntry((s.head ?? s.base).lot).sections.push(s);

  const fullPath = (c) => `${(c.head ?? c.base).lot.name}/${(c.head ?? c.base).page.screen}.html`;
  for (const g of groups.values()) {
    g.items.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
    g.after = g.items.some((c) => c.head) ? `${g.key}.html` : null;
    g.before = g.items.some((c) => c.base && c.kind !== 'added') ? `${g.key}.before.html` : null;
  }
  for (const g of groups.values()) {
    const shown = g.items.filter((c) => c.head);
    const old = g.items.filter((c) => c.base && c.kind !== 'added');
    const entries = byLot.get(g.lot.name).screens.map((x) => ({ path: x.after ?? x.before, label: `${x.page.screen.toUpperCase()} · ${x.page.title}` }));
    const bar = (c, side, path) => {
      const links = [];
      if (side === 'after' && g.before && c.base && c.kind !== 'added') links.push(link(`${relativeTo(path, g.before)}#${c.id}`, 'Avant'));
      if (side === 'before' && g.after && c.head) links.push(link(`${relativeTo(path, g.after)}#${c.id}`, 'Après'));
      if (c.head) links.push(link(`${relativeTo(path, fullPath(c))}#${c.id}`, 'Dans les specs'));
      return `<p class="mt-12 mb-2 flex flex-wrap items-center gap-2 text-sm">${side === 'before' && c.kind !== 'removed' ? `<span class="rounded bg-doc-muted/15 px-1.5 py-0.5 font-doc text-xs font-semibold text-doc-muted">Avant</span>` : kindBadge(c.kind)}<span class="font-mono text-doc-accent">${c.id.toUpperCase()}</span>${c.reasons.length ? `<span class="text-doc-muted">${c.reasons.join(' · ')}</span>` : ''}${links.length ? `<span class="text-doc-muted">·</span> ${links.join(' <span class="text-doc-muted">·</span> ')}` : ''}</p>`;
    };
    if (g.after) {
      const path = g.after;
      const body = [
        viewNav(head, { home, homeLabel: label, pagePath: path, lot: g.lot, entries }),
        statusNote(g.page.status),
        ...shown.map((c) => `${bar(c, 'after', path)}\n${c.base && c.head.markup !== c.base.markup ? textDiffBlock(c.base.section.html, c.head.section.html) : ''}${withStatus(head.rewriteLinks(c.head.section.html, `${g.lot.name}/${g.page.screen}.html`, path), c.head.section.status)}`),
      ].filter(Boolean).join('\n\n');
      pages.set(path, head.renderPage({ title: `${g.page.screen.toUpperCase()} · changements · ${head.site.title}`, fonts: g.lot.fonts, lotStyle: g.lot.style, templates: head.usedTemplates(body, g.lot.allTemplates), body }));
    }
    if (g.before) {
      const path = g.before;
      const baseLot = old[0].base.lot;
      const body = [
        viewNav(head, { home, homeLabel: label, pagePath: path, lot: g.lot, entries }),
        `<p class="mb-6 max-w-[100ch] rounded-xl border border-doc-line border-l-4 border-l-doc-muted bg-doc-card px-5 py-3 text-sm"><b class="font-semibold">Version d'avant</b> · ${ref} (${short}).</p>`,
        ...old.map((c) => `${bar(c, 'before', path)}\n${withStatus(base.rewriteLinks(c.base.section.html, `${c.base.lot.name}/${c.base.page.screen}.html`, path), c.base.section.status)}`),
      ].join('\n\n');
      pages.set(path, base.renderPage({ title: `${g.page.screen.toUpperCase()} · avant · ${head.site.title}`, fonts: baseLot.fonts, lotStyle: baseLot.style, templates: base.usedTemplates(body, baseLot.allTemplates), body }));
    }
  }
  // Sections des index de groupe (en-tête, règles, points ouverts, journal)
  for (const entry of byLot.values()) {
    if (!entry.sections.length) continue;
    const after = entry.sections.filter((s) => s.head);
    const old = entry.sections.filter((s) => s.base && s.kind !== 'added');
    entry.after = after.length ? `${home}/${entry.lot.name}/index.html` : null;
    entry.before = old.length ? `${home}/${entry.lot.name}/index.before.html` : null;
    const anchor = (s) => (s.head ?? s.base).id ?? '';
    const bar = (s, side, path) => {
      const links = [];
      if (side === 'after' && entry.before && s.base) links.push(link(`${relativeTo(path, entry.before)}${anchor(s) ? `#${anchor(s)}` : ''}`, 'Avant'));
      if (side === 'before' && entry.after && s.head) links.push(link(`${relativeTo(path, entry.after)}${anchor(s) ? `#${anchor(s)}` : ''}`, 'Après'));
      if (s.head) links.push(link(`${relativeTo(path, s.head.lot.indexPath)}${anchor(s) ? `#${anchor(s)}` : ''}`, 'Dans les specs'));
      return `<p class="mt-12 mb-2 flex flex-wrap items-center gap-2 text-sm">${side === 'before' && s.kind !== 'removed' ? `<span class="rounded bg-doc-muted/15 px-1.5 py-0.5 font-doc text-xs font-semibold text-doc-muted">Avant</span>` : kindBadge(s.kind)}<span>${(s.head ?? s.base).title}</span>${links.length ? `<span class="text-doc-muted">·</span> ${links.join(' <span class="text-doc-muted">·</span> ')}` : ''}</p>`;
    };
    const nav = (path) => viewNav(head, { home, homeLabel: label, pagePath: path, lot: entry.lot, entries: [] });
    if (entry.after) {
      const path = entry.after;
      const body = [nav(path), ...after.map((s) => `${bar(s, 'after', path)}\n${s.base ? textDiffBlock(s.base.html, s.head.html) : ''}${head.rewriteLinks(s.head.html, s.head.lot.indexPath, path)}`)].join('\n\n');
      pages.set(path, head.renderPage({ title: `${entry.lot.label ?? entry.lot.name} · changements · ${head.site.title}`, fonts: entry.lot.fonts, lotStyle: entry.lot.style, templates: head.usedTemplates(body, entry.lot.allTemplates), body }));
    }
    if (entry.before) {
      const path = entry.before;
      const baseLot = old[0].base.lot;
      const body = [nav(path), ...old.map((s) => `${bar(s, 'before', path)}\n${base.rewriteLinks(s.base.html, baseLot.indexPath, path)}`)].join('\n\n');
      pages.set(path, base.renderPage({ title: `${entry.lot.label ?? entry.lot.name} · avant · ${head.site.title}`, fonts: baseLot.fonts, lotStyle: baseLot.style, templates: base.usedTemplates(body, baseLot.allTemplates), body }));
    }
  }

  // Accueil de la vue
  const count = (kind) => diff.states.filter((c) => c.kind === kind).length;
  const counts = Object.keys(KINDS).map((k) => [k, count(k)]).filter(([, n]) => n);
  const summaryLine = counts.length ? `États d'écran : ${counts.map(([k, n]) => `${n} ${KINDS[k].label.toLowerCase()}${n > 1 ? 's' : ''}`).join(', ')}.` : 'Aucun état d\'écran modifié.';
  const sectionLine = diff.sections.length ? `Sections des ${head.grouping.plural.toLowerCase()} (en-tête, règles, points ouverts, journal) : ${diff.sections.length} modifiée${diff.sections.length > 1 ? 's' : ''}.` : '';
  const nothing = !diff.states.length && !diff.sections.length && !diff.notes.length;
  const homePath = `${home}/index.html`;
  const rowsOf = (entry) => {
    const rows = [];
    for (const g of entry.screens)
      for (const c of g.items) {
        const side = c.head ?? c.base;
        const target = c.head ? g.after : g.before;
        rows.push(`<li class="flex flex-wrap items-baseline gap-2 py-1">${kindBadge(c.kind)}<a href="${relativeTo(homePath, target)}#${c.id}" class="hover:text-doc-accent"><span class="font-mono text-sm text-doc-accent">${c.id.toUpperCase()}</span> ${side.title}</a>${c.reasons.length ? `<span class="text-sm text-doc-muted">${c.reasons.join(' · ')}</span>` : ''}${c.head?.section.status ? statusBadge(c.head.section.status) : ''}</li>`);
      }
    for (const s of entry.sections) {
      const target = s.head ? entry.after : entry.before;
      const id = (s.head ?? s.base).id;
      rows.push(`<li class="flex flex-wrap items-baseline gap-2 py-1">${kindBadge(s.kind)}<a href="${relativeTo(homePath, target)}${id ? `#${id}` : ''}" class="hover:text-doc-accent">${(s.head ?? s.base).title}</a></li>`);
    }
    return rows;
  };
  const homeBody = [
    viewNav(head, { home, homeLabel: label, pagePath: homePath, entries: [] }),
    viewHeader(head, 'Changements des specs', `Changements depuis ${ref}`, [
      `Comparaison avec ${ref} (${short}, point de départ de la branche) : seul ce qui a changé est montré, avec sa version d'avant. ${link(relativeTo(homePath, 'index.html'), 'Specs complètes')}.`,
      ...(nothing ? ['Aucun changement des specs.'] : [summaryLine, sectionLine].filter(Boolean)),
    ]),
    diff.notes.length ? `<section class="mt-8"><h2 class="text-xl font-semibold">Changements d'ensemble</h2><ul class="mt-2 list-disc pl-5 text-sm">${diff.notes.map((n) => `<li>${n}</li>`).join('')}</ul></section>` : '',
    ...[...byLot.values()].map((entry) => `<section class="mt-8 rounded-xl border border-doc-line bg-doc-card px-5 py-4">
  <h2 class="text-lg font-semibold">${entry.lot.label ?? entry.lot.name}</h2>
  <ul class="mt-2">${rowsOf(entry).join('')}</ul>
</section>`),
  ].filter(Boolean).join('\n\n');
  pages.set(homePath, head.renderPage({ title: `Changements · ${head.site.title}`, fonts: head.lots[0]?.fonts, body: homeBody }));

  // Résumé Markdown (commentaire de PR) : liens relatifs à _changes/, ou absolus avec --url
  const base_ = url ? url.replace(/\/?$/, '/') : '';
  const mdLink = (path, text) => `[${text}](${base_}${path.slice(home.length + 1)})`;
  let md = `### Specs UI · changements depuis \`${ref}\` (${short})\n\n`;
  md += nothing ? 'Aucun changement des specs.\n' : `${[summaryLine, sectionLine].filter(Boolean).join(' ')}\n`;
  if (diff.notes.length) md += `\n${diff.notes.map((n) => `- ${n}`).join('\n')}\n`;
  for (const entry of byLot.values()) {
    md += `\n**${entry.lot.label ?? entry.lot.name}**\n\n`;
    for (const g of entry.screens)
      for (const c of g.items) md += `- ${KINDS[c.kind].label} · ${mdLink(`${c.head ? g.after : g.before}#${c.id}`, `${c.id.toUpperCase()} · ${(c.head ?? c.base).title}`)}${c.reasons.length ? ` · ${c.reasons.join(' · ')}` : ''}\n`;
    for (const s of entry.sections) md += `- ${KINDS[s.kind].label} · ${mdLink(`${s.head ? entry.after : entry.before}${(s.head ?? s.base).id ? `#${(s.head ?? s.base).id}` : ''}`, (s.head ?? s.base).title)}\n`;
  }
  if (!nothing) md += `\n${mdLink(`${home}/index.html`, 'Voir les changements')}\n`;
  return { pages, summary: md, empty: nothing };
}

// ---------- À développer et écarts ----------
export const DEFAULT_STATUS_FILTER = ['gap', 'change', 'doing', 'todo'];

/** Pages de site/_status/ : états dont le statut fait partie de filter. */
export function statusView(ctx, filter) {
  const home = '_status';
  const label = filter.length === 1 ? STATUSES[filter[0]].label : 'À développer et écarts';
  const pages = new Map();
  const homePath = `${home}/index.html`;
  const selected = []; // { lot, page, sections, path }
  for (const lot of ctx.lots)
    for (const page of lot.pages) {
      const sections = page.sections.filter((s) => s.status && filter.includes(s.status.code));
      if (sections.length) selected.push({ lot, page, sections, path: `${home}/${lot.name}/${page.screen}.html` });
    }
  for (const item of selected) {
    const entries = selected.filter((x) => x.lot === item.lot).map((x) => ({ path: x.path, label: `${statusDot(x.page.status)} ${x.page.screen.toUpperCase()} · ${x.page.title}` }));
    const full = `${item.lot.name}/${item.page.screen}.html`;
    const body = [
      viewNav(ctx, { home, homeLabel: label, pagePath: item.path, lot: item.lot, entries }),
      statusNote(item.page.status),
      ...item.sections.map((s) => `<p class="mt-12 mb-2 flex flex-wrap items-center gap-2 text-sm">${statusBadge(s.status)}<span class="font-mono text-doc-accent">${s.id.toUpperCase()}</span><span class="text-doc-muted">·</span> ${link(`${relativeTo(item.path, full)}#${s.id}`, 'Dans les specs')}</p>\n${withStatus(ctx.rewriteLinks(s.html, full, item.path), s.status)}`),
    ].filter(Boolean).join('\n\n');
    pages.set(item.path, ctx.renderPage({ title: `${item.page.screen.toUpperCase()} · ${label} · ${ctx.site.title}`, fonts: item.lot.fonts, lotStyle: item.lot.style, templates: ctx.usedTemplates(body, item.lot.allTemplates), body }));
  }
  const byStatus = filter.map((code) => {
    const rows = selected.flatMap((item) => item.sections.filter((s) => s.status.code === code).map((s) => `<li class="flex flex-wrap items-baseline gap-2 py-1"><a href="${relativeTo(homePath, item.path)}#${s.id}" class="hover:text-doc-accent"><span class="font-mono text-sm text-doc-accent">${s.id.toUpperCase()}</span> ${h2Text(s.html)}</a><span class="text-sm text-doc-muted">${item.lot.label ?? item.lot.name}</span></li>`));
    return rows.length ? `<section class="mt-8 rounded-xl border border-doc-line bg-doc-card px-5 py-4"><h2 class="flex items-center gap-2 text-lg font-semibold">${statusDot(STATUSES[code])} ${STATUSES[code].label} <span class="text-sm font-normal text-doc-muted">${rows.length} état${rows.length > 1 ? 's' : ''}</span></h2><ul class="mt-2">${rows.join('')}</ul></section>` : '';
  });
  const notes = selected.filter((x) => x.page.status?.note).map((x) => `<li><a href="${relativeTo(homePath, x.path)}" class="hover:text-doc-accent"><span class="font-mono text-doc-accent">${x.page.screen.toUpperCase()}</span> ${x.page.title}</a> · <b class="font-semibold">${x.page.status.label}</b> · ${x.page.status.note}</li>`);
  const homeBody = [
    viewNav(ctx, { home, homeLabel: label, pagePath: homePath, entries: [] }),
    viewHeader(ctx, 'Specs UI', label, [
      `Seuls les états d'écran ${filter.map((c) => `« ${STATUSES[c].label} »`).join(', ')} sont montrés. ${link(relativeTo(homePath, 'index.html'), 'Specs complètes')}.`,
      selected.length ? `${selected.reduce((n, x) => n + x.sections.length, 0)} états sur ${selected.length} écrans.` : 'Aucun état concerné : tout est livré.',
    ]),
    notes.length ? `<section class="mt-8"><h2 class="text-xl font-semibold">Notes des écrans</h2><ul class="mt-2 space-y-1 text-sm">${notes.join('')}</ul></section>` : '',
    ...byStatus,
  ].filter(Boolean).join('\n\n');
  pages.set(homePath, ctx.renderPage({ title: `${label} · ${ctx.site.title}`, fonts: ctx.lots[0]?.fonts, body: homeBody }));
  return { pages, count: selected.length };
}
