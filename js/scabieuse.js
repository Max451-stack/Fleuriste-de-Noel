// Scabieuse : un coussinet bombé et piqué d'étamines, entouré de deux couronnes de pétales larges et évasés
// (recette de `scabious` dans la maquette). Pétales instanciés avec le shader de pétales du site.

import * as THREE from 'three';
import { materiauPetale, materiauPeint } from './materiaux.js';
import { geometriePetale, geometrieFeuille } from './dahlia.js';
import { tubeEffile, fusionner, placer } from './plante.js';
import { couleursEspece } from './palettes.js';

const ANGLE_OR = THREE.MathUtils.degToRad(137.508);
const lin = (h) => new THREE.Color(h);

function baseOrthonormee(M, position, axe, creux) {
  const y = axe.clone().normalize();
  const z = creux.clone().sub(y.clone().multiplyScalar(creux.dot(y))).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  M.makeBasis(x, y, z);
  M.setPosition(position);
}

export function construireTeteScabieuse(r, rng, c) {
  const groupe = new THREE.Group();
  const R = r.tailleScabieuse;
  const hsl = {};
  const petale = lin(c.petale);
  petale.getHSL(hsl);
  petale.setHSL(hsl.h, Math.min(1, hsl.s * 1.35), hsl.l * 0.9); // un peu plus saturé : la lumière chaude délave le lilas
  const clair = petale.clone().lerp(new THREE.Color('#ffffff'), 0.08);

  // Deux couronnes de pétales : l'extérieure à plat, l'intérieure relevée.
  const couronnes = [
    { n: Math.round(r.scabieusePetales), rayon: 0.2, L: 0.7, W: 0.21, lever: 0.18, decalage: 0, courbure: 0.55, ao: 0.95 },
    { n: Math.round(r.scabieusePetales * 0.85), rayon: 0.2, L: 0.6, W: 0.19, lever: 0.5, decalage: 0.5, courbure: 0.85, ao: 1.0 },
  ];
  const total = couronnes.reduce((s, k) => s + k.n, 0);
  const geo = geometriePetale(6, 6);
  const mat = materiauPetale({ uPointe: { value: clair }, uProfondeur: { value: 0.5 }, uBoule: { value: 0.12 }, uIncurvation: { value: 0.5 }, uCourbure: { value: 1 } });
  const maille = new THREE.InstancedMesh(geo, mat, total);
  maille.frustumCulled = false;
  const forme = new Float32Array(total * 4);
  const couleur = new Float32Array(total * 3);
  const divers = new Float32Array(total * 4);
  const M = new THREE.Matrix4();
  let k = 0;
  const haut = new THREE.Vector3(0, 1, 0);
  for (const cr of couronnes) {
    for (let i = 0; i < cr.n; i++) {
      const a = ((i + cr.decalage) / cr.n) * Math.PI * 2 + rng.entre(-0.06, 0.06);
      const lever = cr.lever + rng.entre(-0.08, 0.08);
      const dir = new THREE.Vector3(Math.cos(a) * Math.cos(lever), Math.sin(lever), Math.sin(a) * Math.cos(lever));
      baseOrthonormee(M, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(R * cr.rayon), dir, haut);
      maille.setMatrixAt(k, M);
      const L = R * cr.L * rng.entre(0.9, 1.08);
      forme.set([L, R * cr.W * rng.entre(0.9, 1.1), cr.courbure * rng.entre(0.8, 1.2), 0.4 + rng.entre(-0.15, 0.15)], k * 4);
      const j = rng.entre(0.93, 1.07);
      couleur.set([petale.r * j, petale.g * j, petale.b * j], k * 3);
      divers.set([cr.ao, rng(), 0.5 + rng.entre(0, 0.3), 0], k * 4);
      k++;
    }
  }
  geo.setAttribute('aForme', new THREE.InstancedBufferAttribute(forme, 4));
  geo.setAttribute('aCouleur', new THREE.InstancedBufferAttribute(couleur, 3));
  geo.setAttribute('aDivers', new THREE.InstancedBufferAttribute(divers, 4));
  maille.instanceMatrix.needsUpdate = true;
  groupe.add(maille);

  // Coussinet : dôme clair piqué d'étamines (tige fine + petite boule), semées à l'angle d'or.
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(R * 0.36, 20, 12),
    materiauPeint(lin(c.dome).multiplyScalar(0.92), lin(c.dome).multiplyScalar(0.92), 2, false),
  );
  dome.scale.set(1, 0.62, 1);
  dome.position.y = R * 0.02;
  groupe.add(dome);

  const detail = r.detail ?? 1;
  const nPins = Math.round(Math.min(62, 150 * R) * detail);
  const piece = [];
  const boule = new THREE.IcosahedronGeometry(R * 0.026, detail < 0.9 ? 0 : 1);
  const tige = new THREE.CylinderGeometry(R * 0.004, R * 0.007, 1, 4, 1, true);
  for (let i = 0; i < nPins; i++) {
    const t = (i + 0.5) / nPins;
    const rad = R * 0.33 * Math.sqrt(t);
    const a = i * ANGLE_OR;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    // Hauteur de la surface du dôme (ellipsoïde aplati) puis étamine qui dépasse un peu.
    const y = dome.position.y + R * 0.36 * 0.62 * Math.sqrt(Math.max(1 - (rad / (R * 0.36)) ** 2, 0));
    const long = R * (0.1 + 0.05 * rng());
    const n = new THREE.Vector3(x, y - dome.position.y, z).multiplyScalar(1 / (R * 0.36));
    n.y = Math.max(n.y, 0.3) * 1.6;
    n.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(haut, n);
    const Mt = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z).addScaledVector(n, long * 0.5 - R * 0.01), q, new THREE.Vector3(1, long, 1));
    piece.push(placer(tige, Mt));
    const Mb = new THREE.Matrix4().makeTranslation(x + n.x * long, y + n.y * long, z + n.z * long);
    piece.push(placer(boule, Mb));
  }
  const pins = new THREE.Mesh(fusionner(piece), materiauPeint(lin(c.pin).multiplyScalar(0.92), lin(c.pin).multiplyScalar(0.92), 2, false));
  groupe.add(pins);

  // Sépales verts sous la tête.
  const matS = materiauPeint('#4E6E36', '#7FA05A', 1, false);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rng.entre(-0.2, 0.2);
    const dir = new THREE.Vector3(Math.cos(a) * 0.9, -0.55, Math.sin(a) * 0.9).normalize();
    const s = new THREE.Mesh(geometrieFeuille(R * 0.5, R * 0.13, 0.4, 0.3, 6, 4), matS);
    s.position.set(Math.cos(a) * R * 0.1, -R * 0.1, Math.sin(a) * R * 0.1);
    s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    s.rotateY(Math.PI / 2);
    groupe.add(s);
  }

  groupe.userData.materiaux = [mat];
  groupe.userData.triangles = total * (geo.index.count / 3) + nPins * (20 * 4 + 8) + 20 * 12 * 2;
  return groupe;
}


