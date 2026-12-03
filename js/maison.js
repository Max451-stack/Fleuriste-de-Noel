// La maison du fleuriste, un soir d'hiver : l'écran d'accueil du calendrier (prototype).
// La façade porte les 24 jours (6 fenêtres sur 4 étages), la boutique et sa vitrine aux 4 vases au rez-de-chaussée.
// Formes simples et douces, éclairage de nuit propre à cette scène : lune froide,
// ambiance bleue, halos chauds (fenêtres, vitrine, lanternes) calculés dans le shader, sans lumière dynamique.
// Ce module n'utilise PAS les uniformes partagés U de materiaux.js : il ne peut pas dérégler les scènes du jour.
//
// API pour l'intégration (le reste est interne) :
//   construireMaison({ etats, graine, ferme, lapin, chevalet, pancarte, myosotisSurprise }) -> THREE.Group
//     etats : 24 objets { jour, etat: 'futur'|'jour'|'passe', ligne: 'I'..'IV', couleur?: '#hex', surprise?: bool }
//     ferme : avant le 1er décembre (volets fermés, vitrine tamisée, lapin assis près de la pancarte)
//     lapin : 1 par défaut (validé le 2026-11-19), 2 ou 3 pour les variantes, 0 ou null pour aucun
//     chevalet : null | 'vitrine' | 'grenier' ; pancarte : 'mot' (Ouvert/Fermé, seul mode gardé)
//     fleursApercu : fleurs des jardinières en panneaux (userData.fleurs à remplir) ; echelleFleur, lumierePassee : réglages
//     Le groupe rendu porte userData = { cellules, triangles, dim, lapin } :
//       cellules : pour chaque jour, centre et demi-taille de sa fenêtre (zones de toucher) ;
//       lapin : groupe du lapin avec userData.toucher(), animer(dt), figer(pose), etat(), triangles.
//     La pancarte est l'objet nommé 'pancarte' (userData.texte = phrase complète, pour une bulle HTML).
//   UN : uniformes de la scène de nuit (uTemps à avancer chaque image ; uMouvement = 0 pour « réduire les animations »).
//   etatsDemo(jour), caseDuJour(jour), decoder(b64), VARIANTES_LAPIN, DIM.
//   demarrerDemo(...) : page d'essai maison.html seulement (renderer, caméra, toucher) ; à remplacer par l'intégration.

import * as THREE from 'three';
import { creerAleatoire } from './aleatoire.js';
import { PALETTES, VASES } from './palettes.js';

// ---------- Dimensions (une unité ≈ largeur d'une fenêtre ouverte x 3) ----------

export const DIM = {
  largeur: 2.0, // façade
  profondeur: 1.4,
  hautBoutique: 0.78,
  hautEtage: 0.5,
  avancee: 0.03, // encorbellement : chaque étage dépasse un peu celui du dessous
  fenetre: { l: 0.23, h: 0.29 },
  volet: 0.115,
  haussePignon: 0.95,
};
const COLONNES = 6;
const ETAGES = 4;
const LARGEUR_COLONNE = DIM.largeur / COLONNES;

// Couleurs de départ (docs/pepiniere.md), converties en linéaire par THREE.Color.
const COUL = {
  platre: '#F2DFC2', platreOmbre: '#D9C8AE', colombage: '#5E3E2A', volet: '#86A382', voletSombre: '#759270',
  porte: '#3F5E4A', toit: '#8C4A3A', brique: '#9C5A44', neige: '#F4F1EC', neigeOmbre: '#C9D3E6',
  pierre: '#7E7A86', mousse: '#5E7A4A', terre: '#6E4A33', roche: '#4E4856', bois: '#7A5236',
  sapin: '#2F5D3A', sapinClair: '#3F7048', baie: '#B0302E', kraft: '#C9A26B', creme: '#F1E4C8',
  lumiere: '#FFC56B', lumiereChaude: '#FFB04A', vitreFermee: '#2E3758', laiton: '#C89848',
  rougeGorgeDos: '#7A5A3E', rougeGorgeGorge: '#E2733A',
};
const col = (hex) => new THREE.Color(hex);

// ---------- Matériaux de nuit ----------

const MAX_CHAUDS = 12;

export const UN = {
  uTemps: { value: 0 },
  uLuneDir: { value: new THREE.Vector3(-0.36, 0.8, 0.48).normalize() },
  uLuneCouleur: { value: new THREE.Color('#7F93C8').multiplyScalar(0.46) },
  uCielNuit: { value: new THREE.Color('#465484').multiplyScalar(0.55) },
  uSolNuit: { value: new THREE.Color('#3B2E3A').multiplyScalar(0.5) },
  uNeigeCouleur: { value: new THREE.Color(COUL.neige) },
  uRim: { value: new THREE.Color('#9FB4E8').multiplyScalar(0.22) },
  uGrain: { value: 0.6 },
  uChauds: { value: Array.from({ length: MAX_CHAUDS }, () => new THREE.Vector4(0, -50, 0, 0)) },
  uChaudsCouleur: { value: Array.from({ length: MAX_CHAUDS }, () => new THREE.Color(0, 0, 0)) },
  uPixel: { value: 1 },
  uMouvement: { value: 1 }, // 0 quand « réduire les animations » est demandé : plus rien ne bouge
};

const GLSL_BRUIT = /* glsl */ `
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float bruit(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0; float a = 0.5; for (int i = 0; i < 3; i++) { s += a * bruit(p); p *= 2.03; a *= 0.5; } return s / 0.875; }
`;

