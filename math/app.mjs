import {
  defaults, operators, excludedMultiplicationNumbers, validate, makeDeck, timedSeconds,
  summarize, collect, keyOf, levelFor, xpFor, rate, nextCombo, celebrationFor
} from './engine.mjs'
import { games } from './games.mjs'
import {
  emptyState, decodeState, mergeBackup, periodRows, streakDays, defaultTrainingPreferences,
  trainingPreferences, trainingSettings, newSessionId
} from './records.mjs'

const $ = id => document.getElementById(id)
const labels = ['덧셈', '뺄셈', '곱셈', '나눗셈']
const storeKey = 'brain-level.v1'
const sides = [['left', '앞'], ['right', '뒤']]
const views = ['home', 'setup', 'play', 'result', 'stats', 'growth', 'notes', 'preferences']
const format = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 })
const fmt = n => format.format(n)
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
const percentage = (good, total) => total ? `${fmt(good / total * 100)}%` : '—'
let view = 'home'
let step = 1
const stepTitles = ['연산 종류 선택', '숫자 범위 설정', '문제 수 선택']
let training
let resultAttempts = []
let resultSettings
let audio
let activeTone
let celebrationTimer
let unreadableStorage = false
let state = emptyState()
try {
  const saved = localStorage.getItem(storeKey)
  if (saved) state = decodeState(saved)
} catch {
  unreadableStorage = true
  $('storage-status').textContent = '저장된 기록을 읽을 수 없습니다.'
}
let stats = collect(state.sessions)

function persist() {
  if (unreadableStorage) return false
  try {
    localStorage.setItem(storeKey, JSON.stringify(state))
    $('storage-status').textContent = ''
    return true
  } catch {
    $('storage-status').textContent = '브라우저 저장 공간에 기록할 수 없습니다. 이번 기록은 현재 탭에서 확인할 수 있습니다.'
    return false
  }
}

function button(label, action, target) {
  const element = document.createElement('button')
  element.type = 'button'
  element.textContent = label
  element.addEventListener('click', action)
  target.append(element)
  return element
}

function show(next) {
  view = next
  document.body.classList.toggle('playing', next === 'play')
  for (const id of views) $(id).hidden = id !== next
  for (const item of document.querySelectorAll('nav [data-tab]')) {
    if (item.dataset.tab === next) item.setAttribute('aria-current', 'page')
    else item.removeAttribute('aria-current')
  }
  if (next === 'stats') renderStats()
  if (next === 'notes') renderNotes()
  if (next === 'home') profile()
  if (next === 'growth') renderGrowth()
  if (next === 'setup') showStep(1)
  if (next === 'preferences') {
    fillTrainingPreferences()
    $('training-preferences-status').textContent = ''
  }
  window.scrollTo(0, 0)
}

function showStep(number) {
  step = number
  for (const panel of $('settings').querySelectorAll('[data-step]')) panel.hidden = Number(panel.dataset.step) !== step
  $('step-number').textContent = `STEP ${step} / ${stepTitles.length}`
  $('step-progress').value = step
  $('setup-title').textContent = stepTitles[step - 1]
  $('step-back').textContent = step === 1 ? '← 게임 선택' : '← 이전'
  $('step-next').textContent = step === stepTitles.length ? '게임 시작 →' : '다음 →'
  updateStepStatus(read())
  $('setup-title').focus({ preventScroll: true })
  window.scrollTo(0, 0)
}

function stepIssue(s) {
  if (step === 1) return s.ops.length ? '' : '연산을 하나 이상 선택하세요.'
  if (step === 2) {
    const rangeIssue = validate({ ...s, mode: 'unlimited' })
    if (rangeIssue) return rangeIssue
    if (!s.ops.includes('+') && !makeDeck({ ...s, mode: 'unlimited' }))
      return '출제할 수 있는 문제가 없습니다. 숫자 범위를 변경하세요.'
    return ''
  }
  return validate(s)
}

function updateStepStatus(s) {
  const issue = stepIssue(s)
  $('settings-status').textContent = issue
  $('step-next').disabled = step === 2 && Boolean(issue)
}

$('step-back').onclick = () => step === 1 ? location.assign('../index.html#games') : showStep(step - 1)

for (const item of document.querySelectorAll('[data-tab]')) {
  item.addEventListener('click', () => {
    if (training) finish('훈련을 종료했습니다.')
    show(item.dataset.tab)
  })
}

