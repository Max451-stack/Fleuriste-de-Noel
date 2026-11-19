// Réglages par défaut de la scène. Le panneau ?debug=1 les modifie en direct ;
// « copier les réglages » sort ce même objet en JSON.

import { DAHLIA, VASES } from './palettes.js';
import { reglagesVase, SILHOUETTES } from './vase.js';

// Couleurs d'un vase pour une ligne du cabinet (corps, motif, bandes).
export const couleursVase = (ligne, silhouette) => reglagesVase(ligne, silhouette, VASES);

export const REGLAGES_DEFAUT = {
  graine: 7,
  ligne: 'I',

  // Vase (étape 2)
  vase: 'potiche', // jarre | potiche | rond
  vaseMotif: SILHOUETTES.potiche.motif, // aucun | fleurs | bandes | feuilles | treillis
  ...couleursVase('I', 'potiche'),
  vaseHauteur: 0.9,
  vaseLargeur: 1.0, // ventre
  vaseCol: 1.0, // largeur du col
  vaseVernis: 0.5, // brillance de l'émail

  // Couleurs du dahlia
  couleurExterieur: DAHLIA.I.exterieur,
  couleurCoeur: DAHLIA.I.coeur,
  couleurPointe: DAHLIA.I.pointe,
  profondeurBase: 0.52, // assombrissement à la base de chaque pétale (1 = aucun)

  // Chrysanthème araignée (étape 2, fleurs)
  tailleAraignee: 0.5, // envergure (rayon de la tête)
  araigneeTubes: 100, // nombre de tubes de la couche extérieure

  // Famille B : anémone, hellébore
  tailleAnemone: 0.3,
  tailleHellebore: 0.3,

  // Famille A : échinops, gomphrena
  tailleEchinops: 0.2,
  tailleGomphrena: 0.1,

  // Scabieuse
  tailleScabieuse: 0.42,
  scabieusePetales: 12,

  // Branche à bourgeons
  hauteurBranche: 1.95,

  // Baies
  densiteBaies: 1,

  // Fritillaire
  hauteurFritillaire: 1.45,
  tailleFritillaire: 0.3, // longueur de la grande cloche

  // Remplissage
  tailleAllium: 0.2,
  alliumFleurs: 90,
  tailleCraspedia: 0.12,
  craspediaTetes: 150,

  // Bouquet
  detailBouquet: 0.65, // 1 = tout le détail ; moins = moins de pétales, de tubes et de petites pièces

  // Lumière
  lumiereIntensite: 1.5,
  lumiereAzimut: -38, // degrés, négatif = vient de la gauche
  lumiereHauteur: 52, // degrés au-dessus de l'horizon
  lumiereCouleur: '#FFE2B4',
  ambiance: 0.5,
  ciel: '#FFF0D8',
  sol: '#B9A3C6',
  enveloppe: 0.35, // lumière qui « enveloppe » les formes (douceur)
  contreJour: 0.55,
  transparence: 0.45,

  // Pétales
  petales: 230,
  tailleTete: 0.4,
  longueurPetale: 1.0,
  largeurPetale: 1.0,
  courbure: 1.0, // creux des pétales (en coupe)
  incurvation: 0.35, // pointe qui se replie vers l'intérieur
  irregularite: 0.5,
  modeleBoule: 0.55, // l'éclairage suit la forme de boule (0 = chaque pétale pour lui seul)

  // Ombres
  ombres: true,
  ombreForce: 0.55,
  ombreDouceur: 1.0,

  // Texture
  grainPinceau: 0.55,
  detailPetale: 1.0, // nervures, bord ondulé, pli central (0 = pétales lisses)
  grainPapier: 0.22,

  // Effets (chacun désactivable)
  rayon: true,
  poussieres: true,
  balancement: true,
  herbe: true,
  densiteHerbe: 1.0,
  vignette: true,
};
