// Remplissage : petites fleurs et feuillage tirés de la palette de la ligne, pour donner la richesse des bouquets.
// Allium (globe d'étoiles), craspedia (boule de têtes minuscules), petites grappes, feuillage de rameaux.
// Toutes les pièces d'une plante sont fusionnées : peu d'appels de dessin, peu de triangles.

import * as THREE from 'three';
import { materiauPeint, materiauBaies } from './materiaux.js';
import { geometrieFeuille } from './dahlia.js';
import { tubeEffile, fusionner, placer, colorier, versDirection } from './plante.js';
import { couleursEspece } from './palettes.js';

const ANGLE_OR = THREE.MathUtils.degToRad(137.508);
const HAUT = new THREE.Vector3(0, 1, 0);

// Petite étoile à `branches` pointes, légèrement bombée au centre (normales vers +Y).
function etoile(rayon, relief, branches, centre, bord) {
  // Anneau à 2 x branches sommets : pointes longues et creux courts, pour une vraie étoile.
  const n = branches * 2;
  const pos = [0, relief * rayon, 0];
  const teinte = [centre.r, centre.g, centre.b];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = i % 2 === 0 ? rayon : rayon * 0.4;
    pos.push(Math.cos(a) * rr, i % 2 === 0 ? -0.04 * rayon : 0.02 * rayon, Math.sin(a) * rr);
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

// Globe de petites étoiles autour de l'origine (pôle vers +Y).
function globe(rng, R, n, tailleEtoile, centre, bord, phiMax = 150) {
  const cosMax = Math.cos(THREE.MathUtils.degToRad(phiMax));
  const modele = etoile(1, 0.5, 6, centre, bord);
  const pieces = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const cosPhi = 1 - t * (1 - cosMax);
    const phi = Math.acos(cosPhi);
    const a = i * ANGLE_OR;
    const dir = new THREE.Vector3(Math.sin(phi) * Math.cos(a), cosPhi, Math.sin(phi) * Math.sin(a));
    const s = tailleEtoile * rng.entre(0.85, 1.15);
    const q = versDirection(dir).multiply(new THREE.Quaternion().setFromAxisAngle(HAUT, rng() * Math.PI));
    pieces.push(placer(modele, new THREE.Matrix4().compose(dir.clone().multiplyScalar(R), q, new THREE.Vector3(s, s, s))));
  }
  return fusionner(pieces);
}

function tigeFine(courbe, decor, r0, r1) {
  return new THREE.Mesh(tubeEffile(courbe, r0, r1, 40, 6), materiauPeint('#4E6E36', decor.tige, 0, true));
}

function feuillesBasales(plante, rng, decor, specs) {
  const mat = materiauPeint(decor.feuilleSombre, decor.feuille, 1, true);
  for (const f of specs) {
    const dir = new THREE.Vector3(Math.cos(f.az), f.lever, Math.sin(f.az)).normalize();
    const m = new THREE.Mesh(geometrieFeuille(f.L, f.W, 0.3, f.retombee, 12, 4), mat);
    m.position.set(0, f.y ?? 0, 0);
    m.quaternion.setFromUnitVectors(HAUT, dir);
    m.rotateY(rng.entre(-0.4, 0.4));
    plante.add(m);
  }
}

// ---------- Allium : grand globe d'étoiles lilas sur une tige nue ----------

export function construireAllium(r, rng, decor, opts = {}) {
  const c = { ...couleursEspece(r.ligne, 'allium') };
  if (opts.couleur) c.fleur = opts.couleur;
  const plante = new THREE.Group();
  const R = r.tailleAllium;
  const H = opts.hauteur ?? 1.4;
  const sommet = new THREE.Vector3(rng.entre(-0.06, 0.0), H, rng.entre(0, 0.05));
  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(0.03, H * 0.4, 0.0),
    new THREE.Vector3(sommet.x * 0.6, H * 0.8, sommet.z * 0.6),
    sommet.clone().add(new THREE.Vector3(0, -R * 0.95, 0)),
  ]);
  plante.add(tigeFine(courbe, decor, 0.017, 0.012));
  feuillesBasales(plante, rng, decor, [
    { az: 0.4, lever: 1.1, L: 0.7, W: 0.035, retombee: 0.9 },
    { az: 3.4, lever: 1.3, L: 0.6, W: 0.03, retombee: 0.8 },
  ]);

  const fleur = new THREE.Color(c.fleur);
  const hsl = {};
  fleur.getHSL(hsl);
  const bord = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.3), Math.min(0.85, hsl.l * 1.04));
  const centre = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.2), hsl.l * 0.62);
  const tete = new THREE.Group();
  tete.position.copy(sommet);
  const sombre = centre.clone().multiplyScalar(0.8);
  tete.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.9, 18, 12), materiauPeint(sombre, sombre, 2, false)));
  const etoiles = new THREE.Mesh(globe(rng, R, Math.round(r.alliumFleurs * (opts.detail ?? 1)), R * 0.23, centre, bord), materiauBaies(0.08, false));
  etoiles.material.side = THREE.DoubleSide;
  tete.add(etoiles);
  plante.add(tete);

  plante.userData = { tete, ombres: [{ objet: tete, rayon: R * 0.95 }], materiauxPetales: [], triangles: 18 * 12 * 2 + r.alliumFleurs * 6 + 40 * 6 * 2 };
  return plante;
}

