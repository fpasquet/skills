# Publier : artifact claude.ai ou site statique

Consignes communes aux skills de la chaîne. Les livrables construits (specs, prototype, cahier des charges) sont des fichiers HTML statiques : ils se lisent dans un **artifact** claude.ai, sur un **site statique** déployé par la CI, ou les deux. Rien dans les sources ne dépend de l'un ou de l'autre.

## 1. Choisir

| | Artifact claude.ai | Site statique |
|---|---|---|
| Qui publie | l'agent, avec l'outil Artifact (`prepare-publish.mjs`) | la CI, à chaque fusion et pour chaque PR |
| Qui lit | les comptes claude.ai de l'organisation, ou un lien public | qui l'hébergement laisse passer : IAP, SSO, réseau interne |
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
| Preview d'une PR de specs | `build.mjs <projet>/ui --changes origin/<base> --status`, `build.mjs <projet>/requirements --changes origin/<base>`, puis `stage.mjs … --url <adresse de la preview>` |
| Ce qui reste à développer | `build.mjs <projet>/ui --status` (défaut `gap,change,doing,todo` ; `--status gap` pour les seuls écarts) |

- **Vues de revue** (skill `specs-ui`, `build.mjs`) : `site/_changes/` montre seulement les états d'écran ajoutés, modifiés (maquette, composant partagé, statut), déplacés ou retirés, chacun avec sa version d'avant et la liste des textes retirés et ajoutés, puis les sections modifiées des index de groupe (règles, points ouverts, journal) ; `site/_status/` montre les états non livrés, par statut. Elles renvoient au site complet, à côté d'elles, et ne vont jamais dans l'artifact.
- **Changements du cahier des charges** (skill `requirements-doc`, `build.mjs --changes`) : `changes.html` et `changes.md`, identifiant par identifiant (RF, CA, NF, DT, RQ : ajouté, modifié avec avant et après, retiré), et le texte modifié hors identifiants.
- La référence se compare depuis le point de départ de la branche (merge-base), comme le diff d'une PR, et les modifications non commitées comptent : la vue se construit aussi en local, avant d'ouvrir la PR. La CI récupère tout l'historique (`fetch-depth: 0`).
- **`stage.mjs <projet> <out> [--url <adresse>]`** (skill `specs-ui`) assemble ce qui est construit : `index.html` (livrables et vues de revue), `ui/`, `prototype/`, `requirements/index.html` et `requirements/changes.html`, et `changes.md`, résumé pour le commentaire de PR (liens absolus avec `--url`). Les fichiers de suivi (`.published.json`) n'y vont pas.
- Les pages chargent Tailwind, les polices et les icônes depuis un CDN (jsdelivr, Google Fonts) : le navigateur du lecteur doit y accéder. Pour une lecture hors ligne, la version autonome (`bundle.mjs`) reste disponible.

## 3. Google Cloud : bucket privé, Cloud Run et IAP

IAP ne protège pas un bucket servi directement : le site se sert depuis un service Cloud Run (image nginx) qui monte le bucket en lecture seule, et IAP s'active sur ce service. C'est le montage décrit par Google dans « [Enable IAP for Cloud Storage buckets](https://cloud.google.com/iap/docs/enabling-gcs-cloud-run) » : s'y reporter pour les commandes à jour, celles-ci donnent l'ordre des étapes.

```sh
# Bucket privé, un dossier par branche : main/ pour le site principal, pr-<n>/ pour les previews
gcloud storage buckets create gs://<bucket> --location=europe-west1 --uniform-bucket-level-access --public-access-prevention

# Service nginx qui sert le bucket (montage en lecture seule), IAP activé, aucun accès non authentifié
gcloud beta run deploy specs --region=europe-west1 --image=nginx --port=80 --execution-environment=gen2 \
  --add-volume=name=site,type=cloud-storage,bucket=<bucket>,readonly=true \
  --add-volume-mount=volume=site,mount-path=/usr/share/nginx/html \
  --no-allow-unauthenticated --iap

# Lecteurs : un groupe ou tout le domaine de l'organisation
gcloud beta iap web add-iam-policy-binding --region=europe-west1 --resource-type=cloud-run --service=specs \
  --member=domain:<domaine> --role=roles/iap.httpsResourceAccessor
```

- Le compte de service du service Cloud Run lit le bucket (`roles/storage.objectViewer`), l'agent de service d'IAP l'invoque (`roles/run.invoker`, ajouté par la console ou à la main selon le guide).
- Un domaine personnalisé (`specs.orbe.dev`) passe par un équilibreur de charge ou le mappage de domaine de Cloud Run ; l'adresse `run.app` suffit pour commencer.
- **Previews** : une règle de cycle de vie du bucket supprime les objets de `pr-` après quelques semaines (`matchesPrefix`), en plus de la suppression à la fermeture de la PR (§4).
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
          node $SKILLS/specs-ui/scripts/stage.mjs specs "$RUNNER_TEMP/site" --url "$SITE/$DEST/"
          echo "dest=$DEST" >> "$GITHUB_OUTPUT"
      - if: steps.build.outcome == 'success'
        uses: google-github-actions/auth@v2
        with:
          workload_identity_provider: ${{ vars.GCP_WORKLOAD_IDENTITY_PROVIDER }}
          service_account: ${{ vars.GCP_SPECS_DEPLOYER }}
      - if: steps.build.outcome == 'success'
        uses: google-github-actions/setup-gcloud@v2
      - if: steps.build.outcome == 'success'
        run: gcloud storage rsync --recursive --delete-unmatched-destination-objects "$RUNNER_TEMP/site" "$BUCKET/${{ steps.build.outputs.dest }}"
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
