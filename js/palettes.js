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

// Décor commun à toutes les scènes : mousse, terre, fond chaud.
export const DECOR = {
  fondHaut: '#EFD7AE', fondMilieu: '#E3C597', fondBas: '#C9A275',
  mousseClaire: '#B9CF7E', mousse: '#8FAE5A', mousseSombre: '#5C7E3A',
  herbe: ['#6E9442', '#86A955', '#5A7C34'],
  terreHaut: '#8A5E3C', terre: '#6E4A2E', terreBas: '#3E2817', caillou: '#C9A275',
  tige: '#6E8F4E', feuille: '#7FA05A', feuilleSombre: '#4E6E36',
};
