# Publier : artifact claude.ai ou site statique

Consignes communes aux skills de la chaîne. Les livrables construits (specs, prototype, cahier des charges) sont des fichiers HTML statiques : ils se lisent dans un **artifact** claude.ai, sur un **site statique** déployé par la CI, ou les deux. Rien dans les sources ne dépend de l'un ou de l'autre.

## 1. Choisir

| | Artifact claude.ai | Site statique |
|---|---|---|
| Qui publie | l'agent, avec l'outil Artifact (`prepare-publish.mjs`) | la CI, à chaque fusion et pour chaque PR |
| Qui lit | les comptes claude.ai de l'organisation, ou un lien public | qui l'hébergement laisse passer : IAP, SSO, réseau interne, ou tout le monde (site public) |
| Revue d'une PR | non : une seule version en ligne | preview par PR, vue des changements, résumé en commentaire |
| Retours | bouton « Retours » (copier l'export), commentaires de l'artifact | bouton « Retours » (copier ou télécharger l'export) |
| Sans Claude | non | oui : n'importe quel agent, ou personne |

Les deux se cumulent : un artifact pour le client, le site pour l'équipe. Le choix se note dans la mémoire du projet (`CONTEXTE.md` → « Publication »), et les adresses dans les fichiers de configuration :

- **artifact** : `sources/site.json` → `artifact`, `prototype.json` → `artifact`, `requirements.json` → `artifacts.requirements` ;
- **site statique** : `sources/site.json` → `url` (adresse du site des specs, par exemple `https://specs.orbe.dev/main/ui/`), `prototype.json` → `url`, `requirements.json` → `url`. Le cahier des charges et son export renvoient alors chaque écran à sa page sur le site, au lieu de l'artifact.

Sans outil Artifact (autre agent que Claude, CI), le site statique est la seule publication : l'agent construit, et la CI déploie au push.

## 2. Ce qui se construit et se déploie

| Usage | Commandes (depuis la racine du dépôt, `<projet>` = `specs` dans l'application) |
|---|---|
| Site principal (branche par défaut) | `build.mjs <projet>/ui --status`, `build.mjs <projet>/requirements`, `build.mjs <projet>/prototype` s'il existe, puis `stage.mjs` |
| Preview d'une PR de specs | `build.mjs <projet>/ui --changes origin/<base> --status`, `build.mjs <projet>/requirements --changes origin/<base>`, puis `stage.mjs … --url <adresse de la preview> --changes origin/<base>` |
| Ce qui reste à développer | `build.mjs <projet>/ui --status` (défaut `gap,change,doing,todo` ; `--status gap` pour les seuls écarts) |

- **Vues de revue** (skill `specs-ui`, `build.mjs`) : `site/_changes/` montre seulement les états d'écran ajoutés, modifiés (maquette, composant partagé, statut), déplacés ou retirés, chacun avec sa version d'avant et la liste des textes retirés et ajoutés, puis les sections modifiées des index de groupe (règles, points ouverts, journal) ; `site/_status/` montre les états non livrés, par statut. Elles renvoient au site complet, à côté d'elles, et ne vont jamais dans l'artifact.
- **Changements du cahier des charges** (skill `requirements-doc`, `build.mjs --changes`) : `changes.html` et `changes.md`, identifiant par identifiant (RF, CA, NF, DT, RQ : ajouté, modifié avec avant et après, retiré), et le texte modifié hors identifiants.
- La référence se compare depuis le point de départ de la branche (merge-base), comme le diff d'une PR, et les modifications non commitées comptent : la vue se construit aussi en local, avant d'ouvrir la PR. La CI récupère tout l'historique (`fetch-depth: 0`).
- **`stage.mjs <projet> <out> [--url <adresse>] [--changes [<ref>]]`** (skill `specs-ui`) assemble ce qui est construit : `index.html` (livrables, dossiers, calculateurs et vues de revue), `ui/`, `prototype/`, `requirements/index.html` et `requirements/changes.html`, `dossiers/` et `calculateurs/` (pages copiées avec un bandeau commun), et `changes.md`, résumé pour le commentaire de PR (liens absolus avec `--url` ; avec `--changes`, les dossiers et calculateurs ajoutés, modifiés ou retirés depuis le point de départ de la branche). Les fichiers de suivi (`.published.json`) n'y vont pas.
- Les pages chargent Tailwind, les polices et les icônes depuis un CDN (jsdelivr, Google Fonts) : le navigateur du lecteur doit y accéder. Pour une lecture hors ligne, la version autonome (`bundle.mjs`) reste disponible.

## 3. Google Cloud : bucket privé, Cloud Run et IAP

IAP ne protège pas un bucket servi directement : le site se sert depuis un service Cloud Run (image nginx) qui monte le bucket en lecture seule, et IAP s'active sur ce service. C'est le montage décrit par Google dans « [Enable IAP for Cloud Storage buckets](https://cloud.google.com/iap/docs/enabling-gcs-cloud-run) » : s'y reporter pour les commandes à jour, celles-ci donnent l'ordre des étapes.

```sh
# Une fois par projet : l'API d'IAP et son agent de service, qui n'existe pas avant d'être créé
gcloud services enable iap.googleapis.com
gcloud beta services identity create --service=iap.googleapis.com     # service-<numéro>@gcp-sa-iap.iam.gserviceaccount.com

# Bucket privé, un dossier par version : main/ pour le site principal, pr-<n>/ pour les previews
gcloud storage buckets create gs://<bucket> --location=europe-west1 --uniform-bucket-level-access --public-access-prevention

# Service nginx qui sert le bucket (montage en lecture seule), IAP activé, aucun accès non authentifié
gcloud beta run deploy specs --region=europe-west1 --image=nginx --port=80 --execution-environment=gen2 \
  --service-account=<compte du service> --min-instances=0 \
  --add-volume=name=site,type=cloud-storage,bucket=<bucket>,readonly=true,mount-options=implicit-dirs \
  --add-volume-mount=volume=site,mount-path=/usr/share/nginx/html \
  --no-allow-unauthenticated --iap

# L'agent d'IAP invoque le service ; les lecteurs : un groupe ou tout le domaine de l'organisation
gcloud run services add-iam-policy-binding specs --region=europe-west1 \
  --member=serviceAccount:service-<numéro>@gcp-sa-iap.iam.gserviceaccount.com --role=roles/run.invoker
gcloud beta iap web add-iam-policy-binding --region=europe-west1 --resource-type=cloud-run --service=specs \
  --member=domain:<domaine> --role=roles/iap.httpsResourceAccessor
```

- **Montage** : sans l'option `implicit-dirs`, les dossiers n'existent pas pour nginx (un bucket ne connaît que des objets) et `main/` répond 404. Le compte du service lit le bucket (`roles/storage.objectViewer`), et rien d'autre.
- **Racine** : un `index.html` à la racine du bucket redirige vers `main/` (`<meta http-equiv="refresh" content="0; url=main/">`), déposé avec le site principal.
- **Droits de qui déploie** (une personne, ou une chaîne de déploiement) : `roles/iap.admin` pour déclarer les lecteurs, et `roles/iam.serviceAccountUser` sur le compte du service, sans quoi la création échoue sur `iam.serviceaccounts.actAs`.
- **Terraform** : `google_cloud_run_v2_service` avec `iap_enabled = true` et `launch_stage = "BETA"`, le volume `gcs` (`mount_options = ["implicit-dirs"]`), `google_cloud_run_v2_service_iam_member` pour l'agent d'IAP, `google_iap_web_cloud_run_service_iam_member` pour les lecteurs, `google_cloud_run_domain_mapping` pour un domaine personnalisé. L'API et l'agent d'IAP se créent avant, à la main.
- **Adresse** : l'adresse `run.app` fonctionne derrière IAP dès le déploiement. Un domaine personnalisé (`specs.orbe.dev`) passe par le mappage de domaine de Cloud Run, sans coût fixe : IAP activé sur le service le suit. Après l'enregistrement DNS qu'indique le mappage, le certificat arrive en 15 à 60 minutes, pendant lesquelles l'adresse ne répond pas : attendre avant de conclure à un échec. Un équilibreur de charge, facturé en permanence, ne sert que là où le mappage n'est pas disponible.
- **Un seul site pour tous les livrables** : specs, cahier des charges et prototype s'assemblent par `stage.mjs` dans le même dossier de version ; un seul bucket, un seul service et un seul IAP les servent. Les réflexions (`<projet>/reflexions/`) restent dans le dépôt, en Markdown.
- **Previews** : une règle de cycle de vie du bucket supprime les objets de `pr-` après quelques semaines (`matchesPrefix`). Comme elle compte l'âge de chaque objet, une preview se **redépose en entier** à chaque push (supprimer le dossier, puis copier) : une synchronisation ne réécrirait pas les pages inchangées, qui disparaîtraient d'une PR encore active.
- Ailleurs, même principe : n'importe quel hébergement de fichiers derrière une authentification (S3 + CloudFront, GitHub Pages privé, serveur interne). Le skill ne crée aucune infrastructure.

## 4. CI : déployer le site et les previews (GitHub Actions)

Exemple pour des specs dans l'application (`<projet>` = `specs`) ; dans un dépôt de specs, remplacer `specs` par le dossier du projet et retirer `pr-scope.mjs`. Les skills s'installent aux versions de `skills-lock.json` (script `install-skills.mjs` du README du dépôt de skills). L'authentification à Google Cloud passe par Workload Identity Federation : aucun secret de compte de service dans le dépôt.

```yaml
# .github/workflows/specs.yml
name: Specs
on:
  pull_request:
  push:
    branches: [main]
    paths: ['specs/**']
permissions:
  contents: read
  id-token: write        # Workload Identity Federation
  pull-requests: write   # commentaire de la preview
concurrency:
  group: specs-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: true
jobs:
  specs:
    runs-on: ubuntu-latest
    env:
      BUCKET: gs://<bucket>
      SITE: https://<adresse du service>
      SKILLS: .claude/skills
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }   # les vues comparent avec la branche de base
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: node scripts/install-skills.mjs
      - id: scope                  # PR mélangée refusée ; seule une PR de specs a une preview
        if: github.event_name == 'pull_request'
        run: node $SKILLS/specs-ui/scripts/pr-scope.mjs specs --base origin/${{ github.base_ref }} --strict
      - id: build
        if: github.event_name == 'push' || steps.scope.outputs.scope == 'specs'
        run: |
          if [ "${{ github.event_name }}" = pull_request ]; then
            DEST=pr-${{ github.event.number }}; CHANGES="--changes origin/${{ github.base_ref }}"
          else
            DEST=main; CHANGES=""
          fi
          node $SKILLS/specs-ui/scripts/build.mjs specs/ui $CHANGES --status
          node $SKILLS/requirements-doc/scripts/build.mjs specs/requirements $CHANGES
          node $SKILLS/specs-ui/scripts/stage.mjs specs "$RUNNER_TEMP/site" --url "$SITE/$DEST/" $CHANGES
          echo "dest=$DEST" >> "$GITHUB_OUTPUT"
      - if: steps.build.outcome == 'success'
        uses: google-github-actions/auth@v2
        with:
          workload_identity_provider: ${{ vars.GCP_WORKLOAD_IDENTITY_PROVIDER }}
          service_account: ${{ vars.GCP_SPECS_DEPLOYER }}
      - if: steps.build.outcome == 'success'
        uses: google-github-actions/setup-gcloud@v2
      - if: steps.build.outcome == 'success'
        run: |
          DEST="$BUCKET/${{ steps.build.outputs.dest }}"
          if [ "${{ github.event_name }}" = pull_request ]; then
            gcloud storage rm --recursive "$DEST" --quiet || true    # tout redéposer : la règle de cycle de vie compte depuis le dernier push
            gcloud storage rsync --recursive "$RUNNER_TEMP/site" "$DEST"
          else
            gcloud storage rsync --recursive --delete-unmatched-destination-objects "$RUNNER_TEMP/site" "$DEST"
            printf '<!doctype html><meta http-equiv="refresh" content="0; url=main/">' | gcloud storage cp - "$BUCKET/index.html"
          fi
      - if: steps.build.outcome == 'success' && github.event_name == 'pull_request'
        env: { GH_TOKEN: '${{ github.token }}' }
        run: |
          [ -f "$RUNNER_TEMP/site/changes.md" ] || exit 0
          { echo "Preview : $SITE/${{ steps.build.outputs.dest }}/"; echo; cat "$RUNNER_TEMP/site/changes.md"; } > "$RUNNER_TEMP/comment.md"
          gh pr comment ${{ github.event.number }} --body-file "$RUNNER_TEMP/comment.md" --edit-last --create-if-none
```

```yaml
# .github/workflows/specs-cleanup.yml : la preview disparaît avec la PR
name: Specs preview cleanup
on:
  pull_request:
    types: [closed]
    paths: ['specs/**']
permissions: { contents: read, id-token: write }
jobs:
  cleanup:
    runs-on: ubuntu-latest
    steps:
      - uses: google-github-actions/auth@v2
        with:
          workload_identity_provider: ${{ vars.GCP_WORKLOAD_IDENTITY_PROVIDER }}
          service_account: ${{ vars.GCP_SPECS_DEPLOYER }}
      - uses: google-github-actions/setup-gcloud@v2
      - run: gcloud storage rm --recursive "gs://<bucket>/pr-${{ github.event.number }}" || true
```

- Le compte de déploiement a `roles/storage.objectAdmin` sur le bucket, et rien d'autre.
- Une PR ouverte depuis un fork n'obtient pas de jeton d'identité : pas de preview, le reste de la CI passe.
- La PR de code empilée sur la PR de specs (`depot-specs.md` §3) a pour base la branche de specs : `pr-scope.mjs` répond `code`, et elle n'a pas de preview de specs.
- Les sites construits ne se commitent jamais : la CI les reconstruit (quelques secondes).

## 5. CI : Cloud Build

Quand les déploiements de l'application passent déjà par Cloud Build, le site des specs peut y passer aussi : deux déclencheurs, un pipeline, un compte de service. Le pipeline reprend les étapes du §4 ; ce qui change :

| Déclencheur | Événement | Dépose |
|---|---|---|
| site principal | push sur la branche principale, fichiers `specs/**` et `skills-lock.json` | `main/`, et la redirection de la racine |
| preview | pull request, toute branche de base | `pr-<n>/`, la vue des changements, le commentaire |

- **Un déclencheur de pull request ne filtre pas sur les fichiers** : il tourne sur chaque PR, et le build décide avec `pr-scope.mjs` (portée `specs` : preview ; sinon arrêt sans erreur). Placer ce contrôle le plus tôt possible : une PR de code ne paie alors que l'installation des skills.
- **Le clone n'a qu'un commit**, sans branche de base : `pr-scope.mjs` et `--changes` n'ont rien à comparer. Le build récupère l'historique et la base (`git fetch --unshallow <dépôt> +refs/heads/<base>:refs/remotes/origin/<base>`), avec un jeton en lecture (`contents: read`) d'une application GitHub. Le jeton passe par des variables d'environnement (`GIT_CONFIG_COUNT`, `GIT_CONFIG_KEY_0=http.https://github.com/.extraHeader`, `GIT_CONFIG_VALUE_0=Authorization: Basic <base64 de x-access-token:jeton>`), jamais dans `.git/config` ni dans le journal. Ajouter `safe.directory` pour le dossier du build.
- **Substitutions** : `_PR_NUMBER` et `_BASE_BRANCH` n'existent que pour une PR ; `substitutionOption: ALLOW_LOOSE` laisse le même pipeline servir aux deux déclencheurs.
- **Commentaire** : Cloud Build n'a pas de jeton GitHub. L'application GitHub, avec `pull_requests: write`, crée ou met à jour un seul commentaire, retrouvé par un marqueur caché (`<!-- specs-preview -->`).
- **Fermeture d'une PR** : Cloud Build n'a pas d'événement pour elle ; la règle de cycle de vie (§3) efface seule la preview.
- **Compte de service du build** : `roles/storage.objectAdmin` sur le bucket, `roles/logging.logWriter`, l'accès au secret de l'application GitHub. Qui déclare les déclencheurs (Terraform, chaîne de déploiement) doit pouvoir agir en tant que ce compte (`roles/iam.serviceAccountUser`).
- Un premier dépôt du site principal se lance à la main après la création du déclencheur (`gcloud builds triggers run <déclencheur> --branch=main`).

## 6. Cloudflare Pages

Une autre façon de servir le site statique, sans serveur ni bucket : un projet Cloudflare Pages reçoit le dossier de `stage.mjs` tel quel. Le site est **public** par défaut ; pour le réserver, Cloudflare Access (Zero Trust) se pose sur le domaine personnalisé **et** sur `*.<projet>.pages.dev`, sans quoi les previews restent ouvertes.

- **Un projet par site**, distinct de celui d'un éventuel site de documentation : branche de production `main`. Le déploiement de `--branch=main` est le site principal, celui d'une autre branche une preview servie sur `<branche>.<sous-domaine>`, où `<sous-domaine>` vaut `<projet>.pages.dev`, ou un nom suffixé (`orbe-specs-a1b.pages.dev`) si le nom était pris : le lire sur Cloudflare plutôt que le supposer.
- **Deux secrets** dans le dépôt : un jeton d'API avec la permission « Account › Cloudflare Pages › Edit », et l'identifiant du compte. Le projet se crée au premier déploiement (`wrangler pages project create <projet> --production-branch=main`, qui répond « already exists » ensuite).
- **Domaine personnalisé** : une seule fois, dans **Workers & Pages › <projet> › Custom domains**. Si la zone DNS est sur le même compte, Cloudflare propose de créer l'enregistrement.
- **Previews** : la branche `pr-<n>` donne l'adresse stable `pr-<n>.<sous-domaine>`, que le commentaire de la PR donne une fois pour toutes. Les déploiements restent dans l'historique du projet : rien à effacer à la fermeture de la PR.
- `wrangler` s'appelle par `npx -y wrangler@<version exacte>` : pas besoin d'installer les dépendances du dépôt pour déployer.

Le workflow reprend le §4 ; seules changent l'adresse de la preview et le dépôt :

```yaml
# .github/workflows/specs.yml (extrait : installation des skills, pr-scope.mjs et commentaire comme au §4)
env:
  CLOUDFLARE_PAGES_PROJECT: orbe-specs
  SITE_URL: https://specs.orbe.dev
steps:
  # … checkout (fetch-depth: 0), setup-node, install-skills.mjs, pr-scope.mjs (id: scope)
  - name: Destination
    id: dest
    if: github.event_name != 'pull_request' || steps.scope.outputs.scope == 'specs'
    env:
      CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
      CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
    run: |
      if [ "${{ github.event_name }}" != pull_request ]; then
        echo "branch=main" >> "$GITHUB_OUTPUT"; echo "url=$SITE_URL" >> "$GITHUB_OUTPUT"; exit 0
      fi
      branch="pr-${{ github.event.number }}"
      subdomain=$(curl -fsS -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
        "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/$CLOUDFLARE_PAGES_PROJECT" \
        | node -e 'let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => console.log(JSON.parse(s).result.subdomain))')
      echo "branch=$branch" >> "$GITHUB_OUTPUT"; echo "url=https://$branch.$subdomain" >> "$GITHUB_OUTPUT"
  # … build.mjs et stage.mjs avec --url "${{ steps.dest.outputs.url }}" (§2)
  - if: steps.dest.outcome == 'success'
    env:
      CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
      CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
    run: >-
      npx -y wrangler@4.164.0 pages deploy "$RUNNER_TEMP/site" --project-name="$CLOUDFLARE_PAGES_PROJECT"
      --branch="${{ steps.dest.outputs.branch }}" --commit-hash="${{ github.event.pull_request.head.sha || github.sha }}" --commit-dirty=true
```

- Sans les secrets (PR depuis un fork), le site se construit sans se déployer : un avertissement suffit, la CI passe.
- Le projet Pages se crée avant de lire son sous-domaine : au tout premier passage d'une PR, la création précède l'étape « Destination ».
