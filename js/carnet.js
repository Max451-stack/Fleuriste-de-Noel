// Le carnet de confiance : une petite carte (crème, Georgia gras) ouverte en touchant la plaque à son nom, devant le
// panier. Son nom en titre ; les six paliers en lignes : atteint (fêté) = le nom du palier et son geste en quelques mots ;
// à venir = une silhouette grisée et sa date « au plus tard ». Aucun point, aucune barre. Fermeture : croix, toucher hors
// de la carte, Échap.

import { PALIERS } from './confiance.js';

// Une petite tête de lapin aux oreilles tombantes (pleine pour un palier atteint, grisée pour un palier à venir).
const SILHOUETTE = '<svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true"><ellipse cx="10.5" cy="22" rx="4.6" ry="9.5" transform="rotate(16 10.5 22)" fill="currentColor"/><ellipse cx="29.5" cy="22" rx="4.6" ry="9.5" transform="rotate(-16 29.5 22)" fill="currentColor"/><circle cx="20" cy="18.5" r="10" fill="currentColor" stroke="var(--carnet-fond)" stroke-width="2.4"/></svg>';

const date = (j) => (j === 1 ? 'le 1er décembre' : `le ${j} décembre`);

// parent : la couche d'interface du coin ; confiance : js/confiance.js ; nom : son nom, déjà décodé.
export function creerCarnet(parent, { confiance, nom = '', quandFerme = () => {} } = {}) {
  const fond = document.createElement('div');
  fond.className = 'carnet-fond';
  fond.hidden = true;
  fond.innerHTML = `<section class="carnet" role="dialog" aria-modal="true" aria-labelledby="carnet-titre">
    <header class="carnet-tete"><h2 id="carnet-titre"></h2><button type="button" class="carnet-fermer" aria-label="Fermer le carnet">×</button></header>
    <p class="carnet-sous-titre">Carnet de confiance</p>
    <ol class="carnet-paliers"></ol></section>`;
  parent.appendChild(fond);
  const carte = fond.querySelector('.carnet');
  fond.querySelector('#carnet-titre').textContent = nom;
  let ouvert = false;
  let avant = null; // ce qui avait le focus avant l'ouverture

  function rendre() {
    const prochain = confiance.prochain();
    fond.querySelector('.carnet-paliers').innerHTML = PALIERS.map((p) => {
      const fete = confiance.debloque(p.n);
      const quand = p.n === prochain ? 'Très bientôt.' : `Au plus tard ${date(p.du)}.`;
      return `<li class="carnet-palier${fete ? ' atteint' : ''}"><span class="carnet-tete-lapin">${SILHOUETTE}</span>`
        + `<span class="carnet-texte">${fete ? `<strong>${p.nom}</strong><span>${p.geste}</span>` : `<span>${quand}</span>`}</span></li>`;
    }).join('');
  }
  function ouvrir() {
    if (ouvert) return;
    avant = document.activeElement;
    rendre();
    fond.hidden = false;
    ouvert = true;
    // Après le toucher qui l'a ouvert (sinon le relâchement du doigt reprend le focus).
    setTimeout(() => { if (ouvert) fond.querySelector('.carnet-fermer').focus({ preventScroll: true }); }, 60);
  }
  function fermer() {
    if (!ouvert) return;
    fond.hidden = true;
    ouvert = false;
    avant?.focus?.({ preventScroll: true });
    quandFerme();
  }
  fond.querySelector('.carnet-fermer').addEventListener('click', fermer);
  // Toucher hors de la carte la ferme (sans rien toucher dans la pièce derrière).
  fond.addEventListener('pointerdown', (ev) => { if (!carte.contains(ev.target)) { ev.preventDefault(); fermer(); } });
  document.addEventListener('keydown', (ev) => { if (ouvert && ev.key === 'Escape') fermer(); });

  return { ouvrir, fermer, get ouvert() { return ouvert; } };
}

// La carte du mot de la fleur (dernier palier) : même style que le carnet ; son nom en titre, le mot dessous.
export function creerCarteMot(parent, { nom = '' } = {}) {
  const fond = document.createElement('div');
  fond.className = 'carnet-fond';
  fond.hidden = true;
  fond.innerHTML = `<section class="carnet carnet-mot" role="dialog" aria-modal="true" aria-labelledby="mot-titre">
    <header class="carnet-tete"><h2 id="mot-titre"></h2><button type="button" class="carnet-fermer" aria-label="Fermer le mot">×</button></header>
    <p class="carnet-sous-titre">Le mot de la fleur</p><p class="carnet-mot-texte"></p></section>`;
  parent.appendChild(fond);
  const carte = fond.querySelector('.carnet');
  fond.querySelector('#mot-titre').textContent = nom;
  let ouvert = false;
  let avant = null;
  function ouvrir(texte) {
    if (ouvert || !texte) return;
    avant = document.activeElement;
    fond.querySelector('.carnet-mot-texte').textContent = texte;
    fond.hidden = false;
    ouvert = true;
    setTimeout(() => { if (ouvert) fond.querySelector('.carnet-fermer').focus({ preventScroll: true }); }, 60);
  }
  function fermer() {
    if (!ouvert) return;
    fond.hidden = true;
    ouvert = false;
    avant?.focus?.({ preventScroll: true });
  }
  fond.querySelector('.carnet-fermer').addEventListener('click', fermer);
  fond.addEventListener('pointerdown', (ev) => { if (!carte.contains(ev.target)) { ev.preventDefault(); fermer(); } });
  document.addEventListener('keydown', (ev) => { if (ouvert && ev.key === 'Escape') fermer(); });
  return { ouvrir, fermer, get ouvert() { return ouvert; } };
}
