// Étape 2 (première partie) : un vase généré par le code sur l'îlot de mousse, à la place du dahlia.
// Rotation au doigt et à la souris, zoom à deux doigts, panneau de réglages avec ?debug=1.
// Paramètres d'adresse : ?vase=jarre|potiche|rond  ?motif=aucun|fleurs|bandes|feuilles|treillis
//                        ?ligne=I|II|III|IV  ?dahlia=1 (retrouver la scène de l'étape 1)

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { U, MAX_OMBRES, materiauPoussieres, materiauEtincelles } from './materiaux.js';
import { ESPECES, ORDRE } from './fleurs.js';
import { GROUPES, estNaturelle } from './catalogue.js';
import { NOMS_COULEURS } from './days.js';
import { construireBouquet } from './bouquet.js';
import { DERNIER_JOUR, optionsDuJour, titreDuJour, elementsDuChoix, elementsJusquA } from './composition.js';
import { construireIlot } from './ilot.js';
import { construireVase, orienterOmbreVase, SILHOUETTES, MOTIFS } from './vase.js';
import { DECOR, DAHLIA, PALETTES } from './palettes.js';
import { REGLAGES_DEFAUT, couleursVase } from './reglages.js';
import { creerAleatoire as creerAleatoireLocal } from './aleatoire.js';

const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const AFFICHER_IPS = DEBUG || params.has('ips');
// ?fleur=dahlia|araignee|… : une fleur seule sur l'îlot (banc d'essai) ; sans ce paramètre, le vase.
let FLEUR = ESPECES[params.get('fleur')] ? params.get('fleur') : params.has('dahlia') ? 'dahlia' : null;
const AVEC_FLEUR = !!FLEUR;
// Couleur choisie dans la vue d'une fleur : indice dans la palette de la ligne (null = couleur habituelle de l'espèce).
let indiceCouleur = params.has('couleur') ? Number(params.get('couleur')) : null;
// Par défaut, le vase porte son bouquet ; ?bouquet=0 montre le vase seul.
const AVEC_BOUQUET = !AVEC_FLEUR && params.get('bouquet') !== '0';
// ?compose=1 : on compose le bouquet jour après jour (le nouvel élément se pose, les autres se décalent) ; ?jour=N : vase arrêté au jour N.
const COMPOSE = AVEC_BOUQUET && params.has('compose');
const JOUR_FIXE = AVEC_BOUQUET && !COMPOSE ? Math.min(DERNIER_JOUR, Math.max(0, Math.floor(Number(params.get('jour')) || 0))) : 0;
let elements = []; // éléments du bouquet ; fixé plus bas, une fois la ligne connue
let jourCourant = 1; // jour à jouer en mode composer

const r = { ...REGLAGES_DEFAUT };
if (params.has('graine')) r.graine = Number(params.get('graine')) || r.graine;
if (params.has('detail')) r.detailBouquet = Math.min(1, Math.max(0.3, Number(params.get('detail')) || r.detailBouquet));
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
elements = COMPOSE ? [] : elementsJusquA(JOUR_FIXE || DERNIER_JOUR, r.ligne);

const CADRE = AVEC_FLEUR ? { cy: 0.62, h: 1.42, l: 1.28 } : AVEC_BOUQUET ? { cy: 1.02, h: 1.75, l: 1.14 } : { cy: 0.26, h: 1.0, l: 1.15 };

// ---------- Rendu ----------

