import { getDrinkDetail, getDrinkMeta } from '../drinks.js';
import { t } from '../i18n.js';
import { getLocalizedUrineCheck } from '../state.js';
import { escapeHtml, formatTime, formatVolume } from '../utils/format.js';
import { showToast } from '../ui/toast.js';

export const INITIAL_HISTORY_DAYS_LIMIT = 60;

export function renderHistoryView(mainEl, store, selectedDayKey, weekOffset = 0, handlers = {}) {
  const state = store.getState();
  const unit = state.settings.unit;
  const daysLimit =
    Number.isFinite(Number(handlers.historyDaysLimit)) && Number(handlers.historyDaysLimit) > 0
      ? Math.floor(Number(handlers.historyDaysLimit))
      : INITIAL_HISTORY_DAYS_LIMIT;
  const win = store.getDaysWindow(weekOffset, { maxDays: daysLimit });
  const days = win.days;
  const hasOlderSavedDays =
    typeof store.hasSavedDaysOlderThan === 'function' ? store.hasSavedDaysOlderThan(daysLimit) : false;
  const canGoPrevWeek = win.weekOffset < win.maxWeekOffset;
  const streak = store.calculateStreak();
  const prog = store.getProgressionStats();

  const activeKey = days.some((d) => d.key === selectedDayKey) ? selectedDayKey : days[days.length - 1].key;
  const selectedDay = days.find((d) => d.key === activeKey) || days[days.length - 1];
  const selectedGoalMl = selectedDay.goalMl;

  const totalWeekMl = days.reduce((s, d) => s + (Number.isFinite(d.totalMl) && d.totalMl > 0 ? d.totalMl : 0), 0);
  const hasAnyWeekData = totalWeekMl > 0;
  const safeSelectedGoalMl = Number.isFinite(selectedGoalMl) && selectedGoalMl > 0 ? selectedGoalMl : 2500;
  const maxChartMl = Math.max(
    safeSelectedGoalMl * 1.2,
    ...days.map((d) =>
      Math.max(
        Number.isFinite(d.totalMl) && d.totalMl > 0 ? d.totalMl : 0,
        Number.isFinite(d.goalMl) && d.goalMl > 0 ? d.goalMl : 0
      )
    ),
    1000
  );
  const targetBottomPct = Math.max(12, Math.min(92, (safeSelectedGoalMl / maxChartMl) * 100));

  const avgMl = Math.round(totalWeekMl / days.length);
  const reachedCount = days.filter((d) => d.reached).length;
  const reachedPct = Math.round((reachedCount / days.length) * 100);
  const bestDay = hasAnyWeekData
    ? days.reduce((best, d) => (d.totalMl > best.totalMl ? d : best), days[0])
    : null;

  const selectedLogs = [...store.getDayLogs(selectedDay.key)].reverse();
  const remainingSelected = Math.max(0, selectedGoalMl - selectedDay.totalMl);
  const surplusSelected = Math.max(0, selectedDay.totalMl - selectedGoalMl);

  let footerStatusText;
  if (selectedDay.totalMl === 0) {
    footerStatusText = t('history.noSipsRecorded');
  } else if (surplusSelected > 0) {
    footerStatusText = t('history.goalExceeded', { surplus: formatVolume(surplusSelected, unit) });
  } else if (remainingSelected === 0) {
    footerStatusText = t('history.goalReached');
  } else {
    footerStatusText = t('history.remaining', { remaining: formatVolume(remainingSelected, unit) });
  }

  const selectedDayCheck = selectedDay.urineCheck ? getLocalizedUrineCheck(selectedDay.urineCheck.level) : null;
  const isSameView = Boolean(mainEl.querySelector('[data-view="storico"]'));

  mainEl.innerHTML = `
    <div class="view-stack${isSameView ? '' : ' view-fade'}" data-view="storico">
      <section class="section-stack">
        <div class="view-intro">
          <h2 class="headline-lg">${escapeHtml(t('history.title'))}</h2>
          <p class="view-subtitle">${escapeHtml(t('history.subtitle'))}</p>
        </div>

        <div class="streak-card">
          <div class="streak-icon" aria-hidden="true">
            <span class="material-symbols-outlined icon-filled">local_fire_department</span>
          </div>
          <div class="streak-text">
            <div class="streak-title">
              <span class="streak-days tabular-num">${streak} ${escapeHtml(streak === 1 ? t('common.day') : t('common.days'))}</span>
              <span class="muted-sm">${escapeHtml(streak === 1 ? t('history.consecutiveSingular') : t('history.consecutivePlural'))}</span>
            </div>
            <p class="streak-sub">${escapeHtml(
              prog.completedDays > 0
                ? t('history.completedDays', {
                    count: prog.completedDays,
                    dayWord: prog.completedDays === 1 ? t('history.completedDayWord1') : t('history.completedDayWordN')
                  })
                : t('history.completeFirstGoal')
            )}</p>
          </div>
          <span class="record-badge tabular-num">${escapeHtml(t('common.levelShort'))} ${prog.unlockedLevel}</span>
        </div>
      </section>

      <section class="card-surface" aria-label="${escapeHtml(t('history.chartAria'))}">
        <div class="chart-header">
          <div class="chart-title-wrap">
            <span class="dot-primary" aria-hidden="true"></span>
            <h3 class="section-heading">${escapeHtml(t('history.dailyHydration'))}</h3>
          </div>
          <span class="muted-sm tabular-num">${escapeHtml(t('history.goalLabel', { goal: formatVolume(selectedGoalMl, unit) }))}</span>
        </div>

        <div class="week-nav" role="group" aria-label="${escapeHtml(t('history.weekNavAria'))}">
          <button type="button" class="week-nav__btn" id="btn-week-prev" aria-label="${escapeHtml(t('history.prevWeekAria'))}" ${canGoPrevWeek ? '' : 'disabled'}>
            <span class="material-symbols-outlined" aria-hidden="true">chevron_left</span>
          </button>
          <span class="week-nav__label">${escapeHtml(win.rangeLabel)}</span>
          <button type="button" class="week-nav__btn" id="btn-week-next" aria-label="${escapeHtml(t('history.nextWeekAria'))}" ${win.isCurrentWeek ? 'disabled' : ''}>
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
                const dCheck = d.urineCheck ? getLocalizedUrineCheck(d.urineCheck.level) : null;
                return `
                  <button
                    type="button"
                    class="bar-col ${d.isToday ? 'bar-col--today' : ''} ${isSelected ? 'is-selected' : ''}"
                    data-day-key="${d.key}"
                    aria-pressed="${isSelected}"
                    aria-label="${escapeHtml(d.dayShort)} ${escapeHtml(d.dateLabel)}: ${escapeHtml(formatVolume(d.totalMl, unit))}"
                  >
                    <span class="bar-top-slot" aria-hidden="true">
                      ${
                        d.isToday
                          ? `<span class="bar-today-tag">${escapeHtml(t('history.todayTag'))}</span>`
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
                      ${escapeHtml(d.dayShort)}
                      ${dCheck ? `<span class="bar-check-dot" style="background:${dCheck.color}" title="${escapeHtml(dCheck.name)}"></span>` : ''}
                    </span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>

        <div class="chart-footer">
          <span class="muted-sm">
            ${escapeHtml(selectedDay.isToday ? t('history.todayTotal') : selectedDay.dateLabel)}:
            <strong class="tabular-num">${formatVolume(selectedDay.totalMl, unit)}</strong>
          </span>
          <span class="chart-footer__status ${remainingSelected === 0 && selectedDay.totalMl > 0 ? 'is-reached' : ''}">
            ${escapeHtml(footerStatusText)}
          </span>
        </div>
      </section>

      <section class="section-stack">
        <details class="glass-accordion glass-accordion--section" open>
          <summary class="glass-accordion__summary glass-accordion__summary--heading">
            <h3 class="section-heading">${escapeHtml(t('history.weeklySummary'))}</h3>
            <span class="material-symbols-outlined glass-accordion__chevron" aria-hidden="true">expand_more</span>
          </summary>
          <div class="glass-accordion__inner">
            <div class="summary-grid">
              <div class="summary-card">
                <div class="summary-icon summary-icon--primary" aria-hidden="true">
                  <span class="material-symbols-outlined">water_full</span>
                </div>
                <span class="summary-label">${escapeHtml(t('history.avg'))}</span>
                <span class="summary-val tabular-num">${hasAnyWeekData ? formatVolume(avgMl, unit, false) : '—'}</span>
                <span class="muted-sm">${escapeHtml(hasAnyWeekData ? (unit === 'oz' ? t('history.ozPerDay') : t('history.mlPerDay')) : t('common.noData'))}</span>
              </div>
              <div class="summary-card">
                <div class="summary-icon summary-icon--tertiary" aria-hidden="true">
                  <span class="material-symbols-outlined">verified</span>
                </div>
                <span class="summary-label">${escapeHtml(t('history.goals'))}</span>
                <span class="summary-val summary-val--tertiary tabular-num">${reachedCount}/7</span>
                <span class="muted-sm tabular-num">${reachedPct}%</span>
              </div>
              <div class="summary-card">
                <div class="summary-icon summary-icon--secondary" aria-hidden="true">
                  <span class="material-symbols-outlined">emoji_events</span>
                </div>
                <span class="summary-label">${escapeHtml(t('history.best'))}</span>
                <span class="summary-val summary-val--secondary">${bestDay ? escapeHtml(bestDay.dayShort) : '—'}</span>
                <span class="muted-sm tabular-num">${bestDay ? escapeHtml(formatVolume(bestDay.totalMl, unit)) : escapeHtml(t('common.noData'))}</span>
              </div>
            </div>
          </div>
        </details>
      </section>

      <section class="section-stack">
        <div class="section-row">
          <h3 class="section-heading">${escapeHtml(selectedDay.isToday ? t('history.todayLog') : t('history.dayLog', { date: selectedDay.dateLabel }))}</h3>
          <span class="sips-count tabular-num">${selectedLogs.length} ${escapeHtml(selectedLogs.length === 1 ? t('history.drinkSingular') : t('history.drinkPlural'))}</span>
        </div>
        ${
          selectedDayCheck
            ? `
              <div class="history-check-pill">
                <span class="history-check-dot" style="background:${selectedDayCheck.color}" aria-hidden="true"></span>
                <span>${escapeHtml(t('history.hydrationCheck'))} <strong>${escapeHtml(selectedDayCheck.name)}</strong> · ${escapeHtml(selectedDayCheck.status)}</span>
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
                  <p class="empty-card__title">${escapeHtml(
                    selectedDay.isToday ? t('history.emptyTodayTitle') : t('history.emptyOtherTitle')
                  )}</p>
                  <p class="empty-card__copy">${escapeHtml(
                    selectedDay.isToday
                      ? t('history.emptyTodayCopy')
                      : t('history.emptyOtherCopy')
                  )}</p>
                  ${
                    selectedDay.isToday
                      ? `<button type="button" class="btn-primary" id="btn-empty-go-today">${escapeHtml(t('history.goToToday'))}</button>`
                      : ''
                  }
                </div>
              `
              : selectedLogs
                  .map((item) => {
                    const dMeta = getDrinkMeta(item.drinkId);
                    const timeText = item.timestamp ? formatTime(item.timestamp) : item.time || '--:--';
                    return `
                      <div class="log-item">
                        <div class="log-item__left">
                          <div class="log-item__icon log-item__icon--${dMeta.tone}" aria-hidden="true">
                            <span class="material-symbols-outlined">${dMeta.icon}</span>
                          </div>
                          <div class="log-item__body">
                            <div class="log-item__title">${escapeHtml(item.label)}</div>
                            <div class="muted-sm tabular-num">${escapeHtml(t('history.atTime', { time: timeText }))} — ${escapeHtml(getDrinkDetail(dMeta.id))}</div>
                          </div>
                        </div>
                        <div class="log-item__right">
                          <span class="log-amount-pill tabular-num">+${formatVolume(item.effectiveMl, unit)}</span>
                          <button type="button" class="log-delete-btn" data-delete-log="${escapeHtml(item.id)}" aria-label="${escapeHtml(t('history.deleteAria', { label: item.label }))}">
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
      ${
        hasOlderSavedDays
          ? `
            <div class="history-show-more-wrap">
              <button type="button" class="btn-secondary history-show-more-btn" id="btn-history-show-more">
                <span class="material-symbols-outlined" aria-hidden="true">expand_more</span>
                <span>${escapeHtml(t('history.showMore'))}</span>
              </button>
            </div>
          `
          : ''
      }
    </div>
  `;

  mainEl.querySelector('#btn-empty-go-today')?.addEventListener('click', () => handlers.onNavigate('oggi'));
  mainEl.querySelector('#btn-week-prev')?.addEventListener('click', () => {
    if (canGoPrevWeek) handlers.onChangeWeek(win.weekOffset + 1);
  });
  mainEl.querySelector('#btn-week-next')?.addEventListener('click', () => {
    if (win.weekOffset > 0) handlers.onChangeWeek(win.weekOffset - 1);
  });
  mainEl.querySelector('#btn-history-show-more')?.addEventListener('click', () => {
    handlers.onShowMoreHistory?.();
  });

  mainEl.querySelectorAll('[data-day-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onSelectDay(btn.dataset.dayKey);
    });
  });

  mainEl.querySelectorAll('[data-delete-log]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const removed = store.removeDrinkById(btn.dataset.deleteLog, selectedDay.key);
      if (removed) {
        handlers.onLogDeleted();
        showToast(t('history.toastRemoved'));
      }
    });
  });
}
