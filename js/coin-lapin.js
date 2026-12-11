// Le coin du lapin : un vrai coin de l'arrière-boutique du fleuriste (deux murs crème et vert sauge à angle droit,
// plancher miel), vu de trois quarts en plongée : son panier sur un tapis vert sapin, des seaux de fleurs, du houx, une
// étagère, une suspension, la petite image du bouquet en cours encadrée, la guirlande et une fenêtre sur la nuit.
// Le décor vient de Blender (assets/coin/coin.glb), la lumière déjà dans ses textures (ombres douces, lumière qui rebondit,
// lampe chaude, clair de lune) ; tant qu'il n'est pas chargé, ou s'il ne peut pas l'être, un décor procédural le remplace.
// Restent dynamiques : le lapin (lumières et environnement du banc d'essai, plus la lampe et la lune), le coussin de la
// semaine, l'image du bouquet, la fleur offerte. On y arrive en touchant le lapin sur l'accueil ; le bouton Maison
// ramène à l'accueil.
// Bonus seulement (aucun besoin, rien qui baisse si on ne vient pas, aucun reproche) : caresse, binky, fleur offerte. La
// confiance (js/confiance.js) est une jauge cachée, dans cet esprit : elle ne fait que monter, aucun chiffre n'est
// affiché, et chaque palier est fêté après une caresse (un cœur, un petit geste de plaisir), puis débloque un comportement.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { construireLapin, VARIANTES_LAPIN, decoder } from './maison.js';
import { NOM } from './confiance.js';
import { creerLapin, tenuesDuJour } from './lapin.js';

const C = {
  creme: '#E9E2D3', cremeOmbre: '#DCD3C1', sauge: '#B9C4AE', saugeClair: '#C3CDB8', saugeFonce: '#9DAA91', moulure: '#F1ECE1',
  miel: '#C89B6A', mielClair: '#D2A676', mielFonce: '#BB8E5E', joint: '#9E774C',
  tapis: '#2F5A46', tapisBord: '#467A61', tapisFrange: '#E9E2D3',
  osier: '#C9A46E', osierFonce: '#A9824F',
  zinc: '#AEB8BC', zincFonce: '#8A969C',
  terre: '#C46A43', terreClair: '#D98458', terreSombre: '#6B4A35', feuille: '#6E8F5A', feuilleFonce: '#4F6B3A',
  bois: '#A47B4E', boisFonce: '#7A5838', laiton: '#B89255',
  houx: '#2C5536', houxClair: '#3D6E45', baie: '#C21F26', tige: '#5A4632',
  gamelle: '#F2E6D2', gamelleBord: '#3F6E8C', granule: '#8A5A32',
  nuit: '#22305E', nuitClaire: '#2E3F74', neige: '#F4F1EC', lune: '#F3EBD0', ampoule: '#FFD98C', fil: '#3A2A1E',
  cadre: '#8A6440', passe: '#F6F1E6', abatJour: '#EADCC0',
};
// Les rubans de l'étagère.
const RUBANS = ['#C8322B', '#D9A441', '#4F7A55'];
// Coussin selon la semaine : crème uni, tricot lilas, crème taché de peinture, rayé rouge et blanc.
const COUSSINS = { 1: 'uni', 2: 'tricot', 3: 'peinture', 4: 'raye' };
// Fleurs des seaux : des espèces du site (petites images rendues par la scène principale), couleurs de la ligne I.
const SEAUX = [
  { x: -0.6, z: -0.2, r: 0.085, h: 0.2, fleurs: [['eremurus', '#F6EFE6', -0.03, 0.42], ['eremurus', '#E7A9B8', 0.035, 0.36], ['anemone', '#B9A3D6', 0.0, 0.3]] },
  { x: -0.2, z: -0.6, r: 0.075, h: 0.18, fleurs: [['scabieuse', '#B9A3D6', -0.03, 0.3], ['craspedia', '#E8B04B', 0.03, 0.3], ['gomphrena', '#E7A9B8', 0.0, 0.26]] },
];
const K = -0.72; // le coin : le mur gauche est le plan x = K, le mur droit le plan z = K
const HAUT = 2.0; // hauteur des murs
const LONG = 2.6; // longueur des murs et du plancher
const LAMBRIS = 0.36; // hauteur du lambris vert sauge
const PLACE_LAPIN = { x: 0.02, z: 0.0, e: 2.5 }; // sur le coussin
// Caméra : de trois quarts (dans l'axe du coin), en plongée de 18° (le point de vue de la cuisson du décor) ; le lapin de
// trois quarts vers nous.
const AZIMUT = Math.PI / 4;
const PLONGEE = THREE.MathUtils.degToRad(18);
const RY_LAPIN = AZIMUT - 0.42;
const LARGEUR_LAPIN = 0.31; // largeur du lapin vu de trois quarts (vraie grandeur), pour qu'il occupe 45 % de la largeur
const PART_LARGEUR = 0.45;
const HAUTEUR_LAPIN = 0.64; // le lapin un peu sous le milieu de l'image (part de la hauteur depuis le haut)
// Fleur offerte : il la renifle au moins 1 s (un clip plus court recommence), puis elle monte vers sa couronne.
const RENIFLE_MIN = 1.0;
const TAILLE_FLEUR = 0.15; // taille de la petite fleur offerte, en vraie grandeur
const DUREE_VERS_COURONNE = 0.5; // la fleur quitte sa bouche et monte vers sa couronne
const COEUR = { montee: 0.15, duree: 1.2, taille: 0.07, calme: 1 }; // le cœur d'une fête : monte de 15 cm en 1,2 s
// Son nom (NOM de js/confiance.js, encodé) est peint sur une plaque accrochée devant le panier : la toucher ouvre le carnet.
const PLAQUE = { l: 0.13, h: 0.046, e: 0.008, rayon: 0.307, y: 0.094 }; // vraie grandeur ; haut sous le bord du panier
const COUCHES = 16; // couches de poils dans le coin (aucune sur l'accueil, où il est petit)
const COUCHES_PEINE = 12; // si le téléphone passe sous 30 images par seconde
// Ombre de contact du lapin (vraie grandeur) : taille assis, allongement couché, effet d'un saut (par mètre de hauteur).
// dyAssis : la tête au-dessus du bassin, assis au repos (vraie grandeur dans le coin).
const OMBRE = { longueur: 0.46, largeur: 0.4, allonge: 0.3, opacite: 0.35, sautEchelle: 4, sautPali: 6, dyAssis: 0.071 };

