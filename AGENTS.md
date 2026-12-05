# HydroPop — AGENTS.md

## Stack & Struttura
- **Frontend**: PWA statica **zero-bundler** (HTML5, CSS3, Vanilla JavaScript ES Modules). Nessun `package.json` né step di build.
- **Hosting**: Vercel (`vercel.json`, `.vercelignore` esclude `supabase/`, `.agent/`, `.claude/`).
- **Backend**: Supabase (`@supabase/supabase-js@2` caricato lazy via jsDelivr ESM CDN in `src/supabaseClient.js`), PostgreSQL + RLS, Deno Edge Functions (`supabase/functions/`).
- **Test**: Node.js built-in test runner (`node --test`, verificato su Node v22).

### Cartelle principali
- `index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`, `translations.js` — shell PWA, stili, service worker e dizionari i18n.
- `src/` — stato (`state.js`), persistenza (`storage.js`), sync cloud (`cloudSync.js`, `syncMerge.js`), Web Push (`push.js`), i18n (`i18n.js`), fisica/audio/mascotte/bevande.
- `src/views/` — viste principali (`onboarding.js`, `today.js`, `history.js`, `settings.js`).
- `src/ui/` — modali (`modals.js`), toast (`toast.js`), icone (`drinkIcons.js`).
- `supabase/` — `rls_policies.sql`, `migrations/`, `functions/` (`send-reminders`, `send-test-push`, `_shared/push.ts`).
- `tests/` — suite unitarie (`i18n.test.js`, `store.test.js`, `syncAndOnboarding.test.js`).

## Comandi di verifica prima di ogni commit
Non essendo presenti `package.json`, linter o bundler, eseguire prima di ogni commit:
```bash
# Controllo sintassi su tutti i moduli JS
find src tests -name '*.js' -exec node --check {} + && node --check sw.js && node --check translations.js

# Suite test unitari
node --test tests/*.test.js
```

## Workflow Git
- **Vietato** effettuare `git push` diretto su `main`.
- Partire sempre da `origin/main` aggiornato (`git fetch origin && git checkout -b <tipo>/<nome> origin/main`) e aprire una **Pull Request** verso `main`.

## Vincoli tecnici specifici
- **Service Worker (`sw.js`)**: ogni modifica a file elencati in `APP_SHELL_ASSETS` richiede l'incremento di `CACHE_NAME` in `sw.js`.
- **Offline-first & Supabase lazy**: `src/supabaseClient.js` carica il client via CDN senza bloccare l'avvio offline; se il caricamento fallisce, la promise non viene cachata.
- **Sicurezza & RLS**: nessuna chiave `service_role` o segreto privato nel codice client. Tutte le tabelle (`user_hydration_data`, `push_subscriptions`) hanno RLS attiva in `supabase/rls_policies.sql` basata su `auth.uid() = user_id` e le query client filtrano esplicitamente per `user_id`.
- **Rendering Impostazioni**: `cloudSync` `onStatusChange` aggiorna solo `#settings-account-sync-slot` tramite `updateSettingsAccountSync()`, evitando full re-render o riattivazione di `.view-fade` durante l'interazione.
- **Logout sicuro**: `cloudSync.logout()` + `disablePush()` + `store.wipeForLogout()` (`wipeAllLocalData`) rimuovono tutte le chiavi personali locali (`ALL_STORAGE_KEYS`, `PUSH_ACTIVE_KEY`, token auth Supabase) e resettano lo stato; `openLogoutConfirmModal` avvisa l'utente se ci sono modifiche non sincronizzate offline o con sync in errore.
- **i18n**: in assenza di `navigator.language` (es. test Node), `detectDeviceLanguage()` usa `'en'` come fallback.
