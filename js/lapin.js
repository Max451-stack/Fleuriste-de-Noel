// Le lapin du fleuriste : le modèle de Blender (assets/lapin/lapin.glb : deux maillages sur un squelette, « fourrure »
// et « details », un objet « objet_haltere », 8 clips) s'il est livré, sinon le lapin procédural de js/maison.js, qui sert
// de secours. Une seule interface pour l'accueil et le coin du lapin : jouer(nom), toucher(), animer(dt), figer(pose),
// etat(), plus attache(nom), porter(tenues) et couches(n).
//
// La fourrure en couches, le tri des pistes des clips, le clignement, l'haltère et le rattachement des tenues reprennent
// le code du banc d'essai du 1er décembre (poils « moyens », 16 couches).
// Ce qui est livré est annoncé dans assets/lapin/modeles.json (le site ne demande jamais un fichier absent).

import * as THREE from 'three';
import { materiauNuitSquelette } from './maison.js';

const RACINE = new URL('../assets/lapin/', import.meta.url);
const TROIS_TOUCHERS = 1.6; // secondes : trois touchers d'affilée font sortir l'haltère

// Garde-robe selon la semaine du calendrier : rien en semaine 1, puis une tenue par semaine ; le nœud à partir du 22
// (avec la toque de la semaine 4).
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

// ---------- Fourrure en couches (banc d'essai) ----------
const TUILES = 40.0;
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
function matierePoils(t) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = { value: t }; s.uniforms.uLong = longueur; s.uniforms.uPoils = { value: texturePoils() }; s.uniforms.uTuiles = { value: TUILES };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _poils;\nuniform float uT;\nuniform float uLong;\nvarying vec3 vBase;\nvarying vec3 vBN;\nvarying float vPo;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vBase = position; vBN = normal; vPo = _poils;
  float fh = uLong * _poils * uT;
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
  if (max(jarre, duvet) < 0.5 || vPo < 0.02) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.rgb *= mix(0.74, 1.12, uT);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.14 * uT);
  float bord = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
  diffuseColor.rgb += vec3(0.10) * uT * bord * bord;   // halo doux au bord : la lumière passe dans le duvet`);
  };
  m.customProgramCacheKey = () => 'poils';
  return m;
}

