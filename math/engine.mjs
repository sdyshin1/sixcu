export const operators = ['+', '−', '×', '÷']
export const excludedMultiplicationNumbers = [1, 10, 100]
export const defaults = {
  left: [1, 9], right: [1, 9], ops: ['+'], negative: false, order: 'random',
  unique: true, restart: false, mode: 'count', count: 20, seconds: 90, feedback: true
}
export const keyOf = ({ a, op, b }) => `${a} ${op} ${b}`
export const timedSeconds = ({ mode, seconds }) => ({ speed30: 30, speed60: 60, speed180: 180, custom: seconds })[mode]
export const rate = (correct, ms) => ms > 0 ? correct * 60000 / ms : 0
export const xpFor = correct => correct * 10
export const levelFor = xp => 1 + Math.floor(xp / 100)
export const nextCombo = (combo, correct) => correct ? combo + 1 : 0

const comboMilestones = [
  [3, 'GREAT!'], [5, 'PERFECT!'], [10, 'AMAZING!'],
  [20, 'EXCELLENT!'], [50, 'UNBELIEVABLE!'], [100, 'LEGENDARY!']
]

export function celebrationFor(combo) {
  let message = 'CORRECT!'
  let tier = 0
  for (const [threshold, label] of comboMilestones) {
    if (combo < threshold) break
    tier++
    if (combo === threshold) message = label
  }
  return { message, tier, count: 10 + tier * 4, duration: 490 + tier * 60 }
}

export function validate(settings) {
  for (const [i, range] of [settings.left, settings.right].entries()) {
    if (range.some(n => !Number.isInteger(n) || n < 1 || n > 9999) || range[0] > range[1])
      return `${i === 0 ? '앞' : '뒤'} 숫자의 범위를 1~9999 사이의 오름차순 정수로 입력하세요.`
  }
  if (!settings.ops.length) return '연산을 하나 이상 선택하세요.'
  if (settings.mode === 'count' && (!Number.isInteger(settings.count) || settings.count < 1 || settings.count > 9999))
    return '문제 수를 1~9999 사이의 정수로 입력하세요.'
  if (settings.mode === 'custom' && (!Number.isInteger(settings.seconds) || settings.seconds < 1 || settings.seconds > 86400))
    return '훈련 시간을 1~86400초 사이의 정수로 입력하세요.'
  return ''
}

function lowerBound(length, predicate) {
  let lo = 0
  let hi = length
  while (lo < hi) {
    const middle = Math.floor((lo + hi) / 2)
    if (predicate(middle)) hi = middle
    else lo = middle + 1
  }
  return lo
}

function multiplicationOperandCount(min, max) {
  if (max < min) return 0
  let count = max - min + 1
  for (const n of excludedMultiplicationNumbers) {
    if (n >= min && n <= max) count--
  }
  return count
}

