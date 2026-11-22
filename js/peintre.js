// L'atelier du peintre (semaine 3) : un peintre impressionniste pose des touches à partir d'un MODÈLE (le bouquet 3D vu
// par la caméra : couleur propre, lumière, normales, pièces), avec ses propres règles. Ce n'est pas un filtre.
//   1. lumière de plein air : soleil chaud bas à gauche, ciel froid ; ombres bleues et violettes, jamais de noir ;
//   2. couleur divisée : une palette de 14 tubes, des couleurs voisines posées côte à côte ;
//   3. bords perdus : le mur d'atelier et la nappe sont peints comme le bouquet, avec les mêmes touches ;
//   4. touches qui suivent la forme ; plus grosses au fond, fines sur les fleurs (5 couches) ;
//   5. la toile se voit (trame, empâtement léger).
// Portage de references/peintre/peindre.py (21 novembre) : même motif, même fond, mêmes 5 couches.
//
// Deux choses changent par rapport au script, sans changer le résultat à l'œil :
//   - le hasard d'une touche dépend de sa place et de la graine, pas du rang de la touche : le mur ne bouge pas quand une
//     fleur arrive (« la même toile reçoit chaque jour sa nouvelle fleur ») et la toile est identique à chaque rechargement ;
//   - les touches sont dessinées ici, pixel par pixel et sans lissage (comme PIL), puis posées d'un coup dans le Canvas
//     2D : mêmes bords nets que la référence, même toile sur tous les téléphones, et bien plus rapide que des centaines
//     de milliers de tracés.
// Module sans DOM : il tourne aussi dans un « ouvrier » (Worker), pour ne pas figer la page (voir js/chevalet.js).

// ------------------------------------------------------------------------------------------------ palette
const TUBES = ['#F4F0E6', '#F2E05C', '#F1B53B', '#EC7B2D', '#D9442B', '#A52A3C', '#D97B8D', '#8B60A9', '#3D4FA0', '#5C9CC9',
  '#2F7D66', '#6F8C3B', '#C99B46', '#9C5835'].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
// blanc, jaune citron, jaune de cadmium, orange de cadmium, vermillon, alizarine, garance rose, violet de cobalt,
// outremer, céruléen, viridian, vert de vessie, ocre jaune, terre de sienne
const [BLANC, CITRON, CADMIUM, , , , GARANCE, COBALT, OUTREMER, CERULEEN, , , OCRE] = TUBES;
const meler = (...parts) => [0, 1, 2].map((c) => parts.reduce((s, [t, k]) => s + t[c] * k, 0));

