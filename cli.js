import { pathToFileURL } from 'node:url';
import { getScraper, scrapers } from './scrapers/index.js';

const names = new Map([
  ['site', 'site'], ['url', 'url'], ['out', 'outDir'], ['max', 'max'],
  ['delay', 'delay'], ['concurrency', 'concurrency'], ['page-size', 'pageSize'],
  ['title-include', 'titleInclude'], ['variant', 'variants'], ['next-action-id', 'nextActionId'],
  ['job-id', 'jobId'], ['from-checkpoint', 'fromCheckpoint'],
]);
const flags = new Map([
  ['resume', ['resume', true]], ['verbose', ['verbose', true]],
  ['grouped', ['grouped', true]], ['require-email', ['requireEmail', true]],
  ['no-require-email', ['requireEmail', false]], ['include-without-email', ['requireEmail', false]],
]);
const specific = ['titleInclude', 'variants', 'pageSize', 'grouped', 'nextActionId'];

export function parseArgs(args) {
  const parsed = {};
  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === '--help' || token === '-h') return { help: true };
    if (token === '--list') return { list: true };
    const match = token.match(/^--([^=]+)(?:=(.*))?$/);
    if (!match) throw new Error('Argument inconnu ' + token);
    const [, name, inline] = match;
    if (flags.has(name) && inline === undefined) {
      const [key, value] = flags.get(name);
      parsed[key] = value;
      continue;
    }
    const key = names.get(name);
    if (!key) throw new Error('Option inconnue ' + token);
    const value = inline ?? args[++i];
    if (!value?.trim() || value.startsWith('--')) throw new Error('Valeur manquante pour --' + name);
    if (key === 'variants') {
      (parsed.variants ??= []).push(value.trim());
    } else if (['delay', 'max', 'pageSize', 'concurrency'].includes(key)) {
      const n = Number(value);
      if (!Number.isSafeInteger(n) || n < (key === 'delay' ? 0 : 1)) {
        throw new Error('Valeur incorrecte pour --' + name);
      }
      parsed[key] = n;
    } else {
      parsed[key] = value;
    }
  }
  const { site, url, ...options } = parsed;
  if (!site || !url) throw new Error('Les options --site et --url sont obligatoires. Voir --help.');
  const scraper = getScraper(site);
  for (const key of specific) {
    if (Object.hasOwn(options, key) && !scraper.options.includes(key)) {
      throw new Error('Option incompatible avec ' + site + ' (' + key + ').');
    }
  }
  options.requireEmail ??= scraper.requireEmail;
  return { site, url, options };
}

function printSites() {
  for (const [id, { label }] of Object.entries(scrapers)) console.log(id.padEnd(18), label);
}

function printHelp() {
  console.log('node cli.js --site <site> --url "<URL>" [--resume] [options]\n');
  printSites();
  console.log([
    '',
    '--list                       Afficher les sites disponibles',
    '--max N                      Limiter les fiches à traiter',
    '--delay N                    Espacer les requêtes en ms (300 par défaut)',
    '--concurrency N              Détails simultanés (3 par défaut, de 1 à 20)',
    '--resume                     Reprendre la dernière collecte compatible',
    '--job-id ID                  Reprendre une collecte précise',
    '--from-checkpoint CHEMIN     Importer un ancien .checkpoint.json en lecture seule',
    '--out DOSSIER                Export historique dans un sous-dossier par collecte',
    '--require-email              Garder les fiches avec email',
    '--no-require-email           Inclure aussi les fiches sans email',
    '--include-without-email      Alias de --no-require-email',
    '--title-include TEXTE        Filtrer les titres (Ausbildung.de et AUBI-plus)',
    '--grouped                    Une ligne par annonce (Ausbildung.de)',
    '--next-action-id ID          Identifiant de pagination (Ausbildung.de)',
    '--variant TEXTE              Ajouter un terme, option répétable (AUBI-plus)',
    '--page-size N                Taille de page (AUBI-plus)',
    '--verbose                    Afficher la progression',
    '--help, -h                   Afficher cette aide',
  ].join('\n'));
}

export async function main(args) {
  const { help, list, site, url, options } = parseArgs(args);
  if (help) return printHelp();
  if (list) return printSites();
  const controller = new AbortController();
  const interrupt = () => controller.abort();
  process.once('SIGINT', interrupt);
  process.once('SIGTERM', interrupt);
  try {
    return await getScraper(site).run({
      url, options: { ...options, legacyExport: true }, signal: controller.signal,
      onProgress(event) {
        if (event.type === 'error') console.error(event.message);
        if (event.type === 'info' || (event.type === 'progress' && options.verbose)) {
          console.log(event.message);
        }
        if (event.type !== 'done') return;
        console.log('Fiches récupérées', event.offers);
        console.log('Fiches avec email', event.offersWithEmail);
        console.log('Emails distincts', event.uniqueEmails);
        console.log('Doublons ignorés', event.duplicates);
        console.log('Échecs de détail', event.errors);
        console.log('Lignes exportées', event.exported);
        console.log('JSON unifié', event.json);
        console.log('JSON historique', event.legacyPath);
        console.log('Checkpoint', event.checkpoint);
      },
    });
  } catch (error) {
    if (!controller.signal.aborted) throw error;
    process.exitCode = 130;
    console.error('Collecte interrompue. Relancer avec --resume pour continuer.');
  } finally {
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error('Erreur de collecte — ' + error.message);
    process.exitCode = 1;
  });
}