const NUIT_VERT = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vUv;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vC = color;
  #ifdef AVEC_UV
  vUv = uv;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const NUIT_FRAG = /* glsl */ `
uniform float uTemps; uniform vec3 uLuneDir; uniform vec3 uLuneCouleur; uniform vec3 uCielNuit; uniform vec3 uSolNuit;
uniform vec3 uNeigeCouleur; uniform vec3 uRim; uniform float uGrain; uniform float uNeige;
uniform vec4 uChauds[${MAX_CHAUDS}]; uniform vec3 uChaudsCouleur[${MAX_CHAUDS}];
uniform sampler2D uCarte; uniform float uAvecCarte; uniform vec3 uEncre;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vUv;
${GLSL_BRUIT}
void main() {
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vW);
  vec3 alb = vC;
  if (uAvecCarte > 0.5) { float a = texture2D(uCarte, vUv).a; alb = mix(alb, uEncre, a); }
  alb *= 1.0 + uGrain * (fbm(vW * 38.0) - 0.5) * 0.32;
  if (uNeige > 0.5) {
    float m = smoothstep(0.42, 0.72, N.y + (fbm(vW * 9.0) - 0.5) * 0.4);
    alb = mix(alb, uNeigeCouleur, m);
  }
  vec3 hemi = mix(uSolNuit, uCielNuit, N.y * 0.5 + 0.5);
  float lune = clamp((dot(N, uLuneDir) + 0.35) / 1.35, 0.0, 1.0);
  vec3 c = alb * (hemi + uLuneCouleur * lune);
  for (int k = 0; k < ${MAX_CHAUDS}; k++) {
    vec4 L = uChauds[k];
    if (L.w <= 0.0) continue;
    vec3 d = L.xyz - vW;
    float dist = length(d);
    float att = 1.0 - smoothstep(0.0, L.w, dist);
    att *= att;
    float nl = clamp(dot(N, d / max(dist, 1e-4)) * 0.55 + 0.5, 0.0, 1.0);
    c += alb * uChaudsCouleur[k] * att * nl;
  }
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  c += uRim * fres * (0.3 + 0.7 * (N.y * 0.5 + 0.5));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function materiauNuit({ neige = false, carte = null, encre = '#3A2416' } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...UN,
      uNeige: { value: neige ? 1 : 0 },
      uCarte: { value: carte },
      uAvecCarte: { value: carte ? 1 : 0 },
      uEncre: { value: col(encre) },
    },
    defines: carte ? { AVEC_UV: '' } : {},
    vertexShader: NUIT_VERT,
    fragmentShader: NUIT_FRAG,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
}

// Même lumière de nuit pour un maillage à squelette (le lapin de Blender sur l'accueil) : la peau suit les os.
// Couleur de sommet si le maillage en a, sinon une couleur unie.
const NUIT_VERT_SQUELETTE = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform vec3 uCouleur;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vUv;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * objectNormal);
  #ifdef USE_COLOR
  vC = color.rgb;
  #else
  vC = uCouleur;
  #endif
  #ifdef AVEC_ALBEDO
  vUv = uv;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
// albedo : la texture de couleur du corps (lapin de Blender, version 8), multipliée par la couleur de sommet, comme en glTF.
export function materiauNuitSquelette(couleur = null, albedo = null) {
  return new THREE.ShaderMaterial({
    uniforms: { ...UN, uNeige: { value: 0 }, uCarte: { value: null }, uAvecCarte: { value: 0 }, uEncre: { value: col('#3A2416') }, uCouleur: { value: new THREE.Color(couleur || '#FFFFFF') }, uAlbedo: { value: albedo } },
    vertexShader: NUIT_VERT_SQUELETTE,
    fragmentShader: albedo ? NUIT_FRAG.replace('vec3 alb = vC;', 'vec3 alb = vC * texture2D(uAlbedo, vUv).rgb;').replace('uniform sampler2D uCarte;', 'uniform sampler2D uAlbedo; uniform sampler2D uCarte;') : NUIT_FRAG,
    vertexColors: !couleur,
    ...(albedo && { defines: { AVEC_ALBEDO: '' } }),
  });
}

// Surfaces qui émettent leur propre lumière (vitres allumées, ampoules, lanternes).
const EMISSIF_FRAG = /* glsl */ `
uniform float uTemps; uniform float uIntensite; uniform float uRespire; uniform float uMouvement; uniform float uScintille;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vUv;
void main() {
  float s = 1.0 + uMouvement * (uRespire * 0.16 * sin(uTemps * 2.1) + 0.04 * sin(uTemps * 7.3 + vW.x * 13.0));
  // Ampoules des guirlandes : chaque couleur a sa phase (comme une vraie guirlande), plus une onde lente le long du fil.
  float ph = dot(vC, vec3(11.0, 5.0, 3.0)) + vW.x * 2.0;
  s *= 1.0 + uMouvement * uScintille * (0.3 * sin(uTemps * 2.4 + ph) + 0.12 * sin(uTemps * 0.9 + vW.x * 4.0 + vW.y * 3.0));
  gl_FragColor = vec4(vC * uIntensite * s, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function materiauEmissif(intensite = 1, respire = false, scintille = false) {
  return new THREE.ShaderMaterial({
    uniforms: { uTemps: UN.uTemps, uMouvement: UN.uMouvement, uIntensite: { value: intensite }, uRespire: { value: respire ? 1 : 0 }, uScintille: { value: scintille ? 1 : 0 } },
    vertexShader: NUIT_VERT,
    fragmentShader: EMISSIF_FRAG,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
}

// Vitres de la serre : teinte chaude venue de l'intérieur, reflet froid sur les bords.
function materiauVerre() {
  return new THREE.ShaderMaterial({
    uniforms: { uTemps: UN.uTemps },
    vertexShader: NUIT_VERT,
    fragmentShader: /* glsl */ `
      varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vUv;
      void main() {
        vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - abs(dot(N, V)), 2.0);
        vec3 c = vC * 0.85 + vec3(0.55, 0.65, 0.95) * fres * 0.35;
        gl_FragColor = vec4(c, 0.32 + fres * 0.38);
        #include <colorspace_fragment>
      }`,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// Halos lumineux (sprites additifs) devant les sources chaudes.
function materiauHalo() {
  return new THREE.ShaderMaterial({
    uniforms: { uTemps: UN.uTemps, uPixel: UN.uPixel, uMouvement: UN.uMouvement },
    vertexShader: /* glsl */ `
      attribute float aTaille; attribute vec3 aCouleur; attribute float aRespire;
      uniform float uTemps; uniform float uPixel; uniform float uMouvement;
      varying vec3 vCouleur;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float s = 1.0 + uMouvement * aRespire * 0.18 * sin(uTemps * 2.1);
        gl_PointSize = aTaille * s * uPixel * 300.0 / -mv.z;
        vCouleur = aCouleur;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCouleur;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = pow(max(0.0, 1.0 - d), 2.2);
        gl_FragColor = vec4(vCouleur * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// Neige qui tombe, étoiles, fumée : particules légères animées dans le shader.
function materiauParticules(type) {
  return new THREE.ShaderMaterial({
    uniforms: { uTemps: UN.uTemps, uPixel: UN.uPixel, uMouvement: UN.uMouvement },
    vertexShader: /* glsl */ `
      attribute float aGraine;
      uniform float uTemps; uniform float uPixel; uniform float uMouvement;
      varying float vA;
      void main() {
        vec3 p = position;
        float uT = uTemps * uMouvement + 7.0;
        float taille = 1.0;
        vA = 1.0;
        ${type === 'neige' ? `
        p.y = mod(p.y - uT * (0.12 + 0.1 * aGraine), 6.0) - 1.4;
        p.x += sin(uT * 0.5 + aGraine * 40.0) * 0.12;
        taille = 0.5 + aGraine * 0.9;
        vA = 0.55 + 0.4 * aGraine;` : ''}
        ${type === 'etoile' ? `
        taille = 0.6 + aGraine * 0.8;
        vA = 0.35 + 0.45 * (0.5 + 0.5 * sin(uT * (0.8 + aGraine * 2.0) + aGraine * 30.0));` : ''}
        ${type === 'fumee' ? `
        float t = fract(uT * 0.07 + aGraine);
        p += vec3(sin(t * 5.0 + aGraine * 9.0) * 0.12 + t * 0.35, t * 1.4, 0.0);
        taille = 2.5 + t * 7.0;
        vA = (1.0 - t) * smoothstep(0.0, 0.12, t) * 0.34;` : ''}
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = taille * uPixel * ${type === 'etoile' ? '2.2' : '22.0 / -mv.z'};
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, ${type === 'fumee' ? '0.0' : '0.35'}, d) * vA;
        vec3 c = ${type === 'fumee' ? 'vec3(0.62, 0.66, 0.78)' : 'vec3(0.96, 0.97, 1.0)'};
        gl_FragColor = vec4(c, a);
      }`,
    transparent: true,
    depthWrite: false,
  });
}

// ---------- Géométrie : petites briques douces ----------

// Ne garde que position, normal, color (pour fusionner ensemble des formes de toutes origines).
function preparer(geo, couleur, { uv = false } = {}) {
  let g = geo.index ? geo : geo;
  for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'color', ...(uv ? ['uv'] : [])].includes(n)) g.deleteAttribute(n);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (couleur && !g.attributes.color) {
    const c = col(couleur);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  return g;
}

// Boîte aux arêtes arrondies (normales lisses), bosselée à la main.
function boite(l, h, p, couleur, r = 0, seg = 4) {
  if (r <= 0) return preparer(new THREE.BoxGeometry(l, h, p), couleur);
  const g = new THREE.BoxGeometry(l, h, p, seg, seg, seg);
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const demi = [l / 2, h / 2, p / 2];
  const coeur = demi.map((d) => Math.max(d - r, 0));
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const a = [v.x, v.y, v.z].map((x, k) => {
      const u = x / demi[k];
      return Math.sign(u) * (1 - Math.pow(1 - Math.abs(u), 3)) * demi[k];
    });
    v.set(a[0], a[1], a[2]);
    c.set(THREE.MathUtils.clamp(v.x, -coeur[0], coeur[0]), THREE.MathUtils.clamp(v.y, -coeur[1], coeur[1]), THREE.MathUtils.clamp(v.z, -coeur[2], coeur[2]));
    const n = v.clone().sub(c);
    if (n.lengthSq() < 1e-12) n.set(0, 1, 0);
    n.normalize();
    v.copy(c).addScaledVector(n, r);
    pos.setXYZ(i, v.x, v.y, v.z);
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  return preparer(g, couleur);
}

function sphere(rayon, couleur, ls = 10, hs = 8) {
  return preparer(new THREE.SphereGeometry(rayon, ls, hs), couleur);
}
function capsule(rayon, longueur, couleur) {
  return preparer(new THREE.CapsuleGeometry(rayon, longueur, 3, 8), couleur);
}
function cone(rayon, hauteur, couleur, seg = 9) {
  return preparer(new THREE.ConeGeometry(rayon, hauteur, seg, 1), couleur);
}
function cylindre(r0, r1, h, couleur, seg = 10) {
  return preparer(new THREE.CylinderGeometry(r0, r1, h, seg, 1), couleur);
}

// Petites irrégularités faites à la main (rien de parfaitement droit).
function bosseler(geo, amp, graine = 1) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + graine) * 43758.5453;
    const n = (h - Math.floor(h)) - 0.5;
    pos.setXYZ(i, x + n * amp, y + n * amp * 0.6, z + n * amp);
  }
  return geo;
}

// Assombrit le bas d'une forme (occlusion douce au sol, entre les étages).
function assombrirBas(geo, y0, y1, force = 0.35) {
  const pos = geo.attributes.position;
  const c = geo.attributes.color;
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp((pos.getY(i) - y0) / (y1 - y0), 0, 1);
    const f = 1 - force * (1 - t) * (1 - t);
    c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f);
  }
  return geo;
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const S = new THREE.Vector3(1, 1, 1);
function poser(geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  E.set(rx, ry, rz);
  Q.setFromEuler(E);
  S.set(sx, sy, sz);
  M.compose(new THREE.Vector3(x, y, z), Q, S);
  geo.applyMatrix4(M);
  return geo;
}

function fusionner(geos) {
  const avecUv = geos.every((g) => g.attributes.uv);
  const noms = ['position', 'normal', 'color', ...(avecUv ? ['uv'] : [])];
  const donnees = Object.fromEntries(noms.map((n) => [n, []]));
  const idx = [];
  let dec = 0;
  for (const g0 of geos) {
    const g = g0.index ? g0 : g0;
    const nb = g.attributes.position.count;
    for (const n of noms) {
      const a = g.attributes[n].array;
      for (let i = 0; i < a.length; i++) donnees[n].push(a[i]);
    }
    if (g.index) for (const i of g.index.array) idx.push(i + dec);
    else for (let i = 0; i < nb; i++) idx.push(i + dec);
    dec += nb;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(donnees.position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(donnees.normal, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(donnees.color, 3));
  if (avecUv) out.setAttribute('uv', new THREE.Float32BufferAttribute(donnees.uv, 2));
  out.setIndex(idx);
  return out;
}

// ---------- Textures peintes par le code (numéros, enseigne) ----------

function texteNumeros() {
  const cellule = 128;
  const cv = document.createElement('canvas');
  cv.width = cellule * COLONNES;
  cv.height = cellule * ETAGES;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 86px Georgia, "DejaVu Serif", serif';
  for (let i = 0; i < 24; i++) {
    const c = i % COLONNES;
    const l = Math.floor(i / COLONNES);
    ctx.fillText(String(i + 1), c * cellule + cellule / 2, l * cellule + cellule / 2 + 4);
  }
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = 4;
  return t;
}

function texteEnseigne(mot) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic bold 78px Georgia, "DejaVu Serif", serif';
  ctx.fillText(mot, 256, 68);
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = 4;
  return t;
}

// Plan dont les uv pointent sur la case i de l'atlas des numéros.
function plaqueNumero(i, l, h) {
  const g = new THREE.PlaneGeometry(l, h);
  const c = i % COLONNES;
  const r = Math.floor(i / COLONNES);
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) {
    const u0 = uv.getX(k);
    const v0 = uv.getY(k);
    uv.setXY(k, (c + 0.08 + u0 * 0.84) / COLONNES, (ETAGES - 1 - r + 0.08 + v0 * 0.84) / ETAGES);
  }
  return preparer(g, COUL.creme, { uv: true });
}

// ---------- États des jours ----------

// etat : 'futur' | 'jour' | 'passe' ; couleur : teinte de la fleur choisie ; surprise : élément surprise.
export function etatsDemo(jourDuJour, ligneCouleurs = PALETTES) {
  const lignes = ['I', 'II', 'III', 'IV'];
  return Array.from({ length: 24 }, (_, i) => {
    const d = i + 1;
    const ligne = lignes[Math.floor(i / 6)];
    const pal = ligneCouleurs[ligne].couleurs;
    if (jourDuJour <= 0 || d > jourDuJour) return { jour: d, etat: 'futur', ligne };
    if (d === jourDuJour) return { jour: d, etat: 'jour', ligne };
    return { jour: d, etat: 'passe', ligne, couleur: pal[(d * 2) % 3], surprise: d === 3 };
  });
}

// Étage (0 = juste au-dessus de la boutique) et colonne d'un jour : étage du haut = vase I.
export function caseDuJour(jour) {
  const i = jour - 1;
  return { colonne: i % COLONNES, etage: ETAGES - 1 - Math.floor(i / COLONNES) };
}

const avantEtage = (k) => DIM.profondeur / 2 + DIM.avancee * (k + 1);
const baseEtage = (k) => DIM.hautBoutique + k * DIM.hautEtage;
const xColonne = (c) => -DIM.largeur / 2 + (c + 0.5) * LARGEUR_COLONNE;

// ---------- Construction ----------

export function construireMaison({ etats = etatsDemo(8), graine = 7, ferme = false, lapin = 1, chevalet = null, pancarte = 'mot', myosotisSurprise = false, fleursApercu = false, echelleFleur = 1, lumierePassee = 0.62, tableau = null } = {}) {
  const rng = creerAleatoire(graine);
  const groupe = new THREE.Group();
  const scintillants = [];
  SCINTILLANTS = scintillants;
  const vitrinePanneaux = []; // bouquets de la vitrine en panneaux (rendus posés plus tard par l'accueil)
  const vitrine = {}; // zone de toucher et vue de la scène finale, remplies par boutique()
  const solides = [];
  const neigeux = [];
  const emissifs = [];
  const emissifsRespire = [];
  const fenetresPassees = [];
  const verres = [];
  const numeros = [];
  const chauds = []; // { p: Vector3, r, couleur, force }
  const halos = []; // { p, taille, couleur, respire }
  const cellules = []; // zones à toucher : { jour, centre, demiLargeur, demiHauteur }
  const panneaux = []; // fleurs des jardinières en panneaux texturés (rendus d'aperçu posés plus tard par l'accueil)
  let oiseau = null; // le rouge-gorge animé

  // --- L'îlot enneigé ---
  solides.push(ilotNeige(rng));

  // Fondation en pierres et marches.
  const zFond = -DIM.profondeur / 2;
  solides.push(assombrirBas(bosseler(poser(boite(DIM.largeur + 0.08, 0.1, DIM.profondeur + 0.08, COUL.pierre, 0.03), 0, 0.03, 0), 0.008, 3), -0.02, 0.08, 0.4));

  // --- Volume de la maison ---
  // Rez-de-chaussée : le corps est en retrait pour laisser la place à la vitrine creusée.
  const zBoutique = DIM.profondeur / 2;
  solides.push(assombrirBas(poser(boite(DIM.largeur, DIM.hautBoutique, DIM.profondeur - 0.25, COUL.platre, 0.02), 0, DIM.hautBoutique / 2, -0.125), 0, 0.35, 0.3));
  for (let k = 0; k < ETAGES; k++) {
    const zAv = avantEtage(k);
    const prof = zAv - zFond;
    const g = poser(boite(DIM.largeur + 0.02 * (k + 1), DIM.hautEtage, prof, COUL.platre, 0.015), 0, baseEtage(k) + DIM.hautEtage / 2, zFond + prof / 2);
    solides.push(assombrirBas(g, baseEtage(k), baseEtage(k) + 0.18, 0.22));
    // Colombages : poutre basse (sablière), poteaux entre les fenêtres, poutre haute.
    const zc = zAv + 0.008;
    solides.push(poser(boite(DIM.largeur + 0.06 + 0.02 * k, 0.055, 0.04, COUL.colombage, 0.01), 0, baseEtage(k) + 0.028, zc));
    for (let c = 0; c <= COLONNES; c++) {
      const x = -DIM.largeur / 2 + c * LARGEUR_COLONNE;
      solides.push(bosseler(poser(boite(0.036, DIM.hautEtage - 0.05, 0.03, COUL.colombage), x, baseEtage(k) + DIM.hautEtage / 2 + 0.01, zc), 0.004, c + k * 7));
    }
    // Petites croix de Saint-André aux deux bouts de l'étage, sous les fenêtres d'angle.
    for (const s of [-1, 1]) {
      const x = s * (DIM.largeur / 2 - LARGEUR_COLONNE / 2);
      solides.push(poser(boite(0.13, 0.026, 0.025, COUL.colombage), x - 0.0, baseEtage(k) + 0.085, zc, 0, 0, 0.5 * s));
    }
    // Côté gauche visible : deux petites fenêtres par étage, certaines allumées.
    for (let j = 0; j < 2; j++) {
      const z = zFond + 0.35 + j * 0.62;
      const y = baseEtage(k) + 0.27;
      const allumee = rng() < 0.55;
      solides.push(poser(boite(0.03, 0.24, 0.2, COUL.colombage), -DIM.largeur / 2 - 0.012 * (k + 1) - 0.01, y, z));
      const vitre = poser(boite(0.012, 0.19, 0.15, allumee ? COUL.lumiere : COUL.vitreFermee), -DIM.largeur / 2 - 0.012 * (k + 1) - 0.022, y, z);
      (allumee ? emissifs : solides).push(vitre);
      solides.push(poser(capsule(0.014, 0.17, COUL.neige), -DIM.largeur / 2 - 0.012 * (k + 1) - 0.03, y - 0.11, z, Math.PI / 2, 0, 0));
    }
  }

  // --- Les 24 fenêtres ---
  const { l: FL, h: FH } = DIM.fenetre;
  for (const e of etats) {
    const { colonne, etage } = caseDuJour(e.jour);
    const x = xColonne(colonne);
    const yc = baseEtage(etage) + 0.27;
    const z = avantEtage(etage) + 0.012;
    const ouverte = e.etat !== 'futur';
    // Cadre et meneaux.
    solides.push(poser(boite(FL + 0.05, 0.03, 0.035, COUL.colombage), x, yc + FH / 2 + 0.012, z + 0.006));
    solides.push(poser(boite(0.028, FH, 0.03, COUL.colombage), x - FL / 2 - 0.01, yc, z + 0.004));
    solides.push(poser(boite(0.028, FH, 0.03, COUL.colombage), x + FL / 2 + 0.01, yc, z + 0.004));
    // Appui de fenêtre et sa neige.
    solides.push(poser(boite(FL + 0.08, 0.026, 0.075, COUL.bois, 0.008, 3), x, yc - FH / 2 - 0.01, z + 0.025));
    solides.push(poser(capsule(0.017, FL + 0.03, COUL.neige), x, yc - FH / 2 + 0.012, z + 0.03, 0, 0, Math.PI / 2, 1, 1, 0.9));
    // Vitre (croisillon par-dessus).
    const teinte = e.etat === 'jour' ? COUL.lumiere : e.etat === 'passe' ? COUL.lumiereChaude : COUL.vitreFermee;
    const vitre = poser(boite(FL, FH, 0.01, teinte), x, yc, z - 0.004);
    if (e.etat === 'jour') emissifsRespire.push(vitre);
    else if (e.etat === 'passe') fenetresPassees.push(vitre);
    else solides.push(vitre);
    solides.push(poser(boite(0.016, FH, 0.012, COUL.colombage), x, yc, z + 0.004));
    solides.push(poser(boite(FL, 0.016, 0.012, COUL.colombage), x, yc + 0.02, z + 0.004));
    // Volets : fermés, ils couvrent la vitre et portent le numéro ; ouverts, ils s'écartent vers l'avant.
    for (const s of [-1, 1]) {
      const v = boite(DIM.volet, FH - 0.01, 0.016, (e.jour + s) % 2 ? COUL.volet : COUL.voletSombre, 0.004, 2);
      // Lattes : trois rainures sombres peintes par les couleurs de sommet.
      const pos = v.attributes.position;
      const cc = v.attributes.color;
      for (let i = 0; i < pos.count; i++) {
        const f = Math.abs(Math.sin((pos.getX(i) / DIM.volet) * Math.PI * 3)) < 0.18 ? 0.8 : 1;
        cc.setXYZ(i, cc.getX(i) * f, cc.getY(i) * f, cc.getZ(i) * f);
      }
      if (!ouverte) {
        poser(v, x + s * DIM.volet / 2, yc, z + 0.022);
      } else {
        poser(v, s * DIM.volet / 2, 0, 0.008);
        poser(v, x + s * (FL / 2 + 0.012), yc, z + 0.012, 0, s * THREE.MathUtils.degToRad(-80), 0);
      }
      solides.push(v);
    }
    if (!ouverte) {
      numeros.push(poser(plaqueNumero(e.jour - 1, 0.135, 0.12), x, yc + 0.02, z + 0.032));
    } else {
      // Étiquette kraft suspendue sous l'appui, avec le numéro.
      const et = poser(plaqueNumero(e.jour - 1, 0.085, 0.072), x + 0.06, yc - FH / 2 - 0.075, z + 0.064, 0, 0, 0.12);
      const pos = et.attributes.position;
      const k = col(COUL.kraft);
      const cc = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) cc.set([k.r, k.g, k.b], i * 3);
      et.setAttribute('color', new THREE.BufferAttribute(cc, 3));
      numeros.push(et);
    }
    // Jardinière : brins de sapin et baies ; la fleur choisie pour un jour passé.
    solides.push(poser(boite(FL - 0.02, 0.05, 0.05, COUL.terre, 0.01, 3), x, yc - FH / 2 + 0.03, z + 0.05));
    for (let b = 0; b < 5; b++) {
      neigeux.push(poser(cone(0.022, 0.07, b % 2 ? COUL.sapin : COUL.sapinClair, 6), x - 0.08 + b * 0.04, yc - FH / 2 + 0.075, z + 0.052, 0, 0, (b - 2) * 0.25));
    }
    solides.push(poser(sphere(0.011, COUL.baie, 6, 5), x - 0.035, yc - FH / 2 + 0.065, z + 0.08));
    solides.push(poser(sphere(0.011, COUL.baie, 6, 5), x + 0.05, yc - FH / 2 + 0.07, z + 0.078));
    // La fleur choisie (jour passé, ou jour du jour une fois choisi), un ruban de sa couleur, ✦ si surprise.
    const avecFleur = (e.etat === 'passe' && !e.vide) || (e.etat === 'jour' && Boolean(e.espece));
    if (avecFleur) {
      const cf = e.couleur || PALETTES[e.ligne].couleurs[1];
      const yBac = yc - FH / 2 + 0.055; // dessus de la jardinière
      if (fleursApercu && e.espece) {
        const role = e.role || 'vedette';
        const t0 = PANNEAU[role] || PANNEAU.vedette;
        const t = { ...t0, l: t0.l * echelleFleur };
        if (role === 'vedette') solides.push(poser(cylindre(0.0045, 0.0045, 0.1, COUL.sapin, 5), x + t.dx + (e.etat === 'jour' ? 0.035 : 0), yBac + 0.035, z + 0.06, 0, 0, 0.08));
        // Le jour du jour, le rouge-gorge occupe la gauche du rebord : la fleur se décale un peu à droite.
        const dxJour = e.etat === 'jour' ? 0.035 : 0;
        panneaux.push({ jour: e.jour, x: x + t.dx + dxJour, y: yBac + t.bas + t.l / 2, z: z + t.dz, l: t.l, info: { jour: e.jour, espece: e.espece, couleur: cf, role, ligne: e.ligne } });
      } else {
        solides.push(poser(cylindre(0.004, 0.004, 0.1, COUL.sapin, 5), x, yc - FH / 2 + 0.1, z + 0.06));
        for (let p = 0; p < 3; p++) {
          const a = (p / 3) * Math.PI * 2;
          solides.push(poser(sphere(0.026, cf, 7, 5), x + Math.cos(a) * 0.026, yc - FH / 2 + 0.16 + Math.sin(a) * 0.02, z + 0.07));
        }
        solides.push(poser(sphere(0.016, COUL.creme, 6, 5), x, yc - FH / 2 + 0.165, z + 0.09));
      }
      solides.push(...ruban(x, yc - FH / 2 + 0.03, z + 0.05, cf, FL - 0.02));
      if (e.surprise) {
        emissifs.push(poser(etoile(0.034, 0.011, '#FFE7A0'), x - 0.035, yc - FH / 2 - 0.068, z + 0.07, 0, 0, 0.12));
        halos.push({ p: new THREE.Vector3(x - 0.035, yc - FH / 2 - 0.068, z + 0.08), taille: 0.11, couleur: '#FFE7A0', force: 0.5 });
      }
    }
    if (e.etat === 'passe') {
      chauds.push({ p: new THREE.Vector3(x, yc - 0.04, z + 0.22), r: 0.55, couleur: COUL.lumiereChaude, force: 0.7 });
      halos.push({ p: new THREE.Vector3(x, yc, z + 0.05), taille: 0.2, couleur: COUL.lumiereChaude, respire: 0, force: 0.28 });
    }
    if (e.etat === 'jour') {
      chauds.push({ p: new THREE.Vector3(x, yc - 0.05, z + 0.3), r: 0.7, couleur: COUL.lumiere, force: 1.25 });
      halos.push({ p: new THREE.Vector3(x, yc, z + 0.06), taille: 0.85, couleur: COUL.lumiere, respire: 1, force: 0.75 });
      halos.push({ p: new THREE.Vector3(x, yc, z + 0.07), taille: 0.32, couleur: '#FFF1C8', respire: 1, force: 0.6 });
      // Petit nœud doré sur la jardinière du jour.
      emissifs.push(poser(boite(0.05, 0.026, 0.012, '#F2C46A', 0.006), x + 0.075, yc - FH / 2 + 0.03, z + 0.078));
      oiseau = construireRougeGorge(1.35, avecFleur ? [-0.105, -0.06] : [-0.1, 0.085], graine);
      oiseau.position.set(x - 0.06, yc - FH / 2 + 0.02, z + 0.075);
      oiseau.userData.base.copy(oiseau.position);
      oiseau.userData.x0 = x;
    }
    cellules.push({ jour: e.jour, etat: e.etat, centre: new THREE.Vector3(x, yc, z + 0.04), demiLargeur: LARGEUR_COLONNE / 2, demiHauteur: DIM.hautEtage / 2 });
  }

  // --- La boutique (rez-de-chaussée) ---
  const extras = [];
  const toiles = [];
  boutique({ solides, neigeux, emissifs, numeros: null, chauds, halos, zBoutique, ferme, etats, chevalet, pancarte, extras, myosotisSurprise, toiles, fleursApercu, vitrinePanneaux, vitrine });

  // Avant le 1er décembre, le rouge-gorge attend sur la pancarte de la porte (à droite, pour ne pas cacher la couronne).
  if (ferme && !oiseau) {
    oiseau = construireRougeGorge(1.0, [0.07, 0.1], graine);
    oiseau.position.set(-0.55 + 0.09, 0.3 + 0.065 + 0.004, zBoutique + 0.052);
    oiseau.userData.base.copy(oiseau.position);
    oiseau.userData.x0 = -0.55;
  }

  // --- Le pignon et le toit ---
  toit({ solides, emissifs, chauds, halos, rng, chevalet, toiles });

  // Congères douces au pied des murs (formes rondes écrasées).
  for (const [x, z, l, h] of [[-0.95, 0.74, 0.22, 0.07], [-0.2, 0.75, 0.14, 0.05], [0.95, 0.74, 0.2, 0.08], [-1.02, 0.2, 0.16, 0.08], [-1.02, -0.4, 0.2, 0.07], [0.6, 0.78, 0.1, 0.04]]) {
    solides.push(bosseler(poser(sphere(1, COUL.neige, 12, 8), x, 0, z, 0, 0, 0, l, h, l * 0.7), 0.01, x * 3));
  }

  // --- Les abords : serre, sapins, banc, lanterne, pierres de passage ---
  abords({ solides, neigeux, emissifs, verres, chauds, halos, rng });

  // --- Maillages ---
  const ajouter = (geos, mat, nom) => {
    if (!geos.length) return null;
    const m = new THREE.Mesh(fusionner(geos), mat);
    m.name = nom;
    groupe.add(m);
    return m;
  };
  ajouter(solides, materiauNuit(), 'solides');
  ajouter(neigeux, materiauNuit({ neige: true }), 'neigeux');
  ajouter(emissifs, materiauEmissif(1.0), 'emissifs');
  ajouter(fenetresPassees, materiauEmissif(lumierePassee), 'fenetres-passees');
  ajouter(emissifsRespire, materiauEmissif(1.45, true), 'fenetre-du-jour');
  ajouter(scintillants, materiauEmissif(1.05, false, true), 'ampoules');
  SCINTILLANTS = null;
  const mv = ajouter(verres, materiauVerre(), 'verres');
  if (mv) mv.renderOrder = 2;
  const texNum = texteNumeros();
  ajouter(numeros, materiauNuit({ carte: texNum, encre: '#3A2416' }), 'numeros');
  const enseigne = enseigneFleuriste();
  groupe.add(enseigne);

  // Halos additifs.
  if (halos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(halos.flatMap((h) => [h.p.x, h.p.y, h.p.z]), 3));
    g.setAttribute('aTaille', new THREE.Float32BufferAttribute(halos.map((h) => h.taille), 1));
    g.setAttribute('aCouleur', new THREE.Float32BufferAttribute(halos.flatMap((h) => { const c = col(h.couleur).multiplyScalar(h.force ?? 0.6); return [c.r, c.g, c.b]; }), 3));
    g.setAttribute('aRespire', new THREE.Float32BufferAttribute(halos.map((h) => h.respire || 0), 1));
    const p = new THREE.Points(g, materiauHalo());
    p.renderOrder = 3;
    p.frustumCulled = false;
    groupe.add(p);
  }

  // Lumières chaudes -> uniformes (les plus fortes d'abord).
  chauds.sort((a, b) => b.force - a.force);
  for (let k = 0; k < MAX_CHAUDS; k++) {
    const c = chauds[k];
    if (c) {
      UN.uChauds.value[k].set(c.p.x, c.p.y, c.p.z, c.r);
      UN.uChaudsCouleur.value[k].copy(col(c.couleur)).multiplyScalar(c.force);
    } else {
      UN.uChauds.value[k].set(0, -50, 0, 0);
    }
  }

  groupe.add(particules());
  for (const e of extras) groupe.add(e);
  const fleurs = panneaux.length ? jardinieresFleurs(panneaux) : null;
  if (fleurs) groupe.add(fleurs.mesh);
  const bouquets = vitrinePanneaux.length ? bouquetsVitrine(vitrinePanneaux) : null;
  if (bouquets) groupe.add(bouquets.mesh);
  if (oiseau) groupe.add(oiseau);
  // Le chevalet : la toile jaune, ou (semaine du peintre, `tableau`) la toile en cours, posée plus tard par l'accueil.
  const tableaux = toiles.map((t) => (tableau ? tableauMesh(...t) : toileMesh(...t)));
  groupe.add(...tableaux);
  const varLapin = lapin ? VARIANTES_LAPIN[lapin] : null;
  // À partir du 22 décembre, le lapin porte un nœud papillon rouge (« il l'a sorti pour la fin »).
  const noeudPapillon = etats.length >= 22 && etats[21].etat !== 'futur';
  const lapinGroupe = varLapin ? (ferme ? construireLapin({ ...varLapin, ...LAPIN_ASSIS }, { pose: 'assis' }) : construireLapin(varLapin, { noeud: noeudPapillon })) : null;
  if (lapinGroupe) groupe.add(lapinGroupe);

  let triangles = 0;
  groupe.traverse((o) => { if (o.isMesh) triangles += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; });
  groupe.userData = {
    cellules, triangles: Math.round(triangles), dim: DIM, lapin: lapinGroupe, rougeGorge: oiseau,
    // Fleurs des jardinières à remplir : liste des { jour, espece, couleur, role, ligne } et poser(jour, image).
    fleurs: fleurs ? { liste: panneaux.map((p) => p.info), poser: fleurs.poser } : null,
    // Vitrine : zone de toucher (centre, demi-tailles), cadre de la scène finale, bouquets à remplir (liste des lignes, poser(i, image)).
    tableau: tableau && tableaux.length ? { poser: (image) => tableaux.forEach((m) => m.userData.poser(image)) } : null,
    vitrine: { ...vitrine, bouquets: bouquets ? { liste: vitrinePanneaux.map((p) => ({ i: p.i, ligne: p.ligne })), poser: bouquets.poser } : null },
    animer(dt) {
      oiseau?.userData.animer(dt);
    },
  };
  return groupe;
}

// ---------- Morceaux de la scène ----------

function ilotNeige(rng) {
  const RX = 1.5;
  const RZ = 1.3;
  const A = 96;
  // Profil (rayon relatif, hauteur, couleur) du centre du dessus au centre du dessous.
  const PROFIL = [
    [0.0, 0.0, 'neige'], [0.3, 0.0, 'neige'], [0.6, -0.005, 'neige'], [0.82, -0.015, 'neige'], [0.93, -0.03, 'neige'],
    [0.985, -0.06, 'neigeOmbre'], [1.0, -0.1, 'neigeOmbre'], [0.995, -0.14, 'mousse'], [0.985, -0.2, 'mousse'],
    [0.97, -0.28, 'terre'], [0.94, -0.42, 'terre'], [0.88, -0.58, 'roche'], [0.75, -0.74, 'roche'], [0.55, -0.86, 'roche'],
    [0.3, -0.93, 'roche'], [0.0, -0.96, 'roche'],
  ];
  const ph = Array.from({ length: 8 }, () => rng() * Math.PI * 2);
  const contour = (a) => 1 + 0.035 * Math.sin(3 * a + ph[0]) + 0.02 * Math.sin(5 * a + ph[1]) + 0.012 * Math.sin(9 * a + ph[2]);
  const pos = [];
  const cols = [];
  for (let i = 0; i < PROFIL.length; i++) {
    const [pr, py, nom] = PROFIL[i];
    const cBase = col(COUL[nom]);
    for (let j = 0; j < A; j++) {
      const a = (j / A) * Math.PI * 2;
      const irr = i > 6 ? 1 + 0.03 * Math.sin(a * 13 + i * 2.1 + ph[3]) + 0.02 * Math.sin(a * 29 + ph[4]) : 1;
      const x = Math.cos(a) * pr * RX * contour(a) * irr;
      const z = Math.sin(a) * pr * RZ * contour(a) * irr + 0.05;
      const bosse = i <= 4 ? 0.012 * Math.sin(x * 5 + ph[5]) * Math.sin(z * 4 + ph[6]) + 0.006 * Math.sin(x * 13 + z * 11) : 0;
      const y = py + bosse + (i > 8 ? 0.03 * Math.sin(a * 7 + ph[7]) : 0);
      pos.push(x, y, z);
      const f = 0.92 + 0.12 * Math.sin(a * 17 + i * 3.7);
      cols.push(cBase.r * f, cBase.g * f, cBase.b * f);
    }
  }
  const idx = [];
  for (let i = 0; i < PROFIL.length - 1; i++) {
    for (let j = 0; j < A; j++) {
      const a = i * A + j;
      const b = i * A + ((j + 1) % A);
      const c = (i + 1) * A + j;
      const d = (i + 1) * A + ((j + 1) % A);
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Tailles des panneaux de fleur par rôle : l = côté, bas = bas du panneau au-dessus du bac, dz = avancée, dx = décalage.
const PANNEAU = {
  vedette: { l: 0.145, bas: 0.028, dz: 0.072, dx: -0.012 },
  ligne: { l: 0.25, bas: -0.04, dz: 0.05, dx: -0.012 },
  folle: { l: 0.25, bas: -0.04, dz: 0.05, dx: -0.012 },
  vase: { l: 0.135, bas: -0.022, dz: 0.05, dx: -0.012 },
};

// Bouquets de la vitrine : taille du panneau (portrait, même rapport que l'image rendue par main.js).
const BOUQUET_VITRINE = { l: 0.24, h: 0.384, px: [240, 384] };

function bouquetsVitrine(panneaux) {
  const [L, H] = BOUQUET_VITRINE.px;
  const toile = document.createElement('canvas');
  toile.width = L * 4;
  toile.height = H;
  const ctx = toile.getContext('2d');
  const tex = new THREE.CanvasTexture(toile);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geos = panneaux.map((p) => {
    const g = new THREE.PlaneGeometry(p.l, p.h);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (p.i + uv.getX(k)) / 4, uv.getY(k));
    return poser(preparer(g, '#FFFFFF', { uv: true }), p.x, p.y + p.h / 2, p.z);
  });
  const mesh = new THREE.Mesh(fusionner(geos), materiauFleurs(tex, 0.3));
  mesh.name = 'bouquets-vitrine';
  mesh.renderOrder = 1;
  return {
    mesh,
    poser(i, image) {
      ctx.clearRect(i * L, 0, L, H);
      ctx.drawImage(image, i * L, 0, L, H);
      tex.needsUpdate = true;
    },
  };
}

// Atlas 6 x 4 (une case par jour, 192 px comme les aperçus) et un seul maillage pour tous les panneaux.
function jardinieresFleurs(panneaux) {
  const T = 192;
  const toile = document.createElement('canvas');
  toile.width = T * COLONNES;
  toile.height = T * ETAGES;
  const ctx = toile.getContext('2d');
  const tex = new THREE.CanvasTexture(toile);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geos = panneaux.map((p) => {
    const g = new THREE.PlaneGeometry(p.l, p.l);
    const i = p.jour - 1;
    const c = i % COLONNES;
    const r = Math.floor(i / COLONNES);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (c + uv.getX(k)) / COLONNES, (ETAGES - 1 - r + uv.getY(k)) / ETAGES);
    return poser(preparer(g, '#FFFFFF', { uv: true }), p.x, p.y, p.z);
  });
  const mesh = new THREE.Mesh(fusionner(geos), materiauFleurs(tex));
  mesh.name = 'fleurs-jardinieres';
  mesh.renderOrder = 1;
  return {
    mesh,
    poser(jour, image) {
      const i = jour - 1;
      const x = (i % COLONNES) * T;
      const y = Math.floor(i / COLONNES) * T;
      ctx.clearRect(x, y, T, T);
      ctx.drawImage(image, x, y, T, T);
      tex.needsUpdate = true;
    },
  };
}

// Fleur peinte de jour, posée la nuit : lune froide, lueur chaude de la fenêtre derrière, lumières chaudes proches.
function materiauFleurs(tex, lueur = 0.42) {
  return new THREE.ShaderMaterial({
    uniforms: { ...UN, uCarte: { value: tex }, uLueur: { value: col(COUL.lumiereChaude).multiplyScalar(lueur) } },
    vertexShader: NUIT_VERT,
    defines: { AVEC_UV: '' },
    fragmentShader: /* glsl */ `
      uniform sampler2D uCarte; uniform vec3 uLueur; uniform vec4 uChauds[${MAX_CHAUDS}]; uniform vec3 uChaudsCouleur[${MAX_CHAUDS}];
      uniform vec3 uCielNuit; uniform vec3 uLuneCouleur;
      varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vUv;
      void main() {
        vec4 t = texture2D(uCarte, vUv);
        if (t.a < 0.04) discard;
        vec3 alb = t.rgb / t.a; // l'aperçu est rendu sur fond transparent noir : couleurs prémultipliées
        vec3 c = alb * (uCielNuit * 1.15 + uLuneCouleur * 0.7 + uLueur);
        for (int k = 0; k < ${MAX_CHAUDS}; k++) {
          vec4 L = uChauds[k]; if (L.w <= 0.0) continue;
          float att = 1.0 - smoothstep(0.0, L.w, length(L.xyz - vW)); c += alb * uChaudsCouleur[k] * att * att * 0.8;
        }
        gl_FragColor = vec4(c, smoothstep(0.04, 0.5, t.a));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
}

// Ruban de la couleur de la fleur choisie : une bande qui fait le tour de la jardinière, petit nœud plat devant.
// (x, y, z) = centre de la jardinière ; l = sa largeur.
function ruban(x, y, z, couleur, l) {
  const g = [];
  g.push(poser(boite(l + 0.006, 0.016, 0.056, couleur), x, y - 0.002, z));
  const xn = x + l * 0.3;
  for (const s of [-1, 1]) {
    g.push(poser(boite(0.026, 0.017, 0.007, couleur, 0.004, 2), xn + s * 0.013, y + 0.001, z + 0.031, 0, 0, s * 0.35));
    g.push(poser(boite(0.008, 0.026, 0.005, couleur), xn + s * 0.008, y - 0.016, z + 0.03, 0, 0, s * 0.35));
  }
  g.push(poser(boite(0.01, 0.012, 0.008, couleur, 0.003, 2), xn, y, z + 0.034));
  return g;
}

// Étoile à 4 branches (✦), plate.
function etoile(r, ri, couleur) {
  const f = new THREE.Shape();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 2;
    const rr = k % 2 ? ri : r;
    if (k === 0) f.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else f.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return preparer(new THREE.ShapeGeometry(f), couleur);
}

// Le rouge-gorge : corps et tête séparés (la tête tourne par à-coups), petits sautillements le long du rebord.
// Immobile si « réduire les animations » est demandé (UN.uMouvement = 0).
function construireRougeGorge(e = 1.35, bornes = [-0.1, 0.08], graine = 7) {
  const oiseau = new THREE.Group();
  oiseau.name = 'rouge-gorge';
  const mat = materiauNuit();
  const corps = new THREE.Mesh(fusionner([
    poser(sphere(0.034, COUL.rougeGorgeDos, 10, 8), 0, 0.03, 0, 0, 0, 0, 1, 0.85, 1.15),
    poser(sphere(0.026, COUL.rougeGorgeGorge, 10, 8), 0.004, 0.03, 0.018, 0, 0, 0, 1, 1, 0.8),
    poser(boite(0.022, 0.008, 0.04, COUL.rougeGorgeDos), -0.006, 0.034, -0.04, 0.5, 0, 0),
    poser(cylindre(0.002, 0.002, 0.016, '#3A2A1E', 4), -0.008, 0.002, 0.006),
    poser(cylindre(0.002, 0.002, 0.016, '#3A2A1E', 4), 0.01, 0.002, 0.006),
  ]), mat);
  const pivot = new THREE.Group();
  pivot.position.set(0.006, 0.068, 0.012);
  const tete = new THREE.Mesh(fusionner([
    sphere(0.022, COUL.rougeGorgeDos, 10, 8),
    poser(sphere(0.012, COUL.rougeGorgeGorge, 8, 6), 0.002, -0.006, 0.016),
    poser(cone(0.006, 0.02, '#3A2A1E', 6), 0.002, -0.002, 0.028, Math.PI / 2, 0, 0),
    poser(sphere(0.004, '#1A1410', 5, 4), 0.016, 0.004, 0.01),
    poser(sphere(0.004, '#1A1410', 5, 4), -0.016, 0.004, 0.014),
  ]), mat);
  pivot.add(tete);
  oiseau.add(corps, pivot);
  oiseau.scale.setScalar(e);
  const rng = creerAleatoire(graine * 31 + 5);
  let dx = 0; // décalage courant par rapport à la position de base
  let attente = 1.4;
  let saut = null; // { de, vers, t, n }
  let cap = 0.35; // orientation du corps (un peu tourné vers la gauche de l'écran)
  let teteAngle = 0;
  let teteVers = 0.4;
  let teteAttente = 0.6;
  let horloge = 0;
  oiseau.userData = {
    base: new THREE.Vector3(),
    x0: 0,
    animer(dt) {
      if (UN.uMouvement.value === 0) return;
      horloge += dt;
      // Tête : de petits coups secs, puis immobile.
      teteAttente -= dt;
      if (teteAttente <= 0) {
        teteVers = [-0.9, -0.45, 0, 0.35, 0.8][Math.floor(rng() * 5)];
        teteAttente = 0.45 + rng() * 1.1;
      }
      teteAngle += (teteVers - teteAngle) * Math.min(1, dt * 22);
      pivot.rotation.y = teteAngle;
      pivot.rotation.z = Math.sin(teteAngle * 2.0) * 0.12;
      // Sautillements le long du rebord, entre les bornes (relatives au centre de la fenêtre).
      const b = oiseau.userData.base;
      const xRel = b.x - oiseau.userData.x0;
      attente -= dt;
      if (!saut && attente <= 0) {
        const lo = bornes[0] - xRel;
        const hi = bornes[1] - xRel;
        let cible = lo + rng() * (hi - lo);
        if (Math.abs(cible - dx) < 0.018) cible = dx + (cible < dx ? -0.022 : 0.022);
        cible = Math.min(hi, Math.max(lo, cible));
        saut = { de: dx, vers: cible, t: 0, n: rng() < 0.35 ? 2 : 1 };
        attente = 1.3 + rng() * 2.6;
      }
      let capVoulu = 0.35;
      let haut = 0;
      if (saut) {
        saut.t = Math.min(1, saut.t + dt / (0.24 * saut.n));
        const k = saut.t;
        dx = saut.de + (saut.vers - saut.de) * k;
        haut = Math.abs(Math.sin(Math.PI * k * saut.n)) * 0.02;
        capVoulu = saut.vers > saut.de ? 1.1 : -0.7;
        if (saut.t >= 1) saut = null;
      }
      cap += (capVoulu - cap) * Math.min(1, dt * 14);
      oiseau.rotation.y = cap;
      oiseau.position.set(b.x + dx, b.y + haut, b.z);
      corps.scale.y = haut > 0 ? 0.94 : 1 + 0.02 * Math.sin(horloge * 4);
    },
  };
  return oiseau;
}

// Ampoules des guirlandes en cours de construction (maillage à part, qui scintille) ; null hors de construireMaison.
let SCINTILLANTS = null;

function guirlande(points, { solides, emissifs, halos }, ampoules = 14, couleurs = [COUL.lumiere, '#FFD98E', COUL.lumiereChaude]) {
  const courbe = new THREE.CatmullRomCurve3(points);
  const tube = new THREE.TubeGeometry(courbe, Math.max(12, points.length * 10), 0.018, 5, false);
  solides.push(preparer(tube, COUL.sapin));
  for (let i = 0; i < ampoules; i++) {
    const t = (i + 0.5) / ampoules;
    const p = courbe.getPointAt(t);
    const c = couleurs[i % couleurs.length];
    (SCINTILLANTS || emissifs).push(poser(sphere(0.017, c, 6, 5), p.x, p.y - 0.022, p.z + 0.01));
    if (i % 3 === 0) halos.push({ p: new THREE.Vector3(p.x, p.y - 0.022, p.z + 0.02), taille: 0.09, couleur: c, force: 0.45 });
  }
}

function boutique({ solides, neigeux, emissifs, chauds, halos, zBoutique, ferme, etats, chevalet, pancarte, extras, myosotisSurprise, toiles, fleursApercu = false, vitrinePanneaux = [], vitrine = {} }) {
  const H = DIM.hautBoutique;
  const zf = zBoutique;
  const zc = zf + 0.01;
  // Façade de la boutique : morceaux de plâtre autour de la porte et de la vitrine.
  const porte = { x: -0.55, l: 0.34, h: 0.6 };
  const vit = { x: 0.27, l: 0.98, h: 0.44, y0: 0.1 };
  const pan = (x0, x1, y0, y1) => solides.push(assombrirBas(poser(boite(x1 - x0, y1 - y0, 0.06, COUL.platre), (x0 + x1) / 2, (y0 + y1) / 2, zf - 0.03), 0, 0.3, 0.3));
  const L = DIM.largeur / 2;
  pan(-L, porte.x - porte.l / 2, 0.06, H);
  pan(porte.x + porte.l / 2, vit.x - vit.l / 2, 0.06, H);
  pan(vit.x + vit.l / 2, L, 0.06, H);
  pan(porte.x - porte.l / 2, porte.x + porte.l / 2, porte.h + 0.06, H);
  pan(vit.x - vit.l / 2, vit.x + vit.l / 2, vit.y0 + vit.h, H);
  pan(vit.x - vit.l / 2, vit.x + vit.l / 2, 0.06, vit.y0);
  // Colombages de la boutique.
  for (const x of [-L, porte.x - porte.l / 2 - 0.03, porte.x + porte.l / 2 + 0.03, vit.x - vit.l / 2 - 0.03, vit.x + vit.l / 2 + 0.03, L]) {
    solides.push(poser(boite(0.045, H - 0.06, 0.035, COUL.colombage), x, H / 2 + 0.03, zc));
  }
  solides.push(poser(boite(DIM.largeur + 0.06, 0.06, 0.05, COUL.colombage), 0, H - 0.03, zc + 0.005));

  // Porte vert sapin, couronne et nœud.
  solides.push(poser(boite(porte.l - 0.02, porte.h - 0.02, 0.04, COUL.porte, 0.012), porte.x, 0.06 + porte.h / 2, zf - 0.005));
  for (const dy of [0.16, 0.42]) solides.push(poser(boite(porte.l - 0.08, 0.012, 0.012, '#34503F'), porte.x, 0.06 + dy, zf + 0.018));
  solides.push(poser(sphere(0.014, COUL.laiton, 8, 6), porte.x + porte.l / 2 - 0.06, 0.38, zf + 0.03));
  const couronne = preparer(new THREE.TorusGeometry(0.075, 0.03, 8, 18), COUL.sapin);
  neigeux.push(poser(couronne, porte.x, 0.5, zf + 0.04));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    solides.push(poser(sphere(0.011, COUL.baie, 6, 5), porte.x + Math.cos(a) * 0.078, 0.5 + Math.sin(a) * 0.078, zf + 0.07));
  }
  solides.push(poser(boite(0.07, 0.035, 0.02, COUL.baie, 0.008), porte.x, 0.42, zf + 0.07));
  solides.push(poser(boite(0.02, 0.07, 0.015, COUL.baie), porte.x - 0.018, 0.38, zf + 0.07, 0, 0, 0.3));
  solides.push(poser(boite(0.02, 0.07, 0.015, COUL.baie), porte.x + 0.018, 0.38, zf + 0.07, 0, 0, -0.3));
  // Pancarte de la porte (texte peint par le code, voir pancarteTexte) : suspendue sous la couronne.
  extras.push(...pancarteMeshes(porte.x, 0.3, zf + 0.045, ferme, pancarte));
  // Seuil enneigé.
  solides.push(poser(boite(porte.l + 0.12, 0.05, 0.16, COUL.pierre, 0.02), porte.x, 0.025, zf + 0.06));

  // Vitrine creusée : fond chaud, étagère, les 4 vases, cadre et petits bois.
  const zFondVitrine = zf - 0.24;
  const fond = boite(vit.l, vit.h, 0.02, ferme ? '#5A4430' : COUL.lumiereChaude);
  const fc = fond.attributes.color;
  const fp = fond.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const t = 1 - Math.min(1, Math.hypot(fp.getX(i) / (vit.l / 2), (fp.getY(i) + 0.05) / (vit.h / 2)) * 0.7);
    const f = 0.55 + 0.6 * t;
    fc.setXYZ(i, fc.getX(i) * f, fc.getY(i) * f, fc.getZ(i) * f);
  }
  emissifs.push(poser(fond, vit.x, vit.y0 + vit.h / 2, zFondVitrine));
  solides.push(poser(boite(vit.l, 0.02, 0.26, COUL.bois), vit.x, vit.y0 + 0.01, zf - 0.12));
  // Joues de la vitrine (épaisseur du mur).
  for (const s of [-1, 1]) solides.push(poser(boite(0.02, vit.h, 0.26, COUL.platreOmbre), vit.x + s * vit.l / 2, vit.y0 + vit.h / 2, zf - 0.12));
  solides.push(poser(boite(vit.l, 0.02, 0.26, COUL.platreOmbre), vit.x, vit.y0 + vit.h, zf - 0.12));
  // Les 4 vases suivent l'avancée : colis kraft tant que la ligne n'a pas commencé, puis le vase qui se remplit.
  const lignes = ['I', 'II', 'III', 'IV'];
  const faits = lignes.map((_, i) => etats.slice(i * 6, i * 6 + 6).filter((e) => e.etat !== 'futur').length);
  const centresVases = [];
  for (let i = 0; i < 4; i++) {
    const vx = vit.x + 0.03 + (i - 1.5) * 0.19;
    const vy = vit.y0 + 0.02;
    const vz = zf - 0.13;
    centresVases.push(new THREE.Vector3(vx, vy + 0.15, vz));
    const vaseChoisi = etats[i * 6].etat === 'passe' || Boolean(etats[i * 6].espece);
    if (fleursApercu && vaseChoisi) {
      // Le vrai bouquet de la ligne, rendu dans une image (vase compris), posé debout sur l'étagère.
      vitrinePanneaux.push({ i, ligne: lignes[i], x: vx, y: vy - 0.006, z: vz, l: BOUQUET_VITRINE.l, h: BOUQUET_VITRINE.h });
    } else if (faits[i] > 0 && !fleursApercu) {
      const v = VASES[lignes[i]][['jarre', 'potiche', 'rond', 'potiche'][i]];
      const profil = [[0.0, 0], [0.04, 0], [0.055, 0.03], [0.062, 0.07], [0.05, 0.11], [0.03, 0.135], [0.034, 0.15], [0.0, 0.15]];
      const g = new THREE.LatheGeometry(profil.map(([r, y]) => new THREE.Vector2(r, y)), 14);
      solides.push(poser(preparer(g, v.corps), vx, vy, vz));
      solides.push(poser(cylindre(0.063, 0.063, 0.012, v.accent, 14), vx, vy + 0.07, vz));
      const pal = PALETTES[lignes[i]].couleurs;
      const n = Math.max(0, faits[i] - 1) * 2;
      for (let k = 0; k < n; k++) {
        const a = k * 2.4;
        const rr = 0.025 + 0.03 * (k % 3) * (n / 10);
        solides.push(poser(sphere(0.03, pal[k % 3], 8, 6), vx + Math.cos(a) * rr, vy + 0.19 + (k % 3) * 0.025, vz + Math.sin(a) * rr * 0.6));
      }
      if (faits[i] >= 5) for (let k = 0; k < 4; k++) solides.push(poser(cone(0.012, 0.09, pal[4], 5), vx - 0.05 + k * 0.035, vy + 0.24, vz - 0.02, 0, 0, (k - 1.5) * 0.4));
    } else {
      solides.push(poser(boite(0.1, 0.08, 0.08, COUL.kraft, 0.01), vx, vy + 0.04, vz));
      solides.push(poser(boite(0.104, 0.012, 0.084, COUL.baie), vx, vy + 0.05, vz));
      solides.push(poser(boite(0.012, 0.084, 0.084, COUL.baie), vx, vy + 0.042, vz));
    }
  }
  // Coins de la vitrine : chevalet (option « vitrine »), tasse de chocolat fumante et livre ouvert.
  const coinG = vit.x - vit.l / 2 + 0.07;
  const coinD = vit.x + vit.l / 2 - 0.13;
  if (chevalet === 'vitrine') { solides.push(...chevaletGeos(coinG, vit.y0 + 0.02, zf - 0.12, 1, false)); toiles.push([coinG, vit.y0 + 0.02, zf - 0.12, 1, false]); }
  // Petite caisse en bois : la tasse et le livre dépassent ainsi de l'appui enneigé.
  solides.push(poser(boite(0.15, 0.06, 0.085, COUL.bois, 0.008, 3), coinD, vit.y0 + 0.05, zf - 0.1));
  solides.push(...tasseGeos(coinD + 0.045, vit.y0 + 0.08, zf - 0.09));
  solides.push(...livreGeos(coinD - 0.03, vit.y0 + 0.09, zf - 0.1, -0.75));
  extras.push(vapeur(coinD + 0.045, vit.y0 + 0.13, zf - 0.09));
  if (myosotisSurprise && faits[3] >= 6) solides.push(...brinMyosotis(vit.x + 0.12, vit.y0 + 0.02, zf - 0.06, '#7FA9E6'));

  Object.assign(vitrine, {
    centre: new THREE.Vector3(vit.x, vit.y0 + vit.h / 2, zf),
    demiLargeur: vit.l / 2,
    demiHauteur: vit.h / 2,
    vases: centresVases, // centre de chaque vase (lignes I à IV), pour savoir lequel on touche
    // Scène finale : la caméra entre dans la vitrine, cadrée sur les 4 vases.
    finale: { cible: new THREE.Vector3(vit.x + 0.03, vit.y0 + 0.3, zf - 0.13), largeur: 0.8, hauteur: 0.4 },
  });

  // Cadre et petits bois devant la vitre.
  solides.push(poser(boite(vit.l + 0.06, 0.04, 0.04, COUL.colombage), vit.x, vit.y0 + vit.h + 0.01, zc + 0.01));
  solides.push(poser(boite(vit.l + 0.08, 0.035, 0.08, COUL.bois, 0.01), vit.x, vit.y0 - 0.005, zc + 0.03));
  solides.push(poser(capsule(0.02, vit.l + 0.02, COUL.neige), vit.x, vit.y0 + 0.022, zc + 0.04, 0, 0, Math.PI / 2, 1, 1, 0.9));
  for (let k = 1; k < 4; k++) solides.push(poser(boite(0.016, vit.h, 0.016, COUL.colombage), vit.x - vit.l / 2 + k * (vit.l / 4), vit.y0 + vit.h / 2, zc));
  solides.push(poser(boite(vit.l, 0.016, 0.016, COUL.colombage), vit.x, vit.y0 + vit.h * 0.8, zc));

  // Lanterne murale entre la porte et la vitrine.
  const lx = (porte.x + porte.l / 2 + vit.x - vit.l / 2) / 2;
  solides.push(poser(boite(0.012, 0.012, 0.08, COUL.colombage), lx, 0.62, zf + 0.04));
  solides.push(poser(boite(0.06, 0.012, 0.06, COUL.colombage), lx, 0.6, zf + 0.09));
  emissifs.push(poser(boite(0.045, 0.07, 0.045, COUL.lumiere), lx, 0.555, zf + 0.09));
  solides.push(poser(cone(0.045, 0.035, COUL.colombage, 4), lx, 0.61, zf + 0.09, 0, Math.PI / 4, 0));

  // Guirlande au-dessus de la boutique.
  guirlande([
    new THREE.Vector3(-L - 0.02, H - 0.035, zf + 0.07), new THREE.Vector3(-0.5, H - 0.075, zf + 0.09),
    new THREE.Vector3(0.0, H - 0.045, zf + 0.08), new THREE.Vector3(0.5, H - 0.08, zf + 0.09), new THREE.Vector3(L + 0.02, H - 0.035, zf + 0.07),
  ], { solides, emissifs, halos }, 18);

  if (!ferme) {
    chauds.push({ p: new THREE.Vector3(vit.x, vit.y0 + 0.2, zf + 0.25), r: 1.4, couleur: COUL.lumiereChaude, force: 1.25 });
    halos.push({ p: new THREE.Vector3(vit.x, vit.y0 + vit.h / 2, zf + 0.02), taille: 1.2, couleur: COUL.lumiereChaude, force: 0.35 });
  }
  chauds.push({ p: new THREE.Vector3(lx, 0.55, zf + 0.2), r: 0.7, couleur: COUL.lumiere, force: 0.95 });
  halos.push({ p: new THREE.Vector3(lx, 0.555, zf + 0.12), taille: 0.35, couleur: COUL.lumiere, force: 0.7 });
}

// Enseigne au-dessus de la vitrine (mot peint par le code).
function enseigneFleuriste() {
  const tex = texteEnseigne('Fleuriste');
  const g = preparer(new THREE.PlaneGeometry(0.56, 0.12), COUL.porte, { uv: true });
  const m = new THREE.Mesh(fusionner([g]), materiauNuit({ carte: tex, encre: COUL.creme }));
  m.position.set(0.27, 0.62, DIM.profondeur / 2 + 0.03);
  const planche = new THREE.Mesh(fusionner([boite(0.6, 0.15, 0.025, COUL.bois, 0.008)]), materiauNuit());
  planche.position.set(0.27, 0.62, DIM.profondeur / 2 + 0.014);
  const neige = new THREE.Mesh(fusionner([poser(capsule(0.016, 0.56, COUL.neige), 0, 0, 0, 0, 0, Math.PI / 2)]), materiauNuit());
  neige.position.set(0.27, 0.705, DIM.profondeur / 2 + 0.02);
  const g0 = new THREE.Group();
  g0.add(planche, m, neige);
  g0.position.y = 0;
  return g0;
}

function toit({ solides, emissifs, chauds, halos, chevalet, toiles }) {
  const k = ETAGES - 1;
  const y0 = baseEtage(ETAGES);
  const zAv = avantEtage(k) + 0.02;
  const zFond = -DIM.profondeur / 2 - 0.12;
  const demi = DIM.largeur / 2 + 0.03 * ETAGES;
  const hP = DIM.haussePignon;
  // Pignon triangulaire en plâtre.
  const forme = new THREE.Shape();
  forme.moveTo(-demi, 0);
  forme.lineTo(demi, 0);
  forme.lineTo(0, hP);
  forme.closePath();
  const pignon = new THREE.ExtrudeGeometry(forme, { depth: zAv - zFond - 0.1, bevelEnabled: false });
  solides.push(poser(preparer(pignon, COUL.platre), 0, y0, zFond + 0.05));
  // Colombages du pignon.
  const zc = zAv + 0.01;
  solides.push(poser(boite(demi * 2 + 0.04, 0.05, 0.035, COUL.colombage), 0, y0 + 0.025, zc));
  solides.push(poser(boite(demi * 1.25, 0.04, 0.03, COUL.colombage), 0, y0 + hP * 0.45, zc));
  for (const s of [-1, 1]) {
    solides.push(poser(boite(0.04, hP * 0.42, 0.03, COUL.colombage), s * demi * 0.5, y0 + hP * 0.22, zc));
    solides.push(poser(boite(0.035, hP * 0.5, 0.028, COUL.colombage), s * demi * 0.28, y0 + hP * 0.68, zc, 0, 0, s * 0.62));
  }
  // Œil-de-bœuf allumé.
  const yo = y0 + hP * 0.24;
  const ro = chevalet === 'grenier' ? 0.135 : 0.1;
  solides.push(poser(preparer(new THREE.TorusGeometry(ro, 0.022, 8, 20), COUL.colombage), 0, yo, zc + 0.01));
  emissifs.push(poser(preparer(new THREE.CircleGeometry(ro - 0.01, 18), COUL.lumiere), 0, yo, zc));
  if (chevalet !== 'grenier') {
    solides.push(poser(boite(0.012, 0.18, 0.01, COUL.colombage), 0, yo, zc + 0.012));
    solides.push(poser(boite(0.18, 0.012, 0.01, COUL.colombage), 0, yo, zc + 0.012));
  }
  // Chevalet vu en ombre chinoise derrière l'œil-de-bœuf (clin d'œil, option « grenier »).
  if (chevalet === 'grenier') { solides.push(...chevaletGeos(0.0, yo - 0.105, zc + 0.004, 0.8, true)); toiles.push([0.0, yo - 0.105, zc + 0.004, 0.8, true]); }
  chauds.push({ p: new THREE.Vector3(0, yo, zc + 0.25), r: 0.4, couleur: COUL.lumiere, force: 0.6 });
  halos.push({ p: new THREE.Vector3(0, yo, zc + 0.03), taille: 0.3, couleur: COUL.lumiere, force: 0.45 });

  // Deux pans de toit : planche de couverture et épaisse neige arrondie.
  const debord = 0.09;
  const angle = Math.atan2(hP, demi);
  const longueur = (demi + debord) / Math.cos(angle);
  const prof = zAv - zFond + 0.16;
  const zMilieu = (zAv + 0.16 + zFond) / 2;
  for (const s of [-1, 1]) {
    const cx = s * (demi + debord) / 2;
    const cy = y0 + hP - (hP * (demi + debord) / demi) / 2;
    const rz = -s * angle;
    const nx = -Math.sin(rz);
    const ny = Math.cos(rz);
    solides.push(poser(boite(longueur, 0.05, prof, COUL.toit, 0.012), cx + nx * 0.03, cy + ny * 0.03, zMilieu, 0, 0, rz));
    solides.push(bosseler(poser(boite(longueur + 0.02, 0.11, prof + 0.05, COUL.neige, 0.05), cx + nx * 0.1, cy + ny * 0.1, zMilieu, 0, 0, rz), 0.012, s * 5));
  }
  solides.push(poser(capsule(0.085, prof - 0.06, COUL.neige), 0, y0 + hP + 0.11, zMilieu, Math.PI / 2, 0, 0));

  // Cheminée en brique, chapeau de neige.
  const cx = 0.55;
  const czz = -0.2;
  solides.push(bosseler(poser(boite(0.24, 0.62, 0.24, COUL.brique, 0.02), cx, y0 + hP * 0.62 + 0.12, czz), 0.006, 9));
  solides.push(poser(boite(0.3, 0.06, 0.3, COUL.brique, 0.015), cx, y0 + hP * 0.62 + 0.42, czz));
  solides.push(poser(boite(0.32, 0.08, 0.32, COUL.neige, 0.035), cx, y0 + hP * 0.62 + 0.48, czz));

  // Guirlande le long des rives du pignon.
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const x = s * (demi + debord * 0.6) * (1 - t);
      const y = y0 + hP * t + (demi + debord * 0.6 - (demi + debord * 0.6) * (1 - t)) * 0 - 0.02 - Math.sin(t * Math.PI * 4) * 0.025 - (1 - t) * debord * Math.tan(angle) * 0.6;
      pts.push(new THREE.Vector3(x, y, zAv + 0.17));
    }
    guirlande(pts, { solides, emissifs, halos }, 11);
  }
}

function sapin(x, z, h, { neigeux, emissifs, halos }, ampoules = 0, rng = Math.random) {
  const etages = 4;
  neigeux.push(poser(cylindre(0.03, 0.04, h * 0.18, COUL.bois, 6), x, h * 0.06, z));
  for (let i = 0; i < etages; i++) {
    const t = i / etages;
    const r = h * (0.36 - t * 0.24);
    const hh = h * 0.42;
    const y = h * 0.12 + t * h * 0.62 + hh / 2;
    neigeux.push(bosseler(poser(cone(r, hh, i % 2 ? COUL.sapin : COUL.sapinClair, 9), x, y, z, 0, i * 0.7, 0), r * 0.06, x * 10 + i));
  }
  for (let i = 0; i < ampoules; i++) {
    const t = rng();
    const a = rng() * Math.PI * 2;
    const y = h * (0.2 + t * 0.7);
    const r = h * (0.34 - (t * 0.7) * 0.3) * 0.9;
    const c = [COUL.lumiere, '#FFD98E', COUL.baie][i % 3];
    emissifs.push(poser(sphere(0.014, c, 6, 5), x + Math.cos(a) * r, y, z + Math.abs(Math.sin(a)) * r));
    if (i % 3 === 0) halos.push({ p: new THREE.Vector3(x + Math.cos(a) * r, y, z + Math.abs(Math.sin(a)) * r), taille: 0.07, couleur: c, force: 0.4 });
  }
}

// La petite serre à gauche : muret de brique, armature vert des volets, vitres à petits bois,
// neige épaisse sur le haut du toit, étagères de pots éclairées par une lampe suspendue. Pignon face à la caméra.
function serre({ solides, neigeux, emissifs, verres, chauds, halos, rng }) {
  const sx = -1.24;
  const sz = 0.08;
  const sl = 0.36; // largeur (x)
  const sp = 0.54; // profondeur (z)
  const hm = 0.075; // muret
  const sh = 0.36; // sablière
  const pente = 0.62;
  const hf = (Math.tan(pente) * sl) / 2;
  const yF = sh + hf; // faîtage
  const e = 0.024; // section de l'armature
  const ARM = COUL.porte; // vert de la porte de la boutique : plus sombre que celui des volets, les petits bois se lisent mieux sur le vitrage allumé
  const zAv = sz + sp / 2;
  const zAr = sz - sp / 2;
  const xG = sx - sl / 2;
  const xD = sx + sl / 2;
  const dl = 0.13; // largeur de la porte
  const yBarre = 0.225; // traverse des vitres

  // Sol intérieur (pas de neige dans la serre) et muret de brique, interrompu par la porte.
  solides.push(poser(boite(sl - 0.01, 0.014, sp - 0.01, COUL.terre), sx, 0.007, sz));
  const muret = (l, p, x, z, graine) => neigeux.push(bosseler(poser(boite(l, hm, p, COUL.brique, 0.012), x, hm / 2, z), 0.004, graine));
  muret(0.03, sp + 0.03, xG, sz, 1);
  muret(0.03, sp + 0.03, xD, sz, 2);
  muret(sl + 0.03, 0.03, sx, zAr, 3);
  const lm = (sl - dl) / 2 + 0.015;
  muret(lm, 0.03, xG - 0.015 + lm / 2, zAv, 4);
  muret(lm, 0.03, xD + 0.015 - lm / 2, zAv, 5);

  // Armature : montants d'angle, sablières, chevrons, faîtage.
  for (const x of [xG, xD]) for (const z of [zAr, zAv]) solides.push(poser(boite(e, sh - hm, e, ARM), x, (hm + sh) / 2, z));
  for (const x of [xG, xD]) neigeux.push(poser(boite(e * 1.3, e, sp + e * 1.6, ARM), x, sh, sz));
  for (const z of [zAr, zAv]) solides.push(poser(boite(sl + e, e, e, ARM), sx, sh, z));
  const lt = sl / 2 / Math.cos(pente);
  for (const s of [-1, 1]) {
    for (let k = 0; k <= 3; k++) {
      const z = zAr + (k / 3) * sp;
      solides.push(poser(boite(lt + e * 0.6, e * 0.8, e * 0.8, ARM), sx + (s * sl) / 4, sh + hf / 2, z, 0, 0, -s * pente));
    }
  }
  solides.push(poser(boite(e, e, sp + e * 2.2, ARM), sx, yF, sz));
  // Épis de faîtage en laiton aux deux bouts.
  for (const z of [zAr - e, zAv + e]) {
    solides.push(poser(sphere(0.013, COUL.laiton, 8, 6), sx, yF + 0.02, z));
    solides.push(poser(cylindre(0.004, 0.006, 0.02, COUL.laiton, 6), sx, yF + 0.008, z));
  }

  // Petits bois. Façade : porte au milieu (montants, traverse, poignée), un poinçon dans le pignon.
  for (const s of [-1, 1]) solides.push(poser(boite(e * 0.8, sh, e * 0.8, ARM), sx + (s * dl) / 2, sh / 2, zAv));
  solides.push(poser(boite(dl, e * 0.7, e * 0.7, ARM), sx, 0.2, zAv + 0.002));
  solides.push(poser(boite(dl + e, e * 0.8, e, ARM), sx, 0.012, zAv)); // seuil
  for (const s of [-1, 1]) solides.push(poser(boite((sl - dl) / 2, e * 0.7, e * 0.7, ARM), sx + s * (dl / 2 + (sl - dl) / 4), yBarre, zAv + 0.002));
  solides.push(poser(sphere(0.009, COUL.laiton, 8, 6), sx + dl / 2 - 0.022, 0.18, zAv + 0.016));
  for (const z of [zAr, zAv]) solides.push(poser(boite(e * 0.7, hf, e * 0.7, ARM), sx, sh + hf / 2, z));
  // Côtés : trois carreaux sur la longueur, une traverse.
  for (const x of [xG, xD]) {
    for (const k of [1, 2]) solides.push(poser(boite(e * 0.7, sh - hm, e * 0.7, ARM), x, (hm + sh) / 2, zAr + (k / 3) * sp));
    solides.push(poser(boite(e * 0.7, e * 0.7, sp, ARM), x, yBarre, sz));
  }

  // Vitres : quatre parois, deux pignons, deux pans de toit (orientations vérifiées : les côtés tournent autour de y).
  const teinte = '#FFB867';
  const vitre = (l, h, x, y, z, ry = 0) => verres.push(poser(preparer(new THREE.PlaneGeometry(l, h), teinte), x, y, z, 0, ry, 0));
  vitre(sl, sh - 0.015, sx, (sh + 0.015) / 2, zAv);
  vitre(sl, sh - hm, sx, (sh + hm) / 2, zAr);
  vitre(sp, sh - hm, xG, (sh + hm) / 2, sz, Math.PI / 2);
  vitre(sp, sh - hm, xD, (sh + hm) / 2, sz, Math.PI / 2);
  const triangle = new THREE.Shape([new THREE.Vector2(-sl / 2, 0), new THREE.Vector2(sl / 2, 0), new THREE.Vector2(0, hf)]);
  for (const z of [zAr, zAv]) verres.push(poser(preparer(new THREE.ShapeGeometry(triangle), teinte), sx, sh, z));
  for (const s of [-1, 1]) {
    const g = poser(preparer(new THREE.PlaneGeometry(lt, sp), teinte), 0, 0, 0, -Math.PI / 2, 0, 0);
    verres.push(poser(g, sx + (s * sl) / 4, sh + hf / 2, sz, 0, 0, -s * pente));
  }

  // Neige : une couche épaisse sur le haut de chaque pan (le bas reste vitré et laisse passer la lumière),
  // un boudin sur le faîtage qui les relie, des congères au pied du muret.
  for (const s of [-1, 1]) {
    const u = 0.68; // milieu de la couche, depuis la sablière (0) vers le faîtage (1)
    const lc = lt * 0.62;
    const ep = 0.036;
    const nx = s * Math.sin(pente);
    const ny = Math.cos(pente);
    const cx = sx + s * (sl / 2) * (1 - u) + nx * (ep / 2 + e * 0.4);
    const cy = sh + hf * u + ny * (ep / 2 + e * 0.4);
    solides.push(bosseler(poser(boite(lc, ep, sp + 0.04, COUL.neige, 0.016), cx, cy, sz, 0, 0, -s * pente), 0.008, s * 7 + 3));
  }
  solides.push(bosseler(poser(capsule(0.032, sp + 0.01, COUL.neige), sx, yF + 0.026, sz, Math.PI / 2, 0, 0, 1, 1, 0.8), 0.006, 11));
  for (const [x, z, l, h, p] of [[xG - 0.02, sz, 0.05, 0.03, 0.2], [xG + 0.06, zAv + 0.03, 0.08, 0.025, 0.035], [xD - 0.05, zAv + 0.03, 0.06, 0.02, 0.03]]) {
    solides.push(bosseler(poser(sphere(1, COUL.neige, 10, 6), x, -0.004, z, 0, 0, 0, l, h, p), 0.006, x * 7 + z));
  }

  // Intérieur : deux étagères le long des côtés, des pots en terre cuite, un petit agrume au fond.
  const ye = 0.15;
  for (const s of [-1, 1]) {
    const xe = sx + s * (sl / 2 - 0.055);
    solides.push(poser(boite(0.085, 0.012, sp - 0.06, COUL.bois), xe, ye, sz));
    for (const z of [zAr + 0.09, zAv - 0.09]) solides.push(poser(boite(0.01, ye, 0.01, COUL.bois), xe, ye / 2, z));
    for (let k = 0; k < 3; k++) {
      const z = zAr + 0.1 + k * ((sp - 0.2) / 2) + rng.entre(-0.012, 0.012);
      const x = xe + rng.entre(-0.01, 0.01);
      solides.push(poser(cylindre(0.021, 0.016, 0.034, COUL.brique, 8), x, ye + 0.023, z));
      const type = (k + (s > 0 ? 1 : 0)) % 3;
      if (type === 0) {
        solides.push(bosseler(poser(cone(0.022, 0.065, COUL.sapinClair, 7), x, ye + 0.07, z), 0.003, k + s));
      } else if (type === 1) {
        for (let f = 0; f < 5; f++) {
          const a = (f / 5) * Math.PI * 2 + s;
          solides.push(poser(sphere(0.013, COUL.baie, 6, 4), x + Math.cos(a) * 0.012, ye + 0.05, z + Math.sin(a) * 0.012, 0, 0, 0, 1, 0.55, 1));
        }
        solides.push(poser(sphere(0.006, '#E8B04B', 6, 4), x, ye + 0.056, z));
      } else {
        solides.push(bosseler(poser(sphere(0.025, COUL.sapin, 8, 6), x, ye + 0.055, z, 0, 0, 0, 1, 0.85, 1), 0.004, k * 3 + s));
        for (let f = 0; f < 3; f++) solides.push(poser(sphere(0.008, COUL.creme, 6, 4), x + Math.cos(f * 2.1) * 0.017, ye + 0.068, z + Math.sin(f * 2.1) * 0.017));
      }
    }
  }
  const xa = sx;
  const za = zAr + 0.1;
  solides.push(poser(cylindre(0.034, 0.026, 0.05, COUL.brique, 9), xa, 0.039, za));
  solides.push(poser(cylindre(0.005, 0.006, 0.09, COUL.bois, 5), xa, 0.1, za));
  solides.push(bosseler(poser(sphere(0.06, COUL.sapin, 10, 8), xa, 0.18, za, 0, 0, 0, 1, 0.9, 1), 0.008, 21));
  for (let f = 0; f < 6; f++) {
    const a = f * 1.9 + 0.4;
    solides.push(poser(sphere(0.011, '#E8B04B', 6, 4), xa + Math.cos(a) * 0.05, 0.16 + (f % 3) * 0.025, za + Math.abs(Math.sin(a)) * 0.05));
  }

  // Lumière : fond chaud en dégradé (plus vif en bas, près des pots) et lampe suspendue au faîtage.
  const fond = new THREE.PlaneGeometry(sl - 0.04, sh - hm, 1, 4);
  {
    const pos = fond.attributes.position;
    const c0 = col(COUL.lumiereChaude);
    const a = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getY(i) + (sh - hm) / 2) / (sh - hm);
      const f = 1.15 - 0.6 * t;
      a.set([c0.r * f, c0.g * f, c0.b * f], i * 3);
    }
    fond.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  emissifs.push(poser(preparer(fond), sx, (sh + hm) / 2, zAr + 0.02));
  const yl = yF - 0.1;
  solides.push(poser(boite(0.003, yF - yl - 0.02, 0.003, '#2A2A2A'), sx, (yF + yl) / 2 + 0.01, sz + 0.04));
  solides.push(poser(cone(0.022, 0.018, ARM, 8), sx, yl + 0.016, sz + 0.04));
  emissifs.push(poser(sphere(0.014, COUL.lumiere, 8, 6), sx, yl, sz + 0.04));
  chauds.push({ p: new THREE.Vector3(sx, yl, sz + 0.06), r: 0.62, couleur: COUL.lumiereChaude, force: 0.85 });
  halos.push({ p: new THREE.Vector3(sx, yl, sz + 0.06), taille: 0.32, couleur: COUL.lumiere, force: 0.5 });
  halos.push({ p: new THREE.Vector3(sx, 0.2, zAv + 0.03), taille: 0.55, couleur: COUL.lumiereChaude, force: 0.3 });

  // Deux pierres de passage devant la porte.
  for (let i = 0; i < 2; i++) {
    solides.push(poser(boite(0.1, 0.022, 0.07, COUL.pierre, 0.01), sx + (i ? 0.025 : -0.01), 0.0, zAv + 0.12 + i * 0.11, 0, rng() * 0.5, 0));
  }
}

function abords({ solides, neigeux, emissifs, verres, chauds, halos, rng }) {
  // Sapins : un grand à droite, un petit derrière, un plus petit derrière la serre (devant, il la cachait).
  sapin(1.16, 0.42, 1.05, { neigeux, emissifs, halos }, 14, rng);
  sapin(1.25, -0.42, 0.78, { neigeux, emissifs, halos }, 0, rng);
  sapin(-1.36, -0.42, 0.62, { neigeux, emissifs, halos }, 0, rng);

  // La petite serre à gauche, qui brille.
  serre({ solides, neigeux, emissifs, verres, chauds, halos, rng });

  // Banc enneigé devant à droite, lanterne posée dans la neige à gauche du chemin.
  const bx = 0.95;
  const bz = 0.95;
  neigeux.push(poser(boite(0.42, 0.03, 0.12, COUL.bois, 0.01), bx, 0.16, bz));
  neigeux.push(poser(boite(0.42, 0.1, 0.02, COUL.bois, 0.008), bx, 0.25, bz - 0.06));
  for (const s of [-1, 1]) solides.push(poser(boite(0.03, 0.15, 0.1, COUL.bois), bx + s * 0.17, 0.075, bz));
  solides.push(poser(capsule(0.02, 0.38, COUL.neige), bx, 0.185, bz, 0, 0, Math.PI / 2, 1, 1, 2.2));
  // Deux colis kraft sur le banc.
  solides.push(poser(boite(0.08, 0.06, 0.07, COUL.kraft, 0.008), bx - 0.08, 0.205, bz));
  solides.push(poser(boite(0.084, 0.01, 0.074, COUL.baie), bx - 0.08, 0.21, bz));
  solides.push(poser(boite(0.065, 0.05, 0.06, COUL.kraft, 0.008), bx + 0.04, 0.2, bz + 0.01, 0, 0.4, 0));

  const lx = -0.18;
  const lz = 1.0;
  solides.push(poser(boite(0.07, 0.015, 0.07, COUL.colombage), lx, 0.012, lz));
  emissifs.push(poser(boite(0.05, 0.08, 0.05, COUL.lumiere), lx, 0.06, lz));
  solides.push(poser(cone(0.05, 0.04, COUL.colombage, 4), lx, 0.12, lz, 0, Math.PI / 4, 0));
  solides.push(poser(preparer(new THREE.TorusGeometry(0.02, 0.004, 4, 10), COUL.colombage), lx, 0.15, lz));
  chauds.push({ p: new THREE.Vector3(lx, 0.12, lz), r: 0.5, couleur: COUL.lumiere, force: 0.9 });
  halos.push({ p: new THREE.Vector3(lx, 0.07, lz + 0.02), taille: 0.3, couleur: COUL.lumiere, force: 0.7 });

  // Pierres de passage de la porte au bord de l'îlot.
  for (let i = 0; i < 3; i++) {
    solides.push(poser(boite(0.13, 0.025, 0.09, COUL.pierre, 0.012), -0.55 + (i % 2 ? 0.03 : -0.02), 0.0, 0.86 + i * 0.12, 0, rng() * 0.6, 0));
  }
}

function particules() {
  const g0 = new THREE.Group();
  const rng = creerAleatoire(42);
  // Neige qui tombe.
  {
    const n = 220;
    const pos = new Float32Array(n * 3);
    const gr = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([rng.entre(-2.2, 2.2), rng.entre(-1.4, 4.6), rng.entre(-1.2, 1.8)], i * 3);
      gr[i] = rng();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aGraine', new THREE.BufferAttribute(gr, 1));
    const p = new THREE.Points(g, materiauParticules('neige'));
    p.frustumCulled = false;
    p.renderOrder = 4;
    g0.add(p);
  }
  // Étoiles, loin derrière.
  {
    const n = 90;
    const pos = new Float32Array(n * 3);
    const gr = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([rng.entre(-5, 5), rng.entre(1.2, 8), -6], i * 3);
      gr[i] = rng();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aGraine', new THREE.BufferAttribute(gr, 1));
    const p = new THREE.Points(g, materiauParticules('etoile'));
    p.frustumCulled = false;
    g0.add(p);
  }
  // Fumée de la cheminée.
  {
    const n = 14;
    const pos = new Float32Array(n * 3);
    const gr = new Float32Array(n);
    const yc = baseEtage(ETAGES) + DIM.haussePignon * 0.62 + 0.55;
    for (let i = 0; i < n; i++) {
      pos.set([0.55, yc, -0.2], i * 3);
      gr[i] = i / n;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aGraine', new THREE.BufferAttribute(gr, 1));
    const p = new THREE.Points(g, materiauParticules('fumee'));
    p.frustumCulled = false;
    p.renderOrder = 1;
    g0.add(p);
  }
  return g0;
}

// ---------- Clins d'œil ----------

// Texte de la pancarte : message personnel, donc encodé (règle 6 de CLAUDE.md : rien de personnel en clair).
// Attention : c'est un simple masquage (base64), pas un secret. Décodé au moment de peindre la pancarte.
// Verdict du 2026-11-19 : « Ouvert » / « Fermé » seulement ; les phrases personnelles du prototype restent hors du site.
const PANCARTE = {
  ferme: 'T3V2ZXJ0dXJlIGxlIDFlciBkw6ljZW1icmU=', // « Ouverture le 1er décembre »
  mot: 'T3V2ZXJ0', // « Ouvert »
  motFerme: 'RmVybcOp', // « Fermé »
};
export function decoder(b64) {
  return new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
}

// Peint un texte sur plusieurs lignes, la taille de police s'adapte à la place disponible.
function texteLignes(texte, l = 512, h = 256, maxCar = 18) {
  const mots = texte.split(' ');
  const lignes = [];
  let cur = '';
  for (const m of mots) {
    if ((cur + ' ' + m).trim().length > maxCar && cur) { lignes.push(cur); cur = m; } else cur = (cur + ' ' + m).trim();
  }
  if (cur) lignes.push(cur);
  const cv = document.createElement('canvas');
  cv.width = l;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Taille de police : la plus grande qui tient en hauteur et en largeur (mesurée, pas estimée).
  let taille = h / (lignes.length * 1.15);
  const police = (t) => `bold ${Math.floor(t)}px Georgia, "DejaVu Serif", serif`;
  ctx.font = police(taille);
  while (taille > 8 && Math.max(...lignes.map((x) => ctx.measureText(x).width)) > l * 0.9) {
    taille *= 0.94;
    ctx.font = police(taille);
  }
  lignes.forEach((ln, i) => ctx.fillText(ln, l / 2, h / 2 + (i - (lignes.length - 1) / 2) * taille * 1.12));
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = 4;
  return { tex: t, lignes };
}

function pancarteMeshes(x, y, z, ferme, mode) {
  const cle = ferme ? (mode === 'mot' ? 'motFerme' : 'ferme') : mode;
  const texte = decoder(PANCARTE[cle] || PANCARTE.mot);
  const L = 0.25;
  const H = 0.13;
  const { tex } = texteLignes(texte, 512, 266, mode === 'complet' || (ferme && mode !== 'mot') ? 17 : 22);
  const plaque = new THREE.Mesh(fusionner([preparer(new THREE.PlaneGeometry(L - 0.02, H - 0.02), COUL.kraft, { uv: true })]), materiauNuit({ carte: tex, encre: '#3A2416' }));
  plaque.position.set(x, y, z + 0.009);
  const cadre = new THREE.Mesh(fusionner([
    boite(L, H, 0.012, '#9A7444', 0.008, 3),
    poser(cylindre(0.002, 0.002, 0.09, '#4A3A2E', 4), -0.07, H / 2 + 0.03, 0, 0, 0, -0.9),
    poser(cylindre(0.002, 0.002, 0.09, '#4A3A2E', 4), 0.07, H / 2 + 0.03, 0, 0, 0, 0.9),
    poser(sphere(0.007, COUL.laiton, 5, 4), 0, H / 2 + 0.06, -0.004),
  ]), materiauNuit());
  cadre.position.set(x, y, z);
  plaque.name = 'pancarte';
  plaque.userData.texte = texte;
  return [cadre, plaque];
}

// Chevalet de peintre avec une toile jaune inachevée (taches et croquis au crayon, rien de reconnaissable).
let texToile = null;
function toileJaune() {
  if (texToile) return texToile;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 104;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#F4E9CC';
  ctx.fillRect(0, 0, 128, 104);
  const rng = creerAleatoire(11);
  const jaunes = ['#F2C230', '#F5D04A', '#E8A923', '#F7DD72', '#D98E1E'];
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = jaunes[i % jaunes.length];
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.ellipse(18 + rng() * 80, 14 + rng() * 70, 6 + rng() * 14, 4 + rng() * 9, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = '#6B6258';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    const x0 = 20 + rng() * 90;
    const y0 = 15 + rng() * 75;
    ctx.moveTo(x0, y0);
    ctx.bezierCurveTo(x0 + rng() * 30 - 15, y0 + rng() * 20 - 10, x0 + rng() * 40 - 20, y0 + rng() * 30 - 15, x0 + rng() * 40 - 20, y0 + rng() * 20);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  texToile = new THREE.CanvasTexture(cv);
  return texToile;
}
function chevaletGeos(x, y, z, e = 1, ombre = false) {
  const bois = ombre ? '#3A2A20' : '#8A6440';
  const g = [];
  const h = 0.22 * e;
  g.push(poser(boite(0.008 * e, h, 0.008 * e, bois), x - 0.03 * e, y + h / 2, z, -0.12, 0, 0.12));
  g.push(poser(boite(0.008 * e, h, 0.008 * e, bois), x + 0.03 * e, y + h / 2, z, -0.12, 0, -0.12));
  g.push(poser(boite(0.008 * e, h * 0.95, 0.008 * e, bois), x, y + h / 2, z - 0.04 * e, 0.28, 0, 0));
  g.push(poser(boite(0.1 * e, 0.008 * e, 0.016 * e, bois), x, y + h * 0.42, z + 0.008 * e, -0.12, 0, 0));
  // La toile elle-même : une plaque texturée posée sur la traverse (maillage à part, voir toileMesh).
  return g;
}
function toileMesh(x, y, z, e = 1, ombre = false) {
  const l = 0.11 * e;
  const hh = 0.09 * e;
  const g = preparer(new THREE.PlaneGeometry(l, hh), ombre ? '#C9A040' : '#FFFFFF', { uv: true });
  // La carte contient la peinture entière : elle sert d'albédo, via un petit matériau dédié.
  const m = new THREE.Mesh(fusionner([g]), materiauToile(ombre));
  m.position.set(x, y + 0.22 * e * 0.42 + hh / 2 + 0.004, z + 0.012 * e);
  m.rotation.x = -0.12;
  return m;
}
// Semaine du peintre : sur le chevalet, la toile en cours (en hauteur), apprêtée en attendant son image.
function tableauMesh(x, y, z, e = 1) {
  const l = 0.1 * e;
  const hh = 0.127 * e;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 163;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#E9DCC2';
  ctx.fillRect(0, 0, 128, 163);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(fusionner([preparer(new THREE.PlaneGeometry(l, hh), '#FFFFFF', { uv: true })]), materiauToile(false, tex));
  m.name = 'tableau';
  m.position.set(x, y + 0.22 * e * 0.42 + hh / 2 + 0.004, z + 0.012 * e);
  m.rotation.x = -0.12;
  m.userData.poser = (image) => {
    ctx.drawImage(image, 0, 0, 128, 163);
    tex.needsUpdate = true;
  };
  return m;
}
function materiauToile(ombre, carte = toileJaune()) {
  return new THREE.ShaderMaterial({
    uniforms: { ...UN, uCarte: { value: carte }, uOmbreChinoise: { value: ombre ? 1 : 0 } },
    vertexShader: NUIT_VERT,
    defines: { AVEC_UV: '' },
    fragmentShader: /* glsl */ `
      uniform sampler2D uCarte; uniform float uOmbreChinoise; uniform vec4 uChauds[${MAX_CHAUDS}]; uniform vec3 uChaudsCouleur[${MAX_CHAUDS}];
      uniform vec3 uCielNuit; uniform vec3 uSolNuit; uniform vec3 uLuneCouleur;
      varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vUv;
      void main() {
        vec3 alb = texture2D(uCarte, vUv).rgb;
        vec3 c = alb * (uCielNuit + uLuneCouleur * 0.5);
        for (int k = 0; k < ${MAX_CHAUDS}; k++) {
          vec4 L = uChauds[k]; if (L.w <= 0.0) continue;
          float att = 1.0 - smoothstep(0.0, L.w, length(L.xyz - vW)); c += alb * uChaudsCouleur[k] * att * att;
        }
        if (uOmbreChinoise > 0.5) c = alb * vec3(0.32, 0.24, 0.16);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
}

function tasseGeos(x, y, z) {
  const g = [];
  g.push(poser(cylindre(0.034, 0.03, 0.006, '#F1E8DA', 12), x, y + 0.003, z));
  g.push(poser(cylindre(0.024, 0.019, 0.036, '#E8D8C6', 12), x, y + 0.024, z));
  g.push(poser(cylindre(0.021, 0.021, 0.004, '#6A3B24', 12), x, y + 0.04, z));
  g.push(poser(preparer(new THREE.TorusGeometry(0.011, 0.003, 4, 8, Math.PI), '#E8D8C6'), x + 0.024, y + 0.025, z, 0, 0, -Math.PI / 2));
  return g;
}
function livreGeos(x, y, z, rx = 0) {
  const g = [];
  g.push(poser(boite(0.1, 0.006, 0.07, '#8E3B2E', 0.002, 2), 0, 0.003, 0));
  for (const s of [-1, 1]) g.push(poser(boite(0.048, 0.008, 0.064, '#F4ECD9', 0.002, 2), s * 0.024, 0.01, 0, 0, 0, s * -0.16));
  g.push(poser(boite(0.003, 0.012, 0.064, '#D9CDB4'), 0, 0.008, 0));
  // Lignes de texte suggérées sur les pages (deux bandes à peine plus sombres).
  for (const s of [-1, 1]) g.push(poser(boite(0.034, 0.0012, 0.04, '#CFC2A6'), s * 0.025, 0.0148, 0, 0, 0, s * -0.16));
  for (const geo of g) { geo.rotateX(rx); geo.translate(x, y, z); }
  return g;
}
function vapeur(x, y, z) {
  const n = 5;
  const pos = new Float32Array(n * 3);
  const gr = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos.set([x, y, z], i * 3);
    gr[i] = i / n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aGraine', new THREE.BufferAttribute(gr, 1));
  const m = materiauParticules('fumee');
  m.vertexShader = m.vertexShader.replace('p += vec3(sin(t * 5.0 + aGraine * 9.0) * 0.12 + t * 0.35, t * 1.4, 0.0);', 'p += vec3(sin(t * 7.0 + aGraine * 9.0) * 0.012, t * 0.12, 0.0);').replace('taille = 2.5 + t * 7.0;', 'taille = 0.5 + t * 1.2;').replace('* 0.34;', '* 0.5;');
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = 5;
  return p;
}

// Brin de myosotis très léger pour la maison (option b : surprise bleue du 24).
function brinMyosotis(x, y, z, couleur) {
  const g = [];
  g.push(poser(cylindre(0.003, 0.003, 0.09, COUL.sapinClair, 4), x, y + 0.045, z));
  const rng = creerAleatoire(5);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const fx = x + Math.cos(a) * 0.022 * (1 + (i % 3) * 0.3);
    const fy = y + 0.08 + (i % 3) * 0.014 + rng() * 0.01;
    const fz = z + Math.sin(a) * 0.014 + 0.01;
    const f = preparer(new THREE.CircleGeometry(0.0095, 10), couleur);
    g.push(poser(f, fx, fy, fz, -0.4, 0, a));
    g.push(poser(sphere(0.0032, '#F2C14E', 4, 3), fx, fy, fz + 0.003));
  }
  return g;
}

// ---------- Le lapin bélier (Holland lop panaché gris et blanc) ----------
// Quelques centaines de triangles : sphères basses colorées par zones (couleurs de sommet), 6 appels de dessin.
// Poses : « couche » (miche, pattes repliées) et « assis » (avant le 1er décembre, près de la pancarte).
// Au toucher : petit bond. Au troisième toucher d'affilée : il soulève un minuscule haltère (3 répétitions), le repose
// et se recouche. « Réduire les animations » : aucun mouvement ; le troisième toucher montre seulement la pose figée.

export const VARIANTES_LAPIN = {
  // 1 : couché dans la neige à droite de la porte, taille moyenne, gris moyen.
  1: { x: -0.28, y: 0.0, z: 0.92, ry: -0.45, e: 1.9, gris: 0.55 },
  // 2 : sur le banc à côté des colis, plus petit, gris léger.
  2: { x: 1.07, y: 0.208, z: 0.96, ry: -0.85, e: 1.55, gris: 0.3 },
  // 3 : couché dans la neige devant la vitrine, plus grand, gris soutenu.
  3: { x: 0.3, y: 0.0, z: 1.04, ry: -0.1, e: 2.25, gris: 0.9 },
};
// Avant le 1er décembre : assis à côté de la pancarte de la porte (même lapin, autre pose).
const LAPIN_ASSIS = { x: -0.31, y: 0.0, z: 0.86, ry: -0.35 };
// Nœud papillon du 22 au 24 (pose couchée) : demi-largeur d'aile, rayon de l'aile, nœud, place sous le menton.
const NOEUD_PAPILLON = { long: 0.019, aile: 0.0105, centre: 0.0045, y: 0.036, z: 0.068, penche: -0.45, rouge: '#C8202B', rougeFonce: '#9A1620' };

const TEINTES_LAPIN = { gris: '#8C8987', grisClair: '#ABA6A1', blanc: '#F3EFEA', creme: '#EADBC4', oeil: '#1B1414', nez: '#D9A0A0', grisFonce: '#6E6A68' };

// Sphère basse colorée selon une fonction de la direction (avant mise en place).
function sphereColoree(ls, hs, couleurDe) {
  const g = new THREE.SphereGeometry(1, ls, hs);
  for (const n of ['uv']) g.deleteAttribute(n);
  const pos = g.attributes.position;
  const c = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = couleurDe(v.x, v.y, v.z);
    c.set([k.r, k.g, k.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

export function construireLapin({ x, y, z, ry, e, gris = 0.55 }, { pose = 'couche', assis = null, noeud = false, materiau = null, paupieres = false } = {}) {
  // Matière : celle de la nuit (accueil) ou une autre (le coin du lapin, éclairé par de vraies lumières).
  const matLapin = materiau || (() => materiauNuit());
  const T = Object.fromEntries(Object.entries(TEINTES_LAPIN).map(([k, h]) => [k, col(h)]));
  // Intensité du gris : de gris clair (0) à gris soutenu (1).
  // Sous la lumière chaude de la scène, le gris tire vers le beige : on l'assombrit un peu et on le refroidit légèrement.
  const tache = T.grisClair.clone().lerp(T.gris, Math.min(1, gris * 1.4)).lerp(T.grisFonce, Math.max(0, gris - 0.6) * 1.5).lerp(col('#6C7079'), 0.3);
  const seuil = 0.5 - gris * 0.55; // plus le gris est fort, plus la selle et les taches sont grandes
  const bruit = (x0, y0, z0) => 0.5 + 0.5 * Math.sin(x0 * 5.1 + y0 * 3.7 + 1.3) * Math.sin(z0 * 4.3 - y0 * 2.1);
  const lapin = new THREE.Group();
  lapin.name = 'lapin';
  const corps = [];
  const assisPose = pose === 'assis';
  // Corps en « miche » (blanc, selle et taches grises sur le dos et les flancs, poitrail blanc).
  const coulCorps = (a, b, c) => {
    if (c > 0.45 && b < 0.35) return T.blanc;
    const n = bruit(a, b, c);
    const selle = b + 0.35 * (n - 0.5) > seuil && c < 0.55;
    const flanc = Math.abs(a) > 0.5 && b > -0.4 && c < 0.3 && n > 0.6 - gris * 0.3;
    return selle || flanc ? tache : T.blanc;
  };
  if (assisPose) {
    corps.push(poser(sphereColoree(9, 7, coulCorps), 0, 0.05, -0.012, -0.55, 0, 0, 0.044, 0.05, 0.05));
  } else {
    corps.push(poser(sphereColoree(9, 7, coulCorps), 0, 0.034, -0.008, 0, 0, 0, 0.047, 0.036, 0.058));
  }
  // Arrière-train : deux rondeurs grises.
  for (const sx of [-1, 1]) {
    corps.push(poser(sphereColoree(6, 4, (a, b) => (b > -0.2 ? tache : T.blanc)), sx * 0.026, assisPose ? 0.03 : 0.026, assisPose ? -0.034 : -0.03, 0, 0, 0, 0.022, 0.024, 0.026));
  }
  // Queue ronde blanche.
  corps.push(poser(sphereColoree(5, 3, () => T.blanc), 0, assisPose ? 0.03 : 0.036, assisPose ? -0.06 : -0.064, 0, 0, 0, 0.012, 0.012, 0.012));
  // Tête ronde et large collée au corps : masque gris autour des yeux, liste blanche sur le front, museau et menton blancs.
  const yeux = [new THREE.Vector3(-0.62, 0.22, 0.74), new THREE.Vector3(0.62, 0.22, 0.74)];
  const coulTete = (a, b, c) => {
    if (Math.abs(a) < 0.17 && b > -0.05 && c > 0.1) return T.blanc; // liste blanche
    if (c > 0.72 && b < 0.12) return T.blanc; // museau
    if (b < -0.45) return T.blanc; // menton
    const v = new THREE.Vector3(a, b, c);
    if (yeux.some((o) => v.distanceTo(o) < 0.58) || b > 0.62) return tache.clone().lerp(T.gris, 0.4); // masque
    return c > 0.2 && b < 0.0 ? T.blanc : tache;
  };
  const tY = assisPose ? 0.098 : 0.064;
  const tZ = assisPose ? 0.03 : 0.042;
  corps.push(poser(sphereColoree(9, 7, coulTete), 0, tY, tZ, 0, 0, 0, 0.034, 0.031, 0.031));
  // Yeux sombres avec un reflet.
  for (const sx of [-1, 1]) {
    corps.push(poser(sphereColoree(5, 3, () => T.oeil), sx * 0.021, tY + 0.008, tZ + 0.021, 0, 0, 0, 0.0058, 0.0062, 0.005));
    corps.push(poser(sphereColoree(4, 2, () => col('#FFFFFF')), sx * 0.022 + 0.002, tY + 0.011, tZ + 0.025, 0, 0, 0, 0.0016, 0.0016, 0.0016));
  }
  // Nœud papillon (à partir du 22) : deux ailes triangulaires aplaties pointées vers un petit nœud central, sous le
  // menton, devant le poitrail blanc ; penché vers le haut pour se lire depuis la caméra. Fusionné avec le corps.
  if (noeud && !assisPose) {
    const N = NOEUD_PAPILLON;
    // Ailes : pyramides ouvertes à 4 pans (4 triangles chacune) ; nœud : prisme ouvert à 3 pans (6 triangles) ; 14 en tout,
    // pour que le lapin reste sous 600 triangles.
    const aile = (sx) => poser(preparer(new THREE.ConeGeometry(N.aile, N.long, 4, 1, true), N.rouge), sx * N.long * 0.5, 0, 0, 0, 0, sx * Math.PI / 2, 1, 1, 0.4);
    const centre = poser(preparer(new THREE.CylinderGeometry(N.centre, N.centre, N.centre * 2.6, 3, 1, true), N.rougeFonce), 0, 0, 0.001, 0, Math.PI, 0, 1, 1, 0.7);
    corps.push(poser(fusionner([aile(-1), aile(1), centre]), 0, N.y, N.z, N.penche, 0, 0));
  }
  const mCorps = new THREE.Mesh(fusionner(corps), matLapin());
  lapin.add(mCorps);

  // Nez rose (frémit).
  const nez = new THREE.Mesh(fusionner([sphereColoree(5, 3, () => T.nez)]), matLapin());
  nez.scale.set(0.0046, 0.0036, 0.0036);
  nez.position.set(0, tY - 0.004, tZ + 0.034);
  lapin.add(nez);

  // Paupières (coin seulement, cachées au repos) : un clignement ou des yeux mi-clos pendant une caresse.
  const paupiereGeo = [];
  if (paupieres) {
    for (const sx of [-1, 1]) paupiereGeo.push(poser(sphereColoree(5, 3, () => tache.clone().lerp(T.gris, 0.4)), sx * 0.021, 0, 0, 0, 0, 0, 0.0068, 0.0072, 0.0058));
  }
  const paupiere = paupieres ? new THREE.Mesh(fusionner(paupiereGeo), matLapin()) : null;
  if (paupiere) {
    paupiere.position.set(0, tY + 0.008, tZ + 0.022);
    paupiere.visible = false;
    lapin.add(paupiere);
  }
  // Points d'attache (comme les os du futur modèle) : bouche, haut de la tête, cou.
  const attaches = {};
  for (const [nom, px, py, pz] of [['bouche', 0, tY - 0.013, tZ + 0.03], ['tete_haut', 0, tY + 0.032, tZ], ['cou', 0, tY - 0.026, tZ - 0.004]]) {
    const o = new THREE.Object3D();
    o.name = nom;
    o.position.set(px, py, pz);
    lapin.add(o);
    attaches[nom] = o;
  }

  // Oreilles courtes et tombantes le long des joues, grises, plus foncées au bout (pivot en haut de la tête).
  const oreilles = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.024, tY + 0.024, tZ - 0.004);
    const geo = poser(sphereColoree(6, 5, (a, b) => tache.clone().lerp(T.grisFonce, Math.max(0, -b) * 0.8)), 0, -0.03, 0, 0, 0, 0, 0.0115, 0.034, 0.02);
    const o = new THREE.Mesh(fusionner([geo]), matLapin());
    pivot.rotation.z = sx * 0.3;
    pivot.rotation.x = 0.12;
    pivot.add(o);
    lapin.add(pivot);
    oreilles.push(pivot);
  }

  // Pattes avant blanc crème (bras qui portent l'haltère caché).
  const bras = new THREE.Group();
  const pattes = [];
  for (const sx of [-1, 1]) pattes.push(poser(sphereColoree(5, 3, () => T.creme), sx * 0.016, 0, 0, 0, 0, 0, 0.011, assisPose ? 0.016 : 0.007, 0.015));
  bras.add(new THREE.Mesh(fusionner(pattes), matLapin()));
  const basBras = assisPose ? new THREE.Vector3(0, 0.016, 0.03) : new THREE.Vector3(0, 0.008, 0.046);
  bras.position.copy(basBras);
  // Haltère minuscule : barre et deux disques sombres (caché au repos).
  const haltere = new THREE.Mesh(fusionner([
    poser(cylindre(0.003, 0.003, 0.058, '#C4C4C8', 4), 0, 0, 0, 0, 0, Math.PI / 2),
    poser(cylindre(0.0125, 0.0125, 0.008, '#34343A', 6), -0.026, 0, 0, 0, 0, Math.PI / 2),
    poser(cylindre(0.0125, 0.0125, 0.008, '#34343A', 6), 0.026, 0, 0, 0, 0, Math.PI / 2),
  ]), matLapin());
  haltere.position.set(0, 0.002, 0.004);
  haltere.visible = false;
  bras.add(haltere);
  lapin.add(bras);

  lapin.position.set(x, y, z);
  lapin.rotation.y = ry;
  lapin.scale.setScalar(e);
  // Ombre de contact douce et zone de toucher généreuse (invisible).
  const ombre = new THREE.Mesh(new THREE.CircleGeometry(0.058, 12), new THREE.MeshBasicMaterial({ color: 0x1a2040, transparent: true, opacity: 0.25, depthWrite: false }));
  ombre.name = 'ombre';
  ombre.rotation.x = -Math.PI / 2;
  ombre.position.y = 0.002;
  ombre.scale.set(0.9, 1.25, 1);
  lapin.add(ombre);
  const zone = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  zone.position.set(0, 0.05, 0.01);
  lapin.add(zone);

  const etat = { bond: -1, touches: [], haltere: -1, prochaineOreille: 2 + Math.random() * 3, oreille: -1, coteOreille: 1, prochainNez: 1.5, nez: -1,
    clip: null, cligne: -1, prochainCligne: 2.5 + Math.random() * 3 };
  const reposer = () => {
    lapin.position.y = y;
    lapin.scale.setScalar(e);
    lapin.rotation.x = 0;
    bras.position.copy(basBras);
    bras.rotation.set(0, 0, 0);
    haltere.visible = false;
    lapin.rotation.y = ry;
    lapin.rotation.z = 0;
    lapin.position.z = z;
    nez.scale.y = 0.0036;
    oreilles.forEach((o, i) => { o.rotation.z = (i ? 1 : -1) * 0.3; o.rotation.x = 0.12; });
    if (paupiere) paupiere.visible = false;
  };
  // Paupières : 0 ouvertes, 0,5 mi-closes (elles couvrent le haut de l'œil), 1 fermées.
  const paupieresA = (k) => {
    if (!paupiere) return;
    paupiere.visible = k > 0.02;
    paupiere.scale.set(1, Math.max(0.02, k), 1);
    paupiere.position.y = tY + 0.008 + (1 - k) * 0.006;
  };
  // Clips du lapin actuel : équivalents simples de ceux du futur modèle de Blender (js/lapin.js). Durées en secondes
  // (Infinity : en boucle jusqu'au clip suivant).
  const DUREES = { repos: Infinity, cligne: 0.18, caresse: Infinity, binky: 0.9, grignote: 2.4, bond: 0.45, haltere: 2.55, renifle: 1.2 };
  // Pose d'un clip à l'instant t (secondes) ; en mode calme, t est figé au milieu du geste.
  const poseClip = (nom, t) => {
    if (nom === 'caresse') {
      // Il se laisse aller : oreilles couchées en arrière, corps qui s'étale un peu, respiration lente, yeux mi-clos.
      const r = Math.sin(t * 2.2) * 0.012;
      lapin.scale.set(e * (1.03 + r * 0.5), e * (0.95 - r), e * 1.02);
      oreilles.forEach((o, i) => { o.rotation.x = -0.18; o.rotation.z = (i ? 1 : -1) * 0.42; });
      lapin.rotation.x = 0.05;
      paupieresA(0.55);
    } else if (nom === 'binky') {
      // Saut de joie : plus haut qu'un bond, demi-torsion en l'air, oreilles qui volent.
      const k = Math.min(1, t / DUREES.binky);
      const h = Math.sin(Math.PI * k);
      lapin.position.y = y + h * 0.13 * e;
      lapin.rotation.y = ry + Math.sin(Math.PI * k) * 0.7 * Math.sin(k * Math.PI * 2);
      lapin.rotation.z = Math.sin(k * Math.PI * 2) * 0.35 * h;
      oreilles.forEach((o, i) => { o.rotation.z = (i ? 1 : -1) * (0.3 + h * 0.8); o.rotation.x = 0.12 - h * 0.4; });
    } else if (nom === 'renifle') {
      // Il tend le museau : léger penché en avant, nez qui frémit vite.
      const k = Math.min(1, t / 0.3);
      lapin.rotation.x = -0.1 * k;
      lapin.position.z = z + 0.006 * e * k * Math.cos(ry);
      nez.scale.y = 0.0036 * (1 + 0.45 * Math.abs(Math.sin(t * Math.PI * 5)));
    } else if (nom === 'grignote') {
      // Il grignote : petits hochements de tête et nez qui remue.
      lapin.rotation.x = -0.05 + Math.sin(t * Math.PI * 6) * 0.035;
      nez.scale.y = 0.0036 * (1 + 0.3 * Math.abs(Math.sin(t * Math.PI * 6)));
      oreilles.forEach((o, i) => { o.rotation.x = 0.12 + Math.sin(t * Math.PI * 6 + i) * 0.04; });
    }
  };
  // Pose « haltère » : il se redresse un peu et monte l'haltère devant le poitrail blanc, des pattes jusque sous le menton
  // (t de 0 à 1 = hauteur). Disques sombres sur poitrail blanc : c'est ce contraste qui rend l'haltère lisible en petit.
  const basH = assisPose ? 0.026 : 0.012, hautH = assisPose ? 0.062 : 0.04, zH = assisPose ? 0.052 : 0.082;
  const poseHaltere = (t, effort = 0) => {
    lapin.rotation.x = assisPose ? 0 : -0.16;
    haltere.visible = true;
    bras.position.set(0, basH + t * (hautH - basH), zH - t * 0.004);
    bras.rotation.z = Math.sin(effort * 38) * 0.06 * t;
  };
  lapin.userData = {
    attaches,
    // Joue un clip (repos, cligne, caresse, binky, grignote, bond, haltere, renifle) ; renvoie sa durée en secondes.
    jouer(nom) {
      if (!(nom in DUREES)) return 0;
      if (nom === 'cligne') {
        if (paupiere && UN.uMouvement.value > 0 && etat.cligne < 0 && (!etat.clip || etat.clip.nom !== 'caresse')) etat.cligne = 0;
        return DUREES.cligne;
      }
      etat.bond = -1;
      if (etat.haltere >= 0 && nom !== 'haltere') etat.haltere = -1;
      reposer();
      etat.clip = null;
      if (nom === 'repos') return Infinity;
      if (nom === 'bond') {
        if (UN.uMouvement.value > 0) etat.bond = 0;
        return DUREES.bond;
      }
      if (nom === 'haltere') {
        etat.touches = [];
        etat.haltere = 0;
        return DUREES.haltere;
      }
      etat.clip = { nom, t: 0 };
      // Mode calme : la pose du geste, figée.
      if (UN.uMouvement.value === 0) poseClip(nom, nom === 'binky' ? DUREES.binky * 0.5 : 0.25);
      return DUREES[nom];
    },
    toucher() {
      const maintenant = performance.now();
      etat.touches = etat.touches.filter((t) => maintenant - t < 1600);
      etat.touches.push(maintenant);
      if (etat.touches.length >= 3 && etat.haltere < 0) {
        etat.touches = [];
        etat.bond = -1;
        etat.haltere = 0;
        return 'haltere';
      }
      if (UN.uMouvement.value > 0 && etat.haltere < 0) {
        if (etat.clip) { etat.clip = null; reposer(); }
        etat.bond = 0;
      }
      return 'bond';
    },
    // Pour les tests : état courant (haltère affiché ou non, bond en cours).
    etat() { return { haltere: haltere.visible, bond: etat.bond >= 0, y: lapin.position.y, clip: etat.clip?.nom || (etat.haltere >= 0 ? 'haltere' : etat.bond >= 0 ? 'bond' : 'repos'), cligne: etat.cligne >= 0 }; },
    // Pour les captures et le mode calme : figer une pose (repos, haltere, caresse, binky, renifle, grignote).
    figer(quoi) {
      etat.clip = null;
      etat.bond = -1;
      etat.haltere = -1;
      reposer();
      if (quoi === 'haltere') poseHaltere(1);
      else if (quoi in DUREES && quoi !== 'repos') poseClip(quoi, quoi === 'binky' ? DUREES.binky * 0.5 : 0.25);
    },
    animer(dt) {
      const mouv = UN.uMouvement.value > 0;
      // Clips (caresse, binky, renifle, grignote) : ils remplacent les petits gestes de repos tant qu'ils durent.
      if (etat.clip) {
        if (!mouv) {
          // Mode calme : la pose reste figée ; les gestes d'une durée finie se terminent quand même.
          etat.clip.t += dt;
          if (etat.clip.t >= DUREES[etat.clip.nom]) { etat.clip = null; reposer(); }
          return;
        }
        etat.clip.t += dt;
        if (etat.clip.t >= DUREES[etat.clip.nom]) { etat.clip = null; reposer(); }
        else { reposer(); poseClip(etat.clip.nom, etat.clip.t); return; }
      }
      // Clignement (paupières du coin) : de temps en temps, ou quand on le demande.
      if (paupiere && mouv) {
        etat.prochainCligne -= dt;
        if (etat.prochainCligne <= 0 && etat.cligne < 0) { etat.cligne = 0; etat.prochainCligne = 2.5 + Math.random() * 4; }
        if (etat.cligne >= 0) {
          etat.cligne += dt;
          const k = etat.cligne / DUREES.cligne;
          paupieresA(Math.sin(Math.PI * Math.min(1, k)));
          if (k >= 1) { etat.cligne = -1; paupieresA(0); }
        }
      }
      // Haltère : 0,4 s pour se redresser, 3 répétitions de 0,55 s, 0,5 s pour reposer et se recoucher.
      if (etat.haltere >= 0) {
        etat.haltere += dt;
        const t = etat.haltere;
        if (!mouv) {
          poseHaltere(1);
          if (t > 1.8) { etat.haltere = -1; reposer(); }
          return;
        }
        if (t < 0.4) poseHaltere(0, 0), (lapin.rotation.x *= t / 0.4);
        else if (t < 0.4 + 3 * 0.55) {
          const k = ((t - 0.4) % 0.55) / 0.55;
          poseHaltere(Math.sin(k * Math.PI), t);
        } else if (t < 0.4 + 3 * 0.55 + 0.5) {
          poseHaltere(0, 0);
          lapin.rotation.x *= 1 - (t - 2.05) / 0.5;
        } else { etat.haltere = -1; reposer(); }
        return;
      }
      // Petit bond sur place : saut de 0,45 s, oreilles qui se soulèvent, léger écrasement à l'arrivée.
      if (etat.bond >= 0) {
        etat.bond += dt;
        const t = etat.bond / 0.45;
        if (t >= 1) { etat.bond = -1; reposer(); }
        else {
          lapin.position.y = y + Math.sin(Math.PI * t) * 0.07 * e;
          const ecrase = t > 0.85 ? 1 - Math.sin(((t - 0.85) / 0.15) * Math.PI) * 0.12 : 1;
          lapin.scale.set(e * (2 - ecrase), e * ecrase, e);
          oreilles.forEach((o, i) => { o.rotation.z = (i ? 1 : -1) * (0.3 + Math.sin(Math.PI * t) * 0.5); });
        }
      }
      if (!mouv) return;
      // Frémissement d'oreille de temps en temps.
      etat.prochaineOreille -= dt;
      if (etat.prochaineOreille <= 0 && etat.oreille < 0) { etat.oreille = 0; etat.coteOreille = Math.random() < 0.5 ? 0 : 1; etat.prochaineOreille = 3 + Math.random() * 4; }
      if (etat.oreille >= 0) {
        etat.oreille += dt;
        const t = etat.oreille / 0.3;
        const o = oreilles[etat.coteOreille];
        o.rotation.x = 0.12 + Math.sin(Math.PI * Math.min(t, 1)) * 0.35;
        if (t >= 1) { etat.oreille = -1; o.rotation.x = 0.12; }
      }
      // Nez qui remue (trois petits battements).
      etat.prochainNez -= dt;
      if (etat.prochainNez <= 0 && etat.nez < 0) { etat.nez = 0; etat.prochainNez = 2 + Math.random() * 3; }
      if (etat.nez >= 0) {
        etat.nez += dt;
        const t = etat.nez / 0.5;
        nez.scale.y = 0.0036 * (1 + 0.35 * Math.abs(Math.sin(t * Math.PI * 3)));
        if (t >= 1) { etat.nez = -1; nez.scale.y = 0.0036; }
      }
    },
  };
  let tri = 0;
  lapin.traverse((o) => { if (o.isMesh && o.material.visible !== false && o !== ombre) tri += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  lapin.userData.triangles = Math.round(tri);
  return lapin;
}

// ---------- Mise en scène de démonstration (page maison.html) ----------

export function demarrerDemo(conteneur, { jour = 8, ferme = false, lapin = 1, chevalet = null, pancarte = 'mot', myosotisSurprise = false, calme = false, bulle = null } = {}) {
  const reduit = calme || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  UN.uMouvement.value = reduit ? 0 : 1;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const px = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(px);
  UN.uPixel.value = px;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  conteneur.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const maison = construireMaison({ etats: etatsDemo(ferme ? 0 : jour), ferme, lapin, chevalet, pancarte, myosotisSurprise });
  scene.add(maison);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const cible = new THREE.Vector3(0, 1.5, 0.2);
  const az = THREE.MathUtils.degToRad(-9);
  const el = THREE.MathUtils.degToRad(6);
  function cadrer() {
    const w = conteneur.clientWidth;
    const h = conteneur.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dLarge = 2.95 / (2 * tv * camera.aspect);
    const dHaut = 5.3 / (2 * tv);
    const d = Math.max(dLarge, dHaut);
    camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(cible);
    camera.lookAt(cible);
    camera.updateProjectionMatrix();
  }
  cadrer();
  window.addEventListener('resize', cadrer);

  // Toucher : le lapin fait un petit bond ; la pancarte affiche son texte en grand dans une bulle.
  const rayon = new THREE.Raycaster();
  const souris = new THREE.Vector2();
  const lapinG = maison.userData.lapin;
  const pancarteM = maison.getObjectByName('pancarte');
  renderer.domElement.addEventListener('pointerdown', (ev) => {
    const r = renderer.domElement.getBoundingClientRect();
    souris.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    rayon.setFromCamera(souris, camera);
    if (lapinG && rayon.intersectObject(lapinG, true).length) { lapinG.userData.toucher(); return; }
    if (pancarteM && rayon.intersectObject(pancarteM, true).length && bulle) {
      bulle.textContent = pancarteM.userData.texte;
      bulle.hidden = false;
      clearTimeout(bulle._t);
      bulle._t = setTimeout(() => { bulle.hidden = true; }, 4000);
    }
  });

  const horloge = new THREE.Clock();
  function boucle() {
    const dt = Math.min(horloge.getDelta(), 0.05);
    UN.uTemps.value += dt;
    if (lapinG) lapinG.userData.animer(dt);
    renderer.render(scene, camera);
    requestAnimationFrame(boucle);
  }
  boucle();
  window.__maison = { triangles: maison.userData.triangles, cellules: maison.userData.cellules.length, camera, renderer, maison, projeter: (v) => v.clone().project(camera) };
  return { scene, camera, renderer, maison };
}
