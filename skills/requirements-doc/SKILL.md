---
name: requirements-doc
description: >
  Rédige un cahier des charges, publié en page HTML (sommaire, recherche par identifiant,
  diagrammes) et livré en Markdown, à partir de specs UI et fonctionnelles (projet du skill ui-specs
  de screenspec) : périmètre, rôles, spécifications par fonctionnalité avec critères d'acceptation,
  identité visuelle, exigences non fonctionnelles, architecture, stack, infrastructure, risques.
  L'architecture est déduite des specs, proposée en options puis validée. Utiliser dès que la
  personne parle de cahier des charges, CDC, spécifications techniques, dossier de conception,
  document pour les devs, architecture ou stack à partir des specs, fonctionnalités réorganisées
  dans les specs, export des exigences vers l'application, changements du cahier des charges sur
  une branche, couverture des critères par tests, réflexion avant de trancher, dossier technique lu
  dans le code ou calculateur, même sans prononcer le mot « cahier des charges ».
metadata:
  author: fpasquet
  version: "4.2.0"
---

# Cahier des charges à partir des specs

Ce skill part d'un projet de specs (skill `ui-specs` du dépôt `fpasquet/screenspec`, et le prototype du skill `ui-prototype` s'il existe) et produit le **cahier des charges** de l'équipe de développement. Les sources sont en Markdown, une par partie. Le build les assemble en deux formats :

- un document **Markdown**, pour un outil de documentation, et dont la partie utile au code s'**exporte** vers le dépôt de l'application (étape 6) ;
- une **page HTML**, publiée comme artifact ou sur un site statique : sommaire qui suit la lecture, recherche par identifiant, pastilles RF / CA / NF / DT / RQ, diagrammes, thème clair et sombre, boutons « Copier le Markdown », pour le document entier ou une partie. La partie fonctionnelle et UI vient des specs **par extraction** (aucune réécriture), la partie technique (architecture, stack, infrastructure) est **proposée puis validée** avec la personne. Le cahier des charges ne découpe pas en lots, ne chiffre pas et ne planifie pas les développements : ces décisions se prennent ailleurs, avec l'équipe.

Document et échanges en français. Code des scripts en anglais ; commentaires en français. `<skill>` désigne le dossier de ce skill. `<projet>` désigne le dossier du projet : `specs` quand les specs vivent dans l'application, ou son dossier dans un dépôt de specs (`references/emplacement.md` du skill `ui-specs`) ; les scripts se lancent depuis la racine du dépôt. Aucune dépendance : Node suffit.

