// Famille F · Pendants : des éléments suspendus à une tige qui retombe.
// La fritillaire (js/fritillaire.js) en est la première espèce ; voici le fuchsia (clochettes à deux tons) et
// l'amarante queue-de-renard (cordons épais de minuscules boules). Pièces fusionnées : peu d'appels de dessin.

import * as THREE from 'three';
import { materiauPeint, materiauBaies } from './materiaux.js';
import { geometrieFeuille } from './dahlia.js';
import { tubeEffile, fusionner, placer, versDirection, colorier, revolution } from './plante.js';
import { couleursEspece } from './palettes.js';

const HAUT = new THREE.Vector3(0, 1, 0);
const BAS = new THREE.Vector3(0, -1, 0);
const AXE_X = new THREE.Vector3(1, 0, 0);

function nuance(hex, fl = 1, fs = 1) {
  const c = new THREE.Color(hex);
  const h = {};
  c.getHSL(h);
  return new THREE.Color().setHSL(h.h, Math.min(1, h.s * fs), Math.min(0.95, h.l * fl));
}

// ---------- Fuchsia : clochettes pendantes à deux tons ----------

// Une fleur de longueur 1 qui pend vers -Y : tube, 4 sépales qui s'écartent, « jupe » plissée, étamines qui dépassent.
function fleurFuchsia(sepale, jupe, detail) {
  const pieces = [];
  const teinte = (g, c) => colorier(g, 'aTeinte', [c.r, c.g, c.b]);
  const cSep = nuance(sepale, 1.0, 1.05);
  const cSepSombre = nuance(sepale, 0.78, 1.1);
  const cJupe = nuance(jupe, 0.88, 1.35);
  // Tube (ovaire) en haut.
  const tube = new THREE.CylinderGeometry(0.035, 0.05, 0.2, 6, 1, true);
  pieces.push(teinte(placer(tube, new THREE.Matrix4().makeTranslation(0, -0.1, 0)), cSepSombre));
  // Quatre sépales longs, pointus, qui partent vers le bas et l'extérieur puis se redressent.
  const modeleSepale = teinte(geometrieFeuille(0.52, 0.075, 0.25, 0.55, 6, 3), cSep);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const dir = new THREE.Vector3(Math.cos(a) * 0.75, -0.62, Math.sin(a) * 0.75).normalize();
    pieces.push(placer(modeleSepale, new THREE.Matrix4().compose(new THREE.Vector3(0, -0.19, 0), versDirection(dir), new THREE.Vector3(1, 1, 1))));
  }
  // Jupe : cloche évasée au bord ondulé, plus foncée.
  const rows = [];
  const nr = detail < 0.9 ? 5 : 7;
  for (let i = nr; i >= 0; i--) {
    const s = i / nr;
    rows.push({ r: 0.03 + 0.19 * Math.pow(s, 1.25), y: -0.17 - 0.4 * s, v: s });
  }
  rows[rows.length - 1] = { r: 0, y: -0.17, v: 0, normale: [0, 1, 0] };
  const jupeGeo = revolution(rows, detail < 0.9 ? 10 : 14, (th, q) => 1 + 0.12 * Math.cos(4 * th) * q.v);
  pieces.push(teinte(jupeGeo, cJupe));
  // Étamines : quelques fils fins qui dépassent sous la jupe, terminés par une petite tête sombre.
  const nb = detail < 0.9 ? 3 : 4;
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2;
    const p0 = new THREE.Vector3(0, -0.22, 0);
    const p1 = new THREE.Vector3(Math.cos(a) * 0.03, -0.55, Math.sin(a) * 0.03);
    const p2 = new THREE.Vector3(Math.cos(a) * 0.06, -0.8 - 0.05 * (i % 2), Math.sin(a) * 0.06);
    pieces.push(teinte(tubeEffile(new THREE.CatmullRomCurve3([p0, p1, p2]), 0.007, 0.005, 4, 3), cSepSombre));
    pieces.push(teinte(placer(new THREE.IcosahedronGeometry(0.014, 0), new THREE.Matrix4().makeTranslation(p2.x, p2.y, p2.z)), nuance('#7A0E16', 1, 1)));
  }
  return fusionner(pieces);
}