for (const game of games) {
  const card = document.createElement('button')
  card.className = 'game game-' + game.id
  if (game.href) {
    card.type = 'button'
    card.addEventListener('click', () => location.assign(game.href))
  } else {
    card.type = 'button'
    card.addEventListener('click', () => show(game.view))
  }
  const icon = document.createElement('span')
  icon.className = 'game-icon'
  icon.textContent = game.icon
  icon.setAttribute('aria-hidden', 'true')
  const title = document.createElement('strong')
  title.textContent = game.title
  const description = document.createElement('span')
  description.className = 'game-description'
  description.textContent = game.description
  const status = document.createElement('span')
  status.className = 'game-status'
  status.textContent = game.view ? '훈련 설정 ↗' : '게임 시작 ↗'
  card.append(icon, title, description, status)
  $('game-list').append(card)
}
$('latest').onclick = () => {
  const last = state.sessions.at(-1)
  if (last) renderResult(last.attempts, last.elapsed, last.reason || '최근에 저장한 훈련입니다.', last.settings ?? state.recent)
}

function operands(side) {
  return [$(side + '-min').valueAsNumber, $(side + '-max').valueAsNumber]
}
function setRange(side, min, max) {
  $(side + '-min').value = min
  $(side + '-max').value = max
}
const opButtons = operators.map((op, i) => {
  const item = button('', () => {
    item.setAttribute('aria-pressed', item.getAttribute('aria-pressed') !== 'true')
    sync()
  }, $('operations'))
  item.className = 'op-button'
  const symbol = document.createElement('strong')
  symbol.textContent = op
  const label = document.createElement('span')
  label.textContent = labels[i]
  item.append(symbol, label)
  return item
})
const mixed = button('사칙연산 혼합', () => {
  opButtons.forEach(item => item.setAttribute('aria-pressed', 'true'))
  sync()
}, $('mixed-choice'))
mixed.className = 'op-button'
$('operations').append(opButtons[2], opButtons[1], opButtons[3])

const digitOptions = [[1, 9], [10, 99], [100, 999], [1000, 9999]]
const digitButtons = digitOptions.map(([min, max], i) => button(`${i + 1}자리`, () => {
  for (const [side] of sides) setRange(side, min, max)
  sync()
}, $('digits')))
const rangeOperator = document.createElement('div')
rangeOperator.className = 'range-operator'
rangeOperator.setAttribute('aria-hidden', 'true')
for (const [side, label] of sides) {
  if (side === 'right') $('ranges').append(rangeOperator)
  const panel = document.createElement('div')
  panel.className = 'range'
  panel.innerHTML = `<h3>${label} 숫자</h3><div class="pair">
    <label class="field">최솟값<input id="${side}-min" type="number" inputmode="numeric" min="1" max="9999" aria-label="${label} 숫자 최솟값"></label>
    <label class="field">최댓값<input id="${side}-max" type="number" inputmode="numeric" min="1" max="9999" aria-label="${label} 숫자 최댓값"></label>
  </div><div class="choices" hidden></div>`
  $('ranges').append(panel)
  const row = panel.querySelector('.choices')
  for (const max of [9, 10, 20, 50, 100]) button(`1~${max}`, () => {
    setRange(side, 1, max)
    sync()
  }, row)
  const fix = button(`${label} 숫자 고정`, () => {
    const [min] = operands(side)
    if (Number.isInteger(min)) setRange(side, min, min)
    else $(side + '-min').focus()
    sync()
  }, panel)
  fix.className = 'subtle'
  fix.hidden = true
}
$('swap').onclick = () => {
  const left = operands('left')
  setRange('left', ...operands('right'))
  setRange('right', ...left)
  sync()
}
for (let n = 1; n <= 19; n++) {
  const shortcut = button(n + '단', () => {
    setRange('left', n, n)
    setRange('right', 1, 9)
    opButtons.forEach((item, i) => item.setAttribute('aria-pressed', i === 2))
    sync()
  }, $('quick-table'))
  if (excludedMultiplicationNumbers.includes(n)) {
    shortcut.disabled = true
    shortcut.title = '제외 목록의 숫자가 포함된 곱셈은 출제하지 않습니다.'
  }
}

const counts = [10, 20, 30, 50, 100, 200, 300, 500]
const countButtons = counts.map(n => button(n + '문제', () => {
  $('count').value = n
  sync()
}, $('count-choices')))

