// Outils communs aux plantes : tige effilée, fusion de petites géométries en une seule, orientation.

import * as THREE from 'three';

const AXE_Y = new THREE.Vector3(0, 1, 0);

// Tube qui s'effile le long d'une courbe (avec `noeuds` renflements en option). uv.x = position le long de la tige (0 pied, 1 bout).
export function tubeEffile(courbe, r0, r1, seg = 40, rad = 6, noeuds = 0) {
  const reperes = courbe.computeFrenetFrames(seg, false);
  const pos = [];
  const nor = [];
  const uv = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const P = courbe.getPointAt(t);
    const N = reperes.normals[i];
    const B = reperes.binormals[i];
    let rayon = r0 + (r1 - r0) * t;
    // Nœuds : de petits renflements réguliers le long de la tige (là où s'attachent les feuilles).
    if (noeuds > 0) rayon *= 1 + 0.22 * Math.pow(Math.max(0, Math.cos(2 * Math.PI * (t * noeuds + 0.15))), 14);
    for (let j = 0; j <= rad; j++) {
      const a = (j / rad) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const nx = N.x * c + B.x * s;
      const ny = N.y * c + B.y * s;
      const nz = N.z * c + B.z * s;
      pos.push(P.x + nx * rayon, P.y + ny * rayon, P.z + nz * rayon);
      nor.push(nx, ny, nz);
      uv.push(t, j / rad);
    }
  }
  const idx = [];
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < rad; j++) {
      const a = i * (rad + 1) + j;
      const b = a + rad + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Concatène des géométries (mêmes attributs) en une seule : un seul appel de dessin.
export function fusionner(geos) {
  const noms = Object.keys(geos[0].attributes);
  const tailles = {};
  const donnees = {};
  for (const n of noms) {
    tailles[n] = geos[0].attributes[n].itemSize;
    donnees[n] = [];
  }
  const idx = [];
  let decalage = 0;
  for (const g of geos) {
    const nb = g.attributes.position.count;
    for (const n of noms) {
      const a = g.attributes[n].array;
      for (let i = 0; i < a.length; i++) donnees[n].push(a[i]);
    }
    if (g.index) {
      const a = g.index.array;
      for (let i = 0; i < a.length; i++) idx.push(a[i] + decalage);
    } else {
      for (let i = 0; i < nb; i++) idx.push(i + decalage);
    }
    decalage += nb;
  }
  const out = new THREE.BufferGeometry();
  for (const n of noms) out.setAttribute(n, new THREE.Float32BufferAttribute(donnees[n], tailles[n]));
  out.setIndex(idx);
  return out;
}

// Copie d'une géométrie placée par une matrice (position, normales).
export function placer(geo, matrice) {
  const g = geo.clone();
  g.applyMatrix4(matrice);
  return g;
}

// Quaternion qui amène +Y sur la direction donnée.
export function versDirection(dir) {
  return new THREE.Quaternion().setFromUnitVectors(AXE_Y, dir.clone().normalize());
}

// Ajoute à une géométrie un attribut constant (couleur de sommet, par exemple).
export function colorier(geo, nom, valeurs) {
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * valeurs.length);
  for (let i = 0; i < n; i++) a.set(valeurs, i * valeurs.length);
  geo.setAttribute(nom, new THREE.BufferAttribute(a, valeurs.length));
  return geo;
}

// Surface de révolution autour de Y. rows : [{ r, y, v, normale? }] du bas vers le haut (y croissant) pour que
// les normales sortent. uv = (angle/2π, v). Les rangées de rayon 0 reçoivent `normale` (sinon vers le haut).
export function revolution(rows, A = 24, ondulation = null) {
  const nR = rows.length;
  const nC = A + 1;
  const pos = new Float32Array(nR * nC * 3);
  const nor = new Float32Array(nR * nC * 3);
  const uv = new Float32Array(nR * nC * 2);
  for (let i = 0; i < nR; i++) {
    for (let j = 0; j < nC; j++) {
      const th = ((j % A) / A) * Math.PI * 2;
      const rr = rows[i].r * (ondulation ? ondulation(th, rows[i]) : 1);
      const o = (i * nC + j) * 3;
      pos[o] = Math.cos(th) * rr;
      pos[o + 1] = rows[i].y;
      pos[o + 2] = Math.sin(th) * rr;
      uv[(i * nC + j) * 2] = j / A;
      uv[(i * nC + j) * 2 + 1] = rows[i].v;
    }
  }
  const P = (i, j, k) => pos[(i * nC + (j % A)) * 3 + k];
  for (let i = 0; i < nR; i++) {
    const i0 = Math.max(i - 1, 0);
    const i1 = Math.min(i + 1, nR - 1);
    for (let j = 0; j < nC; j++) {
      const j0 = ((j % A) - 1 + A) % A;
      const j1 = ((j % A) + 1) % A;
      const ds = [0, 1, 2].map((k) => P(i1, j, k) - P(i0, j, k));
      const dt = [0, 1, 2].map((k) => P(i, j1, k) - P(i, j0, k));
      let n = [ds[1] * dt[2] - ds[2] * dt[1], ds[2] * dt[0] - ds[0] * dt[2], ds[0] * dt[1] - ds[1] * dt[0]];
      const l = Math.hypot(...n);
      n = l < 1e-9 ? rows[i].normale || [0, 1, 0] : n.map((x) => x / l);
      nor.set(n, (i * nC + j) * 3);
    }
  }
  const idx = [];
  for (let i = 0; i < nR - 1; i++) {
    for (let j = 0; j < A; j++) {
      const a = i * nC + j;
      const b = a + 1;
      const c = (i + 1) * nC + j;
      idx.push(a, c, b, b, c, c + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Ellipsoïde dont uv.x court du pied (0) à la pointe (1) le long de l'axe Y (bourgeons, baies allongées).
export function ellipsoide(L, W, nu = 8, nv = 8) {
  const pos = [];
  const nor = [];
  const uv = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const rayon = Math.sin(Math.PI * Math.pow(u, 0.85)) * W;
    const y = u * L;
    for (let j = 0; j <= nv; j++) {
      const a = (j / nv) * Math.PI * 2;
      pos.push(Math.cos(a) * rayon, y, Math.sin(a) * rayon);
      const n = new THREE.Vector3(Math.cos(a) * Math.sin(Math.PI * u), Math.cos(Math.PI * u) * -(W / L), Math.sin(a) * Math.sin(Math.PI * u)).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(u, j / nv);
    }
  }
  const idx = [];
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j;
      const b = a + nv + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
