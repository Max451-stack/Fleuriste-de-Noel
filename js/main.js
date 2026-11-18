// Étape 2 (première partie) : un vase généré par le code sur l'îlot de mousse, à la place du dahlia.
// Rotation au doigt et à la souris, zoom à deux doigts, panneau de réglages avec ?debug=1.
// Paramètres d'adresse : ?vase=jarre|potiche|rond  ?motif=aucun|fleurs|bandes|feuilles|treillis
//                        ?ligne=I|II|III|IV  ?dahlia=1 (retrouver la scène de l'étape 1)

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { U, MAX_OMBRES, materiauPoussieres } from './materiaux.js';
import { construirePlante } from './dahlia.js';
import { construireIlot } from './ilot.js';
import { construireVase, orienterOmbreVase, SILHOUETTES, MOTIFS } from './vase.js';
import { DECOR, DAHLIA } from './palettes.js';
import { REGLAGES_DEFAUT, couleursVase } from './reglages.js';
import { creerAleatoire as creerAleatoireLocal } from './aleatoire.js';

const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const AFFICHER_IPS = DEBUG || params.has('ips');
const AVEC_DAHLIA = params.has('dahlia');

const r = { ...REGLAGES_DEFAUT };
if (params.has('graine')) r.graine = Number(params.get('graine')) || r.graine;
if (['I', 'II', 'III', 'IV'].includes(params.get('ligne'))) {
  r.ligne = params.get('ligne');
  const d = DAHLIA[r.ligne];
  Object.assign(r, { couleurExterieur: d.exterieur, couleurCoeur: d.coeur, couleurPointe: d.pointe });
}
if (SILHOUETTES[params.get('vase')]) {
  r.vase = params.get('vase');
  r.vaseMotif = SILHOUETTES[r.vase].motif;
}
Object.assign(r, couleursVase(r.ligne, r.vase));
if (MOTIFS[params.get('motif')]) r.vaseMotif = params.get('motif');

// Cadrage : le vase seul est plus bas que la plante de l'étape 1.
const CADRE = AVEC_DAHLIA ? { cy: 0.62, h: 1.42, l: 1.28 } : { cy: 0.26, h: 1.0, l: 1.15 };

// ---------- Rendu ----------

const conteneur = document.getElementById('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  document.getElementById('erreur').hidden = false;
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x000000, 0);
conteneur.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
const cible = new THREE.Vector3(0, CADRE.cy, 0);

const controles = new OrbitControls(camera, renderer.domElement);
controles.target.copy(cible);
controles.enablePan = false;
controles.enableDamping = true;
controles.dampingFactor = 0.08;
controles.rotateSpeed = 0.7;
controles.minPolarAngle = THREE.MathUtils.degToRad(38);
controles.maxPolarAngle = THREE.MathUtils.degToRad(88);

// ---------- Contenu ----------

let plante = null;
let vase = null;
let ilot = null;
let poussieres = null;

function couleursPetalesSol() {
  return [new THREE.Color(r.couleurExterieur), new THREE.Color(r.couleurCoeur), new THREE.Color(r.couleurExterieur)];
}

function vider(objet) {
  objet.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      o.material.uniforms?.uMasque?.value.dispose();
      o.material.dispose();
    }
  });
  scene.remove(objet);
}

// Pose le vase sur la mousse et règle ses ombres douces (sphères) et son ombre de contact.
function poserVase() {
  vase = construireVase(r, creerAleatoireLocal(r.graine * 31 + 5));
  const x = 0.04;
  const z = 0.02;
  const y = ilot.userData.hauteurDessus(x, z) - 0.006;
  vase.position.set(x, y, z);
  scene.add(vase);
  const o = vase.userData.ombres;
  for (let i = 0; i < MAX_OMBRES; i++) {
    if (o[i]) U.uOmbres.value[i].set(x, y + o[i].y, z, o[i].rayon);
    else U.uOmbres.value[i].set(0, -10, 0, 0);
  }
  U.uContact.value.set(x, y, z, vase.userData.rayonPied * 2.3);
}

export function reconstruire() {
  if (plante) vider(plante);
  if (vase) vider(vase);
  plante = null;
  vase = null;
  if (ilot) vider(ilot);
  const graineIlot = creerAleatoireLocal(r.graine * 7919 + 13);
  ilot = construireIlot(r, graineIlot, DECOR, couleursPetalesSol());
  scene.add(ilot);
  if (AVEC_DAHLIA) {
    plante = construirePlante(r, creerAleatoireLocal(r.graine), DECOR);
    plante.position.set(0.1, ilot.userData.hauteurDessus(0.1, 0.05), 0.05);
    scene.add(plante);
  } else {
    poserVase();
  }
  appliquerReglages();
  majBoutons();
}

