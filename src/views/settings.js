import {
  DRINK_TYPES,
  dateKey,
  exportBackupJson,
  formatVolume,
  getLevelMeta,
  getProgressionStats,
  importBackupJson,
  saveData,
  syncDayRollover,
  syncLevelUnlocks,
  updateBaseDailyGoal
} from '../state.js';
import { playBloop } from '../audio.js';
import { escapeHtml, formatTime } from '../utils/format.js';
import { showToast } from '../ui/toast.js';
import { renderEvolutionCardsHtml } from '../ui/modals.js';

const MAX_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB guard against malformed oversized files
const GOAL_MIN = 1000;
const GOAL_MAX = 4500;

export function renderSettingsView(mainEl, state, handlers) {
  const { settings, profile } = state;
  const unit = settings.unit;
  const glassesApprox = Math.max(1, Math.round(state.dailyGoal / 250));
  const activityLabels = {
    light: 'Attività leggera',
    moderate: 'Attività moderata',
    active: 'Attività intensa'
  };
  const prog = getProgressionStats(state);
  const sliderMin = Math.min(GOAL_MIN, state.dailyGoal);
  const sliderMax = Math.max(GOAL_MAX, state.dailyGoal);

  mainEl.innerHTML = `
    <div class="view-stack view-fade" data-view="impostazioni">
      <div class="profile-card">
        <div class="profile-card__left">
          <div class="profile-avatar" aria-hidden="true">
            <span class="material-symbols-outlined icon-filled">face_6</span>
            <div class="profile-avatar__leaf">
              <span class="material-symbols-outlined icon-filled">eco</span>
            </div>
          </div>
          <div class="profile-card__body">
            <div class="profile-card__name">${escapeHtml(profile.name)}</div>
            <div class="muted-sm tabular-num">Livello ${prog.unlockedLevel} — ${prog.completedDays} ${prog.completedDays === 1 ? 'giorno' : 'giorni'} al 100%</div>
          </div>
        </div>
        <button type="button" class="icon-circle-btn" id="btn-edit-profile" aria-label="Modifica nome profilo">
          <span class="material-symbols-outlined" aria-hidden="true">edit</span>
        </button>
      </div>

      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined icon-filled icon--primary" aria-hidden="true">water_full</span>
            <h2 class="section-heading">Obiettivo idrico</h2>
          </div>
        </div>

        <div class="card-surface">
          <div class="goal-stepper-box">
            <span class="field-label">Target giornaliero</span>
            <div class="stepper-controls">
              <button type="button" class="stepper-btn" id="btn-goal-dec" aria-label="Diminuisci obiettivo di 100 ml">
                <span class="material-symbols-outlined" aria-hidden="true">remove</span>
              </button>
              <div class="stepper-readout">
                <div class="stepper-value-row">
                  <span class="hero-current hero-current--compact tabular-num" id="settings-goal-val">${formatVolume(state.dailyGoal, unit, false)}</span>
                  <span class="stepper-unit">${unit === 'oz' ? 'fl oz' : 'ml'}</span>
                </div>
                <span class="muted-sm tabular-num" id="settings-goal-glasses">circa ${glassesApprox} ${glassesApprox === 1 ? 'bicchiere' : 'bicchieri'} da 250 ml</span>
              </div>
              <button type="button" class="stepper-btn" id="btn-goal-inc" aria-label="Aumenta obiettivo di 100 ml">
                <span class="material-symbols-outlined" aria-hidden="true">add</span>
              </button>
            </div>
            <input
              id="settings-goal-range"
              class="goal-range"
              type="range"
              min="${sliderMin}"
              max="${sliderMax}"
              step="50"
              value="${state.dailyGoal}"
              aria-label="Regola obiettivo giornaliero"
            />
          </div>

          <button type="button" class="callout-row" id="btn-smart-calc">
            <div class="callout-row__left">
              <div class="callout-badge callout-badge--primary" aria-hidden="true">
                <span class="material-symbols-outlined">magic_button</span>
              </div>
              <div class="callout-row__text">
                <div class="callout-row__title">Ricalcola con stile di vita</div>
                <div class="muted-sm tabular-num">${profile.weightKg} kg — ${escapeHtml(activityLabels[profile.activity] || activityLabels.moderate)}</div>
              </div>
            </div>
            <span class="material-symbols-outlined callout-row__chevron" aria-hidden="true">chevron_right</span>
          </button>

          <div class="drink-factors-block">
            <span class="field-label">Coefficienti di idratazione</span>
            <div class="drink-chips drink-chips--static">
              ${DRINK_TYPES.map(
                (d) => `
                <span class="drink-chip drink-chip--info">
                  <span class="material-symbols-outlined icon-filled" aria-hidden="true">${d.icon}</span>
                  <span>${escapeHtml(d.label)} ${Math.round(d.factor * 100)}%</span>
                </span>
              `
              ).join('')}
            </div>
          </div>
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined icon-filled icon--secondary" aria-hidden="true">schedule</span>
            <h2 class="section-heading">Promemoria e ritmo</h2>
          </div>
        </div>

        <div class="card-surface">
          <div class="toggle-row">
            <div class="toggle-row__text">
              <label class="toggle-row__title" for="toggle-reminders">Promemoria intelligenti</label>
              <div class="muted-sm">Avvisi discreti quando apri o usi l'app se sei indietro rispetto al ritmo</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="toggle-reminders" ${settings.smartReminders ? 'checked' : ''} />
              <span class="switch-track"></span>
            </label>
          </div>

          <div class="time-grid">
            <label class="time-card">
              <span class="time-card__head time-card__head--wake">
                <span class="material-symbols-outlined icon-filled" aria-hidden="true">wb_sunny</span>
                <span>Sveglia</span>
              </span>
              <input type="time" class="time-input tabular-num" id="input-wake" value="${escapeHtml(settings.wakeTime)}" />
              <span class="muted-sm">Inizio finestra</span>
            </label>
            <label class="time-card">
              <span class="time-card__head time-card__head--sleep">
                <span class="material-symbols-outlined icon-filled" aria-hidden="true">bedtime</span>
                <span>Sonno</span>
              </span>
              <input type="time" class="time-input tabular-num" id="input-sleep" value="${escapeHtml(settings.sleepTime)}" />
              <span class="muted-sm">Pausa notturna</span>
            </label>
          </div>

          <div class="field-group">
            <span class="field-label">Intervallo avvisi</span>
            <div class="segmented" role="radiogroup" aria-label="Intervallo notifiche">
              ${[
                { min: 60, label: 'Ogni ora' },
                { min: 90, label: 'Ogni 90 min' },
                { min: 120, label: 'Ogni 2 ore' }
              ]
                .map((opt) => {
                  const active = settings.intervalMinutes === opt.min;
                  return `
                    <button
                      type="button"
                      class="segmented__btn ${active ? 'is-active' : ''}"
                      role="radio"
                      aria-checked="${active}"
                      data-interval="${opt.min}"
                    >
                      ${opt.label}
                    </button>
                  `;
                })
                .join('')}
            </div>
            <span class="field-hint">Su mobile gli avvisi browser funzionano quando l'app è aperta o attiva di recente.</span>
          </div>

          <div class="callout-row callout-row--static">
            <div class="callout-row__left">
              <div class="callout-badge callout-badge--secondary" aria-hidden="true">
                <span class="material-symbols-outlined">music_note</span>
              </div>
              <div class="callout-row__text">
                <div class="callout-row__title">Suono goccia HydroPop</div>
                <div class="muted-sm">${settings.soundEnabled ? 'Attivo al tocco dei pulsanti rapidi' : 'Disattivato nelle preferenze'}</div>
              </div>
            </div>
            <button type="button" class="icon-circle-btn icon-circle-btn--surface" id="btn-test-sound" aria-label="Ascolta anteprima suono">
              <span class="material-symbols-outlined" aria-hidden="true">play_arrow</span>
            </button>
          </div>
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined icon-filled icon--tertiary" aria-hidden="true">auto_awesome</span>
            <h2 class="section-heading">Galleria mascotte</h2>
          </div>
          <span class="pill-metric tabular-num">${prog.completedDays} ${prog.completedDays === 1 ? 'giorno' : 'giorni'}</span>
        </div>
        <p class="section-caption">
          Completa il 100% del tuo obiettivo giornaliero (anche in giorni non consecutivi) per sbloccare tutte le 6 forme.
        </p>

        <div class="xp-card xp-card--static">
          <div class="xp-card__top">
            <span class="xp-card__label">
              ${
                prog.nextLevel
                  ? `Prossima: Lv. ${prog.nextLevel.level} ${escapeHtml(prog.nextLevel.name)}`
                  : 'Tutte le 6 mascotte sbloccate'
              }
            </span>
            <span class="xp-card__pct tabular-num">
              ${prog.nextLevel ? `${prog.completedDays}/${prog.nextLevel.daysRequired} g` : `${prog.completedDays} g`}
            </span>
          </div>
          <div class="xp-bar-track" aria-hidden="true">
            <div class="xp-bar-fill" style="width:${prog.progressToNextPct}%"></div>
          </div>
        </div>

        <div class="mascot-grid">
          ${renderEvolutionCardsHtml(state, prog)}
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined icon--muted" aria-hidden="true">tune</span>
            <h2 class="section-heading">Preferenze e backup</h2>
          </div>
        </div>

        <div class="card-surface">
          <div class="toggle-row toggle-row--stack">
            <div class="toggle-row__text">
              <div class="toggle-row__title">Tema interfaccia</div>
              <div class="muted-sm">Aspetto chiaro, scuro o automatico di sistema</div>
            </div>
            <div class="segmented" role="radiogroup" aria-label="Tema interfaccia">
              ${[
                { id: 'system', label: 'Sistema' },
                { id: 'light', label: 'Chiaro' },
                { id: 'dark', label: 'Scuro' }
              ]
                .map((opt) => {
                  const active = (settings.theme || 'system') === opt.id;
                  return `
                    <button
                      type="button"
                      class="segmented__btn ${active ? 'is-active' : ''}"
                      role="radio"
                      aria-checked="${active}"
                      data-theme-opt="${opt.id}"
                    >
                      ${opt.label}
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>

          <div class="toggle-row">
            <div class="toggle-row__text">
              <div class="toggle-row__title">Unità di misura</div>
              <div class="muted-sm">Mostrata su contatori e contenitori</div>
            </div>
            <div class="segmented segmented--2 segmented--compact" role="radiogroup" aria-label="Unità di misura">
              <button type="button" class="segmented__btn ${unit === 'ml' ? 'is-active' : ''}" role="radio" aria-checked="${unit === 'ml'}" data-unit="ml">ml</button>
              <button type="button" class="segmented__btn ${unit === 'oz' ? 'is-active' : ''}" role="radio" aria-checked="${unit === 'oz'}" data-unit="oz">fl oz</button>
            </div>
          </div>

          <div class="toggle-row">
            <div class="toggle-row__text">
              <label class="toggle-row__title" for="toggle-sound">Suoni interattivi</label>
              <div class="muted-sm">Feedback acustico quando aggiungi acqua</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="toggle-sound" ${settings.soundEnabled ? 'checked' : ''} />
              <span class="switch-track"></span>
            </label>
          </div>

          <button type="button" class="callout-row callout-row--subtle" id="btn-export-backup">
            <div class="callout-row__left">
              <div class="callout-badge callout-badge--mint" aria-hidden="true">
                <span class="material-symbols-outlined">download</span>
              </div>
              <div class="callout-row__text">
                <div class="callout-row__title">Esporta backup JSON</div>
                <div class="muted-sm">Salva storico, livelli e preferenze</div>
              </div>
            </div>
            <span class="material-symbols-outlined callout-row__chevron" aria-hidden="true">chevron_right</span>
          </button>

          <button type="button" class="callout-row callout-row--subtle" id="btn-import-backup">
            <div class="callout-row__left">
              <div class="callout-badge callout-badge--tertiary" aria-hidden="true">
                <span class="material-symbols-outlined">upload_file</span>
              </div>
              <div class="callout-row__text">
                <div class="callout-row__title">Importa backup JSON</div>
                <div class="muted-sm">Ripristina i dati da un file esportato</div>
              </div>
            </div>
            <span class="material-symbols-outlined callout-row__chevron" aria-hidden="true">chevron_right</span>
          </button>
          <input type="file" id="input-import-file" accept="application/json,.json" hidden />

          <button type="button" class="callout-row callout-row--subtle" id="btn-reset-demo">
            <div class="callout-row__left">
              <div class="callout-badge callout-badge--danger" aria-hidden="true">
                <span class="material-symbols-outlined">restart_alt</span>
              </div>
              <div class="callout-row__text">
                <div class="callout-row__title">Azzera tutti i dati</div>
                <div class="muted-sm tabular-num">Ultimo salvataggio alle ${formatTime(state.lastSavedAt)}</div>
              </div>
            </div>
            <span class="material-symbols-outlined callout-row__chevron" aria-hidden="true">chevron_right</span>
          </button>
        </div>
      </section>

      <footer class="app-footer">
        <div class="footer-version">
          <span class="material-symbols-outlined" aria-hidden="true">water_drop</span>
          <span>HydroPop PWA</span>
        </div>
        <span class="muted-sm">Idratazione quotidiana, offline-first</span>
      </footer>
    </div>
  `;

  const updateGoal = (nextMl) => {
    const rounded = Math.round(nextMl / 50) * 50;
    updateBaseDailyGoal(state, rounded);
    syncLevelUnlocks(state);
    handlers.onRefresh();
  };

  mainEl.querySelector('#btn-goal-dec')?.addEventListener('click', () => updateGoal(state.dailyGoal - 100));
  mainEl.querySelector('#btn-goal-inc')?.addEventListener('click', () => updateGoal(state.dailyGoal + 100));

  const rangeEl = mainEl.querySelector('#settings-goal-range');
  rangeEl?.addEventListener('input', (e) => {
    updateBaseDailyGoal(state, Number(e.target.value));
    const valEl = mainEl.querySelector('#settings-goal-val');
    const glassesEl = mainEl.querySelector('#settings-goal-glasses');
    if (valEl) valEl.textContent = formatVolume(state.dailyGoal, state.settings.unit, false);
    if (glassesEl) {
      const g = Math.max(1, Math.round(state.dailyGoal / 250));
      glassesEl.textContent = `circa ${g} ${g === 1 ? 'bicchiere' : 'bicchieri'} da 250 ml`;
    }
  });
  rangeEl?.addEventListener('change', () => {
    syncLevelUnlocks(state);
    handlers.onRefresh();
  });

  mainEl.querySelector('#btn-edit-profile')?.addEventListener('click', handlers.onOpenProfile);
  mainEl.querySelector('#btn-smart-calc')?.addEventListener('click', handlers.onOpenLifestyle);

  mainEl.querySelector('#toggle-reminders')?.addEventListener('change', async (e) => {
    const enabled = e.target.checked;
    state.settings.smartReminders = enabled;
    saveData(state);
    if (enabled && 'Notification' in window && Notification.permission === 'default') {
      const perm = await Notification.requestPermission().catch(() => 'denied');
      showToast(perm === 'granted' ? 'Promemoria attivati' : 'Promemoria salvati (notifiche browser disattivate)');
    } else {
      showToast(enabled ? 'Promemoria intelligenti attivi' : 'Promemoria disattivati');
    }
  });

  mainEl.querySelector('#input-wake')?.addEventListener('change', (e) => {
    if (e.target.value) {
      state.settings.wakeTime = e.target.value;
      saveData(state);
    }
  });
  mainEl.querySelector('#input-sleep')?.addEventListener('change', (e) => {
    if (e.target.value) {
      state.settings.sleepTime = e.target.value;
      saveData(state);
    }
  });

  mainEl.querySelectorAll('[data-interval]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.intervalMinutes = Number(btn.dataset.interval);
      saveData(state);
      handlers.onRefresh();
      showToast(`Intervallo aggiornato: ogni ${state.settings.intervalMinutes} min`);
    });
  });

  mainEl.querySelector('#btn-test-sound')?.addEventListener('click', () => {
    playBloop(true);
    showToast(
      state.settings.soundEnabled
        ? 'Anteprima suono riprodotta'
        : 'Anteprima suono (suoni interattivi disattivati)'
    );
  });

  mainEl.querySelectorAll('[data-mascot-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lvlNum = Number(btn.dataset.mascotLevel);
      const unlocked = btn.dataset.unlocked === 'true';
      const chosen = getLevelMeta(lvlNum);
      if (!unlocked) {
        showToast(`Bloccata: completa ${chosen.hint.toLowerCase()}.`);
        return;
      }
      state.selectedMascot = lvlNum;
      saveData(state);
      handlers.onRefresh();
      showToast(`Mascotte "${chosen.name}" selezionata`);
    });
  });

  mainEl.querySelectorAll('[data-theme-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.theme = btn.dataset.themeOpt;
      saveData(state);
      handlers.onThemeChange?.(state.settings.theme);
      handlers.onRefresh();
      const labels = { system: 'Sistema', light: 'Chiaro', dark: 'Scuro' };
      showToast(`Tema impostato su ${labels[state.settings.theme] || 'Sistema'}`);
    });
  });

  mainEl.querySelectorAll('[data-unit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.unit = btn.dataset.unit;
      saveData(state);
      handlers.onRefresh();
      showToast(`Unità impostata su ${state.settings.unit === 'oz' ? 'fl oz' : 'ml'}`);
    });
  });

  mainEl.querySelector('#toggle-sound')?.addEventListener('change', (e) => {
    state.settings.soundEnabled = e.target.checked;
    saveData(state);
    handlers.onRefresh();
    showToast(state.settings.soundEnabled ? 'Suoni interattivi attivati' : 'Suoni interattivi disattivati');
  });

  mainEl.querySelector('#btn-export-backup')?.addEventListener('click', () => {
    const json = exportBackupJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hydropop-backup-${dateKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Backup JSON esportato');
  });

  const fileInput = mainEl.querySelector('#input-import-file');
  mainEl.querySelector('#btn-import-backup')?.addEventListener('click', () => {
    fileInput?.click();
  });

  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_IMPORT_BYTES) {
        throw new Error('File troppo grande (massimo 2 MB). Seleziona un backup JSON di HydroPop.');
      }
      const text = await file.text();
      const imported = importBackupJson(text);
      syncDayRollover(imported);
      syncLevelUnlocks(imported);
      handlers.onStateReplaced(imported);
      showToast('Backup importato correttamente');
    } catch (err) {
      showToast(err?.message || 'Impossibile leggere il file JSON selezionato.', 'error');
    } finally {
      fileInput.value = '';
    }
  });

  mainEl.querySelector('#btn-reset-demo')?.addEventListener('click', handlers.onOpenReset);
}
