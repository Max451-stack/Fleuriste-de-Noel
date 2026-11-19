// Famille A · Boules : une sphère d'éléments disposés selon l'angle d'or (137,5°).
// Le dahlia pompon (js/dahlia.js) est la première espèce de la famille ; voici l'échinops et la gomphrena.
// Chaque espèce = un jeu de réglages du même principe (éléments répartis sur une sphère, couleur par sommet,
// éclairage du site). Têtes et plantes entières ; les couleurs viennent de la palette de la ligne.

import * as THREE from 'three';
import { materiauPeint, materiauBaies } from './materiaux.js';
import { geometrieFeuille } from './dahlia.js';
import { tubeEffile, fusionner, placer, versDirection } from './plante.js';
import { couleursEspece } from './palettes.js';

const ANGLE_OR = THREE.MathUtils.degToRad(137.508);
const HAUT = new THREE.Vector3(0, 1, 0);

function teintes(hex) {
  const base = new THREE.Color(hex);
  const hsl = {};
  base.getHSL(hsl);
  return {
    base: new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.25), hsl.l * 0.66),
    milieu: new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.1), hsl.l * 0.94),
    pointe: new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.05), Math.min(0.92, hsl.l * 1.14)),
  };
}

// ---------- Échinops : une sphère hérissée de fleurons pointus ----------

// Cône de `n` côtés, sommet en +Y, couleur par sommet (base sombre, pointe claire).
function cone(rayon, hauteur, n, base, pointe) {
  const pos = [0, hauteur, 0];
  const teinte = [pointe.r, pointe.g, pointe.b];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pos.push(Math.cos(a) * rayon, 0, Math.sin(a) * rayon);
    teinte.push(base.r, base.g, base.b);
  }
  const idx = [];
  for (let i = 0; i < n; i++) idx.push(0, 1 + ((i + 1) % n), 1 + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((n + 1) * 2).fill(0), 2));
  g.setAttribute('aTeinte', new THREE.Float32BufferAttribute(teinte, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function construireTeteEchinops(r, rng, c, R) {
  const groupe = new THREE.Group();
  const t = teintes(c.fleur);
  const detail = r.detail ?? 1;
  const n = Math.max(60, Math.round(300 * detail));
  const noyau = new THREE.Mesh(new THREE.SphereGeometry(R * 0.76, 16, 12), materiauPeint(t.base, t.base, 2, false));
  groupe.add(noyau);
  const modele = cone(R * 0.075 * (1 + (1 - detail) * 0.8), R * 0.3, 5, t.base, t.pointe);
  const pieces = [];
  for (let i = 0; i < n; i++) {
    const cosPhi = 1 - ((i + 0.5) / n) * 2;
    const phi = Math.acos(cosPhi);
    const a = i * ANGLE_OR;
    const dir = new THREE.Vector3(Math.sin(phi) * Math.cos(a), cosPhi, Math.sin(phi) * Math.sin(a));
    const s = rng.entre(0.85, 1.15);
    const q = versDirection(dir);
    pieces.push(placer(modele, new THREE.Matrix4().compose(dir.clone().multiplyScalar(R * 0.72), q, new THREE.Vector3(s, s * rng.entre(0.9, 1.2), s))));
  }
  groupe.add(new THREE.Mesh(fusionner(pieces), materiauBaies(0.12, false)));
  groupe.userData.triangles = 16 * 12 * 2 + n * 5;
  return groupe;
}

function tigeArgentee(courbe, decor, r0, r1) {
  return new THREE.Mesh(tubeEffile(courbe, r0, r1, 40, 6), materiauPeint('#6E7F5C', '#9DAA86', 0, true));
}

function feuillesArgentees(plante, rng, courbe, specs) {
  // Feuilles de chardon : grandes, étroites, gris-vert argenté.
  const mat = materiauPeint('#6E7F5C', '#B7C0A0', 1, true);
  for (const f of specs) {
    const p = courbe.getPointAt(f.t);
    const az = f.az + rng.entre(-0.3, 0.3);
    const dir = new THREE.Vector3(Math.cos(az), f.lever, Math.sin(az)).normalize();
    const m = new THREE.Mesh(geometrieFeuille(f.L, f.W, 0.35, 0.3, 10, 4), mat);
    m.position.copy(p);
    m.quaternion.setFromUnitVectors(HAUT, dir);
    m.rotateY(rng.entre(-0.4, 0.4));
    plante.add(m);
  }
}

export function construireEchinops(r, rng, decor, opts = {}) {
  const c = { fleur: opts.couleur || couleursEspece(r.ligne, 'echinops').fleur };
  const plante = new THREE.Group();
  const H = opts.hauteur ?? 1.35;
  const R = r.tailleEchinops;
  const sommet = new THREE.Vector3(rng.entre(-0.08, -0.02), H, rng.entre(0, 0.05));
  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(rng.entre(0.02, 0.05), H * 0.4, 0),
    new THREE.Vector3(sommet.x * 0.7, H * 0.8, sommet.z * 0.6),
    sommet.clone().add(new THREE.Vector3(0, -R * 0.7, 0)),
  ]);
  plante.add(tigeArgentee(courbe, decor, 0.016, 0.011));
  feuillesArgentees(plante, rng, courbe, [
    { t: 0.12, az: 0.3, lever: 0.5, L: 0.52, W: 0.075 },
    { t: 0.22, az: 3.4, lever: 0.6, L: 0.42, W: 0.065 },
    { t: 0.4, az: 1.6, lever: 0.75, L: 0.28, W: 0.05 },
  ]);
  const tete = construireTeteEchinops(r, rng, c, R);
  tete.position.copy(sommet);
  plante.add(tete);
  // Une seconde boule, plus petite, sur une fourche plus basse.
  const fourche = courbe.getPointAt(0.78);
  const bout = fourche.clone().add(new THREE.Vector3(0.2, 0.16, 0.06));
  const brin = new THREE.CatmullRomCurve3([fourche, fourche.clone().lerp(bout, 0.5).add(new THREE.Vector3(0, 0.05, 0)), bout.clone().add(new THREE.Vector3(0, -R * 0.45, 0))]);
  plante.add(tigeArgentee(brin, decor, 0.008, 0.006));
  const petite = construireTeteEchinops(r, rng, c, R * 0.62);
  petite.position.copy(bout);
  plante.add(petite);
  plante.userData = {
    tete,
    ombres: [{ objet: tete, rayon: R * 0.9 }, { objet: petite, rayon: R * 0.55 }],
    materiauxPetales: [],
    triangles: tete.userData.triangles + petite.userData.triangles + 40 * 12,
  };
  return plante;
}