const conteneur = document.getElementById('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  document.getElementById('erreur').hidden = false;
  throw e;
}
// ?px=1.5 : plafond de la densité de pixels (plus bas = plus fluide sur un téléphone lent, un peu moins net).
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Number(params.get('px')) || 2));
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
let bouquet = null;
let ilot = null;
const piedVase = new THREE.Vector3();
let apparitionVase = null; // { debut } : le vase arrive d'en haut et se pose quand on le choisit (mode composer)
let etincelles = null; // gerbe de fin de ligne
let secousse = null; // petit élan du bouquet complet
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
  if (AVEC_BOUQUET) {
    bouquet = construireBouquet(r, creerAleatoireLocal(r.graine * 17 + 3), DECOR, vase, elements);
    bouquet.position.set(x, y + vase.userData.hauteur, z);
    scene.add(bouquet);
  }
  const o = vase.userData.ombres;
  for (let i = 0; i < MAX_OMBRES; i++) {
    if (o[i]) U.uOmbres.value[i].set(x, y + o[i].y, z, o[i].rayon);
    else U.uOmbres.value[i].set(0, -10, 0, 0);
  }
  // La masse du bouquet projette sa propre ombre douce sur la mousse (4e sphère d'ombre) ; mise à jour à chaque image.
  piedVase.set(x, y, z);
  if (bouquet) {
    const m = bouquet.userData;
    U.uOmbres.value[3].set(x, y + vase.userData.hauteur + m.masse.position.y, z, m.rayonMasse);
  }
  U.uContact.value.set(x, y, z, vase.userData.rayonPied * 2.3);
}

