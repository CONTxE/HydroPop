import {
  calculateStreak,
  dateKey,
  formatVolume,
  getDayLogs,
  getDaysWindow,
  getDrinkMeta,
  getProgressionStats,
  removeLogById
} from '../state.js';
import { escapeHtml, formatTime } from '../utils/format.js';
import { showToast } from '../ui/toast.js';

export function renderHistoryView(mainEl, state, selectedDayKey, weekOffset = 0, handlers) {
  const unit = state.settings.unit;
  const win = getDaysWindow(state, weekOffset);
  const days = win.days;
  const streak = calculateStreak(state);
  const prog = getProgressionStats(state);

  const activeKey = days.some((d) => d.key === selectedDayKey) ? selectedDayKey : days[days.length - 1].key;
  const selectedDay = days.find((d) => d.key === activeKey) || days[days.length - 1];
  const selectedGoalMl = selectedDay.goalMl;

  const totalWeekMl = days.reduce((s, d) => s + d.totalMl, 0);
  const hasAnyWeekData = totalWeekMl > 0;
  const maxChartMl = Math.max(selectedGoalMl * 1.2, ...days.map((d) => Math.max(d.totalMl, d.goalMl)), 1000);
  const targetBottomPct = Math.max(12, Math.min(92, (selectedGoalMl / maxChartMl) * 100));

  const avgMl = Math.round(totalWeekMl / days.length);
  const reachedCount = days.filter((d) => d.reached).length;
  const reachedPct = Math.round((reachedCount / days.length) * 100);
  const bestDay = hasAnyWeekData
    ? days.reduce((best, d) => (d.totalMl > best.totalMl ? d : best), days[0])
    : null;

  const selectedLogs = [...getDayLogs(state, selectedDay.key)].reverse();
  const remainingSelected = Math.max(0, selectedGoalMl - selectedDay.totalMl);
  const surplusSelected = Math.max(0, selectedDay.totalMl - selectedGoalMl);

  let footerStatusText;
  if (selectedDay.totalMl === 0) {
    footerStatusText = 'Nessuna bevuta registrata';
  } else if (surplusSelected > 0) {
    footerStatusText = `Obiettivo superato (+${formatVolume(surplusSelected, unit)})`;
  } else if (remainingSelected === 0) {
    footerStatusText = 'Obiettivo raggiunto';
  } else {
    footerStatusText = `Mancano ${formatVolume(remainingSelected, unit)}`;
  }

  mainEl.innerHTML = `
    <div class="view-stack view-fade" data-view="storico">
      <section class="section-stack">
        <div class="view-intro">
          <h2 class="headline-lg">I tuoi progressi</h2>
          <p class="view-subtitle">Andamento degli ultimi 7 giorni</p>
        </div>

        <div class="streak-card">
          <div class="streak-icon" aria-hidden="true">
            <span class="material-symbols-outlined icon-filled">local_fire_department</span>
          </div>
          <div class="streak-text">
            <div class="streak-title">
              <span class="streak-days tabular-num">${streak} ${streak === 1 ? 'giorno' : 'giorni'}</span>
              <span class="muted-sm">${streak === 1 ? 'consecutivo' : 'consecutivi'}</span>
            </div>
            <p class="streak-sub">${
              prog.completedDays > 0
                ? `${prog.completedDays} ${prog.completedDays === 1 ? 'giorno completato' : 'giorni completati'} al 100%`
                : 'Completa il tuo primo obiettivo giornaliero'
            }</p>
          </div>
          <span class="record-badge tabular-num">Lv. ${prog.unlockedLevel}</span>
        </div>
      </section>

      <section class="card-surface" aria-label="Grafico idratazione settimanale">
        <div class="chart-header">
          <div class="chart-title-wrap">
            <span class="dot-primary" aria-hidden="true"></span>
            <h3 class="section-heading">Idratazione giornaliera</h3>
          </div>
          <span class="muted-sm tabular-num">Obiettivo ${formatVolume(selectedGoalMl, unit)}</span>
        </div>

        <div class="week-nav" role="group" aria-label="Navigazione settimane">
          <button type="button" class="week-nav__btn" id="btn-week-prev" aria-label="Settimana precedente">
            <span class="material-symbols-outlined" aria-hidden="true">chevron_left</span>
          </button>
          <span class="week-nav__label">${escapeHtml(win.rangeLabel)}</span>
          <button type="button" class="week-nav__btn" id="btn-week-next" aria-label="Settimana successiva" ${win.isCurrentWeek ? 'disabled' : ''}>
            <span class="material-symbols-outlined" aria-hidden="true">chevron_right</span>
          </button>
        </div>

        <div class="chart-frame">
          <div class="chart-bars">
            <div class="chart-target-line" style="bottom: calc(24px + (100% - 50px) * ${(targetBottomPct / 100).toFixed(4)})" aria-hidden="true">
              <div class="chart-target-line__dash"></div>
            </div>

            ${days
              .map((d) => {
                const isEmpty = d.totalMl <= 0;
                const heightPct = isEmpty ? 0 : Math.max(8, Math.min(100, Math.round((d.totalMl / maxChartMl) * 100)));
                const isSelected = d.key === selectedDay.key;
                const barCls = isEmpty
                  ? 'bar-capsule--empty'
                  : d.isToday
                    ? 'bar-capsule--today'
                    : d.reached
                      ? 'bar-capsule--reached'
                      : '';
                return `
                  <button
                    type="button"
                    class="bar-col ${d.isToday ? 'bar-col--today' : ''} ${isSelected ? 'is-selected' : ''}"
                    data-day-key="${d.key}"
                    aria-pressed="${isSelected}"
                    aria-label="${d.dayShort} ${d.dateLabel}: ${formatVolume(d.totalMl, unit)}"
                  >
                    <span class="bar-top-slot" aria-hidden="true">
                      ${
                        d.isToday
                          ? `<span class="bar-today-tag">Oggi</span>`
                          : d.reached
                            ? `<span class="bar-star"><span class="material-symbols-outlined icon-filled">stars</span></span>`
                            : ''
                      }
                    </span>
                    <span class="bar-track">
                      <span class="bar-capsule ${barCls}" style="height:${isEmpty ? '6px' : `${heightPct}%`}">
                        ${d.isToday && !isEmpty ? '<span class="material-symbols-outlined" aria-hidden="true">water_drop</span>' : ''}
                      </span>
                    </span>
                    <span class="bar-day">
                      ${d.dayShort}
                      ${d.urineCheck ? `<span class="bar-check-dot" style="background:${d.urineCheck.color}" title="Check: ${escapeHtml(d.urineCheck.label)}"></span>` : ''}
                    </span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>

        <div class="chart-footer">
          <span class="muted-sm">
            ${selectedDay.isToday ? 'Totale di oggi' : escapeHtml(selectedDay.dateLabel)}:
            <strong class="tabular-num">${formatVolume(selectedDay.totalMl, unit)}</strong>
          </span>
          <span class="chart-footer__status ${remainingSelected === 0 && selectedDay.totalMl > 0 ? 'is-reached' : ''}">
            ${escapeHtml(footerStatusText)}
          </span>
        </div>
      </section>

      <section class="section-stack">
        <h3 class="section-heading">Riepilogo settimanale</h3>
        <div class="summary-grid">
          <div class="summary-card">
            <div class="summary-icon summary-icon--primary" aria-hidden="true">
              <span class="material-symbols-outlined">water_full</span>
            </div>
            <span class="summary-label">Media</span>
            <span class="summary-val tabular-num">${hasAnyWeekData ? formatVolume(avgMl, unit, false) : '—'}</span>
            <span class="muted-sm">${hasAnyWeekData ? (unit === 'oz' ? 'fl oz / g' : 'ml / giorno') : 'Nessun dato'}</span>
          </div>
          <div class="summary-card">
            <div class="summary-icon summary-icon--tertiary" aria-hidden="true">
              <span class="material-symbols-outlined">verified</span>
            </div>
            <span class="summary-label">Obiettivi</span>
            <span class="summary-val summary-val--tertiary tabular-num">${reachedCount}/7</span>
            <span class="muted-sm tabular-num">${reachedPct}%</span>
          </div>
          <div class="summary-card">
            <div class="summary-icon summary-icon--secondary" aria-hidden="true">
              <span class="material-symbols-outlined">emoji_events</span>
            </div>
            <span class="summary-label">Migliore</span>
            <span class="summary-val summary-val--secondary">${bestDay ? bestDay.dayShort : '—'}</span>
            <span class="muted-sm tabular-num">${bestDay ? formatVolume(bestDay.totalMl, unit) : 'Nessun dato'}</span>
          </div>
        </div>
      </section>

      <section class="section-stack">
        <div class="section-row">
          <h3 class="section-heading">${selectedDay.isToday ? 'Registro di oggi' : `Registro del ${escapeHtml(selectedDay.dateLabel)}`}</h3>
          <span class="sips-count tabular-num">${selectedLogs.length} ${selectedLogs.length === 1 ? 'bevuta' : 'bevute'}</span>
        </div>
        ${
          selectedDay.urineCheck
            ? `
              <div class="history-check-pill">
                <span class="history-check-dot" style="background:${selectedDay.urineCheck.color}" aria-hidden="true"></span>
                <span>Check idratazione: <strong>${escapeHtml(selectedDay.urineCheck.label)}</strong> · ${escapeHtml(selectedDay.urineCheck.status)}</span>
              </div>
            `
            : ''
        }

        <div class="log-list">
          ${
            selectedLogs.length === 0
              ? `
                <div class="empty-card">
                  <div class="empty-card__icon" aria-hidden="true">
                    <span class="material-symbols-outlined">water_drop</span>
                  </div>
                  <p class="empty-card__title">${
                    selectedDay.isToday ? 'Nessuna bevuta registrata oggi' : 'Nessuna bevuta in questa giornata'
                  }</p>
                  <p class="empty-card__copy">${
                    selectedDay.isToday
                      ? 'Aggiungi il primo bicchiere dalla schermata Oggi per iniziare a riempire la tua mascotte.'
                      : 'Seleziona un altro giorno nel grafico o registra una bevuta di oggi.'
                  }</p>
                  ${
                    selectedDay.isToday
                      ? `<button type="button" class="btn-primary" id="btn-empty-go-today">Vai a Oggi</button>`
                      : ''
                  }
                </div>
              `
              : selectedLogs
                  .map((item) => {
                    const dMeta = getDrinkMeta(item.drinkId);
                    return `
                      <div class="log-item">
                        <div class="log-item__left">
                          <div class="log-item__icon log-item__icon--${dMeta.tone}" aria-hidden="true">
                            <span class="material-symbols-outlined">${dMeta.icon}</span>
                          </div>
                          <div class="log-item__body">
                            <div class="log-item__title">${escapeHtml(item.label)}</div>
                            <div class="muted-sm tabular-num">Ore ${escapeHtml(item.time || formatTime(item.timestamp))} — ${escapeHtml(dMeta.detail)}</div>
                          </div>
                        </div>
                        <div class="log-item__right">
                          <span class="log-amount-pill tabular-num">+${formatVolume(item.effectiveMl, unit)}</span>
                          <button type="button" class="log-delete-btn" data-delete-log="${escapeHtml(item.id)}" aria-label="Elimina ${escapeHtml(item.label)}">
                            <span class="material-symbols-outlined" aria-hidden="true">delete</span>
                          </button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      </section>
    </div>
  `;

  mainEl.querySelector('#btn-empty-go-today')?.addEventListener('click', () => handlers.onNavigate('oggi'));
  mainEl.querySelector('#btn-week-prev')?.addEventListener('click', () => handlers.onChangeWeek(win.weekOffset + 1));
  mainEl.querySelector('#btn-week-next')?.addEventListener('click', () => {
    if (win.weekOffset > 0) handlers.onChangeWeek(win.weekOffset - 1);
  });

  mainEl.querySelectorAll('[data-day-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onSelectDay(btn.dataset.dayKey);
    });
  });

  mainEl.querySelectorAll('[data-delete-log]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const removed = removeLogById(state, btn.dataset.deleteLog, selectedDay.key);
      if (removed) {
        handlers.onLogDeleted();
        showToast('Bevuta rimossa dal registro');
      }
    });
  });
}
