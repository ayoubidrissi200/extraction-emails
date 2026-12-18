# extraction-email

Ce projet Node.js collecte les offres d’emploi et d’apprentissage de quatre sites allemands. La phase 2 fournit un CLI et une interface JavaScript commune.

## Installation

Node.js 18 ou supérieur est requis. Depuis la racine du projet, exécuter les commandes suivantes dans PowerShell.

~~~powershell
npm.cmd ci
npm.cmd test
node cli.js --list
node cli.js --help
~~~

Sous Linux ou macOS, utiliser `npm` à la place de `npm.cmd`. Le fichier `.env` est facultatif. Pour régler les délais d’expiration ou les tentatives par site, partir de `.env.example`. La version de Cheerio est fixée pour conserver la compatibilité avec Node 18.

## Lancer une collecte

~~~powershell
node cli.js --site arbeitsagentur --url "https://www.arbeitsagentur.de/jobsuche/suche?was=Pflegefachmann&wo=Berlin&suchbereich=ausbildung" --max 5 --verbose
node cli.js --site azubi --url "https://www.azubi.de/suche?text=Ausbildung+als+Pflegefachmann&location=" --max 5
node cli.js --site ausbildung-de --url "https://www.ausbildung.de/suche/?search=Pflegefachmann%2F-frau%7C" --max 5 --grouped --no-require-email
node cli.js --site aubi-plus --url "https://www.aubi-plus.de/suchmaschine/suche/?mSuggest=Pflegefachmann" --max 5 --require-email
~~~

Le filtre email est actif par défaut sur Arbeitsagentur, Azubi et Ausbildung.de. AUBI-plus inclut toutes les annonces. `--require-email` et `--no-require-email` permettent de changer ce choix. `--include-without-email` est aussi accepté.

| Option | Effet |
| --- | --- |
| `--max N` | Limite les fiches avant filtrage des emails. Sur Ausbildung.de, limite également les lignes exportées. |
| `--delay N` | Intervalle minimal entre deux départs de requête, en millisecondes. Par défaut 300. |
| `--concurrency N` | Nombre de détails en parallèle, de 1 à 20. Par défaut 3. |
| `--verbose` | Affiche chaque page, tentative et détail. |
| `--out DOSSIER` | Place le JSON historique dans un sous-dossier propre à la collecte. |
| `--title-include TEXTE` | Filtre les titres sur Ausbildung.de et AUBI-plus. |
| `--grouped` | Sur Ausbildung.de, conserve une ligne par groupe avec `nombre_places`, y compris si le nombre est inconnu. |
| `--next-action-id ID` | Remplace l’identifiant de pagination Next.js d’Ausbildung.de. |
| `--variant TEXTE` | Ajoute une variante AUBI-plus. Répétable. Toutes les recherches sont parcourues avant la fusion et la limite. |
| `--page-size N` | Fixe la valeur `anzahl` sur AUBI-plus. Par défaut 10. |

Sur Arbeitsagentur, une référence `id` dans l’URL est traitée en priorité. Sur Ausbildung.de, le mode par défaut produit une ligne par place connue. Plusieurs lignes identiques peuvent donc représenter une seule annonce. Les compteurs de fiches et d’adresses distinctes sont calculés avant cette expansion.

## Interruption et reprise

Une collecte reçoit un identifiant unique. Pour interrompre proprement le CLI, utiliser Ctrl+C une fois. Relancer avec la même URL et les mêmes variantes.

~~~powershell
$url = "https://www.azubi.de/suche?text=Pflege&location="
node cli.js --site azubi --url "$url" --max 5
node cli.js --site azubi --url "$url" --resume --max 10
~~~

- `--resume` recherche la dernière collecte compatible dans `runs/`, même si elle a commencé un autre jour. Sans ce drapeau, une nouvelle collecte est créée.
- `--job-id ID` reprend une collecte précise. Le site, l’URL et les variantes doivent correspondre.
- Répéter les options souhaitées lors de la reprise. En particulier, omettre `--max` permet de poursuivre sans limite.
- `--from-checkpoint "chemin/recherche.checkpoint.json"` importe un ancien checkpoint et son fichier voisin `.checkpoint.jsonl` dans un nouveau dossier. Les originaux sont lus uniquement. Une ancienne version de pagination peut nécessiter de parcourir de nouveau la liste, en réutilisant les fiches compatibles.
- Les détails en échec sont réessayés lors de la reprise. Les demandes simultanées de reprise du même identifiant sont bloquées.

## Résultats

Chaque sous-dossier `runs/<identifiant>/` contient les fichiers suivants.

| Fichier | Contenu |
| --- | --- |
| `job.json` | Site, paramètres, état et bilan de la collecte |
| `checkpoint.json` | Pages, cartes et position de reprise |
| `events.jsonl` | Un événement par détail récupéré ou échoué, y compris les fiches sans email |
| `results.json` | Tableau unifié des offres sélectionnées |
| `<recherche>_<date>.json` | Export du CLI au format historique, éventuellement dans `--out/<identifiant>/` |

Le modèle commun contient `source`, `refnr`, `url`, `date_debut`, `ville`, `entreprise`, `type_contrat`, `temps_travail`, `salaire`, `diplome_requis`, `metier`, `date_publication`, `date_modification`, `description`, `adresse`, `contact_nom`, `telephone` et `email` (tableau). Les dates gardent la précision fournie par le site. Certains sites fournissent aussi un titre, une durée, des informations de candidature ou un nombre de places. Le modèle unifié utilise `nombre_places` pour le champ historique `nb_places` d’AUBI-plus.

Les fichiers générés peuvent contenir des coordonnées personnelles. Ils sont exclus de Git, tout comme `.env`, `data/`, `output/` et `.scraper-state/`.

## Utiliser les modules JavaScript

~~~js
import { getScraper } from './scrapers/index.js';

const controller = new AbortController();
const offers = await getScraper('azubi').run({
  url: 'https://www.azubi.de/suche?text=Pflege&location=',
  options: { max: 5, delay: 500 },
  onProgress(event) {
    console.log(event.phase, event.processed, event.total, event.uniqueEmails);
  },
  signal: controller.signal,
});
~~~

`run` renvoie une promesse contenant un tableau d’offres. Les événements incluent l’identifiant, le site, la phase, les compteurs et un message. Lorsque le total est inconnu, le pourcentage reste nul jusqu’à la fin. Pour gérer plusieurs collectes indépendantes, utiliser un contrôleur par collecte et `Promise.allSettled`.

## Ajouter un site

1. Créer `scrapers/<site>/` sur le modèle d’Azubi. Définir la validation des URL, la configuration, la pagination, la récupération d’une fiche et la conversion vers les champs communs.
2. Dans `index.js`, exporter `source` et `run` à l’aide de `createRunner` dans `core/runner.js`. Utiliser le client HTTP fourni et enregistrer la position après chaque page avec `checkpoint.saveSearch`.
3. Définir la clé de dédoublonnage si le site utilise plusieurs catégories ou groupes. Conserver les règles spécifiques d’export dans le module du site.
4. Ajouter le chargement du module et ses options à `scrapers/index.js`. Compléter le CLI si une nouvelle option est nécessaire.
5. Ajouter dans `tests/scrapers/<site>/` des tests locaux de pagination, de contacts et de reprise. Vérifier avec `npm test`, puis avec une petite recherche réelle.
