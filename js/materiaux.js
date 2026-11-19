// Matériaux peints sur mesure (ShaderMaterial) : lumière dorée enveloppante, ambiance chaude en haut
// et plus fraîche en bas, contre-jour, grain de pinceau, ombres douces analytiques (sphères).
// Tous les matériaux partagent le même objet d'uniformes : le panneau de réglages agit partout à la fois.

import * as THREE from 'three';

export const MAX_OMBRES = 4;

export const U = {
  uTemps: { value: 0 },
  uLumDir: { value: new THREE.Vector3(-0.5, 0.7, 0.5).normalize() }, // vers la lumière
  uLumCouleur: { value: new THREE.Color('#FFE2B4') },
  uCiel: { value: new THREE.Color('#FFF0D8') },
  uSol: { value: new THREE.Color('#B9A3C6') },
  uAmbiance: { value: 0.6 },
  uEnveloppe: { value: 0.55 },
  uContreJour: { value: 0.55 },
  uContreJourCouleur: { value: new THREE.Color('#FFD9A0') },
  uTransparence: { value: 0.45 },
  uGrain: { value: 0.55 },
  uOmbre: { value: 0.55 },
  uOmbreDouceur: { value: 1.0 },
  uOmbres: { value: Array.from({ length: MAX_OMBRES }, () => new THREE.Vector4(0, -10, 0, 0)) },
  uContact: { value: new THREE.Vector4(0, 0, 0, 0) }, // xyz pied de tige, w rayon de l'ombre de contact
  uBalance: { value: 1.0 },
  uDetailPetale: { value: 1.0 }, // nervures, bord ondulé, pli central, teinte propre à chaque pétale
};

const GLSL_COMMUN = /* glsl */ `
uniform float uTemps;
uniform vec3 uLumDir;
uniform vec3 uLumCouleur;
uniform vec3 uCiel;
uniform vec3 uSol;
uniform float uAmbiance;
uniform float uEnveloppe;
uniform float uContreJour;
uniform vec3 uContreJourCouleur;
uniform float uTransparence;
uniform float uGrain;
uniform float uOmbre;
uniform float uOmbreDouceur;
uniform vec4 uOmbres[${MAX_OMBRES}];
uniform vec4 uContact;
uniform float uDetailPetale;

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float bruit(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * bruit(p); p *= 2.03; a *= 0.5; }
  return s / 0.875;
}

// Lumière principale enveloppante + ambiance ciel/sol + contre-jour sur les bords.
vec3 eclairer(vec3 albedo, vec3 N, vec3 V, float ao, float masqueBord) {
  float ndl = dot(N, uLumDir);
  float diff = clamp((ndl + uEnveloppe) / (1.0 + uEnveloppe), 0.0, 1.0);
  vec3 amb = mix(uSol, uCiel, N.y * 0.5 + 0.5) * uAmbiance;
  vec3 c = albedo * (amb * ao + uLumCouleur * diff * mix(0.45, 1.0, ao));
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  float dos = clamp(dot(-V, uLumDir) * 0.5 + 0.6, 0.0, 1.0);
  c += uContreJourCouleur * uContreJour * fres * dos * masqueBord * (0.4 + 0.6 * ao) * 0.6;
  return c;
}

// Ombre douce portée par des sphères (têtes de fleurs) : pénombre qui s'élargit avec la distance.
float ombreSpheres(vec3 P) {
  float s = 1.0;
  for (int i = 0; i < ${MAX_OMBRES}; i++) {
    vec4 o = uOmbres[i];
    if (o.w <= 0.0) continue;
    vec3 d = o.xyz - P;
    float t = dot(d, uLumDir);
    if (t <= 0.0) continue;
    float dist = length(d - uLumDir * t);
    float pen = o.w * (0.25 + uOmbreDouceur * (0.35 + 0.45 * t / o.w * 0.25));
    float occ = 1.0 - smoothstep(o.w * 0.15, o.w + pen, dist);
    s *= 1.0 - occ * uOmbre;
    // Occlusion du ciel juste sous la tête : tache très douce à la verticale.
    float h = o.y - P.y;
    if (h > 0.0) {
      float dv = length(o.xz - P.xz);
      float rv = o.w * (1.0 + 0.6 * h);
      s *= 1.0 - uOmbre * 0.45 * (1.0 - smoothstep(0.0, rv * 1.4, dv)) / (1.0 + h * 0.8);
    }
  }
  return s;
}

// Ombre de contact floue autour du pied de la tige.
float ombreContact(vec3 P) {
  if (uContact.w <= 0.0) return 1.0;
  float d = length(P.xz - uContact.xz);
  return mix(1.0 - 0.55 * uOmbre * 1.4, 1.0, smoothstep(0.0, uContact.w, d));
}
`;

const SORTIE = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

// ---------- Pétales (instanciés, forme calculée dans le shader) ----------

