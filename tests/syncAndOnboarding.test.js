import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  ONBOARDING_DONE_KEY,
  STORAGE_KEY,
  TOMBSTONE_TTL_MS,
  createFixedClock,
  createMemoryStorageAdapter,
  needsOnboarding
} from '../src/storage.js';
import { createHydrationStore } from '../src/state.js';
import {
  areSyncStatesEqual,
  hasUserActivity,
  mergeHydrationData
} from '../src/syncMerge.js';

describe('HydroPop Onboarding Lifecycle', () => {
  it('rileva la prima apertura, non interrompe utenti esistenti e resetta al logout', () => {
    const freshStorage = createMemoryStorageAdapter();
    const clock = createFixedClock(new Date(2026, 11, 2, 10, 0, 0));

    assert.equal(needsOnboarding(freshStorage), true);

    // Con persistDefaultsOnInit=false la chiusura prima del completamento mantiene onboarding attivo
    const store = createHydrationStore({
      storage: freshStorage,
      clock,
      persistDefaultsOnInit: false
    });
    assert.equal(freshStorage.getItem(STORAGE_KEY), null);
    assert.equal(needsOnboarding(freshStorage), true);

    store.completeOnboarding({
      name: 'Giulia',
      weightKg: 58,
      activity: 'active',
      dailyGoal: 2300,
      theme: 'dark'
    });

    assert.equal(needsOnboarding(freshStorage), false);
    assert.equal(freshStorage.getItem(ONBOARDING_DONE_KEY), '1');
    assert.equal(store.getState().profile.name, 'Giulia');
    assert.equal(store.getState().profile.weightKg, 58);
    assert.equal(store.getState().dailyGoal, 2300);
    assert.equal(store.getState().settings.theme, 'dark');

    // Al logout i dati locali vengono puliti e torna attivo l'onboarding
    store.wipeForLogout();
    assert.equal(freshStorage.getItem(STORAGE_KEY), null);
    assert.equal(freshStorage.getItem(ONBOARDING_DONE_KEY), null);
    assert.equal(needsOnboarding(freshStorage), true);
  });

  it('non mostra onboarding a chi ha già dati hydropop_data_v3 pre-aggiornamento', () => {
    const legacyStorage = createMemoryStorageAdapter({
      [STORAGE_KEY]: JSON.stringify({
        dailyGoal: 2400,
        logs: {},
        profile: { name: 'Marco', weightKg: 70, activity: 'moderate' }
      })
    });

    assert.equal(needsOnboarding(legacyStorage), false);
    assert.equal(legacyStorage.getItem(ONBOARDING_DONE_KEY), '1');
  });
});

