// Le lapin du fleuriste : le modèle de Blender (assets/lapin/lapin.glb : maillage à squelette, clips d'animation, morph
// targets) s'il est livré, sinon le lapin actuel de js/maison.js, qui sert de secours. Une seule interface pour l'accueil
// et le coin du lapin : jouer(nom), toucher(), animer(dt), figer(pose), etat(), plus attache(nom) et porter(tenues).
//
// Contrat du modèle (livré plus tard) :
//   clips : repos (en boucle), cligne, caresse (en boucle), binky, grignote, bond, haltere, renifle ;
//   morph targets : yeux_mi_clos, yeux_fermes, nez ;
//   points d'attache (os) : bouche, tete_haut, cou ;
//   tenues : assets/lapin/tenue-s2.glb, tenue-s3.glb, tenue-s4.glb, tenue-noeud.glb (même squelette).
// Ce qui est livré est annoncé dans assets/lapin/modeles.json (le site ne demande jamais un fichier absent : pas d'erreur
// dans la console tant que le modèle n'est pas là).

import * as THREE from 'three';

const RACINE = new URL('../assets/lapin/', import.meta.url);
const CLIPS = ['repos', 'cligne', 'caresse', 'binky', 'grignote', 'bond', 'haltere', 'renifle'];
const BOUCLES = new Set(['repos', 'caresse']);
const FONDU = 0.25; // secondes
const TROIS_TOUCHERS = 1.6; // secondes : trois touchers d'affilée font sortir l'haltère