const PETALE_VERT = /* glsl */ `
attribute vec4 aForme;   // longueur, demi-largeur, courbure (rad), incurvation
attribute vec3 aCouleur; // couleur du pétale (linéaire)
attribute vec4 aDivers;  // occlusion, graine, mélange vers la pointe, -
uniform float uLongueur;
uniform float uLargeur;
uniform float uCourbure;
uniform float uIncurvation;
uniform float uDetailPetale;
varying vec2 vUV;
varying vec3 vN;
varying vec3 vW;
varying vec3 vCol;
varying vec4 vDiv;
varying vec3 vBoule;

vec3 petale(float u, float v) {
  float L = aForme.x * uLongueur;
  float W = aForme.y * uLargeur;
  float c = max(aForme.z * uCourbure, 0.03);
  float b = aForme.w * uIncurvation;
  // Cornet : largeur presque constante, bout ouvert et arrondi (le dos dépasse, les bords reculent).
  float hw = W * mix(0.6, 1.0, smoothstep(0.0, 0.45, u));
  float rho = hw / c;
  float th = v * c;
  float bout = 1.0 - 0.3 * v * v - 0.08 * v * v * v * v;
  vec3 p = vec3(rho * sin(th), u * L * bout, rho * (1.0 - cos(th)));
  p.z += b * u * u * L * 0.5;    // le bout se replie légèrement vers le creux
  // Bord ondulé, avec sa propre phase par pétale : le pourtour n'est jamais parfaitement lisse.
  float bordAmp = smoothstep(0.4, 1.0, abs(v)) * smoothstep(0.25, 1.0, u);
  p.z += uDetailPetale * aForme.y * 0.1 * bordAmp * sin(u * 7.0 + aDivers.y * 31.0 + v * 2.2);
  p.x *= 1.0 + uDetailPetale * 0.06 * sin(u * 5.0 + aDivers.y * 17.0);
  return p;
}

void main() {
  float u = uv.x;
  float v = uv.y * 2.0 - 1.0;
  vec3 p = petale(u, v);
  float e = 0.03;
  float uu = clamp(u, e, 1.0 - e);
  vec3 du = petale(uu + e, v) - petale(uu - e, v);
  vec3 dv = petale(uu, min(v + e, 1.0)) - petale(uu, max(v - e, -1.0));
  vec3 n = normalize(cross(du, dv));
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(m) * n);
  vBoule = normalize(w.xyz - (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz);
  vUV = vec2(u, v);
  vCol = aCouleur;
  vDiv = aDivers;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const PETALE_FRAG = /* glsl */ `
${GLSL_COMMUN}
uniform vec3 uPointe;
uniform float uProfondeur;
uniform float uSol0; // 1 = pétale tombé au sol (reçoit les ombres)
uniform float uBoule; // part de la forme de boule dans l'éclairage (modelé d'ensemble)
varying vec2 vUV;
varying vec3 vN;
varying vec3 vW;
varying vec3 vCol;
varying vec4 vDiv;
varying vec3 vBoule;

