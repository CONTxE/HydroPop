import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createCloudSyncManager } from '../src/cloudSync.js';
import { createHydrationStore } from '../src/state.js';
import { ONBOARDING_DONE_KEY, createFixedClock, createMemoryStorageAdapter, needsOnboarding } from '../src/storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

describe('Google OAuth integration & PWA redirect return', () => {
  it('configura persistSession e detectSessionInUrl su true in src/supabaseClient.js', () => {
    const src = fs.readFileSync(path.join(repoRoot, 'src/supabaseClient.js'), 'utf8');
    assert.ok(src.includes('persistSession: true'));
    assert.ok(src.includes('detectSessionInUrl: true'));
  });

  it('chiama signInWithOAuth con provider google e redirectTo window.location.origin', async () => {
    const prevWindow = globalThis.window;
    globalThis.window = {
      location: { origin: 'https://hydropopwatertracker.vercel.app', href: 'https://hydropopwatertracker.vercel.app/' },
      addEventListener() {}
    };

    try {
      const oauthCalls = [];
      const fakeSupabase = {
        auth: {
          onAuthStateChange() {},
          async getSession() {
            return { data: { session: null }, error: null };
          },
          async signInWithOAuth(args) {
            oauthCalls.push(args);
            return { data: { url: 'https://accounts.google.com/o/oauth2/auth' }, error: null };
          }
        }
      };

      const storage = createMemoryStorageAdapter();
      const clock = createFixedClock(new Date(2026, 11, 14, 12, 0, 0));
      const store = createHydrationStore({ storage, clock });
      const cloud = createCloudSyncManager({
        store,
        storage,
        loadSupabaseClient: async () => fakeSupabase
      });

      const res = await cloud.signInWithGoogle();
      assert.equal(oauthCalls.length, 1);
      assert.deepEqual(oauthCalls[0], {
        provider: 'google',
        options: { redirectTo: 'https://hydropopwatertracker.vercel.app' }
      });
      assert.ok(res.url.includes('accounts.google.com'));
    } finally {
      if (prevWindow === undefined) delete globalThis.window;
      else globalThis.window = prevWindow;
    }
  });

  it('aggancia automaticamente la sessione OAuth al rientro e avvia la sync cloud', async () => {
    let authCallback = null;
    const upsertCalls = [];
    let signedInEvents = 0;

    const fakeSession = { user: { id: 'google-user-1', email: 'utente@gmail.com' } };
    const fakeSupabase = {
      auth: {
        onAuthStateChange(cb) {
          authCallback = cb;
        },
        async getSession() {
          return { data: { session: null }, error: null };
        }
      },
      from() {
        return {
          select() {
            return {
              eq() {
                return {
                  async maybeSingle() {
                    return { data: null, error: null };
                  }
                };
              }
            };
          },
          async upsert(payload) {
            upsertCalls.push(payload);
            return { error: null };
          }
        };
      }
    };

    const storage = createMemoryStorageAdapter();
    const clock = createFixedClock(new Date(2026, 11, 14, 12, 0, 0));
    const store = createHydrationStore({ storage, clock, persistDefaultsOnInit: false });
    assert.equal(needsOnboarding(storage), true);

    const cloud = createCloudSyncManager({
      store,
      storage,
      onSignedIn: () => {
        signedInEvents += 1;
      },
      loadSupabaseClient: async () => fakeSupabase
    });

    const initialSnap = await cloud.init();
    assert.equal(initialSnap.isAuthenticated, false);
    assert.ok(authCallback);

    // Simula completamento PKCE / OAuth via onAuthStateChange
    authCallback('SIGNED_IN', fakeSession);
    await new Promise((r) => setTimeout(r, 25));

    assert.equal(signedInEvents, 1);
    assert.equal(storage.getItem(ONBOARDING_DONE_KEY), '1');
    assert.equal(cloud.getSnapshot().isAuthenticated, true);
    assert.equal(cloud.getSnapshot().userEmail, 'utente@gmail.com');
    assert.equal(upsertCalls.length, 1);
  });
});