// Teinte voisine d'une couleur : éclaircie ou assombrie (fl), plus ou moins saturée (fs).
function nuance(hex, fl, fs = 1) {
  const c = new THREE.Color(hex);
  const h = {};
  c.getHSL(h);
  return new THREE.Color().setHSL(h.h, Math.min(1, h.s * fs), Math.min(0.96, h.l * fl)).getStyle();
}

export function construireScabieuse(r, rng, decor, opts = {}) {
  let c = couleursEspece(r.ligne, 'scabieuse');
  if (opts.couleur) c = { petale: opts.couleur, dome: nuance(opts.couleur, 1.35, 0.6), pin: nuance(opts.couleur, 0.82, 1.2) };
  const plante = new THREE.Group();
  const R = r.tailleScabieuse;
  const hauteur = 1.5;
  const sommet = new THREE.Vector3(rng.entre(-0.12, -0.04), hauteur, rng.entre(0.0, 0.1));
  const inclinaison = new THREE.Euler(0.62 + rng.entre(-0.06, 0.06), 0, 0.18 + rng.entre(-0.06, 0.06));
  const attache = new THREE.Vector3(0, -R * 0.12, 0).applyEuler(inclinaison).add(sommet);
  const sous = new THREE.Vector3(0, -R * 0.9, 0).applyEuler(inclinaison).add(sommet);

  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(rng.entre(0.04, 0.09), hauteur * 0.3, rng.entre(-0.04, 0.0)),
    new THREE.Vector3((sous.x + 0.03) * 0.75, hauteur * 0.72, sous.z * 0.7),
    attache,
  ]);
  plante.add(new THREE.Mesh(tubeEffile(courbe, 0.017, 0.012, 40, 6), materiauPeint('#4E6E36', decor.tige, 0, true)));

  // Quelques feuilles étroites et découpées, à mi-hauteur.
  const matF = materiauPeint(decor.feuilleSombre, decor.feuille, 1, true);
  for (const f of [
    { t: 0.22, cote: 1, L: 0.34, W: 0.055, lever: 0.45 },
    { t: 0.3, cote: -1, L: 0.3, W: 0.05, lever: 0.55 },
    { t: 0.52, cote: -1, L: 0.2, W: 0.04, lever: 0.8 },
  ]) {
    const p = courbe.getPointAt(f.t);
    const az = (f.cote > 0 ? -0.3 : Math.PI + 0.2) + rng.entre(-0.3, 0.3);
    const dir = new THREE.Vector3(Math.cos(az), f.lever, Math.sin(az)).normalize();
    const m = new THREE.Mesh(geometrieFeuille(f.L, f.W, 0.3, 0.3), matF);
    m.position.copy(p);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    m.rotateY(rng.entre(-0.4, 0.4));
    plante.add(m);
  }

  const tete = construireTeteScabieuse(r, rng, c);
  tete.position.copy(sommet);
  tete.rotation.copy(inclinaison);
  plante.add(tete);

  plante.userData = {
    tete,
    ombres: [{ objet: tete, rayon: R * 0.8 }],
    materiauxPetales: [],
    triangles: tete.userData.triangles,
  };
  return plante;
}
