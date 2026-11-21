// Les ateliers (docs/ateliers.md) : un style par semaine. Ligne I : le style peint actuel (lot 1, inchangé) ;
// ligne II : l'atelier de laine (formes fabriquées dans Blender, js/laine.js), par défaut ; ?ateliers=0 la remet dans
// le style peint (les espèces sans modèle peint retombent alors sur les options de secours de js/days.js).
// Lignes III et IV : style peint, en attendant leurs ateliers.

const params = new URLSearchParams(location.search);
export const AVEC_LAINE = params.get('ateliers') !== '0';

// Espèces que le site sait dessiner dans le style peint (générateurs de js/bouquet.js et js/vase.js).
export const PEINTES = new Set([
  'dahlia', 'scabieuse', 'echinops', 'gomphrena', 'anemone', 'hellebore',
  'branche', 'eremurus', 'orchidee',
  'fritillaire', 'fuchsia', 'amarante',
  'jarre', 'potiche', 'rond',
]);

// Espèces de la semaine 2 qui existent en laine (assets/laine/formes) : nérine, allium, patte de kangourou et népenthès
// n'existent qu'en laine.
export const EN_LAINE = new Set([
  'dahlia', 'nerine', 'allium_schubertii', 'anemone', 'echinops', 'gomphrena', 'scabieuse',
  'eremurus', 'kangourou', 'orchidee', 'nepenthes', 'fuchsia', 'amarante',
  'jarre', 'potiche', 'rond',
]);

// La ligne est-elle dessinée en laine ?
export const enLaine = (ligne) => AVEC_LAINE && ligne === 'II';

// Une espèce est-elle construite pour cette ligne (son style) ? Sinon, le jour retombe sur les options de secours.
export const estConstruite = (espece, ligne) => PEINTES.has(espece) || (enLaine(ligne) && EN_LAINE.has(espece));

// L'atelier de laine une fois chargé (js/laine.js) ; null tant qu'il ne l'est pas (ou s'il n'a pas pu l'être).
export const atelier = { laine: null };
