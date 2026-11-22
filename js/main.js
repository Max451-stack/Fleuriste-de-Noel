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
import { AVEC_LAINE, enLaine, enPeinture, atelier } from './ateliers.js';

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
// Sans paramètre de banc d'essai, c'est l'application : le cabinet et le tiroir du jour (?apercu=1 = ancien bouquet complet).
const MODE_APP = AVEC_BOUQUET && !COMPOSE && !['jour', 'bouquet', 'vase', 'motif', 'apercu'].some((k) => params.has(k));
let sansVase = MODE_APP; // avant le choix du vase (jour 1), la mousse est seule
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
elements = COMPOSE || MODE_APP ? [] : elementsJusquA(JOUR_FIXE || DERNIER_JOUR, r.ligne);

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
let scenePause = false; // vrai quand le cabinet (ou une toile) cache la scène : on ne la dessine plus
// Atelier du peintre (ligne III, js/chevalet.js) : à l'écran du jour, une toile remplace la scène 3D.
let chevalet = null;
let sceneMontree = true; // l'écran du jour est-il affiché ?
let toileMontree = false; // montre-t-il une toile plutôt que la scène ?
const enToile = (ligne) => Boolean(MODE_APP && enPeinture(ligne) && chevalet && atelier.laine);
let derniere = null; // dernière composition demandée (refaite quand la laine et le chevalet arrivent)
function majVisibilite() {
  scenePause = !sceneMontree || toileMontree;
  conteneur.style.visibility = sceneMontree && !toileMontree ? 'visible' : 'hidden';
  chevalet?.afficher(sceneMontree && toileMontree);
}
const cadrage = { zoom: 1, decal: 0, decalX: 0 }; // zoom et décalages de la vue (tiroir : la scène monte au-dessus du panneau)
let glisseCadrage = null; // établi : { de, vers, debut } ; la vue glisse vers son nouveau centrage
// Ateliers (docs/ateliers.md) : les lignes II, III et IV en laine par défaut (js/ateliers.js, js/laine.js ; ?ateliers=0
// les remet dans le style peint). La laine se charge au démarrage ; tant qu'elle ne l'est pas, rien n'est dessiné en laine.
const habitsLaine = []; // objets de laine posés directement dans la scène (îlot, mercerie), retirés à chaque reconstruction
const laineDe = (ligne) => (enLaine(ligne) && !AVEC_FLEUR ? atelier.laine : null);
let apparitionVase = null; // { debut } : le vase arrive d'en haut et se pose quand on le choisit (mode composer)
let etincelles = null; // gerbe de fin de ligne
let scintilles = null; // variante légère : quelques étincelles sur la fleur qu'on vient de poser
let tour = null; // variante légère : lent quart de tour de caméra après la pose { de, debut, duree, amplitude }
const AXE_Y = new THREE.Vector3(0, 1, 0);
let secousse = null; // petit élan du bouquet complet
let poussieres = null;
let repere = null; // établi : { cibles: [Object3D], debut } ; anneau doux autour de l'élément essayé
const MOUVEMENT_REDUIT = params.has('calme') || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
// « Réduire les animations » (?calme=1 ou réglage du téléphone) : ni balancement du bouquet ni poussière qui flotte.
if (MOUVEMENT_REDUIT) Object.assign(r, { balancement: false, poussieres: false });
let anneauRepere = null;
// Variantes d'essai du repère (planche E2, &er=b|c|d) : b halo plein, c aucun repère, d anneau marqué.
const VARIANTE_REPERE = params.get('er');
function creerAnneauRepere() {
  const T = 128;
  const toile = document.createElement('canvas');
  toile.width = T;
  toile.height = T;
  const g = toile.getContext('2d');
  const grad = g.createRadialGradient(T / 2, T / 2, T * 0.3, T / 2, T / 2, T / 2);
  if (VARIANTE_REPERE === 'b') {
    grad.addColorStop(0, 'rgba(255, 226, 160, 0.55)');
    grad.addColorStop(0.6, 'rgba(255, 214, 140, 0.3)');
    grad.addColorStop(1, 'rgba(255, 214, 140, 0)');
  } else if (VARIANTE_REPERE === 'd') {
    grad.addColorStop(0, 'rgba(255, 214, 140, 0)');
    grad.addColorStop(0.7, 'rgba(255, 196, 96, 0)');
    grad.addColorStop(0.78, 'rgba(255, 196, 96, 1)');
    grad.addColorStop(0.9, 'rgba(255, 236, 190, 1)');
    grad.addColorStop(0.97, 'rgba(255, 196, 96, 0)');
  } else grad.addColorStop(0, 'rgba(255, 214, 140, 0)');
  if (!VARIANTE_REPERE || VARIANTE_REPERE === 'c') grad.addColorStop(0.62, 'rgba(255, 214, 140, 0)');
  if (!VARIANTE_REPERE || VARIANTE_REPERE === 'c') {
    grad.addColorStop(0.8, 'rgba(255, 208, 128, 0.55)');
    grad.addColorStop(0.86, 'rgba(255, 238, 196, 0.95)');
    grad.addColorStop(0.92, 'rgba(255, 208, 128, 0.45)');
    grad.addColorStop(1, 'rgba(255, 214, 140, 0)');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, T, T);
  const tex = new THREE.CanvasTexture(toile);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, opacity: 0 }));
  m.renderOrder = 20;
  m.visible = false;
  scene.add(m);
  return m;
}
const boiteRepere = new THREE.Box3();
const boiteTmp = new THREE.Box3();
function majRepere(t) {
  if (!repere || VARIANTE_REPERE === 'c') {
    if (anneauRepere) anneauRepere.visible = false;
    return;
  }
  anneauRepere ||= creerAnneauRepere();
  if (repere.debut === null) repere.debut = t;
  // Cible : les têtes d'une grappe, le haut d'une plante (pas sa tige), ou le corps du vase (pas son ombre au sol).
  boiteRepere.makeEmpty();
  for (const { type, o } of repere.cibles) {
    if (!o.parent) continue;
    if (type === 'vase') {
      const { hauteur: h, rayonMax: R } = o.userData;
      const p = o.getWorldPosition(new THREE.Vector3());
      boiteTmp.min.set(p.x - R, p.y, p.z - R);
      boiteTmp.max.set(p.x + R, p.y + h, p.z + R);
    } else {
      boiteTmp.setFromObject(o);
      if (type === 'plante') boiteTmp.min.y = boiteTmp.max.y - (boiteTmp.max.y - boiteTmp.min.y) * 0.45;
    }
    boiteRepere.union(boiteTmp);
  }
  if (boiteRepere.isEmpty()) return;
  const c = boiteRepere.getCenter(new THREE.Vector3());
  const taille = boiteRepere.getSize(new THREE.Vector3());
  const rayon = Math.max(0.1, Math.max(taille.x, taille.y) * 0.5 * 1.08);
  const age = t - repere.debut;
  const entree = MOUVEMENT_REDUIT ? 1 : Math.min(1, Math.max(0, (age - 0.35) / 0.5));
  const pouls = MOUVEMENT_REDUIT ? 1 : 1 + 0.03 * Math.sin(age * 2.2);
  anneauRepere.position.copy(c);
  anneauRepere.scale.setScalar(rayon * 2.3 * pouls);
  anneauRepere.material.opacity = 0.6 * entree;
  anneauRepere.visible = true;
}

