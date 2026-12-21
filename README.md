# skills

> Skills d'agents pour passer des specs au code : **cahier des charges** pour l'équipe de développement, tiré des specs UI de [screenspec](https://github.com/fpasquet/screenspec), puis **design system** React (tokens, classes sémantiques, shadcn/ui, Storybook) qui reprend leur identité dans le code. S'y ajoutent des **tickets GitHub** gérés selon les conventions du dépôt.

La conception d'interface (directions, specs UI maquettées, prototype cliquable, audit) vit dans le dépôt [`fpasquet/screenspec`](https://github.com/fpasquet/screenspec), qui reprend `specs-ui` et `prototype-ui` sous les noms `ui-specs` et `ui-prototype`.

Un _skill_ est un ensemble d'instructions réutilisables qui étend les capacités d'un agent : un dossier, un fichier `SKILL.md`, et au besoin des références, des gabarits et des scripts. Ce dépôt s'installe avec le CLI [`skills`](https://github.com/vercel-labs/skills), qui suit la [spécification Agent Skills](https://agentskills.io) et installe les skills pour la plupart des agents de code (Claude Code, Cursor, Codex, opencode…).

## ⚡ Démarrage rapide

```bash
# Lister les skills disponibles sans rien installer
npx skills add <source> --list

# Là où vivent les specs (l'application, dossier specs/, ou un dépôt de specs) : specs et prototype, puis cahier des charges
npx skills add fpasquet/screenspec --skill ui-specs ui-prototype
npx skills add <source> --skill requirements-doc

# Dans le dépôt de l'application : design system, et traçabilité des critères en CI
npx skills add <source> --skill design-system requirements-doc

# Installer pour un agent précis, ou globalement pour tous vos projets
npx skills add <source> --skill requirements-doc -a claude-code
npx skills add <source> --skill requirements-doc -g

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
npx skills add <compte>/skills#<commit> --skill requirements-doc design-system -a claude-code -y --copy
```

`specs-ui` 3.15.0 et `prototype-ui` 2.7.0, les dernières versions de ce dépôt, restent installables à leur dernier commit, par exemple pour `migrate-layout.mjs`, qui réorganise un projet suivant l'ancienne disposition :

```bash
npx skills add fpasquet/skills#c35fa33a6c2c2555390dc4d883e642c93682c0e0 --skill specs-ui prototype-ui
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

### Dans le chat claude.ai

Les skills s'utilisent aussi depuis le chat claude.ai, sans Claude Code. Chaque skill s'importe en ZIP : Paramètres → Personnaliser → Skills → Ajouter → Importer un Skill. L'exécution de code doit être activée (Paramètres → Capacités).

```bash
cd skills && zip -rq ../requirements-doc.zip requirements-doc
```

Importer `requirements-doc` avec `ui-specs` de screenspec (même procédure, voir son installation) : dans ce mode, il reprend les scripts et les consignes de `ui-specs`, dont [`claude-ai.md`](https://github.com/fpasquet/screenspec/blob/main/shared/references/claude-ai.md). Le projet est conservé dans une archive `specs.zip`, à télécharger en fin de conversation et à joindre à la suivante, et le cahier des charges se livre en fichier HTML autonome.

Une nouvelle version d'un skill se réimporte de la même façon. Claude Code sur le web (claude.ai/code) garde le fonctionnement complet : dépôt git, artifacts multi-pages, réseau réglable.

## 📦 Skills disponibles

| Skill                                                   | Version | Description |
| ------------------------------------------------------- | ------- | ----------- |
| [`requirements-doc`](skills/requirements-doc/README.md) | 4.0.0   | Cahier des charges en Markdown et en page HTML : fonctionnel par fonctionnalité, architecture, stack, infrastructure, risques ; changements d'une branche, export vers l'application ; réflexions, dossiers techniques et calculateurs |
| [`design-system`](skills/design-system/README.md)       | 1.3.1   | Design system React : tokens, classes sémantiques (du projet ou de daisyUI), shadcn/ui sur Radix, Storybook ; création, maintenance, migration |
| [`github-tickets`](skills/github-tickets/README.md)     | 1.1.2   | Tickets GitHub selon les conventions du dépôt : créer au format des modèles, prendre, finir (PR en brouillon), trier ; type, statut et priorité dans le projet |

`requirements-doc` publie le cahier des charges comme un artifact claude.ai partageable, sur un site statique déployé par la CI avec les specs (une preview par PR), ou les deux ; dans le chat claude.ai, un fichier HTML autonome. `design-system` travaille dans le code de l'application : il s'utilise depuis Claude Code ou un autre agent de code, pas depuis le chat. `github-tickets` aussi : il passe par `gh` et `git`.

## 🔗 La chaîne de travail

```text
fpasquet/screenspec                                      fpasquet/skills
ui-directions ──► ui-specs ──► ui-prototype ──────────► requirements-doc
 identité          maquettes,    parcours câblés,         architecture, stack,
                   règles        scénarios de test        infrastructure
                      │
                      └─ tokens ────────────────────────► design-system
```

Les livrables vivent au choix **dans l'application** (dossier `specs/` du monorepo) ou dans un **dépôt de specs** séparé, dédié à un projet ou partagé entre plusieurs, et les skills fonctionnent de la même façon dans les deux cas. `<projet>` désigne le dossier des livrables d'un projet (`specs` dans l'application, `.` dans un dépôt dédié, `orbe/` dans un dépôt partagé) :

```text
orbe-app/                     # specs dans l'application
├── apps/…                    # le code, avec src/styles/tokens.css : copie des tokens des specs
└── specs/
    ├── ui/                   # specs : sources par écran, CONTEXTE.md (mémoire)
    ├── prototype/            # prototype : sources, PROTOTYPE.md (mémoire)
    └── requirements/         # cahier des charges : sources par partie, REQUIREMENTS.md (mémoire)

orbe-specs/                   # ou dépôt de specs dédié (specs/orbe/ dans un dépôt partagé) : ui/, prototype/, requirements/
orbe-app/docs/requirements/   # l'application reçoit alors l'export du cahier des charges
```

- **Dans l'application**, les specs passent par leur propre PR, qui ne touche que `specs/` et se relit sur sa preview et sa **vue des changements** (seuls les états d'écran ajoutés, modifiés ou retirés, avec leur version d'avant ; critères ajoutés ou modifiés du cahier des charges). Le code se développe sur une branche créée depuis la branche de specs, dans une PR empilée qui ne touche jamais `specs/` : chaque revue reste simple.
- **Dans un dépôt de specs**, les droits se gèrent à part (un client, plusieurs projets), et l'application reçoit un export.

`ui-prototype` et `requirements-doc` lisent `<projet>/ui/` ; le cahier des charges reprend aussi le prototype s'il existe. Chaque dossier garde une mémoire courte (`CONTEXTE.md`, `PROTOTYPE.md`, `REQUIREMENTS.md`) avec les adresses de lecture : une nouvelle session reprend là où la précédente s'est arrêtée.

Le détail est dans le dépôt screenspec : [`emplacement.md`](https://github.com/fpasquet/screenspec/blob/main/shared/references/emplacement.md) (emplacements, `.gitignore`, dépôt de specs), [`developpements.md`](https://github.com/fpasquet/screenspec/blob/main/skills/ui-specs/references/developpements.md) (PR de specs et PR de code) et [`publication.md`](https://github.com/fpasquet/screenspec/blob/main/shared/references/publication.md) (artifact ou site statique, CI et previews). Un projet qui suit l'ancienne disposition (`specs-ui/`, `prototype-ui/`, `cdc/` côte à côte) se réorganise avec `migrate-layout.mjs` de `specs-ui` 3.15.0 (version épinglée ci-dessus).

### Le design system de l'application

`design-system` copie dans l'application les tokens des specs (`<projet>/ui/tokens.css`), avec un commentaire de provenance, puis pose un thème shadcn/ui qui pointe vers ces tokens, des classes sémantiques et Storybook. Une couleur se change dans les specs, puis `tokens.mjs` recopie le fichier ; l'audit signale une copie modifiée à la main. Avec daisyUI, ses classes deviennent les classes sémantiques et son thème pointe vers les mêmes tokens. Le skill fonctionne aussi sans specs : il tire alors les tokens et les classes du code existant, ou migre un design system en place.

### Pendant les développements

Le code reçoit seulement ce dont il a besoin, en fichiers générés qui ne se modifient jamais sur place :

- **la copie des tokens** (`tokens.mjs`), dans la PR de code ;
- **l'export du cahier des charges** (`export.mjs`) : règles et critères d'acceptation par fonctionnalité, exigences non fonctionnelles, architecture, stack et infrastructure, en Markdown, un fichier par fonctionnalité, sans les risques ni les annexes. Nécessaire depuis un dépôt de specs, facultatif quand les specs sont dans l'application.

Les specs suivent l'implémentation :

- **statut par écran** dans les specs (À développer, En cours, À faire évoluer, Livré, Écart), repris dans le cahier des charges et dans l'export ; une vue ne montre que ce qui reste à développer et les écarts ;
- **traçabilité** : les tests citent les critères d'acceptation (`CA-CONN-27`), et `trace.mjs` mesure la couverture dans la CI de l'application, sur `specs/requirements` ou sur l'export ;
- **un écart** se tranche, puis se reporte dans les specs, le prototype et le cahier des charges, jamais dans la PR de code : sur la branche de specs, dans une PR de specs ultérieure, ou dans le dépôt de specs ; l'export et les tokens se régénèrent dans la PR de code ;
- **fraîcheur** : `export.mjs --check` pour l'application, `tokens.mjs --check` pour les tokens, `prepare-publish.mjs --check` pour les artifacts, `drift.mjs` pour le prototype.

## 📂 Architecture du dépôt

```text
skills/
├── .github/workflows/ci.yml   # validation, découverte par le CLI, lint
├── scripts/
│   └── validate-skills.mjs    # validation locale, sans dépendance
├── package.json               # outillage de lint uniquement
└── skills/
    └── requirements-doc/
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
- **Commits** : [Conventional Commits](https://www.conventionalcommits.org/), en anglais, avec le skill en portée : `feat(requirements-doc): …`
- **Versions** : une entrée de `CHANGELOG.md` et `metadata.version` mis à jour dans le même commit

Les instructions destinées aux agents qui modifient ce dépôt sont dans [`AGENTS.md`](AGENTS.md).