**Dans le chat claude.ai** (pas d'outil Artifact multi-fichiers, bac à sable `/mnt/user-data/`) : lire d'abord `references/claude-ai.md` du skill `ui-specs`. Il remplace la reprise d'un projet et la publication décrites ici ; tout le reste s'applique.

## Économiser les tokens (à lire en premier)

Les specs d'un produit pèsent souvent plus d'1 Mo de HTML ; le cahier des charges, 150 à 300 Ko de Markdown. Règles :

1. **`<projet>/requirements/REQUIREMENTS.md` est la mémoire** : à lire en premier en reprise, en s'en contentant autant que possible. Elle contient l'avancement par source, les contraintes, les **décisions techniques DT** et ce qui reste à valider. La tenir à jour à la fin de chaque étape, sous 150 lignes.
2. **Ne jamais lire les sources des specs** (HTML ou MDX) : `extract.mjs` en tire la matière en Markdown dans `<projet>/requirements/sources/generated/` (environ 7 fois plus court). Le modèle principal lit `generated/inventaire.md` et `<projet>/ui/CONTEXTE.md`, puis seulement les extraits utiles des fonctionnalités (par morceaux).
3. **Ne jamais lire les documents assemblés** (`<projet>/requirements/requirements.md` et `.html`, nommés par `requirements.json` → `output`), ni `<projet>/requirements/publish/`, ni l'export de l'application (`export.mjs --check` indique s'il est à jour). Pour savoir ce qui a changé sur une branche, lire l'en-tête de `changes.md` (`build.mjs --changes`, étape 5) et la sortie du script, pas le détail. Travailler dans `<projet>/requirements/sources/` (une source par partie), puis lancer `build.mjs` et `check.mjs`.
4. **Un fichier par partie** : modifier une partie, c'est modifier sa source, pas relire le document.
5. **Déléguer au bon modèle** :

| Rôle | Modèle | Tâches |
|---|---|---|
| Conception | modèle principal | Cadrage, questions, architecture, stack, infrastructure, exigences non fonctionnelles, risques, présentation, relecture, publication |
| Rédaction | `sonnet` | Critères d'acceptation d'une fonctionnalité depuis `generated/feature-<feature>.md` (consigne : `references/redacteur.md`) ; un rédacteur par fonctionnalité, en parallèle |
| Exécution mécanique | `haiku` | Lancer `extract`, `build`, `check`, `export`, `trace` et rendre compte des résultats |

| Tâche | À lire |
|---|---|
| Toute étape | `REQUIREMENTS.md` |
| Plan, identifiants, style | `references/plan.md` |
| Architecture, stack, infrastructure | `references/architecture.md` |
| Réflexion, dossier technique, calculateur | `references/dossiers.md` |
| Emplacement des specs, export vers l'application | `emplacement.md` du skill `ui-specs`, puis l'étape 6 |
| PR de specs et PR de code | `developpements.md` §3 du skill `ui-specs` |
| Publication hors artifact, preview de PR | `publication.md` du skill `ui-specs` |
| Chat claude.ai | `claude-ai.md` du skill `ui-specs` |

## Étape 0 · Prérequis et préparation

Les livrables de la chaîne vivent dans le dossier du projet, dans l'application (`specs/`) ou dans un dépôt de specs : `<projet>/ui` (specs), `<projet>/prototype` (prototype), `<projet>/requirements` (ce cahier des charges). Un projet qui suit l'ancienne disposition (`specs-ui/`, `cdc/` à la racine, `cdc.json`, `CDC.md`) se réorganise d'abord avec `migrate-layout.mjs` de `specs-ui` 3.15.0, la dernière version publiée dans ce dépôt (voir son README) ; d'ici là, les scripts lisent encore `cdc.json`.

Il faut un projet de specs `ui-specs` (avec `sources/site.json`). Sinon, proposer d'abord les specs (skill `ui-specs`, à installer depuis `fpasquet/screenspec`). D'autres documents fonctionnels fournis par la personne (brief, notes) se lisent au cadrage et se citent en documents de référence.

```sh
node <skill>/scripts/init.mjs --specs <projet>/ui --out <projet>/requirements [--prototype <projet>/prototype]
```

Le script crée `<projet>/requirements/` (`requirements.json`, `REQUIREMENTS.md`, une source par partie avec les valeurs connues déjà remplies), un chapitre par fonctionnalité des specs dans `30-specs.md`, et lance l'extraction. Un dossier existant n'est pas écrasé : c'est une reprise.

## Étape 1 · Cadrage

Lire `<projet>/ui/CONTEXTE.md` et `<projet>/requirements/sources/generated/inventaire.md`. Puis demander avec **AskUserQuestion** les **contraintes** qui pèsent sur la technique : hébergement imposé ou souhaité, compétences de l'équipe (langages, frameworks), sécurité et conformité (SSO, données en UE, audit), volumes attendus, budget d'infrastructure, échéance. Toujours proposer une option « pas de contrainte ». Noter les réponses dans `REQUIREMENTS.md`.

## Étape 2 · Architecture, stack et infrastructure

Suivre `references/architecture.md` :

1. lire les **besoins techniques** dans les règles RF et les écrans (temps réel, événements externes, traitements longs, exécution isolée, secrets, multi-tenant…), chacun rattaché à sa règle ;
2. proposer **2 ou 3 options** par décision structurante, avec une recommandation, par AskUserQuestion (4 questions par série, 2 séries au plus) ;
3. noter chaque décision **DT-xx** dans `REQUIREMENTS.md`, puis rédiger `60-architecture.md`, `70-stack.md` et `80-infrastructure.md` (hébergement, environnements, réseau, conteneurs, CI/CD, IaC et secrets, observabilité, sauvegardes, sécurité, coûts).

Rien de technique ne s'écrit comme décidé sans validation : une recommandation non tranchée est notée « à valider ». Une question qui demande une analyse avant de trancher (coûts, faisabilité, plusieurs pistes) passe d'abord par une réflexion, et un sujet à expliquer en détail par un dossier (`references/dossiers.md`).

## Étape 3 · Partie fonctionnelle

- **Critères d'acceptation** : un rédacteur `sonnet` par fonctionnalité, en parallèle, avec `references/redacteur.md`, son fichier `generated/feature-<feature>.md` et la source `features/<feature>-criteres.md` à remplir. Lire leurs comptes rendus : une règle floue devient un point « À valider » ou une question à la personne.
- **Le modèle principal rédige** :
  - `10-presentation.md` ;
  - `20-utilisateurs.md` (matrice des rôles depuis les RF) ;
  - `40-interface.md` (principes, composants, cible et formats, accessibilité ; les tokens sont générés) ;
  - `50-exigences-non-fonctionnelles.md` (chiffrées, en reprenant d'abord les valeurs des specs).

## Étape 4 · Risques et décisions

Les risques **RQ-xx** vont dans `95-risques.md` (partie 9 ; les points ouverts des specs y sont inclus automatiquement), les décisions produit datées dans `99-annexes.md` (partie 10). Ce qui reste à livrer se lit dans les statuts d'implémentation de l'inventaire, quand les specs les suivent.

## Étape 5 · Construire, contrôler, publier

```sh
node <skill>/scripts/build.mjs <projet>/requirements
node <skill>/scripts/check.mjs <projet>/requirements
```

`check.mjs` signale :

- les parties manquantes ;
- les gabarits `{{…}}` non remplis ;
- les liens internes cassés (ancres en ASCII) ;
- les identifiants cités sans définition ;
- les fonctionnalités des specs absentes de la partie 3 ;
- les écrans de l'inventaire absents ;
- les diagrammes non refermés ;
- les identifiants en double.

Corriger jusqu'à ce qu'il ne reste aucun problème. Une note signale une partie d'avant la version 4.0.0 (lots, estimations, planning) : `regroup.mjs` la sort du document (« Réorganiser les fonctionnalités »).

Le build écrit trois fichiers :

- `<projet>/requirements/requirements.md` : le document Markdown ;
- `<projet>/requirements/requirements.html` : la page complète, ouvrable en local, avec les diagrammes rendus ;
- `<projet>/requirements/publish/requirements.html` : la même page sans enveloppe, pour l'outil Artifact (hors du dépôt git : elle se régénère).

On versionne les sources, `requirements.md`, `sources/generated/` et `.published.json` ; `requirements.html`, `publish/` et `changes.*` restent hors du dépôt (`.gitignore` donné dans `emplacement.md` §2 du skill `ui-specs`).

**Changements sur une branche** (revue d'une PR de specs, ou ce qui reste à développer) :

```sh
node <skill>/scripts/build.mjs <projet>/requirements --changes [<ref>]   # défaut : la branche par défaut (origin/HEAD)
```

Le build écrit aussi `changes.md` et `changes.html` : identifiant par identifiant (RF, CA, NF, DT, RQ), ce qui est ajouté, modifié (avant et après, mots changés surlignés dans la page), retiré ou supprimé depuis le point de départ de la branche, y compris les modifications qui ne sont pas encore dans un commit, puis le texte modifié hors identifiants, par section. Un identifiant supprimé est signalé : il ne doit jamais disparaître. `stage.mjs` du skill `ui-specs` reprend la page dans le site statique et l'en-tête dans le résumé de la PR.

**Publier.** Selon la publication choisie (`publication.md` du skill `ui-specs`) : sur un **site statique**, la CI construit et déploie (`requirements.json` → `url` note l'adresse) ; dans un **artifact**, ci-dessous.

Dans le chat claude.ai, publier la version autonome de `requirements.html` et livrer `requirements.md` (`claude-ai.md` §3 du skill `ui-specs`) au lieu de ce qui suit.

**Publier `<projet>/requirements/publish/requirements.html` avec l'outil Artifact** (`prepare-publish.mjs <projet>/requirements` indique s'il y a quelque chose à publier et vers quelle URL). Le titre vient de la balise `<title>`, et l'outil rend les diagrammes `mermaid` lui-même. Republier ce même fichier garde l'URL ; la noter dans `requirements.json` → `artifacts.requirements` et dans `REQUIREMENTS.md`, puis lancer `prepare-publish.mjs <projet>/requirements --confirm` (empreinte dans `.published.json`, à versionner). `--check` indique si l'artifact est en retard sur la page locale. La page ne peut pas faire télécharger de fichier (le lecteur l'interdit) : le Markdown se récupère par les boutons « Copier », ou dans le fichier `.md` local. Mettre à jour la version et le statut dans `00-titre.md` à chaque publication notable.

## Étape 6 · Exporter vers le dépôt de l'application

Depuis un **dépôt de specs**, l'export est la seule partie du cahier des charges que voit le code : ses risques et ses annexes n'ont rien à y faire. Quand les specs sont dans l'application, il est facultatif : le code, les agents et `trace.mjs specs/requirements` lisent le cahier des charges sur place (`sources/features/<feature>-criteres.md`, `sources/generated/feature-<feature>.md`). Un export y sert encore à donner un dossier court (`--to docs/requirements`, accepté dans le même dépôt hors de `specs/`), et se versionne dans la PR de code. L'application reçoit ce dont le code et ses tests ont besoin, en Markdown généré, un fichier par partie et par fonctionnalité :

```sh
node <skill>/scripts/export.mjs <projet>/requirements --to ../<app>/docs/requirements   # la première fois
node <skill>/scripts/export.mjs <projet>/requirements                                   # ensuite (requirements.json → export.to)
node <skill>/scripts/export.mjs <projet>/requirements --check                           # l'application est-elle à jour ?
```

- **Parties exportées** : `requirements.json` → `export.parts`, par défaut 10 à 80 (présentation, rôles, specs par fonctionnalité, interface, exigences non fonctionnelles, architecture, stack, infrastructure). Le titre, les risques et les annexes restent internes.
- **Rester interne dans une partie exportée** : encadrer le passage de `<!-- export:skip -->` et `<!-- /export:skip -->` (les coûts de 8.10, déjà encadrés dans le gabarit). Le script signale ce qui ressemble encore à un coût : lire ses notes avant le premier export (`--check` les affiche sans rien écrire), et quand une partie exportée change.
- **Produit** : `README.md` (version, liens des artifacts, contenu, écrans, règles des identifiants), un fichier par partie, `features/<feature>.md` par fonctionnalité (règles RF, écrans, statut, critères CA), et `export.json` (source, version, statut des écrans, empreinte de chaque fichier). Les liens internes sont réécrits vers le bon fichier ; ceux qui visent une partie non exportée restent en texte. Rien n'est réécrit quand rien n'a changé.
- **Dans l'application**, ces fichiers se versionnent dans le même changement que le code qu'ils concernent, et ne s'y modifient jamais : `trace.mjs --strict` signale un fichier modifié à la main.
- **Chemins** : `--to` se lit depuis le dossier courant, et `export.to` depuis le dossier du cahier des charges ; le script fait la conversion. Ce chemin relatif suppose le clone de l'application à côté du dépôt de specs : sinon, passer `--to`. Sont refusés, sauf `--force` : une destination hors d'un dépôt git de l'application (clone absent), ou un dossier existant qui ne vient pas d'un export.

## Specs modifiées

Relancer `extract.mjs <projet>/requirements` (la partie fonctionnelle se met à jour seule), puis `check.mjs` : il signale les nouveaux écrans absents et les liens cassés. Mettre à jour les critères des fonctionnalités touchées (rédacteur) et les risques ; noter la nouvelle version. Puis `export.mjs`, si l'application a un export.

## Réorganiser les fonctionnalités

Après `regroup.mjs` du skill `ui-specs`, qui a rangé les écrans dans leurs nouvelles fonctionnalités, ou pour reprendre un cahier des charges d'avant la version 4.0.0 (lots, estimations, planning) :

```sh
node <skill>/scripts/regroup.mjs <projet>/requirements --dry-run
node <skill>/scripts/regroup.mjs <projet>/requirements
```

- Les critères suivent leur écran vers le fichier de sa fonctionnalité (`features/<feature>-criteres.md`, depuis `features/` ou l'ancien `lots/`), sans renumérotation, et les règles gardent leur identifiant (`data-rf` des specs). Le script vérifie qu'aucun critère ne se perd : le code et les tests n'ont rien à changer.
- `30-specs.md` et le titre suivent les fonctionnalités. Une ancienne partie 9 (`90-lots.md`, `90-evolutions.md`) part dans `archive/`, et les risques et les annexes reprennent les numéros 9 et 10.
- Avant cette reprise, un ancien cahier des charges se construit toujours : l'inclusion `generated/lot-<nom>.md` lit `generated/feature-<nom>.md`, que l'extraction écrit désormais.
- Lire les avertissements (bloc sans écran connu, texte avant le premier écran), mettre à jour `REQUIREMENTS.md`, puis lancer `build.mjs` et `check.mjs`, et monter la version. `export.mjs` remplace dans l'application les fichiers des anciennes fonctionnalités, et l'ancien dossier `lots/`.

## Réflexions, dossiers et calculateurs

Trois livrables facultatifs, à côté du cahier des charges, qui préparent ou expliquent une décision sans la remplacer : une **réflexion** (`<projet>/reflexions/<sujet>.md`) analyse une question ouverte avant de la trancher, un **dossier** (`<projet>/dossiers/<sujet>.html`) explique un sujet technique lu dans le code, un **calculateur** (`<projet>/calculateurs/<sujet>.html`) chiffre un coût ou un dimensionnement. Contenu, en-tête et publication : `references/dossiers.md`. Les specs et le cahier des charges font foi.

## Maintenir pendant les développements

Le cahier des charges vit dans `<projet>/requirements/`, dans l'application ou dans un dépôt de specs, dont l'application reçoit alors l'export (étape 6). Il suit les specs, qui suivent l'implémentation (skill `ui-specs`, étape 7) ; dans l'application, ses changements passent par la PR de specs, jamais par la PR de code (`developpements.md` §3 du skill `ui-specs`). Un dossier suit le code de la même façon (`references/dossiers.md` §2). Les développeurs et le client lisent le document complet dans l'artifact ou sur le site statique.

**Identifiants stables.** Le code et les tests citent les identifiants **CA-…**, **RF-…** et **NF-…** : un identifiant ne change jamais de sens et n'est jamais réutilisé.

- Un nouveau critère prend le préfixe de sa fonctionnalité et le numéro suivant pour ce préfixe, même s'il s'insère au milieu de la liste. Après une réorganisation, une fonctionnalité mêle plusieurs préfixes (`CA-SESS-…`, `CA-APPS-…`) : ils ne changent jamais.
- Un critère abandonné reste, barré et marqué « Retiré (date, raison) ».
- Un critère modifié garde son numéro si la vérification reste la même ; sinon il est retiré et remplacé.

**Décisions techniques et ADR de l'équipe.** Les décisions **DT-…** se prennent dans le cahier des charges (`60-architecture.md`, 6.7) et arrivent toutes dans un seul fichier de l'export, `architecture.md`. Une décision prise pendant les développements peut s'écrire en ADR dans l'application (par exemple `docs/adr/`, un fichier par décision, écrit à la main), jamais dans le dossier de l'export. Un ADR qui remplace une DT se reporte dans le cahier des charges : la DT reste, marquée « Remplacée par ADR-… (date) », et l'export suivant le montre. Sans cela, l'export contredit le code.

**Traçabilité avec le code.** Un test cite le critère qu'il vérifie dans son nom (« CA-CONN-27 · refuse une clé d'API »).

```sh
node <skill>/scripts/trace.mjs <projet>/requirements [--code ../<app>/apps] [--write] [--strict]   # sur les sources (specs/requirements dans l'application)
node <skill>/scripts/trace.mjs docs/requirements [--strict]                                        # depuis l'application, sur l'export
```

`trace.mjs` donne, par fonctionnalité, les critères **testés**, seulement **référencés** dans le code, ou **non couverts**. Il signale les identifiants cités dans le code mais définis nulle part (critère retiré, faute de frappe) et les écrans « Livré » dans les specs dont des critères ne sont pas testés.

- **Code analysé** : `--code`, sinon `requirements.json` → `code`, sinon, pour des specs dans l'application (`specs/requirements`), tout le dépôt qui les contient, avec ou sans export ; sinon tout le dépôt git de l'export (`export.to`, même avant le premier export). Les dossiers des specs, du prototype et du cahier des charges sont exclus. Depuis un dépôt de specs sans `export.to`, rien n'est analysé, et le script le signale.
- **Sur l'export**, il lit les définitions et les statuts des écrans dans l'export lui-même : la CI de l'application n'a pas besoin du dépôt de specs, seulement de ce skill installé. Il signale aussi un fichier de l'export modifié à la main ; `--strict` sert à la CI.
- `--write` (sur les sources seulement, pas sur l'export) produit `sources/generated/couverture.md`, à inclure dans une annexe (`<!-- include: generated/couverture.md -->`) quand on veut publier l'avancement.

**À chaque évolution** : réextraire, mettre à jour les critères touchés, `build` (`--changes` pour la relire), `check`, `trace`, monter la version dans `00-titre.md`, publier, versionner avec les specs (sources, Markdown construit, `.published.json`), puis, s'il y a un export, lancer `export.mjs` et versionner le résultat avec le code concerné (dans la PR de code, quand les specs sont dans l'application).