// ---------- Gomphrena : de petites boules ovales de bractées papyracées ----------

// Une bractée en losange : base au point d'attache, pointe relevée. z local = vers l'extérieur de la boule.
function bractee(L, W, base, pointe) {
  const pos = [0, 0, 0, -W, 0.45 * L, 0.04 * L, W, 0.45 * L, 0.04 * L, 0, L, 0.16 * L];
  const teinte = [base.r, base.g, base.b, base.r, base.g, base.b, pointe.r, pointe.g, pointe.b, pointe.r, pointe.g, pointe.b];
  // Les deux sommets latéraux prennent une teinte intermédiaire pour un dégradé base -> pointe.
  const mi = base.clone().lerp(pointe, 0.55);
  teinte[3] = mi.r; teinte[4] = mi.g; teinte[5] = mi.b;
  teinte[6] = mi.r; teinte[7] = mi.g; teinte[8] = mi.b;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(8).fill(0), 2));
  g.setAttribute('aTeinte', new THREE.Float32BufferAttribute(teinte, 3));
  g.setIndex([0, 2, 1, 1, 2, 3]);
  g.computeVertexNormals();
  return g;
}

// Une boule de gomphrena (ellipsoïde a x b x a) : rangées de bractées qui se chevauchent, pointes vers le haut.
function bouleGomphrena(rng, a, b, t, detail) {
  const rangs = Math.max(4, Math.round(7 * (0.55 + 0.45 * detail)));
  const pieces = [];
  const modeleGrand = bractee(a * 0.95, a * 0.32, t.base, t.pointe);
  const Y = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < rangs; i++) {
    const v = (i + 0.7) / (rangs + 0.4);
    const theta = Math.PI * (0.06 + 0.9 * v);
    const rayonAnneau = Math.sin(theta) * a;
    const nb = Math.max(3, Math.round((2 * Math.PI * rayonAnneau) / (a * 0.5)));
    for (let k = 0; k < nb; k++) {
      const phi = ((k + (i % 2) * 0.5) / nb) * Math.PI * 2 + rng.entre(-0.1, 0.1);
      const P = new THREE.Vector3(Math.cos(phi) * rayonAnneau, Math.cos(theta) * b, Math.sin(phi) * rayonAnneau);
      const N = new THREE.Vector3(P.x / (a * a), P.y / (b * b), P.z / (a * a)).normalize();
      let T = Y.clone().sub(N.clone().multiplyScalar(Y.dot(N)));
      if (T.lengthSq() < 1e-4) T = new THREE.Vector3(1, 0, 0);
      T.normalize();
      const X = new THREE.Vector3().crossVectors(T, N).normalize();
      const M = new THREE.Matrix4().makeBasis(X, T, N);
      M.setPosition(P);
      const s = rng.entre(0.9, 1.1);
      M.scale(new THREE.Vector3(s, s, s));
      pieces.push(placer(modeleGrand, M));
    }
  }
  return fusionner(pieces);
}

