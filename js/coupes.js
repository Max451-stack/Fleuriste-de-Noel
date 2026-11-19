// Famille B · Coupes à cœur : une coupe de 5 à 8 larges pétales autour d'un cœur marqué.
// La scabieuse (js/scabieuse.js) en est la première espèce ; voici l'anémone et l'hellébore, deux jeux de réglages
// du même générateur : nombre et forme des pétales, cœur (dôme sombre ou couronne d'étamines), inclinaison de la tête.

import * as THREE from 'three';
import { materiauPetale, materiauPeint } from './materiaux.js';
import { geometriePetale, geometrieFeuille } from './dahlia.js';
import { tubeEffile, fusionner, placer } from './plante.js';
import { couleursEspece, DECOR } from './palettes.js';

const HAUT = new THREE.Vector3(0, 1, 0);
const lin = (h) => new THREE.Color(h);

function base(M, position, axe, creux) {
  const y = axe.clone().normalize();
  const z = creux.clone().sub(y.clone().multiplyScalar(creux.dot(y))).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  M.makeBasis(x, y, z);
  M.setPosition(position);
}

// Tête en coupe, centrée sur l'origine, axe vers +Y. spec :
//  petale (hex), coeur (hex), etamine (hex), pointe (hex des étamines),
//  rangs : [{ n, L, W, lever, courbure, decalage }] (L, W relatifs à R),
//  coeurRayon, coeurHaut (relatifs à R), nbEtamines, longEtamine, anneauEtamines [r0, r1] (relatifs à R).
export function construireTeteCoupe(r, rng, spec, R) {
  const groupe = new THREE.Group();
  const detail = r.detail ?? 1;
  const petale = lin(spec.petale);
  const hsl = {};
  petale.getHSL(hsl);
  const clair = petale.clone().lerp(new THREE.Color('#ffffff'), 0.12);

  const finesse = detail < 0.9 ? 4 : 8;
  const total = spec.rangs.reduce((s, k) => s + k.n, 0);
  const geo = geometriePetale(finesse, finesse);
  const mat = materiauPetale({ uPointe: { value: clair }, uProfondeur: { value: spec.profondeur ?? 0.72 }, uBoule: { value: 0.1 }, uIncurvation: { value: spec.incurvation ?? 0.35 }, uCourbure: { value: 1 } });
  const maille = new THREE.InstancedMesh(geo, mat, total);
  maille.frustumCulled = false;
  const forme = new Float32Array(total * 4);
  const couleur = new Float32Array(total * 3);
  const divers = new Float32Array(total * 4);
  const M = new THREE.Matrix4();
  let k = 0;
  for (const rg of spec.rangs) {
    for (let i = 0; i < rg.n; i++) {
      const a = ((i + (rg.decalage || 0)) / rg.n) * Math.PI * 2 + rng.entre(-0.07, 0.07);
      const lever = rg.lever + rng.entre(-0.07, 0.07);
      const dir = new THREE.Vector3(Math.cos(a) * Math.cos(lever), Math.sin(lever), Math.sin(a) * Math.cos(lever));
      base(M, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(R * (spec.coeurRayon ?? 0.2) * 0.8), dir, HAUT);
      maille.setMatrixAt(k, M);
      forme.set([R * rg.L * rng.entre(0.92, 1.06), R * rg.W * rng.entre(0.92, 1.08), rg.courbure * rng.entre(0.85, 1.15), 0.3 + rng.entre(-0.1, 0.15)], k * 4);
      const j = rng.entre(0.94, 1.06);
      couleur.set([petale.r * j, petale.g * j, petale.b * j], k * 3);
      divers.set([0.95, rng(), 0.45 + rng.entre(0, 0.3), 0], k * 4);
      k++;
    }
  }
  geo.setAttribute('aForme', new THREE.InstancedBufferAttribute(forme, 4));
  geo.setAttribute('aCouleur', new THREE.InstancedBufferAttribute(couleur, 3));
  geo.setAttribute('aDivers', new THREE.InstancedBufferAttribute(divers, 4));
  maille.instanceMatrix.needsUpdate = true;
  groupe.add(maille);

  // Cœur : dôme bombé.
  const cr = R * spec.coeurRayon;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(cr, 18, 12), materiauPeint(lin(spec.coeur), lin(spec.coeur), 2, false));
  dome.scale.set(1, spec.coeurHaut ?? 0.7, 1);
  dome.position.y = R * 0.02;
  groupe.add(dome);

  // Étamines : fils fins qui partent du pourtour du cœur, terminés par une petite tête, semés à l'angle d'or.
  const n = Math.max(8, Math.round(spec.nbEtamines * (0.5 + 0.5 * detail)));
  const fil = new THREE.CylinderGeometry(R * 0.0035, R * 0.006, 1, 4, 1, true);
  const bout = new THREE.IcosahedronGeometry(R * (spec.teteEtamine ?? 0.022), 0);
  const filsGeo = [];
  const boutsGeo = [];
  const [r0, r1] = spec.anneauEtamines;
  const golden = THREE.MathUtils.degToRad(137.508);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const rad = R * (r0 + (r1 - r0) * Math.sqrt(t));
    const a = i * golden;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    const y = dome.position.y + (rad < cr ? R * 0.2 * (spec.coeurHaut ?? 0.7) * Math.sqrt(Math.max(1 - (rad / cr) ** 2, 0)) : 0);
    const long = R * spec.longEtamine * rng.entre(0.8, 1.2);
    const dir = new THREE.Vector3(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(HAUT, dir);
    const Mf = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z).addScaledVector(dir, long * 0.5), q, new THREE.Vector3(1, long, 1));
    filsGeo.push(placer(fil, Mf));
    boutsGeo.push(placer(bout, new THREE.Matrix4().makeTranslation(x + dir.x * long, y + dir.y * long, z + dir.z * long)));
  }
  groupe.add(new THREE.Mesh(fusionner(filsGeo), materiauPeint(lin(spec.etamine), lin(spec.etamine), 2, false)));
  groupe.add(new THREE.Mesh(fusionner(boutsGeo), materiauPeint(lin(spec.pointe), lin(spec.pointe), 2, false)));

  groupe.userData.materiaux = [];
  groupe.userData.triangles = total * (geo.index.count / 3) + 18 * 12 * 2 + n * (8 + 20);
  return groupe;
}