export function construireFuchsia(r, rng, decor, opts = {}) {
  const palette = couleursEspece(r.ligne, 'fuchsia');
  const sepale = opts.couleur || palette.sepale;
  const jupe = opts.couleur ? nuance(opts.couleur, 0.62, 1.25).getStyle() : palette.jupe;
  const plante = new THREE.Group();
  const H = opts.hauteur ?? 1.15;
  const detail = opts.detail ?? 1;
  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(0.02, H * 0.4, 0),
    new THREE.Vector3(0.12, H * 0.8, 0.02),
    new THREE.Vector3(0.34, H * 0.98, 0.04),
    new THREE.Vector3(0.6, H * 0.9, 0.02),
    new THREE.Vector3(0.74, H * 0.7, 0.05),
  ]);
  const bois = [tubeEffile(courbe, 0.011, 0.005, 60, 5)];
  const modele = fleurFuchsia(sepale, jupe, detail);
  const fleurs = [];
  const nb = Math.max(5, Math.round(9 * (0.6 + 0.4 * detail)));
  const feuilles = [];
  const matFeuille = materiauPeint(decor.feuilleSombre, decor.feuille, 1, false);
  for (let i = 0; i < nb; i++) {
    const s = i / (nb - 1);
    const u = 0.4 + 0.58 * s;
    const P = courbe.getPointAt(u);
    const taille = 0.23 * (1 - 0.42 * s) * rng.entre(0.92, 1.08);
    // Pédicelle : la fleur pend sous la tige, un peu décalée.
    const bout = P.clone().add(new THREE.Vector3(rng.entre(-0.03, 0.03), -0.05 * (1 - 0.3 * s), rng.entre(-0.04, 0.05)));
    bois.push(tubeEffile(new THREE.CatmullRomCurve3([P, P.clone().lerp(bout, 0.5).add(new THREE.Vector3(0, 0.012, 0)), bout]), 0.0035, 0.0028, 6, 4));
    const q = new THREE.Quaternion().setFromAxisAngle(HAUT, rng() * 6.28);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(AXE_X, rng.entre(-0.18, 0.18)));
    fleurs.push(placer(modele, new THREE.Matrix4().compose(bout, q, new THREE.Vector3(taille, taille, taille))));
    // Petites feuilles ovales en alternance le long de la tige.
    if (i % 2 === 0) {
      const dir = new THREE.Vector3(i % 4 === 0 ? 1 : -1, 0.45, rng.entre(-0.4, 0.4)).normalize();
      feuilles.push(placer(geometrieFeuille(0.11 * (1 - 0.3 * s), 0.05 * (1 - 0.3 * s), 0.3, 0.3, 6, 3), new THREE.Matrix4().compose(P, versDirection(dir), new THREE.Vector3(1, 1, 1))));
    }
  }
  // Boutons à la pointe : gouttes serrées.
  const cBouton = nuance(sepale, 0.9, 1.1);
  for (let i = 0; i < 2; i++) {
    const P = courbe.getPointAt(0.99 - i * 0.012).add(new THREE.Vector3(0, -0.03, 0.02 * i));
    const g = colorier(placer(new THREE.IcosahedronGeometry(1, 0), new THREE.Matrix4().compose(P, new THREE.Quaternion(), new THREE.Vector3(0.016, 0.026, 0.016))), 'aTeinte', [cBouton.r, cBouton.g, cBouton.b]);
    fleurs.push(g);
  }
  const mat = materiauBaies(0.3, false);
  mat.side = THREE.DoubleSide;
  const meshFleurs = new THREE.Mesh(fusionner(fleurs), mat);
  const meshBois = new THREE.Mesh(fusionner(bois), materiauPeint('#4E6E36', decor.tige, 0, false));
  plante.add(meshBois, meshFleurs);
  if (feuilles.length) plante.add(new THREE.Mesh(fusionner(feuilles), materiauPeint(decor.feuilleSombre, decor.feuille, 1, false)));
  plante.userData = { tete: plante, ombres: [], materiauxPetales: [], triangles: (meshFleurs.geometry.index.count + meshBois.geometry.index.count) / 3 + 600 };
  return plante;
}

// ---------- Amarante queue-de-renard : des cordons de velours qui pendent ----------

