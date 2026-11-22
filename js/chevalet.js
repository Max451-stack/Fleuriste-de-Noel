// Le chevalet de l'atelier du peintre (semaine 3, ligne III) : à l'écran du jour, une toile remplace la scène 3D.
//   1. le MODÈLE : le vase et le bouquet en laine, seuls (ni îlot ni maison), rendus hors écran avec une caméra fixe, en
//      quatre passes comme dans Blender (couleur propre, lumière, normales vues par la caméra, pièces) ;
//   2. le PEINTRE (js/peintre.js, dans un « ouvrier » pour ne pas figer la page) pose ses touches d'après ces passes ;
//   3. la toile s'affiche dans la zone libre de l'écran, à la place de la scène ; après une pose, la nouvelle fleur se peint
//      sous les yeux (le geste) ; en petit, elle va dans la petite vitrine et dans la vitrine de la maison.
// Cadrage fixe : la même toile reçoit chaque jour sa nouvelle fleur. La graine vient du vase choisi (le choix qui commence
// la toile) : toile identique à chaque rechargement, et le mur ne bouge pas quand une fleur arrive.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { construireVase, SILHOUETTES } from './vase.js';
import { construireBouquet } from './bouquet.js';
import { couleursVase } from './reglages.js';
import { DECOR, DAHLIA } from './palettes.js';
import { creerAleatoire } from './aleatoire.js';
import { rangElement } from './composition.js';
import { peindre, preparerGeste, rejouer, tailleToile, PASSES_L, PASSES_H } from './peintre.js';

// Caméra, soleil et ciel retrouvés sur les passes de référence (references/peintre/jours) : silhouette du vase à 2 pixels
// près, lumière à 1 % près. Repère du site (Y en haut, le vase posé à 0,03).
const RAD = THREE.MathUtils.degToRad;
const CAMERA = { hauteur: RAD(17.8), azimut: RAD(-10.6), distance: 8.13, champ: 22.9, cible: [0.165, 1.519, 0] };
const SOLEIL_DIR = new THREE.Vector3(-0.7556, 0.5268, 0.3898).normalize(); // bas, à gauche
const SOLEIL = [1.778, 1.424, 0.998]; // chaud
const CIEL = [0.075, 0.097, 0.147]; // froid
const REBOND = [0.25, 0.21, 0.17]; // dans les creux, le ciel est remplacé par la lumière que renvoient les pièces voisines
// La couleur propre des passes de Blender est éclairée par un ciel blanc uniforme : les creux du bouquet y sont plus
// sombres. Ici, l'occlusion vient de cartes de profondeur vues de plusieurs côtés (un atlas).
const VUES = 16;
const T_VUE = 512;
const VERS = Array.from({ length: VUES }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / VUES;
  const a = i * 2.3999632 + 0.6;
  const q = Math.sqrt(1 - y * y);
  return new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
});
const Y_VASE = 0.03;
const PIED = 1078 / 1125; // où se pose le vase (pour la table d'une toile sans vase)
const TOILES_GARDEES = 8;

