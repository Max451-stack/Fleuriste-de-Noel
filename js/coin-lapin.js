// Le coin du lapin : un petit décor à lui, dans l'esprit de la maison (panier et coussin, foin, gamelle, carotte, petite
// fenêtre de nuit, guirlande), sous une lumière chaude avec un contre-jour doux qui dessine le bord de la fourrure.
// On y arrive en touchant le lapin sur l'accueil ; le bouton Maison ramène à l'accueil.
// Bonus seulement (aucune jauge, aucun besoin, rien qui baisse si on ne vient pas) : caresse, binky, fleur offerte.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { construireLapin, VARIANTES_LAPIN } from './maison.js';
import { creerLapin, tenuesDuJour } from './lapin.js';

const C = {
  mur: '#E9CFA6', lambris: '#9A6A44', lambrisClair: '#B07E55', sol: '#8E5E3B', solClair: '#A87149', joint: '#6E4529',
  osier: '#C49A62', osierFonce: '#9C7444', coussin: '#C9564B', coussinClair: '#E07E6E', foin: '#E2C46C', foinFonce: '#C9A54C',
  gamelle: '#F2E6D2', gamelleBord: '#3F6E8C', granule: '#8A5A32', carotte: '#EE8A2E', fanes: '#5E8D3E', cadre: '#7A5236',
  nuit: '#22305E', neige: '#F4F1EC', ampoule: '#FFD98C',
};
const PLACE_LAPIN = { x: 0.02, z: 0.0, ry: -0.42, e: 2.5 }; // sur le coussin, de trois quarts vers nous
// Fleur offerte : il la renifle au moins 1 s, puis la grignote au moins 2,2 s (un clip plus court recommence).
const RENIFLE_MIN = 1.0;
const TAILLE_FLEUR = 0.15; // taille de la petite fleur offerte, en vraie grandeur
const GRIGNOTE_MIN = 2.2;
const COUCHES = 16; // couches de poils dans le coin (aucune sur l'accueil, où il est petit)
const COUCHES_PEINE = 12; // si le téléphone passe sous 30 images par seconde
// Balance des blancs de la fourrure : la lumière du coin est très chaude ; sans elle, le lapin gris et blanc paraît beige.
const TEINTE_FOURRURE = [0.85, 1.0, 1.35];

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
  if (g.index) g.toNonIndexed();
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

