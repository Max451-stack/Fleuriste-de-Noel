// Le lapin du fleuriste : le modèle de Blender (assets/lapin/lapin.glb : deux maillages sur un squelette, « fourrure »
// et « details », les objets « objet_haltere » et « objet_fleur », ses clips) s'il est livré, sinon le lapin procédural de js/maison.js, qui
// sert de secours. Une seule interface pour l'accueil et le coin du lapin : jouer(nom), toucher(), animer(dt),
// figer(pose), etat(), plus attache(nom), porter(tenues) et couches(n) ; pour le coin (option vie) : entrer(),
// regarder(ndc, camera), oublierRegard(), reveiller(), defile().
//
// La fourrure en couches (avec la texture du corps de la version 8), le tri des pistes des clips, le clignement,
// l'haltère, le regard qui suit le doigt et le rattachement des tenues reprennent le code du banc d'essai
// (poils « moyens », 16 couches).
// Ce qui est livré est annoncé dans assets/lapin/modeles.json (le site ne demande jamais un fichier absent).

import * as THREE from 'three';
import { materiauNuitSquelette } from './maison.js';
import { paramEssai } from './essais.js';

const RACINE = new URL('../assets/lapin/', import.meta.url);
const TROIS_TOUCHERS = 1.6; // secondes : trois touchers d'affilée font sortir l'haltère
// Clips qui commandent aussi les yeux : ils gardent les pistes des paupières, et pas de clignement pendant.
const GARDE_YEUX = new Set(['caresse', 'dort', 'etale', 'reveil', 'flop', 'plaisir', 'clin', 'leche']);
// Clips joués en boucle, jusqu'au suivant.
const EN_BOUCLE = new Set(['caresse', 'dort']);
// Gestes spontanés du coin, avec leur poids : après 12 à 25 s de repos sans toucher, jamais deux fois le même d'affilée.
const SPONTANES = [['toilette', 3], ['renifle', 2], ['debout', 2], ['etale', 1], ['flop', 0.5], ['menton', 2]];
// La fleur offerte : la source la pose à 24 cm devant lui (sol plat) ; dans le coin, c'est sous le bord du panier. Une
// fois lâchée (« offre », 3,1 s), elle tombe plus près, entre ses pattes, sur le coussin, et grandit d'une fois et demie
// pour bien se voir (planche du 11 décembre, variante B) : décalage de l'os « fleur » (repère du squelette, à l'échelle
// du modèle).
const FLEUR_PRES = new THREE.Vector3(0.3, 0.03, -0.28);
const FLEUR_POSEE = 1.5; // échelle de la fleur une fois posée (elle grandit pendant sa chute)
const OFFRE_LACHE = 3.1;
const SPONTANE_MIN = 12;
const SPONTANE_MAX = 25;
const RENDORMIR = 90; // secondes sans rien, la nuit, avant qu'il se rendorme
const CLE_TENUES = 'fleuriste-tenues-vues'; // tenues déjà montrées par un défilé (stockage local)
const P = new URLSearchParams(location.search);

// La nuit : de 23 h à 7 h, à l'heure du téléphone ; ?heure=23:30 la simule (essais, en local seulement : js/essais.js).
function heure() {
  const h = paramEssai('heure');
  if (h) {
    const [a, b = '0'] = h.split(':');
    const v = Number(a) + Number(b) / 60;
    if (Number.isFinite(v)) return v;
  }
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
}
export function estNuit() {
  const h = heure();
  return h >= 23 || h < 7;
}

// Garde-robe selon la semaine du calendrier : rien en semaine 1, puis une tenue par semaine ; le nœud à partir du 22
// (avec la toque de la semaine 4). Une tenue n'est chargée que si assets/lapin/modeles.json l'annonce.
export function tenuesDuJour(jour) {
  const t = [];
  if (jour >= 7 && jour <= 12) t.push('s2');
  else if (jour >= 13 && jour <= 18) t.push('s3');
  else if (jour >= 19) t.push('s4');
  if (jour >= 22) t.push('noeud');
  return t;
}

// Tenues déjà montrées (le défilé ne se joue qu'une fois par tenue) ; sans stockage, une fois par chargement de la page.
const tenuesVuesPage = new Set();
function tenuesVues() {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_TENUES) || '[]');
    if (Array.isArray(v)) v.forEach((n) => tenuesVuesPage.add(n));
  } catch { /* stockage indisponible */ }
  return tenuesVuesPage;
}
function marquerVues(noms) {
  const vues = tenuesVues();
  noms.forEach((n) => vues.add(n));
  try { localStorage.setItem(CLE_TENUES, JSON.stringify([...vues])); } catch { /* stockage indisponible */ }
}

