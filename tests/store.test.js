import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DRINK_TYPES,
  formatQuickSipLabel,
  getDrinkMeta,
  getDrinkPalette,
  getModalBuiltinPresets,
  getQuickPresets,
  inferContainerKind,
  normalizeDrinkId
} from '../src/drinks.js';
import {
  LAST_REMINDER_KEY,
  STORAGE_KEY,
  URINE_SNOOZE_KEY,
  createFixedClock,
  createMemoryStorageAdapter
} from '../src/storage.js';
import {
  dateKey,
  escapeHtml,
  formatRelativeTime,
  formatTime,
  formatTodayDate,
  formatVolume
} from '../src/utils/format.js';
import { createHydrationStore } from '../src/state.js';
import { setLanguage } from '../src/i18n.js';

setLanguage('it', { persist: false });

describe('HydroPop Format Utils (src/utils/format.js)', () => {
  it('formatta date, volumi (ml e fl oz), tempo relativo deterministico e HTML escaping', () => {
    assert.equal(escapeHtml(`<script>"&'</script>`), '&lt;script&gt;&quot;&amp;&#39;&lt;/script&gt;');

    const dt = new Date(2026, 0, 5, 9, 7, 0);
    assert.equal(dateKey(dt), '2026-01-05');
    assert.match(formatTodayDate(dt), /^[A-ZÀ-Ú]/);
    assert.equal(formatTime(dt.getTime()), '09:07');
    assert.equal(formatTime(NaN), '--:--');

    assert.equal(formatVolume(250, 'ml'), '250 ml');
    assert.equal(formatVolume(250, 'ml', false), '250');
    assert.match(formatVolume(296, 'oz'), /10\s*fl oz$/);
    assert.equal(formatVolume(296, 'oz', false), '10');

    const now = dt.getTime();
    assert.equal(formatRelativeTime(null, now), 'Nessuno');
    assert.equal(formatRelativeTime(now - 20_000, now), 'Ora');
    assert.equal(formatRelativeTime(now - 15 * 60_000, now), '15 min fa');
    assert.equal(formatRelativeTime(now - 120 * 60_000, now), '2h fa');
    assert.equal(formatRelativeTime(now - 125 * 60_000, now), '2h 5m fa');
  });
});

describe('HydroPop Drinks Catalog (src/drinks.js)', () => {
  it('espone catalogo canonico coerente con validazione e normalizzazione alias legacy', () => {
    assert.deepEqual(
      DRINK_TYPES.map((d) => d.id),
      ['water', 'coca_zero', 'tea', 'coffee']
    );

    // Alias legacy infusion -> tea e fallback su water
    assert.equal(normalizeDrinkId('infusion'), 'tea');
    assert.equal(normalizeDrinkId('coffee'), 'coffee');
    assert.equal(normalizeDrinkId('unknown_drink'), 'water');
    assert.equal(normalizeDrinkId(null, 'tea'), 'tea');

    // getDrinkMeta e getDrinkPalette risolvono alias legacy verso tea
    assert.equal(getDrinkMeta('infusion').id, 'tea');
    assert.deepEqual(getDrinkPalette('infusion'), getDrinkPalette('tea'));
    assert.equal(getDrinkPalette('water').accent, '#00695c');
  });

  it('fornisce preset rapidi, preset modale, etichette rapide ed euristica contenitore', () => {
    assert.equal(getQuickPresets('water').length, 3);
    assert.equal(getQuickPresets('coca_zero')[1].kind, 'mc_medium');
    assert.deepEqual(getQuickPresets('infusion'), getQuickPresets('tea'));

    assert.equal(getModalBuiltinPresets('coffee').length, 3);
    assert.equal(getModalBuiltinPresets('tea').length, 5);

    // Regola label rapida: solo tea/infusion antepone il nome bevanda
    assert.equal(formatQuickSipLabel('water', 'Bicchiere'), 'Bicchiere');
    assert.equal(formatQuickSipLabel('coca_zero', 'Lattina'), 'Lattina');
    assert.equal(formatQuickSipLabel('coffee', 'Espresso'), 'Espresso');
    assert.equal(formatQuickSipLabel('tea', 'Tazza'), 'Tè e Tisane (Tazza)');
    assert.equal(formatQuickSipLabel('infusion', 'Tazza'), 'Tè e Tisane (Tazza)');

    // Euristica contenitore per preset personalizzati salvati
    assert.equal(inferContainerKind(150, 'coffee'), 'cappuccino');
    assert.equal(inferContainerKind(120, 'water'), 'half_glass');
    assert.equal(inferContainerKind(250, 'water'), 'glass');
    assert.equal(inferContainerKind(500, 'tea'), 'bottle_small');
    assert.equal(inferContainerKind(1000, 'water'), 'bottle_large');
  });
});

