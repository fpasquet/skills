# skills

> Skills d'agents à part de la conception : **tickets GitHub** gérés selon les conventions du dépôt visé.

La conception d'interface (directions, specs UI maquettées, prototype cliquable, audit), le **cahier des charges** et le design system de l'application vivent dans le dépôt [`fpasquet/screenspec`](https://github.com/fpasquet/screenspec), qui a repris `specs-ui`, `prototype-ui`, `design-system` et `requirements-doc`.

Un _skill_ est un ensemble d'instructions réutilisables qui étend les capacités d'un agent : un dossier, un fichier `SKILL.md`, et au besoin des références, des gabarits et des scripts. Ce dépôt s'installe avec le CLI [`skills`](https://github.com/vercel-labs/skills), qui suit la [spécification Agent Skills](https://agentskills.io) et installe les skills pour la plupart des agents de code (Claude Code, Cursor, Codex, opencode…).

## ⚡ Démarrage rapide

```bash
# Lister les skills disponibles sans rien installer
npx skills add <source> --list

# Installer dans le projet courant, pour un agent précis, ou globalement pour tous vos projets
npx skills add <source> --skill github-tickets
npx skills add <source> --skill github-tickets -a claude-code
npx skills add <source> --skill github-tickets -g

# Mettre à jour les skills installés
npx skills update
```

`<source>` vaut `<compte>/skills` depuis GitHub, ou le chemin d'une copie locale du dépôt (`~/www/skills`).

| Portée | Option     | Emplacement                                                      |
| ------ | ---------- | ---------------------------------------------------------------- |
| Projet | _(défaut)_ | `./<agent>/skills/`, à ignorer dans git : réinstallé depuis `skills-lock.json` |
| Global | `-g`       | `~/<agent>/skills/`, disponible dans tous vos projets             |

Une installation en portée projet écrit un `skills-lock.json` à la racine du projet. C'est lui qu'on versionne, et non les copies : toute l'équipe et la CI réinstallent les mêmes versions. Pour figer une version, épingler un commit ou un tag dans la source ; `skills-lock.json` garde alors une `ref` par skill :

```bash
npx skills add <compte>/skills#<commit> --skill github-tickets -a claude-code -y --copy
```

Pour réinstaller depuis `skills-lock.json` (clone neuf, CI), `npx skills experimental_install` ne remplit que `.agents/skills/`. Un agent qui lit son propre dossier, comme Claude Code (`.claude/skills/`), passe par un petit script du projet qui relance `add` pour chaque source épinglée :

```js
// scripts/install-skills.mjs : skills de skills-lock.json, aux versions épinglées, dans .claude/skills/
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const { skills } = JSON.parse(readFileSync('skills-lock.json', 'utf8'));
const groups = new Map();
for (const [name, { source, ref }] of Object.entries(skills)) {
  if (!ref) throw new Error(`${name} : pas de ref dans skills-lock.json, épingler un commit`);
  const key = `${source}#${ref}`;
  groups.set(key, [...(groups.get(key) ?? []), name]);
}
for (const [source, names] of groups) {
  const args = ['-y', 'skills', 'add', source, '--skill', ...names, '-a', 'claude-code', '-y', '--copy'];
  execFileSync('npx', args, { stdio: 'inherit' });
}
```

Le lancer avant toute commande qui appelle un script de skill (par exemple en tête de `npm run specs:build`), et ignorer `.claude/skills/` et `.agents/` dans git. Pour ne pas recloner à chaque appel, noter l'empreinte (`computedHash`) des skills installés et ne réinstaller que lorsqu'elle diffère de celle de `skills-lock.json`.

### Skills partis dans screenspec

| Skill | Dernière version ici | Remplacée par |
| --- | --- | --- |
| `requirements-doc` | 4.2.0 | 4.3.0 de screenspec, au comportement identique |
| `design-system` | 1.3.1 | 1.4.0 de screenspec, au comportement identique |

`npx skills add fpasquet/screenspec --skill requirements-doc design-system` met à jour leur source dans `skills-lock.json`. La dernière version de `requirements-doc` d'ici reste installable à son commit :

```bash
npx skills add fpasquet/skills#41e080a539831cae8180d9c2162bcec75509d5c9 --skill requirements-doc
```

`specs-ui` 3.15.0 et `prototype-ui` 2.7.0, les dernières versions de ce dépôt, restent installables à leur dernier commit, par exemple pour `migrate-layout.mjs`, qui réorganise un projet suivant l'ancienne disposition :

```bash
npx skills add fpasquet/skills#c35fa33a6c2c2555390dc4d883e642c93682c0e0 --skill specs-ui prototype-ui
```

## 📦 Skills disponibles

| Skill                                               | Version | Description |
| --------------------------------------------------- | ------- | ----------- |
| [`github-tickets`](skills/github-tickets/README.md) | 1.1.2   | Tickets GitHub selon les conventions du dépôt : créer au format des modèles, prendre, finir (PR en brouillon), trier ; type, statut et priorité dans le projet |

`github-tickets` s'utilise depuis Claude Code ou un autre agent de code, pas depuis le chat claude.ai : il passe par `gh` et `git`.

## 📂 Architecture du dépôt

```text
skills/
├── .github/workflows/ci.yml   # validation, découverte par le CLI, lint
├── scripts/
│   └── validate-skills.mjs    # validation locale, sans dépendance
├── package.json               # outillage de lint uniquement
└── skills/
    └── github-tickets/
        ├── SKILL.md           # instructions lues par l'agent
        ├── README.md          # documentation lue par les humains
        ├── CHANGELOG.md       # historique des versions
        ├── references/        # détails lus à la demande par l'agent
        ├── templates/         # gabarits copiés dans le projet
        └── scripts/           # scripts Node lancés par l'agent (aucune dépendance)
