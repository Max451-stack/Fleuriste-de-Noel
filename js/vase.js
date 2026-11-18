// Générateur de vases : une courbe de profil tournée autour de l'axe (3 silhouettes, tirées de la maquette),
// un motif peint par le code dans un masque (canal rouge = motif, canal vert = bandes), recolorable par palette.
// Le matériau est celui du site (materiaux.js) : mêmes uniformes partagés, même lumière dorée.

import * as THREE from 'three';
import { materiauVase, materiauOmbreSol, U } from './materiaux.js';

// Profils de la maquette (scenes.py, PROFILES) : [u depuis le col (0) jusqu'au pied (1), rayon relatif à la hauteur].
export const SILHOUETTES = {
  // jarre et rond : un point de plus de chaque côté du ventre que dans la maquette, pour une panse bien ronde en 3D.
  jarre: { nom: 'jarre ronde', motif: 'bandes', profil: [[0, 0.19], [0.06, 0.19], [0.14, 0.30], [0.28, 0.47], [0.45, 0.56], [0.64, 0.54], [0.80, 0.46], [1.0, 0.30]] },
  potiche: { nom: 'potiche', motif: 'fleurs', profil: [[0, 0.15], [0.07, 0.15], [0.14, 0.19], [0.32, 0.44], [0.58, 0.42], [0.86, 0.30], [1.0, 0.25]] },
  rond: { nom: 'vase rond', motif: 'feuilles', profil: [[0, 0.24], [0.06, 0.24], [0.16, 0.38], [0.33, 0.57], [0.50, 0.62], [0.68, 0.58], [0.84, 0.50], [1.0, 0.33]] },
};

export const MOTIFS = {
  aucun: 'aucun',
  fleurs: 'rosaces et volutes',
  bandes: 'bandes et pois',
  feuilles: 'couronne de feuilles',
  treillis: 'treillis',
};

// Réglages de couleur d'un vase pour une ligne du cabinet (palettes.js).
export function reglagesVase(ligne, silhouette, VASES) {
  const v = VASES[ligne]?.[silhouette] || VASES.I.potiche;
  return { vaseCorps: v.corps, vaseMotifCouleur: v.motif, vaseAccent: v.accent };
}

