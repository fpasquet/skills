# requirements-doc

Skill qui produit le **cahier des charges** d'une équipe de développement. Il est livré en Markdown, et publié comme artifact ou sur un site statique sous forme de page HTML lisible : sommaire, recherche par identifiant, diagrammes, copie du Markdown. Il part de specs UI et fonctionnelles (skill `ui-specs` du dépôt [`fpasquet/screenspec`](https://github.com/fpasquet/screenspec), et du prototype `ui-prototype` s'il existe) et couvre :

- spécifications fonctionnelles et UI par fonctionnalité, avec critères d'acceptation ;
- identité visuelle ;
- exigences non fonctionnelles ;
- architecture ;
- stack technique ;
- infrastructure et exploitation ;
- risques et points ouverts.

Il ne découpe pas en lots, ne chiffre pas et ne planifie pas les développements.

Il produit aussi les réflexions qui préparent une décision, les dossiers qui expliquent un sujet technique lu dans le code et les calculateurs de coûts ou de dimensionnement.

Le cahier des charges vit avec les specs et le prototype : dans l'application (dossier `specs/`, où le code et ses tests le lisent sur place), ou dans un dépôt de specs, dont l'application reçoit un **export** (règles et critères d'acceptation par fonctionnalité, exigences non fonctionnelles, architecture et stack, en Markdown généré, sans les risques ni les annexes). Les tests citent les critères (`CA-CONN-27`), et la CI de l'application mesure leur couverture, sur les sources ou sur l'export.

Sur une branche, `build.mjs --changes` indique ce qui a changé, identifiant par identifiant (critères ajoutés, modifiés avec avant et après, retirés) : la PR de specs se relit sans parcourir tout le document, et l'équipe voit ce qu'il reste à développer.

## Installation

```bash
# Dans le projet courant (choix de l'agent en interactif)
npx skills add <source> --skill requirements-doc

# Globalement, pour tous vos projets
npx skills add <source> --skill requirements-doc -g
```

`<source>` vaut `<compte>/skills` depuis GitHub, ou le chemin d'une copie locale du dépôt (`~/www/skills`).

À installer avec `ui-specs`, dont il lit le projet :

```bash
npx skills add fpasquet/screenspec --skill ui-specs ui-prototype
npx skills add <source> --skill requirements-doc
```

Dans le dépôt de l'application, avec des specs dans un dépôt à part, il ne sert qu'à la traçabilité en CI (`trace.mjs` sur l'export).

## Exemples de demandes

- « Fais le cahier des charges à partir des specs. »
- « Prépare le document pour l'équipe de dev : architecture, stack et infrastructure. »
- « Mets à jour le cahier des charges après les derniers retours sur la fonctionnalité Sessions. »
- « Les écrans ont changé de fonctionnalité dans les specs : range le cahier des charges en conséquence. »
- « Exporte le cahier des charges dans le dépôt de l'application. »
- « Qu'est-ce qui change dans le cahier des charges sur cette branche ? »
- « Quels critères d'acceptation de la fonctionnalité Connexion ne sont pas encore testés ? »
- « Avant de choisir l'hébergement, compare les coûts des deux options dans une réflexion. »

## Contenu

| Chemin | Rôle |
|---|---|
| `SKILL.md` | Méthode : préparation, cadrage, architecture proposée puis validée, partie fonctionnelle, risques, contrôle, publication, export |
| `references/plan.md` | Les parties, leur source, les identifiants (RF, CA, NF, DT, RQ), le style |
| `references/architecture.md` | Lire les besoins techniques dans les specs, décisions à prendre, options, rédaction de l'architecture, de la stack et de l'infrastructure |
| `references/dossiers.md` | Réflexions, dossiers techniques et calculateurs : quand, contenu, en-tête, publication par `stage.mjs` de `ui-specs` |
| `references/redacteur.md` | Consigne des sous-agents qui rédigent les critères d'acceptation d'une fonctionnalité |
| `templates/sources/` | Une source Markdown par partie, avec gabarits `{{…}}` |
| `templates/memory.md` | Mémoire du cahier des charges (`REQUIREMENTS.md`) |
| `scripts/init.mjs` | Crée `<projet>/requirements/` depuis un projet de specs et lance l'extraction |
| `scripts/extract.mjs` | Specs (HTML ou MDX) → Markdown : inventaire, fonctionnalités (règles, écrans, parcours, règles d'écran, mobile), points ouverts, tokens |
| `scripts/regroup.mjs` | Range le cahier des charges sur les fonctionnalités des specs : critères par écran, partie 3, identifiants inchangés ; reprend un cahier des charges d'avant la 4.0.0 (lots, chiffrage, planning) |
| `scripts/build.mjs` | Assemble le document en Markdown et en page HTML (inclusions, ancres, sommaire, version à publier) ; `--changes [<ref>]` : changements depuis la branche de base |
| `scripts/changes.mjs` | Changements du cahier des charges entre une référence git et l'arbre de travail, par identifiant : `changes.md` et `changes.html` |
| `scripts/page.mjs` | Page HTML du document, commune au cahier des charges et à ses changements |
| `scripts/assemble.mjs` | Inclusions, ancres et ordre des sources, communs au build et à l'export |
| `scripts/export.mjs` | Export vers le dépôt de l'application : un fichier par partie et par fonctionnalité, index, manifeste, parties internes écartées, `--check` |
| `scripts/render.mjs` | Conversion Markdown → HTML sans dépendance (titres, listes, tableaux, diagrammes, pastilles et renvois d'identifiants) |
| `templates/page.html` | Page du cahier des charges : sommaire latéral, recherche, copie du Markdown, thème clair et sombre |
| `scripts/config.mjs` | Lecture de `requirements.json` (et de l'ancien `cdc.json`), chemin des specs |
| `scripts/specs.mjs` | Lecture du projet de specs : fonctionnalités, statuts, identifiants des règles |
| `scripts/prepare-publish.mjs` | Page à publier, `--confirm` après publication, `--check` : artifact en retard sur la page locale (rien à suivre sur un site statique seul) |
| `scripts/trace.mjs` | Traçabilité CA / RF / NF ↔ code et tests, depuis le dépôt de specs ou sur l'export dans l'application : couverture par fonctionnalité, identifiants inconnus, écrans livrés non testés, export modifié à la main |
| `scripts/check.mjs` | Parties manquantes, gabarits, liens, identifiants non définis, fonctionnalités et écrans couverts, doublons |

## Démarrage rapide

Depuis la racine du dépôt de specs, pour le projet `orbe` :

```sh
node requirements-doc/scripts/init.mjs --specs orbe/ui --out orbe/requirements --prototype orbe/prototype
node requirements-doc/scripts/build.mjs orbe/requirements
node requirements-doc/scripts/check.mjs orbe/requirements
node requirements-doc/scripts/export.mjs orbe/requirements --to ../orbe-app/docs/requirements
```

Dans la CI de l'application :

```sh
node requirements-doc/scripts/trace.mjs docs/requirements --strict
```

Aucune dépendance : Node 18+.
