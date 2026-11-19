// Composition du bouquet : les plantes du lot 1 réunies dans le vase.
// Asymétrique : élan en haut à gauche (branche), grosses fleurs rondes au col (trois grappes de trois têtes),
// retombée à droite (baies, fritillaire), remplissage entre les deux (allium, craspedia, grappes, feuillage).
// Le repère est celui du col du vase : origine = centre de l'ouverture, x à droite, y en haut, z vers nous.
//
// Le bouquet est fait d'éléments indépendants (chacun dans son groupe, graine propre) : on peut en construire
// quelques-uns ou tous, et en ajouter un à la fois (`userData.ajouter`) : le générateur recalcule la disposition, le nouvel élément se pose à sa place, les autres se décalent en douceur (pas de pousse).

import * as THREE from 'three';
import { construireTete, geometrieFeuille } from './dahlia.js';
import { construireTeteAraignee } from './araignee.js';
import { construireTeteScabieuse } from './scabieuse.js';
import { construireTeteEchinops, construireTeteGomphrena, construireGomphrena } from './boules.js';
import { construireTeteAnemone, construireTeteHellebore } from './coupes.js';
import { construireBranche } from './branche.js';
import { construireBaies } from './baies.js';
import { construireFritillaire } from './fritillaire.js';
import { construireEremurus, construireEpiOrchidee } from './epis.js';
import { construireFuchsia, construireAmarante } from './pendants.js';
import { construireGrappe, construireCraspedia, construireFeuillage } from './remplissage.js';
import { materiauPeint } from './materiaux.js';
import { tubeEffile, versDirection } from './plante.js';
import { couleursEspece } from './palettes.js';
import { creerAleatoire } from './aleatoire.js';

// Les trois grappes de vedettes (trois têtes chacune) : rayon, nombre de pétales/tubes, position du centre.
// L'espèce et la couleur de chaque grappe sont choisies (voir js/days.js) ; la mise en place ne change pas.
export const VEDETTES = [
  // Grappe 1 : devant, à gauche.
  { R: 0.29, n: 110, pos: [-0.27, 0.3, 0.17] },
  { R: 0.22, n: 70, pos: [-0.5, 0.64, 0.02] },
  { R: 0.17, n: 48, pos: [-0.06, 0.58, 0.14] },
  // Grappe 2 : à droite.
  { R: 0.36, n: 56, pos: [0.3, 0.38, 0.1] },
  { R: 0.27, n: 38, pos: [0.5, 0.62, -0.06] },
  { R: 0.2, n: 28, pos: [0.16, 0.8, 0.06] },
  // Grappe 3 : plus haut, au milieu.
  { R: 0.31, n: 12, pos: [-0.2, 0.98, 0.02] },
  { R: 0.25, n: 10, pos: [-0.5, 1.06, -0.06] },
  { R: 0.22, n: 8, pos: [0.2, 1.18, -0.04] },
];

// Plantes entières posées au col. Deux emplacements réservés (0 : la ligne, 1 : la touche folle) dont l'espèce est
// choisie ; les autres sont du remplissage automatique (feuillage, petites fleurs) tiré de la palette de la ligne.
// Polaires : inclinaison en degrés depuis la verticale, azimut 0 = droite, 90 = vers nous.
export const PLANTES = [
  { slot: 'ligne' }, // 0
  { slot: 'folle' }, // 1
  // 2 à 12 · Remplissage. (allium et craspedia sont des emplacements : l'espèce réelle dépend de la ligne.)
  { espece: 'allium', incl: 15, az: 165, echelle: 0.7, decal: [-0.05, -0.06], hauteur: 1.75 },
  { espece: 'allium', incl: 12, az: 20, echelle: 0.6, decal: [0.05, -0.07], hauteur: 1.7 },
  { espece: 'craspedia', incl: 22, az: 118, echelle: 0.88, decal: [-0.02, 0.04], hauteur: 1.0 },
  { espece: 'craspedia', incl: 12, az: 55, echelle: 0.8, decal: [0.03, 0.05], hauteur: 1.0 },
  { espece: 'craspedia', incl: 30, az: 190, echelle: 0.75, decal: [-0.05, 0.01], hauteur: 0.9 },
  { espece: 'grappe', incl: 28, az: 35, echelle: 0.82, decal: [0.04, 0.03], hauteur: 1.0 },
  { espece: 'grappe', incl: 24, az: 145, echelle: 0.78, decal: [-0.04, 0.03], hauteur: 0.95 },
  { espece: 'feuillage', incl: 34, az: 150, echelle: 0.74, decal: [-0.04, 0.05], hauteur: 0.9 },
  { espece: 'feuillage', incl: 38, az: 28, echelle: 0.7, decal: [0.05, 0.05], hauteur: 0.85 },
  { espece: 'feuillage', incl: 20, az: 85, echelle: 0.62, decal: [0.0, 0.07], hauteur: 0.7 },
  { espece: 'feuillage', incl: 26, az: 235, echelle: 0.8, decal: [-0.02, -0.07], hauteur: 1.05 },
];
export const NB_ELEMENTS = VEDETTES.length + PLANTES.length;