// ---------- Craspedia : boule crème de têtes minuscules sur une tige droite ----------

export function construireCraspedia(r, rng, decor, opts = {}) {
  const c = { ...couleursEspece(r.ligne, 'craspedia') };
  if (opts.couleur) c.boule = opts.couleur;
  const plante = new THREE.Group();
  const R = r.tailleCraspedia;
  const H = opts.hauteur ?? 1.25;
  const sommet = new THREE.Vector3(rng.entre(0.0, 0.06), H, rng.entre(-0.03, 0.03));
  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(0.02, H * 0.4, 0.0),
    new THREE.Vector3(sommet.x * 0.7, H * 0.8, sommet.z * 0.5),
    sommet.clone().add(new THREE.Vector3(0, -R * 0.9, 0)),
  ]);
  plante.add(tigeFine(courbe, decor, 0.0125, 0.009));
  feuillesBasales(plante, rng, decor, [
    { az: 0.2, lever: 0.9, L: 0.34, W: 0.025, retombee: 0.5, y: 0.04 },
    { az: 2.6, lever: 1.0, L: 0.3, W: 0.022, retombee: 0.5, y: 0.06 },
    { az: 4.5, lever: 1.1, L: 0.26, W: 0.02, retombee: 0.4, y: 0.1 },
  ]);

  const boule = new THREE.Color(c.boule);
  const hsl = {};
  boule.getHSL(hsl);
  const centre = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.2 + 0.05), hsl.l * 0.78);
  const tete = new THREE.Group();
  tete.position.copy(sommet);
  const fond = centre.clone().multiplyScalar(0.8);
  tete.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.93, 18, 12), materiauPeint(fond, fond, 2, false)));
  const tetes = new THREE.Mesh(globe(rng, R, Math.round(r.craspediaTetes * (opts.detail ?? 1)), R * 0.1, centre, boule, 160), materiauBaies(0.05, false));
  tetes.material.side = THREE.DoubleSide;
  tete.add(tetes);
  plante.add(tete);

  plante.userData = { tete, ombres: [{ objet: tete, rayon: R * 0.95 }], materiauxPetales: [], triangles: 18 * 12 * 2 + r.craspediaTetes * 6 };
  return plante;
}

// ---------- Petites grappes : une tige ramifiée qui porte de minuscules fleurs ----------

