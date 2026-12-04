# Où vivent les specs

Consignes communes aux skills de la chaîne (`specs-ui`, `prototype-ui`, `requirements-doc`) et à `design-system` sur l'endroit où vivent les livrables, et sur la façon de les relire et de les faire suivre par le code. Deux emplacements, au choix de la personne, et les skills fonctionnent de la même façon dans les deux :

- **dans l'application** : un dossier `specs/` à la racine de son dépôt (monorepo). Les specs se relisent dans leur propre PR, avec une preview et la vue des seuls changements, et le code suit dans une PR à part (§3) ;
- **dans un dépôt de specs**, séparé du code : dédié à un projet, ou partagé entre plusieurs. L'application en reçoit un export et une copie des tokens (§4).

Dans les deux cas, les livrables se lisent dans un **artifact** claude.ai, sur un **site statique** déployé par la CI (bucket derrière IAP, par exemple), ou les deux : `hebergement.md`.

## 1. Choisir

| | Dans l'application (`specs/`) | Dépôt de specs |
|---|---|---|
| Revue | PR de specs dans le dépôt de l'application, preview et vue des changements ; PR de code empilée dessus | PR dans le dépôt de specs ; l'application reçoit ensuite l'export |
| Agents de code | lisent `specs/` directement, sans clone voisin | clone voisin ou export (`docs/requirements/`) |
| Droits de lecture | ceux du code : quiconque lit le code lit aussi le chiffrage du cahier des charges | réglés à part : un client ou une autre équipe sans accès au code |
| Projet | une application | sans code encore, ou plusieurs projets dans un dépôt partagé |

Recommandation : **dans l'application** pour un produit dont le code existe et dont l'équipe de développement relit les specs ; **dépôt de specs** avant tout code, ou quand le client relit le dépôt, ou pour regrouper plusieurs projets. Ne pas trancher à la place de la personne : la question se pose avec une option recommandée, l'emplacement déjà connu (dossier `specs/` de l'application, dépôt de specs nommé ou cloné à côté) s'il y en a un.

## 2. Structure

`<projet>` désigne, dans les consignes des skills, le dossier qui contient les livrables d'un projet : `specs` dans l'application, la racine d'un dépôt de specs dédié (`.`), ou son dossier dans un dépôt partagé (`orbe/`). La disposition est la même partout, et un dossier passe de l'un à l'autre tel quel (§8).

```text
orbe-app/                     specs dans l'application : <projet> vaut specs
├── apps/…, packages/…        le code
└── specs/
    ├── README.md             livrables, adresses de lecture, commandes
    ├── ui/                   specs (skill specs-ui) : sources, CONTEXTE.md, site/.published.json
    ├── prototype/            prototype (skill prototype-ui), facultatif
    ├── requirements/         cahier des charges (skill requirements-doc), facultatif
    ├── reflexions/           analyses d'une question ouverte, avant de la maquetter, facultatif
    ├── dossiers/             un sujet précis, détaillé et lu dans le code (pages HTML), facultatif
    └── calculateurs/         pages interactives de calcul, facultatif

orbe-specs/                   dépôt de specs dédié : <projet> vaut .
├── README.md, ui/, prototype/, requirements/

specs/                        dépôt de specs partagé : <projet> vaut orbe, atlas…
├── README.md                 index : projets, adresses de lecture, dépôts des applications
├── orbe/                     ui/, prototype/, requirements/
└── atlas/…
```

- **Les scripts se lancent depuis la racine du dépôt**, avec le dossier du livrable : `node <skill>/scripts/build.mjs specs/ui` dans l'application, `build.mjs ui` dans un dépôt dédié, `build.mjs orbe/ui` dans un dépôt partagé. Les chemins entre livrables d'un même projet (`../ui`) ne changent pas.
- **Les skills** s'installent dans ce dépôt (portée projet, avec `skills-lock.json`) ou globalement (`-g`).

