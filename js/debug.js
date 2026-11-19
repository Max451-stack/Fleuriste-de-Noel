// Panneau de réglages en direct (?debug=1). Tous les réglages se changent à l'œil ;
// « copier les réglages » sort le JSON à enregistrer dans presets/.

import GUI from '../vendor/lil-gui/lil-gui.esm.min.js';
import { DAHLIA } from './palettes.js';
import { SILHOUETTES, MOTIFS } from './vase.js';
import { couleursVase } from './reglages.js';
import { ESPECES } from './fleurs.js';

export function ouvrirPanneau(r, { reconstruire, appliquerReglages, reconstruireVase, choisirVase, allerA, fleur }) {
  const gui = new GUI({ title: 'Réglages', width: 270 });
  window.__panneau = gui;
  const direct = () => appliquerReglages();
  const refaire = () => reconstruire();
  const refaireVase = () => reconstruireVase();
  if (window.innerWidth < 600) gui.close();

  // Fleurs : changer d'espèce recharge la page avec ?fleur=… ; « vase » revient à la scène du vase.
  const fF = gui.addFolder('Fleurs');
  const especes = { 'aucune (le vase)': '', ...Object.fromEntries(Object.entries(ESPECES).map(([cle, e]) => [e.nom, cle])) };
  const choix = { fleur: fleur || '' };
  fF.add(choix, 'fleur', especes).name('espèce').onChange((v) => allerA(v || null));
  fF.add(r, 'tailleAraignee', 0.3, 0.8, 0.01).name('araignée : envergure').onFinishChange(refaire);
  fF.add(r, 'araigneeTubes', 30, 200, 1).name('araignée : tubes').onFinishChange(refaire);
  fF.add(r, 'tailleAnemone', 0.15, 0.5, 0.01).name('anémone : coupe').onFinishChange(refaire);
  fF.add(r, 'tailleHellebore', 0.15, 0.5, 0.01).name('hellébore : coupe').onFinishChange(refaire);
  fF.add(r, 'tailleEchinops', 0.1, 0.35, 0.01).name('échinops : boule').onFinishChange(refaire);
  fF.add(r, 'tailleGomphrena', 0.05, 0.18, 0.005).name('gomphrena : boule').onFinishChange(refaire);
  fF.add(r, 'tailleScabieuse', 0.2, 0.6, 0.01).name('scabieuse : envergure').onFinishChange(refaire);
  fF.add(r, 'scabieusePetales', 6, 20, 1).name('scabieuse : pétales').onFinishChange(refaire);
  fF.add(r, 'hauteurBranche', 1.0, 2.6, 0.01).name('branche : hauteur').onFinishChange(refaire);
  fF.add(r, 'densiteBaies', 0.4, 2, 0.01).name('baies : densité').onFinishChange(refaire);
  fF.add(r, 'tailleFritillaire', 0.14, 0.4, 0.01).name('fritillaire : cloche').onFinishChange(refaire);
  fF.add(r, 'tailleAllium', 0.1, 0.35, 0.01).name('allium : globe').onFinishChange(refaire);
  fF.add(r, 'alliumFleurs', 30, 200, 1).name('allium : étoiles').onFinishChange(refaire);
  fF.add(r, 'tailleCraspedia', 0.05, 0.14, 0.005).name('craspedia : boule').onFinishChange(refaire);

  // Vase : silhouette, motif, couleurs (les couleurs se changent en direct, sans refaire le vase).
  const fV = gui.addFolder('Vase');
  const silhouettes = Object.fromEntries(Object.entries(SILHOUETTES).map(([cle, s]) => [s.nom, cle]));
  const motifs = Object.fromEntries(Object.entries(MOTIFS).map(([cle, nom]) => [nom, cle]));
  fV.add(r, 'vase', silhouettes).name('silhouette').onChange((v) => choisirVase(v));
  fV.add(r, 'vaseMotif', motifs).name('motif').onChange(refaireVase);
  fV.addColor(r, 'vaseCorps').name('corps').onChange(direct);
  fV.addColor(r, 'vaseMotifCouleur').name('motif (couleur)').onChange(direct);
  fV.addColor(r, 'vaseAccent').name('bandes et nervures').onChange(direct);
  fV.add({ palette: () => {
    Object.assign(r, couleursVase(r.ligne, r.vase));
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    direct();
  } }, 'palette').name('↺ couleurs de la ligne');
  fV.add(r, 'vaseVernis', 0, 1.5, 0.01).name('vernis (brillance)').onChange(direct);
  fV.add(r, 'vaseHauteur', 0.4, 1.2, 0.01).name('hauteur').onFinishChange(refaireVase);
  fV.add(r, 'vaseLargeur', 0.7, 1.3, 0.01).name('ventre').onFinishChange(refaireVase);
  fV.add(r, 'vaseCol', 0.6, 1.6, 0.01).name('col').onFinishChange(refaireVase);
  fV.add(r, 'irregularite', 0, 1.5, 0.01).name('irrégularité (tourneur)').onFinishChange(() => { reconstruire(); });

  fF.add(r, 'detailBouquet', 0.3, 1, 0.01).name('bouquet : détail').onFinishChange(refaire);

  const fP = gui.addFolder('Palette');
  fP.add(r, 'ligne', ['I', 'II', 'III', 'IV']).name('ligne du cabinet').onChange((l) => {
    Object.assign(r, { couleurExterieur: DAHLIA[l].exterieur, couleurCoeur: DAHLIA[l].coeur, couleurPointe: DAHLIA[l].pointe });
    Object.assign(r, couleursVase(l, r.vase));
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    refaire();
  });
  fP.addColor(r, 'couleurExterieur').name('extérieur').onFinishChange(refaire);
  fP.addColor(r, 'couleurCoeur').name('cœur').onFinishChange(refaire);
  fP.addColor(r, 'couleurPointe').name('pointes').onChange(direct);
  fP.add(r, 'profondeurBase', 0.3, 1, 0.01).name('base sombre').onChange(direct).onFinishChange(refaire);

  const fL = gui.addFolder('Lumière');
  fL.add(r, 'lumiereIntensite', 0, 2.5, 0.01).name('intensité').onChange(direct);
  fL.add(r, 'lumiereAzimut', -180, 180, 1).name('direction (°)').onChange(direct);
  fL.add(r, 'lumiereHauteur', 5, 89, 1).name('hauteur (°)').onChange(direct);
  fL.addColor(r, 'lumiereCouleur').name('couleur').onChange(direct);
  fL.add(r, 'ambiance', 0, 1.5, 0.01).name('ambiance').onChange(direct);
  fL.addColor(r, 'ciel').name('ambiance haut').onChange(direct);
  fL.addColor(r, 'sol').name('ambiance bas').onChange(direct);
  fL.add(r, 'enveloppe', 0, 1, 0.01).name('douceur').onChange(direct);
  fL.add(r, 'contreJour', 0, 1.5, 0.01).name('contre-jour').onChange(direct);
  fL.add(r, 'transparence', 0, 1.5, 0.01).name('transparence').onChange(direct);

  const fD = gui.addFolder('Pétales');
  fD.add(r, 'petales', 60, 420, 1).name('nombre').onFinishChange(refaire);
  fD.add(r, 'tailleTete', 0.25, 0.6, 0.01).name('taille de la tête').onFinishChange(refaire);
  fD.add(r, 'longueurPetale', 0.5, 1.6, 0.01).name('longueur').onChange(direct);
  fD.add(r, 'largeurPetale', 0.5, 1.6, 0.01).name('largeur').onChange(direct);
  fD.add(r, 'courbure', 0.1, 1.8, 0.01).name('creux').onChange(direct);
  fD.add(r, 'incurvation', 0, 1.5, 0.01).name('pointe repliée').onChange(direct);
  fD.add(r, 'irregularite', 0, 1.5, 0.01).name('irrégularité').onFinishChange(refaire);
  fD.add(r, 'modeleBoule', 0, 1, 0.01).name('modelé de la boule').onChange(direct);

  const fO = gui.addFolder('Ombres');
  fO.add(r, 'ombres').name('ombres douces').onChange(direct);
  fO.add(r, 'ombreForce', 0, 1, 0.01).name('force').onChange(direct);
  fO.add(r, 'ombreDouceur', 0, 2.5, 0.01).name('douceur').onChange(direct);

  const fT = gui.addFolder('Texture');
  fT.add(r, 'detailPetale', 0, 1.6, 0.01).name('détail des pétales').onChange(direct);
  fT.add(r, 'grainPinceau', 0, 1.5, 0.01).name('grain de pinceau').onChange(direct);
  fT.add(r, 'grainPapier', 0, 0.6, 0.01).name('grain de papier').onChange(direct);

  const fE = gui.addFolder('Effets');
  fE.add(r, 'rayon').name('rayon de lumière').onChange(direct);
  fE.add(r, 'poussieres').name('poussières').onChange(direct);
  fE.add(r, 'balancement').name('balancement').onChange(direct);
  fE.add(r, 'vignette').name('vignette').onChange(direct);
  fE.add(r, 'herbe').name('brins d\'herbe').onChange(refaire);
  fE.add(r, 'densiteHerbe', 0, 2, 0.01).name('densité de l\'herbe').onFinishChange(refaire);

  const actions = {
    graine: () => {
      r.graine = Math.floor(Math.random() * 100000);
      gui.controllersRecursive().forEach((c) => c.updateDisplay());
      refaire();
    },
    copier: () => copierReglages(r),
  };
  gui.add(r, 'graine', 1, 99999, 1).name('graine').onFinishChange(refaire);
  gui.add(actions, 'graine').name('🎲 nouvelle graine');
  gui.add(actions, 'copier').name('📋 copier les réglages');
  // Les réglages du dahlia (étape 1) restent disponibles mais repliés.
  for (const f of [fP, fL, fD, fO, fT, fE]) f.close();
}

async function copierReglages(r) {
  const json = JSON.stringify(r, null, 2);
  if (window.isSecureContext && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(json);
      bulle('Réglages copiés dans le presse-papiers.');
      return;
    } catch (e) {
      // on retombe sur la zone de texte
    }
  }
  // Téléphone via le réseau local (sans HTTPS) : le presse-papiers est indisponible.
  const fond = document.createElement('div');
  fond.className = 'json-fond';
  fond.innerHTML = '<div class="json-boite"><p>Le presse-papiers n\'est pas disponible ici : sélectionne le texte et copie-le à la main.</p><textarea readonly></textarea><button type="button">Fermer</button></div>';
  fond.querySelector('textarea').value = json;
  fond.querySelector('button').onclick = () => fond.remove();
  document.body.appendChild(fond);
  const zone = fond.querySelector('textarea');
  zone.focus();
  zone.select();
}

function bulle(texte) {
  const b = document.createElement('div');
  b.className = 'bulle';
  b.textContent = texte;
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 2200);
}