void main() {
  bool dedans = !gl_FrontFacing;
  vec3 N = normalize(vN);
  if (dedans) N = -N;
  float kb = uSol0 > 0.5 ? 0.0 : uBoule;
  N = normalize(mix(N, normalize(vBoule), kb));
  vec3 V = normalize(cameraPosition - vW);
  float u = vUV.x;
  float av = abs(vUV.y);

  // Dégradé par pétale : base sombre et saturée, pointe claire et lumineuse.
  vec3 base = vCol * uProfondeur;
  float lb = dot(base, vec3(0.299, 0.587, 0.114));
  base = mix(vec3(lb), base, 1.25);
  vec3 pointe = mix(vCol, uPointe, vDiv.z);
  vec3 alb = mix(base, vCol, smoothstep(0.0, 0.55, u));
  alb = mix(alb, pointe, smoothstep(0.55, 1.0, u));

  // Grain de pinceau : traînées dans le sens du pétale + grain fin.
  float trait = bruit(vec3(u * 3.0, vUV.y * 7.0, vDiv.y * 31.0));
  float grain = fbm(vW * 70.0);
  alb *= 1.0 + uGrain * ((trait - 0.5) * 0.32 + (grain - 0.5) * 0.28);

  // Détails de pétale (désactivables avec uDetailPetale = 0).
  float conv = vUV.y / (0.3 + 0.7 * u);                          // les nervures convergent vers la base
  float nervure = smoothstep(0.86, 1.0, abs(cos(conv * 13.0 + vDiv.y * 5.0)));
  float milieu = 1.0 - smoothstep(0.0, 0.14, av);                 // pli central
  float lisiere = smoothstep(0.55, 0.9, av) * (1.0 - smoothstep(0.92, 1.0, av)); // ombre du bord sur le voisin
  float dNerv = smoothstep(0.06, 0.4, u) * (1.0 - smoothstep(0.88, 1.0, u));
  alb *= 1.0 - uDetailPetale * (0.12 * nervure * dNerv + 0.1 * milieu * (1.0 - u) + 0.13 * lisiere);
  alb *= 1.0 + uDetailPetale * (vDiv.y - 0.5) * vec3(0.1, -0.05, 0.07); // chaque pétale a sa petite dérive de teinte
  alb += uDetailPetale * 0.035 * nervure * dNerv * pointe;      // nervures un peu plus claires vers la pointe

  float ao = vDiv.x * mix(0.42, 1.0, smoothstep(0.0, 0.75, u));
  if (dedans) ao *= mix(0.72, 1.0, smoothstep(0.25, 1.0, av * 0.55 + u * 0.6));

  vec3 c = eclairer(alb, N, V, ao, 1.0);

  // Lumière qui traverse le pétale (pointes surtout).
  float tr = clamp(dot(-N, uLumDir), 0.0, 1.0);
  c += pointe * uLumCouleur * tr * uTransparence * (0.25 + 0.75 * u) * 0.55;

  // Liseré lumineux au bord du pétale.
  float bord = smoothstep(0.85, 1.0, max(av, u));
  c += uContreJourCouleur * uContreJour * bord * 0.09 * ao;

  if (uSol0 > 0.5) c *= ombreSpheres(vW);

  gl_FragColor = vec4(c, 1.0);
  ${SORTIE}
}
`;

export function materiauPetale(extra = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uLongueur: { value: 1 },
      uLargeur: { value: 1 },
      uCourbure: { value: 1 },
      uIncurvation: { value: 0.35 },
      uPointe: { value: new THREE.Color('#F6EFE6') },
      uProfondeur: { value: 0.62 },
      uSol0: { value: 0 },
      uBoule: { value: 0.55 },
      ...extra,
    },
    vertexShader: PETALE_VERT,
    fragmentShader: PETALE_FRAG,
    side: THREE.DoubleSide,
  });
}

// ---------- Îlot de mousse (dessus en mousse, tranche de terre) ----------

const ILOT_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
varying vec3 vL;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vL = position;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const ILOT_FRAG = /* glsl */ `
${GLSL_COMMUN}
uniform vec3 uMousseClaire;
uniform vec3 uMousse;
uniform vec3 uMousseSombre;
uniform vec3 uTerreHaut;
uniform vec3 uTerre;
uniform vec3 uTerreBas;
uniform vec3 uCaillou;
uniform float uRayon;
uniform float uProfondeurIlot;
varying vec3 vN;
varying vec3 vW;
varying vec3 vL;

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float r = length(vL.xz) / uRayon;
  float ang = atan(vL.z, vL.x);
  vec3 dirA = vec3(cos(ang), 0.0, sin(ang));

  // Mousse : touffes claires et creux sombres, bord plus sombre.
  float n1 = fbm(vL * 7.0);
  float n2 = bruit(vL * 34.0);
  float n3 = bruit(vL * 90.0);
  vec3 mousse = mix(uMousseClaire, uMousse, smoothstep(0.0, 0.9, r + (n1 - 0.5) * 0.8));
  mousse = mix(mousse, uMousseSombre, smoothstep(0.85, 1.05, r) * 0.6 + smoothstep(0.5, 0.85, n2) * 0.45);
  mousse = mix(mousse, uMousseClaire * 1.04, smoothstep(0.66, 0.92, n3) * 0.3);
  mousse *= 0.82;

  // Terre : dégradé vertical, strates, cailloux.
  float prof = clamp(-vL.y / uProfondeurIlot, 0.0, 1.0);
  vec3 terre = mix(uTerreHaut, uTerre, smoothstep(0.0, 0.45, prof));
  terre = mix(terre, uTerreBas, smoothstep(0.45, 1.0, prof));
  float strate = bruit(dirA * 2.5 + vec3(0.0, vL.y * 26.0, 0.0));
  terre *= 0.86 + 0.26 * strate;
  float cail = smoothstep(0.8, 0.86, bruit(dirA * 26.0 + vec3(0.0, vL.y * 70.0, 5.0)));
  terre = mix(terre, uCaillou * 0.75, cail * 0.45);

  // La mousse déborde un peu sur la tranche, de façon irrégulière.
  float rideau = 0.035 + 0.06 * bruit(dirA * 3.0 + vec3(7.0));
  float m = smoothstep(-rideau - 0.012, -rideau + 0.012, vL.y);
  vec3 alb = mix(terre, mousse, m);
  alb *= 1.0 + uGrain * (fbm(vW * 45.0) - 0.5) * 0.35;

  float ao = mix(0.85, 1.0, m);
  // Dessous de l'îlot dans l'ombre.
  ao *= mix(0.45, 1.0, smoothstep(-1.0, -0.2, N.y));
  vec3 c = eclairer(alb, N, V, ao, 0.35 * m);
  c *= ombreSpheres(vW) * mix(1.0, ombreContact(vW), m);
  gl_FragColor = vec4(c, 1.0);
  ${SORTIE}
}
`;

export function materiauIlot(couleurs, rayon, profondeur) {
  const c = (h) => ({ value: new THREE.Color(h) });
  return new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uMousseClaire: c(couleurs.mousseClaire), uMousse: c(couleurs.mousse), uMousseSombre: c(couleurs.mousseSombre),
      uTerreHaut: c(couleurs.terreHaut), uTerre: c(couleurs.terre), uTerreBas: c(couleurs.terreBas), uCaillou: c(couleurs.caillou),
      uRayon: { value: rayon }, uProfondeurIlot: { value: profondeur },
    },
    vertexShader: ILOT_VERT,
    fragmentShader: ILOT_FRAG,
  });
}

// ---------- Matériau peint générique (tige, feuilles, sépales, cailloux) ----------

const PEINT_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const PEINT_FRAG = /* glsl */ `
${GLSL_COMMUN}
uniform vec3 uA;
uniform vec3 uB;
uniform float uMode;    // 0 tige, 1 feuille, 2 caillou
uniform float uOmbrage; // reçoit les ombres des têtes
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;

