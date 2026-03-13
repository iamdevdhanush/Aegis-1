// ─────────────────────────────────────────────────────────────────────────────
// AEGIS v4 — Popup Controller
// ─────────────────────────────────────────────────────────────────────────────

const $ = id => document.getElementById(id)

let timerInterval  = null
let examStart      = null
let popupStream    = null
let popupFaceTimer = null

// Temporal face detection state
let faceHistory    = []
let faceCountHist  = []
const HIST_SIZE    = 5

// ─────────────────────────────────────────────────────────────────────────────
// Init
// ─────────────────────────────────────────────────────────────────────────────
async function init() {
  const { examSession } = await store(['examSession'])
  if (examSession?.active) {
    showDash(false)
  } else {
    showAuth()
  }
  bindUI()
  listenBG()
}

function showAuth() {
  $('auth-screen').classList.add('active')
  $('dash-screen').classList.remove('active')
}

function showDash(fresh) {
  $('auth-screen').classList.remove('active')
  $('dash-screen').classList.add('active')
  if (fresh) launchMonitoring()
  else       resumeMonitoring()
}

// ─────────────────────────────────────────────────────────────────────────────
// Bindings
// ─────────────────────────────────────────────────────────────────────────────
function bindUI() {
  $('start-btn').addEventListener('click', onStart)
  $('end-btn').addEventListener('click', onEnd)
  $('clear-btn').addEventListener('click', () => {
    $('timeline').innerHTML = '<div class="tl-empty">Log cleared.</div>'
  })

  // Auto-uppercase session code
  $('session-code-input').addEventListener('input', function() {
    this.value = this.value.toUpperCase()
  })
}

async function onStart() {
  const studentId   = $('student-id-input').value.trim()
  const examId      = $('exam-id-input').value.trim()
  const sessionCode = $('session-code-input').value.trim().toUpperCase()

  if (!studentId) return showError('Student ID is required')
  if (!sessionCode || sessionCode.length < 4) return showError('Session code is required (4–6 characters)')

  const btn = $('start-btn')
  btn.disabled = true
  $('start-btn-label').textContent = 'Validating...'
  hideError()

  // Step 1: Validate session with backend
  const validation = await bg('VALIDATE_SESSION', { examId, sessionCode, studentId })

  if (!validation?.ok) {
    showError(validation?.error || 'Session validation failed. Check your session code.')
    btn.disabled = false
    $('start-btn-label').textContent = 'Validate & Start Exam'
    return
  }

  // Step 2: Start exam
  $('start-btn-label').textContent = 'Starting...'
  const resolvedExamId = validation.exam?.exam_id || examId

  await bg('START_EXAM', {
    studentId,
    examId: resolvedExamId,
    sessionCode,
    sessionToken: validation.token
  })

  showDash(true)
}

async function onEnd() {
  if (!confirm('End the exam session? All monitoring will stop.')) return
  await bg('END_EXAM', {})
  stopMonitoring()
  showAuth()
  const btn = $('start-btn')
  btn.disabled = false
  $('start-btn-label').textContent = 'Validate & Start Exam'
}

function showError(msg) {
  const el = $('auth-error')
  el.textContent = msg
  el.style.display = 'block'
}

function hideError() {
  $('auth-error').style.display = 'none'
}

// ─────────────────────────────────────────────────────────────────────────────
// Monitoring lifecycle
// ─────────────────────────────────────────────────────────────────────────────
async function launchMonitoring() {
  examStart = Date.now()
  startTimer()
  await startCamera()
  await restoreState()
  setCard('tab',      'ACTIVE',    'active', 'green')
  setCard('fs',       'ENFORCING', 'active', 'green')
  setCard('cam',      'ACTIVE',    'active', 'green')
  setCard('sentinel', 'ACTIVE',    'active', 'green')

  const { examSession } = await store(['examSession'])
  if (examSession?.studentId) {
    $('session-student').textContent = examSession.studentId
    $('session-exam').textContent    = examSession.examId || ''
  }
}

async function resumeMonitoring() {
  examStart = Date.now()
  startTimer()
  await startCamera()
  await restoreState()

  const { examSession } = await store(['examSession'])
  if (examSession?.studentId) {
    $('session-student').textContent = examSession.studentId
    $('session-exam').textContent    = examSession.examId || ''
  }
}