// ---------- Ce qui est livré, et le chargement (une seule fois pour toute la page) ----------
let manifeste = null;
function lireManifeste() {
  manifeste ||= fetch(new URL('modeles.json', RACINE).href)
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  return manifeste;
}
let chargeur = null;
const fichiers = new Map(); // nom -> Promise<gltf | null>
function charger(nom) {
  if (!fichiers.has(nom)) {
    fichiers.set(nom, (async () => {
      chargeur ||= import('three/addons/loaders/GLTFLoader.js').then((m) => new m.GLTFLoader());
      const l = await chargeur;
      return l.loadAsync(new URL(`${nom}.glb`, RACINE).href);
    })().catch((e) => {
      console.warn(`lapin : ${nom}.glb n'a pas pu être chargé`, e);
      return null;
    }));
  }
  return fichiers.get(nom);
}

// ---------- Fourrure en couches (banc d'essai) ----------
// Trois réglages repris du rendu de Blender (5 décembre) ; chacun se coupe dans l'adresse pour comparer :
// ?fond=0 (peau uniforme × 0,74), ?fins=0 (poils d'avant), ?courts=0 (même longueur partout).
const FOND = P.get('fond') !== '0';     // peau sous la fourrure : sombre sous le gris, claire sous le blanc
const FINS = P.get('fins') !== '0';     // poils plus fins et plus nombreux (motif plus serré)
const COURTS = P.get('courts') !== '0'; // poils plus courts sur le museau et sous les pattes
const TUILES = FINS ? 60.0 : 40.0;
// Fond : × 0,43 sous le gris, × 0,87 sous le blanc (Blender : 0,35 et 0,70 au lieu de 0,6 uniforme, ici rapportés au 0,74
// d'avant), selon la clarté de la texture × couleur de sommet (gris de la texture ≈ 0,15, blanc ≈ 0,76, en linéaire) ;
// sur la peau et sur les couches du bas (la première couche cache presque toute la peau).
const PEAU_GRIS = 0.43;
const PEAU_BLANC = 0.87;
const CLARTE_GRIS = 0.15;
const CLARTE_BLANC = 0.75;
const RACCOURCI = 0.4; // museau (jusqu'à 0,22 de la hauteur du nez, fondu jusqu'à 0,32) et dessous des pattes (0,07, fondu 0,12)
const longueur = { value: 0.012 }; // partagée par toutes les couches
let texPoils = null;
function texturePoils() {
  if (!texPoils) {
    texPoils = new THREE.TextureLoader().load(new URL('poils.png', RACINE).href);
    texPoils.wrapS = texPoils.wrapT = THREE.RepeatWrapping;
    texPoils.colorSpace = THREE.NoColorSpace;
    texPoils.anisotropy = 4;
  }
  return texPoils;
}
// Repères du raccourci (dans la géométrie au repos) : hauteur, bas des pattes, bout du nez (le point le plus en avant de
// la tête ; l'avant est +z, le haut +y).
function repereCourt(geo) {
  const a = geo.attributes.position;
  let ymin = Infinity; let ymax = -Infinity;
  for (let i = 0; i < a.count; i++) { const y = a.getY(i); if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
  const h = ymax - ymin;
  const nez = new THREE.Vector3();
  let zmax = -Infinity;
  for (let i = 0; i < a.count; i++) {
    if (a.getY(i) > ymin + 0.45 * h && a.getZ(i) > zmax) { zmax = a.getZ(i); nez.fromBufferAttribute(a, i); }
  }
  return { nez, h, ymin };
}
// base : la texture du corps ({ map, normalMap }, version 8) ; chaque couche la garde, sinon le corps serait blanc.
// court : repères du raccourci (repereCourt), pour la fourrure du corps seulement ; null = même longueur partout.
function matierePoils(t, base = null, court = null) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, map: base?.map || null, normalMap: base?.normalMap || null });
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = { value: t }; s.uniforms.uLong = longueur; s.uniforms.uPoils = { value: texturePoils() }; s.uniforms.uTuiles = { value: TUILES };
    s.uniforms.uCourt = { value: court ? RACCOURCI : 0 }; s.uniforms.uNez = { value: court ? court.nez : new THREE.Vector3() };
    s.uniforms.uH = { value: court ? court.h : 1 }; s.uniforms.uYmin = { value: court ? court.ymin : 0 };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _poils;\nuniform float uT;\nuniform float uLong;\nuniform float uCourt;\nuniform vec3 uNez;\nuniform float uH;\nuniform float uYmin;\nvarying vec3 vBase;\nvarying vec3 vBN;\nvarying float vPo;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vBase = position; vBN = normal; vPo = _poils;
  float fh = uLong * _poils * uT;
  if (uCourt > 0.0) {
    float face = clamp((0.32 - distance(position, uNez) / uH) / 0.10, 0.0, 1.0);
    float pattes = clamp((0.12 - (position.y - uYmin) / uH) / 0.05, 0.0, 1.0);
    fh *= 1.0 - uCourt * max(face, pattes);
  }
  vec3 peigne = normalize(vec3(0.0, -0.45, -0.55));
  vec3 onde = vec3(sin(dot(position, vec3(311.0, 173.0, 97.0))), sin(dot(position, vec3(131.0, 293.0, 211.0))), sin(dot(position, vec3(257.0, 89.0, 307.0))));
  transformed += normal * fh + peigne * fh * 0.7 * uT + onde * fh * 0.5 * uT;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uT;\nuniform float uTuiles;\nuniform sampler2D uPoils;\nvarying vec3 vBase;\nvarying vec3 vBN;\nvarying float vPo;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  vec3 an = abs(vBN);
  vec2 uvp = (an.x > an.y && an.x > an.z) ? vBase.zy : ((an.y > an.z) ? vBase.xz : vBase.xy);
  vec4 pz = texture2D(uPoils, uvp * uTuiles);
  float jarre = step(uT / (0.70 + 0.30 * pz.g), pz.r);
  float duvet = step(uT / (0.45 + 0.30 * pz.a), pz.b);
  if (max(jarre, duvet) < 0.5 || vPo < 0.02) discard;
  // couches vues par la tranche (bord de la silhouette) : effacées peu à peu, sinon on voit des marches
  float face = abs(dot(normalize(vNormal), normalize(vViewPosition)));
  if (face < 0.08 + 0.42 * uT) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  // le fond du pelage (les couches du bas, qui cachent la peau) : sombre sous le gris, clair sous le blanc (?fond=0 : 0,74)
  float racine = ${FOND ? `mix(${PEAU_GRIS.toFixed(3)}, ${PEAU_BLANC.toFixed(3)}, smoothstep(${CLARTE_GRIS.toFixed(3)}, ${CLARTE_BLANC.toFixed(3)}, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))))` : '0.74'};
  diffuseColor.rgb *= mix(racine, 1.12, uT);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.08 * uT);   // pointes à peine éclaircies : les gris restent lisibles
  float bord = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
  diffuseColor.rgb += vec3(0.06) * uT * bord * bord;   // halo doux au bord : la lumière passe dans le duvet`);
  };
  m.customProgramCacheKey = () => `poils${m.map ? 'T' : ''}${m.normalMap ? 'N' : ''}`;
  return m;
}