describe('HydroPop Offline/Cloud Merge & Tombstones', () => {
  it('unisce sorsi aggiunti offline su telefono e iPad nello stesso giorno', () => {
    const clock = createFixedClock(new Date(2026, 11, 2, 12, 0, 0));
    const phoneStorage = createMemoryStorageAdapter();
    const ipadStorage = createMemoryStorageAdapter();

    const phone = createHydrationStore({ storage: phoneStorage, clock });
    const ipad = createHydrationStore({ storage: ipadStorage, clock });

    clock.set(new Date(2026, 11, 2, 9, 0, 0));
    const s1 = phone.addDrink({ amountMl: 250, drinkId: 'water', label: 'Bicchiere' });

    clock.set(new Date(2026, 11, 2, 11, 30, 0));
    const s2 = ipad.addDrink({ amountMl: 500, drinkId: 'water', label: 'Bottiglietta' });

    const merged = mergeHydrationData(phone.getState(), ipad.getState(), { clock });
    const day = merged.logs['2026-12-02'];

    assert.equal(day.sips.length, 2);
    assert.deepEqual(
      day.sips.map((s) => s.id),
      [s1.id, s2.id]
    );
    assert.equal(day.totalMl, 750);
  });

  it('propaga i tombstone di eliminazione/undo impedendo la ricomparsa di sorsi eliminati', () => {
    const clock = createFixedClock(new Date(2026, 11, 2, 10, 0, 0));
    const phone = createHydrationStore({ storage: createMemoryStorageAdapter(), clock });
    const ipad = createHydrationStore({ storage: createMemoryStorageAdapter(), clock });

    const sip1 = phone.addDrink({ amountMl: 250, drinkId: 'water', label: 'Bicchiere' });
    clock.advance(60_000);
    const sip2 = phone.addDrink({ amountMl: 330, drinkId: 'coca_zero', label: 'Lattina' });

    // iPad sincronizza prima dell'eliminazione: possiede sia sip1 che sip2
    ipad.replaceState(phone.getState(), { fromCloud: true });
    assert.equal(ipad.getDayLogs('2026-12-02').length, 2);

    // Su telefono eliminiamo sip1 offline
    clock.advance(60_000);
    const removed = phone.removeDrinkById(sip1.id, '2026-12-02');
    assert.equal(removed.id, sip1.id);
    assert.ok(phone.getState().deletedSipIds[sip1.id]);

    // Merge telefono + iPad: sip1 resta eliminato, sip2 resta presente
    const merged = mergeHydrationData(phone.getState(), ipad.getState(), { clock });
    const sips = merged.logs['2026-12-02'].sips;
    assert.equal(sips.length, 1);
    assert.equal(sips[0].id, sip2.id);
    assert.ok(merged.deletedSipIds[sip1.id]);
  });

  it('pota automaticamente i tombstone più vecchi della TTL', () => {
    const clock = createFixedClock(new Date(2026, 11, 2, 10, 0, 0));
    const now = clock.now();
    const expiredTs = now - TOMBSTONE_TTL_MS - 10_000;
    const validTs = now - 1000;

    const merged = mergeHydrationData(
      {
        dailyGoal: 2500,
        logs: {},
        deletedSipIds: { 'old-sip': expiredTs, 'recent-sip': validTs }
      },
      { dailyGoal: 2500, logs: {} },
      { clock, preferRemoteOnEmptyLocal: false }
    );

    assert.equal(merged.deletedSipIds['old-sip'], undefined);
    assert.equal(merged.deletedSipIds['recent-sip'], validTs);
  });

  it('risolve le sezioni indipendentemente via sectionTimestamps senza perdere preferenze recenti', () => {
    const clock = createFixedClock(new Date(2026, 11, 2, 10, 0, 0));
    const phone = createHydrationStore({ storage: createMemoryStorageAdapter(), clock });
    const ipad = createHydrationStore({ storage: createMemoryStorageAdapter(), clock });

    // T=10:00 entrambi partono uguali
    ipad.replaceState(phone.getState(), { fromCloud: true });

    // T=10:05 iPad cambia tema in scuro
    clock.advance(5 * 60_000);
    ipad.updateSettings({ theme: 'dark' });

    // T=10:10 telefono aggiunge un sorso (lastSavedAt più recente, ma settings più vecchio)
    clock.advance(5 * 60_000);
    phone.addDrink({ amountMl: 500, drinkId: 'water' });

    const merged = mergeHydrationData(phone.getState(), ipad.getState(), { clock });
    assert.equal(merged.settings.theme, 'dark');
    assert.equal(merged.logs['2026-12-02'].totalMl, 500);
  });

  it('gestisce correttamente migrazione ospite -> account e login su dispositivo vuoto', () => {
    const clock = createFixedClock(new Date(2026, 11, 2, 12, 0, 0));

    // Caso 1: nuovo dispositivo senza attività accede ad account esistente -> prevale il cloud
    const emptyDevice = createHydrationStore({ storage: createMemoryStorageAdapter(), clock });
    emptyDevice.completeOnboarding({
      name: 'Temp',
      weightKg: 60,
      activity: 'light',
      dailyGoal: 1900,
      theme: 'light'
    });
    assert.equal(hasUserActivity(emptyDevice.getState()), false);

    const cloudAccount = createHydrationStore({ storage: createMemoryStorageAdapter(), clock });
    cloudAccount.updateProfile({ name: 'Elena', weightKg: 64, activity: 'active' });
    cloudAccount.setBaseDailyGoal(2600);
    cloudAccount.updateSettings({ theme: 'dark' });
    cloudAccount.addDrink({ amountMl: 500, drinkId: 'water' });

    const mergedEmpty = mergeHydrationData(emptyDevice.getState(), cloudAccount.getState(), {
      clock,
      preferRemoteOnEmptyLocal: true
    });
    assert.equal(mergedEmpty.profile.name, 'Elena');
    assert.equal(mergedEmpty.dailyGoal, 2600);
    assert.equal(mergedEmpty.settings.theme, 'dark');
    assert.equal(mergedEmpty.logs['2026-12-02'].totalMl, 500);

    // Caso 2: ospite con storico locale accede ad account cloud esistente -> unisce entrambi
    const guestWithData = createHydrationStore({ storage: createMemoryStorageAdapter(), clock });
    clock.advance(60_000);
    guestWithData.addDrink({ amountMl: 300, drinkId: 'water', label: 'Ospite' });
    assert.equal(hasUserActivity(guestWithData.getState()), true);

    const mergedGuest = mergeHydrationData(guestWithData.getState(), cloudAccount.getState(), {
      clock,
      preferRemoteOnEmptyLocal: true
    });
    assert.equal(mergedGuest.logs['2026-12-02'].totalMl, 800);
    assert.equal(mergedGuest.logs['2026-12-02'].sips.length, 2);
  });

  it('confronta stati ignorando ordine delle chiavi JSONB', () => {
    const a = { dailyGoal: 2500, profile: { name: 'Ana', weightKg: 60 }, logs: {} };
    const b = { logs: {}, profile: { weightKg: 60, name: 'Ana' }, dailyGoal: 2500 };
    assert.equal(areSyncStatesEqual(a, b), true);
    assert.equal(areSyncStatesEqual(a, { ...b, dailyGoal: 2600 }), false);
  });
});