function couleursPetalesSol() {
  return [new THREE.Color(r.couleurExterieur), new THREE.Color(r.couleurCoeur), new THREE.Color(r.couleurExterieur)];
}

// Libère un objet construit ; les géométries et matières partagées de la laine restent (elles servent à la suite).
function liberer(objet) {
  objet.traverse((o) => {
    if (o.geometry && !o.geometry.userData.partage) o.geometry.dispose();
    if (o.material && !o.material.userData.partage) {
      o.material.uniforms?.uMasque?.value.dispose();
      o.material.dispose();
    }
  });
}
function vider(objet) {
  liberer(objet);
  scene.remove(objet);
}

// Pose le vase sur la mousse et règle ses ombres douces (sphères) et son ombre de contact.
function poserVase() {
  const x = 0.04;
  const z = 0.02;
  const y = ilot.userData.hauteurDessus(x, z) - 0.006;
  if (sansVase) {
    // Pas encore de vase : la mousse est seule, sans ombres de vase ni de bouquet.
    piedVase.set(x, y, z);
    for (let i = 0; i < MAX_OMBRES; i++) U.uOmbres.value[i].set(0, -10, 0, 0);
    U.uContact.value.set(0, 0, 0, 0);
    return;
  }
  vase = construireVase(r, creerAleatoireLocal(r.graine * 31 + 5));
  vase.position.set(x, y, z);
  scene.add(vase);
  if (AVEC_BOUQUET) {
    bouquet = construireBouquet(r, creerAleatoireLocal(r.graine * 17 + 3), DECOR, vase, elements, undefined, laineDe(r.ligne));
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

// Ligne en laine : l'îlot devient l'îlot au crochet (dessus en rangs ronds, tranche en côtes, boudin au bord) et son
// décor de la mercerie ; le vase reçoit sa housse tricotée. Les versions peintes restent dans la scène, cachées (le
// bouquet et le cadrage se servent du vase ; l'ombre floue sous l'îlot reste). Refait après chaque reconstruction.
function habillerLaine() {
  const laine = laineDe(r.ligne);
  if (!laine) return;
  if (ilot && !ilot.userData.ilotLaine) {
    for (const o of ilot.children) if (o !== ilot.userData.ombre) o.visible = false;
    // Formes de Blender aux coordonnées du site : le dessus de l'îlot au crochet porte le vase à 0,03.
    const dy = piedVase.y - 0.03;
    for (const nom of ['ilot', 'mercerie']) {
      const o = laine.espece(nom, null, nom === 'mercerie' ? r.vaseMotifCouleur : undefined);
      o.position.y = dy;
      scene.add(o);
      habitsLaine.push(o);
    }
    ilot.userData.ilotLaine = true;
  }
  if (vase && !vase.userData.housseLaine) {
    const h = laine.espece(r.vase, r.vaseCorps, r.vaseMotifCouleur);
    if (h) {
      for (const o of vase.children) o.visible = false;
      const b = new THREE.Box3().setFromObject(h);
      const s = vase.userData.hauteur / (b.max.y - b.min.y);
      h.scale.setScalar(s);
      h.position.y = -b.min.y * s;
      vase.add(h);
      vase.userData.housseLaine = h;
    }
  }
}

export function reconstruire() {
  for (const o of habitsLaine.splice(0)) scene.remove(o);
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
    habillerLaine();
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
  habillerLaine();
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
  appliquerCadrage(w, h);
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

// Une gerbe d'étincelles vieillit ; elle quitte la scène quand elle a fini (renvoie alors null).
function vieillir(g, t) {
  if (!g) return null;
  const age = (t - g.debut) / g.duree;
  if (age >= 1) {
    scene.remove(g.points);
    g.points.geometry.dispose();
    g.points.material.dispose();
    return null;
  }
  g.points.material.uniforms.uAge.value = age;
  return g;
}

// Variante légère, « le moment » : la caméra fait un lent aller-retour autour du bouquet (départ et arrivée doux) et
// revient exactement à sa place ; le doigt ne la tourne pas pendant ce temps.
function majTour(maintenant) {
  if (!tour) return;
  const s = Math.min(1, (maintenant - tour.debut) / tour.duree);
  camera.position.copy(tour.de).applyAxisAngle(AXE_Y, tour.amplitude * Math.sin(Math.PI * s) ** 2).add(controles.target);
  if (s >= 1) {
    tour = null;
    controles.enabled = true;
  }
}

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
  if (scenePause) {
    if (toileMontree && sceneMontree) compterImages('toile');
    requestAnimationFrame(boucle);
    return;
  }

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

  majRepere(t);
  majGlisseCadrage(performance.now());
  majTour(performance.now());

  etincelles = vieillir(etincelles, t);
  scintilles = vieillir(scintilles, t);

  controles.update();
  renderer.render(scene, camera);

  compterImages();
  requestAnimationFrame(boucle);
}

function compterImages(quoi = null) {
  if (!AFFICHER_IPS) return;
  images++;
  const maintenant = performance.now();
  if (maintenant - tIps <= 500) return;
  const ips = Math.round((images * 1000) / (maintenant - tIps));
  ipsEl.textContent = `${ips} i/s · ${quoi || `${renderer.info.render.triangles.toLocaleString('fr-FR')} triangles`}`;
  images = 0;
  tIps = maintenant;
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

// Variante légère, « le moment » : quelques étincelles montent de la fleur qu'on vient de poser (éléments `els`,
// sans le feuillage ajouté avec eux), à sa couleur, avec de l'or et de la crème.
function scintiller(els) {
  const boite = bouquet?.userData.boiteDe?.(els);
  if (!boite || boite.isEmpty()) return;
  const c = boite.getCenter(new THREE.Vector3());
  const taille = boite.getSize(new THREE.Vector3());
  const rayon = Math.max(0.08, Math.max(taille.x, taille.y) * 0.5);
  const n = 18;
  const rng = creerAleatoireLocal(Math.floor(U.uTemps.value * 1000) + 11);
  const pos = new Float32Array(n * 3);
  const vit = new Float32Array(n * 3);
  const gr = new Float32Array(n);
  const tei = new Float32Array(n * 3);
  const teintes = [...els.filter((e) => e.couleur).map((e) => e.couleur), '#F2B33D', '#FFD36B', '#E0A030', '#FFF1C4'].map((h) => new THREE.Color(h));
  for (let k = 0; k < n; k++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * rayon;
    pos.set([c.x + Math.cos(a) * d, c.y + rng.entre(-0.4, 0.6) * rayon, c.z + Math.sin(a) * d * 0.6 + 0.05], k * 3);
    vit.set([Math.cos(a) * rng.entre(0.05, 0.35), rng.entre(0.7, 1.3), Math.sin(a) * rng.entre(0.02, 0.15)], k * 3);
    gr[k] = rng();
    const t = rng.choix(teintes);
    tei.set([t.r, t.g, t.b], k * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aVit', new THREE.BufferAttribute(vit, 3));
  g.setAttribute('aGraine', new THREE.BufferAttribute(gr, 1));
  g.setAttribute('aTeinte', new THREE.BufferAttribute(tei, 3));
  const m = materiauEtincelles();
  m.uniforms.uTaille.value = 240; // plus grosses que la gerbe de fin de ligne : elles doivent se voir sur le fond crème
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  if (scintilles) vieillir({ ...scintilles, duree: 0 }, U.uTemps.value);
  scene.add(points);
  scintilles = { points, debut: U.uTemps.value, duree: 1.9 };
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

// ---------- Pour l'application (cabinet et tiroir du jour) ----------

function appliquerCadrage(w, h) {
  camera.zoom = cadrage.zoom;
  if (cadrage.decal || cadrage.decalX) camera.setViewOffset(w, h, cadrage.decalX * w, cadrage.decal * h, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}

// Établi : où tombent le vase et son bouquet à l'écran (px CSS du conteneur) avec un zoom donné et sans décalage,
// dans leur pose finale (vase posé, éléments arrivés, sans balancement) : { haut, bas, axe }. Sans vase, le point de
// la mousse où il se posera.
const coinBoite = new THREE.Vector3();
function boiteComposition(zoom) {
  const w = conteneur.clientWidth;
  const h = conteneur.clientHeight;
  const cam = camera.clone();
  cam.zoom = zoom;
  cam.clearViewOffset();
  cam.updateProjectionMatrix();
  if (!vase) {
    coinBoite.copy(piedVase).project(cam);
    const y = ((1 - coinBoite.y) / 2) * h;
    return { haut: y, bas: y, axe: ((coinBoite.x + 1) / 2) * w };
  }
  const yVase = vase.position.y;
  vase.position.y = piedVase.y;
  const sauveB = bouquet && { rx: bouquet.rotation.x, rz: bouquet.rotation.z, s: bouquet.scale.x };
  if (bouquet) {
    bouquet.rotation.set(0, 0, 0);
    bouquet.scale.setScalar(1);
  }
  const mesurer = () => {
    let haut = Infinity;
    let bas = -Infinity;
    let gauche = Infinity;
    let droite = -Infinity;
    for (const objet of [vase, bouquet]) {
      if (!objet) continue;
      objet.updateMatrixWorld(true);
      objet.traverse((o) => {
        if (!o.isMesh || !o.visible || o === vase.userData.ombreSol) return;
        let bb = o.geometry.boundingBox;
        if (o.isInstancedMesh) {
          if (!o.boundingBox) o.computeBoundingBox();
          bb = o.boundingBox;
        } else if (!bb) {
          o.geometry.computeBoundingBox();
          bb = o.geometry.boundingBox;
        }
        for (let i = 0; i < 8; i++) {
          coinBoite.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(o.matrixWorld).project(cam);
          const y = ((1 - coinBoite.y) / 2) * h;
          haut = Math.min(haut, y);
          bas = Math.max(bas, y);
          const x = ((coinBoite.x + 1) / 2) * w;
          gauche = Math.min(gauche, x);
          droite = Math.max(droite, x);
        }
      });
    }
    return { haut, bas, gauche, droite };
  };
  const boite = bouquet?.userData.poseFinale ? bouquet.userData.poseFinale(mesurer) : mesurer();
  vase.position.y = yVase;
  if (bouquet) {
    bouquet.rotation.set(sauveB.rx, 0, sauveB.rz);
    bouquet.scale.setScalar(sauveB.s);
  }
  vase.updateMatrixWorld(true);
  coinBoite.copy(piedVase).project(cam);
  boite.axe = ((coinBoite.x + 1) / 2) * w;
  return boite;
}

// Fait glisser la vue vers son centrage (0,6 s, départ et arrivée doux).
function majGlisseCadrage(maintenant) {
  if (!glisseCadrage) return;
  const g = glisseCadrage;
  const s = Math.min(1, (maintenant - g.debut) / 600);
  const k = s * s * (3 - 2 * s);
  cadrage.decal = g.de.decal + (g.vers.decal - g.de.decal) * k;
  cadrage.decalX = g.de.decalX + (g.vers.decalX - g.de.decalX) * k;
  cadrage.zoom = g.de.zoom + (g.vers.zoom - g.de.zoom) * k;
  if (s >= 1) glisseCadrage = null;
  appliquerCadrage(conteneur.clientWidth, conteneur.clientHeight);
}

// Les objets construits à part pour un aperçu n'ont pas les réglages qu'appliquerReglages() donne à la scène :
// couleurs du vase (sinon celles de la potiche de la ligne I, valeurs par défaut du matériau) et forme des pétales.
function reglerObjets(rr, v, mats = []) {
  if (v) {
    const u = v.userData.materiau.uniforms;
    u.uCorps.value.set(rr.vaseCorps);
    u.uMotifC.value.set(rr.vaseMotifCouleur);
    u.uAccent.value.set(rr.vaseAccent);
    u.uRebond.value.set(DECOR.mousse);
    u.uVernis.value = rr.vaseVernis;
  }
  for (const m of mats) {
    m.uniforms.uLongueur.value = rr.longueurPetale;
    m.uniforms.uLargeur.value = rr.largeurPetale;
    m.uniforms.uCourbure.value = rr.courbure;
    m.uniforms.uIncurvation.value = rr.incurvation;
    m.uniforms.uPointe.value.set(rr.couleurPointe);
    m.uniforms.uProfondeur.value = rr.profondeurBase;
    m.uniforms.uBoule.value = rr.modeleBoule;
  }
}

// Rend un objet seul (fond transparent) dans une petite image : mini-aperçu d'une option (mis en cache).
// ligne : celle de la scène par défaut (le tiroir) ; l'accueil « maison » la précise pour les fenêtres des autres lignes.
const cacheApercus = new Map();
function apercu(espece, hexCouleur, role, ligne = r.ligne) {
  const cle = `${ligne}|${role}|${espece}|${hexCouleur}`;
  if (cacheApercus.has(cle)) return cacheApercus.get(cle);
  const T = 192;
  const sc = new THREE.Scene();
  const rr = { ...r, ligne };
  let objet;
  let centre;
  let rayon;
  const laine = laineDe(ligne);
  const enLaineIci = laine && (objet = laine.objetApercu(espece, role === 'vase' ? couleursVase(ligne, espece).vaseCorps : hexCouleur, role));
  if (enLaineIci) {
    // Ligne en laine : la forme de laine seule, sous la lumière de l'atelier.
    sc.add(objet);
    laine.eclairerApercu(sc, U.uLumDir.value);
    objet.updateMatrixWorld(true);
    const boite = new THREE.Box3().setFromObject(objet);
    centre = boite.getCenter(new THREE.Vector3());
    const t = boite.getSize(new THREE.Vector3());
    rayon = Math.max(t.x, t.y, t.z) * (role === 'vedette' ? 0.6 : 0.56);
  } else if (role !== 'vase' && !ESPECES[espece]) {
    // Espèce sans modèle peint (la laine n'a pas pu être chargée) : pas d'image plutôt qu'une erreur.
    cacheApercus.set(cle, '');
    return '';
  } else if (role === 'vase') {
    Object.assign(rr, { vase: espece, vaseMotif: SILHOUETTES[espece].motif }, couleursVase(ligne, espece));
    objet = construireVase(rr, creerAleatoireLocal(5));
    reglerObjets(rr, objet);
    sc.add(objet);
    objet.updateMatrixWorld(true);
    centre = new THREE.Vector3(0, rr.vaseHauteur * 0.5, 0);
    rayon = rr.vaseHauteur * 0.62;
  } else {
    if (espece === 'dahlia' && hexCouleur) Object.assign(rr, { couleurExterieur: hexCouleur, couleurCoeur: teinteProche(hexCouleur, 1.25, 0.8), couleurPointe: teinteProche(hexCouleur, 1.3, 0.55) });
    objet = ESPECES[espece].construire(rr, creerAleatoireLocal(r.graine), DECOR, { couleur: hexCouleur, detail: 0.65 });
    sc.add(objet);
    objet.updateMatrixWorld(true);
    if (role === 'vedette') {
      // On cadre la tête : son centre et son rayon (la forme des pétales est calculée dans le shader).
      const tete = objet.userData.tete || objet;
      centre = tete.getWorldPosition(new THREE.Vector3());
      rayon = (objet.userData.ombres?.[0]?.rayon ?? rr.tailleTete * 0.92) * 1.32;
    } else {
      const boite = new THREE.Box3().setFromObject(objet);
      centre = boite.getCenter(new THREE.Vector3());
      const t = boite.getSize(new THREE.Vector3());
      rayon = Math.max(t.x, t.y, t.z) * 0.56;
    }
  }
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  const el = THREE.MathUtils.degToRad(19);
  const az = THREE.MathUtils.degToRad(-8);
  const d = (rayon / Math.tan(THREE.MathUtils.degToRad(15))) * 1.12;
  cam.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(centre);
  cam.lookAt(centre);
  // Sans ombres portées des sphères de la scène principale ni ombre de contact.
  const sauve = U.uOmbres.value.map((v) => v.clone());
  U.uOmbres.value.forEach((v) => v.set(0, -10, 0, 0));
  const rt = new THREE.WebGLRenderTarget(T, T, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(sc, cam);
  renderer.setRenderTarget(null);
  const tampon = new Uint8Array(T * T * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, T, T, tampon);
  U.uOmbres.value.forEach((v, i) => v.copy(sauve[i]));
  const toile = document.createElement('canvas');
  toile.width = T;
  toile.height = T;
  const g = toile.getContext('2d');
  const img = g.createImageData(T, T);
  for (let y = 0; y < T; y++) img.data.set(tampon.subarray((T - 1 - y) * T * 4, (T - y) * T * 4), y * T * 4);
  g.putImageData(img, 0, 0);
  const url = toile.toDataURL('image/png');
  rt.dispose();
  liberer(sc);
  cacheApercus.set(cle, url);
  return url;
}

// Vase et bouquet complets d'une ligne, seuls sur fond transparent, dans une image en portrait (vitrine de la maison).
// Mise en cache par composition ; la scène principale n'est pas touchée (objets construits à part, puis libérés).
const cacheBouquets = new Map();
// ancre 'pied' (petite vitrine de l'établi) : l'axe du vase au milieu de l'image et son pied sur le bord du bas, pour
// qu'il soit centré dans sa case et posé sur l'étagère même si le bouquet penche d'un côté.
function apercuBouquet(ligne, nomVase, els = [], L = 200, H = 320, ancre = null) {
  const cle = JSON.stringify([ligne, nomVase, els, L, H, ancre]);
  if (cacheBouquets.has(cle)) return cacheBouquets.get(cle);
  const d = DAHLIA[ligne];
  const rr = { ...r, ligne, vase: nomVase, vaseMotif: SILHOUETTES[nomVase].motif, ...couleursVase(ligne, nomVase), couleurExterieur: d.exterieur, couleurCoeur: d.coeur, couleurPointe: d.pointe };
  const sc = new THREE.Scene();
  const v = construireVase(rr, creerAleatoireLocal(r.graine * 31 + 5));
  sc.add(v);
  const laine = laineDe(ligne);
  const b = construireBouquet(rr, creerAleatoireLocal(r.graine * 17 + 3), DECOR, v, els, undefined, laine);
  b.position.set(0, v.userData.hauteur, 0);
  sc.add(b);
  reglerObjets(rr, v, b.userData.materiauxPetales);
  if (laine) {
    // Ligne en laine : la housse sur le vase, la lumière de l'atelier.
    const h = laine.espece(nomVase, rr.vaseCorps, rr.vaseMotifCouleur);
    for (const o of v.children) o.visible = false;
    const bh = new THREE.Box3().setFromObject(h);
    const s = v.userData.hauteur / (bh.max.y - bh.min.y);
    h.scale.setScalar(s);
    h.position.y = -bh.min.y * s;
    v.add(h);
    laine.eclairerApercu(sc, U.uLumDir.value);
  }
  sc.updateMatrixWorld(true);
  const boite = new THREE.Box3().setFromObject(sc);
  const centre = boite.getCenter(new THREE.Vector3());
  const t = boite.getSize(new THREE.Vector3());
  if (ancre === 'pied') {
    // Même échelle pour toutes les cases : cadre d'un bouquet complet (2,7 de haut, 1,9 de large, mesurés sur les
    // 4 vases du 24), symétrique autour de l'axe du vase (x = 0). Un vase seul y paraît donc à sa vraie taille à côté
    // d'un bouquet complet ; seul un bouquet plus grand que la référence rétrécit pour tenir dans l'image.
    t.set(Math.max(1.9, 2 * Math.max(-boite.min.x, boite.max.x)), Math.max(2.7, t.y), 0.6);
    centre.set(0, boite.min.y + t.y / 2, 0);
  }
  const aspect = L / H;
  const cam = new THREE.PerspectiveCamera(26, aspect, 0.05, 60);
  const tv = Math.tan(THREE.MathUtils.degToRad(13));
  const dist = Math.max(t.y / 2 / tv, t.x / 2 / (tv * aspect)) * (ancre === 'pied' ? 1.02 : 1.06) + t.z / 2;
  const el = THREE.MathUtils.degToRad(8);
  cam.position.set(0, Math.sin(el), Math.cos(el)).multiplyScalar(dist).add(centre);
  cam.lookAt(centre);
  const sauve = U.uOmbres.value.map((o) => o.clone());
  const contact = U.uContact.value.clone();
  U.uOmbres.value.forEach((o) => o.set(0, -10, 0, 0));
  U.uContact.value.set(0, 0, 0, 0);
  const rt = new THREE.WebGLRenderTarget(L, H, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(sc, cam);
  renderer.setRenderTarget(null);
  const tampon = new Uint8Array(L * H * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, L, H, tampon);
  U.uOmbres.value.forEach((o, i) => o.copy(sauve[i]));
  U.uContact.value.copy(contact);
  const toile = document.createElement('canvas');
  toile.width = L;
  toile.height = H;
  const g = toile.getContext('2d');
  const img = g.createImageData(L, H);
  for (let y = 0; y < H; y++) img.data.set(tampon.subarray((H - 1 - y) * L * 4, (H - y) * L * 4), y * L * 4);
  let bas = 0;
  if (ancre === 'pied') {
    // Le pied du vase descend sur le bord du bas : on mesure la marge vide sous le dernier pixel opaque.
    let y = H - 1;
    const opaque = (yy) => { for (let x = 0; x < L; x++) if (img.data[(yy * L + x) * 4 + 3] > 24) return true; return false; };
    while (y > 0 && !opaque(y)) y--;
    bas = H - 1 - y;
  }
  g.putImageData(img, 0, bas);
  const url = toile.toDataURL('image/png');
  rt.dispose();
  liberer(sc);
  cacheBouquets.set(cle, url);
  return url;
}

const api = {
  afficherScene(visible) {
    sceneMontree = visible;
    majVisibilite();
  },
  // mode : 'tiroir' | 'ligne' | rien (plein écran) | { zoom, decal } (cadrage sur mesure, l'établi).
  cadrer(mode) {
    // Ancien tiroir : la toile tient au-dessus du panneau.
    if (toileMontree) chevalet.placer({ haut: 70, bas: window.innerHeight * (mode === 'tiroir' ? 0.52 : 0.84) });
    const modes = { tiroir: { zoom: 0.72, decal: 0.16 }, ligne: { zoom: 0.9, decal: 0.05 } };
    glisseCadrage = null;
    Object.assign(cadrage, { decalX: 0 }, typeof mode === 'object' && mode ? mode : modes[mode] || { zoom: 1, decal: 0 });
    appliquerCadrage(conteneur.clientWidth, conteneur.clientHeight);
  },
  // Établi : centre le vase et son bouquet (pose finale) entre haut et bas (px de la fenêtre), l'axe du vase au milieu
  // de la largeur (ou entre gauche et droite : la photo du carnet). hauteurMin (px) : une composition plus petite compte comme si elle montait jusque-là depuis le pied
  // du vase (le vase seul reste près de la table et le bouquet grandit vers le milieu ; sans vase, la mousse se place
  // comme sous un vase). doux : la vue glisse (0,6 s).
  // remplir (carnet) : le zoom est calculé pour qu'un bouquet complet (hauteurMonde, du pied du vase au sommet) occupe
  // cette part de la hauteur de la zone, quelle que soit la forme de l'écran ; zoom est alors ignoré.
  // Le bouquet complet fait aussi largeurMonde de large (axe du vase au milieu) : il doit tenir dans la largeur de la zone.
  // ajuster (variante légère, « Voir le bouquet en grand ») : ensuite, le zoom grandit pour que la composition telle qu'elle
  // est occupe cette part de la zone (hauteur et largeur), au plus plafondAjuster fois.
  centrer({ haut, bas, gauche = null, droite = null, zoom, hauteurMin = 0, doux = false, remplir = 0, hauteurMonde = 2.7, largeurMonde = 2.0, ajuster = 0, plafondAjuster = 2.2 }) {
    if (toileMontree) {
      // Atelier du peintre : la toile entière dans la zone libre (dans la photo du carnet, sans marge).
      // En grand (ajuster), elle va d'un bord à l'autre de l'écran.
      chevalet.placer({ haut, bas, doux, ...(gauche === null ? {} : { gauche, droite }), ...((gauche !== null || ajuster) && { marge: 0 }) });
      return;
    }
    const w = conteneur.clientWidth;
    const h = conteneur.clientHeight;
    const rc = conteneur.getBoundingClientRect();
    const cx = gauche === null ? w / 2 : (gauche + droite) / 2 - rc.left;
    if (remplir) {
      const cam = camera.clone();
      cam.zoom = 1;
      cam.clearViewOffset();
      cam.updateProjectionMatrix();
      const y0 = coinBoite.copy(piedVase).project(cam).y;
      const y1 = coinBoite.set(piedVase.x, piedVase.y + hauteurMonde, piedVase.z).project(cam).y;
      const xa = coinBoite.set(piedVase.x - largeurMonde / 2, piedVase.y + hauteurMonde / 2, piedVase.z).project(cam).x;
      const xb = coinBoite.set(piedVase.x + largeurMonde / 2, piedVase.y + hauteurMonde / 2, piedVase.z).project(cam).x;
      const largeurZone = gauche === null ? w : droite - gauche;
      const z = Math.min((remplir * (bas - haut)) / (((y1 - y0) / 2) * h), (remplir * largeurZone) / (((xb - xa) / 2) * w));
      // Avec zoom ET remplir (variante légère) : le zoom demandé, plafonné pour qu'un bouquet complet tienne.
      zoom = zoom ? Math.min(zoom, z) : z;
    }
    if (ajuster && vase) {
      const b0 = boiteComposition(zoom);
      const largeurZone = gauche === null ? w : droite - gauche;
      const k = Math.min((ajuster * (bas - haut)) / Math.max(1, b0.bas - b0.haut), (ajuster * largeurZone) / Math.max(1, 2 * Math.max(b0.axe - b0.gauche, b0.droite - b0.axe)), plafondAjuster);
      if (k > 1) zoom *= k;
    }
    const boite = boiteComposition(zoom);
    const sommet = Math.min(boite.haut, boite.bas - hauteurMin);
    const vers = { decal: ((sommet + boite.bas) / 2 - ((haut + bas) / 2 - rc.top)) / h, decalX: (boite.axe - cx) / w, zoom };
    // Zoom et décalages glissent ensemble (linéaires dans le même temps : chaque point va droit vers sa place).
    const bouge = Math.abs(vers.decal - cadrage.decal) * h > 1 || Math.abs(vers.decalX - cadrage.decalX) * w > 1 || Math.abs(zoom / cadrage.zoom - 1) > 0.005;
    if (doux && !MOUVEMENT_REDUIT && bouge) {
      glisseCadrage = { de: { decal: cadrage.decal, decalX: cadrage.decalX, zoom: cadrage.zoom }, vers, debut: performance.now() };
      return;
    }
    glisseCadrage = null;
    Object.assign(cadrage, vers);
    appliquerCadrage(w, h);
  },
  // Pose la composition d'une ligne : vase (ou mousse seule), éléments déjà là, éléments nouveaux qui se posent.
  // repere (établi) : anneau doux autour des éléments nouveaux (ou du vase s'il est nouveau) ; sinon aucun.
  // pose : { nouveaux, vase } ce qui vient d'être posé (atelier du peintre : la nouvelle fleur se peint sous les yeux).
  composer(composition) {
    const { ligne, vase: nom, elements: base, nouveaux = [], animerVase = false, repere: avecRepere = false, repereFixe = [], repereVase = false, pose = null } = composition;
    derniere = { ...composition, pose: null };
    if (enToile(ligne)) {
      // La toile (repeinte après chaque geste) ; si le peintre échoue, la scène 3D en laine la remplace.
      r.ligne = ligne;
      repere = null;
      toileMontree = true;
      majVisibilite();
      const neufs = [...nouveaux, ...repereFixe];
      chevalet.montrer({ ligne, vase: nom, elements: [...base, ...neufs], nouveaux: pose ? pose.nouveaux : neufs, vaseNouveau: pose ? pose.vase : repereVase }, {
        pose: Boolean(pose),
        siEchec: () => {
          chevalet.afficher(false);
          chevalet = null;
          api.composer({ ...composition, pose: null });
        },
      });
      return;
    }
    if (toileMontree) {
      toileMontree = false;
      majVisibilite();
    }
    r.ligne = ligne;
    const d = DAHLIA[ligne];
    Object.assign(r, { couleurExterieur: d.exterieur, couleurCoeur: d.coeur, couleurPointe: d.pointe });
    if (nom) {
      r.vase = nom;
      r.vaseMotif = SILHOUETTES[nom].motif;
      Object.assign(r, couleursVase(ligne, nom));
      sansVase = false;
    } else {
      sansVase = true;
    }
    elements = [...base];
    reconstruire();
    if (animerVase && vase) {
      apparitionVase = { debut: null };
      vase.position.y = piedVase.y + 0.7;
    }
    const poses = nouveaux.map((el, i) => [el, bouquet?.userData.ajouter(el, true, i * 0.12)]);
    elements.push(...nouveaux);
    // Éléments essayés sans animation de pose (mouvement réduit) : posés directement, repérés quand même.
    const fixes = repereFixe.map((el) => [el, bouquet?.userData.ajouter(el, false)]);
    elements.push(...repereFixe);
    repere = null;
    if (avecRepere) {
      const cibles = [];
      for (const [el, e] of [...poses, ...fixes]) {
        if (!e || el.espece === 'remplissage') continue; // le feuillage ajouté avec le choix n'est pas repéré
        cibles.push(e.vedette ? { type: 'tete', o: e.vedette.tete } : { type: 'plante', o: e.groupe });
      }
      if (!cibles.length && vase && repereVase) cibles.push({ type: 'vase', o: vase });
      if (cibles.length) repere = { cibles, debut: null };
    }
  },
  apercu,
  // Petite image d'un bouquet. Ligne du peintre : sa toile en miniature (une promesse, le temps qu'elle soit peinte).
  apercuBouquet(ligne, vase, els = [], L = 200, H = 320, ancre = null) {
    if (!enToile(ligne)) return apercuBouquet(ligne, vase, els, L, H, ancre);
    return chevalet.miniature({ ligne, vase, elements: els }, L, H, { nuit: ancre !== 'pied' }).then((url) => url || apercuBouquet(ligne, vase, els, L, H, ancre));
  },
  peinte: enToile, // la ligne est-elle montrée en toile ?
  // La toile seule, en petit (le chevalet de la vitrine de la maison) ; null si la ligne n'est pas peinte.
  tableau: (ligne, vase, els, L) => (enToile(ligne) ? chevalet.tableau({ ligne, vase, elements: els }, L) : null),
  // Le geste du peintre en cours (une promesse, tenue quand la fleur est peinte ou qu'un toucher l'a terminé) ; sinon null.
  geste: () => (toileMontree ? chevalet?.geste || null : null),
  celebrer: () => vase && !toileMontree && celebrer(),
  // Variante légère, « le moment » après la pose : lent aller-retour de la caméra (amplitude en radians de chaque côté,
  // durée en ms) et étincelles sur les éléments posés. Rien en mode calme.
  tourner({ amplitude = Math.PI / 4, duree = 3000 } = {}) {
    if (MOUVEMENT_REDUIT || toileMontree) return;
    if (tour) camera.position.copy(tour.de).add(controles.target);
    tour = { de: camera.position.clone().sub(controles.target), debut: performance.now(), duree, amplitude };
    controles.enabled = false;
  },
  etinceler: (els) => !MOUVEMENT_REDUIT && !toileMontree && scintiller(els),
  // La laine chargée (ou abandonnée) : l'application l'attend avant d'afficher une ligne en laine.
  preparerPeintre: () => laineChargee.then(() => chevalet?.preparer()),
  attendreLaine: () => Promise.race([laineChargee, new Promise((ok) => setTimeout(ok, 10000))]),
  // Vue en grand (établi léger, vue seule du carnet) : les fleurs rondes de la laine passent en version lissée.
  vueRapprochee: (oui) => { if (laineDe(r.ligne) && !toileMontree) atelier.laine.lisser(bouquet, oui); },
};

if (MODE_APP) import('./app.js').then((m) => m.demarrerApp(api));

if (DEBUG) {
  import('./debug.js').then((m) => m.ouvrirPanneau(r, { reconstruire, appliquerReglages, reconstruireVase, choisirVase, allerA, fleur: FLEUR }));
}

// Ateliers : charge la laine (formes, textures, lumière) dès le démarrage ; si la scène montre déjà la ligne II, elle
// est refaite en laine. En cas d'échec, la ligne II reste peinte (les espèces sans modèle peint sont remplacées par une
// espèce de même silhouette, js/bouquet.js).
let laineChargee = Promise.resolve(null);
if (AVEC_LAINE && !AVEC_FLEUR) {
  laineChargee = Promise.all([import('./laine.js').then((m) => m.chargerLaine(renderer)), MODE_APP ? import('./chevalet.js') : null])
    .then(([l, peinture]) => {
      atelier.laine = l;
      if (peinture) chevalet = peinture.creerChevalet({ renderer, laine: () => atelier.laine, reglages: r, calme: MOUVEMENT_REDUIT, debug: AFFICHER_IPS });
      l.eclairer(scene, U.uLumDir.value);
      for (const cle of [...cacheApercus.keys()]) if (enLaine(cle.split('|')[0])) cacheApercus.delete(cle);
      for (const cle of [...cacheBouquets.keys()]) if (enLaine(JSON.parse(cle)[0])) cacheBouquets.delete(cle);
      if (enToile(r.ligne) && derniere) api.composer(derniere);
      else if (enLaine(r.ligne)) reconstruire();
      window.__laine = l; // pour les essais (captures)
      return l;
    })
    .catch((e) => {
      console.warn('ateliers : la laine n’a pas pu être chargée', e);
      return null;
    });
}

// Pour les captures et l'exploration à la main.
window.__scene = { r, reconstruire, reconstruireVase, choisirVase, appliquerReglages, renderer, camera, controles, scene, choisirOption, celebrer, recommencer, jour: () => jourCourant,
  bouquet: () => bouquet,
  // Part de la hauteur de l'écran occupée par le vase et son bouquet (pose finale), pour comparer les mises en page.
  hauteurBouquet: () => {
    const b = boiteComposition(cadrage.zoom);
    return (b.bas - b.haut) / conteneur.clientHeight;
  } };
