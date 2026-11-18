// Générateur pseudo-aléatoire à graine (mulberry32) : même graine = même scène.
export function creerAleatoire(graine) {
  let a = (graine >>> 0) || 1;
  const suivant = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  suivant.entre = (a0, b0) => a0 + (b0 - a0) * suivant();
  suivant.choix = (liste) => liste[Math.floor(suivant() * liste.length)];
  return suivant;
}
