// Composition du bouquet jour par jour (6 jours d'une ligne = un vase).
// Jour 1 : le vase. Jours 2 à 4 : une grappe de trois grosses fleurs (vedettes). Jour 5 : la ligne qui donne
// l'élan. Jour 6 : la touche folle qui retombe. À chaque choix, le code ajoute du remplissage (feuillage et
// petites fleurs) : le vase reste harmonieux quoi qu'on choisisse.
// Un « choix » = l'identifiant d'une option ; un « élément » = ce que construit `bouquet.js`.

import { elementsComplets } from './bouquet.js';

export const JOURS = {
  1: {
    role: 'vase',
    titre: 'Jour 1 · Choisis ton vase',
    options: [
      { id: 'jarre', nom: 'Jarre' },
      { id: 'potiche', nom: 'Potiche' },
      { id: 'rond', nom: 'Rond' },
    ],
  },
  2: { role: 'vedettes', grappe: 0, titre: 'Jour 2 · Une grappe de grosses fleurs', options: [] },
  3: { role: 'vedettes', grappe: 1, titre: 'Jour 3 · Une deuxième grappe', options: [] },
  4: { role: 'vedettes', grappe: 2, titre: 'Jour 4 · La troisième grappe', options: [] },
  5: { role: 'ligne', titre: 'Jour 5 · La ligne qui donne l\'élan', options: [{ id: 'branche', nom: 'Branche à bourgeons' }] },
  6: {
    role: 'folle',
    titre: 'Jour 6 · La touche folle qui retombe',
    options: [
      { id: 'baies', nom: 'Baies' },
      { id: 'fritillaire', nom: 'Fritillaire' },
    ],
  },
};
const VEDETTES_OPTIONS = [
  { id: 'dahlia', nom: 'Dahlia' },
  { id: 'araignee', nom: 'Araignée' },
  { id: 'scabieuse', nom: 'Scabieuse' },
];
for (const j of [2, 3, 4]) JOURS[j].options = VEDETTES_OPTIONS;

export const DERNIER_JOUR = 6;

// Indices (dans PLANTES de bouquet.js) du remplissage ajouté automatiquement à chaque jour.
const REMPLISSAGE = { 2: [10, 5], 3: [3, 9, 11], 4: [6, 8, 13], 5: [4, 7], 6: [12] };
// Indices des plantes choisies : la ligne (jour 5) et la touche folle (jour 6).
const PLANTE_CHOISIE = { branche: 0, baies: 1, fritillaire: 2 };

// Éléments que construit le choix d'un jour (le choix du vase, jour 1, n'en ajoute aucun).
export function elementsDuChoix(jour, option) {
  const j = JOURS[jour];
  const liste = [];
  if (j.role === 'vedettes') {
    for (let k = 0; k < 3; k++) liste.push({ kind: 'vedette', index: j.grappe * 3 + k, espece: option });
  } else if (j.role === 'ligne' || j.role === 'folle') {
    const index = PLANTE_CHOISIE[option];
    liste.push({ kind: 'plante', index, espece: option });
  }
  for (const index of REMPLISSAGE[jour] || []) {
    liste.push({ kind: 'plante', index, espece: elementsComplets().find((e) => e.kind === 'plante' && e.index === index).espece });
  }
  return liste;
}

// Choix par défaut d'un jour (filet de sécurité, aperçus, tests) : vedettes variées, branche, baies.
export function choixParDefaut(jour) {
  return { 2: 'dahlia', 3: 'araignee', 4: 'scabieuse', 5: 'branche', 6: 'baies' }[jour];
}

// Tous les éléments d'un vase arrêté au jour N, avec les choix par défaut.
export function elementsJusquA(jour) {
  const liste = [];
  for (let n = 2; n <= Math.min(jour, DERNIER_JOUR); n++) liste.push(...elementsDuChoix(n, choixParDefaut(n)));
  return liste;
}