// Refait seulement le vase (changement de silhouette, de motif ou de proportions).
export function reconstruireVase() {
  if (AVEC_DAHLIA || !ilot) return;
  if (vase) vider(vase);
  poserVase();
  appliquerReglages();
  majBoutons();
}

// Choisit une silhouette : reprend ses couleurs de la ligne et son motif habituel.
export function choisirVase(nom) {
  r.vase = nom;
  r.vaseMotif = SILHOUETTES[nom].motif;
  Object.assign(r, couleursVase(r.ligne, nom));
  reconstruireVase();
  if (window.__panneau) window.__panneau.controllersRecursive().forEach((c) => c.updateDisplay());
}

function motifSuivant() {
  const liste = Object.keys(MOTIFS);
  r.vaseMotif = liste[(liste.indexOf(r.vaseMotif) + 1) % liste.length];
  reconstruireVase();
  if (window.__panneau) window.__panneau.controllersRecursive().forEach((c) => c.updateDisplay());
}

function majBoutons() {
  document.querySelectorAll('[data-vase]').forEach((b) => b.classList.toggle('actif', b.dataset.vase === r.vase));
}

function creerPoussieres() {
  const n = 46;
  const rng = creerAleatoireLocal(99);
  const pos = new Float32Array(n * 3);
  const gr = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    // Dans le rayon de lumière, en haut à gauche surtout.
    const t = rng();
    pos.set([rng.entre(-1.3, 0.6) - t * 0.2, rng.entre(-0.2, 2.3), rng.entre(-0.8, 0.9)], k * 3);
    gr[k] = rng();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aGraine', new THREE.BufferAttribute(gr, 1));
  poussieres = new THREE.Points(g, materiauPoussieres());
  poussieres.frustumCulled = false;
  scene.add(poussieres);
}

// ---------- Réglages -> uniformes ----------

export function appliquerReglages() {
  const az = THREE.MathUtils.degToRad(r.lumiereAzimut);
  const el = THREE.MathUtils.degToRad(r.lumiereHauteur);
  U.uLumDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
  U.uLumCouleur.value.set(r.lumiereCouleur).multiplyScalar(r.lumiereIntensite);
  U.uCiel.value.set(r.ciel);
  U.uSol.value.set(r.sol);
  U.uAmbiance.value = r.ambiance;
  U.uEnveloppe.value = r.enveloppe;
  U.uContreJour.value = r.contreJour;
  U.uTransparence.value = r.transparence;
  U.uGrain.value = r.grainPinceau;
  U.uOmbre.value = r.ombres ? r.ombreForce : 0;
  U.uOmbreDouceur.value = r.ombreDouceur;
  U.uBalance.value = r.balancement ? 1 : 0;

  if (vase) {
    const u = vase.userData.materiau.uniforms;
    u.uCorps.value.set(r.vaseCorps);
    u.uMotifC.value.set(r.vaseMotifCouleur);
    u.uAccent.value.set(r.vaseAccent);
    u.uRebond.value.set(DECOR.mousse);
    u.uVernis.value = r.vaseVernis;
    orienterOmbreVase(vase);
    vase.userData.ombreSol.material.uniforms.uForce.value = r.ombres ? 0.62 * r.ombreForce / 0.55 : 0.1;
  }

  const mats = [...(plante?.userData.materiauxPetales || []), ...(ilot?.userData.materiauxPetales || [])];
  for (const m of mats) {
    m.uniforms.uLongueur.value = r.longueurPetale;
    m.uniforms.uLargeur.value = r.largeurPetale;
    m.uniforms.uCourbure.value = r.courbure;
    m.uniforms.uIncurvation.value = r.incurvation;
    m.uniforms.uPointe.value.set(r.couleurPointe);
    m.uniforms.uProfondeur.value = r.profondeurBase;
    m.uniforms.uBoule.value = r.modeleBoule;
  }
  if (ilot) ilot.userData.ombre.material.uniforms.uForce.value = r.ombres ? 0.42 * r.ombreForce / 0.55 : 0.15;
  if (poussieres) poussieres.visible = r.poussieres;

  const racine = document.documentElement.style;
  racine.setProperty('--grain-papier', String(r.grainPapier));
  document.body.classList.toggle('sans-rayon', !r.rayon);
  document.body.classList.toggle('sans-vignette', !r.vignette);
}

