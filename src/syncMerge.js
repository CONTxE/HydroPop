/**
 * Motore deterministico di merge offline/cloud per HydroPop.
 * Modulo puro (zero dipendenze DOM o di rete) testabile in Node.
 */

import { EVOLUTION_LEVELS } from './state.js';
import {
  createSystemClock,
  sanitizeLoadedData,
  sanitizeTombstones,
  sumEffectiveMl
} from './storage.js';

const defaultClock = createSystemClock();

export function hasUserActivity(rawData) {
  if (!rawData || typeof rawData !== 'object') return false;
  if (Array.isArray(rawData.customPresets) && rawData.customPresets.length > 0) return true;
  if (Number(rawData.unlockedLevel) > 0) return true;
  if (rawData.deletedSipIds && Object.keys(rawData.deletedSipIds).length > 0) return true;
  if (rawData.logs && typeof rawData.logs === 'object') {
    for (const day of Object.values(rawData.logs)) {
      if (!day || typeof day !== 'object') continue;
      if (Array.isArray(day.sips) && day.sips.length > 0) return true;
      if (Array.isArray(day.urineChecks) && day.urineChecks.length > 0) return true;
      if (day.urineCheck) return true;
      if (Number(day.intensityBonusMl) > 0) return true;
      if (Number(day.goalOverrideMl) > 0) return true;
    }
  }
  return false;
}

function getEffectiveDayGoalFromEntry(entry, fallbackBaseGoal) {
  let base = fallbackBaseGoal;
  if (entry && Number.isFinite(entry.goalOverrideMl) && entry.goalOverrideMl >= 500) {
    base = entry.goalOverrideMl;
  } else if (entry && Number.isFinite(entry.goalMl) && entry.goalMl >= 500) {
    base = entry.goalMl;
  }
  const bonus = entry && Number.isFinite(entry.intensityBonusMl) && entry.intensityBonusMl > 0
    ? entry.intensityBonusMl
    : 0;
  return base + bonus;
}

function computeUnlockedLevelFromLogs(logs, baseGoal) {
  let completedDays = 0;
  for (const day of Object.values(logs || {})) {
    const total = typeof day.totalMl === 'number' ? day.totalMl : sumEffectiveMl(day.sips);
    const goal = getEffectiveDayGoalFromEntry(day, baseGoal);
    if (total >= goal) {
      completedDays += 1;
    }
  }
  let level = 0;
  for (const meta of EVOLUTION_LEVELS) {
    if (completedDays >= meta.daysRequired) {
      level = meta.level;
    }
  }
  return level;
}

function pickSectionWinner(local, remote, key, localIsEmpty) {
  if (localIsEmpty) return 'remote';
  const localTs = Number(local.sectionTimestamps?.[key] || local.lastSavedAt || 0);
  const remoteTs = Number(remote.sectionTimestamps?.[key] || remote.lastSavedAt || 0);
  if (remoteTs > localTs) return 'remote';
  if (localTs > remoteTs) return 'local';
  return remote.lastSavedAt > local.lastSavedAt ? 'remote' : 'local';
}

function mergeDayEntries(localDay, remoteDay, localFallbackTs, remoteFallbackTs, deletedSipIds, localIsEmpty) {
  const mergedSipsMap = new Map();
  const addSips = (sips) => {
    for (const sip of sips || []) {
      if (!sip || !sip.id) continue;
      if (Object.prototype.hasOwnProperty.call(deletedSipIds, sip.id)) continue;
      if (!mergedSipsMap.has(sip.id)) {
        mergedSipsMap.set(sip.id, sip);
      }
    }
  };
  addSips(localDay?.sips);
  addSips(remoteDay?.sips);

  const sips = Array.from(mergedSipsMap.values())
    .sort((a, b) => (a.timestamp - b.timestamp) || a.id.localeCompare(b.id))
    .slice(0, 500);

  const urineMap = new Map();
  const addChecks = (checks) => {
    for (const chk of checks || []) {
      if (!chk) continue;
      const key = `${chk.timestamp}:${chk.level}`;
      if (!urineMap.has(key)) {
        urineMap.set(key, chk);
      }
    }
  };
  addChecks(localDay?.urineChecks);
  addChecks(remoteDay?.urineChecks);
  const urineChecks = Array.from(urineMap.values())
    .sort((a, b) => a.timestamp - b.timestamp)
    .slice(0, 50);

  let modSource = null;
  if (!localDay) {
    modSource = remoteDay;
  } else if (!remoteDay) {
    modSource = localDay;
  } else if (localIsEmpty) {
    modSource = remoteDay;
  } else {
    const localModTs = Number(localDay.updatedAt || localFallbackTs || 0);
    const remoteModTs = Number(remoteDay.updatedAt || remoteFallbackTs || 0);
    modSource = remoteModTs > localModTs ? remoteDay : localDay;
  }

  const entry = {
    totalMl: sumEffectiveMl(sips),
    sips
  };
  if (urineChecks.length > 0) entry.urineChecks = urineChecks;
  if (Number.isFinite(modSource?.goalMl)) entry.goalMl = modSource.goalMl;
  if (Number.isFinite(modSource?.goalOverrideMl)) entry.goalOverrideMl = modSource.goalOverrideMl;
  if (Number.isFinite(modSource?.intensityBonusMl) && modSource.intensityBonusMl > 0) {
    entry.intensityBonusMl = modSource.intensityBonusMl;
  }
  if (modSource?.adaptiveDismissed === true) {
    entry.adaptiveDismissed = true;
  }
  const latestDayTs = Math.max(Number(localDay?.updatedAt || 0), Number(remoteDay?.updatedAt || 0));
  if (latestDayTs > 0) {
    entry.updatedAt = latestDayTs;
  }
  return entry;
}