// ---------- Réglages des espèces ----------

export function specAnemone(c) {
  return {
    petale: c.petale,
    coeur: new THREE.Color(DECOR.terreBas).multiplyScalar(0.35).getStyle(),
    etamine: new THREE.Color(DECOR.terreBas).multiplyScalar(0.5).getStyle(),
    pointe: new THREE.Color(DECOR.terreBas).multiplyScalar(0.9).getStyle(),
    // Deux couronnes de larges pétales ronds (une à plat, une plus relevée).
    rangs: [
      { n: 7, L: 0.82, W: 0.37, lever: 0.1, courbure: 0.6, decalage: 0 },
      { n: 6, L: 0.7, W: 0.35, lever: 0.42, courbure: 0.85, decalage: 0.5 },
    ],
    coeurRayon: 0.2,
    coeurHaut: 0.9,
    nbEtamines: 70,
    longEtamine: 0.17,
    anneauEtamines: [0.14, 0.42],
    teteEtamine: 0.018,
    profondeur: 0.62,
    incurvation: 0.25,
  };
}

export function specHellebore(c) {
  return {
    petale: c.petale,
    coeur: DECOR.mousseClaire,
    etamine: DECOR.caillou,
    pointe: new THREE.Color(DECOR.caillou).lerp(new THREE.Color('#ffffff'), 0.35).getStyle(),
    // Cinq grands sépales qui se chevauchent, en coupe peu profonde.
    rangs: [
      { n: 5, L: 0.9, W: 0.46, lever: 0.28, courbure: 0.9, decalage: 0 },
      { n: 5, L: 0.82, W: 0.43, lever: 0.45, courbure: 1.1, decalage: 0.5 },
    ],
    coeurRayon: 0.13,
    coeurHaut: 0.7,
    nbEtamines: 56,
    longEtamine: 0.24,
    anneauEtamines: [0.1, 0.34],
    teteEtamine: 0.02,
    profondeur: 0.8,
    incurvation: 0.2,
  };
}

// ---------- Plantes entières ----------

function tigeCourbe(plante, decor, courbe, r0, r1) {
  plante.add(new THREE.Mesh(tubeEffile(courbe, r0, r1, 40, 6), materiauPeint('#4E6E36', decor.tige, 0, true)));
}

