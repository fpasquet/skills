# skills

> Ce dépôt n'héberge plus de skill : tous ont rejoint [`fpasquet/specfirst`](https://github.com/fpasquet/specfirst), qui produit les documents d'un projet à partir de ses specs (identité, specs UI, prototype, cahier des charges, tickets, design system, audit).

📖 **Documentation** : [specfirst.pages.dev](https://specfirst.pages.dev/).

## Où sont passés les skills

| Skill d'ici | Dernière version ici | Dans `fpasquet/specfirst` |
| --- | --- | --- |
| `github-tickets` | 1.1.2 | `tickets` 2.0.0 : les mêmes modes (créer, prendre, finir, trier), pour tout outil de suivi (GitHub, GitLab, Jira, Linear, Trello, fichiers Markdown), et l'envoi des tickets tirés des specs |
| `requirements-doc` | 4.2.0 | `requirements-doc` 4.3.0, au comportement identique |
| `design-system` | 1.3.1 | `design-system` 1.4.0, au comportement identique |
| `specs-ui` | 3.15.0 | `ui-directions` et `ui-specs` |
| `prototype-ui` | 2.7.0 | `ui-prototype` |

Pour passer à `fpasquet/specfirst`, installer les skills depuis leur nouvelle source, ce qui met à jour `skills-lock.json` :

```bash
npx skills add fpasquet/specfirst --skill tickets requirements-doc design-system
```

`github-tickets` change de nom : retirer ensuite son dossier et son entrée de `skills-lock.json`. Son script `ticket.mjs` devient `github.mjs` dans `tickets`, avec les mêmes commandes (`show`, `set`) ; `GITHUB_TICKETS_PROJECT` reste lu.

## Anciennes versions

Les dernières versions d'ici restent installables à leur commit :

```bash
npx skills add fpasquet/skills#434d6549dc8dc0952db1de366484e241fe04b672 --skill github-tickets
npx skills add fpasquet/skills#41e080a539831cae8180d9c2162bcec75509d5c9 --skill requirements-doc
npx skills add fpasquet/skills#c35fa33a6c2c2555390dc4d883e642c93682c0e0 --skill specs-ui prototype-ui
```

Le dernier commit de `specs-ui` contient `migrate-layout.mjs`, qui réorganise un projet suivant l'ancienne disposition.