export function mergeHydrationData(
  localRaw,
  remoteRaw,
  { clock = defaultClock, preferRemoteOnEmptyLocal = true } = {}
) {
  const local = sanitizeLoadedData(localRaw, clock);
  const remote = sanitizeLoadedData(remoteRaw, clock);
  const localIsEmpty = Boolean(preferRemoteOnEmptyLocal && !hasUserActivity(local));

  // Unisci tombstone delle eliminazioni prendendo il timestamp più recente
  const rawDeleted = Object.create(null);
  const dangerousKeys = new Set(['__proto__', 'constructor', 'prototype']);
  for (const [id, ts] of Object.entries(local.deletedSipIds || {})) {
    if (dangerousKeys.has(id)) continue;
    rawDeleted[id] = ts;
  }
  for (const [id, ts] of Object.entries(remote.deletedSipIds || {})) {
    if (dangerousKeys.has(id)) continue;
    if (!Object.prototype.hasOwnProperty.call(rawDeleted, id) || ts > rawDeleted[id]) {
      rawDeleted[id] = ts;
    }
  }
  const deletedSipIds = sanitizeTombstones(rawDeleted, clock);

  // Unisci log giornalieri
  const allDayKeys = new Set([
    ...Object.keys(local.logs || {}),
    ...Object.keys(remote.logs || {})
  ]);
  const logs = {};
  for (const dayKey of Array.from(allDayKeys).sort()) {
    logs[dayKey] = mergeDayEntries(
      local.logs[dayKey],
      remote.logs[dayKey],
      local.lastSavedAt,
      remote.lastSavedAt,
      deletedSipIds,
      localIsEmpty
    );
  }

  const profileWinner = pickSectionWinner(local, remote, 'profile', localIsEmpty);
  const settingsWinner = pickSectionWinner(local, remote, 'settings', localIsEmpty);
  const goalWinner = pickSectionWinner(local, remote, 'dailyGoal', localIsEmpty);
  const presetsWinner = pickSectionWinner(local, remote, 'customPresets', localIsEmpty);
  const mascotWinner = pickSectionWinner(local, remote, 'mascot', localIsEmpty);

  const dailyGoal = goalWinner === 'remote' ? remote.dailyGoal : local.dailyGoal;
  const profile = profileWinner === 'remote' ? { ...remote.profile } : { ...local.profile };
  const settings = settingsWinner === 'remote' ? { ...remote.settings } : { ...local.settings };
  const customPresets =
    presetsWinner === 'remote'
      ? remote.customPresets.map((p) => ({ ...p }))
      : local.customPresets.map((p) => ({ ...p }));

  const computedLevel = computeUnlockedLevelFromLogs(logs, dailyGoal);
  const unlockedLevel = Math.min(
    5,
    Math.max(computedLevel, local.unlockedLevel || 0, remote.unlockedLevel || 0)
  );
  const rawMascot = mascotWinner === 'remote' ? remote.selectedMascot : local.selectedMascot;
  const selectedMascot = Math.min(unlockedLevel, Math.max(0, rawMascot || 0));

  const lastActiveDate =
    local.lastActiveDate >= remote.lastActiveDate ? local.lastActiveDate : remote.lastActiveDate;
  const lastSavedAt = Math.max(local.lastSavedAt || 0, remote.lastSavedAt || 0);

  const sectionTimestamps = {
    profile: Math.max(local.sectionTimestamps?.profile || 0, remote.sectionTimestamps?.profile || 0),
    settings: Math.max(local.sectionTimestamps?.settings || 0, remote.sectionTimestamps?.settings || 0),
    dailyGoal: Math.max(local.sectionTimestamps?.dailyGoal || 0, remote.sectionTimestamps?.dailyGoal || 0),
    customPresets: Math.max(
      local.sectionTimestamps?.customPresets || 0,
      remote.sectionTimestamps?.customPresets || 0
    ),
    mascot: Math.max(local.sectionTimestamps?.mascot || 0, remote.sectionTimestamps?.mascot || 0)
  };

  return {
    dailyGoal,
    logs,
    unlockedLevel,
    selectedMascot,
    profile,
    settings,
    lastActiveDate,
    lastSavedAt,
    customPresets,
    deletedSipIds,
    sectionTimestamps
  };
}

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  const keysA = Object.keys(a).filter((k) => a[k] !== undefined);
  const keysB = Object.keys(b).filter((k) => b[k] !== undefined);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    if (!deepEqual(a[key], b[key])) return false;
  }
  return true;
}

export function areSyncStatesEqual(aRaw, bRaw) {
  return deepEqual(aRaw, bRaw);
}
