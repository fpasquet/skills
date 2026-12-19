# Journal des versions

## 1.1.2 · 19/12/2026

- **Relecture du français**, sens inchangé : `SKILL.md`, README et commentaires du script (« prenable » → « qui peut être pris », « passer en revue prête » → « marquer comme prête pour la revue », accord de « que le dépôt indique »…).

## 1.1.1 · 06/12/2026

- `ticket.mjs` lit le projet d'une personne comme celui d'une organisation (`repositoryOwner`) : il interrogeait
  d'abord une organisation, et l'erreur de GitHub l'arrêtait avant d'essayer la personne. Les champs de ticket de
  l'organisation ne sont plus demandés pour une personne.

## 1.1.0 · 04/12/2026

- `ticket.mjs show` donne les liens du ticket : parent, sous-tickets (terminés sur le total), tickets qui le bloquent
  (ouverts ou tous fermés) et qu'il bloque.
- Créer : un préalable que le dépôt suit dans un ticket à part (specs, documentation, décision) se rédige avec le
  ticket principal, et se lie comme le dépôt le dit (sous-ticket, ticket bloquant : `--parent`, `--blocking`).
- Prendre : un ticket bloqué par un ticket ouvert ne se prend pas ; ce qui bloque est nommé.
- Trier : les tickets bloqués (`is:blocked`) que leur statut dit prêts, et les préalables demandés par le dépôt qui
  manquent, sont signalés.

## 1.0.1 · 04/12/2026

- Recherche de doublons avant de créer un ticket : issues et PR ensemble (`gh search issues --include-prs`),
  formulations variées (singulier et pluriel, synonymes, mots du code) dans chaque langue du dépôt, car la recherche
  de GitHub ne les rapproche pas ; les recherches faites et les résultats proches sont dits à la personne.

## 1.0.0 · 04/12/2026

- Première version : créer, prendre, finir et trier les tickets d'un dépôt GitHub selon ses propres conventions
  (modèles d'issues, labels et leurs descriptions, `CONTRIBUTING.md`, modèle de PR, consignes des agents).
- `scripts/ticket.mjs` : lit un ticket en quelques lignes (type, labels, assignés, champs, statut dans le projet) et
  règle son type, un champ de son projet (Status…) ou un champ de ticket de l'organisation (Priority…), par leurs
  noms ; ajoute le ticket au projet s'il n'y est pas.
- Écritures distantes annoncées et soumises à l'accord de la personne ; un agent lancé par une plateforme s'arrête aux
  commits.
