// Composition du bouquet : les plantes du lot 1 réunies dans le vase.
// Asymétrique : élan en haut à gauche (branche), grosses fleurs rondes au col (trois grappes de trois têtes),
// retombée à droite (baies, fritillaire), remplissage entre les deux (allium, craspedia, grappes, feuillage).
// Le repère est celui du col du vase : origine = centre de l'ouverture, x à droite, y en haut, z vers nous.
//
// Le bouquet est fait d'éléments indépendants (chacun dans son groupe, graine propre) : on peut en construire
// quelques-uns ou tous, et en ajouter un à la fois avec une animation de pousse (`userData.ajouter`).

import * as THREE from 'three';
import { construireTete, geometrieFeuille } from './dahlia.js';
import { construireTeteAraignee } from './araignee.js';
import { construireTeteScabieuse } from './scabieuse.js';
import { construireBranche } from './branche.js';
import { construireBaies } from './baies.js';
import { construireFritillaire } from './fritillaire.js';
import { construireAllium, construireCraspedia, construireGrappe, construireFeuillage } from './remplissage.js';
import { materiauPeint } from './materiaux.js';
import { tubeEffile, versDirection } from './plante.js';
import { couleursEspece } from './palettes.js';
import { creerAleatoire } from './aleatoire.js';

// Les trois grappes de vedettes (trois têtes chacune) : rayon, nombre de pétales/tubes, position du centre.
// L'espèce de chaque grappe est choisie (dahlia, araignée ou scabieuse) ; la mise en place ne change pas.
export const VEDETTES = [
  // Grappe 1 : devant, à gauche.
  { type: 'dahlia', R: 0.29, n: 110, pos: [-0.27, 0.3, 0.17] },
  { type: 'dahlia', R: 0.22, n: 70, pos: [-0.5, 0.64, 0.02] },
  { type: 'dahlia', R: 0.17, n: 48, pos: [-0.06, 0.58, 0.14] },
  // Grappe 2 : à droite.
  { type: 'araignee', R: 0.36, n: 56, pos: [0.3, 0.38, 0.1] },
  { type: 'araignee', R: 0.27, n: 38, pos: [0.5, 0.62, -0.06] },
  { type: 'araignee', R: 0.2, n: 28, pos: [0.16, 0.8, 0.06] },
  // Grappe 3 : plus haut, au milieu.
  { type: 'scabieuse', R: 0.31, n: 12, pos: [-0.2, 0.98, 0.02] },
  { type: 'scabieuse', R: 0.25, n: 10, pos: [-0.5, 1.06, -0.06] },
  { type: 'scabieuse', R: 0.22, n: 8, pos: [0.2, 1.18, -0.04] },
];

// Plantes entières posées au col : polaires (inclinaison en degrés depuis la verticale, azimut 0 = droite,
// 90 = vers nous), échelle, décalage au col, hauteur de la plante.
export const PLANTES = [
  // 0 · La ligne : haute branche qui part vers le haut à gauche.
  { espece: 'branche', incl: 6, az: 180, echelle: 0.92, decal: [-0.03, -0.02], hauteur: 1.95 },
  // 1, 2 · La touche folle : baies qui retombent à droite, fritillaire penchée à droite.
  { espece: 'baies', incl: 4, az: 0, echelle: 0.95, decal: [0.05, 0.02], opts: { retombee: true } },
  { espece: 'fritillaire', incl: 27, az: 16, echelle: 0.86, decal: [0.04, 0.05], hauteur: 1.5 },
  // 3 à 13 · Remplissage : allium hauts à l'arrière, craspedias dans les creux, grappes et feuillage sur les côtés.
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

const CONSTRUCTEURS = {
  branche: construireBranche,
  baies: construireBaies,
  fritillaire: construireFritillaire,
  allium: construireAllium,
  craspedia: construireCraspedia,
  grappe: construireGrappe,
  feuillage: construireFeuillage,
};

// Tous les éléments du bouquet complet (les 9 vedettes et les 14 plantes). Un élément = { kind, index, espece }.
export function elementsComplets() {
  return [
    ...VEDETTES.map((v, index) => ({ kind: 'vedette', index, espece: v.type })),
    ...PLANTES.map((p, index) => ({ kind: 'plante', index, espece: p.espece })),
  ];
}

// Tête d'une vedette, plus légère qu'en solo (pétales plus grossiers, moins de tubes).
function tete(type, R, n, r, rng, decor) {
  const copie = { ...r, finessePetale: 4, finesseTube: true, detail: r.detailBouquet, profondeurBase: 0.92 }; // 0,92 : le fond des dahlias reste clair malgré moins de pétales
  if (type === 'dahlia') return construireTete({ ...copie, tailleTete: R, petales: n }, rng, decor);
  if (type === 'araignee') return construireTeteAraignee({ ...copie, tailleAraignee: R, araigneeTubes: n }, rng, couleursEspece(r.ligne, 'araignee'));
  return construireTeteScabieuse({ ...copie, tailleScabieuse: R, scabieusePetales: n }, rng, couleursEspece(r.ligne, 'scabieuse'));
}

// Point d'attache de la tige sous la tête, selon l'espèce (fraction du rayon sous le centre).
const ATTACHE = { dahlia: 0.76, araignee: 0.28, scabieuse: 0.12 };

// Construit un élément : renvoie { groupe, triangles, materiauxPetales }. Le groupe est centré sur le col, sans
// transformation propre : on peut donc le faire « pousser » en l'agrandissant depuis l'origine.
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
    const axe = radial.clone().multiplyScalar(0.55).add(new THREE.Vector3(0, 0.75, 0.62)).normalize();
    const t = tete(el.espece, v.R, Math.max(4, Math.round(v.n * r.detailBouquet)), r, g, decor);
    t.position.copy(centre);
    t.quaternion.copy(versDirection(axe));
    t.rotateY(g() * Math.PI * 2);
    groupe.add(t);
    triangles += t.userData.triangles || 0;
    if (t.userData.materiaux) materiauxPetales.push(...t.userData.materiaux);

    // Tige : du fond du col jusqu'à l'attache sous la tête, avec une légère courbure.
    const attache = centre.clone().addScaledVector(axe, -v.R * ATTACHE[el.espece]);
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
  } else {
    const p = PLANTES[el.index];
    const g = creerAleatoire(graine + (100 + el.index) * 977);
    const plante = CONSTRUCTEURS[p.espece](r, g, decor, { hauteur: p.hauteur, detail: r.detailBouquet, ...(p.opts || {}) });
    const th = THREE.MathUtils.degToRad(p.incl);
    const phi = THREE.MathUtils.degToRad(p.az);
    // Le pied reste dans le col ; la plante bascule autour de son pied vers l'azimut voulu.
    const dir = new THREE.Vector3(Math.sin(th) * Math.cos(phi), Math.cos(th), Math.sin(th) * Math.sin(phi));
    const pivot = new THREE.Group();
    pivot.add(plante);
    pivot.quaternion.copy(versDirection(dir));
    pivot.scale.setScalar(p.echelle);
    // Enfoncé dans le vase : la partie basse de la tige reste cachée par le col.
    pivot.position.set(p.decal[0], -0.2 * p.echelle * Math.cos(th), p.decal[1]);
    groupe.add(pivot);
    triangles += plante.userData.triangles || 0;
  }
  return { groupe, triangles, materiauxPetales };
}