export function makeDeck(settings, mistakes = new Map(), rng = Math.random) {
  if (validate(settings)) return null
  const { left, right, ops, negative, order, unique, restart, mode } = settings
  const [minA, maxA] = left
  const [minB, maxB] = right
  const valid = (a, b, op) => (op !== '−' || negative || a >= b) &&
    (op !== '÷' || a % b === 0) &&
    (op !== '×' || (!excludedMultiplicationNumbers.includes(a) && !excludedMultiplicationNumbers.includes(b)))
  const prioritized = []
  if (order === 'mistakes' || mode === 'review') {
    for (const record of mistakes.values()) {
      const { a, b, op } = record.problem
      if (record.open && a >= minA && a <= maxA && b >= minB && b <= maxB && ops.includes(op) && valid(a, b, op))
        prioritized.push(record)
    }
    prioritized.sort((x, y) => {
      const a = x.problem
      const b = y.problem
      const byOperands = a.a - b.a || a.b - b.b || ops.indexOf(a.op) - ops.indexOf(b.op)
      if (order === 'mistakes') return y.misses - x.misses || byOperands
      return order === 'desc' ? -byOperands : byOperands
    })
  }

  const division = new Map()
  if (mode !== 'review' && ops.includes('÷')) {
    for (let b = minB; b <= Math.min(maxA, maxB); b++) {
      for (let a = Math.ceil(minA / b) * b; a <= maxA; a += b) {
        if (!division.has(a)) division.set(a, [])
        division.get(a).push(b)
      }
    }
  }
  function rowCount(a, b) {
    let total = 0
    for (const op of ops) {
      if (op === '÷') {
        const divisors = division.get(a)
        if (divisors) total += lowerBound(divisors.length, i => divisors[i] > b)
      } else if (op === '×') {
        if (!excludedMultiplicationNumbers.includes(a)) total += multiplicationOperandCount(minB, b)
      } else {
        const upper = op === '−' && !negative ? Math.min(a, b) : b
        total += Math.max(0, upper - minB + 1)
      }
    }
    return total
  }

  const rowEnds = []
  let length = prioritized.length
  if (mode !== 'review') {
    length = 0
    for (let a = minA; a <= maxA; a++) {
      length += rowCount(a, maxB)
      rowEnds.push(length)
    }
  }
  if (!length) return null
  function problemAt(rank) {
    if (mode === 'review') return prioritized[rank].problem
    const row = lowerBound(rowEnds.length, i => rowEnds[i] > rank)
    const a = minA + row
    const offset = rank - (rowEnds[row - 1] ?? 0)
    const b = minB + lowerBound(maxB - minB + 1, i => rowCount(a, minB + i) > offset)
    const op = ops.filter(mark => valid(a, b, mark))[offset - rowCount(a, b - 1)]
    const answer = op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : a / b
    return { a, b, op, answer }
  }

  const priorityKeys = new Set(prioritized.map(row => keyOf(row.problem)))
  const swaps = new Map()
  let position = 0
  let priorityIndex = 0
  const finite = mode === 'review' || (unique && !restart)
  return {
    length,
    next() {
      if (order === 'random') {
        if (!unique && mode !== 'review') return problemAt(Math.floor(rng() * length))
        if (position === length) {
          if (finite) return null
          position = 0
          swaps.clear()
        }
        const last = length - 1 - position++
        const draw = Math.floor(rng() * (last + 1))
        const rank = swaps.get(draw) ?? draw
        if (draw !== last) swaps.set(draw, swaps.get(last) ?? last)
        swaps.delete(last)
        return problemAt(rank)
      }
      if (mode !== 'review' && order === 'mistakes' && priorityIndex < prioritized.length)
        return prioritized[priorityIndex++].problem
      while (position < length) {
        const index = position++
        const problem = problemAt(order === 'desc' && mode !== 'review' ? length - 1 - index : index)
        if (mode === 'review' || !priorityKeys.has(keyOf(problem))) return problem
      }
      if (finite) return null
      position = 0
      priorityIndex = 0
      return this.next()
    }
  }
}

export function summarize(attempts, elapsed) {
  let correct = 0, streak = 0, best = 0, fastest = Infinity
  for (const row of attempts) {
    streak = nextCombo(streak, row.correct)
    if (row.correct) {
      correct++
      best = Math.max(best, streak)
      fastest = Math.min(fastest, row.ms)
    }
  }
  return { correct, total: attempts.length, best, fastest, rpm: rate(correct, elapsed) }
}

export function collect(sessions) {
  const operations = new Map(), numbers = new Map(), tables = new Map(), problems = new Map(), days = new Map()
  let xp = 0, best = 0, bestRpm = 0, fastest = Infinity, total = 0, correct = 0, elapsed = 0
  function add(map, key, row) {
    const stats = map.get(key) || { total: 0, correct: 0, ms: 0, misses: 0 }
    stats.total++
    stats.ms += row.ms
    if (row.correct) stats.correct++
    else stats.misses++
    map.set(key, stats)
    return stats
  }
  for (const session of sessions) {
    const score = summarize(session.attempts, session.elapsed)
    xp += xpFor(score.correct)
    best = Math.max(best, score.best)
    bestRpm = Math.max(bestRpm, score.rpm)
    fastest = Math.min(fastest, score.fastest)
    total += score.total
    correct += score.correct
    elapsed += session.elapsed
    const date = days.get(session.day) || { correct: 0, total: 0, elapsed: 0 }
    date.correct += score.correct
    date.total += score.total
    date.elapsed += session.elapsed
    days.set(session.day, date)
    for (const row of session.attempts) {
      const { a, b, op } = row.problem
      add(operations, op, row)
      add(numbers, a, row)
      if (a !== b) add(numbers, b, row)
      if (op === '×') {
        if (a <= 19) add(tables, a, row)
        if (b <= 19 && b !== a) add(tables, b, row)
      }
      const stats = add(problems, keyOf(row.problem), row)
      stats.problem = row.problem
      stats.open = !row.correct
    }
  }
  return { operations, numbers, tables, problems, days, xp, best, bestRpm, fastest, total, correct, rpm: rate(correct, elapsed) }
}
