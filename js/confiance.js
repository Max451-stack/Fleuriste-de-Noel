// La confiance du lapin : une jauge cachée qui ne fait que monter (aucun chiffre affiché, rien ne baisse jamais, aucun
// reproche si on ne vient pas). Gardée en mémoire locale (« fleuriste-confiance ») : par jour, la présence, la fleur
// offerte et le nombre de caresses ; plus le départ rétroactif et les paliers déjà fêtés.
//
// Points :
// - jour de présence (la fleur du jour choisie, ou le coin ouvert ce jour-là) : +2 ;
// - fleur offerte (une par jour, comme « Offrir une fleur ») : +2 ;
// - caresses : +1 toutes les 3, au plus +2 par jour (le plafond mesure la présence, pas le temps passé à répéter) ;
// - départ rétroactif, au premier chargement de cette version : les jours déjà passés avec une fleur choisie (sans les
//   surprises) et les fleurs déjà dans sa couronne, à +2 chacun, plafonnés à 14 (des paliers restent à découvrir).
//
// Paliers : atteint avec ses points, ou dû à sa date « au plus tard » même sans points (tout est vu avant le 24) ; le
// dernier jamais avant le 20 (son mot n'arrive qu'avec le lot 4, le 18). Un palier fêté débloque son comportement.

import { creerCouronne } from './couronne.js';

const CLE = 'fleuriste-confiance';
// Son nom, pour la plaque devant le panier et le titre du carnet : encodé (règle 6 de CLAUDE.md, jamais en clair),
// décodé au moment de l'afficher (decoder de js/maison.js).
export const NOM = 'UG9sbw==';
const DEPART_MAX = 14;
const CARESSES_PAR_POINT = 3;
const CARESSES_MAX_JOUR = 2; // points de caresses par jour, au plus

// Les six paliers : points, date « au plus tard », jamais avant (le dernier), bulle de la fête (une seule fois), et ce
// que le carnet en dit (le geste, en quelques mots).
export const PALIERS = [
  { n: 1, nom: 'Curieux', points: 6, du: 1, bulle: 'Il commence à te faire confiance.', geste: 'Il tourne la tête quand tu touches à côté de lui.' },
  { n: 2, nom: 'Détendu', points: 14, du: 15, bulle: 'Il ferme les yeux de plaisir sous ta main.', geste: 'Il ferme les yeux de plaisir sous les caresses.' },
  { n: 3, nom: 'Complice', points: 24, du: 17, bulle: 'Un clin d’œil : vous êtes complices.', geste: 'Il te fait un clin d’œil.' },
  { n: 4, nom: 'En confiance', points: 36, du: 19, bulle: 'Il se laisse aller sur le flanc : avec toi, il est tout à fait détendu.', geste: 'Il se laisse aller sur le flanc, et frotte son menton sur tes fleurs.' },
  { n: 5, nom: 'Attaché', points: 50, du: 21, bulle: 'Il te lèche le doigt : chez les lapins, c’est un bisou.', geste: 'Il te lèche le doigt : un bisou de lapin.' },
  { n: 6, nom: 'Inséparable', points: 64, du: 24, pasAvant: 20, bulle: 'Il t’a apporté une fleur.', geste: 'Il t’a apporté une fleur.' },
];

function lireBrut() {
  try { return JSON.parse(localStorage.getItem(CLE) || 'null'); } catch { return null; }
}
function ecrire(etat) {
  try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch { /* stockage indisponible : gardé le temps de la page */ }
}
const entier = (v, min, max) => Math.max(min, Math.min(max, Math.floor(Number(v)) || 0));

// Ce qui est lisible dans un état peut-être abîmé : chaque morceau valide est gardé, le reste est ignoré.
function nettoyer(e) {
  if (!e || typeof e !== 'object' || !Number.isFinite(Number(e.debut))) return null;
  const jours = {};
  if (e.jours && typeof e.jours === 'object') {
    for (const [k, v] of Object.entries(e.jours)) {
      const j = Number(k);
      if (!Number.isInteger(j) || j < 1 || j > 24 || !v || typeof v !== 'object') continue;
      jours[j] = { p: v.p ? 1 : 0, f: v.f ? 1 : 0, c: entier(v.c, 0, 99) };
    }
  }
  const fetes = Array.isArray(e.fetes) ? [...new Set(e.fetes.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 6))] : [];
  const fleur = typeof e.fleur === 'string' && /^#[0-9a-f]{6}$/i.test(e.fleur) ? e.fleur : null;
  return { v: 1, debut: entier(e.debut, 0, 24), depart: entier(e.depart, 0, DEPART_MAX), jours, fetes, fleur };
}