function stopMonitoring() {
  if (timerInterval) clearInterval(timerInterval)
  if (popupFaceTimer) clearInterval(popupFaceTimer)
  if (popupStream)    popupStream.getTracks().forEach(t => t.stop())
  timerInterval = null; popupStream = null; popupFaceTimer = null
}

// ─────────────────────────────────────────────────────────────────────────────
// Camera with NMS face detection
// ─────────────────────────────────────────────────────────────────────────────
async function startCamera() {
  const video  = $('cam-feed')
  const canvas = $('cam-canvas')
  canvas.width  = 160
  canvas.height = 120
  $('cam-status').textContent = '● Requesting...'

  try {
    popupStream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      audio: false
    })
    video.srcObject = popupStream

    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve
      video.onerror = reject
      setTimeout(reject, 8000)
    })
    await video.play()

    $('cam-status').textContent  = '● Live'
    $('cam-status').className    = 'cam-status online'
    $('cam-msg').textContent     = 'Analysing...'
    setCard('cam', 'ACTIVE', 'active', 'green')

    faceHistory = []; faceCountHist = []
    await new Promise(r => setTimeout(r, 500))
    startFaceDetection(video, canvas)

  } catch (err) {
    $('cam-status').textContent = '● Unavailable'
    $('cam-msg').textContent    = '⚠ Camera denied'
    setCard('cam', 'DENIED', 'error', 'red')
  }
}

function startFaceDetection(video, canvas) {
  if (popupFaceTimer) clearInterval(popupFaceTimer)

  popupFaceTimer = setInterval(() => {
    if (!video || video.videoWidth === 0 || video.paused) return
    try {
      const ctx = canvas.getContext('2d')
      ctx.clearRect(0, 0, 160, 120)
      ctx.drawImage(video, 0, 0, 160, 120)
      const imageData = ctx.getImageData(0, 0, 160, 120)

      if (avgBrightness(imageData) < 8) return

      const regions   = findSkinRegions(imageData, 160, 120)
      const faceCount = applyNMS(regions)
      const present   = faceCount > 0

      faceHistory.push({ present, faceCount })
      if (faceHistory.length > HIST_SIZE) faceHistory.shift()
      faceCountHist.push(faceCount)
      if (faceCountHist.length > HIST_SIZE) faceCountHist.shift()

      const presentFrames = faceHistory.filter(f => f.present).length
      const stablePresent = (presentFrames / faceHistory.length) >= 0.6
      const multiFrames   = faceCountHist.filter(c => c > 1).length
      const stableMulti   = multiFrames >= Math.ceil(HIST_SIZE * 0.6)

      $('face-ring').classList.toggle('visible', stablePresent)

      if (stablePresent) {
        $('cam-msg').textContent = stableMulti ? '⚠ Multiple faces detected' : '✓ Face detected'
        if (stableMulti) bg('LOG_VIOLATION', { eventType: 'MULTIPLE_FACE_DETECTED', metadata: { count: faceCount } })
      } else {
        $('cam-msg').textContent = '⚠ No face detected'
      }
    } catch (e) { /* ignore frame errors */ }
  }, 1500)
}

// ─────────────────────────────────────────────────────────────────────────────
// Face detection helpers (NMS + spatial segmentation)
// ─────────────────────────────────────────────────────────────────────────────
function findSkinRegions(imageData, width, height) {
  const d = imageData.data
  const GRID = 4, cw = Math.floor(width/GRID), ch = Math.floor(height/GRID)
  const cells = []
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      let skin = 0, total = 0
      for (let y = gy*ch; y < (gy+1)*ch && y < height; y++) {
        for (let x = gx*cw; x < (gx+1)*cw && x < width; x++) {
          const i = (y * width + x) * 4
          if (isSkin(d[i], d[i+1], d[i+2])) skin++
          total++
        }
      }
      if (skin/total > 0.25) cells.push({ x:gx*cw, y:gy*ch, w:cw, h:ch, cx:gx*cw+cw/2, cy:gy*ch+ch/2 })
    }
  }
  if (!cells.length) return []
  const visited = new Set(), clusters = []
  for (let i = 0; i < cells.length; i++) {
    if (visited.has(i)) continue
    const cluster = [cells[i]]; visited.add(i)
    for (let j = i+1; j < cells.length; j++) {
      if (visited.has(j)) continue
      if (Math.abs(cells[i].cx-cells[j].cx) < cw*1.5 && Math.abs(cells[i].cy-cells[j].cy) < ch*1.5) {
        cluster.push(cells[j]); visited.add(j)
      }
    }
    clusters.push({
      x: Math.min(...cluster.map(c=>c.x)), y: Math.min(...cluster.map(c=>c.y)),
      w: Math.max(...cluster.map(c=>c.x+c.w)) - Math.min(...cluster.map(c=>c.x)),
      h: Math.max(...cluster.map(c=>c.y+c.h)) - Math.min(...cluster.map(c=>c.y))
    })
  }
  return clusters
}