function read() {
  return trainingSettings({
    left: operands('left'), right: operands('right'),
    ops: operators.filter((_, i) => opButtons[i].getAttribute('aria-pressed') === 'true'),
    count: $('count').valueAsNumber
  }, state.trainingPreferences)
}
function fill(settings) {
  for (const [side] of sides) setRange(side, ...settings[side])
  opButtons.forEach((item, i) => item.setAttribute('aria-pressed', settings.ops.includes(operators[i])))
  $('count').value = settings.count ?? defaults.count
  sync(false)
}
function sync(saveDraft = true) {
  const s = read()
  const rangeText = ([min, max]) => {
    if (!Number.isFinite(min) || !Number.isFinite(max)) return '…'
    return min === max ? String(min) : '(' + min + '~' + max + ')'
  }
  const symbols = s.ops.join(' / ') || '?'
  rangeOperator.textContent = symbols
  $('formula').textContent = rangeText(s.left) + ' ' + symbols + ' ' + rangeText(s.right)
  countButtons.forEach((item, i) => item.setAttribute('aria-pressed', s.count === counts[i]))
  $('multiply-note').hidden = !s.ops.includes('×')
  $('multiply-note').textContent = `곱셈에서는 앞뒤 숫자 중 하나라도 ${excludedMultiplicationNumbers.join(', ')}이면 제외합니다.`
  mixed.setAttribute('aria-pressed', s.ops.length === operators.length)
  digitButtons.forEach((item, i) => {
    const [min, max] = digitOptions[i]
    item.setAttribute('aria-pressed', [s.left, s.right].every(range => range[0] === min && range[1] === max))
  })
  const issue = validate(s)
  updateStepStatus(s)
  if (!issue && saveDraft !== false) {
    state.current = s
    persist()
  }
}
$('settings').addEventListener('input', sync)

function start(settings) {
  const issue = validate(settings)
  const deck = issue ? null : makeDeck(settings, stats.problems)
  if (!deck) {
    if (settings.mode === 'review') {
      show('notes')
      $('review-status').textContent = '현재 출제 조건으로 다시 풀 수 있는 오답이 없습니다.'
      return
    }
    fill(settings)
    show('setup')
    if (!issue) showStep(2)
    $('settings-status').textContent = issue || '이 설정에서 출제할 수 있는 문제가 없습니다. 숫자 범위나 연산을 변경하세요.'
    return
  }
  state.recent = settings
  if (settings.feedback && state.preferences.sound) {
    if (!audio && window.AudioContext) audio = new AudioContext()
    if (audio?.state === 'suspended') audio.resume().catch(() => {})
  }
  persist()
  const duration = timedSeconds(settings)
  const started = performance.now()
  training = {
    settings, deck, started, deadline: duration === undefined ? Infinity : started + duration * 1000,
    attempts: [], retry: new Map(), problem: deck.next(), shown: started, combo: 0, answer: '', pausedAt: null
  }
  clearCelebration()
  updateCombo()
  resetHistory()
  show('play')
  $('minus').hidden = !settings.ops.includes('−') || !settings.negative
  setPaused(false)
  $('keypad').querySelector('[data-key="1"]').focus({ preventScroll: true })
  showProblem()
  training.timer = setInterval(tick, 100)
  tick()
}

$('settings').onsubmit = event => {
  event.preventDefault()
  const settings = read()
  const issue = stepIssue(settings)
  if (issue) $('settings-status').textContent = issue
  else if (step < stepTitles.length) showStep(step + 1)
  else start(settings)
}
$('again').onclick = () => {
  if (resultSettings.mode === 'review') startReview()
  else start(trainingSettings({ ...resultSettings, count: resultSettings.count ?? defaults.count }, state.trainingPreferences))
}
$('edit-training').onclick = () => {
  if (resultSettings) fill(resultSettings)
  show('setup')
}
$('finish').onclick = () => finish('훈련을 종료했습니다.')

const historyScroll = $('history-scroll')
const historyList = $('history-list')
let followingHistory = true

function updateHistoryEmpty() {
  $('history-empty').hidden = Boolean(historyList.querySelector('li:not([hidden])'))
  $('history-empty').textContent = $('history-wrong').checked ? '아직 오답이 없습니다.' : '아직 제출한 문제가 없습니다.'
}

function jumpToLatest() {
  followingHistory = true
  historyScroll.scrollTop = historyScroll.scrollHeight
}

function resetHistory() {
  historyList.replaceChildren()
  $('history-wrong').checked = false
  $('play').classList.remove('history-open')
  $('history-toggle').setAttribute('aria-expanded', 'false')
  $('history-toggle').textContent = '풀이 기록'
  jumpToLatest()
  updateHistoryEmpty()
}

