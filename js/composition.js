// Composition du bouquet jour par jour (6 jours d'une ligne = un vase).
// Les options de chaque jour viennent de js/days.js (plan des 24 jours validé) : jour 1 le vase, jours 2 à 4 une
// grappe de trois grosses fleurs, jour 5 la ligne, jour 6 la touche folle. À chaque choix, le code ajoute du
// remplissage (feuillage, petites fleurs) : le vase reste harmonieux quoi qu'on choisisse.
// Un « choix » = une option { espece, couleur } ; un « élément » = ce que construit js/bouquet.js.

import { JOURS as PLAN, OPTIONS_PAR_DEFAUT, NOMS_COULEURS, ROLES } from './days.js';
import { FLEURS, VASES_NOMS } from './flowers.js';
import { PALETTES } from './palettes.js';
import { estConstruite } from './ateliers.js';

export const DERNIER_JOUR = 6;
const PREMIER_JOUR = { I: 1, II: 7, III: 13, IV: 19 };

// Espèces dont le générateur existe déjà, selon le style de la ligne (js/ateliers.js : en laine, la ligne II a aussi
// la nérine, l'allium, la patte de kangourou et le népenthès). Un jour dont une option n'est pas construite retombe sur
// les options génériques de secours (filet de sécurité de js/days.js : un tiroir n'est jamais cassé ni vide).
export { PEINTES as CONSTRUITES } from './ateliers.js';

// Indices (dans PLANTES de bouquet.js) du remplissage ajouté automatiquement à chaque jour.
const REMPLISSAGE = { 2: [9, 4], 3: [2, 8, 10], 4: [5, 7, 12], 5: [3, 6], 6: [11] };

const ROLE_DU_JOUR = { 1: 'vase', 2: 'vedette', 3: 'vedette', 4: 'vedette', 5: 'ligne', 6: 'folle' };

export function jourGlobal(ligne, jour) {
  return PREMIER_JOUR[ligne] + jour - 1;
}

// Les 3 options jouables du jour n de la ligne : { espece, couleur (indice), hex, nomCouleur, nom }.
export function optionsDuJour(ligne, jour) {
  const role = ROLE_DU_JOUR[jour];
  const prevu = PLAN[jourGlobal(ligne, jour)];
  const jouable = prevu.options.every((o) => estConstruite(o.espece, ligne));
  const liste = jouable ? prevu.options : OPTIONS_PAR_DEFAUT[ligne][role];
  return liste.map((o) => ({
    espece: o.espece,
    couleur: o.couleur,
    hex: PALETTES[ligne].couleurs[o.couleur],
    nomCouleur: NOMS_COULEURS[ligne][o.couleur],
    nom: (role === 'vase' ? VASES_NOMS[o.espece] : FLEURS[o.espece].nom).replace(/\s*\(.*\)\s*$/, ''),
  }));
}

export function titreDuJour(ligne, jour) {
  return `Jour ${jour} · ${ROLES[ROLE_DU_JOUR[jour]]}`;
}

// Éléments que construit le choix d'un jour (le choix du vase, jour 1, n'en construit aucun).
export function elementsDuChoix(ligne, jour, option) {
  const role = ROLE_DU_JOUR[jour];
  const liste = [];
  const hex = option.hex ?? PALETTES[ligne].couleurs[option.couleur];
  if (role === 'vedette') {
    for (let k = 0; k < 3; k++) liste.push({ kind: 'vedette', index: (jour - 2) * 3 + k, espece: option.espece, couleur: hex });
  } else if (role === 'ligne') {
    liste.push({ kind: 'plante', index: 0, espece: option.espece, couleur: hex });
  } else if (role === 'folle') {
    liste.push({ kind: 'plante', index: 1, espece: option.espece, couleur: hex });
  }
  for (const index of REMPLISSAGE[jour] || []) liste.push({ kind: 'plante', index, espece: 'remplissage' });
  return liste;
}

// Rang d'un élément dans le bouquet, dans l'ordre des jours (le même quel que soit l'ordre des choix).
export function rangElement(el) {
  if (el.kind === 'vedette') return (Math.floor(el.index / 3) + 2) * 100 + (el.index % 3);
  if (el.index <= 1) return (5 + el.index) * 100;
  for (const [jour, liste] of Object.entries(REMPLISSAGE)) if (liste.includes(el.index)) return Number(jour) * 100 + 10 + liste.indexOf(el.index);
  return 9999;
}

// Choix par défaut d'un jour (aperçus, bouquet affiché sans composer) : une grappe de chaque famille,
// la première ligne et la première touche folle.
const CHOIX_PAR_DEFAUT = { 2: 0, 3: 2, 4: 1, 5: 0, 6: 0 };
export function choixParDefaut(ligne, jour) {
  return optionsDuJour(ligne, jour)[CHOIX_PAR_DEFAUT[jour]];
}

// Tous les éléments d'un vase arrêté au jour N, avec les choix par défaut.
export function elementsJusquA(jour, ligne = 'I') {
  const liste = [];
  for (let n = 2; n <= Math.min(jour, DERNIER_JOUR); n++) liste.push(...elementsDuChoix(ligne, n, choixParDefaut(ligne, n)));
  return liste;
}