// easeOutBack : dépasse un peu avant de se poser, comme une tige qui se déploie.
function sortieRetour(s) {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(s - 1, 3) + c1 * Math.pow(s - 1, 2);
}

export function construireBouquet(r, rng, decor, vase, elements = elementsComplets()) {
  const bouquet = new THREE.Group();
  const matTige = materiauPeint('#4E6E36', decor.tige, 0, true);
  const matFeuille = materiauPeint(decor.feuilleSombre, decor.feuille, 1, true);
  const graine = Math.floor(rng() * 1e9);
  const ctx = { r, decor, graine, matTige, matFeuille };
  const rayonCol = vase.userData.rayonCol;
  const total = VEDETTES.length + PLANTES.length;

  // Masse d'ombre douce : grandit avec le nombre d'éléments.
  const masse = new THREE.Object3D();
  masse.position.set(0, 0.62, 0);
  bouquet.add(masse);

  const croissances = [];
  const donnees = { materiauxPetales: [], triangles: 0, masse, rayonMasse: 0.16, rayonCibleMasse: 0.16, rayonCol, graine, nombre: 0 };
  bouquet.userData = donnees;

  // Ajoute un élément ; avec `anime`, il pousse depuis le col (retard en secondes).
  donnees.ajouter = (el, anime = false, retard = 0) => {
    const e = construireElement(el, ctx);
    bouquet.add(e.groupe);
    donnees.materiauxPetales.push(...e.materiauxPetales);
    donnees.triangles += e.triangles;
    donnees.nombre += 1;
    donnees.rayonCibleMasse = 0.16 + 0.46 * Math.min(1, donnees.nombre / total);
    if (anime) {
      e.groupe.scale.setScalar(0.0001);
      e.groupe.visible = false;
      croissances.push({ groupe: e.groupe, debut: null, retard, duree: el.kind === 'vedette' ? 1.5 : 1.2 });
    } else {
      donnees.rayonMasse = donnees.rayonCibleMasse;
    }
    return e;
  };

  // À appeler à chaque image avec le temps courant et le pas (secondes) : fait avancer les poussées.
  donnees.animer = (t, dt) => {
    for (let i = croissances.length - 1; i >= 0; i--) {
      const c = croissances[i];
      if (c.debut === null) c.debut = t;
      const s = (t - c.debut - c.retard) / c.duree;
      if (s <= 0) continue;
      c.groupe.visible = true;
      const k = Math.min(1, s);
      c.groupe.scale.setScalar(k >= 1 ? 1 : Math.max(0.0001, sortieRetour(k)));
      if (k >= 1) croissances.splice(i, 1);
    }
    // La sphère d'ombre rejoint doucement sa taille.
    donnees.rayonMasse += (donnees.rayonCibleMasse - donnees.rayonMasse) * Math.min(1, dt * 3);
  };
  donnees.enCours = () => croissances.length > 0;

  for (const el of elements) donnees.ajouter(el, false);
  return bouquet;
}