const versLin = (v) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92);
function lab(r, g, b) {
  const R = versLin(r);
  const G = versLin(g);
  const B = versLin(b);
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
// Mélanges sur la palette : deux tubes voisins et leur éclaircissement au blanc (ce qu'un peintre fait au couteau).
const MELANGES = (() => {
  const vus = new Map();
  for (let i = 0; i < TUBES.length; i++) {
    for (let j = i; j < TUBES.length; j++) {
      for (const t of [0, 0.35, 0.65]) {
        for (const b of [0, 0.3, 0.6]) {
          const c = [0, 1, 2].map((k) => Math.round(((TUBES[i][k] * (1 - t) + TUBES[j][k] * t) * (1 - b) + TUBES[0][k] * b) * 1000) / 1000);
          vus.set(c.join(), c);
        }
      }
    }
  }
  return [...vus.values()];
})();
const LAB_M = Float32Array.from(MELANGES.flatMap((c) => lab(...c)));
// Les trois mélanges les plus proches d'une couleur arrondie (6 bits par canal : le résultat ne dépend pas des toiles peintes
// avant), gardés d'une touche à l'autre.
const proches = new Int32Array(1 << 18).fill(-1);
function troisProches(r, g, b) {
  const qr = (r * 63 + 0.5) | 0;
  const qg = (g * 63 + 0.5) | 0;
  const qb = (b * 63 + 0.5) | 0;
  const cle = (qr << 12) | (qg << 6) | qb;
  let p = proches[cle];
  if (p >= 0) return p;
  const [L, A, B] = lab(qr / 63, qg / 63, qb / 63);
  let i0 = 0;
  let i1 = 0;
  let i2 = 0;
  let d0 = Infinity;
  let d1 = Infinity;
  let d2 = Infinity;
  for (let k = 0; k < MELANGES.length; k++) {
    const d = (LAB_M[3 * k] - L) ** 2 + (LAB_M[3 * k + 1] - A) ** 2 + (LAB_M[3 * k + 2] - B) ** 2;
    if (d < d0) { d2 = d1; i2 = i1; d1 = d0; i1 = i0; d0 = d; i0 = k; } else if (d < d1) { d2 = d1; i2 = i1; d1 = d; i1 = k; } else if (d < d2) { d2 = d; i2 = k; }
  }
  p = (i0 << 20) | (i1 << 10) | i2; // moins de 1024 mélanges
  proches[cle] = p;
  return p;
}

// ------------------------------------------------------------------------------------------------ hasard
// Hasard d'une place : mulberry32 semé par la graine, la couche et la case.
let etatHasard = 1;
function semer(graine, couche, a, b) {
  let h = Math.imul(graine ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13) ^ (couche * 0x27d4eb2f), 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15) ^ (a * 0x165667b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13) ^ (b * 0x9e3779b1), 0xc2b2ae35);
  etatHasard = (h ^ (h >>> 16)) >>> 0;
}
function hasard() {
  etatHasard = (etatHasard + 0x6d2b79f5) >>> 0;
  let t = etatHasard;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
// Le bruit du mur vient de numpy (RandomState) : le même générateur (MT19937) donne exactement le même mur.
function bruitNumpy(graine, n) {
  const mt = new Uint32Array(624);
  mt[0] = graine;
  for (let i = 1; i < 624; i++) mt[i] = Math.imul(1812433253, mt[i - 1] ^ (mt[i - 1] >>> 30)) + i;
  let idx = 624;
  const u32 = () => {
    if (idx >= 624) {
      for (let k = 0; k < 624; k++) {
        const y = (mt[k] & 0x80000000) | (mt[(k + 1) % 624] & 0x7fffffff);
        mt[k] = mt[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      idx = 0;
    }
    let y = mt[idx++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    return (y ^ (y >>> 18)) >>> 0;
  };
  return Array.from({ length: n }, () => ((u32() >>> 5) * 67108864 + (u32() >>> 6)) / 9007199254740992);
}
// Champ de bruit lissé (agrandissement bicubique de PIL) échantillonné tous les `pas` pixels de la toile W x H.
const champs = new Map();
function champBruit(W, H, echelle, graine, pas) {
  const cle = [W, H, echelle, graine, pas].join();
  if (!champs.has(cle)) champs.set(cle, calculerBruit(W, H, echelle, graine, pas)); // le mur est le même d'une toile à l'autre
  return champs.get(cle);
}
function calculerBruit(W, H, echelle, graine, pas) {
  const l = Math.floor(W / echelle) + 2;
  const h = Math.floor(H / echelle) + 2;
  const petit = bruitNumpy(graine, l * h).map((v) => Math.floor(v * 255));
  const cubique = (x) => {
    const t = Math.abs(x);
    if (t < 1) return (1.5 * t - 2.5) * t * t + 1;
    return t < 2 ? ((-0.5 * t + 2.5) * t - 4) * t + 2 : 0;
  };
  const poids = (n, taille, grand) => Array.from({ length: Math.ceil(grand / pas) }, (_, i) => {
    const c = ((i * pas + pas / 2) * n) / grand;
    const liste = [];
    let s = 0;
    for (let k = Math.max(0, Math.floor(c - 1.5)); k < Math.min(n, Math.floor(c + 2.5)); k++) {
      const w = cubique(k - c + 0.5);
      liste.push([k, w]);
      s += w;
    }
    return liste.map(([k, w]) => [k, w / s]);
  });
  const px = poids(l, l, W);
  const py = poids(h, h, H);
  const res = new Float32Array(px.length * py.length);
  for (let y = 0; y < py.length; y++) {
    for (let x = 0; x < px.length; x++) {
      let v = 0;
      for (const [j, wy] of py[y]) for (const [i, wx] of px[x]) v += petit[j * l + i] * wx * wy;
      res[y * px.length + x] = Math.max(0, Math.min(255, Math.round(v))) / 255;
    }
  }
  return res;
}

// ------------------------------------------------------------------------------------------------ flou
// Flou gaussien de PIL : trois passages d'une boîte à bords fractionnaires. Les bords se prolongent.
function flou(src, l, h, sigma, canaux = 1, bords = null) {
  const L = Math.sqrt((12 * sigma * sigma) / 3 + 1);
  const ent = Math.floor((L - 1) / 2);
  const a = ((2 * ent + 1) * (ent * (ent + 1) - sigma * sigma)) / (6 * ((sigma * sigma) / 3 - (ent + 1) * (ent + 1)));
  if (ent === 0 && bords) return flouFin(src, l, h, Math.max(0, Math.min(1, a)), canaux, bords);
  const frac = Math.max(0, Math.min(1, a));
  const k = 1 / (2 * ent + 1 + 2 * frac);
  let A = src;
  let B = new Float32Array(src.length);
  const n = l * canaux;
  for (let p = 0; p < 3; p++) {
    // horizontal
    for (let y = 0; y < h; y++) {
      for (let c = 0; c < canaux; c++) {
        const o = y * n + c;
        const fin = l - 1;
        let s = 0;
        for (let i = -ent; i <= ent; i++) s += A[o + Math.max(0, Math.min(fin, i)) * canaux];
        for (let x = 0; x < l; x++) {
          const g = A[o + (x - ent - 1 < 0 ? 0 : x - ent - 1) * canaux];
          const d = A[o + (x + ent + 1 > fin ? fin : x + ent + 1) * canaux];
          B[o + x * canaux] = (s + frac * (g + d)) * k;
          s += d - A[o + (x - ent < 0 ? 0 : x - ent) * canaux];
        }
      }
    }
    if (A === src) A = new Float32Array(src.length);
    [A, B] = [B, A];
    // vertical (ligne par ligne, une somme par colonne)
    const s = new Float32Array(n);
    for (let i = -ent; i <= ent; i++) {
      const o = Math.max(0, Math.min(h - 1, i)) * n;
      for (let x = 0; x < n; x++) s[x] += A[o + x];
    }
    for (let y = 0; y < h; y++) {
      const og = Math.max(0, y - ent - 1) * n;
      const od = Math.min(h - 1, y + ent + 1) * n;
      const os = Math.max(0, y - ent) * n;
      const o = y * n;
      for (let x = 0; x < n; x++) {
        const d = A[od + x];
        B[o + x] = (s[x] + frac * (A[og + x] + d)) * k;
        s[x] += d - A[os + x];
      }
    }
    [A, B] = [B, A];
  }
  return A;
}

// Petit flou (moins d'un pixel de boîte) du bouquet seul : trois voisins par passage, entre les bords de chaque ligne
// (bords[2y] inclus à bords[2y + 1] exclu ; ailleurs, la source est vide).
function flouFin(src, l, h, frac, canaux, bords) {
  const k = 1 / (1 + 2 * frac);
  const f = frac * k;
  const n = l * canaux;
  let A = src;
  let B = new Float32Array(src.length);
  for (let p = 0; p < 3; p++) {
    for (let y = 0; y < h; y++) {
      const a = y * n + Math.max(1, bords[2 * y]) * canaux;
      const b = y * n + Math.min(l - 1, bords[2 * y + 1]) * canaux;
      for (let i = a; i < b; i++) B[i] = A[i] * k + (A[i - canaux] + A[i + canaux]) * f;
    }
    if (A === src) A = new Float32Array(src.length);
    [A, B] = [B, A];
    for (let y = 1; y < h - 1; y++) {
      const a = y * n + Math.max(1, bords[2 * y]) * canaux;
      const b = y * n + Math.min(l - 1, bords[2 * y + 1]) * canaux;
      for (let i = a; i < b; i++) B[i] = A[i] * k + (A[i - n] + A[i + n]) * f;
    }
    [A, B] = [B, A];
  }
  return A;
}

// ------------------------------------------------------------------------------------------------ une touche
// Étendue d'un trait (l'union de disques de rayon r posés le long de ses points), ligne par ligne : mini[k] à maxi[k] pour
// la ligne base + k. Partagée par la peinture et par le geste, qui rejoue les mêmes touches.
const RANGS = 512;
const mini = new Int32Array(RANGS);
const maxi = new Int32Array(RANGS);
let base = 0;
let nbRangs = 0;
function etendre(pts, o, n, dx, dy, r, ecart) {
  let ya = Infinity;
  let yb = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = pts[o + 2 * i + 1] + dy;
    if (y < ya) ya = y;
    if (y > yb) yb = y;
  }
  base = Math.ceil(ya - r);
  nbRangs = Math.max(0, Math.min(RANGS, Math.floor(yb + r) - base + 1));
  for (let k = 0; k < nbRangs; k++) {
    mini[k] = 1e9;
    maxi[k] = -1e9;
  }
  const r2 = r * r;
  const dernier = base + nbRangs - 1;
  for (let i = 0; i < n; i++) {
    const px = pts[o + 2 * i] + dx;
    const py = pts[o + 2 * i + 1] + dy;
    const ex = i + 1 < n ? pts[o + 2 * i + 2] + dx - px : 0;
    const ey = i + 1 < n ? pts[o + 2 * i + 3] + dy - py : 0;
    // Des disques assez serrés pour que le bord du trait soit continu.
    const nq = Math.max(1, Math.ceil(Math.sqrt(ex * ex + ey * ey) / ecart));
    for (let q = 0; q < nq; q++) {
      const cx = px + (ex * q) / nq;
      const cy = py + (ey * q) / nq;
      const a = Math.ceil(cy - r);
      const b = Math.min(Math.floor(cy + r), dernier);
      for (let y = a, k = a - base, v = a - cy; y <= b; y++, k++, v++) {
        const d = Math.sqrt(r2 - v * v);
        const g = ((cx - d + 4097) | 0) - 4096; // arrondi vers le haut
        const dr = ((cx + d + 4096) | 0) - 4096; // vers le bas
        if (g < mini[k]) mini[k] = g;
        if (dr > maxi[k]) maxi[k] = dr;
      }
    }
  }
}
const ECART = 0.6; // disques d'une touche (fraction du rayon)
const ECART_POILS = 0.9; // les poils du pinceau, fins, se contentent de moins
const largeurPoils = (r) => Math.max(1, Math.floor(r * 0.35));

// Les touches d'une toile, dans l'ordre (pour les rejouer : le geste).
function creerCarnet() {
  let pts = new Float32Array(1 << 19);
  let np = 0;
  const debut = [];
  const rayon = [];
  const decal = [];
  const couleurs = [];
  const couche = [];
  return {
    noter(p, n, r, sx, sy, c0, c1, c2, quelleCouche) {
      if (np + 2 * n > pts.length) {
        const plus = new Float32Array(pts.length * 2);
        plus.set(pts);
        pts = plus;
      }
      debut.push(np);
      for (let i = 0; i < 2 * n; i++) pts[np++] = p[i];
      rayon.push(r);
      decal.push(sx, sy);
      couleurs.push(c0, c1, c2);
      couche.push(quelleCouche);
    },
    rendre() {
      debut.push(np);
      return { debut: Uint32Array.from(debut), pts: pts.slice(0, np), rayon: Float32Array.from(rayon), decal: Float32Array.from(decal), couleurs: Uint32Array.from(couleurs), couche: Uint8Array.from(couche) };
    },
  };
}

// ------------------------------------------------------------------------------------------------ la toile
// Les 5 couches : rayon de la touche, longueur (en pas), écart à partir duquel on repeint, où.
const COUCHES = [[20, 9, 0.0, 'fond'], [12, 8, 0.03, 'tout'], [6, 6, 0.05, 'pres'], [3.2, 5, 0.06, 'fleurs'], [2.0, 4, 0.07, 'fleurs']];
const COUCHES_LARGES = 2; // les grosses touches
const PAS_FOND = 4; // le fond (mur, nappe) est lisse : il est calculé tous les 4 pixels
export const PASSES_L = 900; // taille des passes du modèle à l'échelle 1 (celle des toiles de référence)
export const PASSES_H = 1125;
// Taille de la toile pour des passes de L x H (les marges du mur et de la nappe, comme dans la référence).
export const tailleToile = (L, H) => ({ W: L + Math.floor(0.02 * L) + Math.floor(0.12 * L), H: H + Math.floor(0.03 * H) + Math.floor(0.13 * H) });

// modele : { l, h, albedo, lumiere, normales (RGBA, 8 bits), id (Uint16, 1 par pixel), vase (identifiants du corps du
// vase), pied (fraction de la hauteur des passes où se pose le vase, pour la table sans vase) }.
// reglages : { graine, couches (combien, 5 par défaut), teinte (0 : la règle de la référence, une couleur vive tire vers le
// jaune en plein soleil ; 1 : elle garde sa teinte), noter (rend aussi les touches et le grain de la toile, pour le geste) }.
export function peindre(modele, { graine = 3, couches = 5, teinte = 0, noter = false } = {}) {
  const t0 = performance.now();
  const { l, h, albedo, lumiere, normales, id } = modele;
  const ech = l / PASSES_L; // rayons et flous suivent la taille des passes : même toile, en plus petit
  const { W, H } = tailleToile(l, h);
  const padG = Math.floor(0.02 * l);
  const padH = Math.floor(0.03 * h);
  const N = W * H;
  const estVase = new Uint8Array(65536);
  for (const v of modele.vase || []) estVase[v] = 1;

  // --- Masque, pièces et boîte du bouquet (avec les marges) ---
  const masque = new Uint8Array(N);
  const piece = new Uint16Array(N);
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < l; x++) {
      const i = y * l + x;
      if (albedo[4 * i + 3] < 128) continue;
      const X = x + padG;
      const Y = y + padH;
      masque[Y * W + X] = 1;
      piece[Y * W + X] = id[i];
      if (X < x0) x0 = X;
      if (X > x1) x1 = X;
      if (Y < y0) y0 = Y;
      if (Y > y1) y1 = Y;
    }
  }
  const vide = x1 < 0;
  const pied = vide ? Math.round((modele.pied ?? 0.9582) * h) + padH : y1;
  const table = pied - Math.floor(0.035 * H);

  // --- Le fond, peint comme le reste : mur d'atelier et nappe, calculés tous les 4 pixels ---
  const p = PAS_FOND;
  const fl = Math.ceil(W / p);
  const fh = Math.ceil(H / p);
  const n1 = champBruit(W, H, 260 * ech, 1, p);
  const n2 = champBruit(W, H, 120 * ech, 2, p);
  const n3 = champBruit(W, H, 40 * ech, 3, p);
  // Masque réduit (couverture de chaque case de 4 x 4) : ombre portée sur la nappe, zone proche du bouquet.
  const couv = new Float32Array(fl * fh);
  for (let y = y0; y <= y1; y++) for (let x = x0, o = y * W, oc = ((y / p) | 0) * fl; x <= x1; x++) if (masque[o + x]) couv[oc + ((x / p) | 0)] += 1 / (p * p);
  const fond = new Float32Array(fl * fh * 3);
  {
    const chaud = meler([BLANC, 0.55], [OCRE, 0.25], [CITRON, 0.2]);
    const froid = meler([BLANC, 0.48], [CERULEEN, 0.22], [COBALT, 0.15], [GARANCE, 0.15]);
    const lueur = meler([BLANC, 0.6], [CITRON, 0.4]);
    const nappe = meler([BLANC, 0.78], [CADMIUM, 0.12], [OCRE, 0.1]);
    const bleu = meler([OUTREMER, 0.45], [COBALT, 0.3], [BLANC, 0.25]);
    const bleuBord = meler([OUTREMER, 0.4], [COBALT, 0.3], [BLANC, 0.3]);
    // Ombre portée du bouquet sur la nappe : sa silhouette écrasée, décalée vers la droite, floue.
    const eh = Math.max(1, Math.floor(H * 0.16));
    const dx = Math.floor(W * 0.13);
    const ombre = new Float32Array(fl * fh);
    const haut = pied - eh + Math.floor(0.01 * H);
    if (!vide) {
      for (let cy = 0; cy < fh; cy++) {
        const v0 = (cy * p - haut) / eh;
        const v1 = (cy * p + p - haut) / eh;
        if (v1 <= 0 || v0 >= 1) continue;
        // Moyenne des lignes du masque écrasées dans cette case.
        const a = Math.max(0, Math.floor(v0 * fh));
        const b = Math.max(a + 1, Math.min(fh, Math.ceil(v1 * fh)));
        for (let cx = 0; cx < fl; cx++) {
          const sx = cx - Math.round(dx / p);
          if (sx < 0) continue;
          let s = 0;
          for (let k = a; k < b; k++) s += couv[k * fl + sx];
          ombre[cy * fl + cx] = s / (b - a);
        }
      }
    }
    const ombreF = flou(ombre, fl, fh, (12 * ech) / p);
    const gx = Float32Array.from({ length: fl }, (_, i) => Math.exp(-((((i + 0.5) * p - W * 0.32) / (W * 0.45)) ** 2)));
    for (let cy = 0; cy < fh; cy++) {
      const y = (cy + 0.5) * p - 0.5;
      const gy = Math.exp(-(((y - H * 0.3) / (H * 0.4)) ** 2));
      const bord = Math.max(0, Math.min(1, (y - (H - 0.075 * H)) / (0.02 * H)));
      // Part de la case au-dessus du bord de la table (le bord tombe rarement entre deux cases).
      const part = Math.max(0, Math.min(1, (table - cy * p) / p));
      for (let cx = 0; cx < fl; cx++) {
        const i = cy * fl + cx;
        const x = (cx + 0.5) * p - 0.5;
        let t = Math.max(0, Math.min(1, (x / W) * 0.85 + (y / H) * 0.35 - 0.15 + (n1[i] - 0.5) * 0.25));
        t = t * t * (3 - 2 * t);
        const lum = gx[cx] * gy;
        const gris = 0.96 + 0.08 * (n2[i] - 0.5);
        const lumNappe = 0.86 + 0.14 * Math.max(0, Math.min(1, 1 - (x / W) * 0.35));
        const o = 0.6 * ombreF[i];
        for (let c = 0; c < 3; c++) {
          let m = chaud[c] * (1 - t) + froid[c] * t;
          m = (m * (1 - 0.25 * lum) + lueur[c] * 0.25 * lum) * gris;
          let n = nappe[c] * lumNappe;
          n = n * (1 - o) + bleu[c] * o;
          n = n * (1 - 0.55 * bord) + bleuBord[c] * 0.55 * bord;
          fond[3 * i + c] = m * part + n * (1 - part);
        }
      }
    }
  }

  // --- Le motif : ce que le peintre voit, avec SES règles de lumière ---
  // Boîte du bouquet, élargie pour les flous.
  const marge = Math.ceil(12 * ech) + 2;
  const bx0 = vide ? 0 : Math.max(0, x0 - marge);
  const by0 = vide ? 0 : Math.max(0, y0 - marge);
  const bl = vide ? 0 : Math.min(W, x1 + marge + 1) - bx0;
  const bh = vide ? 0 : Math.min(H, y1 + marge + 1) - by0;
  let motif = new Float32Array(bl * bh * 4); // rouge, vert, bleu (déjà multipliés par le masque), masque
  if (!vide) {
    const m1 = new Float32Array(bl * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bl; x++) m1[y * bl + x] = masque[(y + by0) * W + x + bx0];
    const doux = flou(m1, bl, bh, 2.5 * ech);
    const froid = meler([OUTREMER, 0.55], [COBALT, 0.45]);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bl; x++) {
        const k = y * bl + x;
        if (!m1[k]) continue;
        const X = x + bx0;
        const Y = y + by0;
        const i = 4 * ((Y - padH) * l + X - padG);
        const lr = lumiere[i] / 204;
        const lv = lumiere[i + 1] / 204;
        const lb = lumiere[i + 2] / 204;
        const val = (lr + lv + lb) / 3;
        const cr = albedo[i] / 255;
        const cv = albedo[i + 1] / 255;
        const cb = albedo[i + 2] / 255;
        // Ombres colorées : là où le soleil ne vient pas, la couleur glisse vers l'outremer et le violet (jamais le noir).
        const om = 0.45 * Math.max(0, Math.min(1, (0.55 - val) / 0.4));
        const of = om * (0.5 + (0.5 * (cr + cv + cb)) / 3);
        // Lumières chaudes : au soleil, la couleur tire vers le jaune ; plancher de valeur.
        const so = 0.25 * Math.max(0, Math.min(1, (val - 0.75) / 0.4));
        const d = doux[k];
        const fi = 3 * (((Y / p) | 0) * fl + ((X / p) | 0));
        // Teinte gardée : quand la lumière dépasse ce que peut la peinture, les trois canaux baissent ensemble.
        const force = Math.max(cr * (0.42 + 1.05 * lr), cv * (0.42 + 1.05 * lv), cb * (0.42 + 1.05 * lb));
        const kt = teinte && force > 1 ? 1 - teinte + teinte / force : 1;
        for (let c = 0; c < 3; c++) {
          let v = (c === 0 ? cr : c === 1 ? cv : cb) * (0.42 + 1.05 * (c === 0 ? lr : c === 1 ? lv : lb)) * kt;
          v = v * (1 - om) + froid[c] * of;
          v = v * (1 - so) + CADMIUM[c] * so;
          v = v < 0.12 ? 0.12 : v > 1 ? 1 : v;
          // Bords perdus : le bouquet se fond un peu dans l'air.
          motif[4 * k + c] = v * d + fond[fi + c] * (1 - d);
        }
        motif[4 * k + 3] = 1;
      }
    }
  }
  const tMotif = performance.now();

  // --- Niveaux réduits du motif et du fond, pour les couches larges ---
  function reduire(src, sl, sh, f, ca) {
    const L2 = Math.ceil(sl / f);
    const H2 = Math.ceil(sh / f);
    const res = new Float32Array(L2 * H2 * ca);
    for (let y = 0; y < sh; y++) {
      const o2 = ((y / f) | 0) * L2 * ca;
      const o = y * sl * ca;
      for (let x = 0; x < sl; x++) {
        const d = o2 + ((x / f) | 0) * ca;
        for (let c = 0; c < ca; c++) res[d + c] += src[o + x * ca + c];
      }
    }
    const k = 1 / (f * f);
    for (let i = 0; i < res.length; i++) res[i] *= k;
    return res;
  }
  const fondHors = new Float32Array(fl * fh * 4);
  for (let i = 0; i < fl * fh; i++) {
    const a = 1 - couv[i];
    for (let c = 0; c < 3; c++) fondHors[4 * i + c] = fond[3 * i + c] * a;
    fondHors[4 * i + 3] = a;
  }
  const niveaux = { 1: motif };
  // Bords du bouquet, ligne par ligne (élargis de 4 pixels pour les flous fins), à chaque niveau.
  const bords = {};
  function bordsDe(niv, l2, h2) {
    const g = new Int32Array(h2).fill(1e6);
    const d = new Int32Array(h2).fill(-1);
    for (let y = 0; y < bh; y++) {
      const j = (y / niv) | 0;
      const o = (y + by0) * W + bx0;
      let a = 0;
      while (a < bl && !masque[o + a]) a++;
      if (a === bl) continue;
      let b = bl - 1;
      while (!masque[o + b]) b--;
      g[j] = Math.min(g[j], (a / niv) | 0);
      d[j] = Math.max(d[j], (b / niv) | 0);
    }
    const r = new Int32Array(2 * h2);
    for (let y = 0; y < h2; y++) {
      let a = 1e6;
      let b = -1;
      for (let q = Math.max(0, y - 4); q <= Math.min(h2 - 1, y + 4); q++) {
        a = Math.min(a, g[q]);
        b = Math.max(b, d[q]);
      }
      r[2 * y] = Math.max(0, a - 4);
      r[2 * y + 1] = b < 0 ? r[2 * y] : Math.min(l2, b + 5);
    }
    return r;
  }
  if (!vide) {
    niveaux[2] = reduire(motif, bl, bh, 2, 4);
    niveaux[4] = reduire(niveaux[2], Math.ceil(bl / 2), Math.ceil(bh / 2), 2, 4);
    for (const n of [1, 2]) bords[n] = bordsDe(n, Math.ceil(bl / n), Math.ceil(bh / n));
  }

  // Direction des touches : sur les fleurs, le long de la pente de la forme (normale projetée) ; sur le vase, autour du
  // galbe ; au fond, des touches courtes de biais (mur) et horizontales (nappe).
  const c37 = 37 * ech;
  const c41 = 41 * ech;
  const angleEn = (ix, iy) => {
    const k = iy * W + ix;
    if (masque[k]) {
      const i = 4 * ((iy - padH) * l + ix - padG);
      const a = Math.atan2(-(normales[i + 1] / 127.5 - 1), normales[i] / 127.5 - 1);
      return estVase[piece[k]] ? a + Math.PI / 2 : a;
    }
    const b = n3[((iy / p) | 0) * fl + ((ix / p) | 0)] - 0.5;
    if (iy >= table) return b * 0.15;
    return (Math.floor(ix / c37) + Math.floor(iy / c41)) % 2 === 0 ? -1.15 + b * 0.35 : -0.75 + b * 0.35;
  };

  // --- La toile : fond d'impression crème, puis les touches ---
  const pixels = new Uint32Array(N).fill((255 << 24) | (194 << 16) | (220 << 8) | 233);
  const octets = new Uint8ClampedArray(pixels.buffer);
  const epais = new Uint8Array(N).fill(228); // épaisseur de la dernière touche (lumière rasante sur l'empâtement)
  const carnet = noter ? creerCarnet() : null;

  // Remplit un trait, ligne par ligne (ev : épaisseur de peinture ; 0 pour les poils).
  function trait(pts, n, r, couleur, ev) {
    etendre(pts, 0, n, 0, 0, r, (ev ? ECART : ECART_POILS) * r);
    for (let k = 0; k < nbRangs; k++) {
      const y = base + k;
      if (y < 0 || y >= H) continue;
      const g = mini[k] < 0 ? 0 : mini[k];
      const d = maxi[k] >= W ? W - 1 : maxi[k];
      if (g > d) continue;
      const o = y * W;
      if (d - g > 24) {
        pixels.fill(couleur, o + g, o + d + 1);
        if (ev) epais.fill(ev, o + g, o + d + 1);
      } else if (ev) {
        for (let x = o + g; x <= o + d; x++) {
          pixels[x] = couleur;
          epais[x] = ev;
        }
      } else for (let x = o + g; x <= o + d; x++) pixels[x] = couleur;
    }
  }
  // Trait d'un pixel (poils des touches fines).
  function fil(pts, n, dx, dy, couleur) {
    for (let i = 0; i + 1 < n; i++) {
      const xa = pts[2 * i] + dx;
      const ya = pts[2 * i + 1] + dy;
      const ex = pts[2 * i + 2] + dx - xa;
      const ey = pts[2 * i + 3] + dy - ya;
      const m = Math.max(1, Math.ceil(Math.max(Math.abs(ex), Math.abs(ey))));
      for (let k = 0; k <= m; k++) {
        const x = Math.round(xa + (ex * k) / m);
        const y = Math.round(ya + (ey * k) / m);
        if (x >= 0 && y >= 0 && x < W && y < H) pixels[y * W + x] = couleur;
      }
    }
  }
  const rgba = (c, k) => {
    const r = Math.min(255, (c[0] * 255 * k) | 0);
    const g = Math.min(255, (c[1] * 255 * k) | 0);
    const b = Math.min(255, (c[2] * 255 * k) | 0);
    return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  };
  const pts = new Float64Array(64);
  const pts2 = new Float64Array(64);
  function touche(x, y, r, c, ang, longueur, kid, dedans) {
    pts[0] = x;
    pts[1] = y;
    let n = 1;
    let a = ang;
    for (let k = 0; k < longueur; k++) {
      const px = pts[2 * n - 2];
      const py = pts[2 * n - 1];
      const ix = px < 0 ? 0 : px >= W - 1 ? W - 1 : px | 0;
      const iy = py < 0 ? 0 : py >= H - 1 ? H - 1 : py | 0;
      const i = iy * W + ix;
      if (kid >= 0 && (masque[i] ? piece[i] : -1) !== kid) break;
      if (masque[i] !== dedans) break;
      let a2 = angleEn(ix, iy);
      if (Math.cos(a2 - a) < 0) a2 += Math.PI; // garder un sens continu, courbure douce
      a = a * 0.6 + a2 * 0.4;
      pts[2 * n] = px + Math.cos(a) * r * 1.1;
      pts[2 * n + 1] = py + Math.sin(a) * r * 1.1;
      n++;
    }
    if (n < 2) {
      pts[2] = x + Math.cos(ang) * r * 0.8;
      pts[3] = y + Math.sin(ang) * r * 0.8;
      n = 2;
    }
    const c0 = rgba(c, 1);
    trait(pts, n, r, c0, 200 + ((hasard() * 56) | 0));
    // Poils du pinceau : deux traits fins, un peu plus clair et un peu plus sombre, dans la touche.
    const larg = largeurPoils(r);
    const sx = -Math.sin(ang) * r * 0.45;
    const sy = Math.cos(ang) * r * 0.45;
    const c1 = rgba(c, 1.08);
    const c2 = rgba(c, 0.9);
    carnet?.noter(pts, n, r, sx, sy, c0, c1, c2, coucheEnCours);
    for (let s = 1; s >= -1; s -= 2) {
      const cc = s > 0 ? c1 : c2;
      if (larg === 1) fil(pts, n, sx * s, sy * s, cc);
      else {
        for (let i = 0; i < n; i++) {
          pts2[2 * i] = pts[2 * i] + sx * s;
          pts2[2 * i + 1] = pts[2 * i + 1] + sy * s;
        }
        trait(pts2, n, larg / 2, cc, 0);
      }
    }
  }

  // Zone proche du bouquet (20 pixels autour), par cases de 4 x 4.
  const presV = Math.max(1, Math.round((20 * ech) / p));
  const pres = new Uint8Array(fl * fh);
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fl; x++) {
      if (!couv[y * fl + x]) continue;
      for (let j = Math.max(0, y - presV); j <= Math.min(fh - 1, y + presV); j++) pres.fill(1, j * fl + Math.max(0, x - presV), j * fl + Math.min(fl - 1, x + presV) + 1);
    }
  }

  const statistiques = [];
  let coucheEnCours = 0;
  let fd = null;
  for (let n = 0; n < Math.min(couches, COUCHES.length); n++) {
    const tc = performance.now();
    coucheEnCours = n;
    const [r0, longueur, seuil, ou] = COUCHES[n];
    const r = r0 * ech;
    const sigma = r * 0.6;
    const pas = Math.max(2, Math.floor(r));
    const niv = r >= 9 ? 4 : r >= 2.5 ? 2 : 1;
    // Ce que voit le peintre à cette finesse : le bouquet et le fond, flous, sans se mélanger.
    let bq = null;
    const nl = Math.ceil(bl / niv);
    if (!vide) bq = flou(niveaux[niv], nl, Math.ceil(bh / niv), sigma / niv, 4, bords[niv]);
    if (n < 3) fd = flou(fondHors, fl, fh, sigma / p, 4); // plus fin que la case : le fond ne change plus
    const vu = [0, 0, 0];
    const regarder = (ix, iy) => {
      if (masque[iy * W + ix]) {
        const i = 4 * ((((iy - by0) / niv) | 0) * nl + (((ix - bx0) / niv) | 0));
        const m = bq[i + 3] + 1e-4;
        vu[0] = bq[i] / m;
        vu[1] = bq[i + 1] / m;
        vu[2] = bq[i + 2] / m;
      } else {
        const i = 4 * (((iy / p) | 0) * fl + ((ix / p) | 0));
        const m = fd[i + 3] + 1e-4;
        vu[0] = fd[i] / m;
        vu[1] = fd[i + 1] / m;
        vu[2] = fd[i + 2] / m;
      }
    };
    // Les places : une par case de `pas` pixels, là où la toile s'écarte le plus de ce que voit le peintre.
    const px = [];
    const py = [];
    const ordre = [];
    const cases = [];
    const pasS = r >= 9 ? 4 : r >= 4.5 ? 2 : 1;
    for (let y = 0, gy = 0; y < H; y += pas, gy++) {
      for (let x = 0, gx = 0; x < W; x += pas, gx++) {
        if (ou === 'fleurs' && !masque[y * W + x]) continue;
        if (ou === 'pres' && !pres[((y / p) | 0) * fl + ((x / p) | 0)]) continue;
        let pire = -1;
        let jx = x;
        let jy = y;
        let somme = 0;
        let nb = 0;
        const xb = Math.min(W, x + pas);
        const yb = Math.min(H, y + pas);
        for (let yy = y + (pasS >> 1); yy < yb; yy += pasS) {
          for (let xx = x + (pasS >> 1); xx < xb; xx += pasS) {
            regarder(xx, yy);
            const o = 4 * (yy * W + xx);
            const e = (Math.abs(octets[o] / 255 - vu[0]) + Math.abs(octets[o + 1] / 255 - vu[1]) + Math.abs(octets[o + 2] / 255 - vu[2])) / 3;
            somme += e;
            nb++;
            if (e > pire) {
              pire = e;
              jx = xx;
              jy = yy;
            }
          }
        }
        if (!nb || (seuil && somme / nb < seuil)) continue;
        semer(graine, n, gx, gy);
        ordre.push(Math.floor(hasard() * 0x7ffffff) * 0x100000 + px.length);
        px.push(jx + (hasard() - 0.5) * pas);
        py.push(jy + (hasard() - 0.5) * pas);
        cases.push(gx * 8192 + gy);
      }
    }
    const tri = Float64Array.from(ordre).sort();
    for (let q = 0; q < tri.length; q++) {
      const k = tri[q] % 0x100000;
      const x = px[k];
      const y = py[k];
      const ix = x < 0 ? 0 : x >= W - 1 ? W - 1 : x | 0;
      const iy = y < 0 ? 0 : y >= H - 1 ? H - 1 : y | 0;
      semer(graine, n + 16, Math.floor(cases[k] / 8192), cases[k] % 8192);
      regarder(ix, iy);
      const i = iy * W + ix;
      const dans = masque[i];
      let [cr, cv, cb] = vu;
      // Vibration : de temps en temps, un éclat complémentaire (froid à l'ombre, chaud au soleil).
      if (hasard() < (dans ? 0.08 : 0.015)) {
        const kk = dans ? 0.45 : 0.22;
        const e = (cr + cv + cb) / 3 < 0.45 ? OUTREMER : CADMIUM;
        cr = cr * (1 - kk) + e[0] * kk;
        cv = cv * (1 - kk) + e[1] * kk;
        cb = cb * (1 - kk) + e[2] * kk;
      }
      // La touche : le mélange de palette le plus proche, ou parfois le deuxième ou le troisième (couleur divisée).
      const t3 = troisProches(cr < 0 ? 0 : cr > 1 ? 1 : cr, cv < 0 ? 0 : cv > 1 ? 1 : cv, cb < 0 ? 0 : cb > 1 ? 1 : cb);
      const c = MELANGES[hasard() < 0.55 ? t3 >> 20 : hasard() < 0.3 ? t3 & 1023 : (t3 >> 10) & 1023];
      touche(x, y, r * (0.8 + 0.35 * hasard()), c, angleEn(ix, iy) + (hasard() - 0.5) * 0.5, dans ? longueur : Math.max(2, longueur - 3),
        r0 < 10 ? (dans ? piece[i] : -1) : -1, dans);
    }
    statistiques.push({ rayon: r0, touches: tri.length, ms: Math.round(performance.now() - tc) });
  }
  const tTouches = performance.now();

  // --- La toile se voit : trame et lumière rasante (du haut à gauche) sur l'empâtement ---
  const grain = noter ? new Uint8Array(N) : null;
  {
    const e = flouFin(Float32Array.from(epais), W, H, 0.32, 1, Int32Array.from({ length: 2 * H }, (_, i) => (i % 2 ? W : 0)));
    const tx = Float32Array.from({ length: W }, (_, x) => Math.sin(x * 1.9));
    for (let y = 0; y < H; y++) {
      const ty = Math.sin(y * 1.9);
      const o = y * W;
      const dedansY = y > 4 && y < H - 4;
      for (let x = 0; x < W; x++) {
        const i = o + x;
        const dedans = dedansY && x > 4 && x < W - 4; // pas de relief au ras des bords (le flou y est incomplet)
        const gx = dedans ? e[i] - e[i - 1] : 0;
        const gy = dedans ? e[i] - e[i - W] : 0;
        const k = (1 - ((gx + gy) * 0.63) / 255) * (0.99 + 0.025 * tx[x] * ty);
        if (grain) grain[i] = Math.max(0, Math.min(255, Math.round((k - 0.5) * 255)));
        octets[4 * i] *= k;
        octets[4 * i + 1] *= k;
        octets[4 * i + 2] *= k;
      }
    }
  }
  const fin = performance.now();
  return { W, H, octets, traits: carnet?.rendre() || null, grain, touches: statistiques, temps: { motif: Math.round(tMotif - t0), touches: Math.round(tTouches - tMotif), toile: Math.round(fin - tTouches), total: Math.round(fin - t0) } };
}