// ---------- Le décor cuit (Blender) ----------
// Deux maillages, « grand » (murs, lambris, plancher, tapis) et « objets » (panier garni, seaux, étagère, fenêtre, cadre,
// gamelle, suspension, guirlande, couronne, fleurs séchées), en matières sans éclairage (la lumière est dans les textures),
// aux coordonnées du coin ; des points vides donnent la place de l'image du bouquet et de la lampe.
// Préchargé par l'accueil quand il est au repos, pour être prêt quand on touche le lapin.
const URL_DECOR = new URL('../assets/coin/coin.glb', import.meta.url).href;
let decorPromesse = null;
let decorCharge = null;
// Rendu tonal « neutre » du coin gardé (la cuisson est faite pour lui), textures en sRGB, netteté du plancher au maximum
// du téléphone ; aucune lumière ni environnement sur ces maillages (matières sans éclairage).
function preparerDecor(gltf, renderer) {
  if (!renderer || gltf.userData.pret) return;
  gltf.userData.pret = true;
  const max = renderer.capabilities.getMaxAnisotropy();
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.material.isMeshBasicMaterial) o.material = new THREE.MeshBasicMaterial({ map: o.material.map, name: o.material.name });
    o.material.toneMapped = true;
    const t = o.material.map;
    if (t) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = max;
      t.needsUpdate = true;
      renderer.initTexture(t);
    }
  });
}
export function prechargerDecor(renderer = null) {
  decorPromesse ||= import('three/addons/loaders/GLTFLoader.js')
    .then(({ GLTFLoader }) => new GLTFLoader().loadAsync(URL_DECOR))
    .then((g) => { decorCharge = g; return g; })
    .catch((e) => { console.warn('coin : décor de Blender indisponible, le décor procédural reste', e); return null; });
  if (renderer) decorPromesse.then((g) => g && preparerDecor(g, renderer));
  return decorPromesse;
}

// Couleurs de sommet (une couleur par pièce, avec une petite variation pour le bois et l'osier).
function teinter(g, couleur, variation = null) {
  const c = new THREE.Color(couleur);
  const pos = g.attributes.position;
  const arr = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = variation ? variation(v) : c;
    arr.set([k.r, k.g, k.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
const place = (g, x, y, z, rx = 0, ry = 0, rz = 0, s = [1, 1, 1]) => {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(...s)));
  return g;
};
const nettoyer = (g) => {
  for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(n)) g.deleteAttribute(n);
  return g.index ? g.toNonIndexed() : g;
};
const fusion = (geos) => mergeGeometries(geos.map(nettoyer), false);
const semaineDe = (jour) => (jour <= 6 ? 1 : jour <= 12 ? 2 : jour <= 18 ? 3 : 4);