describe('HydroPop Deep Store', () => {
  it('gestisce il rollover di mezzanotte senza mascherarlo al salvataggio impostazioni', () => {
    const storage = createMemoryStorageAdapter();
    const clock = createFixedClock(new Date(2026, 10, 25, 22, 30, 0));
    const store = createHydrationStore({ storage, clock });

    store.addDrink({ amountMl: 500, drinkId: 'water', label: 'Bottiglietta' });
    assert.equal(store.getDayTotalMl('2026-11-25'), 500);
    assert.equal(store.getState().lastActiveDate, '2026-11-25');

    // Avanza oltre la mezzanotte
    clock.set(new Date(2026, 10, 26, 8, 15, 0));

    // Anche cambiando un'impostazione prima di syncDayRollover(), il rollover viene eseguito correttamente
    store.updateSettings({ theme: 'dark' });
    assert.equal(store.getState().lastActiveDate, '2026-11-26');
    assert.equal(store.getDayTotalMl('2026-11-25'), 500);
    assert.equal(store.getDayTotalMl('2026-11-26'), 0);

    // Un nuovo giorno senza bevute crea comunque lo storico del giorno precedente al rollover esplicito
    clock.set(new Date(2026, 10, 27, 9, 0, 0));
    const rolled = store.syncDayRollover();
    assert.equal(rolled, true);
    assert.equal(store.getState().lastActiveDate, '2026-11-27');
    assert.ok(store.getState().logs['2026-11-26']);
    assert.equal(store.getDayTotalMl('2026-11-26'), 0);
  });

  it('calcola correttamente obiettivo effettivo (base, snapshot, override, bonus giornata intensa)', () => {
    const storage = createMemoryStorageAdapter();
    const clock = createFixedClock(new Date(2026, 10, 26, 10, 0, 0));
    const store = createHydrationStore({ storage, clock });

    // Default 2500 ml
    assert.equal(store.getEffectiveDailyGoal(), 2500);

    // Aggiornamento base con clamp
    assert.equal(store.setBaseDailyGoal(2200), 2200);
    assert.equal(store.getEffectiveDailyGoal(), 2200);
    assert.equal(store.setBaseDailyGoal(100), 500);
    assert.equal(store.setBaseDailyGoal(9999), 5000);
    store.setBaseDailyGoal(2000);

    // Bonus giornata intensa (+500 ml)
    const active = store.toggleTodayIntensityBonus(500);
    assert.equal(active, true);
    assert.equal(store.hasTodayIntensityBonus(), true);
    assert.equal(store.getEffectiveDailyGoal(), 2500);

    // Override giornaliero da adaptive goal (+300 ml solo oggi) si somma al bonus
    store.applyAdaptiveGoalAction('increase_today');
    assert.equal(store.getEffectiveDailyGoal(), 2800);

    // Rimozione bonus riporta a 2300 (override 2300 senza bonus)
    assert.equal(store.toggleTodayIntensityBonus(500), false);
    assert.equal(store.getEffectiveDailyGoal(), 2300);

    // Il giorno successivo eredita la base (2000), preservando lo snapshot di ieri
    clock.set(new Date(2026, 10, 27, 10, 0, 0));
    store.syncDayRollover();
    assert.equal(store.getEffectiveDailyGoal('2026-11-26'), 2300);
    assert.equal(store.getEffectiveDailyGoal('2026-11-27'), 2000);
  });

  it('calcola la streak su giorni consecutivi (con e senza oggi completato)', () => {
    const storage = createMemoryStorageAdapter();
    const clock = createFixedClock(new Date(2026, 10, 24, 12, 0, 0));
    const store = createHydrationStore({ storage, clock });
    store.setBaseDailyGoal(1000);

    // Giorno 1: 24 nov completato
    store.addDrink({ amountMl: 1000, drinkId: 'water' });
    assert.equal(store.calculateStreak(), 1);

    // Giorno 2: 25 nov completato
    clock.set(new Date(2026, 10, 25, 14, 0, 0));
    store.addDrink({ amountMl: 1000, drinkId: 'water' });
    assert.equal(store.calculateStreak(), 2);

    // Giorno 3: 26 nov non ancora completato -> streak resta 2 grazie a ieri
    clock.set(new Date(2026, 10, 26, 9, 0, 0));
    assert.equal(store.calculateStreak(), 2);

    // Completando anche oggi -> streak sale a 3
    store.addDrink({ amountMl: 1200, drinkId: 'coca_zero' }); // 1200 * 0.85 = 1020 ml effettivi
    assert.equal(store.getDayTotalMl('2026-11-26'), 1020);
    assert.equal(store.calculateStreak(), 3);

    // Saltando un giorno (27 nov vuoto, 28 nov non completato) -> streak si azzera
    clock.set(new Date(2026, 10, 28, 10, 0, 0));
    assert.equal(store.calculateStreak(), 0);
  });

  it('gestisce progressione livelli anche su giorni non consecutivi e blocca mascotte non sbloccate', () => {
    const storage = createMemoryStorageAdapter();
    const clock = createFixedClock(new Date(2026, 10, 20, 12, 0, 0));
    const store = createHydrationStore({ storage, clock });
    store.setBaseDailyGoal(1000);

    // Giorno 1 completato -> ancora Lv. 0 (50% verso Lv. 1 che richiede 2 giorni)
    store.addDrink({ amountMl: 1000, drinkId: 'water' });
    let unlock = store.syncLevelUnlocks();
    assert.equal(unlock.leveledUp, false);
    assert.equal(unlock.stats.completedDays, 1);
    assert.equal(unlock.stats.progressToNextPct, 50);

    // Tentativo di selezionare mascotte Lv. 1 bloccata
    assert.equal(store.selectMascot(1).ok, false);
    assert.equal(store.getState().selectedMascot, 0);

    // Salto di 3 giorni (non consecutivo), poi completamento -> sblocca Lv. 1
    clock.set(new Date(2026, 10, 23, 18, 0, 0));
    store.addDrink({ amountMl: 1000, drinkId: 'water' });
    unlock = store.syncLevelUnlocks();
    assert.equal(unlock.leveledUp, true);
    assert.equal(unlock.newLevel.level, 1);
    assert.equal(store.getState().unlockedLevel, 1);
    assert.equal(store.getState().selectedMascot, 1);

    // Ora può tornare a Lv. 0 e riscegliere Lv. 1
    assert.equal(store.selectMascot(0).ok, true);
    assert.equal(store.getState().selectedMascot, 0);
    assert.equal(store.selectMascot(1).ok, true);
    assert.equal(store.getState().selectedMascot, 1);
  });

  it('esegue reset atomico pulendo tutte e 3 le chiavi di persistenza', () => {
    const storage = createMemoryStorageAdapter();
    const clock = createFixedClock(new Date(2026, 10, 26, 15, 0, 0));
    const store = createHydrationStore({ storage, clock });

    store.addDrink({ amountMl: 500, drinkId: 'water' });
    store.snoozeUrinePrompt(2);
    const rem = store.consumeSmartReminderIfDue();
    assert.equal(rem.due, true);

    assert.ok(storage.getItem(STORAGE_KEY));
    assert.ok(storage.getItem(URINE_SNOOZE_KEY));
    assert.ok(storage.getItem(LAST_REMINDER_KEY));

    const fresh = store.reset();
    assert.equal(fresh.dailyGoal, 2500);
    assert.equal(store.getDayTotalMl(), 0);
    assert.equal(store.getState().unlockedLevel, 0);
    assert.equal(storage.getItem(URINE_SNOOZE_KEY), null);
    assert.equal(storage.getItem(LAST_REMINDER_KEY), null);
    assert.ok(storage.getItem(STORAGE_KEY));
  });

  it('mantiene retrocompatibilità con hydropop_data_v3 (infusion->tea, legacy urineCheck) e backup JSON', () => {
    const legacyPayload = {
      dailyGoal: 2400,
      unlockedLevel: 1,
      selectedMascot: 1,
      lastActiveDate: '2026-11-25',
      settings: {
        unit: 'ml',
        selectedDrink: 'infusion',
        theme: 'dark'
      },
      customPresets: [{ id: 'cp-1', label: 'Tisana sera', ml: 300, drinkId: 'infusion' }],
      logs: {
        '2026-11-25': {
          sips: [
            { id: 's1', amountMl: 200, effectiveMl: 190, drinkId: 'infusion', label: 'Tisana', time: '21:00', timestamp: 1795636800000 }
          ],
          urineCheck: { id: 'pale_straw', label: 'Giallo paglierino', timestamp: 1795636800000 }
        }
      }
    };

    const storage = createMemoryStorageAdapter({
      [STORAGE_KEY]: JSON.stringify(legacyPayload)
    });
    const clock = createFixedClock(new Date(2026, 10, 26, 10, 0, 0));
    const store = createHydrationStore({ storage, clock });

    assert.equal(store.getState().settings.selectedDrink, 'tea');
    assert.equal(store.getState().customPresets[0].drinkId, 'tea');
    assert.equal(store.getDayTotalMl('2026-11-25'), 190);
    assert.equal(store.getDayLogs('2026-11-25')[0].drinkId, 'tea');
    assert.equal(store.getDayUrineCheck('2026-11-25')?.level, 'pale_straw');

    // Round-trip export/import backup JSON
    const exported = store.exportBackupJson();
    const parsed = JSON.parse(exported);
    assert.equal(parsed.app, 'HydroPop');
    assert.equal(parsed.version, 3);

    const storage2 = createMemoryStorageAdapter();
    const store2 = createHydrationStore({ storage: storage2, clock });
    store2.importBackupJson(exported);
    assert.equal(store2.getState().dailyGoal, 2400);
    assert.equal(store2.getDayTotalMl('2026-11-25'), 190);
    assert.equal(store2.getState().lastActiveDate, '2026-11-26');
  });

  it('rispetta finestra di veglia, snooze urine e cooldown promemoria smart', () => {
    const storage = createMemoryStorageAdapter();
    const clock = createFixedClock(new Date(2026, 10, 26, 8, 45, 0)); // 75 min dopo 07:30
    const store = createHydrationStore({ storage, clock });

    assert.equal(store.shouldShowUrinePrompt(), true);
    store.snoozeUrinePrompt(2);
    assert.equal(store.shouldShowUrinePrompt(), false);

    // Dopo 2 ore lo snooze scade
    clock.advance(2 * 3600 * 1000 + 1000);
    assert.equal(store.shouldShowUrinePrompt(), true);

    // Smart reminder rispetta intervalMinutes (90 min default)
    assert.equal(store.consumeSmartReminderIfDue().due, true);
    assert.equal(store.consumeSmartReminderIfDue().due, false);
    clock.advance(91 * 60 * 1000);
    assert.equal(store.consumeSmartReminderIfDue().due, true);

    // formatRelativeTime accetta clock esplicito
    assert.equal(formatRelativeTime(clock.now() - 125 * 60000, clock.now()), '2h 5m fa');
  });

  it('limita la finestra History ai giorni richiesti e rileva giorni precedenti salvati', () => {
    const today = new Date(2026, 10, 26, 12, 0, 0);
    const oldDate = new Date(today);
    oldDate.setDate(today.getDate() - 75);
    const recentDate = new Date(today);
    recentDate.setDate(today.getDate() - 10);

    const payload = {
      dailyGoal: 2500,
      logs: {
        [dateKey(recentDate)]: { totalMl: 1000, sips: [{ id: 'r1', amountMl: 1000, effectiveMl: 1000, drinkId: 'water', label: 'Acqua', timestamp: recentDate.getTime() }] }
      }
    };

    const storage = createMemoryStorageAdapter({ [STORAGE_KEY]: JSON.stringify(payload) });
    const clock = createFixedClock(today);
    const store = createHydrationStore({ storage, clock });

    assert.equal(store.hasSavedDaysOlderThan(60), false);
    const clamped = store.getDaysWindow(20, { maxDays: 60 });
    assert.equal(clamped.maxWeekOffset, 8);
    assert.equal(clamped.weekOffset, 8);

    // Aggiungendo un giorno salvato 75 giorni fa, hasSavedDaysOlderThan(60) diventa true
    store.getState().logs[dateKey(oldDate)] = {
      totalMl: 500,
      sips: [{ id: 'o1', amountMl: 500, effectiveMl: 500, drinkId: 'water', label: 'Acqua', timestamp: oldDate.getTime() }]
    };
    assert.equal(store.hasSavedDaysOlderThan(60), true);
    assert.equal(store.hasSavedDaysOlderThan(120), false);
  });
});