export function construireGrappe(r, rng, decor, opts = {}) {
  const c = { ...couleursEspece(r.ligne, 'grappe') };
  if (opts.couleur) {
    const h = {};
    new THREE.Color(opts.couleur).getHSL(h);
    c.fleur = opts.couleur;
    c.bouton = new THREE.Color().setHSL(h.h, Math.min(1, h.s * 1.15), h.l * 0.85).getStyle();
  }
  const plante = new THREE.Group();
  const H = opts.hauteur ?? 1.25;
  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(0.04, H * 0.35, 0.0),
    new THREE.Vector3(0.12, H * 0.7, 0.03),
    new THREE.Vector3(0.22, H, 0.02),
  ]);
  const bois = [tubeEffile(courbe, 0.011, 0.005, 40, 5)];
  const fleurs = [];
  const fleur = new THREE.Color(c.fleur);
  const bouton = new THREE.Color(c.bouton);
  const boule = new THREE.IcosahedronGeometry(1, (opts.detail ?? 1) < 0.9 ? 0 : 1);
  const tete = (P, taille, mixBouton) => {
    const col = fleur.clone().lerp(bouton, mixBouton);
    const hsl = {};
    col.getHSL(hsl);
    col.setHSL(hsl.h, Math.min(1, hsl.s * 1.15), hsl.l * 0.94);
    const g = placer(boule, new THREE.Matrix4().compose(P, new THREE.Quaternion(), new THREE.Vector3(taille, taille * 0.9, taille)));
    colorier(g, 'aTeinte', [col.r, col.g, col.b]);
    fleurs.push(g);
  };
  // Rameaux alternés dans le tiers supérieur ; chacun porte 4 à 7 petites fleurs.
  let cote = 1;
  for (let t = 0.4; t < 1.0; t += 0.062) {
    const P = courbe.getPointAt(t);
    const T = courbe.getTangentAt(t);
    const dir = T.clone().add(new THREE.Vector3(cote * 0.9, 0.0, rng.entre(-0.4, 0.4))).normalize();
    const long = (0.34 - 0.2 * (t - 0.42)) * rng.entre(0.8, 1.15);
    const bout = P.clone().addScaledVector(dir, long).add(new THREE.Vector3(0, long * 0.25, 0));
    const brin = new THREE.CatmullRomCurve3([P, P.clone().lerp(bout, 0.5).add(new THREE.Vector3(0, long * 0.1, 0)), bout]);
    bois.push(tubeEffile(brin, 0.0045, 0.0022, 10, 4));
    const n = 4 + Math.floor(rng() * 4);
    for (let k = 0; k < n; k++) {
      const u = 0.35 + 0.65 * (k / (n - 1 || 1));
      const Q = brin.getPointAt(u).add(new THREE.Vector3(rng.entre(-0.02, 0.02), rng.entre(-0.015, 0.025), rng.entre(-0.02, 0.02)));
      tete(Q, 0.03 * rng.entre(0.8, 1.2) * (1.1 - 0.35 * u), u > 0.8 ? 0.9 : rng.entre(0, 0.35));
    }
    cote = -cote;
  }
  tete(courbe.getPointAt(1), 0.032, 0.8);
  tete(courbe.getPointAt(0.97).add(new THREE.Vector3(0.02, 0.01, 0)), 0.018, 0.3);

  const meshBois = new THREE.Mesh(fusionner(bois), materiauPeint('#6E8F4E', decor.tige, 0, false));
  const meshFleurs = new THREE.Mesh(fusionner(fleurs), materiauBaies(0.15, false));
  plante.add(meshBois, meshFleurs);
  plante.userData = { tete: plante, ombres: [], materiauxPetales: [], triangles: (meshBois.geometry.index.count + meshFleurs.geometry.index.count) / 3 };
  return plante;
}

// ---------- Feuillage : un rameau de feuilles rondes en paires opposées ----------

export function construireFeuillage(r, rng, decor, opts = {}) {
  const c = { ...couleursEspece(r.ligne, 'feuillage') };
  if (opts.couleur) c.feuille = opts.couleur;
  const plante = new THREE.Group();
  const H = opts.hauteur ?? 1.35;
  const courbe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(-0.04, H * 0.35, 0.0),
    new THREE.Vector3(-0.18, H * 0.7, 0.03),
    new THREE.Vector3(-0.38, H * 0.96, 0.0),
  ]);
  const bois = [tubeEffile(courbe, 0.012, 0.004, 40, 5)];
  const feuilles = [];
  const sage = new THREE.Color(c.feuille);
  for (let t = 0.2; t < 0.98; t += 0.075) {
    const P = courbe.getPointAt(t);
    const T = courbe.getTangentAt(t);
    const perp = new THREE.Vector3().crossVectors(T, new THREE.Vector3(0, 0, 1)).normalize();
    const taille = (1.05 - 0.55 * t) * rng.entre(0.85, 1.12);
    for (const cote of [1, -1]) {
      const dir = T.clone().multiplyScalar(0.5).addScaledVector(perp, cote).add(new THREE.Vector3(0, 0.05, rng.entre(-0.3, 0.3))).normalize();
      const geo = geometrieFeuille(0.25 * taille, 0.1 * taille, 0.35, 0.4, 8, 4);
      const q = versDirection(dir).multiply(new THREE.Quaternion().setFromAxisAngle(HAUT, rng.entre(-0.5, 0.5)));
      feuilles.push(placer(geo, new THREE.Matrix4().compose(P, q, new THREE.Vector3(1, 1, 1))));
    }
  }
  // Feuille terminale.
  feuilles.push(placer(geometrieFeuille(0.14, 0.06, 0.3, 0.3, 8, 4), new THREE.Matrix4().compose(courbe.getPointAt(1), versDirection(courbe.getTangentAt(1)), new THREE.Vector3(1, 1, 1))));

  const meshBois = new THREE.Mesh(fusionner(bois), materiauPeint(decor.bois, decor.boisClair, 0, false));
  const matF = materiauPeint(sage.clone().multiplyScalar(0.62), sage.clone().multiplyScalar(1.08), 1, false);
  const meshF = new THREE.Mesh(fusionner(feuilles), matF);
  plante.add(meshBois, meshF);
  plante.userData = { tete: plante, ombres: [], materiauxPetales: [], triangles: (meshBois.geometry.index.count + meshF.geometry.index.count) / 3 };
  return plante;
}