// ------------------------------------------------------------------------------------------------ le geste
// La nouvelle fleur se peint sous les yeux : sur la toile d'où elle a disparu, on rejoue les touches de la toile finale qui
// la concernent, dans leur ordre (couche après couche), jusqu'à retrouver exactement la toile finale.
//   sans, avec : octets des deux toiles (sans la nouvelle fleur, avec elle) ; neuf : classe de chaque pixel des passes (0 le mur
//   ou la nappe, 1 une pièce déjà là, 2 une nouvelle pièce) ; l : largeur des passes ; traits, grain : ceux de la toile finale.
// Les grosses touches (les deux premières couches) ne vont que sur la nouvelle fleur et le mur : ce qui est déjà peint ne
// reçoit que des touches fines (ses ombres qui changent).
// Rend { image (octets de départ, dessinés ensuite par rejouer), ordre, paliers, cadre } ou null s'il n'y a rien à peindre.
export function preparerGeste({ W, H, l, sans, avec, neuf, traits, grain }) {
  const h = neuf.length / l;
  const padG = Math.floor(0.02 * l);
  const padH = Math.floor(0.03 * h);
  const C = 8; // cases de 8 pixels
  const cl = Math.ceil(W / C);
  const ch = Math.ceil(H / C);
  // Autour des nouvelles pièces (6 cases : le bord des touches et l'ombre toute proche).
  const pres = new Uint8Array(cl * ch);
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) if (neuf[y * l + x] === 2) pres[(((y + padH) / C) | 0) * cl + (((x + padG) / C) | 0)] = 1;
  const D = 6;
  const autour = new Uint8Array(cl * ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cl; x++) {
      if (!pres[y * cl + x]) continue;
      for (let j = Math.max(0, y - D); j <= Math.min(ch - 1, y + D); j++) autour.fill(1, j * cl + Math.max(0, x - D), j * cl + Math.min(cl - 1, x + D) + 1);
    }
  }
  const classe = (x, y) => {
    const px = x - padG;
    const py = y - padH;
    return px < 0 || py < 0 || px >= l || py >= h ? 0 : neuf[py * l + px];
  };
  // La zone à peindre : près des nouvelles pièces, les pixels qui changent. Ailleurs, la toile finale est déjà là.
  const a32 = new Uint32Array(sans.buffer, sans.byteOffset, W * H);
  const b32 = new Uint32Array(avec.buffer, avec.byteOffset, W * H);
  const image = new Uint8ClampedArray(avec);
  const pixels = new Uint32Array(image.buffer);
  const zone = new Uint8Array(W * H);
  const zoneC = new Uint8Array(cl * ch);
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y++) {
    const oc = ((y / C) | 0) * cl;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (a32[i] === b32[i] || !autour[oc + ((x / C) | 0)]) continue;
      zone[i] = classe(x, y) === 1 ? 2 : 1; // 2 : touches fines seulement
      zoneC[oc + ((x / C) | 0)] = 1;
      pixels[i] = a32[i];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  // Les touches qui passent par la zone, dans l'ordre de la toile.
  const { debut, pts, rayon, couche } = traits;
  const ordre = [];
  const paliers = [];
  for (let s = 0; s < rayon.length; s++) {
    const r = rayon[s];
    let gx = Infinity;
    let gy = Infinity;
    let dx = -Infinity;
    let dy = -Infinity;
    for (let o = debut[s]; o < debut[s + 1]; o += 2) {
      if (pts[o] < gx) gx = pts[o];
      if (pts[o] > dx) dx = pts[o];
      if (pts[o + 1] < gy) gy = pts[o + 1];
      if (pts[o + 1] > dy) dy = pts[o + 1];
    }
    if (dx + r < x0 || gx - r > x1 || dy + r < y0 || gy - r > y1) continue;
    let touche = false;
    const ca = Math.max(0, Math.floor((gx - r) / C));
    const cb = Math.min(cl - 1, Math.floor((dx + r) / C));
    for (let j = Math.max(0, Math.floor((gy - r) / C)); j <= Math.min(ch - 1, Math.floor((dy + r) / C)) && !touche; j++) {
      for (let k = ca; k <= cb; k++) {
        if (zoneC[j * cl + k]) {
          touche = true;
          break;
        }
      }
    }
    if (!touche) continue;
    const q = couche[s];
    if (q < COUCHES_LARGES && classe(Math.round(pts[debut[s]]), Math.round(pts[debut[s] + 1])) === 1) continue;
    if (!paliers.length || paliers[paliers.length - 1].couche !== q) paliers.push({ couche: q, de: ordre.length, a: ordre.length });
    ordre.push(s);
    paliers[paliers.length - 1].a = ordre.length;
  }
  return { W, H, image, pixels, zone, traits, grain, ordre: Uint32Array.from(ordre), paliers, cadre: [x0, y0, x1 - x0 + 1, y1 - y0 + 1] };
}

