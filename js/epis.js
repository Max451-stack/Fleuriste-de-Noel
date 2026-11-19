// Famille E · Épis sur une courbe : une tige (arquée ou droite) qui porte des éléments répétés, de taille décroissante.
// La branche à bourgeons (js/branche.js) en est la première espèce ; voici l'eremurus (épi dense d'étoiles) et
// l'épi d'orchidée (petites orchidées alternées sur une tige arquée). Les éléments sont fusionnés : peu d'appels de dessin.

import * as THREE from 'three';
import { materiauPeint, materiauBaies } from './materiaux.js';
import { geometrieFeuille } from './dahlia.js';
import { tubeEffile, fusionner, placer, versDirection } from './plante.js';
import { couleursEspece, DECOR } from './palettes.js';

const ANGLE_OR = THREE.MathUtils.degToRad(137.508);
const HAUT = new THREE.Vector3(0, 1, 0);

function hsl(col) {
  const h = {};
  new THREE.Color(col).getHSL(h);
  return h;
}

function etoile6(rayon, centre, bord) {
  const n = 12;
  const pos = [0, 0.45 * rayon, 0];
  const teinte = [centre.r, centre.g, centre.b];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = i % 2 === 0 ? rayon : rayon * 0.38;
    pos.push(Math.cos(a) * rr, i % 2 === 0 ? -0.06 * rayon : 0.02 * rayon, Math.sin(a) * rr);
    teinte.push(bord.r, bord.g, bord.b);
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

function ico(rayon, centre, bord) {
  const g = new THREE.IcosahedronGeometry(rayon, 0);
  const n = g.attributes.position.count;
  const t = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const h = g.attributes.position.getY(i) / rayon;
    const c = bord.clone().lerp(centre, 0.5 - 0.5 * h);
    t.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('aTeinte', new THREE.BufferAttribute(t, 3));
  return g;
}

// ---------- Eremurus : un long épi dense, ouvert en bas, en boutons en haut ----------

export function construireEremurus(r, rng, decor, opts = {}) {
  const hex = opts.couleur || couleursEspece(r.ligne, 'eremurus').fleur;
  const plante = new THREE.Group();
  const detail = opts.detail ?? 1;
  const H = opts.hauteur ?? 1.7;
  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(rng.entre(0.01, 0.04), H * 0.35, rng.entre(-0.02, 0.02)),
    new THREE.Vector3(rng.entre(-0.05, -0.01), H * 0.7, rng.entre(-0.02, 0.03)),
    new THREE.Vector3(rng.entre(-0.1, -0.04), H, rng.entre(0, 0.05)),
  ]);
  plante.add(new THREE.Mesh(tubeEffile(courbe, 0.012, 0.007, 60, 6), materiauPeint('#4E6E36', decor.tige, 0, true)));

  // L'épi occupe le tiers supérieur de la tige.
  const uDeb = 0.52;
  const n = Math.max(40, Math.round(130 * detail));
  const cadres = courbe.computeFrenetFrames(240, false);
  const h = hsl(hex);
  const fleur = new THREE.Color(hex);
  const centre = new THREE.Color().setHSL(h.h, Math.min(1, h.s * 1.1), Math.min(0.9, h.l * 0.82));
  const bord = new THREE.Color().setHSL(h.h, Math.min(1, h.s * 1.05), Math.min(0.94, h.l * 1.08));
  const vert = new THREE.Color(DECOR.mousseClaire);
  const bouton = fleur.clone().lerp(vert, 0.72);
  const boutonCentre = bouton.clone().multiplyScalar(0.92);
  const modeleEtoile = etoile6(1, centre, bord);
  const modeleBouton = ico(1, boutonCentre, bouton.clone().lerp(bord, 0.3));
  const pieces = [];
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) / n; // 0 base de l'épi, 1 pointe
    const u = uDeb + (1 - uDeb) * s;
    const P = courbe.getPointAt(u);
    const idxF = Math.min(240, Math.round(u * 240));
    const N = cadres.normals[idxF];
    const B = cadres.binormals[idxF];
    const T = courbe.getTangentAt(u);
    const a = i * ANGLE_OR;
    const sortant = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)).normalize();
    const rayonEpi = 0.05 * (1 - 0.4 * s);
    const pos = P.clone().addScaledVector(sortant, rayonEpi);
    if (s < 0.7) {
      // Étoile ouverte, tournée vers l'extérieur et un peu vers le haut.
      const taille = 0.115 * (1 - 0.48 * s) * rng.entre(0.9, 1.1);
      const dir = sortant.clone().multiplyScalar(0.95).addScaledVector(T, 0.28).normalize();
      pieces.push(placer(modeleEtoile, new THREE.Matrix4().compose(pos, versDirection(dir), new THREE.Vector3(taille, taille, taille))));
    } else {
      // Bouton fermé : petit ovoïde, plus vert.
      const taille = 0.034 * (1.2 - 0.5 * s) * rng.entre(0.9, 1.15);
      const dir = sortant.clone().multiplyScalar(0.5).addScaledVector(T, 0.8).normalize();
      pieces.push(placer(modeleBouton, new THREE.Matrix4().compose(pos, versDirection(dir), new THREE.Vector3(taille * 0.85, taille * 1.5, taille * 0.85))));
    }
  }
  const mat = materiauBaies(0.1, false);
  mat.side = THREE.DoubleSide;
  plante.add(new THREE.Mesh(fusionner(pieces), mat));

  // Feuilles : de longs rubans au pied.
  const matF = materiauPeint(decor.feuilleSombre, decor.feuille, 1, true);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + rng.entre(-0.3, 0.3);
    const dir = new THREE.Vector3(Math.cos(a), 1.5, Math.sin(a)).normalize();
    const m = new THREE.Mesh(geometrieFeuille(0.55 - i * 0.06, 0.03, 0.2, 0.9, 12, 4), matF);
    m.position.set(0, 0.01, 0);
    m.quaternion.setFromUnitVectors(HAUT, dir);
    plante.add(m);
  }
  plante.userData = { tete: plante, ombres: [], materiauxPetales: [], triangles: n * 12 + 60 * 12 + 4 * 80 };
  return plante;
}

