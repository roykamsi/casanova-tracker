import { createClient } from '../../vendor/supabase.js';
import { SUPABASE_URL, SUPABASE_KEY } from '../../config.js';

const ATTESA_MAX_MS = 8_000;

/**
 * fetch con un tempo massimo: con una rete che "c'è ma non va" (Wi-Fi della palestra)
 * una richiesta può restare appesa per minuti. Scaduto il tempo, l'app passa alla copia locale.
 * @type {typeof fetch}
 */
const fetchConLimite = (input, init = {}) =>
  fetch(input, init.signal ? init : { ...init, signal: AbortSignal.timeout(ATTESA_MAX_MS) });

/** Client unico per tutta l'app. La sessione resta salvata in localStorage. */
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false, // niente login via link: solo email e password
  },
  global: { fetch: fetchConLimite },
  // supabase-js ritenterebbe le letture fallite 3 volte (1 s, 2 s, 4 s di attesa): senza rete
  // la copia locale arriverebbe dopo quasi un minuto. A riprovare ci pensa già la coda.
  db: { retry: false },
});