function applyNMS(regions) {
  if (!regions.length) return 0
  const kept = []
  for (const r of regions) {
    let dup = false
    for (const k of kept) {
      const ox = Math.max(0, Math.min(r.x+r.w,k.x+k.w) - Math.max(r.x,k.x))
      const oy = Math.max(0, Math.min(r.y+r.h,k.y+k.h) - Math.max(r.y,k.y))
      if ((ox*oy) / (Math.min(r.w*r.h,k.w*k.h)||1) > 0.70) { dup = true; break }
    }
    if (!dup) kept.push(r)
  }
  return kept.filter(r => r.w*r.h > 100).length
}

function isSkin(r, g, b) {
  return (r>95&&g>40&&b>20&&Math.max(r,g,b)-Math.min(r,g,b)>15&&Math.abs(r-g)>15&&r>g&&r>b) ||
         (r>220&&g>210&&b>170&&Math.abs(r-g)<=15&&r>b&&g>b) ||
         (r>80&&g>30&&b>15&&r>g&&(r-b)>20)
}

function avgBrightness(imageData) {
  let sum = 0
  for (let i = 0; i < imageData.data.length; i += 4)
    sum += (imageData.data[i]+imageData.data[i+1]+imageData.data[i+2]) / 3
  return sum / (imageData.data.length / 4)
}

// ─────────────────────────────────────────────────────────────────────────────
// State restore
// ─────────────────────────────────────────────────────────────────────────────
async function restoreState() {
  const s = await store(['integrityScore','violations','riskLevel','events','cheatingProbability','behaviorRiskScore'])
  applyScore(s.integrityScore ?? 100, s.riskLevel ?? 'SAFE')
  applyAI(s.cheatingProbability ?? 0, s.behaviorRiskScore ?? 0)
  $('stat-viols').textContent = s.violations ?? 0

  const events = s.events || []
  const counts = {}
  events.forEach(e => { if (e.severity !== 'INFO') counts[e.eventType] = (counts[e.eventType]||0)+1 })
  $('ac-tab').textContent  = counts['TAB_SWITCH'] || 0
  $('ac-copy').textContent = counts['COPY_ATTEMPT'] || 0
  $('ac-fs').textContent   = counts['EXIT_FULLSCREEN'] || 0
  $('ac-face').textContent = counts['FACE_NOT_DETECTED'] || 0

  events.slice(-30).forEach(renderEvent)
  scrollTL()
}

// ─────────────────────────────────────────────────────────────────────────────
// Score UI
// ─────────────────────────────────────────────────────────────────────────────
function applyScore(score, level) {
  const el   = $('score-value')
  const prev = parseInt(el.dataset.prev || score)
  animNum(el, prev, score)
  el.dataset.prev = score

  const circ = 326.73
  const ring  = $('ring-fill')
  ring.style.strokeDashoffset = circ - (score / 100) * circ

  const col = score >= 90 ? 'var(--green)' : score >= 75 ? 'var(--cyan)' : score >= 50 ? 'var(--amber)' : 'var(--red)'
  ring.style.stroke = col
  ring.style.filter = `drop-shadow(0 0 5px ${col})`
  el.style.color    = col

  const badge = $('risk-badge')
  badge.className = 'risk-badge ' + ({ SAFE:'safe', LOW_RISK:'low', SUSPICIOUS:'suspicious', HIGH_RISK:'high' }[level] || 'safe')
  $('risk-label').textContent = (level || 'SAFE').replace('_',' ')
}