function geometrieBoulesGomphrena(rng, positions, tailles, t, detail) {
  const pieces = [];
  for (let k = 0; k < positions.length; k++) {
    const a = tailles[k];
    const g = bouleGomphrena(rng, a, a * 1.18, t, detail);
    pieces.push(placer(g, new THREE.Matrix4().compose(positions[k], new THREE.Quaternion().setFromAxisAngle(HAUT, rng() * 6.28), new THREE.Vector3(1, 1, 1))));
  }
  return fusionner(pieces);
}

// Tête de gomphrena : un petit bouquet de 4 boules (tailles variées) sur de courts pédoncules qui se rejoignent
// en un nœud vert, sous la tête, à (0, -0,75 R, 0) : c'est là que la tige doit arriver (`userData.noeud`).
export function construireTeteGomphrena(r, rng, c, R) {
  const groupe = new THREE.Group();
  const t = teintes(c.fleur);
  const detail = r.detail ?? 1;
  const positions = [new THREE.Vector3(0, 0.1 * R, 0), new THREE.Vector3(-0.58 * R, -0.12 * R, 0.1 * R), new THREE.Vector3(0.55 * R, -0.05 * R, -0.12 * R), new THREE.Vector3(0.05 * R, -0.5 * R, 0.52 * R)];
  const tailles = [0.44 * R, 0.34 * R, 0.37 * R, 0.3 * R];
  const geo = geometrieBoulesGomphrena(rng, positions, tailles, t, detail);
  const mat = materiauBaies(0.25, false);
  mat.side = THREE.DoubleSide;
  groupe.add(new THREE.Mesh(geo, mat));
  const noeud = new THREE.Vector3(0, -R * 0.75, 0);
  const pieds = [];
  for (const p of positions) {
    const c2 = new THREE.CatmullRomCurve3([noeud, p.clone().multiplyScalar(0.6).add(new THREE.Vector3(0, -R * 0.3, 0)), p.clone().add(new THREE.Vector3(0, -p.length() * 0.15, 0))]);
    pieds.push(tubeEffile(c2, R * 0.07, R * 0.05, 8, 4));
  }
  groupe.add(new THREE.Mesh(fusionner(pieds), materiauPeint('#4E6E36', '#6E8F4E', 0, false)));
  // Nœud vert (calice) : cache l'extrémité de la tige et l'attache des pédoncules.
  const vert = new THREE.Color('#5A7C3E');
  const calice = new THREE.Mesh(new THREE.SphereGeometry(R * 0.11, 10, 8), materiauPeint(vert, vert, 2, false));
  calice.position.copy(noeud);
  calice.scale.set(1, 0.85, 1);
  groupe.add(calice);
  groupe.userData.noeud = noeud.clone();
  groupe.userData.triangles = geo.index.count / 3 + 4 * 8 * 8 + 160;
  return groupe;
}