void main() {
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vW);
  vec3 alb = mix(uA, uB, smoothstep(0.0, 1.0, vUv.x));
  float ao = 1.0;
  float bordMasque = 0.6;
  if (uMode < 0.5) {
    ao = mix(0.55, 1.0, smoothstep(0.0, 0.25, vUv.x));
  } else if (uMode < 1.5) {
    float dc = abs(vUv.y - 0.5) * 2.0;
    float nervure = 1.0 - smoothstep(0.0, 0.07, dc);
    alb = mix(alb, uB * 1.1, nervure * 0.45);
    float veines = smoothstep(0.86, 0.97, sin((vUv.x * 9.0 - dc * 3.2) * 3.14159) * 0.5 + 0.5) * (1.0 - nervure);
    alb = mix(alb, uA * 0.85, veines * 0.25);
    alb = mix(alb, uB * 1.08, smoothstep(0.75, 1.0, dc) * 0.35);
    ao = mix(0.6, 1.0, smoothstep(0.0, 0.3, vUv.x));
    bordMasque = 1.0;
  } else {
    alb *= 0.85 + 0.3 * fbm(vW * 30.0);
  }
  alb *= 1.0 + uGrain * (fbm(vW * 60.0) - 0.5) * 0.3;
  vec3 c = eclairer(alb, N, V, ao, bordMasque);
  float tr = clamp(dot(-N, uLumDir), 0.0, 1.0);
  if (uMode > 0.5 && uMode < 1.5) c += uB * uLumCouleur * tr * uTransparence * 0.35;
  if (uOmbrage > 0.5) c *= ombreSpheres(vW);
  gl_FragColor = vec4(c, 1.0);
  ${SORTIE}
}
`;

export function materiauPeint(a, b, mode, ombrage = true) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) },
      uMode: { value: mode }, uOmbrage: { value: ombrage ? 1 : 0 },
    },
    vertexShader: PEINT_VERT,
    fragmentShader: PEINT_FRAG,
    side: THREE.DoubleSide,
  });
}

// ---------- Vase (céramique peinte : masque de motif, vernis, rebond de la mousse) ----------

const VASE_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const VASE_FRAG = /* glsl */ `
${GLSL_COMMUN}
uniform vec3 uCorps;
uniform vec3 uMotifC;
uniform vec3 uAccent;
uniform vec3 uRebond;
uniform sampler2D uMasque;
uniform float uVernis;
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float v = clamp(min(vUv.y, 1.0), 0.0, 1.0);
  bool dedans = vUv.y > 1.9;
  vec3 masque = texture2D(uMasque, vec2(vUv.x, v)).rgb;

  float grosGrain = fbm(vW * 16.0);
  float fin = fbm(vW * 58.0);
  // Bords du motif légèrement irréguliers (coup de pinceau).
  float m = smoothstep(0.3, 0.7, masque.r + (fin - 0.5) * 0.3);
  float a = smoothstep(0.3, 0.7, masque.g + (fin - 0.5) * 0.3);

  vec3 alb;
  float ao;
  if (dedans) {
    alb = uAccent * 0.32 + uCorps * 0.06;
    ao = mix(0.85, 0.08, smoothstep(0.0, 0.9, clamp(vUv.y - 2.0, 0.0, 1.0)));
  } else {
    // Émail peint : traînées de pinceau horizontales, plages tièdes et froides, petites tavelures.
    float stries = fbm(vec3(vW.x * 5.0 + vW.z * 5.0, vW.y * 38.0, vW.z * 5.0 - vW.x * 5.0));
    float plages = fbm(vW * 7.0 + vec3(3.7));
    alb = uCorps * (0.86 + 0.28 * stries);
    alb = mix(alb, alb * vec3(1.07, 0.97, 0.92), smoothstep(0.35, 0.75, plages));
    alb *= 1.0 - 0.24 * smoothstep(0.9, 0.96, bruit(vW * 150.0));
    // Légers cernes de tournage.
    alb *= 1.0 - 0.03 * (sin(v * 150.0 + grosGrain * 3.0) * 0.5 + 0.5);
    // Motif en pâte : bord un peu plus sombre, épaisseur irrégulière.
    float paysage = m * (1.0 - m) * 4.0;
    vec3 peinture = uMotifC * (0.93 + 0.14 * fbm(vec3(vUv * vec2(60.0, 30.0), 1.3)));
    alb = mix(alb, peinture, m);
    alb = mix(alb, uAccent * (0.93 + 0.14 * stries), a);
    alb *= 1.0 - 0.2 * max(paysage, a * (1.0 - a) * 4.0);
    // Le pied est plus profond et plus saturé.
    float bas = 1.0 - smoothstep(0.0, 0.3, v);
    float lb = dot(alb, vec3(0.299, 0.587, 0.114));
    alb = mix(vec3(lb), alb, 1.0 + 0.25 * bas) * (1.0 - 0.16 * bas);
    ao = mix(0.5, 1.0, smoothstep(0.0, 0.2, v));
  }
  alb *= 1.0 + uGrain * (fbm(vW * 60.0) - 0.5) * 0.28;

  alb *= 0.84;
  vec3 c = eclairer(alb, N, V, ao, 1.0);

  if (!dedans) {
    // Côté ombre : plus profond et plus saturé (volume de la panse), côté lumière inchangé.
    float clair = smoothstep(-0.05, 0.7, dot(N, uLumDir));
    vec3 teinteOmbre = mix(vec3(0.58, 0.54, 0.68), clamp(alb * 1.7, 0.4, 1.0), 0.35);
    c = mix(c * teinteOmbre, c, clair);

    // Rebond de la mousse sur le bas de la panse.
    float bas = (1.0 - smoothstep(0.0, 0.55, v)) * clamp(0.35 - N.y * 0.7, 0.0, 1.0);
    c += alb * uRebond * bas * 0.45;

    // Vernis : petit reflet doux et reflet de fenêtre allongé sur le flanc éclairé.
    vec3 H = normalize(uLumDir + V);
    float nh = max(dot(N, H), 0.0);
    float spot = pow(nh, 60.0) * 0.25 + smoothstep(0.972, 0.996, nh) * 0.3;
    vec3 Nh = normalize(vec3(N.x, 0.0, N.z) + vec3(1e-5));
    vec3 Hh = normalize(vec3(H.x, 0.0, H.z) + vec3(1e-5));
    float fenetre = smoothstep(0.975, 0.999, dot(Nh, Hh));
    fenetre *= smoothstep(0.1, 0.35, v) * (1.0 - smoothstep(0.7, 0.95, v));
    float eclat = (spot * 0.8 + fenetre * 0.4) * uVernis * (1.0 - 0.7 * m) * ao;
    vec3 couleurReflet = mix(uLumCouleur, vec3(dot(uLumCouleur, vec3(0.333))) * (0.6 + alb * 1.6), 0.4);
    c += couleurReflet * eclat * smoothstep(-0.2, 0.3, dot(N, uLumDir));
  }

  gl_FragColor = vec4(c, 1.0);
  ${SORTIE}
}
`;

export function materiauVase(masque) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uCorps: { value: new THREE.Color('#B9A3D6') },
      uMotifC: { value: new THREE.Color('#F6EFE6') },
      uAccent: { value: new THREE.Color('#E7A9B8') },
      uRebond: { value: new THREE.Color('#8FAE5A') },
      uMasque: { value: masque },
      uVernis: { value: 0.6 },
    },
    vertexShader: VASE_VERT,
    fragmentShader: VASE_FRAG,
  });
}

// ---------- Tubes enroulés (chrysanthème araignée) : courbe de Bézier calculée dans le shader ----------

const TUBE_VERT = /* glsl */ `
attribute vec4 aForme;   // longueur, rayon, côté de l'enroulement (±1) x amplitude, -
attribute vec3 aCouleur; // couleur du tube (linéaire)
attribute vec4 aDivers;  // occlusion, graine, mélange vers la pointe, -
varying vec3 vN;
varying vec3 vNtube;
varying vec3 vW;
varying vec3 vCol;
varying vec4 vDiv;
varying vec3 vBoule;
varying float vS;