// ---------- Épi d'orchidée : petites orchidées alternées sur une tige arquée ----------

// Éventail elliptique dans le plan XY (face vers +Z) : centre sombre, bord clair.
function ovale(cx, cy, rx, ry, rot, z, centre, bord, n = 10) {
  const pos = [cx, cy, z];
  const teinte = [centre.r, centre.g, centre.b];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    pos.push(cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot), z);
    teinte.push(bord.r, bord.g, bord.b);
  }
  const idx = [];
  for (let i = 0; i < n; i++) idx.push(0, 1 + i, 1 + ((i + 1) % n));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((n + 1) * 2).fill(0), 2));
  g.setAttribute('aTeinte', new THREE.Float32BufferAttribute(teinte, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Une orchidée de taille 1 : 2 larges pétales latéraux, 3 sépales, un labelle plus foncé au centre.
function modeleOrchidee(hex) {
  const h = hsl(hex);
  const petale = new THREE.Color().setHSL(h.h, Math.min(1, h.s * 1.05), Math.min(0.93, h.l * 1.05));
  const base = new THREE.Color().setHSL(h.h, Math.min(1, h.s * 1.2), h.l * 0.78);
  const labelle = new THREE.Color().setHSL(h.h, Math.min(1, h.s * 1.35 + 0.05), h.l * 0.52);
  const labelleBord = new THREE.Color().setHSL(h.h, Math.min(1, h.s * 1.3), h.l * 0.7);
  const pieces = [
    ovale(0, 0.55, 0.3, 0.46, 0, -0.01, base, petale), // sépale du haut
    ovale(-0.3, -0.38, 0.2, 0.42, 0.65, -0.01, base, petale), // sépales du bas
    ovale(0.3, -0.38, 0.2, 0.42, -0.65, -0.01, base, petale),
    ovale(-0.52, 0.12, 0.5, 0.44, 0.15, 0.0, base, petale, 12), // grands pétales latéraux
    ovale(0.52, 0.12, 0.5, 0.44, -0.15, 0.0, base, petale, 12),
    ovale(0, -0.12, 0.2, 0.3, 0, 0.03, labelle, labelleBord), // labelle
  ];
  return fusionner(pieces);
}

export function construireEpiOrchidee(r, rng, decor, opts = {}) {
  const hex = opts.couleur || couleursEspece(r.ligne, 'orchidee').fleur;
  const plante = new THREE.Group();
  const H = opts.hauteur ?? 1.3;
  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(0.03, H * 0.4, 0),
    new THREE.Vector3(0.14, H * 0.8, 0.02),
    new THREE.Vector3(0.38, H * 1.02, 0.03),
    new THREE.Vector3(0.66, H * 1.0, 0.0),
  ]);
  plante.add(new THREE.Mesh(tubeEffile(courbe, 0.011, 0.005, 60, 6), materiauPeint('#4E6E36', decor.tige, 0, true)));

  const nb = opts.detail != null && opts.detail < 0.9 ? 7 : 9;
  const modele = modeleOrchidee(hex);
  const pieces = [];
  const pedicelles = [];
  let cote = 1;
  for (let i = 0; i < nb; i++) {
    const s = i / (nb - 1); // 0 = la plus grande, en bas ; 1 = la plus petite, vers la pointe
    const u = 0.42 + 0.52 * s;
    const P = courbe.getPointAt(u);
    const T = courbe.getTangentAt(u);
    const taille = 0.1 * (1 - 0.55 * s) * rng.entre(0.94, 1.06);
    // La fleur est portée sur un court pédicelle, du côté alterné ; elle regarde vers nous et vers l'extérieur.
    const cotes = new THREE.Vector3(cote * 0.6, 0.15, 0.55).normalize();
    const pos = P.clone().addScaledVector(cotes, 0.05 + 0.03 * (1 - s)).add(new THREE.Vector3(0, -0.01, 0));
    const face = new THREE.Vector3(cote * 0.28, 0.2, 1).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), face);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rng.entre(-0.35, 0.35) + T.x * 0.2));
    pieces.push(placer(modele, new THREE.Matrix4().compose(pos, q, new THREE.Vector3(taille, taille, taille))));
    pedicelles.push(tubeEffile(new THREE.CatmullRomCurve3([P, P.clone().lerp(pos, 0.5), pos]), 0.0038, 0.0028, 4, 4));
    cote = -cote;
  }
  // Boutons à la pointe.
  const bouton = new THREE.Color(hex).lerp(new THREE.Color(DECOR.mousseClaire), 0.5);
  const geoB = ico(1, bouton.clone().multiplyScalar(0.8), bouton);
  const boutons = [];
  for (let i = 0; i < 3; i++) {
    const u = 0.95 + i * 0.016;
    const P = courbe.getPointAt(Math.min(u, 1)).add(new THREE.Vector3(rng.entre(-0.01, 0.01), rng.entre(0.0, 0.02), rng.entre(0.0, 0.02)));
    const s = 0.016 * (1 - 0.25 * i);
    boutons.push(placer(geoB, new THREE.Matrix4().compose(P, new THREE.Quaternion(), new THREE.Vector3(s, s * 1.3, s))));
  }
  const matFleurs = materiauBaies(0.2, false);
  matFleurs.side = THREE.DoubleSide;
  plante.add(new THREE.Mesh(fusionner(pieces), matFleurs));
  plante.add(new THREE.Mesh(fusionner(pedicelles), materiauPeint('#4E6E36', decor.tige, 0, false)));
  const matB = materiauBaies(0.1, false);
  plante.add(new THREE.Mesh(fusionner(boutons), matB));

  // Deux grandes feuilles charnues au pied.
  const matF = materiauPeint(decor.feuilleSombre, decor.feuille, 1, true);
  for (let i = 0; i < 2; i++) {
    const a = 0.6 + i * 2.9;
    const dir = new THREE.Vector3(Math.cos(a), 1.1, Math.sin(a)).normalize();
    const m = new THREE.Mesh(geometrieFeuille(0.42, 0.075, 0.3, 0.7, 10, 4), matF);
    m.quaternion.setFromUnitVectors(HAUT, dir);
    plante.add(m);
  }
  plante.userData = { tete: plante, ombres: [], materiauxPetales: [], triangles: nb * 6 * 11 + nb * 16 + 2 * 80 + 60 * 12 };
  return plante;
}