// Garde-robe selon la semaine du calendrier : rien en semaine 1, puis une tenue par semaine ; le nœud à partir du 22.
export function tenuesDuJour(jour) {
  const t = [];
  if (jour >= 7 && jour <= 12) t.push('s2');
  else if (jour >= 13 && jour <= 18) t.push('s3');
  else if (jour >= 19) t.push('s4');
  if (jour >= 22) t.push('noeud');
  return t;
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

// Lumières pour le modèle sur l'accueil de nuit (les matières peintes de la maison n'en ont pas besoin) : lune froide,
// lumière chaude de la porte, ciel doux. Ajoutées seulement quand le modèle est là.
function lumieresNuit() {
  const g = new THREE.Group();
  g.name = 'lumieres-lapin';
  const lune = new THREE.DirectionalLight('#9FB0E0', 0.9);
  lune.position.set(-1.5, 4, 3);
  const porte = new THREE.PointLight('#FFC27A', 1.6, 2.5, 1.5);
  porte.position.set(-0.45, 0.45, 1.15);
  g.add(lune, porte, new THREE.HemisphereLight('#5A6A9A', '#2A2230', 0.6));
  return g;
}

// ---------- Le lapin ----------
// secours : le groupe du lapin actuel (construireLapin de js/maison.js), déjà dans la scène ; c'est aussi la zone de
// toucher (ses maillages restent touchables même cachés). Options : calme, tenues (liste), nuit (accueil : ajoute les
// lumières du modèle à la scène).
export function creerLapin(secours, { calme = false, tenues = [], nuit = false } = {}) {
  const S = secours.userData;
  let modele = null; // { racine, mixer, actions, morphs, os, clip, finClip, cligneDans }
  const enAttente = { clip: 'repos', figee: null };
  let touches = [];

  const interface_ = {
    get objet() { return secours; },
    get modele() { return Boolean(modele); },
    // Joue un clip ; renvoie sa durée en secondes (Infinity pour une boucle).
    jouer(nom) {
      if (!modele) return S.jouer ? S.jouer(nom) : 0;
      return jouerModele(nom);
    },
    toucher() {
      const m = performance.now();
      touches = touches.filter((t) => m - t < TROIS_TOUCHERS * 1000);
      touches.push(m);
      if (!modele) return S.toucher();
      // Pendant l'haltère, les touchers ne l'interrompent pas (comme le lapin actuel).
      if (modele.clip === 'haltere' && modele.finClip > FONDU) return 'haltere';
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
      return { modele: true, clip: modele.clip, bond: modele.clip === 'bond', haltere: modele.clip === 'haltere' };
    },
    // Point d'attache (os du modèle, ou repère du lapin actuel) : bouche, tete_haut, cou.
    attache(nom) {
      return (modele && modele.os[nom]) || S.attaches?.[nom] || secours;
    },
    // Tenues (s2, s3, s4, noeud) : chargées si elles sont livrées ; sinon rien (le nœud du lapin actuel reste en secours).
    porter(liste) {
      tenues = liste;
      if (modele) habiller();
    },
  };

  // ---------- Le modèle de Blender ----------
  async function monter() {
    const m = await lireManifeste();
    if (!m.lapin) return;
    const gltf = await charger('lapin');
    if (!gltf || !secours.parent) return;
    const { clone } = await import('three/addons/utils/SkeletonUtils.js');
    const racine = clone(gltf.scene);
    racine.name = 'lapin-modele';
    // Même place et même taille que le lapin actuel (sa boîte), sans toucher à sa forme.
    secours.updateMatrixWorld(true);
    const boite = new THREE.Box3().setFromObject(secours);
    const bm = new THREE.Box3().setFromObject(racine);
    const tS = boite.getSize(new THREE.Vector3());
    const tM = bm.getSize(new THREE.Vector3());
    const k = Math.max(tS.x, tS.z) / Math.max(1e-6, Math.max(tM.x, tM.z));
    racine.scale.setScalar(k);
    racine.position.copy(secours.position);
    racine.position.y = boite.min.y - bm.min.y * k;
    racine.rotation.y = secours.rotation.y;
    secours.parent.add(racine);
    racine.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    if (nuit && !secours.parent.getObjectByName('lumieres-lapin')) secours.parent.add(lumieresNuit());
    // Le lapin actuel se cache (il reste la zone de toucher).
    secours.traverse((o) => { if (o.isMesh) o.material.visible = false; });
    const mixer = new THREE.AnimationMixer(racine);
    const actions = {};
    for (const c of gltf.animations) {
      if (!CLIPS.includes(c.name)) continue;
      const a = mixer.clipAction(c);
      a.setLoop(BOUCLES.has(c.name) ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      a.clampWhenFinished = !BOUCLES.has(c.name);
      actions[c.name] = a;
    }
    const morphs = [];
    const os = {};
    racine.traverse((o) => {
      if (o.morphTargetDictionary) morphs.push(o);
      if (['bouche', 'tete_haut', 'cou'].includes(o.name)) os[o.name] = o;
    });
    modele = { racine, mixer, actions, morphs, os, squelettes: [], clip: null, finClip: 0, cligneDans: 2 + Math.random() * 3, cligne: -1, tenues: new Map() };
    racine.traverse((o) => { if (o.isSkinnedMesh) modele.squelettes.push(o.skeleton); });
    habiller();
    if (enAttente.figee) figerModele(enAttente.figee);
    else jouerModele(enAttente.clip);
  }

  function morph(nom, v) {
    for (const o of modele.morphs) {
      const i = o.morphTargetDictionary[nom];
      if (i !== undefined) o.morphTargetInfluences[i] = v;
    }
  }

  function jouerModele(nom) {
    if (!modele) { enAttente.clip = nom; return 0; }
    const a = modele.actions[nom];
    if (nom === 'cligne') {
      // Le clignement se superpose au clip en cours (clip « cligne » s'il existe, sinon le morph yeux_fermes).
      if (calme) return 0;
      if (a) { a.reset().play(); return a.getClip().duration; }
      modele.cligne = 0;
      return 0.18;
    }
    if (!a) return 0;
    const avant = modele.clip && modele.actions[modele.clip];
    a.reset();
    a.enabled = true;
    a.setEffectiveWeight(1);
    if (calme) {
      // Mode calme : la pose du geste, figée (au milieu du clip), sans mouvement.
      if (avant && avant !== a) avant.stop();
      a.play();
      a.time = a.getClip().duration * 0.5;
      a.paused = true;
    } else {
      a.play();
      if (avant && avant !== a) avant.crossFadeTo(a, FONDU, false);
      else a.fadeIn(FONDU);
    }
    modele.clip = nom;
    const d = BOUCLES.has(nom) ? Infinity : a.getClip().duration;
    modele.finClip = d;
    morph('yeux_mi_clos', nom === 'caresse' ? 1 : 0);
    return d;
  }

  function animerModele(dt) {
    if (calme) {
      modele.mixer.update(0);
      if (modele.clip && modele.clip !== 'repos' && Number.isFinite(modele.finClip)) {
        modele.finClip -= dt;
        if (modele.finClip <= 0) jouerModele('repos');
      }
      return;
    }
    modele.mixer.update(dt);
    // Un geste d'une durée finie revient au repos (fondu).
    if (modele.clip && !BOUCLES.has(modele.clip)) {
      modele.finClip -= dt;
      if (modele.finClip <= FONDU) jouerModele('repos');
    }
    // Clignement de temps en temps.
    modele.cligneDans -= dt;
    if (modele.cligneDans <= 0 && modele.clip !== 'caresse') {
      modele.cligneDans = 2.5 + Math.random() * 4;
      jouerModele('cligne');
    }
    if (modele.cligne >= 0) {
      modele.cligne += dt;
      const k = modele.cligne / 0.18;
      morph('yeux_fermes', Math.sin(Math.PI * Math.min(1, k)));
      if (k >= 1) { modele.cligne = -1; morph('yeux_fermes', 0); }
    }
    // Le nez frémit pendant qu'il renifle ou grignote (si le clip ne le fait pas lui-même).
    if (modele.clip === 'renifle' || modele.clip === 'grignote') morph('nez', 0.5 + 0.5 * Math.sin(performance.now() / 1000 * Math.PI * 10));
  }

  function figerModele(pose) {
    if (!modele) { enAttente.figee = pose; return; }
    const a = modele.actions[pose] || modele.actions.repos;
    modele.mixer.stopAllAction();
    if (!a) return;
    a.reset().play();
    a.time = pose === 'repos' ? 0 : a.getClip().duration * 0.5;
    a.paused = true;
    modele.mixer.update(0);
    modele.clip = pose;
    modele.finClip = Infinity;
  }

  // Tenues : maillages à squelette rattachés aux os du lapin (même nom), objets rigides suspendus à l'os de même nom.
  async function habiller() {
    const m = await lireManifeste();
    const voulues = new Set(tenues.filter((n) => m.tenues?.[n]));
    for (const [n, objets] of modele.tenues) {
      if (voulues.has(n)) continue;
      for (const o of objets) o.removeFromParent();
      modele.tenues.delete(n);
    }
    for (const n of voulues) {
      if (modele.tenues.has(n)) continue;
      modele.tenues.set(n, []);
      const gltf = await charger(`tenue-${n}`);
      if (!gltf || !modele.tenues.has(n)) continue;
      const osDe = new Map();
      for (const sq of modele.squelettes) for (const b of sq.bones) osDe.set(b.name, b);
      const objets = [];
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        if (o.isSkinnedMesh) {
          const c = o.clone();
          const os = o.skeleton.bones.map((b) => osDe.get(b.name) || b);
          c.bind(new THREE.Skeleton(os, o.skeleton.boneInverses), o.bindMatrix);
          modele.racine.add(c);
          objets.push(c);
        } else if (o.isMesh && o.parent && osDe.has(o.parent.name)) {
          const c = o.clone();
          osDe.get(o.parent.name).add(c);
          objets.push(c);
        }
      });
      modele.tenues.set(n, objets);
    }
  }

  monter().catch((e) => console.warn('lapin : modèle non monté', e));
  return interface_;
}
