// Fritillaire : une tige grêle qui s'arque, au bout de laquelle pend une cloche à damier (recette de `fritillaria`
// dans la maquette). Cloche = surface de révolution à six tépales ; le damier est peint dans le shader.

import * as THREE from 'three';
import { materiauCloche, materiauPeint } from './materiaux.js';
import { geometrieFeuille } from './dahlia.js';
import { tubeEffile, revolution } from './plante.js';
import { couleursEspece } from './palettes.js';

// Profil de la cloche : s de 0 (pédoncule) à 1 (bord), rayon relatif.
const PROFIL = [[0, 0.1], [0.05, 0.3], [0.14, 0.58], [0.3, 0.86], [0.52, 1.0], [0.76, 0.94], [0.92, 0.9], [1.0, 1.02]];

function geometrieCloche(L, W, A = 36, echantillons = 26) {
  // Lignes du bas (bord) vers le haut (pédoncule), échantillonnées par interpolation douce.
  const rows = [];
  for (let i = echantillons; i >= 0; i--) {
    const s = i / echantillons;
    let k = 0;
    while (k < PROFIL.length - 2 && PROFIL[k + 1][0] < s) k++;
    const [s0, r0] = PROFIL[k];
    const [s1, r1] = PROFIL[k + 1];
    const u = THREE.MathUtils.clamp((s - s0) / (s1 - s0), 0, 1);
    const lisse = u * u * (3 - 2 * u);
    rows.push({ r: (r0 + (r1 - r0) * lisse) * W, y: -s * L, v: s });
  }
  rows[rows.length - 1] = { r: 0, y: 0, v: 0, normale: [0, 1, 0] };
  // Six tépales : le bord se découpe légèrement en six pointes qui s'évasent.
  const ondule = (th, q) => 1 + 0.1 * Math.pow(Math.max(Math.cos(3 * th), 0), 1.5) * THREE.MathUtils.smoothstep(q.v, 0.8, 1.0);
  return revolution(rows, A, ondule);
}

function cloche(L, W, mat, tilt, leger) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(leger ? geometrieCloche(L, W, 24, 18) : geometrieCloche(L, W), mat));
  g.rotation.set(tilt.x, 0, tilt.y);
  const centre = new THREE.Object3D();
  centre.position.set(0, -L * 0.5, 0);
  g.add(centre);
  g.userData.centre = centre;
  return g;
}

export function construireFritillaire(r, rng, decor, opts = {}) {
  const c = { ...couleursEspece(r.ligne, 'fritillaire') };
  if (opts.couleur) c.sombre = opts.couleur;
  const plante = new THREE.Group();
  const H = opts.hauteur ?? r.hauteurFritillaire;

  const tige = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(-0.03, H * 0.3, 0.01),
    new THREE.Vector3(-0.05, H * 0.64, 0.0),
    new THREE.Vector3(0.0, H * 0.88, 0.01),
    new THREE.Vector3(0.12, H * 0.99, 0.02),
    new THREE.Vector3(0.24, H * 0.96, 0.03),
  ]);
  plante.add(new THREE.Mesh(tubeEffile(tige, 0.014, 0.008, 50, 6), materiauPeint('#4E6E36', decor.tige, 0, true)));

  // Feuilles étroites, nombreuses, qui retombent (en spirale autour de la tige).
  const matF = materiauPeint(decor.feuilleSombre, decor.feuille, 1, true);
  const nF = 6;
  for (let i = 0; i < nF; i++) {
    const t = 0.1 + (i / nF) * 0.5;
    const p = tige.getPointAt(t);
    const az = i * 2.4 + rng.entre(-0.2, 0.2);
    const dir = new THREE.Vector3(Math.cos(az), 0.55 + 0.3 * (i / nF), Math.sin(az)).normalize();
    const L = 0.46 - 0.2 * (i / nF) + rng.entre(-0.03, 0.03);
    const m = new THREE.Mesh(geometrieFeuille(L, 0.034, 0.25, 0.55, 12, 4), matF);
    m.position.copy(p);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    m.rotateY(rng.entre(-0.5, 0.5));
    plante.add(m);
  }

  // Cloches : la grande au bout de la tige, une plus petite sur un pédoncule plus bas.
  const clair = c.clair;
  const sombre = new THREE.Color(c.sombre).multiplyScalar(0.62);
  const mat = materiauCloche(clair, sombre, c.feuille);
  const L1 = r.tailleFritillaire;
  const grande = cloche(L1, L1 * 0.46, mat, new THREE.Vector2(0.12, 0.22), (opts.detail ?? 1) < 0.9);
  grande.position.copy(tige.getPointAt(1)).add(new THREE.Vector3(0, -0.005, 0));
  plante.add(grande);

  const p2 = tige.getPointAt(0.8);
  const fin = p2.clone().add(new THREE.Vector3(-0.2, 0.08, 0.16));
  const ped = new THREE.CatmullRomCurve3([p2, p2.clone().lerp(fin, 0.5).add(new THREE.Vector3(0, 0.08, 0.03)), fin]);
  plante.add(new THREE.Mesh(tubeEffile(ped, 0.007, 0.0045, 14, 5), materiauPeint('#4E6E36', decor.tige, 0, true)));
  const petite = cloche(L1 * 0.78, L1 * 0.4, mat, new THREE.Vector2(0.1, 0.22), (opts.detail ?? 1) < 0.9);
  petite.position.copy(fin);
  plante.add(petite);

  plante.userData = {
    tete: grande,
    ombres: [{ objet: grande.userData.centre, rayon: L1 * 0.4 }, { objet: petite.userData.centre, rayon: L1 * 0.32 }],
    materiauxPetales: [],
    triangles: 36 * 26 * 2 * 2 + 50 * 6 * 2,
  };
  return plante;
}
