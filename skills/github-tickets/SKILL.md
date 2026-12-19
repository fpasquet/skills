---
name: github-tickets
description: >
  Crée, prend, termine et trie les tickets (issues) d'un dépôt GitHub en suivant ses propres conventions : modèles
  d'issues (.github/ISSUE_TEMPLATE), labels et leurs descriptions, CONTRIBUTING.md, modèle de PR, consignes des agents
  (AGENTS.md, CLAUDE.md), et le projet GitHub qui suit les tickets (Status, Priority, type du ticket). Créer : un
  ticket au format du modèle, sans doublon, ajouté au projet. Prendre : assigné, passé en cours, branche ou worktree,
  critères d'acceptation en liste de travail. Finir : critères vérifiés, contrôles du dépôt, PR en brouillon qui cite
  le ticket, ticket passé en revue. Trier : type, labels et priorité proposés pour les tickets qui en manquent.
  Utiliser dès que la personne parle de créer, ouvrir, rédiger, prendre, commencer, terminer, livrer ou trier un
  ticket, une issue, un bug à signaler, une tâche du backlog ou du board GitHub, même sans dire « ticket ».
compatibility: >
  gh (GitHub CLI) connecté, avec la portée project pour les projets ; Node 18+ pour le script ; git.
metadata:
  version: "1.1.2"
---

# Tickets GitHub

Ce skill prend en charge les gestes répétés autour d'un ticket : le créer au bon format, le prendre, le livrer, trier ceux qui
arrivent. **Les conventions viennent du dépôt, jamais du skill** : modèles, labels, statuts, noms de branche, contrôles
et règles de PR se lisent dans le dépôt à chaque fois. Le skill n'impose rien qu'un dépôt n'ait pas déclaré.

Échanges, corps des tickets et descriptions de PR dans la langue du dépôt (celle de ses modèles et de son
`CONTRIBUTING.md`) ; titres, branches et commits selon ses conventions.

## Économiser le contexte

1. **Lire seulement ce que le mode demande** (table ci-dessous), et dans un fichier long, la section utile (`grep -n`
   des titres, puis `sed -n`), jamais tout `CONTRIBUTING.md` ni tous les modèles.
