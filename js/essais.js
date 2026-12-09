// Paramètres d'essai qui changent le jour, le lot ou l'heure (?date=, ?lot=, ?heure=) : permis seulement sur une adresse
// locale (l'ordinateur, ou le téléphone qui passe par l'adresse de l'ordinateur sur le réseau local). En ligne, ils sont
// ignorés sans erreur : le site prend la date et l'heure réelles, et le lot publié.

// localhost, 127.0.0.1, [::1], 10.*, 192.168.*, 172.16.* à 172.31.*, et les noms en .local.
export function adresseLocale(hote) {
  const h = String(hote || '').toLowerCase().replace(/^\[(.*)\]$/, '$1');
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local')) return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!m || m.slice(1).some((n) => Number(n) > 255)) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

export const ESSAIS_PERMIS = typeof location !== 'undefined' && adresseLocale(location.hostname);

// La valeur d'un paramètre d'essai de l'adresse, ou null en ligne (ou s'il est absent).
export function paramEssai(nom) {
  if (!ESSAIS_PERMIS) return null;
  return new URLSearchParams(location.search).get(nom);
}