// ------------------------------------------------------------------------------------------------ les quatre passes
const SOMMETS = /* glsl */ `
in vec4 color;
uniform mat3 uChineM, uMailleM;
out vec3 vN, vMonde, vTeinte;
out vec2 vChine, vMaille;
void main() {
  vec4 m = modelMatrix * vec4(position, 1.0);
  vMonde = m.xyz;
  vN = mat3(modelMatrix) * normal;
  #ifdef AVEC_SOMMETS
    vTeinte = color.rgb;
  #else
    vTeinte = vec3(1.0);
  #endif
  vChine = (uChineM * vec3(uv, 1.0)).xy;
  vMaille = (uMailleM * vec3(uv, 1.0)).xy;
  gl_Position = projectionMatrix * viewMatrix * m;
}`;
const FRAGMENTS = /* glsl */ `
precision highp float;
precision highp int;
layout(location = 0) out vec4 oAlbedo;
layout(location = 1) out vec4 oLumiere;
layout(location = 2) out vec4 oForme;
in vec3 vN, vMonde, vTeinte;
in vec2 vChine, vMaille;
uniform vec3 uCouleur, uSoleil, uCiel, uRebond, uSoleilDir;
uniform sampler2D uChine, uMaille, uOmbre, uVues;
uniform mat4 uOmbreM, uVuesM[VUES];
uniform vec3 uVers[VUES];
uniform vec2 uPiece;
uniform float uOmbreRayon, uVoile;
vec3 srgb(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float profondeur(vec4 t) { return dot(t, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }
// Part du ciel (uniforme) que voit ce point : une carte de profondeur par direction, rangées quatre par quatre.
float cielVu(vec3 p, vec3 n, float tour) {
  float somme = 0.0;
  float total = 0.0;
  for (int i = 0; i < VUES; i++) {
    float w = dot(n, uVers[i]);
    if (w <= 0.05) continue;
    vec3 s = (uVuesM[i] * vec4(p + n * 0.012, 1.0)).xyz * 0.5 + 0.5;
    vec2 coin = vec2(float(i & 3), float(i >> 2));
    float a = tour + float(i);
    float vu = 0.0;
    for (int k = 0; k < 3; k++) {
      vec2 d = 0.0045 * vec2(cos(a + 2.0944 * float(k)), sin(a + 2.0944 * float(k)));
      vu += step(s.z - 0.0025, profondeur(textureLod(uVues, (clamp(s.xy + d, 0.002, 0.998) + coin) * 0.25, 0.0)));
    }
    somme += w * vu / 3.0;
    total += w;
  }
  return total > 0.0 ? somme / total : 1.0;
}
void main() {
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 nv = mat3(viewMatrix) * n;
  // Couleur propre : la teinte de la laine, ses creux (cuits dans les sommets), ses mailles et son fil chiné, et le voile
  // clair du duvet vu de biais (la couleur propre des passes de Blender le contient).
  float tour = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 c = uCouleur * vTeinte * mix(vec3(1.0), texture(uMaille, vMaille).rgb, 0.7) * mix(vec3(1.0), texture(uChine, vChine).rgb, 0.35);
  float face = abs(normalize(nv).z);
  c = c * 0.9 + uVoile * (0.043 + 0.127 * (1.0 - face));
  float ciel = cielVu(vMonde, n, tour);
  c *= mix(1.0, ciel, 0.5);
  // Lumière : matière blanche mate, soleil chaud à ombres portées, ciel froid (et rebond dans les creux).
  float ns = max(0.0, dot(n, uSoleilDir));
  float vu = 1.0;
  if (ns > 0.0) {
    vec4 q = uOmbreM * vec4(vMonde + n * 0.008, 1.0);
    vec3 s = q.xyz * 0.5 + 0.5;
    float somme = 0.0;
    for (int k = 0; k < 16; k++) {
      float a = float(k) * 2.3999632 + tour;
      vec2 d = sqrt((float(k) + 0.5) / 16.0) * uOmbreRayon * vec2(cos(a), sin(a));
      somme += step(s.z - 0.0012, profondeur(textureLod(uOmbre, s.xy + d, 0.0)));
    }
    vu = somme / 16.0;
  }
  oAlbedo = vec4(srgb(c), 1.0);
  oLumiere = vec4(srgb(mix(uRebond, uCiel, ciel) + uSoleil * ns * vu), 1.0);
  // Normales dans le repère de la caméra, encodées comme dans les passes de référence (sRGB) ; pièce sur deux octets.
  oForme = vec4(srgb(vec3(0.5 + 0.5 * nv.xy, 0.0)).xy, uPiece);
}`;
const SOMMETS_OMBRE = /* glsl */ `
void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAGMENTS_OMBRE = /* glsl */ `
precision highp float;
void main() {
  vec4 e = fract(gl_FragCoord.z * vec4(1.0, 255.0, 65025.0, 16581375.0));
  gl_FragColor = e - e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
}`;

function creerPasses(renderer, verts) {
  const blanc = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  blanc.needsUpdate = true;
  const communs = {
    uSoleil: { value: new THREE.Vector3(...SOLEIL) },
    uCiel: { value: new THREE.Vector3(...CIEL) },
    uRebond: { value: new THREE.Vector3(...REBOND) },
    uSoleilDir: { value: SOLEIL_DIR },
    uOmbre: { value: null },
    uOmbreM: { value: new THREE.Matrix4() },
    uOmbreRayon: { value: 0.0042 },
    uVues: { value: null },
    uVuesM: { value: VERS.map(() => new THREE.Matrix4()) },
    uVers: { value: VERS },
  };
  const matieres = new Map(); // matière de laine -> matière des passes
  // Le vert du modèle : celui des tiges pour tout le feuillage (les passes de Blender), plus profond que celui des feuilles
  // du site ; le peintre en tire ses verts sombres.
  const teinteDe = (source) => {
    const [feuille, tige] = verts();
    return feuille && source.color?.equals(feuille) ? tige : source.color || new THREE.Color('#808080');
  };
  function matierePasse(source, avecSommets) {
    const cle = `${source.uuid}|${avecSommets}`;
    if (!matieres.has(cle)) {
      matieres.set(cle, new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: SOMMETS,
        fragmentShader: FRAGMENTS,
        side: THREE.DoubleSide,
        defines: { VUES, ...(avecSommets && { AVEC_SOMMETS: 1 }) },
        uniforms: {
          ...communs,
          uCouleur: { value: teinteDe(source) },
          uChine: { value: source.map || blanc },
          uChineM: { value: source.map?.matrix || new THREE.Matrix3() },
          uMaille: { value: source.aoMap || blanc },
          uMailleM: { value: source.aoMap?.matrix || new THREE.Matrix3() },
          uVoile: { value: source.normalScale?.x > 1 ? 1 : 0.65 }, // le gros tricot du vase accroche plus de lumière
          uPiece: { value: new THREE.Vector2() },
        },
      }));
      for (const t of [source.map, source.aoMap]) t?.updateMatrix();
    }
    return matieres.get(cle);
  }
  const matOmbre = new THREE.ShaderMaterial({ vertexShader: SOMMETS_OMBRE, fragmentShader: FRAGMENTS_OMBRE, side: THREE.DoubleSide });
  const T_OMBRE = 2048;
  const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
  let rtOmbre = null;
  let rtVues = null;
  let rt = null;
  // Toutes les pièces en une seule géométrie (positions) : une carte de profondeur ne coûte qu'un appel de dessin.
  function silhouette(scene) {
    const geos = [];
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', o.geometry.attributes.position.clone());
      if (o.geometry.index) g.setIndex(o.geometry.index);
      else g.setIndex([...Array(o.geometry.attributes.position.count).keys()]);
      geos.push(g.applyMatrix4(o.matrixWorld));
    });
    const s = new THREE.Scene();
    if (geos.length) {
      const m = new THREE.Mesh(mergeGeometries(geos, false), matOmbre);
      m.frustumCulled = false;
      s.add(m);
    }
    return s;
  }

  // Rend le modèle (une scène) en L x H et lit les passes.
  return function rendre(scene, vaseCorps, L, H) {
    // Chaque objet est une pièce : son identifiant (de 1 à 65535) passe dans l'uniforme de la matière.
    let n = 0;
    const vase = [];
    const noms = []; // pour les essais
    const neufs = new Set(); // pièces qui viennent d'être choisies (le geste)
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const id = ++n;
      noms[id] = `${o.name || (o.userData.tigeLaine ? 'tige' : '?')}|#${o.material.color?.getHexString() || '?'}`;
      if (o === vaseCorps) vase.push(id);
      if (o.userData.neuf) neufs.add(id);
      const m = matierePasse(o.material, Boolean(o.geometry.attributes.color));
      o.material = m;
      o.onBeforeRender = (_r, _s, _c, _g, mat) => {
        mat.uniforms.uPiece.value.set((id & 255) / 255, (id >> 8) / 255);
        mat.uniformsNeedUpdate = true;
      };
    });
    const cam = new THREE.PerspectiveCamera(CAMERA.champ, L / H, 0.5, 40);
    const cible = new THREE.Vector3(...CAMERA.cible);
    cam.position.set(Math.sin(CAMERA.azimut) * Math.cos(CAMERA.hauteur), Math.sin(CAMERA.hauteur), Math.cos(CAMERA.azimut) * Math.cos(CAMERA.hauteur)).multiplyScalar(CAMERA.distance).add(cible);
    cam.lookAt(cible);
    cam.updateMatrixWorld();
    const centre = new THREE.Vector3(0.1, 1.3, 0);
    const vueDe = (dir) => {
      const c = new THREE.OrthographicCamera(-1.65, 1.65, 1.65, -1.65, 0.5, 9);
      c.position.copy(dir).multiplyScalar(5).add(centre);
      c.lookAt(centre);
      c.updateMatrixWorld();
      return c;
    };
    const camO = vueDe(SOLEIL_DIR);
    const sil = silhouette(scene);

    rtOmbre ||= new THREE.WebGLRenderTarget(T_OMBRE, T_OMBRE, nearest);
    rtVues ||= new THREE.WebGLRenderTarget(T_VUE * 4, T_VUE * 4, nearest);
    rt ||= new THREE.WebGLRenderTarget(L, H, { count: 3, ...nearest });
    const avant = renderer.getRenderTarget();
    const couleur = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    const tampons = [0, 1, 2].map(() => new Uint8Array(L * H * 4));
    try {
      renderer.setRenderTarget(rtOmbre);
      renderer.setClearColor(0xffffff, 1);
      renderer.clear();
      renderer.render(sil, camO);
      communs.uOmbre.value = rtOmbre.texture;
      communs.uOmbreM.value.multiplyMatrices(camO.projectionMatrix, camO.matrixWorldInverse);
      for (let i = 0; i < VUES; i++) {
        const c = vueDe(VERS[i]);
        rtVues.viewport.set((i & 3) * T_VUE, (i >> 2) * T_VUE, T_VUE, T_VUE);
        rtVues.scissor.copy(rtVues.viewport);
        rtVues.scissorTest = true;
        renderer.setRenderTarget(rtVues);
        renderer.render(sil, c);
        communs.uVuesM.value[i].multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      }
      communs.uVues.value = rtVues.texture;
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, cam);
      tampons.forEach((t, i) => renderer.readRenderTargetPixels(rt, 0, 0, L, H, t, undefined, i));
    } finally {
      renderer.setRenderTarget(avant);
      renderer.setClearColor(couleur, alpha);
      sil.traverse((o) => o.geometry?.dispose());
      // Rien ne reste dans la mémoire de la carte graphique entre deux toiles (téléphone).
      for (const x of [rtOmbre, rtVues, rt]) x.dispose();
    }
    // Les lignes de WebGL vont de bas en haut ; l'identifiant est sur les deux derniers octets de la troisième passe.
    const id = new Uint16Array(L * H);
    const [albedo, lumiere, normales] = tampons.map((t) => {
      const r = new Uint8Array(t.length);
      for (let y = 0; y < H; y++) r.set(t.subarray((H - 1 - y) * L * 4, (H - y) * L * 4), y * L * 4);
      return r;
    });
    for (let i = 0; i < L * H; i++) id[i] = normales[4 * i + 2] | (normales[4 * i + 3] << 8);
    let neuf = null; // pour le geste : 0 le fond, 1 une pièce déjà là, 2 une nouvelle pièce
    if (neufs.size) {
      neuf = new Uint8Array(L * H);
      for (let i = 0; i < L * H; i++) if (albedo[4 * i + 3]) neuf[i] = neufs.has(id[i]) ? 2 : 1;
    }
    return { l: L, h: H, albedo, lumiere, normales, id, vase, noms, neuf, pied: PIED };
  };
}