// Cordon pendant, fait de petites boules serrées en spirale autour d'un axe ; s'effile vers le bas.
function cordon(courbe, rng, hex, n, detail) {
  const pieces = [];
  const c = new THREE.Color(hex);
  const sombre = nuance(hex, 0.78, 1.15);
  const clair = nuance(hex, 1.1, 1.0);
  const boule = new THREE.IcosahedronGeometry(1, detail < 0.9 ? 0 : 1);
  const cadres = courbe.computeFrenetFrames(80, false);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const P = courbe.getPointAt(u);
    const idx = Math.min(80, Math.round(u * 80));
    const a = i * 2.4 + rng.entre(-0.2, 0.2);
    const R = 0.042 * (1 - 0.7 * Math.pow(u, 1.3)) * (0.35 + 0.65 * Math.min(1, u * 6));
    const pos = P.clone().addScaledVector(cadres.normals[idx], Math.cos(a) * R).addScaledVector(cadres.binormals[idx], Math.sin(a) * R);
    const rayon = 0.021 * (1 - 0.45 * u) * rng.entre(0.9, 1.1);
    const col = sombre.clone().lerp(clair, 0.35 + 0.65 * (Math.cos(a) * 0.5 + 0.5) * (0.4 + 0.6 * u));
    pieces.push(colorier(placer(boule, new THREE.Matrix4().compose(pos, new THREE.Quaternion(), new THREE.Vector3(rayon, rayon, rayon))), 'aTeinte', [col.r, col.g, col.b]));
  }
  // Âme du cordon : un petit tube de même teinte, pour boucher les creux.
  pieces.push(colorier(tubeEffile(courbe, 0.026, 0.006, 24, 5), 'aTeinte', [sombre.r, sombre.g, sombre.b]));
  return pieces;
}

export function construireAmarante(r, rng, decor, opts = {}) {
  const hex = opts.couleur || couleursEspece(r.ligne, 'amarante').fleur;
  const plante = new THREE.Group();
  const H = opts.hauteur ?? 1.25;
  const detail = opts.detail ?? 1;
  const principale = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(0.02, H * 0.4, 0),
    new THREE.Vector3(0.08, H * 0.78, 0.02),
    new THREE.Vector3(0.22, H * 0.98, 0.04),
    new THREE.Vector3(0.4, H * 0.96, 0.03),
  ]);
  const bois = [tubeEffile(principale, 0.016, 0.008, 50, 6)];
  const boules = [];
  // Trois cordons : un grand à la pointe qui retombe, deux plus courts sur des branches latérales.
  const cordons = [
    { depart: principale.getPointAt(1), longueur: 0.62, deriv: new THREE.Vector3(0.22, -0.2, 0.04), n: 75 },
    { depart: principale.getPointAt(0.78), longueur: 0.4, deriv: new THREE.Vector3(-0.18, 0.04, 0.06), n: 50 },
    { depart: principale.getPointAt(0.6), longueur: 0.3, deriv: new THREE.Vector3(0.2, 0.0, -0.05), n: 36 },
  ];
  for (const c of cordons) {
    const attache = c.depart;
    const coude = attache.clone().add(c.deriv.clone().multiplyScalar(0.55));
    const debut = attache.clone().add(c.deriv);
    // La branche porte le cordon, qui descend ensuite le long d'une courbe douce.
    const branche = new THREE.CatmullRomCurve3([attache, coude, debut]);
    bois.push(tubeEffile(branche, 0.007, 0.0055, 12, 4));
    const bas = debut.clone().add(new THREE.Vector3(c.deriv.x * 0.25, -c.longueur, c.deriv.z * 0.2));
    const pendu = new THREE.CatmullRomCurve3([debut, debut.clone().lerp(bas, 0.4).add(new THREE.Vector3(0.015, 0, 0)), bas]);
    boules.push(...cordon(pendu, rng, hex, Math.max(20, Math.round(c.n * (0.55 + 0.45 * detail))), detail));
  }
  // Grandes feuilles ovales, alternées sur la tige.
  const feuilles = [];
  for (let i = 0; i < 5; i++) {
    const u = 0.1 + i * 0.13;
    const P = principale.getPointAt(u);
    const dir = new THREE.Vector3(i % 2 ? 1 : -1, 0.5, rng.entre(-0.4, 0.4)).normalize();
    const L = 0.3 - i * 0.03;
    feuilles.push(placer(geometrieFeuille(L, L * 0.34, 0.3, 0.45, 8, 4), new THREE.Matrix4().compose(P, versDirection(dir), new THREE.Vector3(1, 1, 1))));
  }
  const mat = materiauBaies(0.12, false);
  const meshBoules = new THREE.Mesh(fusionner(boules), mat);
  const meshBois = new THREE.Mesh(fusionner(bois), materiauPeint('#4E6E36', decor.tige, 0, false));
  const meshFeuilles = new THREE.Mesh(fusionner(feuilles), materiauPeint(decor.feuilleSombre, decor.feuille, 1, true));
  plante.add(meshBois, meshBoules, meshFeuilles);
  plante.userData = {
    tete: plante,
    ombres: [],
    materiauxPetales: [],
    triangles: (meshBoules.geometry.index.count + meshBois.geometry.index.count + meshFeuilles.geometry.index.count) / 3,
  };
  return plante;
}