// ---------- Cadrage (téléphone d'abord) ----------

let distanceIdeale = 6;
function redimensionner() {
  const w = conteneur.clientWidth;
  const h = conteneur.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Cadre l'îlot (largeur ~2,3) et la fleur (hauteur ~2,6) quelle que soit l'orientation.
  const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dHaut = CADRE.h / tv;
  const dLarge = CADRE.l / (tv * camera.aspect);
  const avant = camera.position.distanceTo(controles.target) || 1;
  const ancienne = distanceIdeale;
  distanceIdeale = Math.max(dHaut, dLarge);
  controles.minDistance = distanceIdeale * 0.42;
  controles.maxDistance = distanceIdeale * 1.5;
  camera.updateProjectionMatrix();
  return { avant, ancienne };
}

function placerCamera() {
  const el = THREE.MathUtils.degToRad(19);
  const az = THREE.MathUtils.degToRad(-8);
  // ?gros=3 : gros plan sur la tête du dahlia ou sur le vase (pour inspecter les détails).
  const gros = Number(params.get('gros')) || 1;
  if (gros > 1) controles.target.set(0, AVEC_DAHLIA ? 1.45 : 0.4, 0.05);
  camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(distanceIdeale / gros).add(controles.target);
  if (gros > 1) controles.minDistance = 0.3;
  camera.lookAt(controles.target);
  controles.update();
}

window.addEventListener('resize', () => {
  const { avant, ancienne } = redimensionner();
  // Garde le même rapport de zoom après une rotation de l'écran.
  const dir = camera.position.clone().sub(controles.target).normalize();
  camera.position.copy(controles.target).addScaledVector(dir, (avant / ancienne) * distanceIdeale);
});

// ---------- Boucle ----------

const horloge = new THREE.Clock();
const teteMonde = new THREE.Vector3();
const piedMonde = new THREE.Vector3();
const ipsEl = document.getElementById('ips');
let images = 0;
let tIps = performance.now();

function boucle() {
  const dt = Math.min(horloge.getDelta(), 0.05);
  U.uTemps.value += dt;
  const t = U.uTemps.value;

  if (plante) {
    // Léger balancement de toute la plante autour de son pied.
    const b = r.balancement ? 1 : 0;
    plante.rotation.z = b * (Math.sin(t * 0.9) * 0.012 + Math.sin(t * 1.7 + 1.3) * 0.005);
    plante.rotation.x = b * Math.sin(t * 0.7 + 0.4) * 0.008;
    plante.updateMatrixWorld();
    plante.userData.tete.getWorldPosition(teteMonde);
    U.uOmbres.value[0].set(teteMonde.x, teteMonde.y, teteMonde.z, r.tailleTete * 0.92);
    plante.getWorldPosition(piedMonde);
    U.uContact.value.set(piedMonde.x, piedMonde.y, piedMonde.z, 0.22);
  }

  controles.update();
  renderer.render(scene, camera);

  if (AFFICHER_IPS) {
    images++;
    const maintenant = performance.now();
    if (maintenant - tIps > 500) {
      const ips = Math.round((images * 1000) / (maintenant - tIps));
      ipsEl.textContent = `${ips} i/s · ${renderer.info.render.triangles.toLocaleString('fr-FR')} triangles`;
      images = 0;
      tIps = maintenant;
    }
  }
  requestAnimationFrame(boucle);
}

// ---------- Démarrage ----------

redimensionner();
placerCamera();
reconstruire();
creerPoussieres();
appliquerReglages();
if (AFFICHER_IPS) ipsEl.hidden = false;
requestAnimationFrame(boucle);

document.getElementById('nouvelle-graine').addEventListener('click', () => {
  r.graine = Math.floor(Math.random() * 100000);
  reconstruire();
  if (window.__panneau) window.__panneau.controllersRecursive().forEach((c) => c.updateDisplay());
});
document.querySelectorAll('[data-vase]').forEach((b) => b.addEventListener('click', () => choisirVase(b.dataset.vase)));
document.getElementById('autre-motif').addEventListener('click', motifSuivant);
if (AVEC_DAHLIA) document.getElementById('choix-vase').hidden = true;

if (DEBUG) {
  import('./debug.js').then((m) => m.ouvrirPanneau(r, { reconstruire, appliquerReglages, reconstruireVase, choisirVase }));
}

// Pour les captures et l'exploration à la main.
window.__scene = { r, reconstruire, reconstruireVase, choisirVase, appliquerReglages, renderer };