2. **Un ticket se lit par `ticket.mjs show`** (type, labels, assignés, champs, parent, sous-tickets, tickets qui le
   bloquent ou qu'il bloque, statut dans le projet, en quelques lignes), puis `gh issue view <n> --comments` pour le texte. Ne jamais utiliser `--json` sans liste de champs.
3. **Chercher plutôt que lister**, issues et PR ensemble, ouvertes ou fermées :
   `gh search issues --include-prs --repo <propriétaire>/<dépôt> "<mots>" --limit 10`.
4. **Labels avec leur description** (`gh label list --json name,description --limit 200`) : la description indique à
   quoi sert un label (domaine, partie du code, dossier de documentation) ; c'est souvent tout ce qu'il faut pour classer.

| Mode | À lire dans le dépôt |
|---|---|
| Créer | le modèle choisi dans `.github/ISSUE_TEMPLATE/`, les labels, la section de `CONTRIBUTING.md` sur les tickets |
| Prendre | le ticket, la section de `CONTRIBUTING.md` sur la prise d'un ticket, les règles de branche d'`AGENTS.md` ou `CLAUDE.md` |
| Finir | le ticket, `.github/pull_request_template.md`, les contrôles demandés avant une PR (`AGENTS.md`, `CONTRIBUTING.md`, cibles `check` d'un Makefile, scripts du `package.json`) |
| Trier | la liste des tickets ouverts, les labels, les règles de priorité de `CONTRIBUTING.md` |

## Le projet et les champs

Le **projet** est le projet GitHub (Projects) qui suit les tickets : lien dans `CONTRIBUTING.md` ou le `README.md`,
sinon `gh project list --owner <propriétaire>`. Le donner au script par `--project <propriétaire>/<numéro>` ou
`GITHUB_TICKETS_PROJECT` ; un ticket déjà dans un seul projet n'en a pas besoin.

```bash
node <skill>/scripts/ticket.mjs show <ticket>                       # type, labels, champs, liens, statut
node <skill>/scripts/ticket.mjs set <ticket> Status="In progress"   # champ du projet (ajoute le ticket au projet)
node <skill>/scripts/ticket.mjs set <ticket> Type=Bug Priority=High # type du ticket, champ de l'organisation
```

`<ticket>` : numéro (dépôt courant), `<propriétaire>/<dépôt>#<n>` ou URL. Les noms de champs et d'options se
comparent sans casse ; avec un nom inconnu, le script liste les champs et options existants. `Champ=` efface la valeur. Le
script ne règle ni labels ni assignés : `gh issue edit <n> --add-label … --add-assignee @me`.

## Écritures distantes

Créer ou modifier un ticket, pousser une branche ou ouvrir une PR, c'est écrire sur GitHub. **Annoncer chaque écriture et
attendre l'accord de la personne**, sauf si elle l'a déjà donné pour cette tâche ou si les consignes du dépôt le
permettent. Une PR s'ouvre en brouillon ; le skill ne la marque jamais comme prête pour la revue et ne la fusionne jamais.

**Agent lancé par une plateforme, sans personne au clavier** (les consignes du dépôt ou la demande l'indiquent) : la
plateforme publie et fait avancer le ticket. Ne rien pousser, n'ouvrir aucune PR, ne changer ni statut ni assigné :
s'arrêter aux commits et au compte rendu.

## Créer un ticket

1. **Comprendre la demande** : le constat ou le besoin, où il se voit, ce qui permettra de dire que c'est fait. Ce qui
   manque se demande en une seule fois ; ce qui se déduit (dépôt, version, partie du code) se cherche au lieu d'être
   demandé.
2. **Chercher un doublon**, dans les issues **et les PR** (un besoin peut avoir été livré sans ticket), ouvertes ou
   fermées. La recherche de GitHub ne ramène ni le pluriel au singulier ni une langue à l'autre : varier les
   formulations (singulier et pluriel, synonymes), dans chaque langue du dépôt (titres et textes peuvent différer), et
   ajouter les mots du code concerné (composant, route, fichier). **Indiquer à la personne ce qui a été cherché** et les
   tickets ou PR proches trouvés, même s'il n'y en a aucun. Un ticket proche se propose à la place, ou en lien
   (`Refs #n`).
3. **Choisir le modèle** dans `.github/ISSUE_TEMPLATE/` : son `name` et sa `description` indiquent quand le choisir. Lire
   ce seul fichier : `title` (préfixe du titre), `type`, `labels`, et ses champs `body`, dans l'ordre.
4. **Rédiger au format du formulaire**, comme GitHub le rend : pour chaque champ, `### <label>`, une ligne vide, puis
   la valeur ; un champ facultatif vide vaut `_No response_` ; une liste déroulante donne l'option choisie ; des cases
   à cocher, `- [X] <label>` ou `- [ ] <label>`. Les blocs `markdown` du modèle ne se recopient pas. Les **critères
   d'acceptation**, s'il y en a, se rédigent un par ligne (`- [ ] …`), vérifiables par quelqu'un qui n'a pas suivi la
   conversation.
5. **Classer** : les labels du modèle, puis ceux dont la description correspond (domaine, partie touchée), et une
   priorité selon les règles du dépôt. Aucun label inventé : un manque se signale.
6. **Préalable** : si le modèle ou `CONTRIBUTING.md` demandent un travail avant celui-ci (specs, documentation,
   décision) et le suivent dans un ticket à part, le rédiger aussi, selon le modèle et le titre que le dépôt indique,
   avec ses propres critères ; ce qui relève du préalable sort des critères du ticket principal. Sans convention du
   dépôt, le proposer sans l'imposer.
7. **Montrer le ticket**, et son préalable s'il y en a un (titre, type, labels, priorité, corps), et attendre l'accord,
   puis :

   ```bash
   gh issue create --title "<titre>" --body-file <fichier> --label "<a>,<b>" --type <Type>
   node <skill>/scripts/ticket.mjs set <n> Status=<statut d'entrée> Priority=<priorité> --project <p>
   ```

   Sans `--type` (gh ancien) : `ticket.mjs set <n> Type=<Type>`. Le statut d'entrée est le premier du projet
   (souvent Backlog), sauf règle du dépôt. Le préalable se crée ensuite, lié au ticket principal comme le dépôt
   l'indique : sous-ticket qui le bloque (`gh issue create … --parent <n> --blocking <n>`), ou seulement bloquant
   (`--blocking <n>`) ; sur un ticket existant, `gh issue edit <n> --add-sub-issue <m> --add-blocked-by <m>`. Si `gh` est trop
   ancien pour ces options, lier les tickets dans l'interface web et le signaler.

Aucun secret dans un ticket : au plus les 4 derniers caractères d'un jeton ou d'une clé. Une faille de sécurité suit
la procédure du dépôt (`SECURITY.md`) avant tout ticket public.

## Prendre un ticket

1. **Lire le ticket** (`show`, puis `gh issue view <n> --comments`) et vérifier qu'il peut être pris : critères
   d'acceptation présents, statut « prêt » si le projet en a un, aucune autre personne assignée, aucun préalable ouvert :
   ni ticket ouvert dans « Bloqué par » de `show`, ni PR de documentation ou de specs à fusionner d'abord si le dépôt
   l'exige. Sinon, le signaler en nommant ce qui bloque, et s'arrêter. Un sous-ticket ouvert qui ne bloque pas se signale
   seulement : il peut être une partie du travail.
2. **S'assigner et passer le ticket en cours** (accord de la personne) : `gh issue edit <n> --add-assignee @me`, puis
   `ticket.mjs set <n> Status="<statut en cours>"`.
3. **Créer la branche** depuis la branche par défaut à jour (`git fetch origin`), nommée selon le dépôt ; par défaut
   `<type>/<sujet-en-kebab-case>`, le type tiré du ticket (Bug → `fix`, Feature → `feat`, tâche → `chore`, `refactor`,
   `docs`, `ci` selon sa nature). Si la personne travaille sur plusieurs tickets à la fois, ou si le dépôt le demande,
   créer un worktree à côté du dépôt : `git worktree add ../<dépôt>-<sujet> -b <branche> origin/<branche par défaut>`.
4. **Faire des critères la liste de travail** (outil de tâches de l'agent s'il existe), un critère par tâche.
5. **Lire ce que les labels désignent** : la description d'un label de domaine ou de partie du code indique souvent
   quel dossier de documentation ou de code lire ; s'en tenir à celui-là.
6. Un **bug** commence par un test ou une commande qui le reproduit et échoue.

## Finir un ticket

1. **Critère par critère**, indiquer où il est rempli (fichier, test) ; un critère non rempli se signale, avec la raison.
2. **Lancer les contrôles du dépôt** : la commande qu'il désigne avant une PR (cible `check` d'un Makefile, script
   `check`, ou la liste de `CONTRIBUTING.md`) ; une version limitée aux changements pendant le travail si elle existe.
   Vérifier les messages de commit si le dépôt a commitlint
   (`npx commitlint --from origin/<branche par défaut> --to HEAD`). Dans un worktree sans `node_modules`, appeler les
   binaires du dépôt principal plutôt que de réinstaller.
3. **Relecture du dépôt** : si ses consignes déclarent un sous-agent de relecture pour la fin d'un travail, le lancer.
4. **Rédiger la PR** à partir de `.github/pull_request_template.md` : chaque section remplie, cases cochées seulement
   pour ce qui a été fait, ticket cité (`Fixes #<n>` s'il est entièrement traité, `Refs #<n>` sinon). Titre selon les
   conventions du dépôt.
5. **Avec l'accord de la personne** : pousser, ouvrir la PR en brouillon (`gh pr create --draft`), puis
   `ticket.mjs set <n> Status="<statut en revue>"`.

## Trier les tickets

1. **Repérer les tickets à trier** : ouverts sans type, sans label de domaine, sans priorité ou sans statut dans le
   projet (`gh issue list --state open --limit 200 --json number,title,labels`, puis `show` sur les seuls candidats),
   et les tickets bloqués (`gh issue list --search "is:blocked" --state open`) dont le statut indique qu'on peut
   les prendre.
2. **Proposer un tableau** : numéro, titre, type, labels, priorité, et la raison en quelques mots ; signaler les
   doublons probables, les tickets sans critères, ceux qui attendent un préalable que le dépôt demande sans qu'il
   existe, et ceux marqués comme prêts alors qu'un ticket ouvert les bloque.
3. **Appliquer après validation**, ticket par ticket (`gh issue edit`, `ticket.mjs set`) ; un doublon se ferme avec
   la raison « not planned » et un lien vers l'autre ticket.
