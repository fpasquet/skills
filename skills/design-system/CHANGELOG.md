# Journal des versions

## 1.3.1 · 19/12/2026

- **Relecture du français**, sens inchangé : `SKILL.md`, README, références, gabarits (conventions, mémoire, pages MDX, commentaires des feuilles) et commentaires des scripts. « Pointé sur » devient « qui pointe vers » ou « relié à », « thèmes intégrés coupés » devient « désactivés », « ce que daisyUI n'a pas » devient « ne fournit pas », et les phrases télégraphiques sont complétées. Le README précise que les specs de `ui-specs` vivent dans l'application ou dans un dépôt à part.

## 1.3.0 · 19/12/2026

- **Specs de `screenspec`** : `specs-ui` quitte ce dépôt pour [`fpasquet/screenspec`](https://github.com/fpasquet/screenspec), sous le nom `ui-specs`. Les renvois suivent (tokens, contrastes avec `check-contrast.mjs`, daisyUI) ; le format des specs et le vocabulaire des tokens ne changent pas. L'en-tête d'une nouvelle copie des tokens nomme `ui-specs` : une copie existante reste à jour, `tokens.mjs` ne compare que la source et l'empreinte.

## 1.2.2 · 03/12/2026

- **`tokens.mjs`, specs déplacées** : quand les specs changent de place (dépôt de specs vers `specs/` de l'application, ou l'inverse), les tokens sont les mêmes mais la provenance change. La copie est maintenant réécrite avec sa nouvelle provenance, au lieu de « déjà à jour, rien d'écrit », même avec `--force`.

## 1.2.1 · 01/12/2026

- Documentation : les specs peuvent vivre dans `specs/` de l'application (`specs-ui` 3.11.0) aussi bien que dans un dépôt de specs. Dans les deux cas, l'application garde une copie des tokens (`tokens.mjs`) : un changement d'identité passe par la PR de specs, puis la copie par la PR de code. Un import direct de `specs/ui/tokens.css` n'est plus présenté comme une ancienne disposition, mais comme un raccourci qui mêle les deux PR.

## 1.2.0 · 07/11/2026

- **daisyUI 5** : ses classes peuvent devenir les classes sémantiques du design system, réglées par les tokens
  (`references/daisyui.md`). Mode repéré seul (`@plugin "daisyui"` dans une feuille ; le paquet installé seul ne le
  change pas et n'active pas les règles `daisyui-*`), déclaré par les specs (`site.json` → `daisyui`, lu par
  `scaffold.mjs --specs`, qui installe leur version), ou choisi par `scaffold.mjs --classes daisyui`. Éprouvé sur une
  application Vite qui utilisait daisyUI avec ses thèmes, et sur une application Next.js en monorepo dont le design
  system à classes du projet passe à daisyUI (Storybook 10, histoires rendues dans Chromium, accessibilité bloquante,
  lint) :
  - passage des classes du projet à daisyUI (`daisyui.md`) : classe homonyme d'un même composant réécrite sur
    daisyUI, d'un autre composant renommée (`toggle`, bouton bascule contre interrupteur), variantes renommées
    (`btn-danger` → `btn-error`) ;
  - thème daisyUI `app` pointé sur les tokens dans `theme.css` (`--color-base-100` sur `surface`, `--radius-field` sur
    `radius-control`, `--size-field` tiré de `--spacing-control`), à côté des variables de shadcn ; `primary`,
    `success`, `warning` et `info` restent les tokens eux-mêmes ; mode sombre par le bloc `.dark`, que daisyUI suit ;
  - thèmes intégrés coupés (`@plugin "daisyui" { themes: false; }`, ajouté à la feuille d'entrée) : ils sont dans la
    couche `base`, qui l'emporte sur les tokens, et `dark` s'appliquait dès que le système était en sombre ;
  - `scaffold.mjs` pré-remplit les tokens avec le thème en place (thème intégré, recouvert par celui du projet ;
    oklch converti en hexadécimal), sans les couleurs d'état d'un thème intégré, qui sont des fonds ;
  - cascade : daisyUI range ses classes dans la couche des utilitaires, sa règle de base dans la sous-couche
    `daisyui.l1.l2.l3`. Un réglage du projet s'écrit dans cette sous-couche, d'où les modificateurs (`btn-sm`) et le
    JSX l'emportent encore. Une règle de `@layer components` sur une classe de daisyUI ne s'applique pas ;
    `@utility btn`, que propose la documentation de daisyUI, écrase `btn-circle` et parfois le JSX
    (`btn font-bold` restait en medium) ;
  - `--border` est l'épaisseur des bordures chez daisyUI : en mode daisyUI, le thème de shadcn ne le déclare pas. Sa
    couleur (`var(--color-line)`, hors couche) l'emporterait sur le thème daisyUI : `btn` passerait à 3px, `input`,
    `checkbox` et `card-border` perdraient leur bordure. `--color-border` pointe sur le token dans `@theme inline`, que
    `retoken.mjs` lit aussi (`border-border` → `border-line`) ;
  - audit : ligne `daisyui` dans l'en-tête, et règles `daisyui-builtin-theme`, `daisyui-theme-value` (valeur propre
    ou token redéclaré), `daisyui-theme-missing` (variable sans valeur), `daisyui-border` (couleur sous le nom
    `--border`) et `daisyui-layer` (règle hors de la sous-couche de base, nom lu dans la version installée) ; les
    classes de daisyUI sont connues des contrôles de la documentation ; `data-theme` est permis dans les sélecteurs ;
  - `rehome.mjs` refuse une classe qui reprend un nom de daisyUI (`card`, `card-title`), signale l'équivalent de
    daisyUI d'un composant de shadcn (`dialog` → `modal`) et laisse ses classes dans le JSX ;
  - `retoken.mjs` réécrit les couleurs et rayons de daisyUI avec les tokens (`bg-base-100` → `bg-surface`,
    `rounded-box` → `rounded-card`) ;
  - gabarits à sections par bibliothèque de classes (`if:own`, `if:daisyui`) : conventions, mémoire, pages de
    documentation, thème, feuille des classes ; modèle `templates/ui/button-daisyui/` (CVA → `btn`, `btn-error`,
    `btn-square`) ; `versions.json` avec daisyUI 5.7.50.
- `hardcoded-color` voit aussi une couleur en dur dans une variable dont le nom a des chiffres (`--color-base-100`).
- `scaffold.mjs` ne prend plus la dépendance `storybook` pour le script du même nom.
- `scaffold.mjs --specs` signale les tokens que lisent les feuilles du socle et qui manquent à la copie des specs
  (`--color-overlay` de `classes/overlay.css`, absent des specs jusqu'à `specs-ui` 3.8.0) : le build échouait sur
  `bg-overlay`, sans dire quoi ajouter aux specs.

## 1.1.0 · 07/11/2026

- **Tokens des specs copiés, plus importés** : les specs du skill `specs-ui` vivent dans un dépôt de specs, à part, et l'application ne peut plus importer leur `tokens.css`. Elle en garde une copie, précédée d'un commentaire de provenance (dépôt, chemin, empreinte), qu'on ne modifie jamais à la main.
  - `tokens.mjs` pose et recopie la copie (`--from <projet>/ui`), liste les tokens ajoutés et retirés, et refuse sans `--force` de remplacer un fichier qui n'est pas une copie ou une copie modifiée à la main. `--check` dit si la copie est en retard sur les specs ou modifiée (`--strict` en CI). L'empreinte ignore les espaces et les guillemets, qu'un formateur peut changer.
  - Une feuille d'entrée qui importait encore les tokens des specs (`specs/ui/tokens.css`, ancienne disposition) importe la copie. Les notes du script donnent les chemins depuis l'application ; `SKILL.md` dit depuis où se lisent `<app>` et `--from`, et où se note le chemin du dépôt de specs.
  - `scaffold.mjs --specs <projet>/ui` pose la copie dans `<styles>/tokens.css` et note sa provenance dans la mémoire ; `--tokens` vers un fichier hors du dépôt est refusé.
  - L'audit affiche la provenance de la copie et signale une copie modifiée (`tokens-copy-edited`).
  - Ancienne disposition (`specs/ui/tokens.css` dans le dépôt de l'application, sans copie) : toujours importé tel quel, avec une note pour passer à la copie.

## 1.0.0 · 27/10/2026

- Première version, tirée du design system d'un projet Next.js : tokens en source unique, thème shadcn/ui pointé sur les tokens, classes sémantiques posées par les variantes CVA, un dossier par composant, pas d'attribut `data-slot`, Storybook documenté avec accessibilité bloquante, lint des classes Tailwind.
- Trois modes : créer à partir de l'existant, maintenir, migrer (shadcn/ui d'origine, Tailwind v3, CSS Modules, Sass, styled-components, bibliothèques de composants).
- **`audit.mjs`** : état des lieux en lecture seule, compteurs par règle, `--json` et `--strict`.
- **`scaffold.mjs`** : pose le socle sans rien écraser (tokens, thème, classes, Storybook, vitest, ESLint, conventions, mémoire) et affiche les dépendances à installer.
- **`rehome.mjs`** : range un composant ajouté par la CLI de shadcn (un fichier par sous-composant, `index.ts`), retire les `data-*`, remplace les utilitaires par des classes sémantiques et écrit un premier jet de sa feuille.
- Éprouvée aussi sur un monorepo dont les composants vivent dans un paquet partagé, que plusieurs applications consomment :
  - les alias au nom du paquet et les `@import` de paquet sont repérés ;
  - `rehome.mjs` met à jour les `exports` du paquet et signale le code qui ciblait les `data-slot` retirés ;
  - `scaffold.mjs` sait poser les tokens d'un thème shadcn écrit dans la feuille d'entrée, et suit le catalogue pnpm ;
  - l'audit signale `bg-muted` (`muted-background`) ;
  - Storybook rend le JSX même sous `"jsx": "preserve"`, et ses histoires passent dès le premier lancement en CI ;
  - `scaffold.mjs` propose une cible `make storybook` quand le dépôt a un `Makefile` ;
  - `rehome.mjs` lit toutes les chaînes d'un `cn(…)`, garde les marqueurs `group` et `peer` dans le JSX et traduit
    `group-*`, `peer-*`, les propriétés arbitraires, `translate-*`, marges et rayons arbitraires, `calc()` imbriqués ;
    il signale la classe d'une partie visée par la feuille mais posée nulle part ;
  - l'audit accepte les attributs que Radix pose sans équivalent ARIA (`data-side`, `data-placeholder`) et ne compte
    comme classe définie que le sujet d'un sélecteur ;
  - `rehome.mjs` traite les `className={`…`}` et écrit les déclarations avant l'`@apply`, pour qu'un variant
    (`sm:max-w-lg`) les remplace ;
  - gabarit `classes/overlay.css` (`overlay`, `popup`) et token `overlay`, communs aux calques de Radix ;
  - le `viteFinal` du gabarit filtre les avertissements « use client » au build de Storybook ;
  - `rehome.mjs` réécrit les couleurs, ombres et rayons de shadcn avec les tokens, d'après la correspondance de
    `theme.css` ; il ne prend plus les constantes en majuscules pour des composants, réexporte les types avec
    `type` et ignore le contenu des chaînes pour garder un import ;
  - `rehome.mjs` traduit aussi `in-*`, `has-data-[…]`, les ancêtres arbitraires (`[[data-side=left]_&]`), les
    pixels vers l'échelle (`w-[2px]` → `w-0.5`), cible par sa classe la variante qu'un parent posait en `data-variant`
    et fusionne deux conditions sur le même pair ;
  - `rehome.mjs` range un sous-dossier de registre (imports relatifs réécrits d'un niveau), transforme les classes
    conditionnelles de `cn(…)` (`variant === 'grid' && […]`, `isListening && '…'`) en classes de modificateur, laisse
    dans le JSX les marqueurs que le lint du projet déclare (`toaster`, `not-prose`), exporte toujours les types et
    garde `X.displayName` avec son composant ;
  - `retoken.mjs` : réécrit les classes de shadcn d'une application avec les tokens, sans toucher aux noms qui sont
    aussi des tokens (`muted`) ;
  - `rehome.mjs --keep-classes` découpe un fichier d'application à plusieurs composants (sur place s'il est déjà
    dans son dossier, `index.ts` limité à l'API d'origine), nomme les parties d'après leur rôle (`h4` → `-title`)
    et signale celles qui restent nommées d'après leur balise ;
  - l'audit accepte `--allow-data` pour l'attribut d'une bibliothèque sans classe stable ; le fragment ESLint lint
    les constantes de classes ; variante `can-hover:` dans le thème.
  - promotion de composants de l'application dans le design system : `rehome.mjs` laisse dans le JSX les classes
    que les feuilles du projet définissent déjà (`field-trigger`), ne pose la classe racine que sur le `cn(…)` qui
    transmet `className`, traite `disabled && …` et signale les ternaires de classes.
  - formulaires sur le `Field` de shadcn, avec un contexte qui relie libellé, aide et erreur au contrôle
    (`references/components.md`) ; l'audit vérifie que le tsconfig résout les alias de `components.json`
    (`shadcn-alias`) ; `rehome.mjs` ajoute l'entrée `exports` d'un nouveau composant, vise par sa classe la partie
    d'un groupe nommé (`group/field`), traduit `[&>[data-slot=…]]` et `has-data-[…]`, réécrit `bg-muted` en
    fond du thème, et signale les `data-*` restés dans le JSX et les dépendances que la CLI a réécrites à plat.
  - Storybook : histoires de `UI` par catégorie en anglais (`UI/Forms/Field`), ordre dans le `storySort` du gabarit ;
    bouton icône à la hauteur des contrôles quand `h-control` diffère de celle de shadcn.
  - audit de la documentation : classes et tokens cités en exemple qui n'existent pas (`doc-unknown-name`), texte du
    gabarit laissé à compléter (`doc-placeholder`) ; gabarit des conventions sans chemin du skill à la place d'une
    commande, avec des exemples que le skill produit lui-même (`overlay.css`, `input`, `field-error`).
- Éprouvée aussi sur un blog Vite rendu côté serveur, au design system maison (Atomic design, tokens nommés d'après la
  palette, échelles nommées, Storybook 7), sur Base UI :
  - **échelles restreintes** : les noms de Tailwind (`p-4`, `text-sm`), chaque famille remise à zéro dans les tokens
    puis seuls les pas retenus redéclarés ; pas d'échelle nommée (`p-m`) ni de token qui change selon l'écran
    (`references/tokens.md`) ; la page Tokens liste chaque échelle avec sa classe, un aperçu, sa valeur en rem et en
    pixels ; l'audit signale les pas hors de l'échelle (`off-scale`), les tokens redéfinis à un point de rupture
    (`responsive-token`) et les échelles non restreintes (`unrestricted-scale`) ; `rehome.mjs` met en TODO les
    classes de shadcn qui en sortent ;
  - **Base UI** : style `base-*` de `components.json` repéré, gabarits (conventions, pages, calques) écrits avec
    `render`, `data-open` et `data-closed` ; `rehome.mjs` traduit les variantes de `shadcn/tailwind.css`
    (`data-open:`, `data-horizontal:`, `data-checked:`) et réimporte `cn` depuis la fonction du projet ;
  - **`cn`** : tailwind-merge prenait une taille de texte des tokens pour une couleur (`cn('text-compact',
    'text-ink')` supprimait la taille) ; `references/setup.md` donne la configuration, l'audit la vérifie
    (`merge-config`) ;
  - repérage d'une feuille d'entrée hors des emplacements habituels (`src/styles.css` qui importe la feuille de
    Tailwind) et de tokens rangés dans `theme.css` ; `scaffold.mjs` voit les `@import` d'une feuille importée, ne
    double plus l'import du thème et propose `@base-ui/react` plutôt que `radix-ui` ;
  - l'audit signale une couleur en dur dans une variable locale d'un composant, ignore les noms de paquets cités par
    la documentation, lit le titre d'une histoire dans son meta (pas la prop `title` d'un composant), compte les
    histoires dont l'accessibilité ne bloque pas (`a11y-todo`) et ne demande pas de documenter les classes du HTML
    externe ;
  - migration : accessibilité en `todo` histoire par histoire, jamais globale (vitest n'affiche rien) ; montée de
    Storybook 7, vitest 1 et Vite 5 (`references/migration.md`) ; fragment ESLint avec `externalClasses`, sans lint
    des classes dans les tests ; `rehome.mjs` importe les feuilles dans l'ordre alphabétique ; `--spacing` redéclaré
    hors de `@theme` pour les animations de `tw-animate-css`.
  - recette du blog lancé : les composants actuels de shadcn reçoivent la `ref` en prop (React 19) et la perdent en
    React 18 (règle `react18-ref`, `forwardRef` documenté) ; points de rupture écrits en dur dans les feuilles
    (`breakpoint-literal`) ; donnée exportée par un fichier d'histoires et affichée comme une histoire
    (`story-export`) ; paramètres de Storybook 7 ignorés par la version 10 (`defaultViewport`) ;
  - page Tokens : tokens en `@theme static` (sinon un pas inutilisé s'affiche vide), aperçu de texte borné, colonne
    Sombre seulement avec un mode sombre ; classes génériques importées avant les feuilles des composants ;
  - l'audit ignore les fichiers que le lint ignore (icônes générées), connaît les utilitaires `@utility`, ne demande pas
    les classes des blocs partagés sur la page Classes et trouve `cn` sans `components.json` ; le fragment ESLint lint
    aussi les constantes de classes en camelCase (`menuClassName`) ; `rehome.mjs --keep-classes` range dans son propre
    fichier une table qui cite plusieurs composants (`mdxComponents`), au lieu d'un import circulaire.
- Échelle restreinte appliquée aussi au monorepo du premier essai (pas utilisés gardés, pas rares arrondis après
  comparaison des captures) :
  - la fonction `--spacing(8)` de Tailwind demande la variable `--spacing` du thème, retirée par la remise à zéro :
    build cassé ; `rehome.mjs` écrit `var(--spacing-8)` et l'audit signale l'appel (`off-scale`) ;
  - `rounded` sans suffixe disparaît avec `--radius-*: initial` : signalé comme hors de l'échelle ;
  - tailwind-merge 2, écrit pour Tailwind v3, signalé (`merge-config`), qui ne s'applique plus à une application
    consommatrice d'un paquet du design system.