// Courbe (latéral, long de l'axe) : part droit, puis s'enroule en crochet vers la pointe.
vec2 courbeTube(float s, float L, float k) {
  vec2 p0 = vec2(0.0);
  vec2 p1 = vec2(0.0, 0.55 * L);
  vec2 p2 = vec2(0.10 * L * k, 0.98 * L);
  vec2 p3 = vec2(0.26 * L * k, 0.86 * L);
  float u = 1.0 - s;
  return u * u * u * p0 + 3.0 * u * u * s * p1 + 3.0 * u * s * s * p2 + s * s * s * p3;
}
vec2 deriveeTube(float s, float L, float k) {
  vec2 p0 = vec2(0.0);
  vec2 p1 = vec2(0.0, 0.55 * L);
  vec2 p2 = vec2(0.10 * L * k, 0.98 * L);
  vec2 p3 = vec2(0.26 * L * k, 0.86 * L);
  float u = 1.0 - s;
  return 3.0 * (u * u * (p1 - p0) + 2.0 * u * s * (p2 - p1) + s * s * (p3 - p2));
}

void main() {
  float s = position.y;
  float L = aForme.x;
  float k = aForme.z;
  vec2 c = courbeTube(s, L, k);
  vec2 t = normalize(deriveeTube(s, L, k) + vec2(0.0, 1e-4));
  vec2 n = vec2(t.y, -t.x);
  // Rayon : un peu plus fin vers la pointe, qui se referme en bout arrondi.
  float rad = aForme.y * (1.0 - 0.4 * s) * sqrt(max(1.0 - pow(s, 12.0), 0.0));
  vec3 p = vec3(c.x, c.y, 0.0) + vec3(n, 0.0) * (position.x * rad) + vec3(0.0, 0.0, position.z * rad);
  vec3 nl = vec3(n, 0.0) * position.x + vec3(0.0, 0.0, position.z);
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(p, 1.0);
  vW = w.xyz;
  vNtube = normalize(mat3(m) * nl);
  vBoule = normalize(w.xyz - (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz);
  vN = vNtube;
  vCol = aCouleur;
  vDiv = aDivers;
  vS = s;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const TUBE_FRAG = /* glsl */ `
${GLSL_COMMUN}
uniform vec3 uPointe;
uniform float uProfondeur;
uniform float uBoule;
varying vec3 vN;
varying vec3 vNtube;
varying vec3 vW;
varying vec3 vCol;
varying vec4 vDiv;
varying vec3 vBoule;
varying float vS;

void main() {
  vec3 Nt = normalize(vNtube);
  vec3 N = normalize(mix(Nt, normalize(vBoule), uBoule));
  vec3 V = normalize(cameraPosition - vW);
  float s = vS;
  // Base sombre et saturée, pointe claire.
  vec3 base = vCol * uProfondeur;
  float lb = dot(base, vec3(0.299, 0.587, 0.114));
  base = mix(vec3(lb), base, 1.2);
  vec3 alb = mix(base, vCol, smoothstep(0.0, 0.5, s));
  alb = mix(alb, mix(vCol, uPointe, 0.7), smoothstep(0.55, 1.0, s) * vDiv.z);
  alb *= 1.0 + uGrain * ((fbm(vW * 80.0) - 0.5) * 0.3 + (fbm(vec3(s * 6.0, vDiv.y * 40.0, 1.0)) - 0.5) * 0.2);
  float ao = vDiv.x * mix(0.38, 1.0, smoothstep(0.0, 0.65, s));
  vec3 c = eclairer(alb, N, V, ao, 1.0);
  // Trait de lumière le long du tube, côté lumière.
  vec3 H = normalize(uLumDir + V);
  float nh = max(dot(Nt, H), 0.0);
  c += uLumCouleur * (pow(nh, 22.0) * 0.16 + smoothstep(0.95, 0.99, nh) * 0.1) * ao * mix(0.6, 1.0, s);
  // Lumière qui traverse les tubes fins (pointes).
  float tr = clamp(dot(-Nt, uLumDir), 0.0, 1.0);
  c += mix(vCol, uPointe, 0.5) * uLumCouleur * tr * uTransparence * smoothstep(0.3, 1.0, s) * 0.3;
  gl_FragColor = vec4(c, 1.0);
  ${SORTIE}
}
`;

export function materiauTubes(extra = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uPointe: { value: new THREE.Color('#F6EFE6') },
      uProfondeur: { value: 0.6 },
      uBoule: { value: 0.35 },
      ...extra,
    },
    vertexShader: TUBE_VERT,
    fragmentShader: TUBE_FRAG,
  });
}

