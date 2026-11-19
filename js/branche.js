// Branche à bourgeons : une branche mince et haute qui donne l'élan en haut à gauche, des brindilles alternées
// portant chacune un bourgeon (vert sauge, pointe rose). Bois et bourgeons fusionnés : deux appels de dessin.

import * as THREE from 'three';
import { materiauPeint } from './materiaux.js';
import { tubeEffile, fusionner, placer, versDirection, ellipsoide } from './plante.js';
import { couleursEspece } from './palettes.js';

const Z = new THREE.Vector3(0, 0, 1);

// Un rameau : tube de bois + brindilles alternées terminées par un bourgeon. Renvoie les géométries.
function rameau(courbe, rng, o) {
  const bois = [tubeEffile(courbe, o.r0, o.r1, 32, 5)];
  const bourgeons = [];
  const pointes = [];
  const bud = (pos, dir, s) => {
    const q = versDirection(dir);
    bourgeons.push(placer(ellipsoide(0.115 * s, 0.037 * s, o.nb, o.nb), new THREE.Matrix4().compose(pos, q, new THREE.Vector3(1, 1, 1))));
    // Petite pointe rose au bout du bourgeon.
    pointes.push(placer(new THREE.IcosahedronGeometry(0.017 * s, 1), new THREE.Matrix4().makeTranslation(pos.x + dir.x * 0.112 * s, pos.y + dir.y * 0.112 * s, pos.z + dir.z * 0.112 * s)));
  };
  let cote = rng() < 0.5 ? 1 : -1;
  for (let t = o.t0; t < o.t1; t += o.pas * rng.entre(0.85, 1.15)) {
    const P = courbe.getPointAt(t);
    const T = courbe.getTangentAt(t);
    const perp = new THREE.Vector3().crossVectors(T, Z).normalize();
    const dir = T.clone().multiplyScalar(Math.cos(0.66)).addScaledVector(perp, Math.sin(0.66) * cote).add(new THREE.Vector3(0, 0.05, rng.entre(-0.25, 0.25))).normalize();
    const long = o.long * (1.1 - 0.4 * t) * rng.entre(0.8, 1.2);
    const bout = P.clone().addScaledVector(dir, long);
    // La brindille se redresse un peu vers la fin.
    const milieu = P.clone().addScaledVector(dir, long * 0.5).addScaledVector(new THREE.Vector3(0, 1, 0), long * 0.06);
    const brin = new THREE.CatmullRomCurve3([P, milieu, bout]);
    bois.push(tubeEffile(brin, 0.0048 * o.eps, 0.0032 * o.eps, 6, 4));
    bud(bout, brin.getTangentAt(1), o.bud * rng.entre(0.85, 1.15));
    cote = -cote;
  }
  // Bourgeon terminal, un peu plus gros.
  bud(courbe.getPointAt(1), courbe.getTangentAt(1), o.bud * 1.35);
  return { bois, bourgeons, pointes };
}

export function construireBranche(r, rng, decor, opts = {}) {
  const c = { ...couleursEspece(r.ligne, 'branche') };
  if (opts.couleur) c.bourgeon = opts.couleur;
  const plante = new THREE.Group();
  const H = opts.hauteur ?? r.hauteurBranche;
  const dx = rng.entre(-0.04, 0.04);

  // Branche principale : monte, puis s'incline franchement vers la gauche.
  const principale = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(-0.05 + dx, H * 0.24, 0.02),
    new THREE.Vector3(-0.2 + dx, H * 0.5, 0.0),
    new THREE.Vector3(-0.42 + dx, H * 0.76, -0.03),
    new THREE.Vector3(-0.64 + dx, H, 0.0),
  ]);
  // Rameau secondaire qui part de la principale vers la droite, plus court.
  const depart = principale.getPointAt(0.42);
  const secondaire = new THREE.CatmullRomCurve3([
    depart,
    depart.clone().add(new THREE.Vector3(0.08, 0.2, 0.04)),
    depart.clone().add(new THREE.Vector3(0.2, 0.46, 0.02)),
    depart.clone().add(new THREE.Vector3(0.34, 0.72, 0.05)),
  ]);

  const nb = (opts.detail ?? 1) < 0.9 ? 6 : 8;
  const A = rameau(principale, rng, { nb, r0: 0.02, r1: 0.006, t0: 0.24, t1: 0.96, pas: 0.078, long: 0.17, eps: 1, bud: 1 });
  const B = rameau(secondaire, rng, { nb, r0: 0.01, r1: 0.004, t0: 0.28, t1: 0.95, pas: 0.13, long: 0.12, eps: 0.8, bud: 0.9 });

  const matBois = materiauPeint(decor.bois, decor.boisClair, 0, false);
  const sauge = new THREE.Color(c.bourgeon).lerp(new THREE.Color('#F6EFE6'), 0.1);
  const matBud = materiauPeint(sauge.clone().multiplyScalar(0.9), sauge.clone().multiplyScalar(1.05), 0, false);
  const matPointe = materiauPeint(c.pointe, c.pointe, 2, false);
  const bois = new THREE.Mesh(fusionner([...A.bois, ...B.bois]), matBois);
  const buds = new THREE.Mesh(fusionner([...A.bourgeons, ...B.bourgeons]), matBud);
  const tips = new THREE.Mesh(fusionner([...A.pointes, ...B.pointes]), matPointe);
  plante.add(bois, buds, tips);

  plante.userData = {
    tete: plante,
    ombres: [],
    materiauxPetales: [],
    triangles: (bois.geometry.index.count + buds.geometry.index.count + tips.geometry.index.count) / 3,
  };
  return plante;
}