// Placement de chaque espèce choisie comme ligne (haut, vers la gauche) ou touche folle (retombe à droite).
// `yaw` tourne la plante sur elle-même (l'épi d'orchidée s'arque vers la droite : on le retourne vers la gauche).
const PLACEMENT = {
  branche: { incl: 6, az: 180, echelle: 0.92, decal: [-0.03, -0.02], hauteur: 1.95, yaw: 0 },
  eremurus: { incl: 9, az: 178, echelle: 0.88, decal: [-0.03, -0.02], hauteur: 1.75, yaw: 0 },
  orchidee: { incl: 12, az: 182, echelle: 0.9, decal: [-0.03, -0.02], hauteur: 1.45, yaw: Math.PI },
  baies: { incl: 4, az: 0, echelle: 0.95, decal: [0.05, 0.02], opts: { retombee: true }, yaw: 0 },
  fritillaire: { incl: 27, az: 16, echelle: 0.86, decal: [0.04, 0.05], hauteur: 1.5, yaw: 0 },
  fuchsia: { incl: 14, az: 8, echelle: 0.92, decal: [0.04, 0.03], hauteur: 1.05, yaw: 0 },
  amarante: { incl: 10, az: 8, echelle: 0.92, decal: [0.04, 0.03], hauteur: 1.15, yaw: 0 },
};

const CONSTRUCTEURS = {
  branche: construireBranche,
  baies: construireBaies,
  fritillaire: construireFritillaire,
  eremurus: construireEremurus,
  orchidee: construireEpiOrchidee,
  fuchsia: construireFuchsia,
  amarante: construireAmarante,
  gomphrena: construireGomphrena,
  craspedia: construireCraspedia,
  grappe: construireGrappe,
  feuillage: construireFeuillage,
};

// Remplissage : « allium » devient une gomphrena miniature (le catalogue réserve l'allium aux vedettes du lot 2) ;
// le craspedia n'existe que dans la ligne III, ailleurs ce sont de petites grappes.
function especeRemplissage(espece, ligne) {
  if (espece === 'allium') return 'gomphrena';
  if (espece === 'craspedia') return ligne === 'III' ? 'craspedia' : 'grappe';
  return espece;
}

// Un élément = { kind: 'vedette' | 'plante', index, espece, couleur (hex) }.
function nuance(hex, fl, fs = 1) {
  const c = new THREE.Color(hex);
  const h = {};
  c.getHSL(h);
  return new THREE.Color().setHSL(h.h, Math.min(1, h.s * fs), Math.min(0.96, h.l * fl));
}

// Tête d'une vedette, plus légère qu'en solo (pétales plus grossiers, moins de tubes), dans la couleur choisie.
// Échelle du rayon et point d'attache de la tige (fraction du rayon sous le centre) selon l'espèce.
const ECHELLE_TETE = { dahlia: 1, scabieuse: 1, anemone: 1, hellebore: 0.95, echinops: 0.72, gomphrena: 0.62, araignee: 1 };
const ATTACHE = { dahlia: 0.76, araignee: 0.28, scabieuse: 0.12, anemone: 0.12, hellebore: 0.1, echinops: 0.85, gomphrena: 0.9 };

