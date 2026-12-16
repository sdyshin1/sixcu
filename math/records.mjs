import { defaults, operators, validate } from './engine.mjs'

export const defaultPreferences = { celebration: true, combo: true, sound: false }
export const defaultTrainingPreferences = {
  order: defaults.order, unique: defaults.unique, negative: defaults.negative, feedback: defaults.feedback
}
export const emptyState = () => ({
  sessions: [], presets: [], current: null, recent: null, preferences: { ...defaultPreferences },
  trainingPreferences: { ...defaultTrainingPreferences }
})

export function trainingPreferences(value) {
  return {
    order: value?.order === 'asc' ? 'asc' : defaultTrainingPreferences.order,
    unique: typeof value?.unique === 'boolean' ? value.unique : defaultTrainingPreferences.unique,
    negative: typeof value?.negative === 'boolean' ? value.negative : defaultTrainingPreferences.negative,
    feedback: typeof value?.feedback === 'boolean' ? value.feedback : defaultTrainingPreferences.feedback
  }
}

export function trainingSettings(selection, preferences) {
  const { left, right, ops, count } = selection
  return { ...defaults, ...trainingPreferences(preferences), left, right, ops, count }
}

export function newSessionId() {
  // LAN HTTP origins can use getRandomValues even when randomUUID is unavailable.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
}

const integer = (value, min, max = Number.MAX_SAFE_INTEGER) => Number.isInteger(value) && value >= min && value <= max
const dateString = date => date.toISOString().slice(0, 10)
const validDay = day => {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const date = new Date(day)
  return Number.isFinite(+date) && dateString(date) === day
}

function validSettings(s) {
  return s && Array.isArray(s.left) && s.left.length === 2 && Array.isArray(s.right) && s.right.length === 2 &&
    Array.isArray(s.ops) && s.ops.every(op => operators.includes(op)) && new Set(s.ops).size === s.ops.length &&
    ['random', 'asc', 'desc', 'mistakes'].includes(s.order) &&
    ['count', 'speed30', 'speed60', 'speed180', 'custom', 'unlimited', 'survival', 'review'].includes(s.mode) &&
    ['negative', 'unique', 'restart', 'feedback'].every(key => typeof s[key] === 'boolean') && !validate(s)
}

function validAttempt(row) {
  const p = row?.problem
  return p && integer(p.a, 1, 9999) && integer(p.b, 1, 9999) && operators.includes(p.op) &&
    integer(p.answer, -9998, 99980001) && Number.isSafeInteger(row.answer) &&
    typeof row.correct === 'boolean' && row.correct === (row.answer === p.answer) && integer(row.ms, 0)
}

export function decodeState(json) {
  const saved = JSON.parse(json)
  if (!saved || !Array.isArray(saved.sessions) || !Array.isArray(saved.presets) ||
      !saved.sessions.every(s => s && validDay(s.day) && integer(s.elapsed, 0) &&
        (s.settings == null || validSettings(s.settings)) &&
        Array.isArray(s.attempts) && s.attempts.every(validAttempt)) ||
      !saved.presets.every(p => p && typeof p.name === 'string' && validSettings(p.settings)) ||
      ![saved.current, saved.recent].every(s => s == null || validSettings(s))) throw new Error('Invalid backup')
  const preferences = { ...defaultPreferences }
  for (const key of Object.keys(preferences)) {
    if (typeof saved.preferences?.[key] === 'boolean') preferences[key] = saved.preferences[key]
  }
  for (const key of ['dark', 'vibration']) {
    if (typeof saved.preferences?.[key] === 'boolean') preferences[key] = saved.preferences[key]
  }
  return {
    ...emptyState(), sessions: saved.sessions, presets: saved.presets, current: saved.current ?? null,
    recent: saved.recent ?? null, preferences, trainingPreferences: trainingPreferences(saved.trainingPreferences)
  }
}

export function mergeBackup(current, backup) {
  const sessionKey = s => typeof s.id === 'string' ? s.id : JSON.stringify([s.day, s.elapsed, s.attempts])
  const seen = new Set(current.sessions.map(sessionKey))
  const sessions = [...current.sessions]
  const additions = new Set()
  for (const session of backup.sessions) {
    const key = sessionKey(session)
    if (!seen.has(key) && (typeof session.id !== 'string' || !additions.has(key))) {
      sessions.push(session)
      additions.add(key)
    }
  }
  sessions.sort((a, b) => a.day.localeCompare(b.day))
  const names = new Set(current.presets.map(p => p.name))
  const presets = [...current.presets]
  for (const item of backup.presets) {
    if (names.has(item.name)) continue
    names.add(item.name)
    presets.push(item)
  }
  return {
    ...current, sessions, presets,
    current: current.current ?? backup.current, recent: current.recent ?? backup.recent
  }
}

export function periodRows(days, period) {
  const groups = new Map()
  for (const [day, row] of days) {
    let key = day
    if (period === 'month') key = day.slice(0, 7)
    if (period === 'week') {
      const monday = new Date(day)
      monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7)
      key = dateString(monday)
    }
    const group = groups.get(key) || { total: 0, correct: 0, elapsed: 0 }
    group.total += row.total
    group.correct += row.correct
    group.elapsed += row.elapsed
    groups.set(key, group)
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b))
}

export function streakDays(days, today) {
  const date = new Date(today)
  if (!days.has(today)) date.setUTCDate(date.getUTCDate() - 1)
  let count = 0
  while (days.has(dateString(date))) {
    count++
    date.setUTCDate(date.getUTCDate() - 1)
  }
  return count
}
