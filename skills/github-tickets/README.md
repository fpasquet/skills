# github-tickets

Skill qui prend en charge les gestes répétés autour des tickets d'un dépôt GitHub, **selon les conventions du dépôt** : ses
modèles d'issues, ses labels, son `CONTRIBUTING.md`, son modèle de PR, les consignes de ses agents (`AGENTS.md`,
`CLAUDE.md`) et le projet GitHub qui suit ses tickets. Le skill n'apporte aucune convention : un dépôt sans modèles ni
projet garde des tickets simples.

## Quatre modes

| Mode | Ce qu'il fait |
|---|---|
| **Créer** | Cherche un doublon, choisit le modèle, rédige le ticket au format du formulaire (critères d'acceptation compris), propose type, labels et priorité, puis le crée et l'ajoute au projet après accord. Utile parce que les formulaires d'issues n'existent que dans l'interface web. |
| **Prendre** | Vérifie que le ticket peut être pris, l'assigne, le passe en cours, crée la branche (ou un worktree) et fait de ses critères la liste de travail. |
| **Finir** | Vérifie chaque critère, lance les contrôles du dépôt et commitlint, rédige la PR depuis le modèle (`Fixes #n`), l'ouvre en brouillon après accord et passe le ticket en revue. |
| **Trier** | Propose type, labels et priorité pour les tickets qui en manquent, et applique après validation. |

Chaque écriture sur GitHub (ticket, branche poussée, PR) est annoncée et attend l'accord de la personne. Le skill ne
marque jamais une PR comme prête pour la revue et ne la fusionne jamais. Un agent lancé par une plateforme, sans personne au clavier,
s'arrête aux commits : la plateforme publie.

## Installation

```bash
npx skills add <compte>/skills --skill github-tickets -a claude-code
```

Prérequis : [GitHub CLI](https://cli.github.com) connecté (`gh auth login`), avec la portée `project` pour régler les
champs d'un projet (`gh auth refresh -s project`) ; Node 18+ ; git.

## Exemples

- « Ouvre un ticket : le bouton d'export ne fait rien sur mobile. »
- « Je prends le #42. »
- « J'ai fini le #42, prépare la PR. »
- « Trie les tickets du backlog qui n'ont pas de priorité. »

## Le script

`scripts/ticket.mjs` lit un ticket et ses liens (parent, sous-tickets, tickets qui le bloquent ou qu'il bloque), et
règle ce que `gh issue edit` ne sait pas toujours régler, par les noms des champs et options :

```bash
node scripts/ticket.mjs show 42
node scripts/ticket.mjs set 42 Status="In progress"
node scripts/ticket.mjs set 42 Type=Bug Priority=High --project mon-org/3
```

- **Type** : le type du ticket (Bug, Feature, Task…), défini par l'organisation.
- **Champ du projet** (Status, ou tout champ à options, texte, nombre ou date) : le ticket est ajouté au projet s'il n'y
  est pas.
- **Champ de ticket de l'organisation** (Priority…) : réglé sur le ticket lui-même.

Le projet s'indique par `--project <propriétaire>/<numéro>` ou `GITHUB_TICKETS_PROJECT` ; un ticket déjà dans un seul
projet n'en a pas besoin. Aucune dépendance : le script passe par `gh api graphql`.

## Contenu

```text
github-tickets/
├── SKILL.md            méthode suivie par l'agent
├── README.md           ce fichier
├── CHANGELOG.md        versions
└── scripts/ticket.mjs  lecture et réglage du type et des champs d'un ticket
```