export function reconstruire() {
  if (plante) vider(plante);
  if (vase) vider(vase);
  if (bouquet) vider(bouquet);
  plante = null;
  vase = null;
  bouquet = null;
  if (ilot) vider(ilot);
  const graineIlot = creerAleatoireLocal(r.graine * 7919 + 13);
  ilot = construireIlot(r, graineIlot, DECOR, couleursPetalesSol());
  scene.add(ilot);
  if (AVEC_FLEUR) {
    const hex = indiceCouleur != null ? PALETTES[r.ligne].couleurs[indiceCouleur] : undefined;
    if (hex && FLEUR === 'dahlia') Object.assign(r, { couleurExterieur: hex, couleurCoeur: teinteProche(hex, 1.25, 0.8), couleurPointe: teinteProche(hex, 1.3, 0.55) });
    plante = ESPECES[FLEUR].construire(r, creerAleatoireLocal(r.graine), DECOR, { couleur: hex });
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
  if (AVEC_FLEUR || !ilot) return;
  if (vase) vider(vase);
  if (bouquet) vider(bouquet);
  bouquet = null;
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
  U.uDetailPetale.value = r.detailPetale;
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

  const mats = [...(plante?.userData.materiauxPetales || []), ...(bouquet?.userData.materiauxPetales || []), ...(ilot?.userData.materiauxPetales || [])];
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
  if (gros > 1) controles.target.set(0, Number(params.get('haut')) || (AVEC_FLEUR ? 1.4 : AVEC_BOUQUET ? 1.2 : 0.4), 0.05);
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
    // Ombres douces des têtes (sphères) : jusqu'à MAX_OMBRES par plante.
    const liste = plante.userData.ombres || [{ objet: plante.userData.tete, rayon: r.tailleTete * 0.92 }];
    for (let i = 0; i < MAX_OMBRES; i++) {
      if (liste[i]) {
        liste[i].objet.getWorldPosition(teteMonde);
        U.uOmbres.value[i].set(teteMonde.x, teteMonde.y, teteMonde.z, liste[i].rayon);
      } else {
        U.uOmbres.value[i].set(0, -10, 0, 0);
      }
    }
    plante.getWorldPosition(piedMonde);
    U.uContact.value.set(piedMonde.x, piedMonde.y, piedMonde.z, 0.22);
  }

  if (vase && apparitionVase) {
    // Le vase arrive d'en haut et se pose sur la mousse en moins d'une seconde (son ombre reste au sol).
    if (apparitionVase.debut === null) apparitionVase.debut = t;
    const s = Math.min(1, (t - apparitionVase.debut) / 0.8);
    const decalage = 0.7 * Math.pow(1 - s, 3);
    vase.position.y = piedVase.y + decalage;
    vase.userData.ombreSol.position.y = 0.016 - decalage;
    if (s >= 1) apparitionVase = null;
  }

  if (bouquet) {
    // Le bouquet se balance très doucement autour du col ; les éléments ajoutés arrivent et se posent.
    const b = r.balancement ? 1 : 0;
    let rz = b * (Math.sin(t * 0.8) * 0.006 + Math.sin(t * 1.5 + 0.7) * 0.003);
    let pulsation = 1;
    if (secousse) {
      // Vase complet : un petit élan qui s'amortit.
      const s = t - secousse.debut;
      const amort = Math.exp(-2.3 * s);
      rz += 0.05 * amort * Math.sin(s * 15);
      pulsation += 0.035 * amort * Math.sin(s * 11 + 0.5);
      if (s > 3.2) secousse = null;
    }
    bouquet.rotation.z = rz;
    bouquet.rotation.x = b * Math.sin(t * 0.6 + 0.2) * 0.004;
    bouquet.scale.setScalar(pulsation);
    bouquet.userData.animer(t, dt);
    const m = bouquet.userData;
    U.uOmbres.value[3].set(piedVase.x, piedVase.y + vase.userData.hauteur + m.masse.position.y, piedVase.z, m.rayonMasse);
  }

  if (etincelles) {
    const age = (t - etincelles.debut) / etincelles.duree;
    if (age >= 1) {
      scene.remove(etincelles.points);
      etincelles.points.geometry.dispose();
      etincelles.points.material.dispose();
      etincelles = null;
    } else {
      etincelles.points.material.uniforms.uAge.value = age;
    }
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

// Navigation entre le vase et les fleurs : on recharge la page avec ?fleur=… (le reste de l'adresse est conservé).
function allerA(fleur) {
  const p = new URLSearchParams(location.search);
  p.delete('dahlia');
  if (fleur) p.set('fleur', fleur);
  else p.delete('fleur');
  location.search = p.toString();
}
const autreMotif = document.getElementById('autre-motif');

// ---------- Vue d'une fleur : liste d'espèces défilante, choix de la ligne et de la couleur ----------

function teinteProche(hex, fl, fs) {
  const c = new THREE.Color(hex);
  const h = {};
  c.getHSL(h);
  return new THREE.Color().setHSL(h.h, Math.min(1, h.s * fs), Math.min(0.96, h.l * fl)).getStyle();
}
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function majTitre() {
  document.querySelector('.titre h1').textContent = AVEC_FLEUR ? majuscule(ESPECES[FLEUR].nom) : COMPOSE ? 'Ton bouquet' : JOUR_FIXE ? `Le bouquet · jour ${JOUR_FIXE}` : AVEC_BOUQUET ? 'Le bouquet' : 'Le vase';
}

function majAdresse() {
  const p = new URLSearchParams(location.search);
  p.delete('dahlia');
  p.set('fleur', FLEUR);
  p.set('ligne', r.ligne);
  if (indiceCouleur != null) p.set('couleur', String(indiceCouleur));
  else p.delete('couleur');
  history.replaceState(null, '', '?' + p.toString());
}

function majSelecteur() {
  document.querySelectorAll('#liste-fleurs .puce').forEach((b) => b.classList.toggle('actif', b.dataset.espece === FLEUR));
  document.querySelectorAll('#liste-fleurs .ligne-puce').forEach((b) => b.classList.toggle('actif', b.dataset.ligne === r.ligne));
  const zone = document.getElementById('choix-couleur');
  zone.replaceChildren();
  const defaut = document.createElement('button');
  defaut.type = 'button';
  defaut.className = 'pastille-couleur defaut' + (indiceCouleur == null ? ' actif' : '');
  defaut.textContent = '↺';
  defaut.title = 'Couleur habituelle';
  defaut.addEventListener('click', () => choisirCouleur(null));
  zone.appendChild(defaut);
  PALETTES[r.ligne].couleurs.forEach((hex, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pastille-couleur' + (estNaturelle(FLEUR, r.ligne, i) ? ' naturelle' : '') + (indiceCouleur === i ? ' actif' : '');
    b.style.background = hex;
    b.title = NOMS_COULEURS[r.ligne][i];
    b.setAttribute('aria-label', NOMS_COULEURS[r.ligne][i]);
    b.addEventListener('click', () => choisirCouleur(i));
    zone.appendChild(b);
  });
}

function choisirFleur(nom) {
  if (!ESPECES[nom] || nom === FLEUR) return;
  FLEUR = nom;
  reconstruire();
  majTitre();
  majSelecteur();
  majAdresse();
  document.querySelector(`#liste-fleurs [data-espece="${nom}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
}

function choisirCouleur(i) {
  indiceCouleur = i;
  if (i == null && FLEUR === 'dahlia') {
    const d = DAHLIA[r.ligne];
    Object.assign(r, { couleurExterieur: d.exterieur, couleurCoeur: d.coeur, couleurPointe: d.pointe });
  }
  reconstruire();
  majSelecteur();
  majAdresse();
}

function choisirLigne(l) {
  r.ligne = l;
  const d = DAHLIA[l];
  Object.assign(r, { couleurExterieur: d.exterieur, couleurCoeur: d.coeur, couleurPointe: d.pointe }, couleursVase(l, r.vase));
  reconstruire();
  majSelecteur();
  majAdresse();
}

function construireSelecteur() {
  const liste = document.getElementById('liste-fleurs');
  // Les quatre lignes du cabinet (palettes) en tête de liste.
  const titreLigne = document.createElement('span');
  titreLigne.className = 'groupe-titre';
  titreLigne.textContent = 'Palette';
  liste.appendChild(titreLigne);
  for (const l of ['I', 'II', 'III', 'IV']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'puce ligne-puce';
    b.dataset.ligne = l;
    b.textContent = 'Ligne ' + l;
    b.title = PALETTES[l].nom;
    b.addEventListener('click', () => choisirLigne(l));
    liste.appendChild(b);
  }
  for (const g of GROUPES) {
    const especes = g.especes.filter((e) => ESPECES[e]);
    if (!especes.length) continue;
    const titre = document.createElement('span');
    titre.className = 'groupe-titre';
    titre.textContent = g.titre;
    liste.appendChild(titre);
    for (const e of especes) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'puce';
      b.dataset.espece = e;
      b.textContent = majuscule(ESPECES[e].nom);
      b.addEventListener('click', () => choisirFleur(e));
      liste.appendChild(b);
    }
  }
  majSelecteur();
  document.querySelector(`#liste-fleurs [data-espece="${FLEUR}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

if (AVEC_FLEUR) {
  document.getElementById('choix-vase').hidden = true;
  document.getElementById('selecteur').hidden = false;
  construireSelecteur();
  document.getElementById('voir-fleurs').hidden = true;
  autreMotif.textContent = 'Voir les vases';
  autreMotif.addEventListener('click', () => allerA(null));
} else {
  autreMotif.addEventListener('click', motifSuivant);
  document.getElementById('voir-fleurs').addEventListener('click', () => allerA(ORDRE[0]));
}
majTitre();

// ---------- Composer le bouquet jour après jour (banc d'essai de l'étape 3 ; le cabinet viendra à l'étape 4) ----------

function celebrer() {
  // Vase complet : le bouquet a un petit élan et une gerbe d'étincelles dorées monte au-dessus de lui.
  secousse = { debut: U.uTemps.value };
  const n = 60;
  const rng = creerAleatoireLocal(Math.floor(U.uTemps.value * 1000) + 7);
  const pos = new Float32Array(n * 3);
  const vit = new Float32Array(n * 3);
  const gr = new Float32Array(n);
  const tei = new Float32Array(n * 3);
  const palette = [...PALETTES[r.ligne].couleurs, DECOR.mousseClaire].map((h) => new THREE.Color(h));
  const haut = piedVase.y + vase.userData.hauteur;
  for (let k = 0; k < n; k++) {
    const a = rng() * Math.PI * 2;
    const rayon = Math.sqrt(rng()) * 0.55;
    pos.set([piedVase.x + Math.cos(a) * rayon, haut + rng.entre(0.25, 1.35), piedVase.z + Math.sin(a) * rayon * 0.6], k * 3);
    vit.set([Math.cos(a) * rng.entre(0.1, 0.5), rng.entre(0.9, 1.7), Math.sin(a) * rng.entre(0.05, 0.3)], k * 3);
    gr[k] = rng();
    const c = rng.choix(palette);
    tei.set([c.r, c.g, c.b], k * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aVit', new THREE.BufferAttribute(vit, 3));
  g.setAttribute('aGraine', new THREE.BufferAttribute(gr, 1));
  g.setAttribute('aTeinte', new THREE.BufferAttribute(tei, 3));
  const points = new THREE.Points(g, materiauEtincelles());
  points.frustumCulled = false;
  scene.add(points);
  etincelles = { points, debut: U.uTemps.value, duree: 3.2 };
}

const composerEl = document.getElementById('composer');
const optionsEl = document.getElementById('jour-options');
const titreJourEl = document.getElementById('jour-titre');

function afficherJour() {
  optionsEl.replaceChildren();
  if (jourCourant > DERNIER_JOUR) {
    titreJourEl.textContent = 'Ton vase est complet ✿';
    return;
  }
  titreJourEl.textContent = titreDuJour(r.ligne, jourCourant);
  for (const o of optionsDuJour(r.ligne, jourCourant)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bouton option-jour';
    b.title = o.nomCouleur;
    const pastille = document.createElement('span');
    pastille.className = 'pastille';
    pastille.style.background = o.hex;
    b.append(pastille, document.createTextNode(o.nom));
    b.addEventListener('click', () => choisirOption(o));
    optionsEl.appendChild(b);
  }
}

function bloquerOptions(ms) {
  optionsEl.querySelectorAll('button').forEach((b) => (b.disabled = true));
  setTimeout(() => optionsEl.querySelectorAll('button').forEach((b) => (b.disabled = false)), ms);
}

export function choisirOption(option) {
  if (!COMPOSE || jourCourant > DERNIER_JOUR) return;
  if (jourCourant === 1) {
    // Jour 1 : le vase. Il arrive d'en haut et se pose sur la mousse.
    choisirVase(option.espece);
    apparitionVase = { debut: null };
    vase.position.y = piedVase.y + 0.7;
  } else {
    const nouveaux = elementsDuChoix(r.ligne, jourCourant, option);
    nouveaux.forEach((el, i) => bouquet.userData.ajouter(el, true, i * 0.12));
    elements.push(...nouveaux);
  }
  const fini = jourCourant === DERNIER_JOUR;
  jourCourant += 1;
  afficherJour();
  bloquerOptions(1600);
  if (fini) setTimeout(celebrer, 2400);
}

function recommencer() {
  elements = [];
  jourCourant = 1;
  secousse = null;
  reconstruire();
  afficherJour();
}

if (COMPOSE) {
  document.body.classList.add('mode-composer');
  composerEl.hidden = false;
  document.getElementById('recommencer').addEventListener('click', recommencer);
  document.getElementById('voir-complet').addEventListener('click', () => allerA(null));
  afficherJour();
}

if (DEBUG) {
  import('./debug.js').then((m) => m.ouvrirPanneau(r, { reconstruire, appliquerReglages, reconstruireVase, choisirVase, allerA, fleur: FLEUR }));
}

// Pour les captures et l'exploration à la main.
window.__scene = { r, reconstruire, reconstruireVase, choisirVase, appliquerReglages, renderer, camera, controles, scene, choisirOption, celebrer, recommencer, jour: () => jourCourant };