// ---------- La couronne de fleurs (tenue « couronne » : le feuillage et 24 fleurs « fleur_01 » à « fleur_24 ») ----------
// Les pétales (attribut _petale = 1, blancs dans le fichier) prennent la couleur de la fleur offerte ; le cœur reste jaune.
// La géométrie d'une fleur est partagée par les lapins de l'accueil et du coin : la k-ième fleur a la même couleur partout.
function teindrePetales(geo, couleur) {
  const col = geo.attributes.color;
  const pet = geo.attributes._petale;
  if (!col || !pet || geo.userData.teinte === couleur) return;
  if (!geo.userData.origine) {
    geo.userData.origine = new Float32Array(col.count * 3);
    for (let i = 0; i < col.count; i++) geo.userData.origine.set([col.getX(i), col.getY(i), col.getZ(i)], i * 3);
  }
  const c = new THREE.Color(couleur);
  const o = geo.userData.origine;
  for (let i = 0; i < col.count; i++) {
    if (pet.getX(i) > 0.5) col.setXYZ(i, o[i * 3] * c.r, o[i * 3 + 1] * c.g, o[i * 3 + 2] * c.b);
  }
  col.needsUpdate = true;
  geo.userData.teinte = couleur;
}

// ---------- Le lapin ----------
// secours : le groupe du lapin procédural (construireLapin de js/maison.js), déjà dans la scène ; c'est aussi la zone de
// toucher (ses maillages restent touchables même cachés) et il donne la place et l'échelle (son facteur e).
// Options : calme, tenues (liste), nuit (accueil : la lumière de nuit de la maison), couches (de poils ; 0 sur l'accueil),
// teinte (balance des blancs de la fourrure), vie (le coin : regard, gestes spontanés, sommeil de la nuit, défilé).
export function creerLapin(secours, { calme = false, tenues = [], nuit = false, couches = 0, teinte = null, vie = false } = {}) {
  const S = secours.userData;
  // Place de la variante et facteur e, pris avant toute animation du lapin procédural.
  const place = { p: secours.position.clone(), ry: secours.rotation.y, e: secours.scale.x };
  let modele = null; // { racine, melangeur, actions, os, haltere, enCours, clip, finClip, cligneDans, tenues, ... }
  const enAttente = { clip: 'repos', figee: null, entrer: false };
  let touches = [];
  let nbCouches = couches;
  let habillage = Promise.resolve();
  const avecPoils = []; // { base, couches: [], tex }
  const regard = { yaw: 0, pitch: 0, cYaw: 0, cPitch: 0, actif: false };
  let fleurs = []; // couleurs des fleurs de la couronne, dans l'ordre des jours

  // Un geste de la personne (toucher, caresse, doigt dans la pièce) : il ne fait rien de lui-même pendant un moment.
  function interagir() {
    if (!modele) return;
    modele.depuisGeste = 0;
    modele.attente = SPONTANE_MIN + Math.random() * (SPONTANE_MAX - SPONTANE_MIN);
  }

  const interface_ = {
    get objet() { return secours; },
    get modele() { return Boolean(modele); },
    get endormi() { return Boolean(modele && modele.clip === 'dort'); },
    // Joue un clip ; renvoie sa durée en secondes (Infinity pour une boucle).
    jouer(nom) {
      interagir();
      if (!modele) return S.jouer ? S.jouer(nom) : 0;
      return jouerModele(nom);
    },
    toucher() {
      interagir();
      const m = performance.now();
      touches = touches.filter((t) => m - t < TROIS_TOUCHERS * 1000);
      touches.push(m);
      if (!modele) return S.toucher();
      // Il dort : le toucher le réveille, rien d'autre.
      if (modele.clip === 'dort') {
        touches = [];
        reveillerModele();
        return 'reveil';
      }
      // Pendant l'haltère, les touchers ne l'interrompent pas (comme le lapin procédural).
      if (modele.clip === 'haltere' && modele.finClip > 0.25) return 'haltere';
      if (touches.length >= 3) {
        touches = [];
        jouerModele('haltere');
        return 'haltere';
      }
      jouerModele('bond');
      return 'bond';
    },
    animer(dt) {
      if (!modele) return S.animer(dt);
      animerModele(dt);
    },
    figer(pose) {
      if (!modele) return S.figer(pose);
      figerModele(pose);
    },
    etat() {
      if (!modele) return { ...S.etat(), modele: false };
      return { modele: true, clip: modele.clip, bond: modele.clip === 'bond', haltere: modele.clip === 'haltere', endormi: modele.clip === 'dort', couches: nbCouches,
        regard: { yaw: regard.yaw, pitch: regard.pitch } };
    },
    // Point d'attache (os du modèle, ou repère du lapin procédural) : bouche, tete_haut, cou.
    attache(nom) {
      return (modele && modele.os[nom]) || S.attaches?.[nom] || secours;
    },
    // Tenues (s2, s3, s4, noeud) : chargées si elles sont livrées ; sinon rien.
    porter(liste) {
      tenues = liste;
      if (modele) habillage = habiller();
    },
    // La fleur qu'il offre (dernier palier de la confiance) : visible devant lui, pétales dans cette couleur.
    fleurOfferte(couleur) {
      if (!modele) { enAttente.fleur = couleur; return; }
      offrirFleurModele(couleur);
    },
    get aUneFleur() { return Boolean(modele?.fleur?.visible || enAttente.fleur); },
    // La fleur offerte, posée devant lui (pour la toucher), ou null.
    get objetFleur() { return modele?.fleur?.visible ? modele.fleur : null; },
    // Les fleurs de la couronne (couleurs, dans l'ordre des jours ; js/couronne.js) : la k-ième allume « fleur_k ».
    couronne(liste) {
      fleurs = liste.slice();
      peindreCouronne();
    },
    // Nombre de couches de poils (le coin descend de 16 à 12 si le téléphone peine).
    couches(n) {
      if (n === nbCouches) return;
      nbCouches = n;
      if (modele) regler(nbCouches);
    },
    // Arrivée dans le coin : la nuit il dort ; avec une tenue jamais montrée, le défilé ; sinon le repos.
    entrer() {
      regard.actif = false;
      if (!modele) { enAttente.entrer = true; enAttente.clip = 'repos'; enAttente.figee = null; return; }
      interagir();
      entrerModele();
    },
    // Le doigt (ou la souris) dans la pièce, pas sur lui : il le suit des yeux (coin seulement ; pas en mode calme).
    regarder(ndc, camera) {
      interagir();
      if (!modele || !vie || calme) return;
      viser(ndc, camera);
    },
    oublierRegard() { regard.actif = false; },
    reveiller() {
      interagir();
      if (modele && modele.clip === 'dort') reveillerModele();
    },
    // Le défilé (il s'ébroue, puis montre sa tenue) ; servira aussi à la penderie.
    defile() {
      interagir();
      if (!modele) return 0;
      return jouerModele('defile');
    },
  };

  // ---------- Fourrure : les couches (banc d'essai) ----------
  function regler(nb) {
    for (const p of avecPoils) {
      for (const c of p.couches) { c.parent.remove(c); c.material.dispose(); }
      p.couches = [];
      for (let k = 1; k <= nb; k++) {
        const mat = matierePoils(k / nb, p.tex, p.court);
        if (teinte && p.base.name === 'fourrure') mat.color.copy(teinte);
        const c = new THREE.SkinnedMesh(p.base.geometry, mat);
        c.bind(p.base.skeleton, p.base.bindMatrix);
        c.position.copy(p.base.position); c.quaternion.copy(p.base.quaternion); c.scale.copy(p.base.scale);
        c.frustumCulled = false; c.renderOrder = k;
        p.base.parent.add(c); p.couches.push(c);
      }
    }
  }
  function fourrer(mesh) {
    if (!mesh.isSkinnedMesh || !mesh.geometry.attributes._poils) return;
    // Texture du corps (version 8 : couleur et relief des mèches) ; la couleur de sommet la multiplie (blanche sur le corps).
    const tex = { map: mesh.material?.map || null, normalMap: mesh.material?.normalMap || null };
    // La peau sous la fourrure, dans l'ombre, seulement s'il y a des couches : sombre sous le gris (× 0,43), claire sous le
    // blanc (× 0,87), comme au fond d'un vrai pelage (?fond=0 : × 0,74 partout) ; sans couches, le corps garde sa couleur.
    // Une tenue garde sa matière (seul le pompon du bonnet a des poils).
    if (mesh.name === 'fourrure' && !nuit) {
      const fond = nbCouches > 0 && FOND;
      const peau = nbCouches > 0 && !FOND ? new THREE.Color(0.74, 0.74, 0.74) : new THREE.Color(1, 1, 1);
      if (teinte) peau.multiply(teinte);
      mesh.material = new THREE.MeshStandardMaterial({ vertexColors: true, color: peau, roughness: 0.92, map: tex.map, normalMap: tex.normalMap });
      if (fond) {
        mesh.material.onBeforeCompile = (s) => {
          s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float clarte = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb *= mix(${PEAU_GRIS.toFixed(3)}, ${PEAU_BLANC.toFixed(3)}, smoothstep(${CLARTE_GRIS.toFixed(3)}, ${CLARTE_BLANC.toFixed(3)}, clarte));`);
        };
        mesh.material.customProgramCacheKey = () => 'peau-fond';
      }
    }
    mesh.frustumCulled = false;
    // Raccourci du museau et des pattes : la fourrure du corps seulement (pas le pompon d'une tenue).
    const court = COURTS && mesh.name === 'fourrure' ? repereCourt(mesh.geometry) : null;
    avecPoils.push({ base: mesh, couches: [], tex, court });
  }
  function retirerPoils(mesh) {
    const i = avecPoils.findIndex((p) => p.base === mesh);
    if (i < 0) return;
    for (const c of avecPoils[i].couches) { c.parent.remove(c); c.material.dispose(); }
    avecPoils.splice(i, 1);
  }
  // Accueil : la lumière de nuit de la maison (couleur de sommet et texture du corps, ou la couleur de la matière) ;
  // reflets des yeux allumés.
  function matiereNuit(mesh) {
    const nom = mesh.material?.name || '';
    if (nom === 'reflet') mesh.material = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    else if (mesh.geometry.attributes.color) mesh.material = materiauNuitSquelette(null, mesh.material?.map || null);
    else mesh.material = materiauNuitSquelette(mesh.material?.color || null);
  }

  // ---------- Le modèle de Blender ----------
  async function monter() {
    const m = await lireManifeste();
    if (!m.lapin) return;
    const gltf = await charger('lapin');
    if (!gltf || !secours.parent) return;
    const { clone } = await import('three/addons/utils/SkeletonUtils.js');
    const racine = clone(gltf.scene);
    racine.name = 'lapin-modele';
    // Même place, même orientation et même facteur e que le lapin procédural (le modèle est à son échelle avant e).
    racine.position.copy(place.p);
    racine.rotation.y = place.ry;
    racine.scale.setScalar(place.e);
    secours.parent.add(racine);
    let langue = null;
    racine.traverse((o) => { if (o.isMesh && o.material?.name === 'langue') langue = o; });
    if (langue) langue.visible = false;
    racine.traverse((o) => {
      if (o.isSkinnedMesh) o.frustumCulled = false;
      if (nuit && o.isMesh) matiereNuit(o);
      fourrer(o);
    });
    const haltere = racine.getObjectByName('objet_haltere');
    if (haltere) haltere.visible = false;
    // La fleur qu'il offre au dernier palier de la confiance : cachée tant qu'elle n'est pas offerte (l'os « fleur » la pose
    // devant lui dans tous les clips). La langue ne se montre que pendant « leche ».
    const fleur = racine.getObjectByName('objet_fleur');
    if (fleur) fleur.visible = false;
    // Le lapin procédural se cache (il reste la zone de toucher) ; son ombre de contact reste.
    secours.traverse((o) => { if (o.isMesh && o.name !== 'ombre') o.material.visible = false; });
    const melangeur = new THREE.AnimationMixer(racine);
    const actions = {};
    for (const c of gltf.animations) {
      const clip = c.clone();
      // « cligne » ne commande que les paupières (il se joue par-dessus) ; caresse, dort, etale, reveil, flop, plaisir, clin
      // et leche commandent tout (les yeux compris) ; les autres laissent les paupières libres.
      if (clip.name === 'cligne') clip.tracks = clip.tracks.filter((t) => t.name.startsWith('paupiere'));
      else if (!GARDE_YEUX.has(clip.name)) clip.tracks = clip.tracks.filter((t) => !t.name.startsWith('paupiere'));
      actions[clip.name] = melangeur.clipAction(clip);
    }
    const os = {};
    for (const n of ['bouche', 'tete_haut', 'cou', 'tete', 'fleur']) os[n] = racine.getObjectByName(n);
    modele = { racine, melangeur, actions, os, haltere, fleur, langue, enCours: null, clip: null, finClip: 0, cligneDans: 3 + Math.random() * 3, tenues: new Map(),
      depuisGeste: 0, attente: SPONTANE_MIN + Math.random() * (SPONTANE_MAX - SPONTANE_MIN), dernierGeste: null };
    melangeur.addEventListener('finished', (e) => { if (e.action !== actions.cligne && !calme) retourRepos(); });
    regler(nbCouches);
    habillage = habiller();
    if (enAttente.fleur) offrirFleurModele(enAttente.fleur);
    if (enAttente.figee) figerModele(enAttente.figee);
    else if (enAttente.entrer) entrerModele();
    else jouerModele(enAttente.clip);
  }

  function voirHaltere(nom) {
    if (modele.haltere) modele.haltere.visible = nom === 'haltere';
    if (modele.langue) modele.langue.visible = nom === 'leche';
  }
  // La fleur offerte : ses pétales (attribut _petale) dans la couleur donnée, puis elle reste visible devant lui.
  function offrirFleurModele(couleur) {
    enAttente.fleur = null;
    if (!modele.fleur) return;
    teindrePetales(modele.fleur.geometry, couleur);
    modele.fleur.visible = true;
    if (calme) { remettreFleur(); placerFleur(); }
  }
  // L'os de la fleur rapproché de lui (FLEUR_PRES), une fois la fleur lâchée. Comme pour le regard, la valeur animée est
  // remise avant chaque mise à jour du mélangeur (il n'écrit un os que si sa valeur a changé).
  function remettreFleur() {
    const o = modele.os.fleur;
    if (o?.userData.anim) { o.position.copy(o.userData.anim); o.scale.copy(o.userData.animS); o.userData.anim = null; }
  }
  function placerFleur() {
    const o = modele.os.fleur;
    if (!o || !modele.fleur?.visible) return;
    let w = 1;
    if (modele.clip === 'offre' && modele.actions.offre) w = THREE.MathUtils.smoothstep(modele.actions.offre.time, OFFRE_LACHE, OFFRE_LACHE + 0.25);
    o.userData.anim = o.position.clone();
    o.userData.animS = o.scale.clone();
    o.position.addScaledVector(FLEUR_PRES, w);
    o.scale.multiplyScalar(1 + (FLEUR_POSEE - 1) * w);
  }

  function retourRepos() {
    const { actions } = modele;
    if (!actions.repos) return;
    if (modele.clip === 'repos' && modele.enCours === actions.repos) return;
    if (modele.enCours && modele.enCours !== actions.repos) modele.enCours.fadeOut(0.25);
    actions.repos.reset().setLoop(THREE.LoopRepeat, Infinity).setEffectiveWeight(1).fadeIn(0.25).play();
    modele.enCours = actions.repos;
    modele.clip = 'repos';
    modele.finClip = Infinity;
    voirHaltere('repos');
  }

  function jouerModele(nom) {
    if (!modele) { enAttente.clip = nom; enAttente.figee = null; return 0; }
    const { actions } = modele;
    const a = actions[nom];
    if (!a) return 0;
    if (nom === 'cligne') {
      // Le clignement se joue par-dessus le clip en cours (pas en mode calme ni pendant un clip qui commande les yeux).
      if (calme || GARDE_YEUX.has(modele.clip)) return 0;
      a.reset().setLoop(THREE.LoopOnce, 1).setEffectiveWeight(1).play();
      return a.getClip().duration;
    }
    const duree = a.getClip().duration;
    if (calme) {
      // Mode calme : la pose du geste, figée, sans mouvement ni fondu ; le repos est la pose de départ.
      figerModele(nom);
      modele.finClip = nom === 'repos' || EN_BOUCLE.has(nom) ? Infinity : duree;
      return modele.finClip;
    }
    if (nom === 'repos') { retourRepos(); return Infinity; }
    if (EN_BOUCLE.has(nom) && modele.clip === nom) return Infinity;
    if (modele.enCours && modele.enCours !== actions.repos && modele.enCours !== a) modele.enCours.fadeOut(0.2);
    a.reset();
    if (EN_BOUCLE.has(nom)) a.setLoop(THREE.LoopRepeat, Infinity); else a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = false;
    a.setEffectiveWeight(1).fadeIn(0.2).play();
    if (actions.repos && a !== actions.repos) actions.repos.fadeOut(0.2);
    modele.enCours = a;
    modele.clip = nom;
    modele.finClip = EN_BOUCLE.has(nom) ? Infinity : duree;
    voirHaltere(nom);
    return modele.finClip;
  }

  // ---------- La nuit, l'arrivée, le défilé ----------
  function dormir() {
    regard.actif = false;
    jouerModele('dort');
  }
  function reveillerModele() {
    // Mode calme : réveillé sans animation (la pose de repos).
    if (calme) { figerModele('repos'); return; }
    jouerModele('reveil');
  }
  async function entrerModele() {
    enAttente.entrer = false;
    if (vie && estNuit()) { dormir(); return; }
    jouerModele('repos');
    if (!vie) return;
    // Une tenue portée pour la première fois : le défilé, une seule fois par tenue.
    await habillage;
    if (!modele || modele.clip !== 'repos') return;
    const vues = tenuesVues();
    const nouvelles = [...modele.tenues].filter(([n, morceaux]) => morceaux.length && !vues.has(n)).map(([n]) => n);
    if (!nouvelles.length) return;
    marquerVues(nouvelles);
    jouerModele('defile');
  }
  // Le coin, sans toucher : la nuit il se rendort au bout de 90 s ; sinon, de temps en temps, un geste à lui.
  function vivre(dt) {
    modele.depuisGeste += dt;
    if (modele.clip !== 'repos') return;
    if (estNuit() && modele.depuisGeste >= RENDORMIR) { dormir(); return; }
    if (calme) return;
    modele.attente -= dt;
    if (modele.attente > 0) return;
    modele.attente = SPONTANE_MIN + Math.random() * (SPONTANE_MAX - SPONTANE_MIN);
    const possibles = SPONTANES.filter(([n]) => n !== modele.dernierGeste && modele.actions[n]);
    const total = possibles.reduce((s, [, p]) => s + p, 0);
    let r = Math.random() * total;
    const choisi = possibles.find(([, p]) => (r -= p) < 0) || possibles[possibles.length - 1];
    if (!choisi) return;
    modele.dernierGeste = choisi[0];
    jouerModele(choisi[0]);
  }

  // ---------- Le regard qui suit le doigt (banc d'essai) : le cou (40 %) et la tête (60 %) tournent vers le point ----------
  const _ray = new THREE.Raycaster();
  const _plan = new THREE.Plane();
  const _v = new THREE.Vector3();
  const _t = new THREE.Vector3();
  const _n = new THREE.Vector3();
  function viser(ndc, camera) {
    const tete = modele.os.tete;
    if (!tete) return;
    _ray.setFromCamera(ndc, camera);
    tete.getWorldPosition(_v);
    // Un plan face à la caméra, un peu devant la tête (0,12 à l'échelle du modèle).
    const ech = modele.racine.getWorldScale(_t).x;
    _plan.setFromNormalAndCoplanarPoint(camera.getWorldDirection(_n).negate(), _v.clone().addScaledVector(_n, 0.12 * ech));
    if (!_ray.ray.intersectPlane(_plan, _t)) return;
    modele.racine.worldToLocal(_t);
    modele.racine.worldToLocal(_v);
    const d = _t.sub(_v);
    regard.cYaw = THREE.MathUtils.clamp(Math.atan2(d.x, d.z), -0.6, 0.6);
    regard.cPitch = THREE.MathUtils.clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.35, 0.35);
    regard.actif = true;
  }
  const _q0 = new THREE.Quaternion();
  const _q1 = new THREE.Quaternion();
  const _qr = new THREE.Quaternion();
  const _e = new THREE.Euler(0, 0, 0, 'YXZ');
  function tournerOs(nom, f) {
    const os = modele.os[nom];
    if (!os || !os.parent) return;
    modele.racine.getWorldQuaternion(_q0);
    os.parent.getWorldQuaternion(_q1);
    os.userData.anim = os.quaternion.clone(); // remis avant la prochaine mise à jour du mélangeur
    const pm = _q0.invert().multiply(_q1); // repère du parent, dans celui du modèle
    _qr.setFromEuler(_e.set(regard.pitch * f, regard.yaw * f, 0));
    os.quaternion.premultiply(pm.clone().invert().multiply(_qr).multiply(pm));
    os.updateMatrixWorld(true);
  }
  // Le mélangeur n'écrit un os que si sa valeur animée a changé : sans cette remise, la rotation du regard s'ajouterait
  // à elle-même d'une image à l'autre (la tête tournerait sur elle-même).
  function remettreRegard() {
    for (const nom of ['cou', 'tete']) {
      const os = modele.os[nom];
      if (os?.userData.anim) { os.quaternion.copy(os.userData.anim); os.userData.anim = null; }
    }
  }
  function appliquerRegard(dt) {
    // Couché (dort, étalé, flop), il ne tourne pas la tête vers le doigt : le cou se tordrait. Pendant « offre » non plus :
    // la fleur tenue dans sa bouche ne suivrait pas la tête.
    const libre = vie && !calme && !['dort', 'etale', 'flop', 'offre'].includes(modele.clip);
    const actif = regard.actif && libre;
    const cy = actif ? regard.cYaw : 0;
    const cp = actif ? regard.cPitch : 0;
    const k = 1 - Math.exp(-dt * (actif ? 9 : 4));
    regard.yaw += (cy - regard.yaw) * k;
    regard.pitch += (cp - regard.pitch) * k;
    if (Math.abs(regard.yaw) + Math.abs(regard.pitch) < 1e-4) return;
    modele.racine.updateMatrixWorld(true);
    tournerOs('cou', 0.4);
    tournerOs('tete', 0.6);
  }

  function animerModele(dt) {
    if (calme) {
      // Poses figées : un geste montré le temps de sa durée, puis la pose de repos ; aucun clignement ni regard.
      if (Number.isFinite(modele.finClip)) {
        modele.finClip -= dt;
        if (modele.finClip <= 0) jouerModele('repos');
      }
      if (vie) vivre(dt);
      return;
    }
    remettreRegard();
    remettreFleur();
    modele.melangeur.update(dt);
    appliquerRegard(dt);
    placerFleur();
    if (Number.isFinite(modele.finClip)) modele.finClip -= dt;
    // Clignement automatique toutes les 3 à 6 s, sauf pendant un clip qui commande les yeux.
    modele.cligneDans -= dt;
    if (modele.cligneDans < 0 && !GARDE_YEUX.has(modele.clip) && modele.actions.cligne) {
      modele.actions.cligne.reset().setLoop(THREE.LoopOnce, 1).setEffectiveWeight(1).play();
      modele.cligneDans = 3 + Math.random() * 3;
    }
    if (vie) vivre(dt);
  }

  function figerModele(pose) {
    if (!modele) { enAttente.figee = pose; return; }
    const a = modele.actions[pose] || modele.actions.repos;
    remettreRegard();
    remettreFleur();
    modele.melangeur.stopAllAction();
    if (!a) return;
    a.reset().setLoop(THREE.LoopOnce, 1).setEffectiveWeight(1).play();
    a.time = pose === 'repos' ? 0 : a.getClip().duration * 0.5;
    a.paused = true;
    modele.melangeur.update(0);
    placerFleur();
    modele.enCours = a;
    modele.clip = pose;
    modele.finClip = Infinity;
    voirHaltere(pose);
  }

  // ---------- Tenues : même squelette, rattachées par le nom des os (banc d'essai) ----------
  function rattacher(gt, nom) {
    const morceaux = [];
    gt.scene.traverse((o) => { if (o.isSkinnedMesh) morceaux.push(o); });
    const portes = [];
    const parent = modele.racine.getObjectByName('fourrure').parent;
    for (const m0 of morceaux) {
      const os = m0.skeleton.bones.map((b) => modele.racine.getObjectByName(b.name));
      if (os.some((b) => !b)) { console.warn(`lapin : tenue ${nom} : un os manque`); continue; }
      const m = m0.clone();
      const sq = new THREE.Skeleton(os, m0.skeleton.boneInverses);
      parent.add(m); m.bind(sq, m0.bindMatrix); m.frustumCulled = false;
      if (nuit) matiereNuit(m);
      else if (m0.material) { m.material = m0.material.clone(); m.material.vertexColors = true; }
      if (m.geometry.attributes._poils) fourrer(m);
      portes.push(m);
    }
    return portes;
  }
  // La couronne portée : une fleur visible par fleur offerte, les pétales dans sa couleur ; les autres places cachées.
  function peindreCouronne() {
    for (const m of modele?.tenues.get('couronne') || []) {
      const r = /^fleur_(\d+)$/.exec(m.name);
      if (!r) continue;
      const c = fleurs[Number(r[1]) - 1];
      m.visible = Boolean(c);
      if (c) teindrePetales(m.geometry, c);
    }
  }
  async function habiller() {
    const m = await lireManifeste();
    if (!modele) return;
    // Seules les tenues annoncées par le manifeste sont demandées : une tenue absente n'est jamais chargée.
    const voulues = new Set(tenues.filter((n) => m.tenues?.[n]));
    for (const [n, morceaux] of modele.tenues) {
      if (voulues.has(n)) continue;
      for (const o of morceaux) { retirerPoils(o); o.removeFromParent(); }
      modele.tenues.delete(n);
    }
    for (const n of voulues) {
      if (modele.tenues.has(n)) continue;
      modele.tenues.set(n, []);
      const gt = await charger(`tenue-${n}`);
      if (!gt || !modele.tenues.has(n)) continue;
      const portes = rattacher(gt, n);
      modele.tenues.set(n, portes);
      if (n === 'couronne') peindreCouronne();
      if (portes.some((o) => avecPoils.some((p) => p.base === o))) regler(nbCouches);
    }
  }

  monter().catch((e) => console.warn('lapin : modèle non monté', e));
  return interface_;
}
