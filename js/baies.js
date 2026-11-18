// Baies : une tige fine qui monte puis retombe vers la droite, portant des grappes de baies lisses et brillantes
// (recette de `berries` dans la maquette). La « touche folle » qui donne du mouvement à la retombée.

import * as THREE from 'three';
import { materiauPeint, materiauBaies } from './materiaux.js';
import { tubeEffile, fusionner, placer, colorier } from './plante.js';
import { couleursEspece } from './palettes.js';

export function construireBaies(r, rng, decor, opts = {}) {
  const c = couleursEspece(r.ligne, 'baies');
  const plante = new THREE.Group();
  const dy = rng.entre(-0.05, 0.05);

  // Tige : monte à peu près droite, puis s'arque vers la droite et retombe.
  // Dans un bouquet (opts.retombee), l'arc est plus court et descend le long du vase, sous le niveau du col.
  const points = opts.retombee
    ? [[0, -0.05, 0], [0.02, 0.32, 0.0], [0.1, 0.66 + dy, 0.02], [0.3, 0.88 + dy, 0.04], [0.56, 0.8 + dy, 0.0], [0.74, 0.5 + dy, 0.04], [0.8, 0.16 + dy, 0.06], [0.82, -0.12 + dy, 0.08]]
    : [[0, -0.05, 0], [0.03, 0.5, 0.0], [0.12, 1.05 + dy, 0.02], [0.4, 1.42 + dy, 0.04], [0.78, 1.36 + dy, 0.0], [1.02, 1.04 + dy, 0.04], [1.1, 0.7 + dy, 0.06]];
  const tige = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const bois = [tubeEffile(tige, 0.017, 0.007, 60, 5)];

  const baies = [];
  const sauge = new THREE.Color(c.baie);
  const clair = new THREE.Color(c.baieClaire);
  const boule = new THREE.IcosahedronGeometry(1, 1);
  const pas = 0.06 / r.densiteBaies;
  for (let t = 0.3; t <= 1.0; t += pas * rng.entre(0.85, 1.15)) {
    const P = tige.getPointAt(t);
    const n = 2 + Math.floor(rng() * 1.8);
    for (let k = 0; k < n; k++) {
      const taille = 0.042 * rng.entre(0.8, 1.2);
      // La baie pend sous la tige, au bout d'un petit pédoncule.
      const centre = P.clone().add(new THREE.Vector3(rng.entre(-0.06, 0.06), -rng.entre(0.07, 0.15), rng.entre(-0.05, 0.05)));
      const ped = new THREE.CatmullRomCurve3([P, P.clone().lerp(centre, 0.5).add(new THREE.Vector3(0, 0.012, 0)), centre.clone().add(new THREE.Vector3(0, taille * 0.8, 0))]);
      bois.push(tubeEffile(ped, 0.0045, 0.003, 6, 4));
      const g = placer(boule, new THREE.Matrix4().compose(centre, new THREE.Quaternion(), new THREE.Vector3(taille, taille * 1.04, taille)));
      // Couleur : surtout la teinte principale, quelques baies plus claires ; un peu plus saturée pour le vernis.
      const col = sauge.clone().lerp(clair, rng() < 0.3 ? rng.entre(0.4, 0.8) : rng.entre(0, 0.2));
      const hsl = {};
      col.getHSL(hsl);
      col.setHSL(hsl.h, Math.min(1, hsl.s * 1.25), hsl.l * 0.88);
      colorier(g, 'aTeinte', [col.r, col.g, col.b]);
      baies.push(g);
    }
  }

  const matBois = materiauPeint(decor.bois, decor.boisClair, 0, false);
  const meshBois = new THREE.Mesh(fusionner(bois), matBois);
  const meshBaies = new THREE.Mesh(fusionner(baies), materiauBaies(0.8, false));
  plante.add(meshBois, meshBaies);

  plante.userData = {
    tete: plante,
    ombres: [],
    materiauxPetales: [],
    triangles: (meshBois.geometry.index.count + meshBaies.geometry.index.count) / 3,
  };
  return plante;
}