function applyAI(cheatProb, behavRisk) {
  const cheatEl = $('ai-cheat-val')
  const riskEl  = $('ai-risk-val')
  if (cheatEl) {
    cheatEl.textContent = Math.round(cheatProb) + '%'
    cheatEl.style.color = cheatProb > 60 ? 'var(--red)' : cheatProb > 30 ? 'var(--amber)' : 'var(--green)'
    const bar = $('ai-cheat-bar')
    if (bar) { bar.style.width = cheatProb + '%'; bar.style.background = cheatProb > 60 ? 'var(--red)' : 'var(--amber)' }
  }
  if (riskEl) {
    riskEl.textContent = Math.round(behavRisk) + '%'
    riskEl.style.color = behavRisk > 60 ? 'var(--red)' : behavRisk > 30 ? 'var(--amber)' : 'var(--green)'
    const bar = $('ai-risk-bar')
    if (bar) bar.style.width = behavRisk + '%'
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Timeline
// ─────────────────────────────────────────────────────────────────────────────
function renderEvent(event) {
  const tl    = $('timeline')
  const empty = tl.querySelector('.tl-empty')
  if (empty) empty.remove()

  const el  = document.createElement('div')
  el.className = 'tl-event'
  const t   = new Date(event.timestamp)
  const ts  = `${pad(t.getHours())}:${pad(t.getMinutes())}`
  const sev = (event.severity || 'info').toLowerCase()
  el.innerHTML = `
    <span class="tl-time">${ts}</span>
    <span class="tl-name">${(event.eventType||'').replace(/_/g,' ')}</span>
    <span class="tl-badge ${sev}">${sev.toUpperCase()}</span>
  `
  tl.appendChild(el)
  if (tl.querySelectorAll('.tl-event').length > 60) tl.firstElementChild?.remove()
}

function scrollTL() { const tl = $('timeline'); tl.scrollTop = tl.scrollHeight }

// ─────────────────────────────────────────────────────────────────────────────
// Message listener from BG
// ─────────────────────────────────────────────────────────────────────────────
function listenBG() {
  chrome.runtime.onMessage.addListener(msg => {
    if (msg.type === 'SCORE_UPDATED') {
      const { score, riskLevel, violations, cheatingProbability, behaviorRiskScore } = msg.payload
      applyScore(score, riskLevel)
      applyAI(cheatingProbability || 0, behaviorRiskScore || 0)
      $('stat-viols').textContent = violations ?? 0
    }
    if (msg.type === 'AI_SCORES_UPDATED') {
      applyAI(msg.payload.cheatingProbability || 0, msg.payload.behaviorRiskScore || 0)
    }
  })

  // Poll for new events every 3s
  setInterval(async () => {
    const { events = [] } = await store(['events'])
    const tl      = $('timeline')
    const rendered = tl.querySelectorAll('.tl-event').length
    if (events.length > rendered) {
      events.slice(rendered).forEach(renderEvent)
      scrollTL()
      const newWarns = events.slice(rendered).filter(e => e.severity !== 'INFO').length
      $('stat-warns').textContent = parseInt($('stat-warns').textContent || '0') + newWarns
    }
    // Update analytics counters
    const counts = {}
    events.forEach(e => { if (e.severity !== 'INFO') counts[e.eventType] = (counts[e.eventType]||0)+1 })
    $('ac-tab').textContent  = counts['TAB_SWITCH'] || 0
    $('ac-copy').textContent = counts['COPY_ATTEMPT'] || 0
    $('ac-fs').textContent   = counts['EXIT_FULLSCREEN'] || 0
    $('ac-face').textContent = counts['FACE_NOT_DETECTED'] || 0
  }, 3000)
}

// ─────────────────────────────────────────────────────────────────────────────
// Timer
// ─────────────────────────────────────────────────────────────────────────────
function startTimer() {
  if (timerInterval) clearInterval(timerInterval)
  timerInterval = setInterval(() => {
    const s = Math.floor((Date.now() - examStart) / 1000)
    $('stat-time').textContent = `${pad(Math.floor(s/60))}:${pad(s%60)}`
  }, 1000)
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
function setCard(name, text, stateClass, ledClass) {
  const s = $(`state-${name}`); if (s) { s.textContent = text; s.className = `card-state ${stateClass}` }
  const l = $(`led-${name}`);   if (l) l.className = `card-led ${ledClass}`
}

function store(keys) { return new Promise(r => chrome.storage.local.get(keys, r)) }
function bg(type, payload) { return new Promise(r => chrome.runtime.sendMessage({ type, payload }, r)) }

function animNum(el, from, to) {
  const dur = 600, t0 = performance.now()
  ;(function step(now) {
    const p = Math.min((now-t0)/dur,1), e = 1 - Math.pow(1-p,3)
    el.textContent = Math.round(from + (to-from)*e)
    if (p < 1) requestAnimationFrame(step)
  })(t0)
}

function pad(n) { return String(n).padStart(2,'0') }

document.addEventListener('DOMContentLoaded', init)