function tete(espece, R, n, hex, r, rng, decor) {
  const copie = { ...r, finessePetale: 4, finesseTube: true, detail: r.detailBouquet, profondeurBase: 0.92 }; // 0,92 : le fond des dahlias reste clair malgré moins de pétales
  const Re = R * (ECHELLE_TETE[espece] ?? 1);
  if (espece === 'dahlia') {
    const c = hex || r.couleurExterieur;
    return construireTete({ ...copie, tailleTete: Re, petales: n, couleurExterieur: c, couleurCoeur: nuance(c, 1.25, 0.8).getStyle(), couleurPointe: nuance(c, 1.3, 0.55).getStyle() }, rng, decor);
  }
  if (espece === 'araignee') return construireTeteAraignee({ ...copie, tailleAraignee: Re, araigneeTubes: n }, rng, couleursEspece(r.ligne, 'araignee'));
  if (espece === 'scabieuse') {
    const c = hex || couleursEspece(r.ligne, 'scabieuse').petale;
    return construireTeteScabieuse({ ...copie, tailleScabieuse: Re, scabieusePetales: n }, rng, { petale: c, dome: nuance(c, 1.35, 0.6).getStyle(), pin: nuance(c, 0.82, 1.2).getStyle() });
  }
  if (espece === 'echinops') return construireTeteEchinops(copie, rng, { fleur: hex || couleursEspece(r.ligne, 'echinops').fleur }, Re);
  if (espece === 'gomphrena') return construireTeteGomphrena(copie, rng, { fleur: hex || couleursEspece(r.ligne, 'gomphrena').fleur }, Re);
  if (espece === 'anemone') return construireTeteAnemone(copie, rng, { petale: hex || couleursEspece(r.ligne, 'anemone').petale }, Re);
  return construireTeteHellebore(copie, rng, { petale: hex || couleursEspece(r.ligne, 'hellebore').petale }, Re);
}

// Construit un élément : renvoie { groupe, triangles, materiauxPetales, pivot, plante }. Le groupe est centré sur le
// col, sans transformation propre : la disposition le déplace sans jamais le redimensionner.
function construireElement(el, ctx) {
  const { r, decor, graine, matTige, matFeuille } = ctx;
  const groupe = new THREE.Group();
  const materiauxPetales = [];
  let triangles = 0;

  if (el.kind === 'vedette') {
    const v = VEDETTES[el.index];
    const g = creerAleatoire(graine + el.index * 977);
    const centre = new THREE.Vector3(...v.pos);
    const radial = new THREE.Vector3(centre.x, 0, centre.z).normalize();
    // Les têtes regardent vers l'extérieur, le haut et nous ; l'hellébore baisse la tête.
    const axe = el.espece === 'hellebore'
      ? radial.clone().multiplyScalar(0.6).add(new THREE.Vector3(0, 0.15, 0.78)).normalize()
      : radial.clone().multiplyScalar(0.55).add(new THREE.Vector3(0, 0.75, 0.62)).normalize();
    const t = tete(el.espece, v.R, Math.max(4, Math.round(v.n * r.detailBouquet)), el.couleur, r, g, decor);
    t.position.copy(centre);
    t.quaternion.copy(versDirection(axe));
    t.rotateY(g() * Math.PI * 2);
    groupe.add(t);
    triangles += t.userData.triangles || 0;
    if (t.userData.materiaux) materiauxPetales.push(...t.userData.materiaux);

    // Tige : du fond du col jusqu'à l'attache sous la tête, avec une légère courbure.
    const Re = v.R * (ECHELLE_TETE[el.espece] ?? 1);
    const attache = centre.clone().addScaledVector(axe, -Re * (ATTACHE[el.espece] ?? 0.5));
    const pied = new THREE.Vector3(centre.x * 0.14, -0.3, centre.z * 0.14);
    const col = new THREE.Vector3(centre.x * 0.22, 0.02, centre.z * 0.22);
    const mi = col.clone().lerp(attache, 0.55).add(new THREE.Vector3(g.entre(-0.02, 0.02), 0, g.entre(-0.02, 0.02)));
    const courbe = new THREE.CatmullRomCurve3([pied, col, mi, attache]);
    groupe.add(new THREE.Mesh(tubeEffile(courbe, 0.016, 0.011, 24, 6), matTige));
    triangles += 24 * 6 * 2;

    // Une feuille sur la première tête de chaque grappe, juste au-dessus du col.
    if (el.index % 3 === 0) {
      const dir = new THREE.Vector3(radial.x + g.entre(-0.3, 0.3), 0.7, radial.z + 0.3).normalize();
      const L = 0.2 + 0.08 * g();
      const m = new THREE.Mesh(geometrieFeuille(L, L * 0.27, 0.3, 0.35), matFeuille);
      m.position.copy(courbe.getPointAt(0.55));
      m.quaternion.copy(versDirection(dir));
      m.rotateY(g.entre(-0.5, 0.5));
      groupe.add(m);
      triangles += 80;
    }
    return { groupe, triangles, materiauxPetales, pivot: null, plante: null };
  }

  const modele = PLANTES[el.index];
  const g = creerAleatoire(graine + (100 + el.index) * 977);
  let espece = el.espece;
  let p = modele;
  let options = { detail: r.detailBouquet };
  if (modele.slot) {
    p = PLACEMENT[espece];
    options = { ...options, hauteur: p.hauteur, ...(p.opts || {}) };
    if (el.couleur && espece !== 'branche') options.couleur = el.couleur;
  } else {
    espece = especeRemplissage(modele.espece, r.ligne);
    options = { ...options, hauteur: modele.hauteur };
    if (modele.espece === 'allium') options.hauteur = modele.hauteur * 0.78; // gomphrena miniature
  }
  const plante = CONSTRUCTEURS[espece](r, g, decor, options);
  plante.rotation.y = p.yaw || 0;
  // Le pivot garde ses paramètres : l'inclinaison est recalculée à chaque image selon le remplissage du bouquet.
  const pivot = new THREE.Group();
  pivot.add(plante);
  pivot.scale.setScalar(p.echelle);
  groupe.add(pivot);
  triangles += plante.userData.triangles || 0;
  return { groupe, triangles, materiauxPetales, pivot, plante: p };
}