// Rejoue les touches de rang `de` à `a` (exclu) dans g.pixels, sans sortir de la zone ; leurs couleurs prennent le grain de
// la toile finale.
export function rejouer(g, de, a) {
  const { W, H, pixels, zone, grain, traits, ordre } = g;
  const { debut, pts, rayon, decal, couleurs, couche } = traits;
  const poser = (i, c) => {
    const k = grain[i] / 255 + 0.5;
    const r = (c & 255) * k;
    const v = ((c >> 8) & 255) * k;
    const b = ((c >> 16) & 255) * k;
    pixels[i] = ((255 << 24) | ((b > 255 ? 255 : b) << 16) | ((v > 255 ? 255 : v) << 8) | (r > 255 ? 255 : r)) >>> 0;
  };
  let permis = 1; // jusqu'où va la couche : 1 la nouvelle fleur et le mur, 2 aussi les pièces déjà là
  const remplir = (c) => {
    for (let k = 0; k < nbRangs; k++) {
      const y = base + k;
      if (y < 0 || y >= H) continue;
      const d = y * W + Math.min(W - 1, maxi[k]);
      for (let i = y * W + Math.max(0, mini[k]); i <= d; i++) if (zone[i] && zone[i] <= permis) poser(i, c);
    }
  };
  for (let q = de; q < a; q++) {
    const s = ordre[q];
    const o = debut[s];
    const n = (debut[s + 1] - o) / 2;
    const r = rayon[s];
    permis = couche[s] < COUCHES_LARGES ? 1 : 2;
    etendre(pts, o, n, 0, 0, r, ECART * r);
    remplir(couleurs[3 * s]);
    const larg = largeurPoils(r);
    for (let p = 0; p < 2; p++) {
      const c = couleurs[3 * s + 1 + p];
      const dx = decal[2 * s] * (p ? -1 : 1);
      const dy = decal[2 * s + 1] * (p ? -1 : 1);
      if (larg > 1) {
        etendre(pts, o, n, dx, dy, larg / 2, (ECART_POILS * larg) / 2);
        remplir(c);
        continue;
      }
      for (let i = 0; i + 1 < n; i++) {
        const xa = pts[o + 2 * i] + dx;
        const ya = pts[o + 2 * i + 1] + dy;
        const ex = pts[o + 2 * i + 2] + dx - xa;
        const ey = pts[o + 2 * i + 3] + dy - ya;
        const m = Math.max(1, Math.ceil(Math.max(Math.abs(ex), Math.abs(ey))));
        for (let k = 0; k <= m; k++) {
          const x = Math.round(xa + (ex * k) / m);
          const y = Math.round(ya + (ey * k) / m);
          if (x >= 0 && y >= 0 && x < W && y < H && zone[y * W + x] && zone[y * W + x] <= permis) poser(y * W + x, c);
        }
      }
    }
  }
}

