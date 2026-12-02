import { DRINK_TYPES } from '../drinks.js';
import { playBloop } from '../audio.js';
import { escapeHtml, formatRelativeTime, formatTime, formatVolume } from '../utils/format.js';
import { showToast } from '../ui/toast.js';
import { bindEvolutionCards, renderEvolutionCardsHtml } from '../ui/modals.js';

const MAX_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB guard against malformed oversized files
const GOAL_MIN = 1000;
const GOAL_MAX = 4500;

function renderAccountSyncSection(sync) {
  if (!sync || !sync.hasSessionHint) {
    return `
      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined icon-filled icon--primary" aria-hidden="true">cloud_sync</span>
            <h2 class="section-heading">Account &amp; Cloud Sync</h2>
          </div>
          <span class="sync-pill sync-pill--guest">Ospite locale</span>
        </div>

        <div class="card-surface account-card">
          <p class="muted-sm">
            I dati sono salvati solo su questo dispositivo. Accedi o crea un account per sincronizzare telefono e iPad, mantenendo sempre i tuoi progressi locali.
          </p>
          <button type="button" class="btn-primary btn-full" id="btn-account-auth">
            Accedi o crea account
          </button>
        </div>
      </section>
    `;
  }

  const statusMap = {
    synced: { label: 'Sincronizzato', cls: 'sync-pill--synced', icon: 'cloud_done' },
    syncing: { label: 'Sincronizzazione…', cls: 'sync-pill--syncing', icon: 'sync' },
    pending: { label: 'In attesa di sync', cls: 'sync-pill--pending', icon: 'cloud_upload' },
    offline: { label: 'Offline', cls: 'sync-pill--offline', icon: 'cloud_off' },
    error: { label: 'Errore sync', cls: 'sync-pill--error', icon: 'sync_problem' },
    guest: { label: 'Ospite locale', cls: 'sync-pill--guest', icon: 'cloud_off' }
  };
  const badge = statusMap[sync.status] || statusMap.pending;
  const lastSyncedLabel = sync.lastSyncedAt
    ? `Ultimo sync: ${formatRelativeTime(sync.lastSyncedAt)}`
    : 'Primo sync in attesa';
  const subText =
    sync.status === 'error' && sync.lastError
      ? sync.lastError
      : sync.status === 'offline'
        ? 'Le modifiche restano in locale e verranno sincronizzate al ritorno della rete'
        : lastSyncedLabel;

  return `
    <section class="settings-section">
      <div class="settings-section__head">
        <div class="settings-section__title">
          <span class="material-symbols-outlined icon-filled icon--primary" aria-hidden="true">${badge.icon}</span>
          <h2 class="section-heading">Account &amp; Cloud Sync</h2>
        </div>
        <span class="sync-pill ${badge.cls}">${escapeHtml(badge.label)}</span>
      </div>

      <div class="card-surface account-card">
        <div class="account-meta">
          <div class="account-email">${escapeHtml(sync.userEmail || 'Account collegato')}</div>
          <div class="muted-sm">${escapeHtml(subText)}</div>
        </div>

        <div class="account-actions-row">
          <button
            type="button"
            class="btn-secondary"
            id="btn-account-sync"
            ${sync.status === 'syncing' ? 'disabled' : ''}
          >
            ${sync.status === 'syncing' ? 'Sincronizzo…' : 'Sincronizza ora'}
          </button>
          <button type="button" class="btn-secondary" id="btn-account-logout">
            Esci
          </button>
        </div>

        <button type="button" class="callout-row callout-row--subtle" id="btn-account-delete">
          <div class="callout-row__left">
            <div class="callout-badge callout-badge--danger" aria-hidden="true">
              <span class="material-symbols-outlined">delete_forever</span>
            </div>
            <div class="callout-row__text">
              <div class="callout-row__title">Elimina account e dati cloud</div>
              <div class="muted-sm">Cancellazione definitiva e irreversibile</div>
            </div>
          </div>
          <span class="material-symbols-outlined callout-row__chevron" aria-hidden="true">chevron_right</span>
        </button>
      </div>
    </section>
  `;
}