// Catmull-Rom uniforme : échantillonne une polyligne de points [x, y].
function lisser(pts, pas) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < pas; k++) {
      const t = k / pas;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// ---------- Motifs : masque peint par le code ----------
// Une unité de dessin = la hauteur du vase. `poser` redresse l'échelle horizontale selon le rayon à cette
// hauteur, pour que les rosaces restent rondes sur le ventre comme sur le col.

function peindreMasque(motif, rayonA, rng) {
  const W = 1024;
  const H = 512;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const ROUGE = '#ff0000';
  const VERT = '#00ff00';
  const j = (a) => rng.entre(-a, a);
  const bande = (v0, v1, c) => {
    g.fillStyle = c;
    g.fillRect(0, (1 - v1) * H, W, (v1 - v0) * H);
  };
  const ligne = (v, ep, c) => bande(v - ep / 2, v + ep / 2, c);
  const poser = (u, v, dessiner) => {
    const s = W / (2 * Math.PI * Math.max(rayonA(v), 0.05));
    for (const dx of [-W, 0, W]) {
      g.save();
      g.translate(u * W + dx, (1 - v) * H);
      g.scale(s, H);
      dessiner();
      g.restore();
    }
  };
  const encre = (largeur, c) => {
    g.lineWidth = largeur;
    g.strokeStyle = c;
    g.fillStyle = c;
  };
  const rond = (x, y, r) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };

  // Bandes de couleur d'accent : bord du col et pied (communes à tous les motifs).
  bande(0, 0.045, VERT);
  bande(0.955, 1, VERT);

  if (motif === 'fleurs') {
    ligne(0.885, 0.012, ROUGE);
    ligne(0.085, 0.012, ROUGE);
    const n = 3;
    for (let k = 0; k < n; k++) {
      const u = 0.25 + k / n + j(0.008);
      poser(u, 0.5 + j(0.012), () => {
        const rot = j(0.3);
        encre(0.011, ROUGE);
        g.save();
        g.scale(1.3, 1.3);
        for (let p = 0; p < 6; p++) {
          const a = rot + (p * Math.PI) / 3;
          g.beginPath();
          g.ellipse(Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0.06, 0.035, a, 0, Math.PI * 2);
          g.stroke();
        }
        rond(0, 0, 0.03);
        g.restore();
        g.scale(0.85, 0.85);
        encre(0.015, ROUGE);
        for (const sg of [-1, 1]) {
          const x0 = sg * 0.21;
          g.beginPath();
          g.moveTo(x0, 0);
          g.bezierCurveTo(x0 + sg * 0.1, -0.12, x0 + sg * 0.22, -0.04, x0 + sg * 0.19, 0.06);
          g.stroke();
          g.beginPath();
          g.moveTo(x0, 0.04);
          g.bezierCurveTo(x0 + sg * 0.08, 0.17, x0 + sg * 0.19, 0.15, x0 + sg * 0.22, 0.23);
          g.stroke();
          rond(x0 + sg * 0.19, 0.06, 0.026);
        }
      });
      // Petite volute au col, entre deux rosaces.
      poser(u + 0.5 / n, 0.79, () => {
        encre(0.011, ROUGE);
        for (const sg of [-1, 1]) {
          g.beginPath();
          g.moveTo(sg * 0.04, 0);
          g.bezierCurveTo(sg * 0.13, -0.04, sg * 0.2, 0.06, sg * 0.25, 0.02);
          g.stroke();
        }
        rond(0, 0, 0.016);
      });
    }
  } else if (motif === 'bandes') {
    ligne(0.865, 0.016, ROUGE);
    ligne(0.825, 0.007, ROUGE);
    ligne(0.13, 0.016, ROUGE);
    ligne(0.17, 0.007, ROUGE);
    const n = 16;
    const rangs = [[0.66, 0, 0.024], [0.53, 0.5, 0.032], [0.4, 0, 0.024]];
    for (const [v, dec, rr] of rangs) {
      for (let k = 0; k < n; k++) {
        encre(0.01, ROUGE);
        poser((k + dec) / n + 0.25 + j(0.004), v + j(0.004), () => rond(0, 0, rr * (1 + j(0.1))));
      }
    }
  } else if (motif === 'feuilles') {
    const n = 9;
    const rangs = [{ v: 0.1, L: 0.42, w: 0.095, off: 0 }, { v: 0.5, L: 0.27, w: 0.065, off: 0.5 }];
    for (const { v, L, w, off } of rangs) {
      for (let k = 0; k < n; k++) {
        const tilt = (k % 2 ? 0.12 : -0.12) + j(0.08);
        poser((k + off) / n + 0.05 + j(0.008), v, () => {
          g.rotate(tilt);
          encre(0.006, ROUGE);
          g.beginPath();
          g.moveTo(0, 0);
          g.quadraticCurveTo(w, -L * 0.5, 0, -L);
          g.quadraticCurveTo(-w, -L * 0.5, 0, 0);
          g.fill();
          g.strokeStyle = VERT;
          g.lineWidth = 0.007;
          g.beginPath();
          g.moveTo(0, -0.03);
          g.lineTo(0, -L * 0.8);
          g.stroke();
        });
      }
    }
  } else if (motif === 'treillis') {
    const N = 14;
    ligne(0.2, 0.014, ROUGE);
    ligne(0.78, 0.014, ROUGE);
    encre(5, ROUGE);
    for (const dir of [1, -1]) {
      for (let k = 0; k < N; k++) {
        for (const dx of [-W, 0, W]) {
          g.beginPath();
          for (let s = 0; s <= 10; s++) {
            const t = s / 10;
            const u = k / N + dir * (t - 0.5) * 0.17;
            const v = 0.2 + t * 0.58;
            if (s === 0) g.moveTo(u * W + dx, (1 - v) * H);
            else g.lineTo(u * W + dx, (1 - v) * H);
          }
          g.stroke();
        }
      }
    }
    for (let k = 0; k < N; k++) {
      encre(0.01, ROUGE);
      poser((k + 0.5) / N, 0.49, () => rond(0, 0, 0.017));
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Place l'ombre portée du vase selon la direction de la lumière (uniforme partagé).
export function orienterOmbreVase(vase) {
  const { ombreSol, rayonMax: R, hauteur: h } = vase.userData;
  const dx = -U.uLumDir.value.x;
  const dz = -U.uLumDir.value.z;
  const horiz = Math.hypot(dx, dz) || 1e-4;
  const k = THREE.MathUtils.clamp(horiz / Math.max(U.uLumDir.value.y, 0.05), 0.2, 2.5);
  const longueur = 2.3 * R + 0.9 * h * k;
  ombreSol.rotation.y = Math.atan2(-dz, dx);
  ombreSol.scale.set(longueur * 1.3, R * 2.7, 1);
  const decalage = longueur / 2 - R * 0.85;
  ombreSol.position.set((dx / horiz) * decalage, 0.016, (dz / horiz) * decalage);
}

// ---------- Vase ----------
// Réglages lus : vase, vaseMotif, vaseHauteur, vaseLargeur (ventre), vaseCol, irregularite.
// Origine = centre du pied. uv.x = angle (0..1) ; uv.y = hauteur relative (0..1) sur la paroi,
// 1,5 sur la lèvre, 2 à 3 à l'intérieur (le shader s'en sert pour distinguer ces zones).

export function construireVase(r, rng) {
  const sil = SILHOUETTES[r.vase] || SILHOUETTES.potiche;
  const h = r.vaseHauteur;
  const lg = r.vaseLargeur;
  const col = r.vaseCol;
  const A = 72;
  const t = 0.03 * h; // épaisseur de la lèvre
  const facteur = (u) => lg * (1 + (col - 1) * (1 - THREE.MathUtils.smoothstep(u, 0, 0.4)));

  // Points de contrôle du pied vers le col.
  const ctrl = sil.profil.map(([u, w]) => [w * h * facteur(u), (1 - u) * h]).reverse();
  const rb = ctrl[0][0];
  const r0 = ctrl[ctrl.length - 1][0];
  ctrl[ctrl.length - 1][1] = h - t / 2;
  // Pied arrondi.
  const pied = [[rb - 0.028 * h, 0], [rb - 0.004 * h, 0.006 * h], [rb, 0.028 * h]];
  const courbe = lisser([...pied, ...ctrl.slice(1)], 6);

  // Rangées du profil : { r, y, uvy, pole? }
  const rows = [];
  rows.push({ r: 0, y: 0, uvy: 0, normale: [0, -1, 0] });
  rows.push({ r: rb * 0.4, y: 0, uvy: 0 });
  rows.push({ r: rb * 0.75, y: 0, uvy: 0 });
  for (const [x, y] of courbe) rows.push({ r: x, y, uvy: THREE.MathUtils.clamp(y / h, 0, 1), exterieur: true });
  const cy = h - t / 2;
  const cxr = r0 - t / 2;
  for (let k = 1; k <= 8; k++) {
    const a = (k / 8) * Math.PI;
    rows.push({ r: cxr + (t / 2) * Math.cos(a), y: cy + (t / 2) * Math.sin(a), uvy: 1.5, dedans: true });
  }
  const profondeur = 0.22 * h;
  for (const s of [0.12, 0.3, 0.55, 0.8, 1]) {
    rows.push({ r: (r0 - t) * (1 - 0.15 * s), y: cy - s * profondeur, uvy: 2 + s, dedans: true });
  }
  const rf = (r0 - t) * 0.85;
  const yf = cy - profondeur;
  rows.push({ r: rf * 0.5, y: yf, uvy: 3, dedans: true });
  rows.push({ r: 0, y: yf, uvy: 3, dedans: true, normale: [0, 1, 0] });

  // Rayon extérieur (relatif à h) à une hauteur relative v : sert à redresser les motifs.
  const ext = rows.filter((q) => q.exterieur);
  const rayonA = (v) => {
    const y = v * h;
    for (let i = 0; i < ext.length - 1; i++) {
      if (ext[i + 1].y >= y) {
        const k = (y - ext[i].y) / Math.max(ext[i + 1].y - ext[i].y, 1e-6);
        return (ext[i].r + (ext[i + 1].r - ext[i].r) * THREE.MathUtils.clamp(k, 0, 1)) / h;
      }
    }
    return ext[ext.length - 1].r / h;
  };

  // Irrégularité de tourneur : légère ondulation du rayon, plus douce au pied.
  const ph = Array.from({ length: 4 }, () => rng() * Math.PI * 2);
  const amp = 0.03 * r.irregularite;
  const ondule = (th, yr) =>
    Math.sin(3 * th + ph[0]) * 0.55 + Math.sin(5 * th + ph[1] + yr * 2) * 0.3 + Math.sin(2 * th + ph[2] + yr * 4) * 0.25;

  const nR = rows.length;
  const nC = A + 1;
  const pos = new Float32Array(nR * nC * 3);
  const nor = new Float32Array(nR * nC * 3);
  const uvs = new Float32Array(nR * nC * 2);
  for (let i = 0; i < nR; i++) {
    const q = rows[i];
    const yr = q.dedans ? 1 : THREE.MathUtils.clamp(q.y / h, 0, 1);
    const douceur = THREE.MathUtils.smoothstep(yr, 0.02, 0.25);
    for (let jj = 0; jj < nC; jj++) {
      const th = ((jj % A) / A) * Math.PI * 2;
      const rr = q.r * (1 + amp * ondule(th, yr) * douceur);
      const o = (i * nC + jj) * 3;
      pos[o] = Math.cos(th) * rr;
      pos[o + 1] = q.y;
      pos[o + 2] = Math.sin(th) * rr;
      uvs[(i * nC + jj) * 2] = jj / A;
      uvs[(i * nC + jj) * 2 + 1] = q.uvy;
    }
  }
  const P = (i, jj, k) => pos[(i * nC + (jj % A)) * 3 + k];
  for (let i = 0; i < nR; i++) {
    const i0 = Math.max(i - 1, 0);
    const i1 = Math.min(i + 1, nR - 1);
    for (let jj = 0; jj < nC; jj++) {
      const j0 = ((jj % A) - 1 + A) % A;
      const j1 = ((jj % A) + 1) % A;
      const ds = [0, 1, 2].map((k) => P(i1, jj, k) - P(i0, jj, k));
      const dt = [0, 1, 2].map((k) => P(i, j1, k) - P(i, j0, k));
      let n = [ds[1] * dt[2] - ds[2] * dt[1], ds[2] * dt[0] - ds[0] * dt[2], ds[0] * dt[1] - ds[1] * dt[0]];
      const l = Math.hypot(...n);
      if (l < 1e-9) n = rows[i].normale || [0, 1, 0];
      else n = n.map((x) => x / l);
      nor.set(n, (i * nC + jj) * 3);
    }
  }
  const idx = [];
  for (let i = 0; i < nR - 1; i++) {
    for (let jj = 0; jj < A; jj++) {
      const a = i * nC + jj;
      const b = a + 1;
      const c = (i + 1) * nC + jj;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(idx);

  const masque = peindreMasque(r.vaseMotif, rayonA, rng);
  const mat = materiauVase(masque);
  const maille = new THREE.Mesh(geo, mat);
  const groupe = new THREE.Group();
  groupe.add(maille);

  // Ombre portée douce sur la mousse (ellipse floue qui s'allonge à l'opposé de la lumière).
  const ombreSol = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), materiauOmbreSol());
  ombreSol.rotation.order = 'YXZ';
  ombreSol.rotation.x = -Math.PI / 2;
  groupe.add(ombreSol);

  // Sphères d'ombre douce (repère du vase) : ventre, col, bas de panse.
  let ventre = ext[0];
  for (const q of ext) if (q.r > ventre.r) ventre = q;
  const rayonAy = (y) => rayonA(y / h) * h;
  groupe.userData = {
    hauteur: h,
    rayonPied: rb,
    rayonCol: r0,
    rayonMax: ventre.r,
    triangles: idx.length / 3,
    materiau: mat,
    ombreSol,
    ombres: [
      { y: ventre.y, rayon: ventre.r * 0.9 },
      { y: h * 0.86, rayon: rayonAy(h * 0.86) * 1.1 },
      { y: h * 0.2, rayon: rayonAy(h * 0.2) * 0.95 },
    ],
  };
  return groupe;
}
