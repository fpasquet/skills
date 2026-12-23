# AGENTS.md

Instructions pour les agents qui modifient ce dépôt. La documentation destinée aux humains est dans [`README.md`](README.md) : ne pas la dupliquer ici.

## Nature du dépôt

Ce dépôt n'héberge plus de skill. Tous ont rejoint [`fpasquet/specfirst`](https://github.com/fpasquet/specfirst) : `ui-directions`, `ui-specs`, `ui-prototype`, `requirements-doc`, `tickets` (l'ancien `github-tickets`), `design-system` et `ui-audit`, qui ont repris `specs-ui`, `prototype-ui`, `requirements-doc`, `design-system` et `github-tickets`. Un nouveau skill va dans `fpasquet/specfirst`, jamais ici.

Le dépôt reste pour son `README.md`, qui dit où sont passés les skills, et pour l'historique : les anciennes versions s'installent encore à leur commit. L'archiver demande l'accord explicite de son propriétaire.

## À ne pas faire

- Ne pas ajouter de skill : il va dans `fpasquet/specfirst`.
- Ne pas introduire de `.claude-plugin/`, `plugin.json` ou `marketplace.json` : ces formats lient le dépôt à un agent unique.
- Ne pas committer de `skills-lock.json`, `.claude/skills/` ni `.agents/skills/` : ce sont des artefacts des projets qui installent les skills.
- Ne rien ajouter au `package.json` qui ne serve pas à valider le dépôt.
- Ne pas créer de `CONTRIBUTING.md` : `README.md` pour les humains, ce fichier pour les agents.
- Ne pas supprimer `scripts/validate-skills.mjs` ni la CI : ils signalent un skill réintroduit par erreur.

## Validation

```bash
npm run validate          # structure du dépôt ; sans skill, un seul avertissement
npm ci && npm run lint:md # lint Markdown, version figée par le lockfile
```

## Commits

[Conventional Commits](https://www.conventionalcommits.org/), en anglais : `docs: …`, `ci: …`, `chore: …`. Identité git : `fpasquet <fab.pasquet@gmail.com>`, sans ligne `Co-Authored-By`.

`git push` et toute écriture distante nécessitent une confirmation explicite.