export function renderSettingsView(mainEl, store, handlers) {
  const state = store.getState();
  const { settings, profile } = state;
  const unit = settings.unit;
  const glassesApprox = Math.max(1, Math.round(state.dailyGoal / 250));
  const activityLabels = {
    light: 'Attività leggera',
    moderate: 'Attività moderata',
    active: 'Attività intensa'
  };
  const prog = store.getProgressionStats();
  const sliderMin = Math.min(GOAL_MIN, state.dailyGoal);
  const sliderMax = Math.max(GOAL_MAX, state.dailyGoal);
  const sync = handlers.getSyncSnapshot?.() || null;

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

      ${renderAccountSyncSection(sync)}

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
        <button type="button" class="text-link-btn footer-privacy-link" id="btn-open-privacy">
          Privacy Policy
        </button>
      </footer>
    </div>
  `;

  const updateGoal = (nextMl) => {
    const rounded = Math.round(nextMl / 50) * 50;
    store.setBaseDailyGoal(rounded);
    store.syncLevelUnlocks();
    handlers.onRefresh();
  };

  mainEl.querySelector('#btn-goal-dec')?.addEventListener('click', () => updateGoal(store.getState().dailyGoal - 100));
  mainEl.querySelector('#btn-goal-inc')?.addEventListener('click', () => updateGoal(store.getState().dailyGoal + 100));

  const rangeEl = mainEl.querySelector('#settings-goal-range');
  rangeEl?.addEventListener('input', (e) => {
    const nextGoal = store.setBaseDailyGoal(Number(e.target.value));
    const valEl = mainEl.querySelector('#settings-goal-val');
    const glassesEl = mainEl.querySelector('#settings-goal-glasses');
    if (valEl) valEl.textContent = formatVolume(nextGoal, store.getState().settings.unit, false);
    if (glassesEl) {
      const g = Math.max(1, Math.round(nextGoal / 250));
      glassesEl.textContent = `circa ${g} ${g === 1 ? 'bicchiere' : 'bicchieri'} da 250 ml`;
    }
  });
  rangeEl?.addEventListener('change', () => {
    store.syncLevelUnlocks();
    handlers.onRefresh();
  });

  mainEl.querySelector('#btn-edit-profile')?.addEventListener('click', handlers.onOpenProfile);
  mainEl.querySelector('#btn-smart-calc')?.addEventListener('click', handlers.onOpenLifestyle);

  mainEl.querySelector('#toggle-reminders')?.addEventListener('change', async (e) => {
    const enabled = e.target.checked;
    store.updateSettings({ smartReminders: enabled });
    if (enabled && 'Notification' in window && Notification.permission === 'default') {
      const perm = await Notification.requestPermission().catch(() => 'denied');
      showToast(perm === 'granted' ? 'Promemoria attivati' : 'Promemoria salvati (notifiche browser disattivate)');
    } else {
      showToast(enabled ? 'Promemoria intelligenti attivi' : 'Promemoria disattivati');
    }
  });

  mainEl.querySelector('#input-wake')?.addEventListener('change', (e) => {
    if (e.target.value) {
      store.updateSettings({ wakeTime: e.target.value });
    }
  });
  mainEl.querySelector('#input-sleep')?.addEventListener('change', (e) => {
    if (e.target.value) {
      store.updateSettings({ sleepTime: e.target.value });
    }
  });

  mainEl.querySelectorAll('[data-interval]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const updated = store.updateSettings({ intervalMinutes: Number(btn.dataset.interval) });
      handlers.onRefresh();
      showToast(`Intervallo aggiornato: ogni ${updated.intervalMinutes} min`);
    });
  });

  mainEl.querySelector('#btn-test-sound')?.addEventListener('click', () => {
    playBloop(true);
    showToast(
      store.getState().settings.soundEnabled
        ? 'Anteprima suono riprodotta'
        : 'Anteprima suono (suoni interattivi disattivati)'
    );
  });

  bindEvolutionCards(mainEl, {
    onSelectMascot: handlers.onSelectMascot
  });

  mainEl.querySelectorAll('[data-theme-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const updated = store.updateSettings({ theme: btn.dataset.themeOpt });
      handlers.onThemeChange?.(updated.theme);
      handlers.onRefresh();
      const labels = { system: 'Sistema', light: 'Chiaro', dark: 'Scuro' };
      showToast(`Tema impostato su ${labels[updated.theme] || 'Sistema'}`);
    });
  });

  mainEl.querySelectorAll('[data-unit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const updated = store.updateSettings({ unit: btn.dataset.unit });
      handlers.onRefresh();
      showToast(`Unità impostata su ${updated.unit === 'oz' ? 'fl oz' : 'ml'}`);
    });
  });

  mainEl.querySelector('#toggle-sound')?.addEventListener('change', (e) => {
    const updated = store.updateSettings({ soundEnabled: e.target.checked });
    handlers.onRefresh();
    showToast(updated.soundEnabled ? 'Suoni interattivi attivati' : 'Suoni interattivi disattivati');
  });

  mainEl.querySelector('#btn-export-backup')?.addEventListener('click', () => {
    const json = store.exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hydropop-backup-${store.todayKey()}.json`;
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
      store.importBackupJson(text);
      handlers.onStateReplaced();
      showToast('Backup importato correttamente');
    } catch (err) {
      showToast(err?.message || 'Impossibile leggere il file JSON selezionato.', 'error');
    } finally {
      fileInput.value = '';
    }
  });

  mainEl.querySelector('#btn-reset-demo')?.addEventListener('click', handlers.onOpenReset);
  mainEl.querySelector('#btn-account-auth')?.addEventListener('click', () => handlers.onOpenAuth?.('login'));
  mainEl.querySelector('#btn-account-sync')?.addEventListener('click', () => handlers.onManualSync?.());
  mainEl.querySelector('#btn-account-logout')?.addEventListener('click', () => handlers.onOpenLogout?.());
  mainEl.querySelector('#btn-account-delete')?.addEventListener('click', () => handlers.onOpenDeleteAccount?.());
  mainEl.querySelector('#btn-open-privacy')?.addEventListener('click', () => handlers.onOpenPrivacy?.());
}