function appendHistory(attempt, number) {
  const { problem, answer, correct, ms } = attempt
  const row = document.createElement('li')
  row.className = correct ? 'history-correct' : 'history-incorrect'
  row.hidden = correct && $('history-wrong').checked
  const details = document.createElement('details')
  const summary = document.createElement('summary')
  const label = document.createElement('span')
  label.textContent = `${number}번 · ${keyOf(problem)} = ${answer}`
  const verdict = document.createElement('strong')
  const mark = document.createElement('span')
  mark.className = 'verdict-icon'
  mark.setAttribute('aria-hidden', 'true')
  mark.textContent = correct ? '✓' : '✕'
  verdict.append(mark, correct ? ' 정답' : ' 오답')
  summary.append(label, verdict)
  const result = document.createElement('p')
  result.className = 'history-answer'
  result.textContent = `실제 정답 ${problem.answer} · ${fmt(ms)} ms`
  const expanded = document.createElement('p')
  expanded.className = 'history-detail'
  expanded.textContent = `입력한 답 ${answer} · ${correct ? '정답과 일치' : '정답과 다름'} · 풀이 시간 ${fmt(ms / 1000)}초`
  details.append(summary, result, expanded)
  row.append(details)
  historyList.append(row)
  updateHistoryEmpty()
  if (followingHistory) jumpToLatest()
}

historyScroll.addEventListener('scroll', () => {
  followingHistory = historyScroll.scrollHeight - historyScroll.scrollTop - historyScroll.clientHeight <= 8
})
$('history-latest').onclick = jumpToLatest
$('history-wrong').onchange = () => {
  for (const row of historyList.querySelectorAll('.history-correct')) row.hidden = $('history-wrong').checked
  updateHistoryEmpty()
  if (followingHistory) jumpToLatest()
}
$('history-toggle').onclick = () => {
  const open = $('play').classList.toggle('history-open')
  $('history-toggle').setAttribute('aria-expanded', String(open))
  $('history-toggle').textContent = open ? '기록 접기' : '풀이 기록'
  if (open && followingHistory) jumpToLatest()
}

