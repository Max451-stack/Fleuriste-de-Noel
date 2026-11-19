// Registre des espèces : chacune sait se construire seule (tige, feuilles, tête) sur l'îlot de test.
// construire(r, rng, decor) renvoie un groupe dont l'origine est le pied de la tige, avec
// userData = { tete, ombres: [{ objet, rayon }], materiauxPetales, triangles }.

import { construirePlante } from './dahlia.js';
import { construireAraignee } from './araignee.js';
import { construireScabieuse } from './scabieuse.js';
import { construireBranche } from './branche.js';
import { construireEchinops, construireGomphrena } from './boules.js';
import { construireAnemone, construireHellebore } from './coupes.js';
import { construireEremurus, construireEpiOrchidee } from './epis.js';
import { construireFuchsia, construireAmarante } from './pendants.js';
import { construireBaies } from './baies.js';
import { construireFritillaire } from './fritillaire.js';
import { construireAllium, construireCraspedia, construireGrappe, construireFeuillage } from './remplissage.js';

export const ESPECES = {
  dahlia: { nom: 'dahlia pompon', construire: (r, rng, decor) => construirePlante(r, rng, decor) },
  araignee: { nom: 'chrysanthème araignée (écarté)', construire: construireAraignee },
  echinops: { nom: 'échinops', construire: construireEchinops },
  gomphrena: { nom: 'gomphrena', construire: construireGomphrena },
  anemone: { nom: 'anémone', construire: construireAnemone },
  hellebore: { nom: 'hellébore', construire: construireHellebore },
  eremurus: { nom: 'eremurus', construire: construireEremurus },
  orchidee: { nom: "épi d'orchidée", construire: construireEpiOrchidee },
  fuchsia: { nom: 'fuchsia', construire: construireFuchsia },
  amarante: { nom: 'amarante', construire: construireAmarante },
  scabieuse: { nom: 'scabieuse', construire: construireScabieuse },
  branche: { nom: 'branche à bourgeons', construire: construireBranche },
  baies: { nom: 'baies', construire: construireBaies },
  fritillaire: { nom: 'fritillaire', construire: construireFritillaire },
  allium: { nom: 'allium', construire: construireAllium },
  craspedia: { nom: 'craspedia', construire: construireCraspedia },
  grappe: { nom: 'petites grappes', construire: construireGrappe },
  feuillage: { nom: 'feuillage', construire: construireFeuillage },
};

export const ORDRE = Object.keys(ESPECES);
