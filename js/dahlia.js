// Dahlia pompon généré par le code : pétales en coupe disposés selon l'angle d'or (137,5°) sur une boule,
// cœur plus serré et plus clair, pétales instanciés (une seule géométrie, forme calculée dans le shader).

import * as THREE from 'three';
import { materiauPetale, materiauPeint } from './materiaux.js';

const ANGLE_OR = THREE.MathUtils.degToRad(137.508);
const lin = (h) => new THREE.Color(h); // THREE.Color convertit l'hexadécimal sRGB en linéaire

// Grille (u le long du pétale, v en travers) ; la forme réelle est calculée dans le shader.
export function geometriePetale(nu = 6, nv = 6) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const u = i / nu;
      const v = j / nv;
      pos.push((v - 0.5) * 0.1, u * 0.12, 0);
      uv.push(u, v);
    }
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j;
      const b = (i + 1) * (nv + 1) + j;
      const c = b + 1;
      const d = a + 1;
      idx.push(a, b, d, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Feuille ovale pointue, pliée en V le long de la nervure, qui retombe un peu.
export function geometrieFeuille(L, W, pli = 0.35, retombee = 0.25, nu = 10, nv = 6) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const hw = W * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.04)), 0.75) * (1 - 0.3 * u);
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const x = (v - 0.5) * 2 * hw;
      const y = u * L * (1 - retombee * 0.3 * u);
      const z = pli * Math.abs(x) - retombee * u * u * L;
      pos.push(x, y, z);
      uv.push(u, v);
    }
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j;
      const b = (i + 1) * (nv + 1) + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Base orthonormée : Y = axe du pétale, Z = côté du creux.
const _m = new THREE.Matrix4();
function poser(matrice, position, axe, creux) {
  const y = axe.clone().normalize();
  const z = creux.clone().sub(y.clone().multiplyScalar(creux.dot(y))).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  _m.makeBasis(x, y, z);
  _m.setPosition(position);
  matrice.copy(_m);
}

// Tête de dahlia pompon centrée sur l'origine, cœur vers +Y.
export function construireTete(r, rng, decor) {
  const groupe = new THREE.Group();
  const R = r.tailleTete;
  const N = Math.round(r.petales);
  const phiMax = THREE.MathUtils.degToRad(132);
  const cosMax = Math.cos(phiMax);
  const pas = Math.sqrt((2 * Math.PI * R * R * (1 - cosMax)) / N);
  const irr = r.irregularite;

  const cExt = lin(r.couleurExterieur);
  const cCoeur = lin(r.couleurCoeur);

  const geo = geometriePetale(r.finessePetale || 6, r.finessePetale || 6); // plus grossier pour les têtes d'un bouquet
  const mat = materiauPetale();
  const maille = new THREE.InstancedMesh(geo, mat, N);
  maille.frustumCulled = false;

  const forme = new Float32Array(N * 4);
  const couleur = new Float32Array(N * 3);
  const divers = new Float32Array(N * 4);
  const M = new THREE.Matrix4();
  const haut = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    const cosPhi = 1 - t * (1 - cosMax);
    const phi = Math.acos(cosPhi);
    const alpha = i * ANGLE_OR + irr * rng.entre(-0.08, 0.08);
    const n = new THREE.Vector3(Math.sin(phi) * Math.cos(alpha), cosPhi, Math.sin(phi) * Math.sin(alpha));

    // Vers le cœur (pôle) ; au pôle même, une tangente quelconque.
    let versCoeur = haut.clone().sub(n.clone().multiplyScalar(n.y));
    if (versCoeur.lengthSq() < 1e-4) versCoeur = new THREE.Vector3(-Math.sin(alpha), 0, Math.cos(alpha));
    versCoeur.normalize();

    const coeur = 1 - THREE.MathUtils.smoothstep(t, 0.0, 0.16); // 1 au centre
    const taille = pas * (1 - 0.4 * coeur) * (1 + irr * rng.entre(-0.15, 0.15));
    const L = taille * 1.2;
    const W = taille * 0.95;
    const courbure = 1.35 + 0.6 * coeur + irr * rng.entre(-0.2, 0.2);
    const incurv = 0.4 + 0.8 * coeur + irr * rng.entre(-0.2, 0.2);

    // Axe légèrement penché vers le cœur pour les pétales du haut (forme incurvée).
    const axe = n.clone().add(versCoeur.clone().multiplyScalar(0.12 + 0.25 * coeur + irr * rng.entre(-0.08, 0.08)));
    const r0 = R - L * 0.95;
    poser(M, n.clone().multiplyScalar(r0), axe, versCoeur);
    maille.setMatrixAt(i, M);

    forme.set([L, W, courbure, incurv], i * 4);
    const c = cCoeur.clone().lerp(cExt, THREE.MathUtils.smoothstep(t, 0.02, 0.4));
    const j = 1 + irr * rng.entre(-0.07, 0.07);
    couleur.set([c.r * j, c.g * j, c.b * j], i * 3);
    const ao = THREE.MathUtils.lerp(1.0, 0.55, THREE.MathUtils.smoothstep(t, 0.45, 1.0));
    divers.set([ao, rng(), 0.18 + 0.25 * coeur + irr * rng.entre(0, 0.18), 0], i * 4);
  }
  geo.setAttribute('aForme', new THREE.InstancedBufferAttribute(forme, 4));
  geo.setAttribute('aCouleur', new THREE.InstancedBufferAttribute(couleur, 3));
  geo.setAttribute('aDivers', new THREE.InstancedBufferAttribute(divers, 4));
  maille.instanceMatrix.needsUpdate = true;
  groupe.add(maille);

  // Cœur plein et sombre qui bouche les interstices entre pétales.
  const fond = new THREE.Mesh(new THREE.SphereGeometry(R * 0.8, 24, 16), materiauPeint('#000000', '#000000', 2, false));
  fond.material.uniforms.uA.value.copy(cExt).multiplyScalar(r.profondeurBase * 0.55);
  fond.material.uniforms.uB.value.copy(cExt).multiplyScalar(r.profondeurBase * 0.7);
  groupe.add(fond);

  // Sépales verts sous la tête.
  const nSep = 7;
  const geoSep = geometrieFeuille(R * 0.55, R * 0.16, 0.5, 0.35, 6, 4);
  const matSep = materiauPeint(decor.feuilleSombre, decor.feuille, 1, false);
  for (let k = 0; k < nSep; k++) {
    const a = (k / nSep) * Math.PI * 2 + rng.entre(-0.2, 0.2);
    const s = new THREE.Mesh(geoSep, matSep);
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    s.position.copy(dir.clone().multiplyScalar(R * 0.25)).add(new THREE.Vector3(0, -R * 0.72, 0));
    s.lookAt(s.position.clone().add(new THREE.Vector3(0, -1, 0)));
    s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().multiplyScalar(0.8).add(new THREE.Vector3(0, -0.6, 0)).normalize());
    s.rotateY(Math.PI / 2);
    groupe.add(s);
  }

  groupe.userData.materiaux = [mat];
  groupe.userData.triangles = N * geo.index.count / 3;
  return groupe;
}