// Un modèle de rien du tout (une boule) pour l'échauffement.
function modeleEssai(l, h) {
  const n = l * h;
  const m = { l, h, albedo: new Uint8Array(4 * n), lumiere: new Uint8Array(4 * n).fill(160), normales: new Uint8Array(4 * n), id: new Uint16Array(n).fill(1), vase: [] };
  for (let i = 0; i < n; i++) {
    const x = (i % l) / l - 0.5;
    const y = Math.floor(i / l) / h - 0.6;
    if (x * x + y * y > 0.1) continue;
    m.albedo.set([200, 120, 60, 255], 4 * i);
    m.normales.set([128 + 350 * x, 128 - 350 * y], 4 * i);
  }
  return m;
}

// ------------------------------------------------------------------------------------------------ l'ouvrier
// Chargé comme Worker, le module peint ce qu'on lui envoie et rend l'image (js/chevalet.js).
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
  globalThis.onmessage = ({ data }) => {
    if (data.echauffement) {
      // Une petite toile pour rien : le navigateur compile le peintre, la première vraie toile va plus vite.
      peindre(modeleEssai(225, 281));
      return;
    }
    try {
      const res = peindre(data.modele, data.reglages);
      const { traits: t, grain } = res;
      globalThis.postMessage({ n: data.n, ...res }, [res.octets.buffer, ...(t ? [t.debut.buffer, t.pts.buffer, t.rayon.buffer, t.decal.buffer, t.couleurs.buffer, t.couche.buffer, grain.buffer] : [])]);
    } catch (e) {
      globalThis.postMessage({ n: data.n, erreur: String(e?.stack || e) });
    }
  };
}