export function construireGomphrena(r, rng, decor, opts = {}) {
  const c = { fleur: opts.couleur || couleursEspece(r.ligne, 'gomphrena').fleur };
  const plante = new THREE.Group();
  const H = opts.hauteur ?? 1.2;
  const R = r.tailleGomphrena;
  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(rng.entre(0.0, 0.04), H * 0.35, 0),
    new THREE.Vector3(rng.entre(-0.03, 0.03), H * 0.7, rng.entre(-0.02, 0.02)),
    new THREE.Vector3(rng.entre(-0.03, 0.03), H, 0),
  ]);
  const matTige = materiauPeint('#4E6E36', decor.tige, 0, true);
  plante.add(new THREE.Mesh(tubeEffile(courbe, 0.014, 0.009, 40, 6, 3), matTige));
  // Feuilles par paires opposées, lancéolées.
  const matF = materiauPeint(decor.feuilleSombre, decor.feuille, 1, true);
  const paire = (P, L, W, lever = 0.65) => {
    for (const cote of [1, -1]) {
      const dir = new THREE.Vector3(cote, lever, rng.entre(-0.3, 0.3)).normalize();
      const m = new THREE.Mesh(geometrieFeuille(L, W, 0.3, 0.3, 8, 4), matF);
      m.position.copy(P);
      m.quaternion.setFromUnitVectors(HAUT, dir);
      plante.add(m);
    }
  };
  for (const f of [{ t: 0.18, L: 0.3, W: 0.045 }, { t: 0.36, L: 0.24, W: 0.04 }]) paire(courbe.getPointAt(f.t), f.L, f.W);

  // Trois têtes : une au sommet, deux sur des fourches de chaque côté. Chaque tige arrive exactement au nœud
  // sous la tête ; à chaque fourche, une petite paire de bractées cache la jonction.
  const tetes = [];
  const defs = [
    { depart: 1, decal: new THREE.Vector3(0, 0, 0), echelle: 1 },
    { depart: 0.72, decal: new THREE.Vector3(-0.2, 0.14, 0.05), echelle: 0.82 },
    { depart: 0.58, decal: new THREE.Vector3(0.2, 0.2, -0.04), echelle: 0.75 },
  ];
  for (const d of defs) {
    const N = courbe.getPointAt(d.depart);
    const Rh = R * d.echelle;
    const E = N.clone().add(d.decal);
    if (d.depart < 1) {
      // La fourche part de l'intérieur de la tige (pas d'extrémité visible), monte en arc jusqu'au nœud de la tête.
      const horiz = new THREE.Vector3(d.decal.x, 0, d.decal.z).normalize();
      const depart = N.clone().addScaledVector(horiz, -0.012);
      const mi = N.clone().addScaledVector(d.decal, 0.5).add(new THREE.Vector3(0, -0.015, 0));
      const brin = new THREE.CatmullRomCurve3([depart, N.clone().addScaledVector(horiz, 0.02), mi, E]);
      plante.add(new THREE.Mesh(tubeEffile(brin, 0.0085, 0.0055, 16, 5), matTige));
      paire(N.clone().addScaledVector(horiz, 0.015), 0.07, 0.018, 0.5);
    } else {
      paire(N.clone().add(new THREE.Vector3(0, -0.02, 0)), 0.08, 0.02, 0.45);
    }
    const t = construireTeteGomphrena(r, rng, c, Rh);
    t.position.copy(E).sub(t.userData.noeud);
    plante.add(t);
    tetes.push(t);
  }
  plante.userData = {
    tete: tetes[0],
    ombres: tetes.map((t, i) => ({ objet: t, rayon: R * [0.8, 0.65, 0.6][i] })),
    materiauxPetales: [],
    triangles: tetes.reduce((s, t) => s + t.userData.triangles, 0) + 60 * 12,
  };
  return plante;
}
