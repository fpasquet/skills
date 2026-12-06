# Changelog

## 3.15.0 · 6 déc. 2026

- **`hebergement.md` §6, Cloudflare Pages** : le site statique servi par un projet Pages, public par défaut (Cloudflare Access sur le domaine et sur `*.pages.dev` pour le réserver) ; deux secrets, projet créé au premier déploiement, domaine personnalisé rattaché une fois ; preview d'une PR sur la branche `pr-<n>`, à l'adresse `pr-<n>.<sous-domaine>`, le sous-domaine lu sur Cloudflare (il peut porter un suffixe) ; extrait de workflow GitHub Actions. Écrit pour la migration d'un projet réel, avant son premier passage en CI.
- **`regroup.mjs`, renvois qui nomment un lot** : « règle 16 du lot 1 » est réécrit quand le lot se retrouve par son libellé (« Lot 1 · Sessions ») : « règle 16 de la fonctionnalité « Sessions » », ou « règle 16 » dans le même groupe ; « règle 4 du lot » vise le lot du fichier. Aussi dans `sources/shared/`. Seuls restent signalés un lot introuvable (retiré), nommé autrement (« lot Accès ») ou des règles réparties entre plusieurs groupes. Sur un projet réel de quatre lots, 36 renvois à reprendre à la main tombent à zéro.
- **`regroup.mjs`, textes qui parlent encore de lots** : « au lot 1 », « Le lot a onze règles », « (lot 5) » sont repérés, et les fichiers d'écran aussi, plus seulement les en-têtes et les points ouverts.
- **`regroup.mjs`, commentaires des `<template>`** : un gabarit emporte tous les commentaires qui le précèdent ; quand un fichier en alignait deux, le premier se perdait.
- **Vue des changements** (`build.mjs --changes`) : un commentaire HTML modifié (dans une coquille, il marquait tous les écrans « composant partagé ») et un lien vers l'ancre d'un écran qui nomme ou non la page de son groupe (« contexte.html#e20a » devenu « #e20a » par `regroup.mjs`) ne comptent plus comme des changements. Sur le regroupement d'un projet réel, la vue passe de 63 états modifiés à 15, ceux dont un renvoi de règle a été réécrit.

## 3.14.2 · 4 déc. 2026

- **`stage.mjs`, bandeau des dossiers et calculateurs** : le bandeau colle au haut de la fenêtre, sur toute sa largeur, même quand la page donne des marges ou un padding à son `body`. Il était posé dans ce padding, décollé du haut et des bords. Un court script compense ces marges au chargement et au redimensionnement, et rend sous le bandeau l'espace que la page avait en haut ; sans script, le bandeau reste où il était.

## 3.14.1 · 4 déc. 2026

- **`stage.mjs`, métadonnées des dossiers et calculateurs** : une valeur entre guillemets doubles qui contient une apostrophe (`content="Le trajet d'un jeton"`) n'est plus coupée à l'apostrophe, sur l'accueil comme dans le bandeau. Une balise `<meta>` dont l'attribut `content` précède `name`, ou qui contient `>` dans une valeur, est aussi reconnue.

## 3.14.0 · 4 déc. 2026

- **Dossiers et calculateurs** : deux dossiers facultatifs du projet, `<projet>/dossiers/` (un sujet précis, détaillé et lu dans le code : sécurité d'un secret, trajet d'une donnée) et `<projet>/calculateurs/` (pages interactives : coûts, dimensionnement), une page HTML autonome par sujet, avec son style, ses schémas et ses scripts. Métadonnées dans `<head>` : titre, `description`, `specs:updated`, `specs:sources` (commits lus). Méthode à l'étape 5 : un dossier est lu dans le code à des commits nommés, cite les identifiants qu'il éclaire, est cité par le cahier des charges, et se relit quand le code qu'il décrit change.
- **`stage.mjs`** publie ces pages sous `dossiers/` et `calculateurs/`, avec un bandeau commun (retour à l'accueil, nature, date de mise à jour, code lu), les range sur l'accueil et signale les métadonnées manquantes. `--changes [<ref>]` ajoute à `changes.md` les pages ajoutées, modifiées ou retirées depuis le point de départ de la branche, modifications non commitées comprises. Le workflow de `hebergement.md` le passe aux previews.

## 3.13.0 · 3 déc. 2026

- **Réflexions** : `<projet>/reflexions/`, une analyse par fichier Markdown, pour une question ouverte qui demande d'être étudiée avant d'être maquettée (coûts, faisabilité, plusieurs pistes). Méthode à l'étape 5 ; structure dans `SKILL.md`, `README.md` et `depot-specs.md` §2. Elles restent dans le dépôt, hors du site.
- **`depot-specs.md` §8.1, import dans l'application**, d'après une première migration réelle : préparer l'application avant l'import (`.gitignore`, ignore du formateur, que le hook pre-commit respecte) ; ce que coûte l'historique (commit de fusion obligatoire, messages des commits importés vérifiés par la CI, renvois `(#n)` vers les PR de l'application, commits revenus en double) ; sans historique, une copie en un seul commit par `git archive` ; une seule PR possible pour les skills, la préparation et l'import ; contrôle par fichier identique, puis fichiers régénérés par une version plus récente des skills commités à part ; copie des tokens reposée avec `design-system` 1.2.2.
- **`hebergement.md` §3** : IAP activé sur le service Cloud Run suit un mappage de domaine (vérifié) ; le certificat arrive 15 à 60 minutes après l'enregistrement DNS. Specs, cahier des charges et prototype partagent un seul site, un seul service et un seul IAP.

## 3.12.1 · 3 déc. 2026

- **`hebergement.md`, Google Cloud** : ce qu'un premier déploiement réel a demandé. L'API et l'agent de service d'IAP se créent avant le service ; le montage du bucket prend l'option `implicit-dirs`, sans laquelle nginx répond 404 sur `main/` ; la racine redirige vers `main/` ; qui déploie a besoin de `roles/iap.admin` et du droit d'agir en tant que le compte du service ; les ressources Terraform correspondantes. Un domaine personnalisé avec IAP sur le service reste à vérifier.
- **Previews** : une preview se redépose en entier à chaque push (suppression, puis copie), pour que la règle de cycle de vie compte depuis le dernier push et n'efface pas les pages inchangées d'une PR active. Le workflow GitHub Actions est corrigé en ce sens.
- **`hebergement.md` §5, Cloud Build** : deux déclencheurs et un pipeline. Le déclencheur de PR ne filtre pas sur les fichiers (`pr-scope.mjs` décide) ; le clone n'a qu'un commit (récupération de la base avec un jeton d'application GitHub passé par `GIT_CONFIG_*`) ; le commentaire passe par l'application GitHub ; pas d'événement de fermeture, la règle de cycle de vie suffit.
- `depot-specs.md` : le nom de la branche de specs n'a pas d'effet sur la CI.

## 3.12.0 · 3 déc. 2026

- **`regroup.mjs`, points ouverts** : une section de points ouverts sans tableau (entrées en blocs ou en liste, texte libre) n'est plus perdue. Chaque entrée (ligne de tableau, élément de liste, bloc) va au groupe des écrans qu'elle cite s'ils sont tous dans le même, sinon à l'héritier de son lot ; le texte libre va à l'héritier. Les points d'un lot répartis entre plusieurs groupes sont signalés, et `"open": { "<lot>": "<groupe>" }` les garde ensemble (points communs à plusieurs groupes).
- **`regroup.mjs`, règles** : `"rules": { "<lot>": { "<groupe>": ["<identifiant>", …] } }` répartit les règles d'un lot entre plusieurs groupes, les autres allant à l'héritier ; `--plan` liste les règles de chaque lot avec leur identifiant et leur rang. Les renvois « règle 4 », « règles 7 et 8 », « règles 9–13 » des fichiers d'un lot sont réécrits au rang de la règle dans son groupe, suivis du nom du groupe si elle est partie ailleurs ; un renvoi qui nomme un lot ou vise plusieurs groupes est signalé. La liste garde son indentation.
- **`regroup.mjs`, contrôles** : rien n'est écrit si le nombre de règles ou de points ouverts change. Nouveaux avertissements : groupe sans en-tête à reprendre (`"intro"` dans le plan), en-tête gardé dont des écrans sont partis, texte d'en-tête, de points ouverts ou de commentaire de `<template>` qui parle encore de lots. Un groupe sans en-tête reprend la pastille de l'identité. Éprouvé sur un projet réel de six lots regroupés en huit fonctionnalités.

## 3.11.0 · 1 déc. 2026

- **Specs dans l'application** : le dossier `specs/` du monorepo devient un emplacement à part entière, au même titre que le dépôt de specs, et non plus une ancienne disposition à déplacer. `depot-specs.md` décrit le choix, puis le circuit en deux PR : une **PR de specs** qui ne touche que `specs/`, relue sur sa preview et sa vue des changements, puis une **PR de code** créée depuis la branche de specs et ouverte vers elle, qui ne touche jamais `specs/`. Les statuts et les écarts découverts pendant l'implémentation vont sur la branche de specs, ou dans une PR de specs qui suit. Il décrit aussi la fusion squash, la séparation d'une branche mélangée, et la migration d'un dépôt de specs vers l'application (historique par `git subtree`, export facultatif, regroupement en fonctionnalités dans une PR à part).
- **Vues de revue** : `build.mjs --changes [<ref>]` ajoute `site/_changes/`, qui ne montre que les états d'écran ajoutés, modifiés (maquette ou texte, composant partagé, statut), déplacés ou retirés depuis le point de départ de la branche, modifications non commitées comprises. Chaque état modifié a sa version d'avant (`<écran>.before.html`) et la liste des textes retirés et ajoutés ; les sections modifiées des index de groupe (règles, points ouverts, journal) et les changements d'ensemble (identité, groupes) suivent. `site/_changes/summary.md` résume pour une PR. `build.mjs --status [<statuts>]` ajoute `site/_status/` : les états à développer et les écarts. Un build sans option retire ces vues, que `prepare-publish.mjs` et `capture.mjs` ignorent. Le site complet reste identique octet pour octet.
- **Site statique, sans artifact** : `hebergement.md` compare l'artifact et le site statique, cumulables, et décrit le montage Google Cloud (bucket privé servi par nginx sur Cloud Run, IAP activé sur le service) et une CI GitHub Actions qui déploie la branche principale et une preview par PR de specs, avec le résumé des changements en commentaire. `sources/site.json` → `url` note l'adresse du site ; `prepare-publish.mjs --check` ne réclame plus d'artifact quand elle est seule.
- **`stage.mjs`** assemble les livrables construits d'un projet (specs, prototype, cahier des charges, vues de revue) en un site statique, avec une page d'accueil et `changes.md` pour le commentaire de PR (tronqué sous la limite de GitHub).
- **`pr-scope.mjs`** dit si une branche touche les specs, le code ou les deux ; `--strict` refuse une PR mélangée en CI et `$GITHUB_OUTPUT` reçoit `scope=…`.
- `build.mjs` s'appuie sur deux modules, `site.mjs` (compilation du site en mémoire) et `views.mjs` (vues de revue, lecture d'une référence git par `git cat-file --batch`).
- `CONTEXTE.md` note l'emplacement et la publication.

## 3.10.0 · 27 nov. 2026

- **Découpage par fonctionnalités** : `sources/site.json` → `"grouping": "features"` regroupe les écrans par espace ou fonctionnalité du produit, sans numéro ni ordre de livraison, et le site affiche « Fonctionnalités » et « Écrans de la fonctionnalité » au lieu de « Lots » et « Écrans du lot ». Le découpage se demande au cadrage : par lots (défaut) pour un produit à construire, par fonctionnalités pour un produit existant ou livré. Les dossiers et `lot.json` gardent leur nom technique. `split.mjs --new` crée alors un groupe sans le mot « Lot », et `CONTEXTE.md` note le découpage.
- **`regroup.mjs`** : passe un projet existant des lots aux fonctionnalités, ou réorganise ses groupes, d'après un plan (`regroup.json`, amorcé par `--plan`). Les fichiers des écrans suivent leur écran et se renumérotent. Les règles, les points ouverts (par écran cité), les journaux (avec une entrée « Maintenance »), l'identité, les `<template>`, `style.css` et les statuts de `lot.json` sont repris. Les liens entre lots et ceux de `site.json` sont réécrits. Chaque règle garde son identifiant RF dans `data-rf`, lu par `requirements-doc`. Éprouvé sur deux projets réels : contenu des écrans identique avant et après, build sans lien cassé.
- **`recover.mjs`** : reconstitue les sources (`sources/`, `lot.json` avec libellés, écrans et statuts, `<template>`, `tokens.css`, `site.json`) d'un projet dont seul l'artifact publié subsiste, et écrit `site/.published.json` pour que la publication suivante retire les pages sans source. Vérifié par un aller-retour : les pages reconstruites sont identiques aux pages publiées.
- **Thème daisyUI d'un produit existant** : `"daisyui": { "version", "theme" }` déclare les variables de daisyUI qui s'écartent de la correspondance par défaut (`--color-base-100` sur `var(--color-canvas)`…), appliquées aux maquettes et à l'export Claude Design. Un écart qui vise un token de `tokens.css` est refusé : un token nommé comme une couleur de daisyUI (`success`, `info`…) en prend le sens (`success` fond, `success-content` texte), et `check-contrast.mjs` contrôle alors `<état>-content` comme couleur de texte.
- `build.mjs` résout une ancre hors écran (`chat.html#ouverts`, ou `#ouverts` sur une page d'écran) vers le lot visé, et non vers le premier lot qui porte cette ancre.
- daisyUI : les feuilles `join`, `glass` et les arrondis du thème (`rounded-box`, `rounded-field`, `rounded-selector`) se chargent depuis le dossier `utilities/` du paquet, où le build ne les trouvait pas. La version de daisyUI est écrite dans le commentaire d'en-tête des pages.
- Template 3.1.4 : l'anneau `.next-step` reste visible sur un bouton daisyUI (`.btn` est rangé dans la couche `utilities`) ; `data-clip-ok` est respecté quand c'est un conteneur parent qui coupe, et peut se poser sur le cadre d'un extrait volontairement court ; le texte masqué par une zone de défilement n'est plus signalé sous une pastille.
- `capture.mjs --ids e1` ne retient plus E10 à E19.

## 3.9.1 · 9 nov. 2026

- `build.mjs` signale un écran « À faire évoluer » (`change`) dont aucun état n'a son propre statut : chacun de ses états s'affichait « Livré » sur sa page, et seul l'index du lot disait que l'écran évoluait. L'avertissement nomme les écrans et rappelle de marquer les états ajoutés `todo` et les états retouchés `change`.
- L'avertissement des statuts inconnus cite aussi `change` parmi les valeurs permises.
- La note d'un écran « À faire évoluer » commence par les états qui évoluent ; ce qui est déjà livré vient après, sans liste d'états.

## 3.9.0 · 8 nov. 2026

- **Statut « À faire évoluer »** (`change`, couleur `doc-changed`) : un écran livré auquel on ajoute ou retouche des états ne repasse plus à « À développer », ni ne reste « Livré » à tort. La pastille de navigation et l'avancement le distinguent.
- **Statut par état** : `lot.json` → `status` accepte l'identifiant d'un état (`"e4d": "todo"`) ; son badge remplace celui de l'écran sur ce seul état. Un écran `change` marque ainsi ses états livrés « Livré » et les nouveaux « À développer ».

## 3.8.1 · 8 nov. 2026

- **daisyUI dans un artifact** : les feuilles de ses composants sont intégrées à chaque page au lieu d'être liées au CDN. Un artifact n'accepte une feuille externe que de Google Fonts : le `<link>` vers jsdelivr y était bloqué sans erreur visible, et les fenêtres, interrupteurs et boutons s'affichaient sans style (fenêtre E4c posée sur la page). Chaque feuille est lue une fois sur le CDN, puis gardée dans `~/.cache/specs-ui/daisyui/<version>/`. Même changement dans la copie du module du skill `prototype-ui`.

## 3.8.0 · 7 nov. 2026

- **Produit sous daisyUI** : `sources/site.json` → `"daisyui": "5.7.50"` (version exacte), et les maquettes emploient ses classes (`btn btn-primary`, `badge badge-soft badge-success`, `tabs` > `tab`), que les développeurs reprennent telles quelles (`tailwind.md` §9). Éprouvé sur un projet jetable (écrans, prototype, version autonome, export Claude Design) et en non-régression sur un projet réel de 34 pages, identique octet pour octet sans la déclaration.
  - `build.mjs` ajoute à chaque page les seules feuilles des composants qu'elle emploie, depuis le CDN (repérées par leur classe racine : `list-disc` ou `table-auto` ne chargent rien), jamais `daisyui.css`, dont les thèmes intégrés, rangés dans la couche base, écraseraient les tokens. L'ordre des couches de Tailwind est déclaré avant ces feuilles.
  - Thème daisyUI pointé sur les tokens, avec la même correspondance que le skill `design-system` (`base-100` → `surface`, `error` → `danger`, `size-field` tiré de `spacing-control`). Les tokens passent en `@theme static` : sans lui, Tailwind n'émettait pas `--color-primary`, que seul daisyUI lit, et `btn-primary` restait gris.
  - Calques dans le cadre : `modal modal-open absolute` (`modal-box` seule reste invisible, `modal` seule couvre la page de specs), `dropdown dropdown-open`. Les états passent par ARIA (`aria-checked` sur un `span`, `aria-selected` sur l'onglet).
  - `export-design-system.mjs` charge daisyUI dans les aperçus et exporte le catalogue `templates/design-system-daisyui.html` ; `bundle.mjs` intègre les feuilles du CDN (jsdelivr, unpkg) : la version autonome s'ouvre sans réseau.
  - `extract-identity.mjs` repère daisyUI (au lieu de « Bootstrap » sur `btn`) et donne les variables du thème appliqué, en hexadécimal, avec le token correspondant : thème intégré du paquet, blocs compilés `[data-theme=…]` (le bloc sombre de `prefers-color-scheme` écarté), thème du projet. `site-existant.md` explique la correspondance, et le piège des couleurs d'état, qui sont des fonds chez daisyUI.
- Couleurs oklch lues par `extract-identity.mjs` (Tailwind 4, daisyUI 5), converties en hexadécimal.
- Token `--color-overlay` (voile des fenêtres modales, `bg-overlay`) dans le vocabulaire : le design system de l'application en a besoin, et la copie des tokens des specs le faisait échouer au build.
- `export-design-system.mjs` : le bouton « Retours » de relecture n'apparaît plus, sans style, dans chaque carte exportée.

## 3.7.0 · 7 nov. 2026

- **Dépôt de specs** : les specs, le prototype et le cahier des charges vivent dans un dépôt git séparé du code de l'application, dont elles noyaient les PR. Ce dépôt est dédié à un projet (livrables à sa racine, `<projet>` vaut `.`) ou partagé entre plusieurs projets (un dossier par projet), au choix de la personne. L'application n'en reçoit que l'export du cahier des charges (`export.mjs` du skill `requirements-doc`) et une copie des tokens (`tokens.mjs` du skill `design-system`).
- `references/depot-specs.md`, commun aux skills de la chaîne, décrit :
  - les deux organisations et comment choisir, avec une option recommandée (le dépôt de specs déjà connu, sinon un dépôt dédié), la structure et le `.gitignore` ;
  - le travail avec deux clones côte à côte, ou une session web qui ouvre les deux dépôts, et la ligne de renvoi à ajouter à l'`AGENTS.md` de l'application ;
  - les images du produit et ce que reçoit l'application. Les ADR que l'équipe écrit pendant les développements restent dans l'application, hors du dossier de l'export ; un ADR qui remplace une décision DT se reporte dans le cahier des charges ;
  - les écarts pendant les développements : l'export suit sur la branche de la PR de code, et un statut d'écran change dès qu'on l'apprend ;
  - le partage par les artifacts : version figée, partage hors de l'organisation, retours des relecteurs extérieurs ;
  - la migration d'un projet dont `specs/` est dans l'application, avec son historique (`git subtree`, découpé depuis `origin/main`). On repère d'abord les branches non fusionnées qui touchent `specs/`, à fusionner ou à reporter en fusion à trois. Les artifacts se contrôlent avec la version des skills épinglée par l'application. Le README du projet se réécrit pour le dépôt de specs. On pousse le dépôt de specs, puis une seule PR dans l'application : export, copie des tokens, renvoi dans `AGENTS.md`, retrait de ce qui ne servait qu'aux specs, et `git rm -r specs` seulement après le push et avec l'accord de la personne.
- `<projet>` désigne le dossier du projet dans les consignes et les messages des scripts. L'étape 0 demande le dépôt de specs et son organisation pour un nouveau projet. L'étape 7 reporte un écart dans le dépôt de specs, dans un commit qui cite la PR de code ; le prototype se reporte (page câblée) ou se régénère (page non câblée), et un livrable jamais publié n'a pas de `.published.json`. Un dossier `specs/` dans l'application fonctionne toujours (`<projet>` vaut `specs`).
- `migrate-layout.mjs` renvoie à la migration vers le dépôt de specs ; `pack.mjs` archive n'importe quel dossier de projet.
- **Corrigé** :
  - `split.mjs` garde l'en-tête du document en entier quand il contient des sections, comme les règles fonctionnelles du template : la ligne des parcours et la fermeture du `<header>` étaient perdues, et `build.mjs` signalait un `<header>` jamais refermé sur chaque lot créé par `--new`. Un lot créé avant cette version garde ce défaut : refermer le `<header>` dans `000-header.html`, après la ligne des parcours, puis reconstruire.
  - `split.mjs --new` : les points ouverts du squelette ont les quatre colonnes de `redaction-specs.md` (avec « Recommandé »).
  - `redaction-specs.md` : un lot est un dossier de sources, et un lien vers un écran d'un autre lot s'écrit `#e12`, comme les autres (plus « un document par lot », de la version 1.x).
  - `prepare-publish.mjs --check` : message plus clair (« page(s) to publish »). Gabarit `tokens.css` : le script de contraste s'appelle `check-contrast.mjs`.

## 3.6.0 · 17 oct. 2026

- **Chat claude.ai** : `references/claude-ai.md`, commun aux trois skills de la chaîne, dit comment travailler sans l'outil Artifact de Claude Code ni disque durable. Il couvre la reprise par archive, la publication en un seul fichier, les contrôles sans navigateur et le réseau filtré. `SKILL.md` y renvoie dès que l'environnement est reconnu.
- `bundle.mjs` produit une **version autonome** en un seul fichier HTML, qui s'ouvre sans réseau (sauf les polices web), pour le site de specs, celui du prototype ou la page du cahier des charges. Les scripts CDN (Tailwind, Lucide, Alpine, Mermaid) sont intégrés une fois, téléchargés depuis le CDN, sinon avec curl, sinon depuis le registre npm. Les images sont intégrées aussi. Une coquille affiche chaque page dans un cadre : elle garde les liens, les ancres et le stockage du navigateur (retours de relecture, données du prototype) d'une page à l'autre, même dans un cadre sandbox sans `localStorage`.
- `pack.mjs` archive `specs/` en `.zip` sans ce qui se reconstruit, et la restaure (`--extract`, qui refuse d'écraser sans `--force`), pour reprendre un projet d'une conversation à l'autre.
- `capture.mjs` fonctionne sans navigateur : il garde les contrôles statiques (version, blocs `data-use` sans template) et dit ce qu'il n'a pas vérifié. Il vérifie d'abord que Chrome démarre, au lieu d'accuser les pages quand Chrome échoue. `CHROME_ARGS` ajoute des options à Chrome (`--no-sandbox` dans un conteneur), aussi pour `extract-identity.mjs`, qui repasse par curl quand `fetch` échoue derrière un proxy.
- Template des specs en 3.1.1 : les retours de relecture reconnaissent leur page dans la version autonome. Toutes les pages changent à la prochaine construction.

## 3.5.1 · 16 oct. 2026

- **Lot sans écran** : un lot fait seulement de sections (revue des points ouverts, décisions à prendre) n'affiche plus de liste « Écrans du lot » vide ; sur l'accueil du site, sa carte montre `lot.json` → `"summary"` à la place de la liste des écrans.

## 3.5.0 · 16 oct. 2026

- **Images du produit dans les maquettes** : les sources citent une image par `assets/<chemin>`. Le dossier vient de `sources/site.json` → `"assets"` (par exemple le dossier public de l'application, pour reprendre ses vraies images sans les copier) ou, par défaut, `specs/ui/assets/`. `build.mjs` réécrit le chemin selon la page, copie dans `site/assets/` les seules images citées, retire celles qui ne le sont plus et signale celles qui manquent ; `prepare-publish.mjs` publie les images modifiées avec les pages. Consignes dans `SKILL.md` (« Images du produit ») et `tailwind.md` §7.

## 3.4.0 · 16 oct. 2026

- **Retours de relecture** sur les pages du site : bouton « Retours », mode « Annoter » (clic sur un point d'une maquette ou sur un texte), correction ou question, repères R1, R2… posés à l'endroit cliqué, gardés dans le navigateur. Les effacements se confirment par un second clic sur le bouton, car un artifact n'affiche pas les fenêtres de confirmation du navigateur. Export Markdown (copie, lecture dans une grande fenêtre avant de copier, ou fichier hors artifact, où le téléchargement est interdit) regroupé par état d'écran, qui cite le cadre, la position, le texte visé et le fichier source ; l'étape 5 dit comment l'agent le traite. Absent des captures et de l'impression.
- `build.mjs` inscrit la source de chaque section (`data-source="<lot>/<fichier>"`) et le nom du site (`meta specs-ui-site`) dans les pages.
- Template des specs en 3.1.0 : toutes les pages changent à la prochaine construction, une seule fois (republier avec `prepare-publish.mjs`, qui les liste). `capture.mjs` lit les versions attendues dans les templates (`specs.html`, `propositions.html`) au lieu d'une constante.

## 3.3.0 · 15 oct. 2026

- **Site construit hors du dépôt par défaut** : on versionne les sources et `site/.published.json`, plus le HTML construit. Il se reconstruit en quelques secondes et se lit dans l'artifact publié ; le `.gitignore` du projet garde `.published.json` (`specs/ui/site/*` puis `!specs/ui/site/.published.json`). Versionner le site reste possible quand l'équipe doit le lire sans rien construire.

## 3.2.1 · 15 oct. 2026

- `prepare-publish.mjs` s'arrête avec un message clair quand le site n'est pas construit (pas d'`index.html`), au lieu d'une erreur de fichier introuvable. `--confirm` aurait aussi remplacé `.published.json` par un état vide, et perdu la trace des pages publiées.

## 3.2.0 · 14 oct. 2026

- **Points ouverts à quatre colonnes** : question, réponse recommandée, qui tranche, écrans. Gabarit et consigne de rédaction mis à jour ; plus de colonne de numéro. Le cahier des charges (requirements-doc 2.1.0) reprend la recommandation.
- `build.mjs` signale les balises de structure non fermées ou en trop (`header`, `section`, `div`…) dans chaque page : un `<header>` resté ouvert faisait passer toute la suite de la page dans l'en-tête, sans aucune alerte (mise en page cassée, captures `--sections` vides).

## 3.1.1 · 14 oct. 2026

- `build.mjs` signale les liens vers un écran ou un état inexistant (`#e9a`, `marketplace.html#e20`), par exemple après le retrait d'un écran. Ces liens restaient muets. Un renvoi vers un écran entier (`#e9`) mène désormais à sa page.

## 3.1.0 · 14 oct. 2026

- `prepare-publish.mjs --all` liste toutes les pages, pour publier un nouvel artifact (première publication, ou artifact d'un autre compte claude.ai devenu inaccessible). Procédure de remplacement d'un artifact dans l'étape 4.

## 3.0.0 · 14 oct. 2026

Les specs suivent l'implémentation, dans le dépôt de l'application.

- **Disposition `specs/`** (rupture) : les livrables de la chaîne vont dans un seul dossier `specs/` à la racine du projet, `specs/ui` pour les specs (au lieu de `specs-ui/`). `migrate-layout.mjs` range un projet existant (specs, prototype, cahier des charges, paquet Design System) et garde les URL d'artifacts.
- **Statut d'implémentation** par écran (`site.json` → `implementation`, `lot.json` → `status`) : À développer, En cours, Livré, Écart avec une note.
  - Le badge remplace « Nouveau » dans le titre de chaque état.
  - Une pastille apparaît dans la navigation, et l'avancement sur l'index des lots et sur l'accueil.
  - Couleur `doc-gap` ajoutée à l'habillage : template 3.0.0, toutes les pages se reconstruisent une fois.
- **Build déterministe** : plus de date dans `site/.build.json`. Le site construit se commite avec ses sources et ne change que si son contenu change.
- `prepare-publish.mjs --check` dit si l'artifact est en retard sur le site local (`--strict` pour la CI).
- **Étape 7 « Maintenir pendant les développements »** :
  - trancher un écart (le code a raison, les specs ont raison, question ouverte) ;
  - le reporter dans les specs, puis dans le prototype et le cahier des charges ;
  - publier et commiter ensemble ;
  - numérotation stable des règles, écrans et états, cités par le code.

## 2.6.0 · 14 oct. 2026

- **Paquet « tokens seuls » pour Claude Design.** Le skill `/design-sync` attend un paquet React. Le dossier exporté en 2.5.0 n'en est pas un, donc on lui envoie l'identité sous forme de tokens et de classes utilitaires.
  - `design-sync-package.mjs` crée `design-system-package/` à côté des specs. Il contient la configuration du convertisseur, un brouillon de conventions pour le design agent, les notes de synchronisation et `build.mjs`.
  - `build.mjs` compile avec Tailwind :
    - tous les tokens, les classes des maquettes, tout le vocabulaire des tokens et la mise en page courante ;
    - les polices du projet ;
    - les fiches du catalogue rebranchées sur `styles.css`, qui deviennent les cartes visibles.
  - Testé sur Agentic Studio : la validation du convertisseur passe, avec 20 cartes.
- Renvoi vers le nouveau skill `prototype-ui` (prototype cliquable à partir des specs) à l'étape 6.

## 2.5.0 · 14 oct. 2026

- **Option Design System Claude Design**, facultative et proposée une seule fois (réponse notée dans `CONTEXTE.md`, section « Préférences ») : `export-design-system.mjs` prépare `specs-ui/design-system/`. Le dossier contient le README (thème, vocabulaire des tokens, règles d'usage), `tokens.css`, les fondations (couleurs, typographie, formes), les composants du catalogue (`templates/design-system.html`) et les composants propres au projet, chacun avec le marqueur de carte de Claude Design. La synchronisation se fait par le skill `/design-sync`, lancé par la personne.
- Étape 0 : possibilité, facultative, de partir d'un Design System Claude Design existant comme source d'identité.

## 2.4.0 · 14 oct. 2026

- Correctif : la page principale d'un artifact (publiée sans enveloppe) prenait la police système en 14 px et les couleurs du squelette de l'outil Artifact, dont la règle `body` hors couche l'emportait sur le `@layer base` de Tailwind. Le corps du document est maintenant stylé par une règle hors couche (`html body`) dans l'habillage des templates.

## 2.3.0 · 14 oct. 2026

Retours du lot 2 de Agentic Studio et préparation de la consolidation des lots.

- Script des templates : `data-active` accepte plusieurs identifiants (onglet et projet actifs) ; zones de coquille optionnelles (`data-optional`, affichées avec `data-include`), par exemple la section Administration d'un admin.
- `build.mjs` supprime les pages sans source (écran ou lot retiré) et signale un changement de version du template entre deux constructions.
- `capture.mjs --lot <nom>` limite les contrôles d'un site à un lot ; le contrôle d'isolement des cadres fait deux essais avant d'alerter.
- **Specs fonctionnelles, sans code** : aucun nom de bibliothèque, de fonction, de champ d'API ni de notation technique dans les specs ; une bibliothèque citée dans le brief sert d'inspiration et se traduit en vocabulaire fonctionnel. La consigne précédente (citer les noms techniques dans les annotations) est supprimée.
- `site.json` : `intro` accepte une liste de paragraphes pour l'accueil du site.
- Catalogue : assistant à étapes et son pied. Conventions : plusieurs cadres pour un même état, pastilles dans un tableau.

## 2.2.0 · 14 oct. 2026

Retours du lot 4 de Relais, premier lot produit avec le site multi-pages.

- `CONTEXTE.md` : section « Faits du fil rouge » en chaînes exactes, et écrans modèles et composants partagés dans les conventions. Chercher ces valeurs dans les autres lots était le poste le plus coûteux.
- `split.mjs --new` dans un projet existant : squelette vide (en-tête, règles, points ouverts, journal, annexe d'identité reprise d'un lot), plus 30 Ko d'exemples à remplacer.
- Composants partagés entre lots : tous les fichiers de `sources/shared/` (par exemple `components.html`) sont disponibles dans chaque page.
- `data-clip-ok` marque une coupe voulue ; une pastille coupée indique le conteneur responsable.
- **Répartition entre modèles** : le modèle principal conçoit (fiches d'écran, relecture, décisions), des sous-agents `sonnet` rédigent le HTML des écrans à partir de fiches précises et appliquent les retours, des sous-agents `haiku` exécutent les tâches mécaniques (scripts, extractions, corrections signalées).
- Catalogue : conversation avec un agent, liste de conditions, pipeline horizontal. Comportement des slots absents et de `data-backdrop` documenté. Règle de dates.

## 2.1.0 · 14 oct. 2026

Un projet de specs devient un **site multi-pages publié comme un seul artifact**, au lieu d'un gros document par lot.

- `build.mjs specs-ui` produit `specs-ui/site/` :
  - accueil du projet ;
  - index de chaque lot (en-tête, règles, liste des écrans, points ouverts, journal, annexe) ;
  - une page par écran (tous ses états), avec navigation entre écrans ;
  - copie de `propositions.html`.

  Les liens (`#e13b`, `sessions.html#e13b`, `propositions.html#…`) sont réécrits vers la bonne page, et chaque page n'embarque que les templates qu'elle utilise. Le build liste les pages modifiées et les liens non résolus.
- `sources/site.json` (titre, introduction, artifact, ordre des lots) ; `lot.json` gagne `label` et `screens` (titres courts).
- `split.mjs --new <lot> --root specs-ui` crée un lot depuis le template et l'inscrit dans `site.json`.
- `prepare-publish.mjs specs-ui/site <tmp>` prépare la page principale et la table `files` des **seules pages modifiées** depuis la dernière publication (`--confirm` après publication) ; le mode document isolé reste disponible.
- `capture.mjs` contrôle un fichier ou tout un site (sans image par défaut), découpe les planches (6 desktop ou 10 mobiles par image).
- Procédure de migration d'un projet 1.x documentée (anciens documents rangés dans `archives/`).
- `split.mjs --new` dans un projet existant ignore les coquilles et le thème d'exemple du template ; `build.mjs` signale les identifiants d'écran utilisés dans plusieurs lots.

## 2.0.0 · 13 oct. 2026

Réduction de la consommation de tokens et code en anglais. **Changements incompatibles** : noms des scripts, options et conventions des templates.

- **Mémoire du projet** `specs-ui/CONTEXTE.md` (modèle `templates/contexte.md`) : décisions, identité, disposition, personas, inventaire avec ancres, état des lots et URL, points ouverts, prochaine étape. Lue en premier, mise à jour à chaque étape.
- **Sources par écran** : `specs-ui/sources/<lot>/` (un fichier par écran) et `sources/shared/shells.html` (coquilles communes). `build.mjs` construit le document en injectant `tokens.css`, les coquilles, l'habillage et le script à jour, et la typographie française ; `split.mjs` découpe un document existant. Plus de lecture ni de réécriture de documents de 300 Ko, plus de mise à niveau manuelle, une coquille modifiée une seule fois pour tous les lots.
- **Économie dans SKILL.md** : règles de lecture minimale selon la tâche, captures du moins cher au plus cher, délégation sobre, republication groupée. SKILL.md resserré.
- **capture.mjs** : planche de revue `--sheet` (environ 1 000 tokens pour plusieurs écrans) ; captures de section seulement avec `--sections` ; détection des pastilles coupées par un bord.
- **Code en anglais** (commentaires en français) :
  - scripts : `build`, `split`, `capture`, `check-contrast`, `prepare-publish`, `extract-identity`, `upgrade`, `typography` ;
  - options : `--frames`, `--sheet`, `--thumbnails`, `--height`, `--check`, `--screenshots` ;
  - attributs : `data-frame`, `data-active`, `data-omit`, `data-backdrop`, `data-count`, `data-value`, `data-product-theme`, `data-choice`, `data-slot="content|title"` ;
  - classe `next-step`, tokens `doc-new` et `doc-changed`, paramètres `?only=` et `?frame=`.
- `upgrade.mjs` et `split.mjs` renomment automatiquement les anciennes conventions ; sauvegardes de mise à niveau dans le dossier temporaire du système.
- `prepare-publish.mjs` signale les documents liés absents et les ancres introuvables.
- Consignes : table d'inventaire commune avant tout travail en parallèle, lien vers le premier état d'un écran, factorisation lors d'une évolution transverse, « écart avec la bibliothèque », sens des badges d'écran.

## 1.5.0 · 13 oct. 2026

Retours de l'itération 2 du lot 5 de Relais.

- Détection des pastilles sur du texte : ignore le texte d'un écran de fond (`data-fond`), caché sous le calque ; `capturer.mjs` indique le cadre, le numéro de la pastille et le texte recouvert.
- Nouveau script `mettre-a-niveau.mjs` : met un document ancien au niveau des templates (meta de version, habillage, script final, corps, badges) avec sauvegarde et compte rendu, sans toucher aux maquettes.
- `typographie.mjs` normalise les espaces insécables déjà présentes (U+00A0 / U+202F).
- `preparer-publication.mjs` liste les liens réécrits vers les artifacts.
- Portée de la mise à niveau précisée : les maquettes existantes ne se restructurent pas.
- Procédures « évolution transverse » (analyse d'impact, décisions, inventaire révisé, ordre de production) et « brief qui s'appuie sur une bibliothèque » (vocabulaire repris, correspondance concept → écran, trous transformés en décisions).

## 1.4.0 · 13 oct. 2026

Retours du lot 5 de Relais (sessions et interventions).

- Liens entre documents : `preparer-publication.mjs` remplace les liens relatifs par les URL d'artifact des documents visés ; ordre de publication documenté.
- Pastilles posées sur du texte détectées dans la page et signalées par `capturer.mjs` ; planche des mobiles avec `--vignettes`.
- Version des templates (`meta specs-ui-template`) signalée par `capturer.mjs` ; mise à niveau obligatoire d'un document ancien dès qu'on le modifie.
- Nouveau script `typographie.mjs` (espaces insécables), templates conformes.
- Compteurs automatiques `data-compte` (points ouverts, décisions à prendre).
- Consignes : paramètres des blocs imbriqués, calques avec coquille, cohérence fond / calque, inventaire à plusieurs dimensions, retouches de maintenance sans nouvelle itération, regrouper les republications.

## 1.3.0 · 13 oct. 2026

Retours du lot 1 de Relais (thème dérivé, specs de connexion).

- Coquilles plus souples : `data-sans` retire des zones (`data-zone`) pour un écran, `data-anno-<zone>` annote un élément de la coquille.
- Écran réutilisé en fond d'un calque (`data-fond`) : pastilles, cibles et menus ouverts (`data-menu`) masqués automatiquement.
- Badges Nouveau / Modifié / Existant sur des tokens du document (plus de couleur brute ni de `dark:`).
- `capturer.mjs` détecte une page qui n'isole pas les cadres (fichier issu d'un ancien template) ; procédure de mise à niveau dans SKILL.md.
- L'inventaire validé fait référence et ne se reconstitue jamais de mémoire ; définition du « mobile simplifié » ; choix composite ambigu sans outil de question ; thème dérivé ajouté aux boutons « Thème » ; liens soulignés quand la couleur principale est presque noire.

## 1.2.0 · 13 oct. 2026

Retours sur le test : propositions trop proches, mises en page identiques, maquettes génériques.

- Les « directions visuelles » deviennent des **propositions d'interface = disposition + thème**. Chaque disposition a son propre balisage (navigation, organisation, manière de travailler, version mobile) ; les thèmes sont des jeux de tokens applicables à toutes les dispositions, avec des boutons pour essayer les combinaisons en direct.
- Nouveau template `propositions.html` (remplace `directions.html`) : pilotage (barre latérale, indicateurs, tableau), file guidée (navigation haute, cartes centrées), liste et détail (rail, file compacte, thème sombre).
- Nouvelle référence `qualite-ui.md` : partir de l'usage, point focal, hiérarchie typographique, composition, éviter l'empilement de cartes, couleur et états, détails de produit fini, mobile, et grille de revue obligatoire avant publication.
- `direction-visuelle.md` devient `propositions.md` : dimensions de disposition et de thème, règle de différenciation, test de la vignette.
- Tokens de navigation `nav`, `nav-ink`, `nav-muted`, `nav-active` (barre latérale sombre ou colorée possible), contrôlés par le script de contrastes.
- Variantes de disposition `E5-A` / `E5-B` dans les specs pour itérer sur l'UX après le choix initial.
- `capturer.mjs` : options `--cadres` (chaque maquette seule, à sa taille), `--vignettes` (planche du test de la vignette), `--themes` (combinaisons de thèmes), détection du contenu coupé dans les cadres.
- Nouveau script `preparer-publication.mjs` : copie sans enveloppe pour l'outil Artifact (évite la double enveloppe) ; templates compatibles (corps stylé en CSS, `#page`, paramètres `?seul`, `?cadre`, `?themes`).
- Grilles mobile + annotations sans débordement à 400 px ; pastilles d'état dans le bloc identité ; paires de contraste `muted` sur `primary-soft` et états sur `canvas`.
- Questions jamais seulement dans la conversation : outil de questions interactives pour les choix fermés quand il existe, section « À valider » (inventaire, hypothèses, questions) dans `propositions.html`, report des décisions dans le document.
- Consignes : au moins une disposition issue du domaine, réinterprétation de l'écran permise et signalée, refaire l'étape 1A après un retour (même fichier, encadré « Depuis la version précédente »), boucle de vérification prioritaire, polices non limitées à la liste.

## 1.1.0 · 13 oct. 2026

Corrections issues d'un premier test en conditions réelles (brief d'une plateforme d'agents).

- Nouveau script `capturer.mjs` : une capture par section (`?seul=<id>`), détection des icônes Lucide inconnues et des blocs `data-use` non assemblés. Les captures vont dans un dossier temporaire.
- Templates : les ancres sont rejouées une fois Tailwind prêt, paramètre `?seul=<id>`, navigation collante sous `env(safe-area-inset-top)`, carte « Pour choisir » non étirée.
- Token `--color-on-danger` (plus de `text-white`) : une direction sombre devient possible.
- `line-strong` à 3:1 dans les exemples ; nouvelles paires contrôlées (couleurs d'état sur `surface`, `primary` sur `canvas`, `ink` sur `primary-soft`).
- Direction B du template remplacée (fini crème + terracotta + serif), consignes contre les archétypes, option sombre explicite.
- SKILL.md : chemins `<skill>/scripts/…`, questions regroupées en un seul message (ou aucune si le brief suffit), inventaire présenté avec les directions, briefs découpés en lots avec numérotation unique, portée mobile négociable pour la configuration, règles de l'outil Artifact prioritaires pour la publication.

## 1.0.0 · 13 oct. 2026

- Workflow en étapes : cadrage, identité visuelle (trois directions, site existant ou charte fournie), inventaire, specs, vérification, publication, itérations, passage aux développements.
- Templates Tailwind v4 (CDN) : `directions.html`, `specs.html`, `tokens.css`, avec habillage clair/sombre, blocs réutilisables `data-use` et icônes Lucide.
- Maquettes desktop (1280 × 820) et mobile (390 × 844) systématiques.
- Scripts `extraire-identite.mjs` (URL ou dossier, captures Chrome) et `verifier-contrastes.mjs` (WCAG AA).
- Note de conception pour une future intégration Jira.
