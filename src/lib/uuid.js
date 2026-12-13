/**
 * UUID v4 per l'id delle interazioni (generato sul dispositivo, serve alla coda offline).
 * `crypto.randomUUID` esiste solo in https o su localhost: aprendo l'app dall'iPhone
 * via http://IP-del-Mac non c'è, quindi in quel caso lo costruiamo da getRandomValues.
 * @param {{ getRandomValues: (a: Uint8Array) => Uint8Array, randomUUID?: () => string }} [c]
 * @returns {string}
 */
export function uuid(c = globalThis.crypto) {
  if (typeof c.randomUUID === 'function') return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // versione 4
  b[8] = (b[8] & 0x3f) | 0x80; // variante RFC 4122
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