export function construireAnemone(r, rng, decor, opts = {}) {
  const c = { petale: opts.couleur || couleursEspece(r.ligne, 'anemone').petale };
  const plante = new THREE.Group();
  const H = opts.hauteur ?? 1.2;
  const R = r.tailleAnemone;
  const sommet = new THREE.Vector3(rng.entre(-0.1, -0.03), H, rng.entre(0, 0.08));
  const inclinaison = new THREE.Euler(0.55 + rng.entre(-0.08, 0.08), 0, 0.12 + rng.entre(-0.06, 0.06));
  const attache = new THREE.Vector3(0, -R * 0.15, 0).applyEuler(inclinaison).add(sommet);
  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(rng.entre(0.02, 0.06), H * 0.35, rng.entre(-0.03, 0.02)),
    new THREE.Vector3((attache.x + 0.02) * 0.8, H * 0.78, attache.z * 0.8),
    attache,
  ]);
  tigeCourbe(plante, decor, courbe, 0.014, 0.01);
  // Feuilles découpées : trois folioles autour d'un même point.
  const matF = materiauPeint(decor.feuilleSombre, decor.feuille, 1, true);
  for (const [t, az] of [[0.26, 0.4], [0.42, 3.5]]) {
    const p = courbe.getPointAt(t);
    for (let i = 0; i < 3; i++) {
      const a = az + (i - 1) * 0.7;
      const dir = new THREE.Vector3(Math.cos(a), 0.62, Math.sin(a)).normalize();
      const m = new THREE.Mesh(geometrieFeuille(0.2 - i * 0.0, 0.045, 0.3, 0.3, 8, 4), matF);
      m.position.copy(p);
      m.quaternion.setFromUnitVectors(HAUT, dir);
      plante.add(m);
    }
  }
  const tete = construireTeteCoupe(r, rng, specAnemone(c), R);
  tete.position.copy(sommet);
  tete.rotation.copy(inclinaison);
  plante.add(tete);
  plante.userData = { tete, ombres: [{ objet: tete, rayon: R * 0.8 }], materiauxPetales: [], triangles: tete.userData.triangles + 3000 };
  return plante;
}

export function construireHellebore(r, rng, decor, opts = {}) {
  const c = { petale: opts.couleur || couleursEspece(r.ligne, 'hellebore').petale };
  const plante = new THREE.Group();
  const H = opts.hauteur ?? 1.0;
  const R = r.tailleHellebore;
  // Tête penchée : la tige se courbe en crosse, la fleur regarde vers le bas et vers nous.
  const sommet = new THREE.Vector3(rng.entre(0.08, 0.14), H, rng.entre(0.02, 0.08));
  const inclinaison = new THREE.Euler(1.25 + rng.entre(-0.1, 0.1), 0, -0.25 + rng.entre(-0.08, 0.08));
  const attache = new THREE.Vector3(0, -R * 0.1, 0).applyEuler(inclinaison).add(sommet);
  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(rng.entre(-0.03, 0.02), H * 0.4, 0),
    new THREE.Vector3(rng.entre(0.0, 0.04), H * 0.8, 0.01),
    new THREE.Vector3(sommet.x * 0.85, H * 1.04, sommet.z * 0.8),
    attache,
  ]);
  tigeCourbe(plante, decor, courbe, 0.015, 0.009);
  // Feuilles coriaces, vert sombre, en éventail (folioles qui partent d'un même point) au pied.
  const matF = materiauPeint(decor.feuilleSombre, decor.feuille, 1, true);
  for (const az of [0.5, 2.5, 4.4]) {
    const p = new THREE.Vector3(0, 0.12 + 0.05 * Math.sin(az), 0);
    for (let i = 0; i < 5; i++) {
      const a = az + (i - 2) * 0.45;
      const dir = new THREE.Vector3(Math.cos(a), 0.7, Math.sin(a)).normalize();
      const m = new THREE.Mesh(geometrieFeuille(0.28 - Math.abs(i - 2) * 0.03, 0.055, 0.3, 0.4, 8, 4), matF);
      m.position.copy(p);
      m.quaternion.setFromUnitVectors(HAUT, dir);
      plante.add(m);
    }
  }
  const tete = construireTeteCoupe(r, rng, specHellebore(c), R);
  tete.position.copy(sommet);
  tete.rotation.copy(inclinaison);
  plante.add(tete);
  plante.userData = { tete, ombres: [{ objet: tete, rayon: R * 0.8 }], materiauxPetales: [], triangles: tete.userData.triangles + 5000 };
  return plante;
}

// Têtes seules (pour le bouquet).
export function construireTeteAnemone(r, rng, c, R) {
  return construireTeteCoupe(r, rng, specAnemone(c), R);
}
export function construireTeteHellebore(r, rng, c, R) {
  return construireTeteCoupe(r, rng, specHellebore(c), R);
}
