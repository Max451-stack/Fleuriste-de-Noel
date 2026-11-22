// Le chevalet de l'atelier du peintre (semaine 3, ligne III) : à l'écran du jour, une toile remplace la scène 3D.
//   1. le MODÈLE : le vase et le bouquet en laine, seuls (ni îlot ni maison), rendus hors écran avec une caméra fixe, en
//      quatre passes comme dans Blender (couleur propre, lumière, normales vues par la caméra, pièces) ;
//   2. le PEINTRE (js/peintre.js, dans un « ouvrier » pour ne pas figer la page) pose ses touches d'après ces passes ;
//   3. la toile s'affiche dans la zone libre de l'écran, à la place de la scène.
// Cadrage fixe : la même toile reçoit chaque jour sa nouvelle fleur. La graine vient du vase choisi (le choix qui commence
// la toile) : toile identique à chaque rechargement, et le mur ne bouge pas quand une fleur arrive.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { construireVase, SILHOUETTES } from './vase.js';
import { construireBouquet } from './bouquet.js';
import { couleursVase } from './reglages.js';
import { DECOR, DAHLIA } from './palettes.js';
import { creerAleatoire } from './aleatoire.js';
import { peindre, tailleToile, PASSES_L, PASSES_H } from './peintre.js';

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
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const id = ++n;
      noms[id] = `${o.name || (o.userData.tigeLaine ? 'tige' : '?')}|#${o.material.color?.getHexString() || '?'}`;
      if (o === vaseCorps) vase.push(id);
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
    return { l: L, h: H, albedo, lumiere, normales, id, vase, noms, pied: PIED };
  };
}

// ------------------------------------------------------------------------------------------------ le chevalet
const empreinte = (texte) => {
  let h = 2166136261;
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 16777619);
  return h >>> 0;
};