// jour : le jour du calendrier ; fleurDe(j) : la fleur choisie le jour j (null le jour du vase, un jour vidé, une
// surprise, un jour sans choix) ; choisi(j) : un choix (pas une surprise) fait le jour j (js/app.js).
export function creerConfiance({ jour = 0, fleurDe = () => null, choisi = () => false } = {}) {
  const j0 = Math.min(Math.max(jour, 0), 24);
  let etat = nettoyer(lireBrut());
  if (!etat) {
    // Premier chargement : le départ rétroactif (jours passés avec une fleur choisie, fleurs déjà dans sa couronne).
    let n = 0;
    for (let j = 1; j < j0; j++) if (fleurDe(j)) n += 2;
    if (j0 > 1) n += 2 * creerCouronne({ jour: j0 - 1, fleurDe }).couleurs().length;
    etat = { v: 1, debut: j0, depart: Math.min(DEPART_MAX, n), jours: {}, fetes: [], fleur: null };
    ecrire(etat);
  }
  const duJour = () => (etat.jours[j0] ||= { p: 0, f: 0, c: 0 });
  // Un choix fait aujourd'hui compte comme présence (gardée : on ne la retire jamais).
  function noterChoix() {
    if (j0 < 1 || !choisi(j0) || etat.jours[j0]?.p) return;
    duJour().p = 1;
    ecrire(etat);
  }
  noterChoix();

  return {
    // Les points de confiance (jamais affichés).
    points() {
      noterChoix();
      let n = etat.depart;
      for (const d of Object.values(etat.jours)) n += 2 * d.p + 2 * d.f + Math.min(CARESSES_MAX_JOUR, Math.floor(d.c / CARESSES_PAR_POINT));
      return n;
    },
    // Le coin ouvert aujourd'hui.
    presence() {
      if (j0 < 1 || etat.jours[j0]?.p) return;
      duJour().p = 1;
      ecrire(etat);
    },
    // La fleur du jour offerte (« Offrir une fleur ») : une par jour.
    fleurOfferte() {
      if (j0 < 1 || etat.jours[j0]?.f) return;
      duJour().f = 1;
      ecrire(etat);
    },
    // Une caresse finie (le doigt se lève après avoir glissé sur lui).
    caresse() {
      if (j0 < 1) return;
      const d = duJour();
      if (d.c >= 99) return;
      d.c++;
      ecrire(etat);
    },
    // Les paliers déjà fêtés (js/accueil-maison.js et le carnet s'en servent).
    get fetes() { return etat.fetes.slice(); },
    feter(palier) {
      if (etat.fetes.includes(palier)) return;
      etat.fetes.push(palier);
      ecrire(etat);
    },
    // Atteint : ses points, ou sa date « au plus tard » (le dernier jamais avant le 20).
    atteint(n) {
      const p = PALIERS[n - 1];
      if (!p || j0 < 1) return false;
      if (j0 >= p.du) return true;
      if (p.pasAvant && j0 < p.pasAvant) return false;
      return this.points() >= p.points;
    },
    // Le prochain palier à fêter (les paliers se fêtent dans l'ordre), ou 0.
    prochain() {
      const n = PALIERS.find((p) => !etat.fetes.includes(p.n))?.n || 0;
      return n && this.atteint(n) ? n : 0;
    },
    // Un palier fêté débloque son comportement.
    debloque(n) { return etat.fetes.includes(n); },
    // La couleur de la fleur qu'il a offerte (gardée : la même fleur reste devant lui).
    get fleur() { return etat.fleur; },
    garderFleur(couleur) {
      if (etat.fleur || !/^#[0-9a-f]{6}$/i.test(couleur || '')) return;
      etat.fleur = couleur;
      ecrire(etat);
    },
    // Pour les essais (jamais montré) : l'état complet.
    etat() { return JSON.parse(JSON.stringify(etat)); },
  };
}
