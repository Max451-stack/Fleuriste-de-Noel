// Toutes les teintes du calendrier vivent ici (brief : un seul fichier palettes.js).
// Une palette par ligne du cabinet ; toutes les options d'une ligne y sont tirées.

export const PALETTES = {
  I: { nom: 'Rose poudré & lilas', couleurs: ['#F2D4D7', '#E7A9B8', '#B9A3D6', '#F6EFE6', '#8FA77E'] },
  II: { nom: 'Lilas vif & corail', couleurs: ['#B07CD8', '#D9A6E8', '#F07A5A', '#E2488A', '#6E9B4F'] },
  III: { nom: 'Orange flamboyant', couleurs: ['#F28C28', '#E8B04B', '#C8322B', '#F7E9D7', '#2F3B2A'] },
  IV: { nom: 'Rouge & blanc de Noël', couleurs: ['#B3141E', '#D8323A', '#F4E8EC', '#7A0E16', '#4F6B3A'] },
};

// Le dahlia pompon dans chaque ligne : couleur extérieure, cœur (pétales du centre), pointes éclaircies.
export const DAHLIA = {
  I: { exterieur: '#E7A9B8', coeur: '#F2D4D7', pointe: '#F6EFE6' },
  II: { exterieur: '#F07A5A', coeur: '#F49A78', pointe: '#FBD9C4' },
  III: { exterieur: '#F28C28', coeur: '#E8B04B', pointe: '#F7E9D7' },
  IV: { exterieur: '#B3141E', coeur: '#D8323A', pointe: '#F4E8EC' },
};

// Les trois vases de chaque ligne : corps, couleur du motif peint, bandes (col, pied, nervures).
// Toutes les teintes sont tirées de la palette de la ligne.
export const VASES = {
  I: {
    jarre: { corps: '#E7A9B8', motif: '#F6EFE6', accent: '#B9A3D6' },
    potiche: { corps: '#B9A3D6', motif: '#F6EFE6', accent: '#E7A9B8' },
    rond: { corps: '#F6EFE6', motif: '#B9A3D6', accent: '#8FA77E' },
  },
  II: {
    jarre: { corps: '#F07A5A', motif: '#D9A6E8', accent: '#E2488A' },
    potiche: { corps: '#B07CD8', motif: '#D9A6E8', accent: '#E2488A' },
    rond: { corps: '#D9A6E8', motif: '#B07CD8', accent: '#6E9B4F' },
  },
  III: {
    jarre: { corps: '#C8322B', motif: '#F7E9D7', accent: '#E8B04B' },
    potiche: { corps: '#F28C28', motif: '#F7E9D7', accent: '#2F3B2A' },
    rond: { corps: '#2F3B2A', motif: '#E8B04B', accent: '#F28C28' },
  },
  IV: {
    jarre: { corps: '#D8323A', motif: '#F4E8EC', accent: '#7A0E16' },
    potiche: { corps: '#B3141E', motif: '#F4E8EC', accent: '#4F6B3A' },
    rond: { corps: '#F4E8EC', motif: '#B3141E', accent: '#4F6B3A' },
  },
};

// Couleurs des autres espèces : chaque rôle prend une teinte de la palette de la ligne (indice dans `couleurs`).
// Les teintes sombres et claires intermédiaires sont calculées à partir de celles-ci dans les shaders.
const INDICES = {
  araignee: { sombre: 2, clair: 0, coeur: 3 },
  echinops: { fleur: 2 },
  gomphrena: { fleur: 1 },
  anemone: { petale: 3 },
  eremurus: { fleur: 0 },
  orchidee: { fleur: 2 },
  fuchsia: { sepale: 1, jupe: 2 },
  amarante: { fleur: 1 },
  hellebore: { petale: 3 },
  scabieuse: { petale: 2, dome: 0, pin: 1 },
  branche: { bourgeon: 4, pointe: 1 },
  baies: { baie: 2, baieClaire: 1 },
  fritillaire: { clair: 3, sombre: 2, feuille: 4 },
  allium: { fleur: 2, coeur: 0 },
  craspedia: { boule: 3 },
  grappe: { fleur: 0, bouton: 1 },
  feuillage: { feuille: 4 },
};
export function couleursEspece(ligne, espece) {
  const palette = PALETTES[ligne]?.couleurs || PALETTES.I.couleurs;
  return Object.fromEntries(Object.entries(INDICES[espece] || {}).map(([role, i]) => [role, palette[i]]));
}

// Décor commun à toutes les scènes : mousse, terre, fond chaud.
export const DECOR = {
  fondHaut: '#EFD7AE', fondMilieu: '#E3C597', fondBas: '#C9A275',
  mousseClaire: '#B9CF7E', mousse: '#8FAE5A', mousseSombre: '#5C7E3A',
  herbe: ['#6E9442', '#86A955', '#5A7C34'],
  terreHaut: '#8A5E3C', terre: '#6E4A2E', terreBas: '#3E2817', caillou: '#C9A275',
  tige: '#6E8F4E', feuille: '#7FA05A', feuilleSombre: '#4E6E36',
  bois: '#6B4B36', boisClair: '#9A7352',
};