// ---------- Sphères lisses (baies, boutons) : couleur par sommet, reflet de vernis ----------

const BAIE_VERT = /* glsl */ `
attribute vec3 aTeinte;
varying vec3 vN;
varying vec3 vW;
varying vec3 vT;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vT = aTeinte;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const BAIE_FRAG = /* glsl */ `
${GLSL_COMMUN}
uniform float uVernisBaie;
uniform float uOmbrageBaie;
varying vec3 vN;
varying vec3 vW;
varying vec3 vT;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float haut = N.y * 0.5 + 0.5;
  vec3 alb = vT * (0.7 + 0.5 * haut);
  alb *= 1.0 + uGrain * (fbm(vW * 90.0) - 0.5) * 0.2;
  vec3 c = eclairer(alb, N, V, mix(0.55, 1.0, haut), 0.8);
  vec3 H = normalize(uLumDir + V);
  float nh = max(dot(N, H), 0.0);
  c += uLumCouleur * (smoothstep(0.94, 0.985, nh) * 0.7 + pow(nh, 28.0) * 0.18) * uVernisBaie;
  if (uOmbrageBaie > 0.5) c *= ombreSpheres(vW);
  gl_FragColor = vec4(c, 1.0);
  ${SORTIE}
}
`;

export function materiauBaies(vernis = 0.8, ombrage = false) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uVernisBaie: { value: vernis }, uOmbrageBaie: { value: ombrage ? 1 : 0 } },
    vertexShader: BAIE_VERT,
    fragmentShader: BAIE_FRAG,
  });
}

// ---------- Cloche à damier (fritillaire) ----------

const CLOCHE_FRAG = /* glsl */ `
${GLSL_COMMUN}
uniform vec3 uClair;
uniform vec3 uSombre;
uniform vec3 uVert;
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;

