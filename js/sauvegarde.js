// Étape 5 : sauvegarde des choix. Le lien fait foi : les choix sont encodés de façon compacte dans le fragment
// de l'adresse (après #), mis à jour à chaque choix. localStorage n'en garde qu'une copie : si la page s'ouvre sans
// fragment mais avec une copie locale, on la restaure et on remet le fragment dans l'adresse.
//
// Format (version 1) : « #c1=po2.da1s.sc2.. » : un créneau par jour, dans l'ordre, séparés par des points ;
// créneau vide = pas de choix ; sinon code d'espèce (2 lettres) + indice de couleur (0 à 4) + « s » si c'est un élément
// surprise. Les créneaux vides de la fin sont omis. Aucune donnée personnelle : seulement des espèces et des couleurs.
// La marque « #c1= » reste dans l'adresse même sans aucun choix : le lien à offrir est donc « …/#c1= », et une page
// ouverte sans cette marque ni copie locale est une première visite ou un lien perdu (écran de bienvenue adapté).

const CODES = {
  jarre: 'ja', potiche: 'po', rond: 'ro',
  dahlia: 'da', scabieuse: 'sc', echinops: 'ec', gomphrena: 'go', anemone: 'an', hellebore: 'he',
  nerine: 'ne', allium_schubertii: 'al', leucospermum: 'le', gloriosa: 'gl', protea: 'pr',
  branche: 'br', eremurus: 'er', orchidee: 'or', kangourou: 'ka', heliconia: 'hc',
  fritillaire: 'fr', fuchsia: 'fu', amarante: 'am', nepenthes: 'np', lanterne: 'la', houx: 'ho',
};
const ESPECE_DE_CODE = Object.fromEntries(Object.entries(CODES).map(([e, c]) => [c, e]));
const VERSION = 'c1';
const CLE_LOCALE = 'fleuriste-de-noel.choix';

export function encoderChoix(choix) {
  const creneaux = [];
  for (let jour = 1; jour <= 24; jour++) {
    const c = choix[jour];
    creneaux.push(c && CODES[c.espece] ? `${CODES[c.espece]}${c.couleur}${c.surprise ? 's' : ''}` : '');
  }
  while (creneaux.length && creneaux[creneaux.length - 1] === '') creneaux.pop();
  return creneaux.join('.');
}

export function decoderChoix(texte) {
  const choix = {};
  if (typeof texte !== 'string') return choix;
  texte.split('.').slice(0, 24).forEach((creneau, i) => {
    const m = /^([a-z]{2})([0-4])(s?)$/.exec(creneau);
    if (!m || !ESPECE_DE_CODE[m[1]]) return; // créneau vide ou abîmé : ignoré, jamais bloquant
    choix[i + 1] = { espece: ESPECE_DE_CODE[m[1]], couleur: Number(m[2]), surprise: m[3] === 's' };
  });
  return choix;
}

function lireFragment() {
  const h = location.hash.replace(/^#/, '');
  const p = new URLSearchParams(h);
  return p.has(VERSION) ? p.get(VERSION) : null;
}

function lireLocal() {
  try {
    return localStorage.getItem(CLE_LOCALE);
  } catch (e) {
    return null; // navigation privée, stockage bloqué : le fragment suffit
  }
}

function ecrireLocal(texte) {
  try {
    localStorage.setItem(CLE_LOCALE, texte);
  } catch (e) {
    // stockage indisponible : sans importance, le lien fait foi
  }
}

function ecrireFragment(texte) {
  const adresse = `${location.pathname}${location.search}#${VERSION}=${texte}`;
  history.replaceState(history.state, '', adresse);
}

// Choix au chargement : le fragment est prioritaire ; sinon la copie locale, remise aussitôt dans l'adresse.
// Renvoie { choix, source : 'lien' | 'local' | 'aucune' }.
export function restaurer() {
  const fragment = lireFragment();
  if (fragment !== null) {
    const choix = decoderChoix(fragment);
    ecrireLocal(encoderChoix(choix));
    return { choix, source: 'lien' };
  }
  const local = lireLocal();
  if (local !== null) {
    const choix = decoderChoix(local);
    ecrireFragment(encoderChoix(choix));
    return { choix, source: 'local' };
  }
  ecrireFragment('');
  return { choix: {}, source: 'aucune' };
}

// Le lien à garder : l'adresse de la page et ses choix, sans les paramètres d'essai (?date=, ?debug=…).
export function lienActuel() {
  const h = location.hash.replace(/^#/, '');
  const p = new URLSearchParams(h);
  return `${location.origin}${location.pathname}#${VERSION}=${p.get(VERSION) ?? ''}`;
}

// À appeler après chaque changement de choix (y compris un élément surprise attribué).
export function sauver(choix) {
  const texte = encoderChoix(choix);
  ecrireFragment(texte);
  ecrireLocal(texte);
}
