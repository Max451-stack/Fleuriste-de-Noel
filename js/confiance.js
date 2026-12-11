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

import { creerCouronne } from './couronne.js';

const CLE = 'fleuriste-confiance';
const DEPART_MAX = 14;
const CARESSES_PAR_POINT = 3;
const CARESSES_MAX_JOUR = 2; // points de caresses par jour, au plus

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
  return { v: 1, debut: entier(e.debut, 0, 24), depart: entier(e.depart, 0, DEPART_MAX), jours, fetes };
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
    etat = { v: 1, debut: j0, depart: Math.min(DEPART_MAX, n), jours: {}, fetes: [] };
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
    // Les paliers déjà fêtés (js/coin-lapin.js et le carnet s'en servent).
    get fetes() { return etat.fetes.slice(); },
    feter(palier) {
      if (etat.fetes.includes(palier)) return;
      etat.fetes.push(palier);
      ecrire(etat);
    },
    // Pour les essais (jamais montré) : l'état complet.
    etat() { return JSON.parse(JSON.stringify(etat)); },
  };
}