void main() {
  bool dedans = !gl_FrontFacing;
  vec3 N = normalize(vN);
  if (dedans) N = -N;
  vec3 V = normalize(cameraPosition - vW);
  float s = vUv.y; // 0 au pédoncule, 1 au bord de la cloche
  // Damier : 12 colonnes (6 tépales x 2), 8 rangées ; bords flous et légèrement irréguliers.
  vec2 g = vec2(vUv.x * 12.0, s * 7.0) + (vec2(fbm(vW * 26.0), fbm(vW * 26.0 + 5.0)) - 0.5) * 0.28;
  vec2 f = fract(g);
  vec2 id = floor(g);
  float dam = mod(id.x + id.y, 2.0);
  float bordX = smoothstep(0.0, 0.12, f.x) * (1.0 - smoothstep(0.88, 1.0, f.x));
  float bordY = smoothstep(0.0, 0.12, f.y) * (1.0 - smoothstep(0.88, 1.0, f.y));
  vec3 alb = mix(uClair, uSombre, dam);
  alb = mix(alb, mix(uClair, uSombre, 0.5) * 0.9, (1.0 - bordX * bordY) * 0.35);
  // Nervure centrale de chaque tépale et couture entre tépales.
  float coutures = smoothstep(0.02, 0.0, abs(fract(vUv.x * 6.0) - 0.0)) + smoothstep(0.02, 0.0, abs(fract(vUv.x * 6.0) - 1.0));
  alb *= 1.0 - 0.18 * coutures;
  // Le haut de la cloche tire vers le vert du pédoncule ; le bord éclairci.
  alb = mix(alb, uVert, (1.0 - smoothstep(0.0, 0.16, s)) * 0.8);
  alb = mix(alb, alb * 1.12 + 0.03, smoothstep(0.85, 1.0, s));
  alb *= 1.0 + uGrain * (fbm(vW * 70.0) - 0.5) * 0.3;
  float ao = mix(0.5, 1.0, smoothstep(0.0, 0.45, s));
  if (dedans) { alb = mix(uSombre, uVert, 0.35) * 0.6; ao *= mix(0.3, 0.9, smoothstep(0.0, 1.0, s)); }
  vec3 c = eclairer(alb, N, V, ao, 1.0);
  // Lumière qui traverse la cloche.
  float tr = clamp(dot(-N, uLumDir), 0.0, 1.0);
  c += mix(uClair, uSombre, 0.4) * uLumCouleur * tr * uTransparence * 0.25;
  vec3 H = normalize(uLumDir + V);
  c += uLumCouleur * pow(max(dot(N, H), 0.0), 30.0) * 0.1 * ao;
  gl_FragColor = vec4(c, 1.0);
  ${SORTIE}
}
`;

export function materiauCloche(clair, sombre, vert) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uClair: { value: new THREE.Color(clair) }, uSombre: { value: new THREE.Color(sombre) }, uVert: { value: new THREE.Color(vert) } },
    vertexShader: PEINT_VERT,
    fragmentShader: CLOCHE_FRAG,
    side: THREE.DoubleSide,
  });
}

// ---------- Brins d'herbe (instanciés, balancement dans le shader) ----------

const HERBE_VERT = /* glsl */ `
attribute vec4 aHerbe; // hauteur, inclinaison, graine, teinte
uniform float uBalance;
uniform float uTemps;
varying float vH;
varying float vTeinte;
varying vec3 vW;
void main() {
  float h = uv.y;
  vec3 p = position;
  p.y *= aHerbe.x;
  float ventx = sin(uTemps * 1.3 + aHerbe.z * 6.28) * 0.5 + sin(uTemps * 2.1 + aHerbe.z * 17.0) * 0.25;
  p.x += (aHerbe.y + ventx * 0.12 * uBalance) * h * h * aHerbe.x;
  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vH = h;
  vTeinte = aHerbe.w;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const HERBE_FRAG = /* glsl */ `
${GLSL_COMMUN}
uniform vec3 uH0;
uniform vec3 uH1;
uniform vec3 uH2;
uniform vec3 uPointeHerbe;
varying float vH;
varying float vTeinte;
varying vec3 vW;
void main() {
  vec3 base = vTeinte < 0.33 ? uH0 : (vTeinte < 0.66 ? uH1 : uH2);
  vec3 alb = mix(base * 0.7, mix(base, uPointeHerbe, 0.45), vH);
  vec3 N = normalize(vec3(-0.2, 1.0, 0.35));
  vec3 V = normalize(cameraPosition - vW);
  vec3 c = eclairer(alb, N, V, mix(0.6, 1.0, vH), 0.0);
  c += uContreJourCouleur * uContreJour * vH * vH * 0.12;
  c *= ombreSpheres(vW);
  gl_FragColor = vec4(c, 1.0);
  ${SORTIE}
}
`;

export function materiauHerbe(couleurs, pointe) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uH0: { value: new THREE.Color(couleurs[0]) }, uH1: { value: new THREE.Color(couleurs[1]) },
      uH2: { value: new THREE.Color(couleurs[2]) }, uPointeHerbe: { value: new THREE.Color(pointe) },
    },
    vertexShader: HERBE_VERT,
    fragmentShader: HERBE_FRAG,
    side: THREE.DoubleSide,
  });
}