```

Chaque skill porte trois documents, chacun pour un public :

| Fichier        | Public      | Contenu                                                  |
| -------------- | ----------- | -------------------------------------------------------- |
| `SKILL.md`     | l'agent     | La méthode à suivre quand le skill est activé            |
| `README.md`    | les humains | Ce que fait le skill, installation, exemples, contenu    |
| `CHANGELOG.md` | les humains | Ce qui a changé à chaque version                         |

Le CLI découvre les skills dans `skills/<skill>/`, sans configuration ni manifeste. Il les sélectionne par leur `name`, dans un espace de noms plat partagé avec les autres dépôts installés.

## ➕ Ajouter ou modifier un skill

```bash
mkdir -p skills/mon-skill
$EDITOR skills/mon-skill/SKILL.md      # instructions pour l'agent
$EDITOR skills/mon-skill/README.md     # documentation pour les humains
$EDITOR skills/mon-skill/CHANGELOG.md  # première entrée : ## 1.0.0 · date
npm run validate
```

Un `SKILL.md` minimal :

```markdown
---
name: mon-skill
description: >
  Ce que fait le skill et quand l'utiliser, avec les formulations qui doivent le déclencher.
metadata:
  author: fpasquet
  version: "1.0.0"
---

# Mon skill

Méthode à suivre par l'agent quand le skill est activé.
```

Règles vérifiées par la validation :

- `name` identique au nom du dossier : `[a-z0-9-]`, 64 caractères au plus ;
- frontmatter limité aux champs de la spec : `name`, `description`, `allowed-tools`, `license`, `compatibility`, `metadata` ;
- `description` en bloc plié (`>`) : un `:` suivi d'un espace dans une valeur non quotée rend le YAML invalide, et le CLI ignore alors le skill **sans message d'erreur** ;
- `metadata.version` égale à la dernière entrée du `CHANGELOG.md` : toute modification d'un skill ajoute une entrée et monte la version ([SemVer](https://semver.org/lang/fr/)) ;
- `README.md` et `CHANGELOG.md` présents, scripts sans erreur de syntaxe.

C'est la `description`, et elle seule, qui décide quand l'agent active le skill : elle décrit le _quand_ autant que le _quoi_.

Documentation, instructions et textes produits sont en français. Le code des scripts est en anglais, ses commentaires en français.

## ✅ Validation

```bash
npm run validate           # structure, frontmatter, nommage, versions, syntaxe des scripts
npx skills add . --list    # découverte réelle par le CLI
npm ci && npm run lint:md  # lint Markdown (npm run lint:md:fix corrige)
```

La CI rejoue les trois sur chaque push et chaque PR. `--list` est le contrôle qui compte : lui seul prouve qu'un agent verra le skill.

## 🤝 Contribution

- **Branches** : `feat/`, `fix/`, `docs/`, `refactor/`, `chore/`
- **Commits** : [Conventional Commits](https://www.conventionalcommits.org/), en anglais, avec le skill en portée : `feat(github-tickets): …`
- **Versions** : une entrée de `CHANGELOG.md` et `metadata.version` mis à jour dans le même commit

Les instructions destinées aux agents qui modifient ce dépôt sont dans [`AGENTS.md`](AGENTS.md).