export function construireCoin({ jour = 0, calme = false } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#5B3B26');
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 30);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  const geos = [];
  const rng = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

  // Sol en planches et mur crème au lambris de bois.
  for (let i = -5; i <= 5; i++) {
    const clair = i % 2 === 0;
    geos.push(teinter(place(new THREE.BoxGeometry(0.2, 0.04, 3.2), i * 0.2, -0.02, 1.0), clair ? C.solClair : C.sol));
    geos.push(teinter(place(new THREE.BoxGeometry(0.006, 0.041, 3.2), i * 0.2 + 0.1, -0.019, 1.0), C.joint));
  }
  geos.push(teinter(place(new THREE.PlaneGeometry(2.4, 1.8), 0, 0.9, -0.55), C.mur));
  for (let i = -6; i <= 6; i++) geos.push(teinter(place(new THREE.BoxGeometry(0.18, 0.3, 0.02), i * 0.18, 0.15, -0.54), i % 2 ? C.lambris : C.lambrisClair));
  geos.push(teinter(place(new THREE.BoxGeometry(2.4, 0.03, 0.04), 0, 0.31, -0.53), C.cadre));

  // Petite fenêtre ronde sur la nuit enneigée (le lien avec la maison).
  geos.push(teinter(place(new THREE.CircleGeometry(0.16, 24), -0.3, 0.6, -0.535), C.nuit));
  geos.push(teinter(place(new THREE.TorusGeometry(0.165, 0.022, 6, 28), -0.3, 0.6, -0.53), C.cadre));
  geos.push(teinter(place(new THREE.BoxGeometry(0.33, 0.016, 0.012), -0.3, 0.6, -0.53), C.cadre));
  geos.push(teinter(place(new THREE.BoxGeometry(0.016, 0.33, 0.012), -0.3, 0.6, -0.53), C.cadre));
  for (let i = 0; i < 9; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 0.13;
    geos.push(teinter(place(new THREE.CircleGeometry(0.006 + rng() * 0.005, 6), -0.3 + Math.cos(a) * r, 0.6 + Math.sin(a) * r, -0.533), C.neige));
  }

  // Panier d'osier (rangs alternés) et son coussin.
  const RP = 0.27;
  for (let k = 0; k < 4; k++) {
    geos.push(teinter(place(new THREE.CylinderGeometry(RP + 0.005 * k, RP + 0.005 * (k - 1), 0.03, 28, 1, true), 0.02, 0.016 + k * 0.028, 0), k % 2 ? C.osier : C.osierFonce));
  }
  geos.push(teinter(place(new THREE.TorusGeometry(RP + 0.02, 0.018, 6, 30), 0.02, 0.124, 0, Math.PI / 2), C.osierFonce));
  geos.push(teinter(place(new THREE.CylinderGeometry(RP, RP, 0.01, 28), 0.02, 0.005, 0), C.osierFonce));
  const coussin = place(new THREE.SphereGeometry(1, 20, 10), 0.02, 0.07, 0, 0, 0, 0, [RP * 0.93, 0.05, RP * 0.88]);
  geos.push(teinter(coussin, C.coussin, (v) => new THREE.Color(Math.sin((v.x + v.z) * 28) > 0.6 ? C.coussinClair : C.coussin)));
  const dessusCoussin = 0.112;

  // Foin, en tas à gauche : des brins fins mélangés.
  for (let i = 0; i < 70; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 0.15;
    const L = 0.08 + rng() * 0.1;
    const brin = new THREE.CylinderGeometry(0.0035, 0.0035, L, 3);
    geos.push(teinter(place(brin, -0.4 + Math.cos(a) * r, 0.012 + rng() * (0.09 - r * 0.45), 0.16 + Math.sin(a) * r * 0.7, (rng() - 0.5) * 2.6, rng() * 3, Math.PI / 2 + (rng() - 0.5) * 1.2), rng() < 0.5 ? C.foin : C.foinFonce));
  }

  // Gamelle (céramique crème au bord bleu) avec des granulés, et une carotte posée à côté.
  const profil = [[0.0, 0], [0.085, 0], [0.1, 0.012], [0.11, 0.05], [0.1, 0.052], [0.088, 0.016], [0, 0.016]].map(([x, y]) => new THREE.Vector2(x, y));
  geos.push(teinter(place(new THREE.LatheGeometry(profil, 24), 0.36, 0, 0.3), C.gamelle, (v) => new THREE.Color(v.y > 0.04 ? C.gamelleBord : C.gamelle)));
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 0.07;
    geos.push(teinter(place(new THREE.SphereGeometry(0.011, 5, 4), 0.36 + Math.cos(a) * r, 0.026 + rng() * 0.01, 0.3 + Math.sin(a) * r), C.granule));
  }
  geos.push(teinter(place(new THREE.ConeGeometry(0.024, 0.15, 10), 0.2, 0.024, 0.5, 0, 0.6, Math.PI / 2), C.carotte));
  for (let i = 0; i < 3; i++) geos.push(teinter(place(new THREE.ConeGeometry(0.008, 0.07, 4), 0.2 - Math.cos(0.6) * 0.1 - i * 0.004, 0.03 + i * 0.006, 0.5 + Math.sin(0.6) * 0.1, 0.3 * (i - 1), 0.6, -Math.PI / 2 + 0.35 * (i - 1)), C.fanes));

  const decor = new THREE.Mesh(fusion(geos), mat);
  scene.add(decor);

  // Guirlande d'ampoules chaudes en travers du mur (comme celles de la maison).
  const ampoules = [];
  const fil = [];
  for (let i = 0; i <= 10; i++) {
    const x = -0.75 + i * 0.15;
    const y = 0.92 - Math.sin((i / 10) * Math.PI) * 0.1;
    fil.push(new THREE.Vector3(x, y, -0.53));
    if (i > 0 && i < 10) ampoules.push(place(new THREE.SphereGeometry(0.014, 8, 6), x, y - 0.018, -0.525));
  }
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fil), 30, 0.003, 4), new THREE.MeshStandardMaterial({ color: '#3A2A1E', roughness: 1 })));
  scene.add(new THREE.Mesh(mergeGeometries(ampoules.map(nettoyer)), new THREE.MeshBasicMaterial({ color: C.ampoule })));

  // Lumière chaude (principale, de haut à gauche), contre-jour doux derrière le lapin (bord de la fourrure), ciel chaud.
  const cible = new THREE.Object3D();
  cible.position.set(0.02, 0.2, 0);
  scene.add(cible);
  const cle = new THREE.DirectionalLight('#FFD7A3', 2.2);
  cle.position.set(-1.2, 1.9, 1.6);
  cle.target = cible;
  const contre = new THREE.DirectionalLight('#FFE9CC', 1.6);
  contre.position.set(0.7, 1.1, -1.4);
  contre.target = cible;
  const lampe = new THREE.PointLight('#FFC57A', 0.45, 2.6, 1.6);
  lampe.position.set(0.1, 0.8, 0.7);
  scene.add(cle, contre, lampe, new THREE.HemisphereLight('#FFE9CF', '#6E4A30', 0.75));

  // Le lapin : celui de la maison, plus grand, éclairé par les lumières du coin ; paupières pour cligner.
  const v = VARIANTES_LAPIN[1];
  const matLapin = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const secours = construireLapin({ ...v, x: PLACE_LAPIN.x, y: dessusCoussin - 0.012, z: PLACE_LAPIN.z, ry: PLACE_LAPIN.ry, e: PLACE_LAPIN.e }, { materiau: matLapin, paupieres: true, noeud: jour >= 22 });
  scene.add(secours);
  // Fourrure en couches : 16, ou 12 si le téléphone passe sous 30 images par seconde ; ?poils=N les fixe (essais).
  const pp = new URLSearchParams(location.search).get('poils');
  const couchesFixees = pp !== null && pp !== '' ? Math.max(0, Math.min(32, Math.round(Number(pp)) || 0)) : null;
  const lapin = creerLapin(secours, { calme, tenues: tenuesDuJour(jour), couches: couchesFixees ?? COUCHES, teinte: new THREE.Color(...TEINTE_FOURRURE) });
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

  // Cadrage téléphone : le panier au tiers bas, le foin, la gamelle et la carotte dans l'image, le mur et la fenêtre au-dessus.
  const regard = new THREE.Vector3(0.0, 0.2, 0.08);
  let derive = 0;
  const posCamera = new THREE.Vector3();
  function cadrer(w, h) {
    camera.aspect = w / h;
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const d = Math.max(0.86 / (2 * tv * camera.aspect), 0.8 / (2 * tv));
    const el = THREE.MathUtils.degToRad(17);
    posCamera.set(0.08, Math.sin(el) * d, Math.cos(el) * d).add(regard);
    camera.position.copy(posCamera);
    camera.lookAt(regard);
    camera.updateProjectionMatrix();
  }

  // ---------- La fleur offerte ----------
  // Une petite image de la fleur posée aujourd'hui, tenue à la bouche : il la renifle, la grignote, elle disparaît.
  // Rien ne change dans le bouquet ni dans la sauvegarde.
  let fleur = null; // { sprite, t, phase, duree }
  function offrirFleur(url) {
    if (fleur || !url) return false;
    const tex = new THREE.TextureLoader().load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true }));
    // Taille et place en vraie grandeur, quelle que soit l'échelle du point d'attache (repère du lapin actuel ou os du modèle).
    const bouche = lapin.attache('bouche');
    bouche.updateMatrixWorld(true);
    const ech = bouche.getWorldScale(new THREE.Vector3()).x || 1;
    sprite.scale.setScalar(TAILLE_FLEUR / ech);
    // Juste devant la bouche, du côté de la caméra (les axes d'un os ne sont pas ceux du lapin).
    const pB = bouche.getWorldPosition(new THREE.Vector3());
    const pS = pB.clone().addScaledVector(camera.position.clone().sub(pB).normalize(), 0.05).add(new THREE.Vector3(0, -0.012, 0));
    bouche.add(sprite);
    sprite.position.copy(bouche.worldToLocal(pS));
    fleur = { sprite, t: 0, phase: 'renifle', duree: Math.max(RENIFLE_MIN, lapin.jouer('renifle') || 0), base: TAILLE_FLEUR / ech };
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
    // Un clip plus court que sa phase (renifler, grignoter) recommence jusqu'au bout de la phase.
    if (fleur.t < fleur.duree - 0.3 && lapin.etat().clip !== fleur.phase) lapin.jouer(fleur.phase);
    if (fleur.phase === 'renifle' && fleur.t >= fleur.duree) {
      fleur.phase = 'grignote';
      fleur.t = 0;
      fleur.duree = Math.max(GRIGNOTE_MIN, lapin.jouer('grignote') || 0);
    } else if (fleur.phase === 'grignote') {
      if (calme) {
        // Mode calme : la fleur disparaît d'un coup, sans animation.
        if (fleur.t >= 1.2) finirFleur();
        return;
      }
      const k = Math.min(1, fleur.t / fleur.duree);
      fleur.sprite.scale.setScalar(fleur.base * (1 - 0.85 * k));
      fleur.sprite.material.opacity = 1 - Math.max(0, (k - 0.7) / 0.3);
      if (k >= 1) finirFleur();
    }
  }

  return {
    scene,
    camera,
    lapin,
    cadrer,
    offrirFleur,
    get fleurEnCours() { return Boolean(fleur); },
    animer(dt) {
      surveillerFluidite();
      lapin.animer(dt);
      animerFleur(dt);
      if (!calme) {
        // Respiration très lente du cadrage (moins d'un demi-degré).
        derive += dt;
        camera.position.copy(posCamera).add(new THREE.Vector3(Math.sin(derive * 0.23) * 0.01, Math.sin(derive * 0.17) * 0.005, 0));
        camera.lookAt(regard);
      }
    },
    triangles() {
      let n = 0;
      scene.traverse((o) => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
      return Math.round(n);
    },
  };
}
