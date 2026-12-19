# Réflexions, dossiers et calculateurs

Trois livrables facultatifs du projet, à côté du cahier des charges. Ils préparent une décision, l'expliquent ou la chiffrent, sans jamais la remplacer : les specs et le cahier des charges font foi.

| Livrable | Quand | Fichier |
|---|---|---|
| Réflexion | une question ouverte demande une analyse avant de la trancher ou de la maquetter (coûts, faisabilité, plusieurs pistes) | `<projet>/reflexions/<sujet>.md`, en Markdown |
| Dossier | un sujet technique doit être expliqué en détail (sécurité d'un secret, trajet d'une donnée, fonctionnement d'un service) | `<projet>/dossiers/<sujet>.html`, page HTML autonome |
| Calculateur | un outil de calcul aide à chiffrer (coût, dimensionnement, quotas) | `<projet>/calculateurs/<sujet>.html`, page HTML autonome avec ses scripts |

## 1. Réflexion

Elle porte sa date et son statut (brouillon, tranchée), la question posée, ce qui existe déjà (écrans, règles, parties du cahier des charges), les pistes avec leurs conséquences, et une recommandation.

- Une piste technique retenue devient une décision **DT-xx** (étape 2) ; une piste produit, une décision datée de `99-annexes.md`, ou une évolution des specs (skill `ui-specs`).
- Une fois tranchée, son en-tête renvoie aux décisions, écrans, règles et itération qui la portent. Elle reste comme trace du raisonnement, citée par `REQUIREMENTS.md`, et par `CONTEXTE.md` des specs si elle a changé des écrans.

## 2. Dossier

Une page HTML autonome, avec son style et ses schémas. Un dossier :

- est **écrit à partir du code**, lu à des commits nommés, et précise ce qu'il ne couvre pas ;
- **cite les identifiants** qu'il éclaire (règles RF, exigences NF, décisions DT) ; le cahier des charges et `REQUIREMENTS.md` renvoient à lui (`../dossiers/<sujet>.html` depuis `requirements/`) ;
- **suit le code** : quand une PR change ce qu'il décrit, il est relu et corrigé dans la PR de specs suivante, avec ses commits et sa date. Un écart entre le dossier et le code se tranche comme un écart des specs ; un écart entre le dossier et le cahier des charges se corrige dans le même temps.

## 3. Calculateur

Une page HTML autonome, avec ses scripts. Ses valeurs (tarifs, réglages, relevés) indiquent leur source et leur date. Il sert à chiffrer les coûts de l'infrastructure (8.10), les volumes des exigences non fonctionnelles ou les hypothèses d'estimation ; le chiffre retenu s'écrit dans le cahier des charges, qui fait foi.

## 4. En-tête et publication

Le `<head>` d'un dossier ou d'un calculateur porte :

- `<title>` et `<meta name="description">` ;
- `<meta name="specs:updated" content="AAAA-MM-JJ">` ;
- quand la page décrit du code, `<meta name="specs:sources" content="application@<commit> · bibliothèque@<commit>">`.

Sur un site statique, `stage.mjs` du skill `ui-specs` copie les dossiers et les calculateurs tels quels avec un bandeau commun, les classe sur l'accueil (« Dossiers », « Calculateurs ») et signale ce qui manque à leur en-tête ; avec `--changes`, le résumé de la PR liste ceux qui sont ajoutés, modifiés ou retirés. Les réflexions restent dans le dépôt, en Markdown.