// ---------- Ombre floue sous l'îlot ----------

export function materiauOmbreSol() {
  return new THREE.ShaderMaterial({
    uniforms: { uForce: { value: 0.4 }, uCouleur: { value: new THREE.Color('#3A2414') } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uForce; uniform vec3 uCouleur; varying vec2 vUv;
      void main() {
        float d = length(vUv * 2.0 - 1.0);
        float a = uForce * (1.0 - smoothstep(0.25, 1.0, d));
        gl_FragColor = vec4(uCouleur, a);
        ${SORTIE}
      }`,
    transparent: true,
    depthWrite: false,
  });
}

// ---------- Confettis de pétales (vase complet) : une gerbe qui monte puis retombe, pilotée par uAge (0 à 1) ----------

export function materiauEtincelles() {
  return new THREE.ShaderMaterial({
    uniforms: { uAge: { value: 0 }, uTaille: { value: 150 } },
    vertexShader: /* glsl */ `
      attribute vec3 aVit;
      attribute vec3 aTeinte;
      attribute float aGraine;
      uniform float uAge; uniform float uTaille;
      varying float vA;
      varying vec3 vT;
      void main() {
        float a = uAge;
        vec3 p = position + vec3(aVit.x, aVit.y, aVit.z) * a - vec3(0.0, 1.5 * a * a, 0.0);
        p.x += sin(a * 9.0 + aGraine * 30.0) * 0.03;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uTaille * (0.5 + aGraine * 0.8) / -mv.z;
        vA = smoothstep(1.0, 0.72, a) * smoothstep(0.0, 0.06, a);
        vT = aTeinte;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying vec3 vT;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q * vec2(1.0, 1.55)) * 2.0;
        float forme = 1.0 - smoothstep(0.78, 1.0, d);
        vec3 c = vT * (0.82 + 0.3 * (1.0 - d));
        gl_FragColor = vec4(c, forme * vA);
        ${SORTIE}
      }`,
    transparent: true,
    depthWrite: false,
  });
}

// ---------- Poussières lumineuses ----------

export function materiauPoussieres() {
  return new THREE.ShaderMaterial({
    uniforms: { uTemps: U.uTemps, uTaille: { value: 40 }, uCouleur: { value: new THREE.Color('#FFF4DC') } },
    vertexShader: /* glsl */ `
      attribute float aGraine;
      uniform float uTemps; uniform float uTaille;
      varying float vA;
      void main() {
        vec3 p = position;
        float t = uTemps * 0.05 + aGraine * 10.0;
        p.x += sin(t * 1.7 + aGraine * 30.0) * 0.12;
        p.y += mod(t * 0.6, 1.0) * 0.5 - 0.25;
        p.z += cos(t * 1.3 + aGraine * 12.0) * 0.12;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uTaille * (0.4 + aGraine) / -mv.z;
        vA = 0.35 + 0.5 * sin(uTemps * 0.8 + aGraine * 40.0) * 0.5 + 0.25;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCouleur; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = (1.0 - smoothstep(0.0, 1.0, d)) * vA;
        gl_FragColor = vec4(uCouleur, a);
        ${SORTIE}
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