// Tissu du coussin (vu du dessus) : une petite toile peinte selon la semaine.
function toileCoussin(motif) {
  const T = 256;
  const c = document.createElement('canvas');
  c.width = c.height = T;
  const g = c.getContext('2d');
  const rng = (() => { let s = 11; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  if (motif === 'tricot') {
    // Tricot lilas : des rangs de mailles en V.
    g.fillStyle = '#B07CD8';
    g.fillRect(0, 0, T, T);
    for (let y = 0; y < T; y += 12) {
      for (let x = 0; x < T; x += 12) {
        g.fillStyle = (x / 12 + y / 12) % 2 ? '#BE8FE0' : '#A56FCD';
        g.beginPath();
        g.moveTo(x, y); g.lineTo(x + 6, y + 10); g.lineTo(x + 12, y); g.lineTo(x + 12, y + 3); g.lineTo(x + 6, y + 13); g.lineTo(x, y + 3);
        g.closePath();
        g.fill();
      }
    }
  } else if (motif === 'raye') {
    // Rayé rouge et blanc (rayures larges, comme un sucre d'orge).
    for (let x = 0; x < T; x += 32) {
      g.fillStyle = '#C8322B'; g.fillRect(x, 0, 16, T);
      g.fillStyle = '#F4EEE6'; g.fillRect(x + 16, 0, 16, T);
    }
  } else {
    // Crème uni (avec un grain très léger), taché de peinture en semaine 3.
    g.fillStyle = '#E6DBC6';
    g.fillRect(0, 0, T, T);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(150,130,100,0.08)';
      g.fillRect(rng() * T, rng() * T, 2, 2);
    }
    if (motif === 'peinture') {
      const couleurs = ['#E7A9B8', '#B9A3D6', '#F28C28', '#6E9B4F', '#3F6E8C', '#E8B04B'];
      for (let i = 0; i < 16; i++) {
        const x = 30 + rng() * (T - 60);
        const y = 30 + rng() * (T - 60);
        const r = 5 + rng() * 11;
        g.fillStyle = couleurs[i % couleurs.length];
        g.beginPath();
        g.ellipse(x, y, r, r * (0.6 + rng() * 0.5), rng() * 3, 0, Math.PI * 2);
        g.fill();
        for (let k = 0; k < 3; k++) {
          g.beginPath();
          g.arc(x + (rng() - 0.5) * r * 3.4, y + (rng() - 0.5) * r * 3.4, 1.5 + rng() * 2.5, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// apercu(espece, couleur, role, ligne) : petite image d'une fleur du site ; imageBouquet() : petite image du bouquet en
// cours (ou null) ; renderer : celui de l'accueil (pour l'environnement).
export function construireCoin({ jour = 0, calme = false, apercu = null, imageBouquet = null, renderer = null, tenues = null } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.creme);
  // Environnement du banc d'essai (une pièce claire, floutée) : les reflets des yeux, la douceur de la fourrure.
  if (renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.5;
    pmrem.dispose();
  }
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 30);
  // ---------- Ce qui reste dynamique avec les deux décors : le coussin de la semaine, l'image du bouquet ----------
  const RP = 0.27; // panier
  const basPanier = 0.008;
  const dessusCoussin = basPanier + 0.112;
  // Coussin : sa propre toile (le motif de la semaine), projetée du dessus.
  const gC = new THREE.SphereGeometry(1, 36, 14);
  place(gC, PLACE_LAPIN.x, basPanier + 0.07, PLACE_LAPIN.z, 0, 0, 0, [RP * 0.93, 0.05, RP * 0.88]);
  const pc = gC.attributes.position;
  const uv = gC.attributes.uv;
  for (let i = 0; i < pc.count; i++) uv.setXY(i, (pc.getX(i) - PLACE_LAPIN.x) / (RP * 2) + 0.5, (pc.getZ(i) - PLACE_LAPIN.z) / (RP * 2) + 0.5);
  const coussin = new THREE.Mesh(gC, new THREE.MeshStandardMaterial({ map: toileCoussin(COUSSINS[semaineDe(jour)]), roughness: 0.95, metalness: 0 }));
  scene.add(coussin);
  const FEN = { z: -0.26, y: 0.72, r: 0.13 };
  const CA = { z: -0.57, y: 0.74, l: 0.13, h: 0.19 };
  const LA = { x: -0.06, y: 0.93, z: -0.34 };
  const toileBouquet = new THREE.Mesh(new THREE.PlaneGeometry(CA.l * 0.86, CA.h * 0.86), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.9, metalness: 0, visible: false }));
  toileBouquet.position.set(K + 0.019, CA.y, CA.z);
  toileBouquet.rotation.y = Math.PI / 2;
  scene.add(toileBouquet);
  // L'image arrive tout de suite (une adresse) ou un peu plus tard (une promesse : un bouquet peint à rendre).
  Promise.resolve(imageBouquet?.()).then((urlBouquet) => {
    if (!urlBouquet) return;
    new THREE.TextureLoader().load(urlBouquet, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      toileBouquet.material.map = t;
      toileBouquet.material.visible = true;
      toileBouquet.material.needsUpdate = true;
    });
  }).catch((e) => console.warn('coin : image du bouquet impossible', e));

  // ---------- Le décor procédural : le secours tant que le décor cuit n'est pas là (ou s'il ne peut pas se charger) ----------
  function decorProcedural() {
    const groupe = new THREE.Group();
    groupe.name = 'decor-procedural';
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
    const geos = []; // décor éclairé (une seule matière)
    const lumineux = []; // ce qui brille par soi-même : ciel de nuit, lune, neige, ampoules (une seule matière)
    const rng = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const nuance = (hex, a = 0.05) => () => new THREE.Color(hex).offsetHSL(0, 0, (rng() - 0.5) * a);

    // ---------- Les deux murs : lambris vert sauge en bas (planches), crème au-dessus, une moulure entre les deux ----------
    geos.push(teinter(place(new THREE.BoxGeometry(0.04, HAUT - LAMBRIS, LONG), K - 0.02, LAMBRIS + (HAUT - LAMBRIS) / 2, K + LONG / 2), C.creme));
    geos.push(teinter(place(new THREE.BoxGeometry(LONG, HAUT - LAMBRIS, 0.04), K + LONG / 2, LAMBRIS + (HAUT - LAMBRIS) / 2, K - 0.02), C.cremeOmbre));
    geos.push(teinter(place(new THREE.BoxGeometry(0.02, LAMBRIS, LONG), K - 0.01, LAMBRIS / 2, K + LONG / 2), C.saugeFonce));
    geos.push(teinter(place(new THREE.BoxGeometry(LONG, LAMBRIS, 0.02), K + LONG / 2, LAMBRIS / 2, K - 0.01), C.saugeFonce));
    for (let i = 0; i < LONG / 0.1; i++) {
      const s = i % 2 ? C.sauge : C.saugeClair;
      geos.push(teinter(place(new THREE.BoxGeometry(0.014, LAMBRIS - 0.01, 0.094), K + 0.007, LAMBRIS / 2, K + 0.05 + i * 0.1), s));
      geos.push(teinter(place(new THREE.BoxGeometry(0.094, LAMBRIS - 0.01, 0.014), K + 0.05 + i * 0.1, LAMBRIS / 2, K + 0.007), s));
    }
    geos.push(teinter(place(new THREE.BoxGeometry(0.04, 0.028, LONG), K + 0.02, LAMBRIS + 0.012, K + LONG / 2), C.moulure));
    geos.push(teinter(place(new THREE.BoxGeometry(LONG, 0.028, 0.04), K + LONG / 2, LAMBRIS + 0.012, K + 0.02), C.moulure));
    // Plinthes.
    geos.push(teinter(place(new THREE.BoxGeometry(0.03, 0.05, LONG), K + 0.022, 0.025, K + LONG / 2), C.saugeFonce));
    geos.push(teinter(place(new THREE.BoxGeometry(LONG, 0.05, 0.03), K + LONG / 2, 0.025, K + 0.022), C.saugeFonce));

    // ---------- Plancher miel ----------
    for (let i = 0; i < LONG / 0.15; i++) {
      const z = K + 0.075 + i * 0.15;
      const ton = [C.miel, C.mielClair, C.mielFonce][i % 3];
      // Deux planches par rang, aboutées à des endroits différents.
      const coupe = 0.4 + ((i * 0.37) % 1) * 1.4;
      geos.push(teinter(place(new THREE.BoxGeometry(coupe - 0.003, 0.03, 0.146), K + coupe / 2, -0.015, z), ton, nuance(ton, 0.03)));
      geos.push(teinter(place(new THREE.BoxGeometry(LONG - coupe - 0.003, 0.03, 0.146), K + coupe + (LONG - coupe) / 2, -0.015, z), ton, nuance(ton, 0.03)));
    }
    geos.push(teinter(place(new THREE.BoxGeometry(LONG, 0.02, LONG), K + LONG / 2, -0.02, K + LONG / 2), C.joint));

    // ---------- Tapis vert sapin sous le panier ----------
    geos.push(teinter(place(new THREE.CylinderGeometry(0.47, 0.47, 0.008, 40), PLACE_LAPIN.x, 0.004, PLACE_LAPIN.z), C.tapis));
    geos.push(teinter(place(new THREE.RingGeometry(0.4, 0.43, 40), PLACE_LAPIN.x, 0.0085, PLACE_LAPIN.z, -Math.PI / 2), C.tapisBord));

    // ---------- Panier d'osier ----------
    for (let k = 0; k < 4; k++) {
      geos.push(teinter(place(new THREE.CylinderGeometry(RP + 0.005 * k, RP + 0.005 * (k - 1), 0.03, 28, 1, true), PLACE_LAPIN.x, basPanier + 0.016 + k * 0.028, PLACE_LAPIN.z), k % 2 ? C.osier : C.osierFonce));
    }
    geos.push(teinter(place(new THREE.TorusGeometry(RP + 0.02, 0.018, 6, 30), PLACE_LAPIN.x, basPanier + 0.124, PLACE_LAPIN.z, Math.PI / 2), C.osierFonce));
    geos.push(teinter(place(new THREE.CylinderGeometry(RP, RP, 0.01, 28), PLACE_LAPIN.x, basPanier + 0.005, PLACE_LAPIN.z), C.osierFonce));

    // ---------- Seaux en zinc (fleurs du site) et le seau du houx ----------
    const seau = (x, z, r, h) => {
      const profil = [[0, 0], [r * 0.78, 0], [r * 0.8, 0.01], [r, h], [r * 1.04, h], [r * 1.04, h - 0.012], [r * 0.95, h - 0.01]].map(([a, b]) => new THREE.Vector2(a, b));
      geos.push(teinter(place(new THREE.LatheGeometry(profil, 20), x, 0, z), C.zinc, (v) => new THREE.Color(v.y > h - 0.02 || v.y < 0.02 ? C.zincFonce : C.zinc).offsetHSL(0, 0, Math.sin(Math.atan2(v.z - z, v.x - x) * 3) * 0.03)));
      geos.push(teinter(place(new THREE.CylinderGeometry(r * 0.96, r * 0.96, 0.004, 20), x, h - 0.03, z), C.terreSombre));
      for (const s of [-1, 1]) geos.push(teinter(place(new THREE.TorusGeometry(0.018, 0.0035, 4, 8), x + s * r * 1.02, h - 0.04, z, 0, Math.PI / 2 + AZIMUT, 0), C.zincFonce));
    };
    for (const s of SEAUX) seau(s.x, s.z, s.r, s.h);
    // Houx : une branche dans un petit seau, dans l'angle (feuilles vernies et baies rouges).
    const HX = { x: -0.5, z: -0.48, r: 0.06, h: 0.15 };
    seau(HX.x, HX.z, HX.r, HX.h);
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2 + 0.4;
      const inc = 0.35 + b * 0.12;
      const L = 0.2 + b * 0.04;
      const pied = new THREE.Vector3(HX.x, HX.h - 0.03, HX.z);
      const dir = new THREE.Vector3(Math.sin(inc) * Math.cos(a), Math.cos(inc), Math.sin(inc) * Math.sin(a));
      const milieu = pied.clone().addScaledVector(dir, L / 2);
      const tige = new THREE.CylinderGeometry(0.003, 0.004, L, 5);
      tige.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
      tige.translate(milieu.x, milieu.y, milieu.z);
      geos.push(teinter(tige, C.tige));
      for (let f = 0; f < 7; f++) {
        const t = 0.3 + f * 0.11;
        const p = pied.clone().addScaledVector(dir, L * t);
        const cote = f % 2 ? 1 : -1;
        const feuille = new THREE.SphereGeometry(1, 6, 3);
        feuille.scale(0.03, 0.005, 0.014);
        // Bord piquant : les sommets du tour alternent dedans et dehors.
        const fp = feuille.attributes.position;
        for (let i = 0; i < fp.count; i++) {
          const ang = Math.atan2(fp.getZ(i), fp.getX(i));
          const k = 1 + 0.28 * Math.cos(ang * 5);
          fp.setXYZ(i, fp.getX(i) * k, fp.getY(i), fp.getZ(i) * k);
        }
        feuille.computeVertexNormals();
        feuille.rotateZ(0.5 * cote);
        feuille.rotateY(a + cote * 1.2 + f);
        feuille.translate(p.x + Math.cos(a + cote * 1.4) * 0.02, p.y, p.z + Math.sin(a + cote * 1.4) * 0.02);
        geos.push(teinter(feuille, f % 3 ? C.houx : C.houxClair));
      }
      const bout = pied.clone().addScaledVector(dir, L * 0.95);
      for (let k = 0; k < 4; k++) {
        geos.push(teinter(place(new THREE.SphereGeometry(0.008, 6, 4), bout.x + (k % 2 ? 0.009 : -0.008), bout.y - (k > 1 ? 0.008 : 0), bout.z + (k === 1 ? 0.008 : -0.004)), C.baie));
      }
    }

    // ---------- Étagère murale (mur droit) : pots, arrosoir, rouleaux de ruban ----------
    const ET = { x0: -0.6, x1: -0.1, y: 0.58, p: 0.14 };
    const dessusEt = ET.y + 0.014;
    geos.push(teinter(place(new THREE.BoxGeometry(ET.x1 - ET.x0, 0.028, ET.p), (ET.x0 + ET.x1) / 2, ET.y, K + ET.p / 2), C.bois));
    for (const x of [ET.x0 + 0.06, ET.x1 - 0.06]) {
      geos.push(teinter(place(new THREE.BoxGeometry(0.018, 0.13, 0.018), x, ET.y - 0.075, K + 0.012), C.boisFonce));
      geos.push(teinter(place(new THREE.BoxGeometry(0.016, 0.15, 0.016), x, ET.y - 0.06, K + 0.06, Math.PI / 4, 0, 0), C.boisFonce));
    }
    const pot = (x, r, h, plante) => {
      geos.push(teinter(place(new THREE.CylinderGeometry(r, r * 0.78, h, 14), x, dessusEt + h / 2, K + ET.p / 2), C.terre));
      geos.push(teinter(place(new THREE.CylinderGeometry(r * 1.12, r * 1.12, h * 0.22, 14), x, dessusEt + h * 0.9, K + ET.p / 2), C.terreClair));
      geos.push(teinter(place(new THREE.CylinderGeometry(r * 0.98, r * 0.98, 0.004, 14), x, dessusEt + h * 0.98, K + ET.p / 2), C.terreSombre));
      for (let i = 0; i < plante; i++) {
        const a = (i / plante) * Math.PI * 2;
        geos.push(teinter(place(new THREE.SphereGeometry(r * (0.55 + rng() * 0.3), 8, 6), x + Math.cos(a) * r * 0.45, dessusEt + h + r * (0.35 + rng() * 0.5), K + ET.p / 2 + Math.sin(a) * r * 0.45), i % 2 ? C.feuille : C.feuilleFonce));
      }
    };
    pot(ET.x0 + 0.06, 0.038, 0.07, 5);
    pot(ET.x1 - 0.05, 0.03, 0.055, 4);
    // Arrosoir en zinc : corps, bec, pomme et anse.
    const AR = { x: ET.x0 + 0.2, z: K + ET.p / 2 };
    geos.push(teinter(place(new THREE.CylinderGeometry(0.042, 0.048, 0.085, 16), AR.x, dessusEt + 0.0425, AR.z), C.zinc));
    geos.push(teinter(place(new THREE.CylinderGeometry(0.044, 0.044, 0.008, 16), AR.x, dessusEt + 0.085, AR.z), C.zincFonce));
    geos.push(teinter(place(new THREE.CylinderGeometry(0.006, 0.011, 0.12, 8), AR.x + 0.075, dessusEt + 0.075, AR.z + 0.02, 0, -0.25, -0.85), C.zinc));
    geos.push(teinter(place(new THREE.CylinderGeometry(0.016, 0.008, 0.02, 10), AR.x + 0.125, dessusEt + 0.115, AR.z + 0.032, 0, -0.25, -0.85), C.zincFonce));
    geos.push(teinter(place(new THREE.TorusGeometry(0.034, 0.006, 5, 12, Math.PI), AR.x - 0.005, dessusEt + 0.088, AR.z, 0, 0.3, 0), C.zincFonce));
    // Rouleaux de ruban debout, et un bout de ruban rouge qui pend devant l'étagère.
    RUBANS.forEach((c, i) => {
      const x = ET.x0 + 0.32 + i * 0.034;
      geos.push(teinter(place(new THREE.CylinderGeometry(0.03, 0.03, 0.028, 16), x, dessusEt + 0.03, K + ET.p / 2, 0, 0, Math.PI / 2), c));
      geos.push(teinter(place(new THREE.CylinderGeometry(0.011, 0.011, 0.03, 10), x, dessusEt + 0.03, K + ET.p / 2, 0, 0, Math.PI / 2), C.passe));
    });
    geos.push(teinter(place(new THREE.BoxGeometry(0.02, 0.13, 0.002), ET.x0 + 0.32, ET.y - 0.06, K + ET.p + 0.002, 0.05, 0, 0.08), RUBANS[0]));

    // ---------- Fenêtre ronde sur la nuit (mur gauche) : le clair de lune entre par là ----------
    const surMurG = (g, y, z, dx = 0) => place(g, K + 0.006 + dx, y, z, 0, Math.PI / 2, 0);
    lumineux.push(teinter(surMurG(new THREE.CircleGeometry(FEN.r, 28), FEN.y, FEN.z), C.nuit, (v) => new THREE.Color(v.y > FEN.y + 0.05 ? C.nuitClaire : C.nuit)));
    lumineux.push(teinter(surMurG(new THREE.CircleGeometry(0.032, 16), FEN.y + 0.06, FEN.z - 0.06, 0.002), C.lune));
    for (let i = 0; i < 9; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 0.12;
      lumineux.push(teinter(surMurG(new THREE.CircleGeometry(0.004 + rng() * 0.004, 6), FEN.y + Math.sin(a) * r, FEN.z + Math.cos(a) * r, 0.002), C.neige));
    }
    geos.push(teinter(place(new THREE.TorusGeometry(FEN.r + 0.012, 0.016, 6, 28), K + 0.01, FEN.y, FEN.z, 0, Math.PI / 2, 0), C.boisFonce));
    geos.push(teinter(place(new THREE.BoxGeometry(0.01, 0.014, FEN.r * 2), K + 0.012, FEN.y, FEN.z), C.boisFonce));
    geos.push(teinter(place(new THREE.BoxGeometry(0.01, FEN.r * 2, 0.014), K + 0.012, FEN.y, FEN.z), C.boisFonce));
    geos.push(teinter(place(new THREE.BoxGeometry(0.05, 0.016, FEN.r * 1.6), K + 0.025, FEN.y - FEN.r - 0.02, FEN.z), C.moulure));

    // ---------- Cadre au mur gauche : la petite image du bouquet en cours ----------
    geos.push(teinter(place(new THREE.BoxGeometry(0.014, CA.h + 0.03, CA.l + 0.03), K + 0.007, CA.y, CA.z), C.cadre));
    geos.push(teinter(place(new THREE.BoxGeometry(0.004, CA.h, CA.l), K + 0.016, CA.y, CA.z), C.passe));

    // ---------- Gamelle (céramique crème au bord bleu) au bord du tapis ----------
    const GA = { x: 0.34, z: 0.1 };
    const profil = [[0.0, 0], [0.07, 0], [0.083, 0.01], [0.09, 0.042], [0.083, 0.044], [0.073, 0.014], [0, 0.014]].map(([x, y]) => new THREE.Vector2(x, y));
    geos.push(teinter(place(new THREE.LatheGeometry(profil, 20), GA.x, 0.008, GA.z, 0, 0, 0, [0.85, 0.85, 0.85]), C.gamelle, (v) => new THREE.Color(v.y > 0.04 ? C.gamelleBord : C.gamelle)));
    for (let i = 0; i < 12; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 0.047;
      geos.push(teinter(place(new THREE.SphereGeometry(0.008, 5, 4), GA.x + Math.cos(a) * r, 0.027 + rng() * 0.007, GA.z + Math.sin(a) * r), C.granule));
    }

    // ---------- Suspension : la lampe chaude au-dessus du panier ----------
    geos.push(teinter(place(new THREE.CylinderGeometry(0.003, 0.003, HAUT - LA.y, 4), LA.x, LA.y + (HAUT - LA.y) / 2, LA.z), C.fil));
    geos.push(teinter(place(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 10), LA.x, LA.y + 0.005, LA.z), C.laiton));
    const abatJour = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.11, 0.11, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: C.abatJour, emissive: '#FFC27A', emissiveIntensity: 0.55, roughness: 0.9, side: THREE.DoubleSide }),
    );
    abatJour.position.set(LA.x, LA.y - 0.05, LA.z);
    groupe.add(abatJour);
    lumineux.push(place(teinter(new THREE.SphereGeometry(0.03, 12, 8), C.ampoule), LA.x, LA.y - 0.085, LA.z));

    // ---------- Guirlande lumineuse le long des deux murs (comme celles de la maison) ----------
    const fil = [];
    const ampoules = [];
    const N = 14;
    for (let i = 0; i <= N; i++) {
      // De l'avant du mur gauche jusqu'à l'angle, puis le long du mur droit ; elle pend un peu entre les crochets.
      const s = i / N;
      const pente = Math.sin((s * 2 % 1) * Math.PI) * 0.06;
      const y = 0.98 - pente;
      const p = s < 0.5 ? new THREE.Vector3(K + 0.02, y, K + (1 - s * 2) * 0.95) : new THREE.Vector3(K + (s * 2 - 1) * 0.95, y, K + 0.02);
      fil.push(p);
      if (i > 0 && i < N && i !== N / 2) ampoules.push(teinter(place(new THREE.SphereGeometry(0.013, 8, 6), p.x + (s < 0.5 ? 0.006 : 0), p.y - 0.017, p.z + (s < 0.5 ? 0 : 0.006)), C.ampoule));
    }
    geos.push(teinter(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fil), 40, 0.0025, 4), C.fil));
    lumineux.push(...ampoules);

    groupe.add(new THREE.Mesh(fusion(geos), mat));
    groupe.add(new THREE.Mesh(fusion(lumineux), new THREE.MeshBasicMaterial({ vertexColors: true })));

    // ---------- Fleurs des seaux : petites images des fleurs du site, chargées une à une ----------
    if (apercu) {
      const file = [];
      for (const s of SEAUX) for (const [espece, couleur, dx, taille] of s.fleurs) file.push({ s, espece, couleur, dx, taille });
      const suivante = () => {
        const f = file.shift();
        // Le décor cuit est arrivé (ce groupe a quitté la scène) : plus de fleurs à rendre.
        if (!f || !groupe.parent) return;
        let url = '';
        try { url = apercu(f.espece, f.couleur, 'ligne', 'I'); } catch (e) { console.warn('coin : fleur du seau impossible', e); }
        if (url) {
          const t = new THREE.TextureLoader().load(url);
          t.colorSpace = THREE.SRGBColorSpace;
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, alphaTest: 0.35 }));
          sp.center.set(0.5, 0.12);
          sp.scale.setScalar(f.taille);
          // Décalage latéral vu de la caméra (perpendiculaire à l'axe du coin).
          sp.position.set(f.s.x + f.dx * Math.cos(AZIMUT), f.s.h - 0.06, f.s.z - f.dx * Math.sin(AZIMUT));
          groupe.add(sp);
        }
        setTimeout(suivante, 40);
      };
      setTimeout(suivante, 60);
    }
    return groupe;
  }

  // ---------- Lumières ----------
  const cible = new THREE.Object3D();
  cible.position.set(PLACE_LAPIN.x, 0.2, PLACE_LAPIN.z);
  scene.add(cible);
  // Les lumières du banc d'essai, placées comme là-bas par rapport à la caméra (repère : droite de l'image, haut, vers la
  // caméra) : ciel doux, lumière principale chaude de devant à gauche, contre-jour froid derrière. La principale et le
  // ciel baissés de 12 % (planche B du 9 décembre) : le lapin ressortait un peu plus clair que la pièce.
  const droite = new THREE.Vector3(Math.cos(AZIMUT), 0, -Math.sin(AZIMUT));
  const versCamera = new THREE.Vector3(Math.sin(AZIMUT), 0, Math.cos(AZIMUT));
  const commeAuBanc = (x, y, z) => droite.clone().multiplyScalar(x).add(versCamera.clone().multiplyScalar(z)).setY(y).add(cible.position);
  const cle = new THREE.DirectionalLight('#FFE2C4', 1.9 * 0.88);
  cle.position.copy(commeAuBanc(-0.5, 0.7, 0.6));
  cle.target = cible;
  const contre = new THREE.DirectionalLight('#D4E2FF', 1.6);
  contre.position.copy(commeAuBanc(0.4, 0.5, -0.7));
  contre.target = cible;
  // La lampe chaude du décor (suspension).
  const lampe = new THREE.PointLight('#FFE2C4', 0.9, 3.2, 1.4);
  lampe.position.set(LA.x, LA.y - 0.1, LA.z);
  // Clair de lune bleuté et faible, par la fenêtre (du dehors, derrière le mur gauche).
  const lune = new THREE.DirectionalLight('#9DB3EC', 0.45);
  lune.position.set(K - 1.4, 1.5, FEN.z);
  lune.target = cible;
  scene.add(cle, contre, lampe, lune, new THREE.HemisphereLight('#FFF4E8', '#8A7F74', 0.9 * 0.88));

  // ---------- Le décor : celui de Blender s'il est là, sinon le procédural, remplacé dès que le cuit arrive ----------
  let procedural = null;
  let cuit = null;
  const liberer = (o) => {
    if (o.geometry && !o.isSprite) o.geometry.dispose();
    if (o.material) {
      o.material.map?.dispose();
      o.material.dispose();
    }
  };
  function poserDecorCuit(gltf) {
    if (cuit || !gltf) return;
    preparerDecor(gltf, renderer);
    cuit = gltf.scene.clone();
    cuit.name = 'decor-cuit';
    scene.add(cuit);
    if (procedural) {
      scene.remove(procedural);
      procedural.traverse(liberer);
      procedural = null;
    }
    // L'image du bouquet tombe dans le passe-partout du cadre ; la lampe suit la suspension.
    const ancre = (nom) => gltf.scene.getObjectByName(nom)?.position;
    if (ancre('ancre_image')) toileBouquet.position.copy(ancre('ancre_image'));
    if (ancre('ancre_lampe')) lampe.position.copy(ancre('ancre_lampe'));
  }
  if (decorCharge) poserDecorCuit(decorCharge);
  else {
    procedural = decorProcedural();
    scene.add(procedural);
    prechargerDecor(renderer).then(poserDecorCuit);
  }

  // ---------- La plaque à son nom, accrochée devant le panier (côté caméra), éclairée par les lumières du coin ----------
  const plaque = (() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 182;
    const g = c.getContext('2d');
    g.fillStyle = '#C9A06E';
    g.beginPath(); g.roundRect(4, 4, 504, 174, 34); g.fill();
    // veines du bois
    g.strokeStyle = 'rgba(122, 82, 54, 0.22)'; g.lineWidth = 3;
    for (let i = 0; i < 7; i++) { g.beginPath(); const y = 26 + i * 22; g.moveTo(24, y); g.bezierCurveTo(170, y - 9, 330, y + 11, 488, y - 3); g.stroke(); }
    g.lineWidth = 8; g.strokeStyle = '#7A5236';
    g.beginPath(); g.roundRect(8, 8, 496, 166, 30); g.stroke();
    g.fillStyle = '#4A2E1C'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 108px Georgia, "Times New Roman", serif';
    g.fillText(decoder(NOM), 256, 98);
    const carte = new THREE.CanvasTexture(c);
    carte.colorSpace = THREE.SRGBColorSpace;
    carte.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 1;
    const bois = new THREE.MeshStandardMaterial({ color: '#B88C5E', roughness: 0.85, metalness: 0 });
    const face = new THREE.MeshStandardMaterial({ map: carte, roughness: 0.8, metalness: 0 });
    // BoxGeometry : faces +x, -x, +y, -y, +z (devant), -z
    const planche = new THREE.Mesh(new THREE.BoxGeometry(PLAQUE.l, PLAQUE.h, PLAQUE.e), [bois, bois, bois, bois, face, bois]);
    const groupe = new THREE.Group();
    groupe.add(planche);
    // deux ficelles jusqu'au bord du panier
    const ficelle = new THREE.MeshStandardMaterial({ color: '#6B4A32', roughness: 0.9, metalness: 0 });
    const haut = basPanier + 0.13 - PLAQUE.y;
    for (const sx of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, haut, 5), ficelle);
      f.position.set(sx * PLAQUE.l * 0.36, PLAQUE.h / 2 + haut / 2 - 0.004, -PLAQUE.e / 2);
      groupe.add(f);
    }
    groupe.position.set(PLACE_LAPIN.x + Math.sin(AZIMUT) * PLAQUE.rayon, PLAQUE.y, PLACE_LAPIN.z + Math.cos(AZIMUT) * PLAQUE.rayon);
    groupe.rotation.set(-0.08, AZIMUT, 0, 'YXZ'); // tournée vers la caméra, le haut contre l'osier
    groupe.name = 'plaque-nom';
    scene.add(groupe);
    return groupe;
  })();

  // ---------- Le lapin : celui de Blender (le lapin procédural en secours), éclairé par les lumières du coin ----------
  const v = VARIANTES_LAPIN[1];
  const matLapin = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const secours = construireLapin({ ...v, x: PLACE_LAPIN.x, y: dessusCoussin - 0.012, z: PLACE_LAPIN.z, ry: RY_LAPIN, e: PLACE_LAPIN.e }, { materiau: matLapin, paupieres: true, noeud: jour >= 22 });
  scene.add(secours);
  // Fourrure en couches : 16, ou 12 si le téléphone passe sous 30 images par seconde ; ?poils=N les fixe (essais).
  const pp = new URLSearchParams(location.search).get('poils');
  const couchesFixees = pp !== null && pp !== '' ? Math.max(0, Math.min(32, Math.round(Number(pp)) || 0)) : null;
  // vie : le regard qui suit le doigt, les gestes spontanés, le sommeil de la nuit et le défilé d'une nouvelle tenue.
  // Ce qu'il porte : le choix de la penderie (js/penderie.js), sinon la tenue de la semaine.
  const lapin = creerLapin(secours, { calme, tenues: tenues ?? tenuesDuJour(jour), couches: couchesFixees ?? COUCHES, vie: true });

  // ---------- Ombre de contact du lapin de Blender : un dégradé doux posé sur le coussin (un seul appel de dessin) ----------
  // Elle suit ses os à chaque image (racine, bassin, tête), s'allonge dans l'axe du corps quand il est couché (étalé, flop :
  // le dos devient horizontal), rétrécit et pâlit quand il saute (bond, binky). Fixe en mode calme. Le lapin procédural
  // de secours garde sa petite ombre.
  const ombre = (() => {
    const t = document.createElement('canvas');
    t.width = t.height = 64;
    const g = t.getContext('2d');
    const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    d.addColorStop(0, 'rgba(255,255,255,1)');
    d.addColorStop(0.6, 'rgba(255,255,255,0.8)');
    d.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = d;
    g.fillRect(0, 0, 64, 64);
    const carte = new THREE.CanvasTexture(t);
    const geo = new THREE.PlaneGeometry(1, 1, 10, 10);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: carte, color: '#3A2418', transparent: true, opacity: OMBRE.opacite, depthWrite: false }));
    m.name = 'ombre-lapin';
    m.frustumCulled = false;
    m.renderOrder = -1;
    m.visible = false;
    scene.add(m);
    return { m, uv: Float32Array.from(geo.attributes.position.array), os: null, posee: false };
  })();
  const _a = new THREE.Vector3();
  const _b = new THREE.Vector3();
  const _c = new THREE.Vector3();
  // Le dessus du coussin (ellipsoïde) : l'ombre y reste (rien sur l'osier ni dehors), un peu au-dessus pour ne pas s'y mêler.
  const RC = { x: PLACE_LAPIN.x, y: basPanier + 0.07, z: PLACE_LAPIN.z, rx: RP * 0.93, ry: 0.05, rz: RP * 0.88 };
  function poserOmbre() {
    if (!ombre.os) {
      if (!lapin.modele) return;
      const R = scene.getObjectByName('lapin-modele');
      const os = R && ['racine', 'bassin', 'tete'].map((n) => R.getObjectByName(n));
      if (!os || os.some((o) => !o)) return;
      ombre.os = os;
      secours.getObjectByName('ombre')?.removeFromParent();
      ombre.m.visible = true;
    } else if (calme && ombre.posee) return;
    const [racine, bassin, tete] = ombre.os;
    racine.getWorldPosition(_a);
    bassin.getWorldPosition(_b);
    tete.getWorldPosition(_c);
    ombre.posee = true;
    // Couché : la tête descend au niveau du bassin (0 assis, 1 tout à fait couché).
    const couche = THREE.MathUtils.clamp(1 - (_c.y - _b.y) / OMBRE.dyAssis, 0, 1);
    // En l'air (bond, binky seulement : couché, la racine monte aussi) : hauteur de la racine au-dessus du repos.
    const clip = lapin.etat().clip;
    const h = clip === 'bond' || clip === 'binky' ? Math.max(0, _a.y - secours.position.y) : 0;
    const cx = (_a.x + _b.x + _c.x) / 3;
    const cz = (_a.z + _b.z + _c.z) / 3;
    let ax = _c.x - _b.x;
    let az = _c.z - _b.z;
    const n = Math.hypot(ax, az) || 1;
    ax /= n; az /= n;
    const s = 1 - Math.min(0.5, h * OMBRE.sautEchelle);
    const L = OMBRE.longueur * (1 + OMBRE.allonge * couche) * s;
    const W = OMBRE.largeur * s;
    ombre.m.material.opacity = OMBRE.opacite * (1 - Math.min(0.7, h * OMBRE.sautPali));
    const pos = ombre.m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      // Dans le plan de la géométrie : x en travers du corps, y dans l'axe (de la queue vers la tête).
      const u = ombre.uv[i * 3] * W;
      const v = ombre.uv[i * 3 + 1] * L;
      let x = (cx + ax * v - az * u - RC.x) / RC.rx;
      let z = (cz + az * v + ax * u - RC.z) / RC.rz;
      const r = Math.hypot(x, z);
      if (r > 0.96) { x *= 0.96 / r; z *= 0.96 / r; }
      pos.setXYZ(i, RC.x + x * RC.rx, RC.y + RC.ry * Math.sqrt(Math.max(0, 1 - x * x - z * z)) + 0.003, RC.z + z * RC.rz);
    }
    pos.needsUpdate = true;
  }
  const mesure = { debut: 0, images: 0, dernier: 0, fini: couchesFixees !== null };
  function surveillerFluidite() {
    if (mesure.fini || !lapin.modele) return;
    const m = performance.now();
    // Après une pause (retour au coin), on attend une seconde avant de compter.
    if (m - mesure.dernier > 500) { mesure.debut = m + 1000; mesure.images = 0; }
    mesure.dernier = m;
    if (m < mesure.debut) return;
    mesure.images++;
    if (m - mesure.debut < 2000) return;
    if ((mesure.images * 1000) / (m - mesure.debut) < 30) {
      lapin.couches(COUCHES_PEINE);
      mesure.fini = true;
    } else {
      mesure.debut = m;
      mesure.images = 0;
    }
  }

  // ---------- Cadrage : de trois quarts en plongée, le lapin sur 45 % de la largeur, un peu sous le milieu ----------
  const regard = new THREE.Vector3(PLACE_LAPIN.x, 0.2, PLACE_LAPIN.z);
  let derive = 0;
  const posCamera = new THREE.Vector3();
  // Décalage vertical de l'image (pixels) : la penderie ouverte fait remonter la pièce pour que le lapin reste au-dessus.
  const decalage = { v: 0, cible: 0, w: 1, h: 1 };
  const appliquerDecalage = () => {
    camera.setViewOffset(decalage.w, decalage.h, 0, -(HAUTEUR_LAPIN - 0.5) * decalage.h + decalage.v, decalage.w, decalage.h);
    camera.updateProjectionMatrix();
  };
  function cadrer(w, h) {
    decalage.w = w; decalage.h = h;
    camera.aspect = w / h;
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // Portrait : le lapin sur 45 % de la largeur ; écran large : sur 32 % de la hauteur au plus.
    const d = Math.max(LARGEUR_LAPIN / (PART_LARGEUR * 2 * tv * camera.aspect), LARGEUR_LAPIN / (0.32 * 2 * tv));
    posCamera.set(Math.sin(AZIMUT) * Math.cos(PLONGEE), Math.sin(PLONGEE), Math.cos(AZIMUT) * Math.cos(PLONGEE)).multiplyScalar(d).add(regard);
    camera.position.copy(posCamera);
    camera.lookAt(regard);
    // Image décalée vers le haut (objectif décentré) : le lapin descend un peu sous le milieu, les murs prennent le haut.
    appliquerDecalage();
  }
  // Bas du lapin à l'écran, en part de la hauteur (sans le décalage de la penderie) : coins de sa boîte projetés.
  function basLapin() {
    const o = scene.getObjectByName('lapin-modele') || secours;
    const b = new THREE.Box3().setFromObject(o);
    const v0 = decalage.v;
    decalage.v = 0; appliquerDecalage();
    let bas = 0;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      bas = Math.max(bas, (1 - new THREE.Vector3(x, y, z).project(camera).y) / 2);
    }
    decalage.v = v0; appliquerDecalage();
    return bas;
  }
  // La pièce remonte de px pixels (0 : retour) ; d'un coup en mode calme, sinon en un tiers de seconde.
  function decaler(px) {
    decalage.cible = px;
    if (calme) { decalage.v = px; appliquerDecalage(); }
  }

  // ---------- La fleur offerte ----------
  // Une petite image de la fleur posée aujourd'hui, tenue à la bouche : il la renifle, puis elle quitte sa bouche et monte
  // vers sa couronne (il ne la mange plus) ; quandPartie() est appelé à ce moment-là (la couronne gagne sa fleur). Mode
  // calme : la fleur disparaît d'un coup après le reniflement. Rien ne change dans le bouquet.
  let fleur = null; // { sprite, t, phase, duree, base, quandPartie, depart, cible }
  // menton (palier 4 de la confiance) : après le reniflement, il frotte son menton sur la fleur avant qu'elle parte.
  function offrirFleur(url, { quandPartie = null, menton = false } = {}) {
    if (fleur || !url) return false;
    const tex = new THREE.TextureLoader().load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true }));
    // Taille et place en vraie grandeur, quelle que soit l'échelle du point d'attache (repère du lapin procédural ou os du modèle).
    const bouche = lapin.attache('bouche');
    bouche.updateMatrixWorld(true);
    const ech = bouche.getWorldScale(new THREE.Vector3()).x || 1;
    sprite.scale.setScalar(TAILLE_FLEUR / ech);
    // Juste devant la bouche, du côté de la caméra (les axes d'un os ne sont pas ceux du lapin).
    const pB = bouche.getWorldPosition(new THREE.Vector3());
    const pS = pB.clone().addScaledVector(camera.position.clone().sub(pB).normalize(), 0.05).add(new THREE.Vector3(0, -0.012, 0));
    bouche.add(sprite);
    sprite.position.copy(bouche.worldToLocal(pS));
    fleur = { sprite, t: 0, phase: 'renifle', duree: Math.max(RENIFLE_MIN, lapin.jouer('renifle') || 0), base: TAILLE_FLEUR / ech, quandPartie, menton: menton && !calme && lapin.modele };
    return true;
  }
  function finirFleur() {
    if (!fleur) return;
    fleur.sprite.removeFromParent();
    fleur.sprite.material.map?.dispose();
    fleur.sprite.material.dispose();
    fleur = null;
    lapin.jouer('repos');
  }
  function animerFleur(dt) {
    if (!fleur) return;
    fleur.t += dt;
    if (fleur.phase === 'renifle') {
      // Un clip plus court que le reniflement recommence jusqu'au bout.
      if (fleur.t < fleur.duree - 0.3 && lapin.etat().clip !== 'renifle') lapin.jouer('renifle');
      if (fleur.t < fleur.duree) return;
      if (fleur.menton) {
        // Palier 4 : la fleur reste devant lui, il y frotte son menton.
        scene.attach(fleur.sprite);
        fleur.menton = false;
        fleur.phase = 'menton';
        fleur.t = 0;
        fleur.duree = lapin.jouer('menton') || 0;
        return;
      }
    }
    if (fleur.phase === 'menton') {
      if (fleur.t < fleur.duree) return;
      fleur.phase = 'renifle';
    }
    if (fleur.phase === 'renifle') {
      // La fleur quitte sa bouche : elle est dans sa couronne.
      fleur.quandPartie?.();
      if (calme) { finirFleur(); return; }
      fleur.phase = 'couronne';
      fleur.t = 0;
      scene.attach(fleur.sprite); // garde sa place, en coordonnées de la pièce
      fleur.depart = fleur.sprite.position.clone();
      fleur.cible = lapin.attache('tete_haut').getWorldPosition(new THREE.Vector3());
      fleur.echelle = fleur.sprite.scale.x;
      lapin.jouer('repos');
      return;
    }
    // Vers la couronne : elle monte, rapetisse et s'efface.
    const k = Math.min(1, fleur.t / DUREE_VERS_COURONNE);
    const e = k * k * (3 - 2 * k);
    fleur.sprite.position.lerpVectors(fleur.depart, fleur.cible, e);
    fleur.sprite.scale.setScalar(fleur.echelle * (1 - 0.75 * e));
    fleur.sprite.material.opacity = 1 - Math.max(0, (k - 0.6) / 0.4);
    if (k >= 1) finirFleur();
  }


  // ---------- Les cœurs d'une fête de la confiance : une petite image dessinée (1 à 3 cœurs roses), un seul appel de dessin ----------
  let coeur = null; // { sprite, t, depart }
  function texteCoeurs(n) {
    const c = document.createElement('canvas');
    c.width = 64 * n; c.height = 64;
    const g = c.getContext('2d');
    for (let i = 0; i < n; i++) {
      const x = 32 + i * 64, y = 34 - (i % 2) * 6, r = 12;
      g.beginPath();
      g.moveTo(x, y + r * 1.25);
      g.bezierCurveTo(x - r * 2.1, y - r * 0.1, x - r * 1.1, y - r * 1.9, x, y - r * 0.75);
      g.bezierCurveTo(x + r * 1.1, y - r * 1.9, x + r * 2.1, y - r * 0.1, x, y + r * 1.25);
      g.fillStyle = '#F2A0B4';
      g.fill();
      g.lineWidth = 2.5; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.stroke();
      g.beginPath(); g.ellipse(x - r * 0.55, y - r * 0.55, r * 0.28, r * 0.18, -0.6, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,255,255,0.7)'; g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function coeurs(n = 1) {
    finirCoeur();
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texteCoeurs(n), transparent: true, depthTest: false, toneMapped: false }));
    sprite.scale.set(COEUR.taille * n, COEUR.taille, 1);
    sprite.renderOrder = 10;
    const depart = lapin.attache('tete_haut').getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.03, 0));
    sprite.position.copy(depart);
    scene.add(sprite);
    coeur = { sprite, t: 0, depart };
  }
  function finirCoeur() {
    if (!coeur) return;
    coeur.sprite.removeFromParent();
    coeur.sprite.material.map.dispose();
    coeur.sprite.material.dispose();
    coeur = null;
  }
  function animerCoeur(dt) {
    if (!coeur) return;
    coeur.t += dt;
    if (calme) { if (coeur.t >= COEUR.calme) finirCoeur(); return; } // mode calme : fixe 1 s
    const k = Math.min(1, coeur.t / COEUR.duree);
    coeur.sprite.position.copy(coeur.depart).add(new THREE.Vector3(0, COEUR.montee * (1 - (1 - k) * (1 - k)), 0));
    coeur.sprite.material.opacity = 1 - Math.max(0, (k - 0.55) / 0.45);
    if (k >= 1) finirCoeur();
  }
  // Le dernier palier : il offre une fleur (la fleur sort de sa couronne, il la ramasse, la montre et la pose devant lui) ;
  // en mode calme, elle apparaît directement devant lui. Renvoie la durée du geste.
  function offrirSaFleur(couleur) {
    lapin.fleurOfferte(couleur);
    if (calme || !lapin.modele) return 0;
    return lapin.jouer('offre') || 0;
  }

  return {
    scene,
    camera,
    lapin,
    cadrer,
    basLapin,
    decaler,
    offrirFleur,
    plaque,
    coeurs,
    offrirSaFleur,
    get fleurEnCours() { return Boolean(fleur); },
    animer(dt) {
      surveillerFluidite();
      lapin.animer(dt);
      poserOmbre();
      animerFleur(dt);
      animerCoeur(dt);
      if (decalage.v !== decalage.cible) {
        const e = decalage.cible - decalage.v;
        decalage.v = Math.abs(e) < 0.5 ? decalage.cible : decalage.v + e * (1 - Math.exp(-dt * 12));
        appliquerDecalage();
      }
      if (!calme) {
        // Respiration très lente du cadrage (moins d'un demi-degré).
        derive += dt;
        camera.position.copy(posCamera).add(new THREE.Vector3(Math.sin(derive * 0.23) * 0.01, Math.sin(derive * 0.17) * 0.005, -Math.sin(derive * 0.23) * 0.01));
        camera.lookAt(regard);
      }
    },
    // Triangles du décor seul (sans le lapin ni ses couches de poils), et de toute la scène.
    triangles(decorSeul = false) {
      let n = 0;
      const lapinObjets = new Set();
      if (decorSeul) scene.traverse((o) => { if (o.name === 'lapin-modele' || o === secours) o.traverse((x) => lapinObjets.add(x)); });
      scene.traverse((o) => {
        if (!o.isMesh || lapinObjets.has(o)) return;
        n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      });
      return Math.round(n);
    },
  };
}
