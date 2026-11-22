// Les ateliers (docs/ateliers.md) : un style par semaine. Ligne I : le style peint actuel (lot 1, inchangé) ;
// ligne II : l'atelier de laine (formes fabriquées dans Blender, js/laine.js). La laine sert aussi de base aux lignes
// dont l'atelier n'est pas prêt : la ligne III (modèle du peintre) et la ligne IV (secours du confiseur).
// ?ateliers=0 remet tout dans le style peint (les espèces sans modèle peint retombent alors sur les options de secours
// de js/days.js, comme avant).

const params = new URLSearchParams(location.search);
export const AVEC_LAINE = params.get('ateliers') !== '0';

// Espèces que le site sait dessiner dans le style peint (générateurs de js/bouquet.js et js/vase.js).
export const PEINTES = new Set([
  'dahlia', 'scabieuse', 'echinops', 'gomphrena', 'anemone', 'hellebore',
  'branche', 'eremurus', 'orchidee',
  'fritillaire', 'fuchsia', 'amarante',
  'jarre', 'potiche', 'rond',
]);

// Espèces qui existent en laine (assets/laine/formes). Les dix espèces sans modèle peint (nérine, allium, patte de
// kangourou, népenthès, leucospermum, gloriosa, lanterne, protéa, héliconia, houx) n'existent qu'en laine.
// L'hellébore n'a pas encore de forme en laine : en attendant, la fleur ronde (tête penchée) le remplace.
export const EN_LAINE = new Set([
  'dahlia', 'nerine', 'allium_schubertii', 'anemone', 'echinops', 'gomphrena', 'scabieuse', 'hellebore',
  'leucospermum', 'gloriosa', 'protea',
  'eremurus', 'kangourou', 'orchidee', 'heliconia',
  'nepenthes', 'fuchsia', 'amarante', 'lanterne', 'houx',
  'jarre', 'potiche', 'rond',
]);

// Ateliers prêts, ligne par ligne : la ligne I garde le style peint ; les autres sont en laine tant que leur atelier
// (peintre, confiseur) n'est pas prêt.
const EN_LAINE_LIGNES = new Set(['II', 'III', 'IV']);

// La ligne est-elle dessinée en laine ?
export const enLaine = (ligne) => AVEC_LAINE && EN_LAINE_LIGNES.has(ligne);

// L'atelier du peintre (semaine 3) : à l'écran du jour, une toile remplace la scène 3D (js/chevalet.js, js/peintre.js) ;
// le bouquet en laine lui sert de modèle.
const EN_PEINTURE_LIGNES = new Set(['III']);
export const enPeinture = (ligne) => AVEC_LAINE && EN_PEINTURE_LIGNES.has(ligne);

// Une espèce est-elle construite pour cette ligne (son style) ? Sinon, le jour retombe sur les options de secours.
export const estConstruite = (espece, ligne) => PEINTES.has(espece) || (enLaine(ligne) && EN_LAINE.has(espece));

// L'atelier de laine une fois chargé (js/laine.js) ; null tant qu'il ne l'est pas (ou s'il n'a pas pu l'être).
export const atelier = { laine: null };
