// Catalogue des espèces pour l'interface (liste et choix de couleur) : groupes, et pour chaque espèce les couleurs
// naturelles par ligne (indices dans la palette de la ligne, d'après docs/fleurs.md). Toute couleur de la palette
// reste choisissable ; les couleurs naturelles sont simplement signalées et proposées en premier.

export const GROUPES = [
  { id: 'vedette', titre: 'Vedettes', especes: ['dahlia', 'scabieuse', 'echinops', 'gomphrena', 'anemone', 'hellebore'] },
  { id: 'ligne', titre: 'Lignes', especes: ['branche', 'eremurus', 'orchidee'] },
  { id: 'folle', titre: 'Touches folles', especes: ['fritillaire', 'fuchsia', 'amarante'] },
  { id: 'remplissage', titre: 'Remplissage', especes: ['grappe', 'feuillage', 'craspedia'] },
];

// Couleurs naturelles : ligne -> indices de palette.
export const COULEURS_NATURELLES = {
  dahlia: { I: [0, 1, 2, 3], II: [0, 1, 2], III: [0, 2, 3], IV: [0, 1, 2] },
  scabieuse: { I: [0, 1, 2, 3], II: [0, 1, 3], IV: [2, 3] },
  echinops: { I: [2], II: [0, 1] },
  gomphrena: { I: [0, 1, 2, 3], II: [0, 1, 2, 3], III: [0, 2, 3], IV: [0, 1, 2] },
  anemone: { I: [0, 1, 2, 3], II: [0, 1, 3], III: [2, 3], IV: [0, 1, 2] },
  hellebore: { I: [0, 3], IV: [2] },
  branche: { I: [0, 1, 3, 4], II: [3, 4], III: [3, 4], IV: [2, 4] },
  eremurus: { I: [0, 1, 3], II: [2, 3], III: [0, 1, 3] },
  orchidee: { I: [0, 1, 2, 3], II: [0, 1, 2, 3], III: [0, 3], IV: [2] },
  fritillaire: { I: [2, 3], II: [0, 1] },
  fuchsia: { I: [0, 1, 2, 3], II: [0, 1, 3], IV: [0, 1, 2] },
  amarante: { I: [1, 4], II: [0, 3, 4], IV: [0, 1, 3, 4] },
  grappe: { I: [0, 1, 2, 3], II: [0, 1, 2, 3], III: [0, 1, 2, 3], IV: [0, 1, 2, 3] },
  feuillage: { I: [4], II: [4], III: [4], IV: [4] },
  craspedia: { III: [0, 1, 3] },
};

export function estNaturelle(espece, ligne, indice) {
  return !!COULEURS_NATURELLES[espece]?.[ligne]?.includes(indice);
}