// ---------- Disposition : recalculée à chaque ajout, jamais figée ----------
// Les trois grappes de vedettes ont une place de base (disposition complète). Moins il y en a, plus elles se
// resserrent vers le centre du col ; plus le bouquet se remplit, plus les tiges des plantes s'écartent.
const CENTRES_GRAPPES = [[-0.28, 0.5], [0.32, 0.6], [-0.25, 1.07]];
const CENTRE_SEUL = [0, 0.45];
const TAU = 0.16; // secondes : les éléments déjà posés se décalent en douceur (fini en moins d'une seconde)
const DUREE_ARRIVEE = 0.8; // secondes : le nouvel élément arrive et se pose à sa place
const ENTREE = new THREE.Vector3(0.06, 0.95, 0.4); // d'où il arrive : au-dessus du col, un peu vers nous

function sortieDouce(s) {
  return 1 - Math.pow(1 - s, 3);
}

export function construireBouquet(r, rng, decor, vase, elements = [], max = NB_ELEMENTS) {
  const bouquet = new THREE.Group();
  const matTige = materiauPeint('#4E6E36', decor.tige, 0, true);
  const matFeuille = materiauPeint(decor.feuilleSombre, decor.feuille, 1, true);
  const graine = Math.floor(rng() * 1e9);
  const ctx = { r, decor, graine, matTige, matFeuille };
  const rayonCol = vase.userData.rayonCol;

  // Masse d'ombre douce : grandit avec le nombre d'éléments.
  const masse = new THREE.Object3D();
  masse.position.set(0, 0.62, 0);
  bouquet.add(masse);

  const presents = []; // { el, groupe, pivot, plante, courant: {dx, dy, k}, arrivee }
  const donnees = { materiauxPetales: [], triangles: 0, masse, rayonMasse: 0.16, rayonCibleMasse: 0.16, rayonCol, graine, nombre: 0 };
  bouquet.userData = donnees;

  // Cibles actuelles selon l'ensemble des éléments présents.
  const cibles = () => {
    const grappes = new Set(presents.filter((p) => p.el.kind === 'vedette').map((p) => Math.floor(p.el.index / 3)));
    const part = grappes.size / 3;
    const progression = Math.min(1, presents.length / max);
    return { grappes, part, k: 0.55 + 0.45 * progression };
  };
  const cibleDe = (p, c) => {
    if (p.el.kind === 'vedette') {
      const g = Math.floor(p.el.index / 3);
      const [bx, by] = CENTRES_GRAPPES[g];
      return { dx: (1 - c.part) * (CENTRE_SEUL[0] - bx), dy: (1 - c.part) * (CENTRE_SEUL[1] - by), k: 1 };
    }
    return { dx: 0, dy: 0, k: c.k };
  };
  const poserPivot = (p, k) => {
    if (!p.pivot) return;
    const q = p.plante;
    const th = THREE.MathUtils.degToRad(q.incl) * k;
    const phi = THREE.MathUtils.degToRad(q.az);
    const dir = new THREE.Vector3(Math.sin(th) * Math.cos(phi), Math.cos(th), Math.sin(th) * Math.sin(phi));
    p.pivot.quaternion.copy(versDirection(dir));
    // Enfoncé dans le vase : la partie basse de la tige reste cachée par le col.
    p.pivot.position.set(q.decal[0], -0.2 * q.echelle * Math.cos(th), q.decal[1]);
  };
  const appliquer = (p, arriveeOff) => {
    const { dx, dy, k } = p.courant;
    p.groupe.position.set(dx + ENTREE.x * arriveeOff, dy + ENTREE.y * arriveeOff, ENTREE.z * arriveeOff);
    p.groupe.rotation.z = (p.el.index % 2 ? 0.3 : -0.3) * arriveeOff;
    poserPivot(p, k);
  };

  // Ajoute un élément. Avec `anime`, il arrive au-dessus du col et se pose à sa place en moins d'une seconde
  // (retard en secondes entre les pièces d'un même choix) ; les autres éléments se décalent pour lui faire de la place.
  donnees.ajouter = (el, anime = false, retard = 0) => {
    const e = construireElement(el, ctx);
    bouquet.add(e.groupe);
    donnees.materiauxPetales.push(...e.materiauxPetales);
    donnees.triangles += e.triangles;
    const p = { el, groupe: e.groupe, pivot: e.pivot, plante: e.plante, courant: { dx: 0, dy: 0, k: 1 }, arrivee: null };
    presents.push(p);
    donnees.nombre = presents.length;
    donnees.rayonCibleMasse = 0.16 + 0.46 * Math.min(1, presents.length / max);
    // Les cibles changent pour tout le monde ; le nouvel élément démarre directement sur sa cible.
    p.courant = cibleDe(p, cibles());
    if (anime) {
      p.arrivee = { debut: null, retard };
      p.groupe.visible = false;
    } else {
      donnees.rayonMasse = donnees.rayonCibleMasse;
      // Chargement sans animation : tout le monde est déjà sur sa cible.
      const c = cibles();
      for (const q of presents) q.courant = cibleDe(q, c);
    }
    appliquer(p, anime ? 1 : 0);
    return e;
  };

  // À appeler à chaque image (temps et pas en secondes) : lisse les dispositions, fait arriver les nouveaux éléments.
  donnees.animer = (t, dt) => {
    const c = cibles();
    const a = 1 - Math.exp(-dt / TAU);
    for (const p of presents) {
      const cible = cibleDe(p, c);
      p.courant.dx += (cible.dx - p.courant.dx) * a;
      p.courant.dy += (cible.dy - p.courant.dy) * a;
      p.courant.k += (cible.k - p.courant.k) * a;
      let off = 0;
      if (p.arrivee) {
        if (p.arrivee.debut === null) p.arrivee.debut = t;
        const s = (t - p.arrivee.debut - p.arrivee.retard) / DUREE_ARRIVEE;
        if (s <= 0) {
          p.groupe.visible = false;
          off = 1;
        } else {
          p.groupe.visible = true;
          off = 1 - sortieDouce(Math.min(1, s));
          if (s >= 1) p.arrivee = null;
        }
      }
      appliquer(p, off);
    }
    // La sphère d'ombre rejoint doucement sa taille.
    donnees.rayonMasse += (donnees.rayonCibleMasse - donnees.rayonMasse) * Math.min(1, dt * 3);
  };
  donnees.enCours = () => presents.some((p) => p.arrivee);

  for (const el of elements) donnees.ajouter(el, false);
  return bouquet;
}
