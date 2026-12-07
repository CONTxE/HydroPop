/**
 * Client lazy per Supabase via CDN ESM (zero bundler).
 * Non blocca mai l'avvio offline: se la rete manca, la promise fallita non viene cachata
 * e il client potrà essere ricaricato appena torna la connessione.
 */

import { t } from './i18n.js';

export const SUPABASE_URL = 'https://gubckaieeoaibfyqellz.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Jj2z13-rIlyfCyj_Db_1kg_0FhLSkJJ';

const SUPABASE_ESM_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';

let clientInstance = null;
let loadingPromise = null;

export async function getSupabaseClient() {
  if (clientInstance) return clientInstance;
  if (loadingPromise) return loadingPromise;

  loadingPromise = import(SUPABASE_ESM_CDN)
    .then(({ createClient }) => {
      clientInstance = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });
      return clientInstance;
    })
    .catch((err) => {
      loadingPromise = null;
      throw err;
    });

  return loadingPromise;
}

export function getLoadedSupabaseClient() {
  return clientInstance;
}

export function translateSupabaseError(err, fallback = t('err.sbFallback')) {
  if (!err) return fallback;
  const msg = String(err.message || err.error_description || err).toLowerCase();

  if (
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('load failed') ||
    msg.includes('err_internet_disconnected')
  ) {
    return t('err.sbOffline');
  }
  if (msg.includes('invalid login credentials')) {
    return t('err.sbInvalidCreds');
  }
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return t('err.sbAlreadyRegistered');
  }
  if (msg.includes('password should be at least') || msg.includes('weak_password')) {
    return t('err.sbWeakPw');
  }
  if (msg.includes('invalid email') || msg.includes('unable to validate email')) {
    return t('err.sbInvalidEmail');
  }
  if (msg.includes('rate limit') || msg.includes('too many requests') || msg.includes('email rate limit')) {
    return t('err.sbRateLimit');
  }
  if (msg.includes('email not confirmed')) {
    return t('err.sbEmailNotConfirmed');
  }
  if (msg.includes('same password')) {
    return t('err.sbSamePw');
  }
  return err.message || fallback;
}
