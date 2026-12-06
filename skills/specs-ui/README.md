# specs-ui

Skill pour agents IA (Claude Code…) qui produit des **spécifications UI maquettées en HTML + Tailwind CSS**, pour itérer sur les fonctionnalités et le rendu d'une application avant de lancer les développements.

## Ce que fait ce skill

1. **Cadre** le point de départ : identité visuelle à définir, site existant ou charte fournie.
2. **Identité visuelle**
   - à définir : propose **trois propositions** qui diffèrent par la **disposition** (navigation, organisation de l'écran, manière de travailler) et par le **thème** (palette, typographie, formes, densité), sur le même écran en desktop et mobile. On choisit une proposition ou on combine (« disposition C avec le thème A »), en essayant les thèmes en direct sur la page ;
   - site existant : **extrait** couleurs, polices, rayons et structure (URL ou code source), puis reproduit une page existante pour caler la fidélité.
3. **Inventorie** les écrans et les parcours, et les fait valider avant de dessiner.
4. **Rédige les specs** en sources par écran (`<projet>/ui/sources/`), construites par `build.mjs` en un site multi-pages (une page par écran). Chaque écran a une maquette desktop (1280 × 820) et mobile (390 × 844), une note, le flux (Depuis / Ensuite) et des annotations numérotées. S'y ajoutent les règles fonctionnelles, les parcours, les points ouverts, le journal des itérations et une annexe sur l'identité.
5. **Itère** sur les retours, sans toucher aux écrans déjà validés. Les relecteurs annotent directement les pages publiées : bouton « Retours », clic sur un point d'une maquette ou d'un texte, correction ou question, puis export Markdown à coller dans la conversation. Chaque retour y cite l'écran, l'état, le cadre et le fichier source, pour une correction ciblée.
6. **Publie** le site comme un seul artifact claude.ai multi-pages (une mise à jour ne republie que les pages modifiées), ou sur un **site statique** que la CI déploie, par exemple dans un bucket Google Cloud servi derrière IAP ou sur Cloudflare Pages, avec une preview par PR. Dans le chat claude.ai, le site devient un seul fichier HTML autonome, et le projet se garde d'une conversation à l'autre dans une archive `specs.zip`.
7. **Prépare la suite**, en option : Design System pour Claude Design, prototype cliquable (skill `prototype-ui`), cahier des charges (skill `requirements-doc`).
8. **Suit l'implémentation** : chaque écran porte son statut (À développer, En cours, À faire évoluer, Livré, Écart), et un écart constaté pendant le développement se reporte dans les specs, puis dans le prototype et le cahier des charges. Une vue ne montre que ce qui reste à développer et les écarts.
9. **Se relit par ses changements** : la vue des changements d'une branche ne montre que les états d'écran ajoutés, modifiés ou retirés, chacun avec sa version d'avant et ses textes modifiés, et un résumé pour la PR.

La mémoire du projet, `<projet>/ui/CONTEXTE.md`, permet de reprendre le travail sans relire les specs : les agents lisent et modifient de petits fichiers plutôt que des documents de 300 Ko.

Les tokens (`tokens.css`, bloc `@theme` Tailwind v4) et les classes des maquettes sont repris tels quels pendant les développements, par une copie que le skill `design-system` tient à jour. Pour un produit sous daisyUI, déclaré dans `sources/site.json`, les maquettes emploient ses classes (`btn btn-primary`), réglées par un thème pointé sur les tokens, comme dans l'application.

`<projet>` désigne le dossier des livrables d'un projet. Il vit au choix **dans l'application** (dossier `specs/` du monorepo : une PR de specs, relue sur sa preview, puis une PR de code empilée dessus), ou dans un **dépôt de specs** séparé, dédié à un projet ou partagé entre plusieurs, dont l'application reçoit un export du cahier des charges et une copie des tokens. Les skills fonctionnent de la même façon partout ([`depot-specs.md`](references/depot-specs.md)).

```text
orbe-app/specs/        dans l'application : <projet> vaut specs
├── ui/, prototype/, requirements/

orbe-specs/            dépôt dédié : <projet> vaut .
├── ui/                specs (ce skill)
├── prototype/         prototype (skill prototype-ui)
├── requirements/      cahier des charges (skill requirements-doc)
├── reflexions/        analyses d'une question ouverte, avant de la maquetter
├── dossiers/          un sujet précis, détaillé et lu dans le code (pages HTML, publiées sur le site)
└── calculateurs/      pages interactives de calcul (coûts, dimensionnement), publiées sur le site

specs/                 dépôt partagé : <projet> vaut orbe, atlas…
├── orbe/              ui/, prototype/, requirements/
└── atlas/…
```

## Structure

```
specs-ui/
├── SKILL.md                         workflow
├── references/
│   ├── tailwind.md                  tokens, cadres, annotations, catalogue de composants
│   ├── qualite-ui.md                principes de qualité UI et grille de revue
│   ├── propositions.md              construire 3 propositions : disposition + thème
│   ├── site-existant.md             extraire et reproduire l'identité d'un site
│   ├── redaction-specs.md           inventaire, anatomie d'un écran, états, itérations
│   ├── claude-ai.md                 chat claude.ai : archive du projet, version autonome, réseau (trois skills)
│   ├── depot-specs.md               où vivent les specs (application ou dépôt de specs), PR de specs et de code, migration
│   └── hebergement.md               artifact ou site statique : vues de revue, Google Cloud + IAP, Cloudflare Pages, CI et previews
├── templates/
│   ├── propositions.html            3 dispositions × 3 thèmes, combinables en direct
│   ├── specs.html                   document de specs (2 écrans d'exemple)
│   ├── tokens.css                   identité du produit
│   ├── contexte.md                  mémoire du projet (CONTEXTE.md)
│   ├── design-system.html           catalogue de composants exporté vers le Design System
│   ├── design-system-daisyui.html   le même catalogue, sur les classes de daisyUI
│   └── design-sync/                 modèles du paquet « tokens seuls » pour Claude Design
└── scripts/
    ├── build.mjs                    construit le site depuis ses sources ; vues --changes (revue) et --status (à développer)
    ├── site.mjs, views.mjs          modules du build : compilation du site, vues de revue, lecture d'une référence git
    ├── stage.mjs                    assemble les livrables, dossiers et calculateurs d'un projet en un site statique
    ├── pr-scope.mjs                 specs dans l'application : la branche touche-t-elle les specs, le code, les deux ?
    ├── daisyui.mjs                  daisyUI dans les pages : feuilles des composants employés, thème sur les tokens
    ├── split.mjs                    découpe un document existant en sources par écran
    ├── capture.mjs                  contrôles et captures (planche --sheet, --frames, --thumbnails, --themes)
    ├── check-contrast.mjs           contrôle WCAG AA des tokens
    ├── prepare-publish.mjs          pages à publier, --check : artifact en retard sur le site local
    ├── bundle.mjs                   version autonome en un seul fichier HTML (specs, prototype, cahier des charges)
    ├── pack.mjs                     archive le dossier du projet en .zip et le restaure (chat claude.ai)
    ├── migrate-layout.mjs           range specs-ui/, prototype-ui/, cdc/ (versions 1.x, 2.x) dans specs/
    ├── extract-identity.mjs         identité d'un site ou d'un code, captures
    ├── recover.mjs                  reconstitue les sources depuis le site publié (sources perdues)
    ├── regroup.mjs                  regroupe les écrans (lots → fonctionnalités), identifiants inchangés
    ├── upgrade.mjs                  mise à niveau d'un document ancien sans sources
    ├── typography.mjs               typographie française
    ├── export-design-system.mjs     (facultatif) dossier Design System pour Claude Design
    └── design-sync-package.mjs      (facultatif) paquet « tokens seuls » envoyé par /design-sync
```

## Prérequis

- **Node.js 18+** pour les scripts (aucune dépendance).
- **Chrome ou Chromium** (facultatif) pour les captures de site et la vérification du rendu. Chemin personnalisé : variable `CHROME_PATH` ; options en plus : `CHROME_ARGS` (`--no-sandbox` dans un conteneur).
- Navigateur avec accès à `cdn.jsdelivr.net` et Google Fonts pour afficher les maquettes (Tailwind et Lucide sont chargés depuis le CDN). Avec daisyUI, ses feuilles viennent aussi du CDN. La version autonome (`bundle.mjs`) intègre Tailwind, Lucide et daisyUI, et s'ouvre sans réseau.

## Exemples de demandes

- « On démarre un back-office pour gérer les abonnements presse, rien n'est encore défini côté UI. Fais-moi des specs UI. »
- « Ajoute une page "Mes alertes" à notre espace client <https://exemple.fr/compte>, en gardant le style du site. »
- « Voici notre charte (bleu #003b71, police Marianne) : maquette le parcours de dépôt de dossier, desktop et mobile. »
- « Sur E3, remplace la modale par un panneau latéral et ajoute un filtre par auteur. »
- « E5 est livré, E6 est en cours ; sur E3 le code n'affiche pas Codex, note l'écart. »
- « Déplace les specs du dépôt de specs dans `specs/` de l'application, avec leur historique. »
- « Ouvre la PR de specs pour le nouvel écran d'export, puis la PR de code par-dessus. »
- « Montre-moi seulement ce qui a changé dans les specs sur cette branche. »
- « Qu'est-ce qui reste à développer, et quels écarts sont ouverts ? »
- « Déploie les specs sur notre bucket GCS derrière IAP, avec une preview par PR. »

## Installation

```bash
# Dans le dépôt qui contient les specs : l'application ou le dépôt de specs (choix de l'agent en interactif)
npx skills add <source> --skill specs-ui

# Globalement, pour tous vos projets
npx skills add <source> --skill specs-ui -g
```

`<source>` vaut `<compte>/skills` depuis GitHub, ou le chemin d'une copie locale du dépôt (`~/www/skills`).