// ------------------------------------------------------------------------------------------------ le chevalet
const empreinte = (texte) => {
  let h = 2166136261;
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 16777619);
  return h >>> 0;
};
// Le geste (après la pose) : la fleur s'efface en fondu, puis ses touches reviennent, couche après couche.
const FONDU = 450; // ms
const DUREE_GESTE = 3200; // ms
const PART_COUCHE = [0.2, 0.22, 0.22, 0.2, 0.16]; // part du temps de chaque couche (grosses touches d'abord)

export function creerChevalet({ renderer, laine, reglages, calme = false, debug = false }) {
  const rendrePasses = creerPasses(renderer, () => laine().verts());
  const P = new URLSearchParams(location.search);
  // ?toile=0.75 : toile plus petite (essais de vitesse ; tout suit, touches comprises).
  const ech = Math.min(1, Math.max(0.3, Number(P.get('toile')) || 1));
  // ?teinte=1 : variante d'essai (une couleur vive garde sa teinte en plein soleil au lieu de tirer vers le jaune).
  const teinte = Math.min(1, Math.max(0, Number(P.get('teinte')) || 0));
  const L = Math.round(PASSES_L * ech);
  const H = Math.round(PASSES_H * ech);
  const taille = tailleToile(L, H);

  // ---------- L'élément à l'écran ----------
  const el = document.createElement('div');
  el.id = 'toile';
  el.className = 'toile';
  el.hidden = true;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', 'Le bouquet de la semaine, peint sur une toile');
  const creerCanevas = () => {
    const c = document.createElement('canvas');
    c.width = taille.W;
    c.height = taille.H;
    return c;
  };
  const canevas = creerCanevas();
  const ctx = canevas.getContext('2d');
  ctx.fillStyle = 'rgb(233, 220, 194)'; // fond d'impression crème
  ctx.fillRect(0, 0, taille.W, taille.H);
  // Le voile : la toile d'avant, qui s'efface en fondu au début du geste.
  const voile = creerCanevas();
  voile.className = 'toile-voile';
  voile.hidden = true;
  const attente = document.createElement('span');
  attente.className = 'toile-attente';
  attente.textContent = 'Le peintre prépare ses couleurs…';
  attente.hidden = true;
  el.append(canevas, voile, attente);
  document.querySelector('.couche.papier').after(el);
  let badge = null;
  const lignesBadge = ['', ''];
  if (debug) {
    badge = document.createElement('div');
    badge.className = 'toile-temps';
    badge.hidden = true;
    document.body.appendChild(badge);
  }
  function ecrireBadge(i, texte) {
    if (!badge) return;
    lignesBadge[i] = texte;
    badge.textContent = lignesBadge.filter(Boolean).join('\n');
    badge.hidden = el.hidden;
  }

  // ---------- Les compositions ----------
  // Une composition { ligne, vase, elements, nouveaux, vaseNouveau } : les éléments dans l'ordre des jours (la même toile
  // quel que soit l'ordre des choix) ; nouveaux (et vaseNouveau) : ce qui vient d'être choisi, pour le geste.
  function normaliser({ ligne, vase = null, elements = [], nouveaux = [], vaseNouveau = false }) {
    const cles = new Set(nouveaux.map((e) => JSON.stringify(e)));
    const tous = vase ? [...elements].sort((a, b) => rangElement(a) - rangElement(b)) : [];
    const c = { ligne, vase, elements: tous, vaseNouveau: Boolean(vase && vaseNouveau), nouveaux: tous.filter((e) => cles.has(JSON.stringify(e))) };
    c.cle = JSON.stringify([ligne, vase, tous]);
    c.neuf = c.vaseNouveau ? 'vase' : c.nouveaux.map(rangElement).join();
    return c;
  }
  const cleDe = (c, sans) => (sans ? `${c.cle}|sans ${c.neuf}` : c.cle);
  const graineDe = (c) => empreinte(`${c.ligne}|${c.vase || ''}`);

  // ---------- Le modèle ----------
  // sans : le modèle sans ce qui vient d'être choisi (les autres pièces à leur place définitive).
  function construireModele({ ligne, vase, elements, nouveaux, vaseNouveau }, sans) {
    const d = DAHLIA[ligne];
    const scene = new THREE.Scene();
    const groupe = new THREE.Group();
    groupe.position.y = Y_VASE;
    scene.add(groupe);
    let corps = null;
    const aLiberer = [];
    if (vase) {
      const rr = { ...reglages, ligne, vase, vaseMotif: SILHOUETTES[vase].motif, ...couleursVase(ligne, vase), couleurExterieur: d.exterieur, couleurCoeur: d.coeur, couleurPointe: d.pointe };
      const v = construireVase(rr, creerAleatoire(reglages.graine * 31 + 5)); // sert de gabarit à la composition (pas rendu)
      const atelier = laine();
      atelier.modele(() => {
        const housse = atelier.espece(vase, rr.vaseCorps, rr.vaseMotifCouleur);
        corps = housse.children.find((o) => o.userData.zone === 'corps');
        groupe.add(housse);
        const b = construireBouquet(rr, creerAleatoire(reglages.graine * 17 + 3), DECOR, v, elements, undefined, atelier);
        b.position.y = v.userData.hauteur;
        groupe.add(b);
        // Pièces retirées par le dégagement : elles ne sont pas peintes.
        const caches = [];
        b.traverse((o) => { if (!o.visible) caches.push(o); });
        for (const o of caches) o.removeFromParent();
        const neufs = vaseNouveau ? [housse, b] : b.userData.groupesDe(nouveaux);
        for (const o of neufs) {
          if (sans) o.removeFromParent();
          else o.traverse((m) => { m.userData.neuf = true; });
        }
      });
      aLiberer.push(v);
    }
    scene.updateMatrixWorld(true);
    return { scene, corps, aLiberer };
  }
  function liberer(objets) {
    for (const objet of objets) {
      objet.traverse((o) => {
        if (o.geometry && !o.geometry.userData.partage) o.geometry.dispose();
        if (o.material && !o.material.userData.partage && !o.material.uniforms?.uPiece) {
          o.material.uniforms?.uMasque?.value.dispose();
          o.material.dispose();
        }
      });
    }
  }
  function passes(c, sans = false) {
    const t0 = performance.now();
    const { scene, corps, aLiberer } = construireModele(c, sans);
    const t1 = performance.now();
    const modele = rendrePasses(scene, corps, L, H);
    liberer([scene, ...aLiberer]);
    modele.temps = { modele: Math.round(t1 - t0), passes: Math.round(performance.now() - t1) };
    return modele;
  }

  // ---------- Le peintre (ouvrier) ----------
  let ouvrier = null;
  let numero = 0;
  const SANS_OUVRIER = P.get('ouvrier') === '0'; // essais : le peintre sur la page
  function appelerOuvrier() {
    if (SANS_OUVRIER) return null;
    try {
      ouvrier ||= new Worker(new URL('./peintre.js', import.meta.url), { type: 'module' });
    } catch (e) {
      ouvrier = null;
    }
    return ouvrier;
  }
  function peindreAilleurs(modele, reglagesPeintre) {
    return new Promise((ok, non) => {
      const n = ++numero;
      const surPlace = () => setTimeout(() => { try { ok(peindre(modele, reglagesPeintre)); } catch (e) { non(e); } }, 0);
      if (!appelerOuvrier()) {
        surPlace();
        return;
      }
      ouvrier.onmessage = ({ data }) => {
        if (data.n !== n) return;
        if (data.erreur) non(new Error(data.erreur));
        else ok(data);
      };
      // Vieux navigateur (pas d'ouvrier en module) : le peintre travaille sur la page elle-même.
      ouvrier.onerror = (e) => {
        e.preventDefault?.();
        ouvrier?.terminate();
        ouvrier = null;
        surPlace();
      };
      const { l, h, albedo, lumiere, normales, id, vase, pied } = modele;
      ouvrier.postMessage({ n, modele: { l, h, albedo, lumiere, normales, id, vase, pied }, reglages: reglagesPeintre });
    });
  }

  // ---------- Les toiles : une à la fois, la plus attendue d'abord ----------
  // Une toile gardée : { image (ImageData), traits, grain, neuf (classes des pixels), pour (ce qui était nouveau) }.
  const toiles = new Map();
  const file = []; // travaux { cle, c, sans, priorite, promesse, ok, non }
  let enCours = null;
  // priorite : 2 = à l'écran, 1 = pour le geste qui va venir, 0 = petites images.
  function obtenir(c, { sans = false, priorite = 0 } = {}) {
    const cle = cleDe(c, sans);
    const noter = !sans && Boolean(c.neuf);
    const t = toiles.get(cle);
    if (t && (!noter || t.pour === c.neuf)) {
      toiles.delete(cle);
      toiles.set(cle, t); // la plus récente
      return Promise.resolve(t);
    }
    const deja = enCours?.cle === cle && (!noter || enCours.c.neuf === c.neuf) ? enCours : file.find((j) => j.cle === cle && (!noter || j.c.neuf === c.neuf));
    if (deja) {
      deja.priorite = Math.max(deja.priorite, priorite);
      deja.petite ||= priorite === 0;
      return deja.promesse;
    }
    const j = { cle, c, sans, priorite, petite: priorite === 0 };
    j.promesse = new Promise((ok, non) => Object.assign(j, { ok, non }));
    file.push(j);
    travailler();
    return j.promesse;
  }
  async function travailler() {
    if (enCours) return;
    while (file.length) {
      file.sort((a, b) => b.priorite - a.priorite);
      const j = file.shift();
      enCours = j;
      try {
        const t = await fabriquer(j);
        toiles.set(j.cle, t);
        while (toiles.size > TOILES_GARDEES) toiles.delete(toiles.keys().next().value);
        j.ok(t);
      } catch (e) {
        j.non(e);
      }
      enCours = null;
    }
  }
  async function fabriquer({ cle, c, sans }) {
    appelerOuvrier(); // il se charge pendant que le modèle se rend
    await new Promise((ok) => setTimeout(ok, 30)); // l'écran se met à jour d'abord
    const noter = !sans && Boolean(c.neuf);
    const t0 = performance.now();
    const modele = passes(c, sans);
    const tm = modele.temps;
    const t1 = performance.now();
    const res = await peindreAilleurs(modele, { graine: graineDe(c), teinte, noter });
    const total = Math.round(performance.now() - t0);
    const nb = res.touches.reduce((s, t) => s + t.touches, 0);
    const mesure = { cle, sans, total, modele: tm.modele, passes: tm.passes, peinture: res.temps, echange: Math.round(performance.now() - t1) - res.temps.total, touches: res.touches, nb, taille: [res.W, res.H], ouvrier: Boolean(ouvrier) };
    window.__toile.mesures.push(mesure);
    if (!sans) {
      window.__toile.derniere = mesure;
      ecrireBadge(0, `toile ${res.W} × ${res.H} : ${total} ms\nmodèle ${tm.modele} · passes ${tm.passes} · peinture ${res.temps.total} ms\n${nb.toLocaleString('fr-FR')} touches`);
    }
    return { image: new ImageData(res.octets, res.W, res.H), traits: res.traits, grain: res.grain, neuf: noter ? modele.neuf : null, pour: noter ? c.neuf : '' };
  }

  // ---------- L'affichage ----------
  let voulue = null; // composition demandée
  let montree = ''; // clé de la toile affichée
  let minuteurAttente = 0;
  let quandEchec = null;
  function attendre(oui) {
    clearTimeout(minuteurAttente);
    if (oui) minuteurAttente = setTimeout(() => { attente.hidden = false; }, 350);
    else attente.hidden = true;
  }
  function poserToile(t, cle) {
    ctx.putImageData(t.image, 0, 0);
    montree = cle;
    attendre(false);
    el.dataset.prete = '1';
  }
  function echouer(e) {
    attendre(false);
    console.warn('atelier du peintre : toile impossible', e);
    quandEchec?.(e);
  }
  async function afficherVoulue(c) {
    if (toiles.has(c.cle)) poserToile(toiles.get(c.cle), c.cle);
    else {
      delete el.dataset.prete;
      attendre(true);
    }
    try {
      const t = await obtenir(c, { priorite: 2 });
      if (voulue !== c) return;
      if (montree !== c.cle) poserToile(t, c.cle);
      // Un essai : le peintre prépare aussi la même toile sans la nouvelle fleur, pour le geste qui suivra peut-être.
      if (c.neuf && !calme) {
        setTimeout(() => {
          if (voulue === c) obtenir(c, { sans: true, priorite: 1 }).then(() => voulue === c && preparerJeu(c)).catch(() => {});
        }, 120);
      }
    } catch (e) {
      if (voulue === c) echouer(e);
    }
  }

  // ---------- Le geste ----------
  let jeuPret = null; // { cle, neuf, g }
  let geste = null; // { promesse, finir }
  function preparerJeu(c) {
    if (jeuPret?.cle === c.cle && jeuPret.neuf === c.neuf) return jeuPret.g;
    const avec = toiles.get(c.cle);
    const sans = toiles.get(cleDe(c, true));
    if (!avec?.traits || avec.pour !== c.neuf || !sans) return null;
    const g = preparerGeste({ ...taille, l: L, sans: sans.image.data, avec: avec.image.data, neuf: avec.neuf, traits: avec.traits, grain: avec.grain });
    jeuPret = { cle: c.cle, neuf: c.neuf, g };
    return g;
  }
  function lancerGeste(c) {
    const moi = { termine: false, raf: 0 };
    moi.promesse = new Promise((ok) => { moi.ok = ok; });
    moi.finir = () => {
      if (moi.termine) return;
      moi.termine = true;
      cancelAnimationFrame(moi.raf);
      clearTimeout(moi.minuteur);
      window.removeEventListener('pointerdown', moi.finir, true);
      voile.hidden = true;
      if (geste === moi) geste = null;
      jeuPret = null; // ses pixels ont servi
      if (voulue === c) {
        if (toiles.has(c.cle)) poserToile(toiles.get(c.cle), c.cle);
        else afficherVoulue(c);
      }
      moi.ok();
    };
    geste = moi;
    window.addEventListener('pointerdown', moi.finir, true); // un toucher termine tout de suite
    (async () => {
      try {
        if (!toiles.has(c.cle)) attendre(true);
        await Promise.all([obtenir(c, { priorite: 2 }), obtenir(c, { sans: true, priorite: 2 })]);
        if (moi.termine) return;
        attendre(false);
        const g = preparerJeu(c);
        if (g) jouer(g, c, moi);
        else moi.finir();
      } catch (e) {
        const demandee = voulue === c;
        moi.finir();
        if (demandee) echouer(e);
      }
    })();
  }
  function jouer(g, c, moi) {
    const image = new ImageData(g.image, g.W, g.H);
    voile.getContext('2d').drawImage(canevas, 0, 0);
    voile.style.transition = 'none';
    voile.style.opacity = '1';
    voile.hidden = false;
    ctx.putImageData(image, 0, 0);
    montree = '';
    delete el.dataset.prete;
    // Le temps de chaque couche présente.
    let total = 0;
    for (const p of g.paliers) total += PART_COUCHE[p.couche];
    let t = 0;
    for (const p of g.paliers) {
      p.t0 = t;
      t += PART_COUCHE[p.couche] / total;
      p.t1 = t;
    }
    const combien = (s) => {
      for (let i = g.paliers.length - 1; i >= 0; i--) {
        const p = g.paliers[i];
        if (s >= p.t0) return p.de + Math.floor((p.a - p.de) * Math.min(1, (s - p.t0) / (p.t1 - p.t0)));
      }
      return 0;
    };
    let fait = 0;
    let depart = 0;
    let avant = 0;
    let images = 0;
    let pire = 0;
    let lentes = 0;
    const pas = (maintenant) => {
      if (moi.termine) return;
      if (!depart) {
        depart = maintenant;
        voile.style.transition = `opacity ${FONDU}ms ease`;
        voile.style.opacity = '0';
      } else {
        images++;
        const d = maintenant - avant;
        pire = Math.max(pire, d);
        if (d > 34) lentes++;
      }
      avant = maintenant;
      const s = (maintenant - depart - FONDU * 0.9) / DUREE_GESTE;
      const cible = s <= 0 ? 0 : combien(Math.min(1, s));
      if (cible > fait) {
        rejouer(g, fait, cible);
        fait = cible;
        ctx.putImageData(image, 0, 0, ...g.cadre);
      }
      if (s >= 1) {
        const duree = maintenant - depart;
        const m = { ips: Math.round((images * 1000) / duree), pire: Math.round(pire), lentes, duree: Math.round(duree), touches: g.ordre.length, cadre: g.cadre };
        window.__toile.geste = m;
        ecrireBadge(1, `geste : ${m.ips} i/s · pire image ${m.pire} ms · ${m.touches.toLocaleString('fr-FR')} touches`);
        // La toile finale : un dernier fondu, imperceptible (quelques touches fines ont été laissées de côté).
        voile.getContext('2d').drawImage(canevas, 0, 0);
        voile.style.transition = 'none';
        voile.style.opacity = '1';
        ctx.putImageData(toiles.get(c.cle).image, 0, 0);
        moi.raf = requestAnimationFrame(() => {
          voile.style.transition = `opacity ${FONDU / 2}ms ease`;
          voile.style.opacity = '0';
          moi.minuteur = setTimeout(moi.finir, FONDU / 2);
        });
        return;
      }
      moi.raf = requestAnimationFrame(pas);
    };
    moi.raf = requestAnimationFrame(pas);
  }

  // ---------- Les petites images ----------
  // La toile réduite (deux réductions successives : plus net qu'une seule).
  const brouillon = creerCanevas();
  function reduite(t, l, h) {
    brouillon.getContext('2d').putImageData(t.image, 0, 0);
    let source = brouillon;
    let sl = taille.W;
    let sh = taille.H;
    while (sl > l * 2) {
      const c = document.createElement('canvas');
      c.width = Math.round(sl / 2);
      c.height = Math.round(sh / 2);
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(source, 0, 0, sl, sh, 0, 0, c.width, c.height);
      source = c;
      sl = c.width;
      sh = c.height;
    }
    const c = document.createElement('canvas');
    c.width = l;
    c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(source, 0, 0, sl, sh, 0, 0, l, h);
    return c;
  }
  const petites = new Map(); // clé -> dataURL
  async function petite(composition, cle, dessiner) {
    const c = normaliser(composition);
    const k = `${c.cle}|${cle}`;
    if (petites.has(k)) return petites.get(k);
    try {
      const t = await obtenir(c);
      const url = dessiner(t).toDataURL('image/png');
      petites.set(k, url);
      return url;
    } catch (e) {
      console.warn('atelier du peintre : petite image impossible', e);
      return null;
    }
  }
  // Miniature (petite vitrine, vitrine de la maison) : la toile dans une baguette de bois clair, posée au bas de l'image.
  // nuit : dans la vitrine de la maison, la lumière chaude éclaircit tout ; la toile y est assombrie d'avance.
  function miniature(composition, l, h, { nuit = false } = {}) {
    return petite(composition, `miniature ${l}x${h} ${nuit}`, (t) => {
      const bord = Math.max(2, Math.round(l * 0.035));
      const hh = Math.min(Math.round(h * 0.82), Math.floor(((l - 4 * bord) * taille.H) / taille.W));
      const ll = Math.round((hh * taille.W) / taille.H);
      const x = Math.round((l - ll) / 2);
      const y = h - hh - bord - 1;
      const c = document.createElement('canvas');
      c.width = l;
      c.height = h;
      const g = c.getContext('2d');
      const b = g.createLinearGradient(x - bord, y - bord, x + ll + bord, y + hh + bord);
      b.addColorStop(0, '#E0B983');
      b.addColorStop(0.5, '#C2925A');
      b.addColorStop(1, '#8F6338');
      g.fillStyle = b;
      g.fillRect(x - bord, y - bord, ll + 2 * bord, hh + 2 * bord);
      g.fillStyle = 'rgba(60, 35, 18, 0.55)';
      g.fillRect(x - 1, y - 1, ll + 2, hh + 2);
      g.drawImage(reduite(t, ll, hh), x, y);
      if (nuit) {
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = '#E6DBDA';
        g.fillRect(x, y, ll, hh);
        g.fillStyle = '#A98C74';
        for (const [bx, by, bl, bh] of [[x - bord, y - bord, ll + 2 * bord, bord], [x - bord, y + hh, ll + 2 * bord, bord], [x - bord, y, bord, hh], [x + ll, y, bord, hh]]) g.fillRect(bx, by, bl, bh);
      }
      return c;
    });
  }
  // La toile seule (le petit chevalet de la vitrine de la maison).
  const tableau = (composition, l) => petite(composition, `tableau ${l}`, (t) => reduite(t, l, Math.round((l * taille.H) / taille.W)));

  // ---------- Placement ----------
  // La toile entière tient dans la zone donnée (pixels de la fenêtre), avec une petite marge sur les côtés.
  function placer({ haut, bas, gauche = 0, droite = window.innerWidth, doux = false, marge = 12 }) {
    const l = Math.max(40, droite - gauche - 2 * marge);
    const h = Math.max(40, bas - haut);
    const k = Math.min(l / taille.W, h / taille.H);
    el.classList.toggle('doux', doux && !calme);
    el.style.width = `${(taille.W * k).toFixed(1)}px`;
    el.style.height = `${(taille.H * k).toFixed(1)}px`;
    el.style.translate = `${((gauche + droite) / 2 - (taille.W * k) / 2).toFixed(1)}px ${((haut + bas) / 2 - (taille.H * k) / 2).toFixed(1)}px`;
  }

  const chevalet = {
    // Demande la toile d'une composition { ligne, vase, elements, nouveaux, vaseNouveau } ; l'ancienne reste affichée pendant
    // que le peintre travaille (la toile d'une composition déjà peinte revient tout de suite). pose : ce qui est nouveau vient
    // d'être posé, il se peint sous les yeux (le geste ; jamais en mode calme).
    montrer(composition, { pose = false, siEchec = null } = {}) {
      geste?.finir();
      const c = normaliser(composition);
      // Les toiles attendues pour un essai abandonné ne sont plus voulues.
      for (let i = file.length - 1; i >= 0; i--) {
        if (file[i].priorite === 0 || file[i].c.cle === c.cle) continue;
        if (file[i].petite) file[i].priorite = 0; // une petite image l'attend toujours
        else file.splice(i, 1)[0].non(new Error('abandonnée'));
      }
      // Une autre semaine, ou la toute première toile : on repart d'une toile apprêtée plutôt que d'une autre toile.
      if (voulue && voulue.ligne !== c.ligne) {
        ctx.fillRect(0, 0, taille.W, taille.H);
        montree = '';
      }
      voulue = c;
      quandEchec = siEchec;
      if (pose && c.neuf && !calme) lancerGeste(c);
      else afficherVoulue(c);
    },
    // Le geste en cours : une promesse, tenue quand la fleur est peinte (ou qu'un toucher l'a terminé) ; sinon null.
    get geste() { return geste?.promesse || null; },
    finirGeste: () => geste?.finir(),
    afficher(visible) {
      if (!visible) geste?.finir();
      el.hidden = !visible;
      if (badge) badge.hidden = !visible || !badge.textContent;
    },
    placer,
    miniature,
    tableau,
    // La semaine du peintre est commencée : l'ouvrier s'installe et s'échauffe pendant qu'on regarde la maison.
    preparer() {
      appelerOuvrier()?.postMessage({ echauffement: true });
    },
    get prete() { return Boolean(voulue) && montree === voulue.cle; },
  };
  // Pour les essais (captures, mesures).
  window.__toile = { chevalet, canevas, mesures: [], geste: null, passesCourantes: (sans = false) => passes(voulue, sans), toiles };
  return chevalet;
}
