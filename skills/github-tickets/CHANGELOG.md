# Journal des versions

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