// Plante complète : tige courbe, deux feuilles, tête inclinée. Origine = pied de la tige.
export function construirePlante(r, rng, decor) {
  const plante = new THREE.Group();
  const R = r.tailleTete;
  const hauteur = 1.45;
  const sommet = new THREE.Vector3(rng.entre(-0.08, 0.02), hauteur, rng.entre(0.0, 0.08));
  // Tête : légèrement penchée vers l'avant et vers la gauche, pour montrer le cœur.
  const inclinaison = new THREE.Euler(0.42 + rng.entre(-0.08, 0.08), 0, 0.22 + rng.entre(-0.08, 0.08));
  const attache = new THREE.Vector3(0, -R * 0.78, 0).applyEuler(inclinaison).add(sommet);
  const sousAttache = new THREE.Vector3(0, -R * 1.3, 0).applyEuler(inclinaison).add(sommet);

  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(rng.entre(0.02, 0.07), hauteur * 0.35, rng.entre(-0.03, 0.03)),
    new THREE.Vector3((sousAttache.x + 0.03) * 0.8, Math.min(sousAttache.y, hauteur * 0.72), sousAttache.z * 0.8),
    attache,
  ]);
  const tige = new THREE.Mesh(new THREE.TubeGeometry(courbe, 40, 0.022, 7, false), materiauPeint('#4E6E36', decor.tige, 0, true));
  plante.add(tige);

  // Feuilles de dahlia (folioles ovales) attachées à la tige.
  const matF = materiauPeint(decor.feuilleSombre, decor.feuille, 1, true);
  const feuilles = [
    { t: 0.3, cote: 1, L: 0.42, W: 0.13, lever: 0.55 },
    { t: 0.48, cote: -1, L: 0.36, W: 0.11, lever: 0.7 },
  ];
  for (const f of feuilles) {
    const p = courbe.getPointAt(f.t);
    const az = (f.cote > 0 ? -0.35 : Math.PI + 0.25) + rng.entre(-0.3, 0.3);
    const dir = new THREE.Vector3(Math.cos(az), f.lever, Math.sin(az)).normalize();
    const geoF = geometrieFeuille(f.L, f.W, 0.3, 0.3);
    const m = new THREE.Mesh(geoF, matF);
    m.position.copy(p);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    m.rotateY(rng.entre(-0.4, 0.4));
    plante.add(m);
    // Deux petites folioles latérales.
    for (const s of [-1, 1]) {
      const g2 = geometrieFeuille(f.L * 0.5, f.W * 0.62, 0.3, 0.2, 8, 4);
      const m2 = new THREE.Mesh(g2, matF);
      m2.position.copy(p).add(dir.clone().multiplyScalar(f.L * 0.18));
      const d2 = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), s * 0.9).add(new THREE.Vector3(0, -0.15, 0)).normalize();
      m2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d2);
      plante.add(m2);
    }
  }

  const tete = construireTete(r, rng, decor);
  tete.position.copy(sommet);
  tete.rotation.copy(inclinaison);
  plante.add(tete);

  plante.userData.tete = tete;
  plante.userData.materiauxPetales = tete.userData.materiaux;
  plante.userData.triangles = tete.userData.triangles;
  return plante;
}