Le `.gitignore` écarte ce qui se reconstruit (préfixe `specs/` dans l'application, `**/` dans un dépôt de specs) :

```gitignore
specs/ui/site/*
!specs/ui/site/.published.json
specs/prototype/site/*
!specs/prototype/site/.published.json
specs/prototype/node_modules/
specs/requirements/requirements.html
specs/requirements/publish/
specs/requirements/changes.*
```

## 3. Specs dans l'application : une PR de specs, puis une PR de code

Une PR mélangée se relit mal : des centaines de lignes de HTML de maquettes noient le code, et le métier ne relit pas du code. Les specs et le code passent donc par **deux PR**, et la seconde est empilée sur la première.

**PR de specs** : ne touche que `specs/`.

1. Partir de la branche principale à jour. Nommer la branche selon la convention du dépôt (`docs/specs-<sujet>`, ou `specs/<sujet>`), titre de PR en Conventional Commits (`docs(specs): …`). Le nom n'a pas d'effet sur la CI : la portée se lit dans les fichiers (`pr-scope.mjs`), et une preview porte le numéro de la PR (`pr-<n>/`).
2. Modifier les specs (skills de la chaîne), reconstruire, contrôler. Un écran ajouté ou retouché prend le statut `todo` ou `change` (`specs-ui`, étape 7) : la PR dit ce qui reste à développer.
3. Avant d'ouvrir la PR : `node <skill>/scripts/pr-scope.mjs specs --strict` (skill `specs-ui`) doit répondre `specs`. La description de la PR donne le lien de la preview et le résumé des changements (`site/_changes/summary.md`, ou `changes.md` de `stage.mjs`), que la CI peut publier elle-même (`hebergement.md` §4).
4. Les relecteurs lisent la **vue des changements** (`build.mjs specs/ui --changes`) : seuls les états d'écran ajoutés, modifiés ou retirés, avec leur version d'avant et les textes modifiés ; et les changements du cahier des charges (`build.mjs specs/requirements --changes` du skill `requirements-doc`). Leurs retours passent par le bouton « Retours » ou les commentaires de la PR.

**PR de code** : ne touche pas `specs/`.

1. Créer la branche **depuis la branche de specs** (`git switch -c feat/<sujet> docs/specs-<sujet>`), et ouvrir la PR **vers la branche de specs** : son diff ne montre que le code. `pr-scope.mjs specs --base docs/specs-<sujet>` répond `code`.
2. Elle porte le code, les tests (qui citent les critères CA), la copie des tokens si l'identité change (`tokens.mjs` du skill `design-system`) et, s'il y en a un, l'export du cahier des charges (§5).
3. La PR de specs se fusionne d'abord. GitHub retarge alors la PR de code vers la branche principale si la branche de specs est supprimée à la fusion (réglage « Automatically delete head branches ») ; sinon, changer sa base à la main. Après une fusion **squash** de la PR de specs, rebaser la branche de code pour retirer les commits de specs qu'elle porte encore : `git rebase --onto origin/main docs/specs-<sujet> feat/<sujet>` (avec la branche de specs locale, d'avant sa suppression), puis `git push --force-with-lease`, avec l'accord de la personne.

**Statuts et écarts pendant l'implémentation** : jamais dans la PR de code.

- PR de specs encore ouverte : commiter sur la branche de specs (écart tranché, statut `doing`), puis rebaser la branche de code dessus (`git rebase docs/specs-<sujet>` depuis la branche de code).
- PR de specs fusionnée : une petite PR de specs qui cite la PR de code (« E5 livré, orbe-app#123 » ; « aligné sur l'implémentation, orbe-app#123 »). Les statuts `done` de plusieurs PR de code se regroupent volontiers dans une seule.

**Branche mélangée** (une PR qui touche les deux) : la séparer avant de l'ouvrir. Depuis la branche principale, `git switch -c docs/specs-<sujet>`, `git checkout <branche> -- specs`, commit ; puis la branche de code depuis la branche de specs, `git checkout <branche> -- . ':!specs'`, commit. Vérifier les deux avec `pr-scope.mjs`.

**Dans la CI de l'application** : `pr-scope.mjs specs --base origin/<base de la PR> --strict` refuse une PR mélangée, et sa sortie (`scope=specs`) décide du déploiement de la preview (`hebergement.md` §4).

L'`AGENTS.md` (ou `CLAUDE.md`) de l'application le dit en quelques lignes : « Specs, prototype et cahier des charges : `specs/` (voir `specs/README.md`), la référence fonctionnelle. Une PR de specs ne touche que `specs/` ; le code part d'une branche créée depuis la branche de specs, dans sa propre PR vers elle, et ne touche jamais `specs/`. Un écart ou un statut se reporte sur la branche de specs, ou dans une PR de specs qui suit. »

## 4. Specs dans un dépôt de specs

- **Clones côte à côte** (`~/www/orbe-specs` ou `~/www/specs`, et `~/www/orbe-app`) : les chemins relatifs le supposent. C'est le cas de `requirements.json` → `export.to`, de `sources/site.json` → `assets` quand il pointe vers les images de l'application, et du chemin noté dans la mémoire du design system. Ailleurs, passer les chemins en option.
- **Claude Code sur le web** : une session peut ouvrir les deux dépôts. Les ouvrir ensemble quand le travail touche les deux (export, tokens, écart pendant les développements).
- **Depuis l'application**, un agent trouve les specs par `docs/requirements/README.md` (dépôt, dossier, adresses de lecture) et par la mémoire du design system. L'`AGENTS.md` de l'application y renvoie en une ligne : « Specs, prototype et cahier des charges : dépôt de specs `<dépôt>`, dossier `<projet>` ; exigences exportées dans `docs/requirements/` (voir son README), à ne pas modifier ici. »
- **Images du produit** : `site.json` → `assets` peut pointer vers le clone de l'application (`../../orbe-app/apps/web/public/assets` depuis un dépôt dédié, un `../` de plus depuis un dépôt partagé), mais le build dépend alors de ce clone. Pour un dépôt de specs qui se construit seul, copier les images citées dans `<projet>/ui/assets/`. Dans l'application, `site.json` → `assets` vise directement le dossier public (`../../apps/web/public/assets`).
- **Revue** : les PR du dépôt de specs se relisent aussi avec la vue des changements et une preview (`hebergement.md`).

## 5. Ce que reçoit le code

| Dans le code | D'où | Commande |
|---|---|---|
| `<styles>/tokens.css` : copie des tokens, avec sa provenance | `<projet>/ui/tokens.css` | `tokens.mjs` du skill `design-system`, dans la PR de code |
| `docs/requirements/` : règles et critères par groupe, exigences non fonctionnelles, architecture, stack | cahier des charges | `export.mjs` du skill `requirements-doc` : nécessaire depuis un dépôt de specs, **facultatif** dans l'application |

- **Specs dans l'application** : le code, les agents et `trace.mjs specs/requirements` lisent le cahier des charges sur place (`specs/requirements/sources/lots/<groupe>-criteres.md`, `sources/generated/lot-<groupe>.md`), sans export. Un export reste possible pour donner aux agents un dossier court et sans chiffrage (`export.mjs specs/requirements --to docs/requirements`), dans la PR de code. La copie des tokens reste une copie : l'identité modifiée dans la PR de specs ne change l'application qu'avec la PR de code.
- Des specs qui déclarent daisyUI (`sources/site.json` → `daisyui`) ne donnent rien de plus à copier : `scaffold.mjs --specs` du skill `design-system` en déduit les classes et la version de daisyUI.
- Rien d'autre : ni maquettes, ni prototype, ni chiffrage dans le code. L'export et la copie sont générés et ne se modifient jamais à la main : `trace.mjs --strict` (sur l'export) et l'audit du design system (sur les tokens) le signalent.
- Les ADR que l'équipe écrit pendant les développements restent dans le code, hors du dossier de l'export. Un ADR qui remplace une décision DT du cahier des charges s'y reporte (`requirements-doc`, « Maintenir pendant les développements »).

## 6. Pendant les développements

- **Le code ne modifie pas les specs.** Un écart se tranche comme à l'étape 7 de `specs-ui`, puis se reporte dans les specs : sur la branche de specs ou dans une PR de specs (§3), ou dans le dépôt de specs, dans un commit qui cite la PR de code.
- **L'export et les tokens suivent**, dans la PR de code si elle est encore ouverte (la demander si elle n'est pas connue), sinon dans une PR suivante.
- **Les statuts d'écran** (À développer, En cours, À faire évoluer, Livré, Écart) se tiennent dans les specs, et changent dès qu'on apprend qu'un écran avance. La vue `build.mjs … --status` montre ce qui reste à développer et les écarts.
- **Ordre** : specs, prototype, cahier des charges, publication (artifact ou site statique), puis code, export et tokens.

## 7. Partager

- Le client et l'équipe lisent les livrables dans un **artifact** ou sur le **site statique** (`hebergement.md`) ; le dépôt fait foi. Un artifact perdu se republie (`prepare-publish.mjs … --all`), un site se redéploie.
- **Version figée** : à chaque validation, poser un tag (`git tag cdc-1.0`, `specs/cdc-1.0` dans l'application, `orbe/cdc-1.0` dans un dépôt partagé) et, pour un livrable contractuel, joindre la version autonome (`bundle.mjs`) et `requirements.md`. Le bouton de partage d'un artifact partage aussi une version précise.
- **Artifact hors de l'organisation claude.ai** (plans Team et Enterprise) : un lien public n'existe que si un Owner l'autorise ; ouvrir le lien dans une fenêtre privée avant de l'envoyer. Les relecteurs extérieurs ne voient pas les commentaires d'un artifact : leurs retours passent par le bouton « Retours » des pages.

## 8. Changer d'emplacement

L'historique suit le projet dans les deux sens, avec `git subtree`. **Avant de commencer**, repérer les branches de l'origine qui modifient le dossier sans être fusionnées (`git log --oneline origin/main..<branche> -- <dossier>` pour chaque branche distante, ou les PR ouvertes) : les fusionner d'abord, ou les reporter après l'import en fusion à trois. L'historique se découpe depuis la branche principale à jour, nommée explicitement : sans elle, `git subtree split` découpe la branche checkoutée.

Dans les deux sens, après l'import : vérifier que les fichiers sont identiques à l'origine (`cmp` de chaque fichier avec `git show origin/main:<projet>/<chemin>`), puis reconstruire chaque livrable. Une version plus récente des skills change le gabarit de toutes les pages, que le site ne versionne pas, et peut régénérer des fichiers versionnés (extraction du cahier des charges, `requirements.md`) : les commiter à part, dans un commit qui nomme la version. Les artifacts gardent leur URL, puisque les `.published.json` et les URL des mémoires suivent.

### 8.1 D'un dépôt de specs vers l'application

```sh
# Dans le dépôt de specs : l'historique du projet sur une branche locale
git fetch && git subtree split --prefix=<projet> origin/main -b <projet>-history     # dépôt dédié : pas de --prefix, la branche principale suffit
# Dans l'application, sur la branche de la PR de specs (§3)
git switch -c docs/specs-import origin/main
git subtree add --prefix=specs ../<dépôt de specs> <projet>-history
```

- **Un ancien dossier `specs/`** encore dans l'application (copie d'avant un premier déplacement) bloque `subtree add` : vérifier qu'il n'a rien de plus récent que le dépôt de specs (`git log -1 -- specs`, comparer), le retirer dans un commit de la même branche (`git rm -r specs`), puis importer.
- **Dans `specs/`**, sur la même branche :
  - `requirements.json` : retirer `export.to` et `code` (le code se trouve seul, §5), ou les réécrire depuis `specs/requirements` si l'export reste (`../../docs/requirements`) ;
  - `site.json` → `assets` : vers le dossier public de l'application (`../../apps/web/public/assets`), et retirer de `specs/ui/assets/` les images copiées qui y sont déjà ;
  - le README du projet devient `specs/README.md` : commandes depuis la racine de l'application, adresses de lecture ;
  - les chemins cités dans les mémoires (`<projet>/ui` devient `specs/ui`), et `CONTEXTE.md` → emplacement et publication ;
  - les skills de la chaîne dans le `skills-lock.json` de l'application, aux versions épinglées par le dépôt de specs ; le `.gitignore` de §2.
- **Avant l'import, préparer l'application**, dans la même PR ou une PR qui précède : les lignes `specs/` du `.gitignore` (§2), et `specs/` dans l'ignore du formateur (`.prettierignore`). Sans cela, le contrôle de format de la CI échoue sur le HTML et le JSON des sources, et un hook pre-commit qui formate les fichiers indexés réécrit les sources des skills.
- **Garder l'historique, ou non.** Il ne survit qu'à une fusion par commit de fusion (merge commit) : un squash l'écrase. Le garder a aussi un coût :
  - la CI qui vérifie chaque message de commit de la PR (commitlint de la base à la tête) le fait aussi pour les commits importés, écrits sous d'autres règles : limiter la vérification à la première ascendance (first-parent) ;
  - les `(#n)` des sujets renvoient, dans l'application, à ses propres PR ;
  - des specs qui avaient déjà quitté cette application ramènent leurs anciens commits sous de nouveaux identifiants, en double dans `git log -- specs`.

  Sans historique, notamment quand le dépôt n'autorise que le squash, importer une copie dans un seul commit qui cite son origine : `git -C ../<dépôt de specs> archive origin/main <projet> | tar -x --strip-components=1 -C specs` (dépôt dédié : sans `<projet>` ni `--strip-components`). L'historique reste lisible dans le dépôt de specs.
- **Une seule PR possible** pour l'épinglage des skills, la préparation et l'import : le contrôle de portée (`pr-scope.mjs --strict`) n'arrive qu'avec la PR de code qui suit, et cette PR mêlée est la dernière.
- **PR de code qui suit** (§3) : CI (`trace.mjs specs/requirements --strict` à la place de `docs/requirements` si l'export disparaît, `pr-scope.mjs`, preview), `AGENTS.md` (§3), copie des tokens reposée depuis `specs/ui` (`tokens.mjs` de `design-system` 1.2.2 ou plus récent : mêmes tokens, nouvelle provenance), et `git rm -r docs/requirements` si l'export disparaît, avec l'accord de la personne.
- **Dans le dépôt de specs**, après la fusion et avec l'accord de la personne : retirer le dossier du projet (`git rm -r <projet>`), et noter dans l'index du dépôt où il vit désormais. Puis supprimer la branche `<projet>-history`.
- **Lots → fonctionnalités** : un produit qui arrive dans son application est souvent déjà livré. Le regroupement (`regroup.mjs` de `specs-ui`, puis de `requirements-doc`) se fait **dans une PR de specs à part**, après l'import : sa vue des changements ne montre que des déplacements, et les identifiants ne changent pas.

### 8.2 De l'application vers un dépôt de specs

```sh
# Dans le dépôt de l'application : l'historique de specs/ (de origin/main) sur une branche locale
git fetch && git subtree split --prefix=specs origin/main -b specs-history
# Dépôt dédié, neuf et vide : les livrables à sa racine, avec leur historique
git pull ../<app> specs-history
# Ou dépôt partagé, qui a déjà au moins un commit : le projet dans son dossier
git subtree add --prefix=<projet> ../<app> specs-history
```

Dans un dépôt partagé, `git log -- <projet>` s'arrête au commit d'import : l'historique d'avant se lit avec `git log <commit d'import>^2` ou `git blame`. Une branche non fusionnée se reporte en fusion à trois, puis se commite en citant la branche ou la PR :

```sh
git -C ../<app> diff --full-index origin/main...<branche> -- specs | git apply -3 -p2 --directory=<projet>
```

Sans `--directory` dans un dépôt dédié. Puis, dans cet ordre :

1. **Dans le dépôt de specs** : reconstruire et contrôler ; corriger les chemins qui sortaient de `specs/` (`site.json` → `assets` vers le clone de l'application ou images copiées dans `<projet>/ui/assets/`, §4 ; `requirements.json` → `code`) ; réécrire le README du projet ; relire les chemins des mémoires ; ajouter le projet à l'index du dépôt, commiter, puis **pousser**, avec l'accord de la personne.
2. **Dans l'application, sur une branche, une seule PR** : l'export (`export.mjs <projet>/requirements --to ../<app>/docs/requirements`, depuis le dépôt de specs, qui note `export.to` : commiter ce changement dans le dépôt de specs) ; la copie des tokens (`tokens.mjs <app> --from <projet>/ui`) ; le renvoi dans `AGENTS.md` (§4) et `trace.mjs docs/requirements --strict` dans la CI ; retirer ce qui ne servait qu'aux specs (scripts `specs:*`, étapes de CI, skills de la chaîne dans `skills-lock.json` sauf `requirements-doc` si la CI trace l'export, et `design-system`) ; `git rm -r specs` et les lignes `specs/…` du `.gitignore`, seulement une fois le dépôt de specs poussé et avec l'accord de la personne.
3. Après la fusion, supprimer la branche locale `specs-history`.

## 9. Chat claude.ai

Dans le chat claude.ai, le projet voyage dans une archive (`claude-ai.md`) : `pack.mjs <projet> specs.zip` depuis la racine du dépôt, et `pack.mjs --extract` le restaure sous le même nom.
