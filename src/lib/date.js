// Conversioni per <input type="datetime-local">, che lavora in ora locale senza fuso.

/**
 * Date → "2026-12-12T18:30" (ora locale).
 * @param {Date} date
 */
export function toLocalInput(date) {
  /** @param {number} n */
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`;
}

/**
 * "2026-12-12T18:30" (ora locale) → ISO 8601 in UTC, o null se vuoto/non valido.
 * @param {string} value
 */
export function fromLocalInput(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const giornoFmt = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
const oraFmt = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' });

/**
 * "sab 12/12/2026  18:30"
 * @param {Date} date
 */
export function formatGiornoOra(date) {
  return `${giornoFmt.format(date)}  ${oraFmt.format(date)}`;
}

const giornoBreveFmt = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * "12 dic 2026"
 * @param {string | Date} data
 */
export function formatGiorno(data) {
  return giornoBreveFmt.format(new Date(data));
}

/**
 * Giorno locale "2026-12-12" di una data ISO: serve a raggruppare lo storico.
 * @param {string | Date} data
 */
export function chiaveGiorno(data) {
  const d = new Date(data);
  /** @param {number} n */
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const titoloFmt = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
const titoloAnnoFmt = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/**
 * Titolo di un giorno dello storico: "Oggi", "Ieri", "Giovedì 10 dicembre",
 * con l'anno solo se diverso da quello di `oggi`.
 * @param {string} chiave  "2026-12-12"
 * @param {Date} [oggi]
 */
export function titoloGiorno(chiave, oggi = new Date()) {
  const [y, m, d] = chiave.split('-').map(Number);
  const data = new Date(y, m - 1, d);
  if (chiave === chiaveGiorno(oggi)) return 'Oggi';
  const ieri = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() - 1);
  if (chiave === chiaveGiorno(ieri)) return 'Ieri';
  const testo = (y === oggi.getFullYear() ? titoloFmt : titoloAnnoFmt).format(data);
  return testo.charAt(0).toUpperCase() + testo.slice(1);
}

/**
 * "18:30"
 * @param {string | Date} data
 */
export function formatOra(data) {
  return oraFmt.format(new Date(data));
}