export function creerChevalet({ renderer, laine, reglages, calme = false, debug = false }) {
  const rendrePasses = creerPasses(renderer, () => laine().verts());
  // ?toile=0.75 : toile plus petite (essais de vitesse ; tout suit, touches comprises).
  const ech = Math.min(1, Math.max(0.3, Number(new URLSearchParams(location.search).get('toile')) || 1));
  // ?teinte=1 : variante d'essai (une couleur vive garde sa teinte en plein soleil au lieu de tirer vers le jaune).
  const teinte = Math.min(1, Math.max(0, Number(new URLSearchParams(location.search).get('teinte')) || 0));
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
  const canevas = document.createElement('canvas');
  canevas.width = taille.W;
  canevas.height = taille.H;
  const ctx = canevas.getContext('2d');
  ctx.fillStyle = 'rgb(233, 220, 194)'; // fond d'impression crème
  ctx.fillRect(0, 0, taille.W, taille.H);
  const attente = document.createElement('span');
  attente.className = 'toile-attente';
  attente.textContent = 'Le peintre prépare ses couleurs…';
  attente.hidden = true;
  el.append(canevas, attente);
  document.querySelector('.couche.papier').after(el);
  let badge = null;
  if (debug) {
    badge = document.createElement('div');
    badge.className = 'toile-temps';
    badge.hidden = true;
    document.body.appendChild(badge);
  }

  // ---------- Le modèle ----------
  function construireModele({ ligne, vase, elements }) {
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
  function passes(composition) {
    const t0 = performance.now();
    const { scene, corps, aLiberer } = construireModele(composition);
    const t1 = performance.now();
    const modele = rendrePasses(scene, corps, L, H);
    liberer([scene, ...aLiberer]);
    modele.temps = { modele: Math.round(t1 - t0), passes: Math.round(performance.now() - t1) };
    return modele;
  }

  // ---------- Le peintre (ouvrier) ----------
  let ouvrier = null;
  let enCours = null; // composition en train d'être peinte
  let numero = 0;
  const SANS_OUVRIER = new URLSearchParams(location.search).get('ouvrier') === '0'; // essais : le peintre sur la page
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

  // ---------- Les toiles ----------
  const toiles = new Map(); // clé de composition -> ImageData (les dernières)
  let voulue = null; // composition demandée
  let montree = ''; // clé de la toile affichée
  let minuteurAttente = 0;
  const cleDe = (c) => JSON.stringify([c.ligne, c.vase, c.elements]);
  const graineDe = (c) => empreinte(`${c.ligne}|${c.vase || ''}`);

  function afficherToile(cle) {
    ctx.putImageData(toiles.get(cle), 0, 0);
    montree = cle;
    clearTimeout(minuteurAttente);
    attente.hidden = true;
    el.dataset.prete = '1';
  }
  async function travailler() {
    if (enCours) return;
    while (voulue && cleDe(voulue) !== montree) {
      const c = voulue;
      const cle = cleDe(c);
      if (toiles.has(cle)) {
        afficherToile(cle);
        break;
      }
      enCours = c;
      delete el.dataset.prete;
      clearTimeout(minuteurAttente);
      minuteurAttente = setTimeout(() => { attente.hidden = false; }, 350);
      try {
        appelerOuvrier(); // il se charge pendant que le modèle se rend
        await new Promise((ok) => setTimeout(ok, 30)); // l'écran se met à jour d'abord
        const t0 = performance.now();
        const modele = passes(c);
        const { temps: tm } = modele;
        delete modele.temps;
        const t1 = performance.now();
        const res = await peindreAilleurs(modele, { graine: graineDe(c), teinte });
        const total = Math.round(performance.now() - t0);
        toiles.set(cle, new ImageData(res.octets, res.W, res.H));
        while (toiles.size > TOILES_GARDEES) toiles.delete(toiles.keys().next().value);
        const nb = res.touches.reduce((s, t) => s + t.touches, 0);
        const mesure = { cle, total, modele: tm.modele, passes: tm.passes, peinture: res.temps, echange: Math.round(performance.now() - t1) - res.temps.total, touches: res.touches, nb, taille: [res.W, res.H], ouvrier: Boolean(ouvrier) };
        (window.__toile.mesures ||= []).push(mesure);
        window.__toile.derniere = mesure;
        if (badge) {
          badge.hidden = false;
          badge.textContent = `toile ${res.W} × ${res.H} : ${total} ms\nmodèle ${tm.modele} · passes ${tm.passes} · peinture ${res.temps.total} ms\n${nb.toLocaleString('fr-FR')} touches`;
        }
        enCours = null;
        if (voulue && cleDe(voulue) === cle) afficherToile(cle);
      } catch (e) {
        enCours = null;
        clearTimeout(minuteurAttente);
        attente.hidden = true;
        console.warn('atelier du peintre : toile impossible', e);
        quandEchec?.(e);
        return;
      }
    }
  }
  let quandEchec = null;

  // ---------- Placement ----------
  // La toile entière tient dans la zone donnée (pixels de la fenêtre), avec une petite marge sur les côtés.
  function placer({ haut, bas, gauche = 0, droite = window.innerWidth, doux = false, marge = 12 }) {
    const l = Math.max(40, droite - gauche - 2 * marge);
    const h = Math.max(40, bas - haut);
    const k = Math.min(l / taille.W, h / taille.H);
    el.classList.toggle('doux', doux && !calme);
    el.style.width = `${(taille.W * k).toFixed(1)}px`;
    el.style.height = `${(taille.H * k).toFixed(1)}px`;
    el.style.left = `${((gauche + droite) / 2 - (taille.W * k) / 2).toFixed(1)}px`;
    el.style.top = `${((haut + bas) / 2 - (taille.H * k) / 2).toFixed(1)}px`;
  }

  const chevalet = {
    // Demande la toile d'une composition { ligne, vase, elements } ; l'ancienne reste affichée pendant que le peintre
    // travaille (la toile d'une composition déjà peinte revient tout de suite).
    montrer(composition, siEchec = null) {
      voulue = { ligne: composition.ligne, vase: composition.vase || null, elements: composition.vase ? [...composition.elements] : [] };
      quandEchec = siEchec;
      // Une autre semaine, ou la toute première toile : on repart d'une toile apprêtée plutôt que d'une autre toile.
      if (montree && JSON.parse(montree)[0] !== voulue.ligne) {
        ctx.fillRect(0, 0, taille.W, taille.H);
        montree = '';
      }
      if (toiles.has(cleDe(voulue))) afficherToile(cleDe(voulue));
      else travailler();
    },
    afficher(visible) {
      el.hidden = !visible;
      if (badge) badge.hidden = !visible || !badge.textContent;
    },
    placer,
    // La semaine du peintre est commencée : l'ouvrier s'installe et s'échauffe pendant qu'on regarde la maison.
    preparer() {
      appelerOuvrier()?.postMessage({ echauffement: true });
    },
    passes, // pour les essais (captures des passes)
    get prete() { return Boolean(voulue) && montree === cleDe(voulue); },
  };
  window.__toile = { chevalet, canevas, mesures: [], passesCourantes: () => passes(voulue) }; // pour les essais (captures)
  return chevalet;
}
