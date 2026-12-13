import { supabase } from './supabase.js';

/** @typedef {import('../../vendor/supabase.js').Session} Session */

/** Sessione salvata sul dispositivo, o null se non hai fatto l'accesso. */
export async function currentSession() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

/**
 * Accesso con email e password. In caso di errore lancia un Error con un messaggio in italiano.
 * @param {string} email
 * @param {string} password
 */
export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(messaggioErrore(error));
}

/** Esce. Se la rete non c'è, chiude comunque la sessione su questo dispositivo. */
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) await supabase.auth.signOut({ scope: 'local' });
}

/**
 * Chiama `callback` all'avvio e a ogni cambio di sessione (accesso, uscita, rinnovo del token).
 * @param {(session: Session | null) => void} callback
 */
export function onSessionChange(callback) {
  supabase.auth.onAuthStateChange((_evento, session) => callback(session));
}

/** @param {import('../../vendor/supabase.js').AuthError} error */
function messaggioErrore(error) {
  if (!navigator.onLine || error.name === 'AuthRetryableFetchError') {
    return 'Nessuna connessione. Per accedere serve la rete.';
  }
  switch (error.code) {
    case 'invalid_credentials':
      return 'Email o password errate.';
    case 'email_not_confirmed':
      return "Email non confermata: spunta \"Auto Confirm User\" quando crei l'utente su Supabase.";
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Troppi tentativi. Riprova tra qualche minuto.';
    default:
      return `Accesso non riuscito: ${error.message}`;
  }
}