// ---------- Le lapin ----------
// secours : le groupe du lapin procédural (construireLapin de js/maison.js), déjà dans la scène ; c'est aussi la zone de
// toucher (ses maillages restent touchables même cachés) et il donne la place et l'échelle (son facteur e).
// Options : calme, tenues (liste), nuit (accueil : la lumière de nuit de la maison), couches (de poils ; 0 sur l'accueil),
// teinte (balance des blancs de la fourrure sous une lumière très colorée, comme celle du coin).
export function creerLapin(secours, { calme = false, tenues = [], nuit = false, couches = 0, teinte = null } = {}) {
  const S = secours.userData;
  // Place de la variante et facteur e, pris avant toute animation du lapin procédural.
  const place = { p: secours.position.clone(), ry: secours.rotation.y, e: secours.scale.x };
  let modele = null; // { racine, melangeur, actions, os, haltere, enCours, clip, finClip, cligneDans, tenues }
  const enAttente = { clip: 'repos', figee: null };
  let touches = [];
  let nbCouches = couches;
  const avecPoils = []; // { base, couches: [] }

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
      return { modele: true, clip: modele.clip, bond: modele.clip === 'bond', haltere: modele.clip === 'haltere', couches: nbCouches };
    },
    // Point d'attache (os du modèle, ou repère du lapin procédural) : bouche, tete_haut, cou.
    attache(nom) {
      return (modele && modele.os[nom]) || S.attaches?.[nom] || secours;
    },
    // Tenues (s2, s3, s4, noeud) : chargées si elles sont livrées ; sinon rien (le nœud du lapin procédural reste en secours).
    porter(liste) {
      tenues = liste;
      if (modele) habiller();
    },
    // Nombre de couches de poils (le coin descend de 16 à 12 si le téléphone peine).
    couches(n) {
      if (n === nbCouches) return;
      nbCouches = n;
      if (modele) regler(nbCouches);
    },
  };

  // ---------- Fourrure : les couches (banc d'essai) ----------
  function regler(nb) {
    for (const p of avecPoils) {
      for (const c of p.couches) { c.parent.remove(c); c.material.dispose(); }
      p.couches = [];
      for (let k = 1; k <= nb; k++) {
        const mat = matierePoils(k / nb);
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
    // La peau sous la fourrure, dans l'ombre (× 0,74), seulement s'il y a des couches ; sans couches, le corps garde sa
    // couleur. Une tenue garde sa matière (seul le pompon du bonnet a des poils).
    if (mesh.name === 'fourrure' && !nuit) {
      const peau = nbCouches > 0 ? new THREE.Color(0.74, 0.74, 0.74) : new THREE.Color(1, 1, 1);
      if (teinte) peau.multiply(teinte);
      mesh.material = new THREE.MeshStandardMaterial({ vertexColors: true, color: peau, roughness: 0.92 });
    }
    mesh.frustumCulled = false;
    avecPoils.push({ base: mesh, couches: [] });
  }
  function retirerPoils(mesh) {
    const i = avecPoils.findIndex((p) => p.base === mesh);
    if (i < 0) return;
    for (const c of avecPoils[i].couches) { c.parent.remove(c); c.material.dispose(); }
    avecPoils.splice(i, 1);
  }
  // Accueil : la lumière de nuit de la maison (couleur de sommet, ou la couleur de la matière) ; reflets des yeux allumés.
  function matiereNuit(mesh) {
    const nom = mesh.material?.name || '';
    if (nom === 'reflet') mesh.material = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    else if (mesh.geometry.attributes.color) mesh.material = materiauNuitSquelette();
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
    racine.traverse((o) => {
      if (o.isSkinnedMesh) o.frustumCulled = false;
      if (nuit && o.isMesh) matiereNuit(o);
      fourrer(o);
    });
    const haltere = racine.getObjectByName('objet_haltere');
    if (haltere) haltere.visible = false;
    // Le lapin procédural se cache (il reste la zone de toucher) ; son ombre de contact reste.
    secours.traverse((o) => { if (o.isMesh && o.name !== 'ombre') o.material.visible = false; });
    const melangeur = new THREE.AnimationMixer(racine);
    const actions = {};
    for (const c of gltf.animations) {
      const clip = c.clone();
      // « cligne » ne commande que les paupières (il se joue par-dessus) ; « caresse » commande tout ;
      // les autres laissent les paupières libres.
      if (clip.name === 'cligne') clip.tracks = clip.tracks.filter((t) => t.name.startsWith('paupiere'));
      else if (clip.name !== 'caresse') clip.tracks = clip.tracks.filter((t) => !t.name.startsWith('paupiere'));
      actions[clip.name] = melangeur.clipAction(clip);
    }
    const os = {};
    for (const n of ['bouche', 'tete_haut', 'cou']) os[n] = racine.getObjectByName(n);
    modele = { racine, melangeur, actions, os, haltere, enCours: null, clip: null, finClip: 0, cligneDans: 3 + Math.random() * 3, tenues: new Map() };
    melangeur.addEventListener('finished', (e) => { if (e.action !== actions.cligne && !calme) retourRepos(); });
    regler(nbCouches);
    habiller();
    if (enAttente.figee) figerModele(enAttente.figee);
    else jouerModele(enAttente.clip);
  }

  function voirHaltere(nom) {
    if (modele.haltere) modele.haltere.visible = nom === 'haltere';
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
      // Le clignement se joue par-dessus le clip en cours (pas en mode calme ni pendant la caresse).
      if (calme || modele.clip === 'caresse') return 0;
      a.reset().setLoop(THREE.LoopOnce, 1).setEffectiveWeight(1).play();
      return a.getClip().duration;
    }
    const duree = a.getClip().duration;
    if (calme) {
      // Mode calme : la pose du geste, figée, sans mouvement ni fondu ; le repos est la pose de départ.
      figerModele(nom);
      modele.finClip = nom === 'repos' || nom === 'caresse' ? Infinity : duree;
      return modele.finClip;
    }
    if (nom === 'repos') { retourRepos(); return Infinity; }
    if (nom === 'caresse' && modele.clip === 'caresse') return Infinity;
    if (modele.enCours && modele.enCours !== actions.repos && modele.enCours !== a) modele.enCours.fadeOut(0.2);
    a.reset();
    if (nom === 'caresse') a.setLoop(THREE.LoopRepeat, Infinity); else a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = false;
    a.setEffectiveWeight(1).fadeIn(0.2).play();
    if (actions.repos && a !== actions.repos) actions.repos.fadeOut(0.2);
    modele.enCours = a;
    modele.clip = nom;
    modele.finClip = nom === 'caresse' ? Infinity : duree;
    voirHaltere(nom);
    return modele.finClip;
  }

  function animerModele(dt) {
    if (calme) {
      // Poses figées : un geste montré le temps de sa durée, puis la pose de repos ; aucun clignement.
      if (Number.isFinite(modele.finClip)) {
        modele.finClip -= dt;
        if (modele.finClip <= 0) jouerModele('repos');
      }
      return;
    }
    modele.melangeur.update(dt);
    if (Number.isFinite(modele.finClip)) modele.finClip -= dt;
    // Clignement automatique toutes les 3 à 6 s, sauf pendant la caresse.
    modele.cligneDans -= dt;
    if (modele.cligneDans < 0 && modele.enCours !== modele.actions.caresse && modele.actions.cligne) {
      modele.actions.cligne.reset().setLoop(THREE.LoopOnce, 1).setEffectiveWeight(1).play();
      modele.cligneDans = 3 + Math.random() * 3;
    }
  }

  function figerModele(pose) {
    if (!modele) { enAttente.figee = pose; return; }
    const a = modele.actions[pose] || modele.actions.repos;
    modele.melangeur.stopAllAction();
    if (!a) return;
    a.reset().setLoop(THREE.LoopOnce, 1).setEffectiveWeight(1).play();
    a.time = pose === 'repos' ? 0 : a.getClip().duration * 0.5;
    a.paused = true;
    modele.melangeur.update(0);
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
  async function habiller() {
    const m = await lireManifeste();
    if (!modele) return;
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
      if (portes.some((o) => avecPoils.some((p) => p.base === o))) regler(nbCouches);
    }
  }

  monter().catch((e) => console.warn('lapin : modèle non monté', e));
  return interface_;
}
