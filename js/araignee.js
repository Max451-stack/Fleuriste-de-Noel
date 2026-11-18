// Chrysanthème araignée : des tubes fins qui rayonnent depuis le cœur et s'enroulent en crochet à la pointe
// (recette de `spider` dans la maquette). Une seule géométrie de tube instanciée ; la courbe est calculée dans le shader.

import * as THREE from 'three';
import { materiauTubes, materiauPeint } from './materiaux.js';
import { geometrieFeuille } from './dahlia.js';
import { tubeEffile } from './plante.js';
import { couleursEspece } from './palettes.js';

const ANGLE_OR = THREE.MathUtils.degToRad(137.508);

// Tube unité : position = (cos, s, sin) ; le shader en fait un tube courbe.
function geometrieTube(nr = 5, ns = 8) {
  const pos = [];
  const uv = [];
  for (let i = 0; i <= ns; i++) {
    const s = i / ns;
    for (let j = 0; j <= nr; j++) {
      const a = (j / nr) * Math.PI * 2;
      pos.push(Math.cos(a), s, Math.sin(a));
      uv.push(s, j / nr);
    }
  }
  const idx = [];
  for (let i = 0; i < ns; i++) {
    for (let j = 0; j < nr; j++) {
      const a = i * (nr + 1) + j;
      const c = (i + 1) * (nr + 1) + j;
      idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const BAS = new THREE.Vector3(0, -1, 0);

// Tête : cœur crème entouré de deux couches de tubes (longs et sombres dehors, courts et clairs dedans).
export function construireTeteAraignee(r, rng, c) {
  const groupe = new THREE.Group();
  const R = r.tailleAraignee;
  const N = Math.round(r.araigneeTubes);
  const sombre = new THREE.Color(c.sombre);
  const clair = new THREE.Color(c.clair);
  const coeur = new THREE.Color(c.coeur);
  const phiMax = THREE.MathUtils.degToRad(128);
  const cosMax = Math.cos(phiMax);

  const nInt = Math.round(N * 0.7);
  const total = N + nInt + 14;
  const geo = r.finesseTube ? geometrieTube(4, 6) : geometrieTube(5, 8); // tubes plus grossiers pour un bouquet
  const mat = materiauTubes({ uPointe: { value: new THREE.Color(c.coeur) } });
  const maille = new THREE.InstancedMesh(geo, mat, total);
  maille.frustumCulled = false;
  const forme = new Float32Array(total * 4);
  const couleur = new Float32Array(total * 3);
  const divers = new Float32Array(total * 4);
  const M = new THREE.Matrix4();
  let k = 0;

  function tube(n, depart, L, rayon, col, ao, pointe, cote) {
    // Axe local Y = direction radiale ; X = sens de l'enroulement (vers le bas, pour que les pointes retombent).
    const y = n.clone();
    let g = BAS.clone().sub(y.clone().multiplyScalar(BAS.dot(y)));
    if (g.lengthSq() < 0.03) g = new THREE.Vector3(rng.entre(-1, 1), 0, rng.entre(-1, 1));
    g.normalize();
    const x = g.applyAxisAngle(y, rng.entre(-0.9, 0.9));
    const z = new THREE.Vector3().crossVectors(x, y).normalize();
    M.makeBasis(x, y, z);
    M.setPosition(n.clone().multiplyScalar(depart));
    maille.setMatrixAt(k, M);
    forme.set([L, rayon, cote * rng.entre(0.7, 1.3), 0], k * 4);
    couleur.set([col.r, col.g, col.b], k * 3);
    divers.set([ao, rng(), pointe, 0], k * 4);
    k++;
  }

  // Couche extérieure : longs tubes sombres, plus clairs vers le cœur.
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    const phi = Math.acos(1 - t * (1 - cosMax));
    const a = i * ANGLE_OR + rng.entre(-0.12, 0.12);
    const n = new THREE.Vector3(Math.sin(phi) * Math.cos(a), Math.cos(phi), Math.sin(phi) * Math.sin(a));
    const ouvert = THREE.MathUtils.smoothstep(t, 0.0, 0.85);
    const L = R * (0.62 + 0.38 * ouvert) * rng.entre(0.82, 1.0);
    const col = clair.clone().lerp(sombre, THREE.MathUtils.smoothstep(t, 0.04, 0.42)).multiplyScalar(rng.entre(0.94, 1.06));
    tube(n, R * 0.14, L, R * 0.04, col, 1.0, 0.5 + 0.4 * ouvert, rng() < 0.82 ? 1 : -1);
  }
  // Couche intérieure : tubes courts et clairs, entre les premiers, plus sombres à l'ombre.
  for (let i = 0; i < nInt; i++) {
    const t = (i + 0.5) / nInt;
    const phi = Math.acos(1 - t * (1 - Math.cos(THREE.MathUtils.degToRad(100))));
    const a = i * ANGLE_OR + 1.1 + rng.entre(-0.15, 0.15);
    const n = new THREE.Vector3(Math.sin(phi) * Math.cos(a), Math.cos(phi), Math.sin(phi) * Math.sin(a));
    const L = R * rng.entre(0.4, 0.62);
    const col = clair.clone().multiplyScalar(rng.entre(0.92, 1.05));
    tube(n, R * 0.1, L, R * 0.036, col, 0.82, 0.7, rng() < 0.75 ? 1 : -1);
  }
  // Petits tubes du cœur.
  for (let i = 0; i < 14; i++) {
    const a = i * ANGLE_OR;
    const phi = rng.entre(0.0, 0.55);
    const n = new THREE.Vector3(Math.sin(phi) * Math.cos(a), Math.cos(phi), Math.sin(phi) * Math.sin(a));
    tube(n, R * 0.08, R * 0.24, R * 0.03, coeur.clone().multiplyScalar(0.92), 0.95, 0.3, 1);
  }

  geo.setAttribute('aForme', new THREE.InstancedBufferAttribute(forme, 4));
  geo.setAttribute('aCouleur', new THREE.InstancedBufferAttribute(couleur, 3));
  geo.setAttribute('aDivers', new THREE.InstancedBufferAttribute(divers, 4));
  maille.instanceMatrix.needsUpdate = true;
  groupe.add(maille);

  // Cœur plein, qui bouche le centre et le sépare des tubes.
  const boule = new THREE.Mesh(new THREE.SphereGeometry(R * 0.2, 16, 12), materiauPeint(new THREE.Color(c.coeur).multiplyScalar(0.9), new THREE.Color(c.coeur).multiplyScalar(0.9), 2, false));
  boule.scale.set(1, 0.8, 1);
  boule.position.y = R * 0.06;
  groupe.add(boule);
  const fond = new THREE.Mesh(new THREE.SphereGeometry(R * 0.2, 14, 10), materiauPeint('#000000', '#000000', 2, false));
  fond.material.uniforms.uA.value.copy(sombre).multiplyScalar(0.3);
  fond.material.uniforms.uB.value.copy(sombre).multiplyScalar(0.4);
  fond.position.y = -R * 0.06;
  groupe.add(fond);

  groupe.userData.triangles = total * (geo.index.count / 3) + 16 * 12 * 2 + 14 * 10 * 2;
  return groupe;
}

// Plante complète : tige, trois feuilles, tête inclinée. Origine = pied de la tige.
export function construireAraignee(r, rng, decor) {
  const c = couleursEspece(r.ligne, 'araignee');
  const plante = new THREE.Group();
  const R = r.tailleAraignee;
  const hauteur = 1.42;
  const sommet = new THREE.Vector3(rng.entre(-0.1, -0.02), hauteur, rng.entre(0.0, 0.08));
  const inclinaison = new THREE.Euler(0.36 + rng.entre(-0.06, 0.06), 0, 0.2 + rng.entre(-0.06, 0.06));
  const attache = new THREE.Vector3(0, -R * 0.2, 0).applyEuler(inclinaison).add(sommet);
  const sous = new THREE.Vector3(0, -R * 0.8, 0).applyEuler(inclinaison).add(sommet);

  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(rng.entre(0.0, 0.05), hauteur * 0.35, rng.entre(-0.03, 0.03)),
    new THREE.Vector3((sous.x + 0.02) * 0.8, Math.min(sous.y, hauteur * 0.74), sous.z * 0.8),
    attache,
  ]);
  plante.add(new THREE.Mesh(tubeEffile(courbe, 0.024, 0.017, 40, 7), materiauPeint('#4E6E36', decor.tige, 0, true)));

  // Feuilles allongées, un peu retombantes.
  const matF = materiauPeint(decor.feuilleSombre, decor.feuille, 1, true);
  const feuilles = [
    { t: 0.28, cote: 1, L: 0.5, W: 0.09, lever: 0.5 },
    { t: 0.5, cote: -1, L: 0.42, W: 0.08, lever: 0.62 },
    { t: 0.66, cote: 1, L: 0.3, W: 0.065, lever: 0.8 },
  ];
  for (const f of feuilles) {
    const p = courbe.getPointAt(f.t);
    const az = (f.cote > 0 ? -0.3 : Math.PI + 0.2) + rng.entre(-0.3, 0.3);
    const dir = new THREE.Vector3(Math.cos(az), f.lever, Math.sin(az)).normalize();
    const m = new THREE.Mesh(geometrieFeuille(f.L, f.W, 0.3, 0.32), matF);
    m.position.copy(p);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    m.rotateY(rng.entre(-0.4, 0.4));
    plante.add(m);
  }

  const tete = construireTeteAraignee(r, rng, c);
  tete.position.copy(sommet);
  tete.rotation.copy(inclinaison);
  plante.add(tete);

  plante.userData = {
    tete,
    ombres: [{ objet: tete, rayon: R * 0.72 }],
    materiauxPetales: [],
    triangles: tete.userData.triangles,
  };
  return plante;
}
