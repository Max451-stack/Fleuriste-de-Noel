// Panneau de réglages en direct (?debug=1). Tous les réglages se changent à l'œil ;
// « copier les réglages » sort le JSON à enregistrer dans presets/.

import GUI from '../vendor/lil-gui/lil-gui.esm.min.js';
import { DAHLIA } from './palettes.js';

export function ouvrirPanneau(r, { reconstruire, appliquerReglages }) {
  const gui = new GUI({ title: 'Réglages', width: 270 });
  window.__panneau = gui;
  const direct = () => appliquerReglages();
  const refaire = () => reconstruire();
  if (window.innerWidth < 600) gui.close();

  const fP = gui.addFolder('Palette');
  fP.add(r, 'ligne', ['I', 'II', 'III', 'IV']).name('ligne du cabinet').onChange((l) => {
    Object.assign(r, { couleurExterieur: DAHLIA[l].exterieur, couleurCoeur: DAHLIA[l].coeur, couleurPointe: DAHLIA[l].pointe });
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
  for (const f of [fL, fD, fO, fT, fE]) f.close();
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