function tick() {
  if (!training || training.pausedAt !== null) return
  const now = performance.now()
  const timed = Number.isFinite(training.deadline)
  if (timed && now >= training.deadline) {
    finish('훈련 시간이 끝났습니다.', training.deadline)
    return
  }
  const elapsed = now - training.started
  $('timer').textContent = '경과 ' + clock(elapsed) + (timed ? ' · 남은 ' + clock(training.deadline - now, true) : '')
  if (timed) $('play-progress').value = elapsed / (training.deadline - training.started)
}
function clock(ms, roundUp = false) {
  const seconds = (roundUp ? Math.ceil : Math.floor)(ms / 1000)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function setPaused(paused) {
  $('pause').textContent = paused ? '계속하기' : '일시 정지'
  for (const key of $('keypad').querySelectorAll('button')) key.disabled = paused
  $('minus').disabled = paused
  $('play').classList.toggle('paused', paused)
  if (paused) $('problem').textContent = '일시 정지'
  else $('problem').textContent = keyOf(training.problem)
}
$('pause').onclick = () => {
  const now = performance.now()
  if (training.pausedAt === null) {
    if (now >= training.deadline) return tick()
    training.pausedAt = now
    setPaused(true)
  } else {
    const pausedFor = now - training.pausedAt
    training.started += pausedFor
    training.deadline += pausedFor
    training.shown += pausedFor
    training.pausedAt = null
    setPaused(false)
    $('keypad').querySelector('[data-key="1"]').focus({ preventScroll: true })
  }
}
function showProblem() {
  $('problem').textContent = keyOf(training.problem)
  $('answer').textContent = '…'
  const count = training.attempts.length
  const { mode, unique, restart } = training.settings
  const finiteDeck = unique && !restart ? training.deck.length : Infinity
  const goal = mode === 'count' ? Math.min(finiteDeck, training.settings.count) : finiteDeck
  $('progress').textContent = `문제 ${count + 1} / ${Number.isFinite(goal) && mode !== 'review' ? goal : '—'}`
  if (!Number.isFinite(training.deadline)) {
    if (Number.isFinite(goal) && mode !== 'review') $('play-progress').value = count / goal
    else $('play-progress').removeAttribute('value')
  } else $('play-progress').value = (performance.now() - training.started) / (training.deadline - training.started)
  training.shown = performance.now()
}

function answerKey(key) {
  if (!training || training.pausedAt !== null) return
  if (key === 'Enter') return submit()
  if (key === 'Backspace') training.answer = training.answer.slice(0, -1)
  if (key === 'Delete') training.answer = ''
  if (key === '-') training.answer = training.answer.startsWith('-') ? training.answer.slice(1) : '-' + training.answer
  if (/^\d$/.test(key) && training.answer.length < 10) training.answer += key
  $('answer').textContent = training.answer || '…'
}
$('minus').onclick = () => answerKey('-')
for (const key of ['1', '2', '3', 'Backspace', '4', '5', '6', 'Delete', '7', '8', '9', 'Enter', '0']) {
  const item = button(({ Backspace: '⌫', Delete: '전체 삭제', Enter: '다음' })[key] || key, () => answerKey(key), $('keypad'))
  item.dataset.key = key
  if (key === 'Backspace') item.setAttribute('aria-label', '한 자리 지우기')
}
document.addEventListener('keydown', event => {
  if (view !== 'play' || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
  if (event.target instanceof Element && event.target.closest('#play-history')) return
  if (event.key === 'Enter' && event.target instanceof HTMLButtonElement && !event.target.closest('#keypad')) return
  if (!/^([0-9-]|Enter|Backspace|Delete)$/.test(event.key)) return
  event.preventDefault()
  if (event.key !== 'Enter' || !event.repeat) answerKey(event.key)
})

function submit() {
  const now = performance.now()
  if (now >= training.deadline) return finish('훈련 시간이 끝났습니다.', training.deadline)
  if (!/^-?\d+$/.test(training.answer)) return
  const answer = Number(training.answer)
  const { problem, settings } = training
  const correct = answer === problem.answer
  const attempt = { problem, answer, correct, ms: Math.round(now - training.shown) }
  training.attempts.push(attempt)
  appendHistory(attempt, training.attempts.length)
  training.combo = nextCombo(training.combo, correct)
  updateCombo()
  if (!correct) {
    clearCelebration()
    activeTone?.stop()
  } else if (settings.feedback) {
    if (state.preferences.celebration) celebrate(training.combo)
    playCorrectSound()
  }
  if (settings.mode === 'count' && training.attempts.length >= settings.count) return finish('지정한 문제 수를 완료했습니다.', now)
  if (settings.mode === 'survival' && !correct) return finish('첫 오답으로 생존 훈련을 종료했습니다.', now)
  let next = training.deck.next()
  if (settings.mode === 'review') {
    const key = keyOf(problem)
    if (correct) training.retry.delete(key)
    else {
      training.retry.delete(key)
      training.retry.set(key, problem)
    }
    if (!next) next = training.retry.values().next().value
  }
  if (!next) return finish(settings.mode === 'review' ? '모든 복습 문제를 맞혔습니다.' : '가능한 문제를 모두 풀었습니다.', now)
  training.problem = next
  training.answer = ''
  showProblem()
}

function finish(reason, now = performance.now()) {
  if (!training) return
  const { timer, started, attempts, deadline, pausedAt, settings } = training
  clearInterval(timer)
  training = undefined
  const elapsed = Math.max(0, Math.round(Math.min(pausedAt ?? now, deadline) - started))
  if (attempts.length) {
    state.sessions.push({ id: newSessionId(), day: dayFormat.format(new Date()), elapsed, attempts, reason, settings })
    stats = collect(state.sessions)
    persist()
  }
  profile()
  renderResult(attempts, elapsed, reason, settings)
}

function renderResult(attempts, elapsed, reason, settings) {
  const result = summarize(attempts, elapsed)
  $('result-reason').textContent = reason
  const accuracy = result.total ? result.correct / result.total : 0
  metrics($('result-metrics'), [
    ['소요 시간', elapsed < 60000 ? fmt(elapsed / 1000) + '초' : clock(elapsed)], ['성취도', !result.total ? '—' : accuracy >= .9 ? '우수' : accuracy >= .7 ? '양호' : '복습 필요'],
    ['정답률', percentage(result.correct, result.total)], ['정답', result.correct], ['오답', result.total - result.correct],
    ['평균 풀이 시간', result.total ? fmt(attempts.reduce((sum, row) => sum + row.ms, 0) / result.total) + ' ms' : '—'],
    ['정답/분', fmt(result.rpm)], ['최고 연속 정답', result.best], ['획득 경험치', '+' + xpFor(result.correct) + ' XP']
  ])
  resultAttempts = attempts
  resultSettings = settings
  $('wrong-only').checked = false
  renderResultRows()
  $('again').disabled = !resultSettings
  show('result')
}
function renderResultRows() {
  const attempts = $('wrong-only').checked ? resultAttempts.filter(row => !row.correct) : resultAttempts
  table($('result-rows'), ['문제', '입력', '정답', '채점', '풀이 시간'], attempts.map(row => [
    keyOf(row.problem), row.answer, row.problem.answer, row.correct ? '정답' : '오답', fmt(row.ms) + ' ms'
  ]))
}
$('wrong-only').onchange = renderResultRows

function profile() {
  const level = levelFor(stats.xp)
  $('profile').textContent = `LV. ${level} · ${fmt(stats.xp)} XP`
  $('home-level').textContent = '레벨 ' + level
  $('home-xp').textContent = (stats.xp % 100) + ' / 100 XP'
  $('xp-bar').value = stats.xp % 100
  const streak = streakDays(stats.days, dayFormat.format(new Date()))
  $('home-streak').textContent = '연속 훈련 ' + streak + '일'
  $('latest').hidden = !state.sessions.length
}
function metrics(container, values) {
  container.replaceChildren()
  for (const [label, value] of values) {
    const item = document.createElement('div')
    item.className = 'metric'
    const title = document.createElement('span')
    const amount = document.createElement('strong')
    title.textContent = label
    amount.textContent = value
    item.append(title, amount)
    container.append(item)
  }
}
function table(container, headers, rows) {
  container.replaceChildren()
  if (!rows.length) {
    const empty = document.createElement('p')
    empty.className = 'hint'
    empty.textContent = '아직 기록이 없습니다.'
    container.append(empty)
    return
  }
  const wrapper = document.createElement('div')
  wrapper.className = 'table-wrap'
  const element = document.createElement('table')
  const head = element.createTHead().insertRow()
  for (const label of headers) {
    const cell = document.createElement('th')
    cell.scope = 'col'
    cell.textContent = label
    head.append(cell)
  }
  const body = element.createTBody()
  for (const row of rows) {
    const line = body.insertRow()
    for (const value of row) line.insertCell().textContent = value
  }
  wrapper.append(element)
  container.append(wrapper)
}

function statsCard(parent, title) {
  const card = document.createElement('section')
  card.className = 'card'
  const heading = document.createElement('h2')
  heading.textContent = title
  const content = document.createElement('div')
  card.append(heading, content)
  parent.append(card)
  return content
}
const avg = stats => stats?.total ? fmt(stats.ms / stats.total) + ' ms' : '—'
function scoreRows(entries) {
  return entries.map(([label, value]) => [label, value?.total ?? 0, percentage(value?.correct, value?.total), avg(value)])
}
function chart(container, rows, title, max) {
  const heading = document.createElement('h3')
  heading.textContent = title
  const graph = document.createElement('div')
  graph.className = 'chart'
  for (const [day, value, display] of rows) {
    const row = document.createElement('div')
    row.className = 'chart-row'
    const text = document.createElement('span')
    text.textContent = day
    const bar = document.createElement('meter')
    bar.min = 0
    bar.max = max
    bar.value = value
    bar.setAttribute('aria-label', day + ' ' + title)
    const score = document.createElement('strong')
    score.textContent = display
    row.append(text, bar, score)
    graph.append(row)
  }
  container.append(heading, graph)
}

function renderStats() {
  const root = $('stats-content')
  root.replaceChildren()
  const summary = document.createElement('div')
  summary.className = 'metrics'
  root.append(summary)
  metrics(summary, [
    ['누적 문제 수', stats.total], ['누적 정답률', percentage(stats.correct, stats.total)],
    ['정답/분', fmt(stats.rpm)], ['최고 정답/분', fmt(stats.bestRpm)],
    ['가장 빠른 정답', Number.isFinite(stats.fastest) ? fmt(stats.fastest) + ' ms' : '—'],
    ['최고 연속 정답', stats.best]
  ])
  const weak = [...stats.operations].sort(([, a], [, b]) => a.correct / a.total - b.correct / b.total || b.ms / b.total - a.ms / a.total)[0]
  const advice = statsCard(root, '약점 분석')
  advice.textContent = weak ? `${labels[operators.indexOf(weak[0])]} 훈련을 추천합니다. 현재 정답률 ${percentage(weak[1].correct, weak[1].total)}, 평균 ${avg(weak[1])}.` : '훈련을 완료하면 연산별 정답률과 풀이 시간을 바탕으로 추천합니다.'
  const grid = document.createElement('div')
  grid.className = 'stats-grid'
  root.append(grid)
  const headers = ['항목', '문제 수', '정답률', '평균 풀이 시간']
  table(statsCard(grid, '연산별 통계'), headers, scoreRows(operators.map((op, i) => [labels[i], stats.operations.get(op)])))
  table(statsCard(grid, '숫자별 통계'), headers, scoreRows([...stats.numbers].sort(([a], [b]) => a - b)))
  table(statsCard(grid, '곱셈 단별 통계'), headers, scoreRows([...stats.tables].sort(([a], [b]) => a - b).map(([n, row]) => [n + '단', row])))
  const problems = [...stats.problems]
  const misses = problems.filter(([, row]) => row.misses).sort(([, a], [, b]) => b.misses - a.misses).slice(0, 10)
  const slow = problems.sort(([, a], [, b]) => b.ms / b.total - a.ms / a.total).slice(0, 10)
  table(statsCard(grid, '가장 자주 틀리는 문제'), ['문제', '오답 수'], misses.map(([key, row]) => [key, row.misses]))
  table(statsCard(grid, '가장 오래 걸리는 문제'), ['문제', '평균 풀이 시간'], slow.map(([key, row]) => [key, avg(row)]))
}

function renderGrowth() {
  const growth = $('growth-chart')
  growth.replaceChildren()
  const days = periodRows(stats.days, $('growth-period').value)
  if (days.length) {
    const accuracy = days.map(([day, d]) => [day, d.correct / d.total * 100, percentage(d.correct, d.total)])
    const speeds = days.map(([day, d]) => {
      const rpm = rate(d.correct, d.elapsed)
      return [day, rpm, fmt(rpm)]
    })
    chart(growth, accuracy, '정답률', 100)
    chart(growth, speeds, '정답/분', speeds.reduce((max, [, rpm]) => Math.max(max, rpm), 1))
  } else table(growth, [], [])
  metrics($('achievements'), [
    ['첫 훈련', stats.total > 0 ? '달성' : '미달성'],
    ['100문제 풀이', stats.total >= 100 ? '달성' : fmt(stats.total) + ' / 100'],
    ['10연속 정답', stats.best >= 10 ? '달성' : stats.best + ' / 10'],
    ['7일 연속 훈련', '최고 ' + longestStreak() + '일']
  ])
}
$('growth-period').onchange = renderGrowth
function longestStreak() {
  let record = 0, run = 0, last = -Infinity
  for (const day of [...stats.days.keys()].sort()) {
    const time = Date.parse(day)
    run = time - last === 86400000 ? run + 1 : 1
    record = Math.max(record, run)
    last = time
  }
  return record
}

function renderNotes() {
  $('review-status').textContent = ''
  const open = [...stats.problems].filter(([, row]) => row.open).sort(([, a], [, b]) => b.misses - a.misses)
  $('review').disabled = !open.length
  table($('note-rows'), ['문제', '정답', '누적 오답 수', '평균 풀이 시간'], open.map(([key, row]) => [
    key, row.problem.answer, row.misses, avg(row)
  ]))
}
function startReview() {
  start({ ...defaults, ...state.trainingPreferences, mode: 'review', left: [1, 9999], right: [1, 9999], ops: operators })
}
$('review').onclick = startReview

function updateCombo() {
  const badge = $('combo')
  badge.hidden = !training.settings.feedback || !state.preferences.combo
  badge.textContent = `콤보 ${training.combo}`
}

function clearCelebration() {
  clearTimeout(celebrationTimer)
  $('celebration-layer').replaceChildren()
}

function celebrate(combo) {
  clearCelebration()
  const { message, tier, count, duration } = celebrationFor(combo)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const burst = document.createElement('div')
  burst.className = 'celebration-burst'
  burst.style.setProperty('--burst-time', duration + 'ms')
  const text = document.createElement('strong')
  text.className = 'celebration-text'
  text.setAttribute('role', 'status')
  text.textContent = message
  burst.append(text)
  if (!reduced) {
    const colors = ['#E54871', '#087FBD', '#D57C06', '#19834D', '#D34821', '#0C8790', '#B83074', '#385EB5', '#9D5D17']
    for (let i = 0; i < count; i++) {
      const particle = document.createElement('span')
      const angle = 2 * Math.PI * i / count + Math.random() * .23
      const distance = 44 + tier * 12 + Math.random() * 33
      particle.className = 'celebration-particle'
      particle.textContent = i % 3 === 0 ? '✦' : i % 3 === 1 ? '★' : '●'
      particle.setAttribute('aria-hidden', 'true')
      particle.style.setProperty('--dx', Math.round(Math.cos(angle) * distance) + 'px')
      particle.style.setProperty('--dy', Math.round(Math.sin(angle) * distance) + 'px')
      particle.style.setProperty('--spin', (i % 2 ? -1 : 1) * (80 + i * 13) + 'deg')
      particle.style.setProperty('--particle-size', 12 + tier * 2 + i % 3 * 3 + 'px')
      particle.style.color = colors[i % (3 + tier)]
      burst.append(particle)
    }
  }
  $('celebration-layer').append(burst)
  celebrationTimer = setTimeout(clearCelebration, duration)
}

function playCorrectSound() {
  if (!state.preferences.sound || audio?.state !== 'running') return
  activeTone?.stop()
  const tone = audio.createOscillator()
  const gain = audio.createGain()
  const now = audio.currentTime
  activeTone = tone
  tone.frequency.setValueAtTime(659.25, now)
  tone.frequency.setValueAtTime(783.99, now + .045)
  tone.frequency.setValueAtTime(1046.5, now + .09)
  gain.gain.setValueAtTime(.001, now)
  gain.gain.exponentialRampToValueAtTime(.055, now + .018)
  gain.gain.exponentialRampToValueAtTime(.001, now + .16)
  tone.connect(gain).connect(audio.destination)
  tone.onended = () => {
    if (activeTone === tone) activeTone = undefined
    tone.disconnect()
    gain.disconnect()
  }
  tone.start(now)
  tone.stop(now + .17)
}

const feedbackControls = { celebration: 'celebration', combo: 'combo-display', sound: 'sound' }
function applyPreferences() {
  for (const [key, id] of Object.entries(feedbackControls)) $(id).checked = state.preferences[key]
}
function fillTrainingPreferences() {
  const prefs = state.trainingPreferences
  $('order').value = prefs.order
  $('cycle').value = prefs.unique ? 'stop' : 'repeat'
  $('negative').checked = prefs.negative
  $('feedback').checked = prefs.feedback
}
function saveTrainingPreferences(prefs, message) {
  state.trainingPreferences = prefs
  $('training-preferences-status').textContent = persist() ? message : '현재 탭에 적용했습니다. 브라우저에 저장할 수 없습니다.'
  sync(false)
}
$('training-preferences').onsubmit = event => {
  event.preventDefault()
  const prefs = trainingPreferences({
    order: $('order').value, unique: $('cycle').value === 'stop',
    negative: $('negative').checked, feedback: $('feedback').checked
  })
  saveTrainingPreferences(prefs, '공통 훈련 설정을 저장했습니다.')
}
$('restore-training-defaults').onclick = () => {
  saveTrainingPreferences({ ...defaultTrainingPreferences }, '기본 훈련 설정을 복원했습니다.')
  fillTrainingPreferences()
}
for (const [key, id] of Object.entries(feedbackControls)) $(id).onchange = () => {
  state.preferences[key] = $(id).checked
  applyPreferences()
  persist()
}
const backupJSON = () => JSON.stringify(state, null, 2)
$('export-data').onclick = () => {
  const blob = new Blob([backupJSON()], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'brain-level-' + dayFormat.format(new Date()) + '.json'
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
$('import-data').onclick = () => $('data-file').click()
function importBackup(json, status) {
  try {
    const previousCount = state.sessions.length
    state = mergeBackup(state, decodeState(json))
    stats = collect(state.sessions)
    persist()
    fill(state.current || defaults)
    profile()
    status.textContent = `훈련 기록 ${state.sessions.length - previousCount}개를 추가했습니다.`
  } catch {
    status.textContent = 'BRAIN LEVEL 백업 JSON을 읽을 수 없습니다.'
  }
}
$('data-file').onchange = async () => {
  const file = $('data-file').files[0]
  if (!file) return
  try {
    importBackup(await file.text(), $('data-status'))
  } catch {
    $('data-status').textContent = '백업 파일을 읽을 수 없습니다.'
  } finally {
    $('data-file').value = ''
  }
}
$('show-backup').onclick = () => {
  $('backup-text').value = backupJSON()
  $('backup-text').select()
  $('text-backup-status').textContent = '선택한 JSON을 복사해 보관할 수 있습니다.'
}
$('import-backup-text').onclick = () => importBackup($('backup-text').value, $('text-backup-status'))
$('reset-data').onclick = () => $('reset-dialog').showModal()
$('reset-dialog').onclose = () => {
  if ($('reset-dialog').returnValue !== 'reset') return
  state.sessions = []
  stats = collect(state.sessions)
  persist()
  profile()
  $('data-status').textContent = '훈련 기록을 초기화했습니다.'
  $('reset-dialog').returnValue = ''
}

fill(state.current || defaults)
applyPreferences()
profile()
show(location.hash === '#stats' ? 'stats' : 'setup')

