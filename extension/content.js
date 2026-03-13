// ─────────────────────────────────────────────────────────────────────────────
// AEGIS v4 — Content Script
// Injected into exam page: monitors, face detection, overlay UI
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  'use strict';
  if (window.__AEGIS_LOADED__) return;
  window.__AEGIS_LOADED__ = true;

  let examActive      = false;
  let overlayPanel    = null;
  let cameraPreview   = null;
  let warningBanner   = null;
  let warnTimeout     = null;
  let elapsedInterval = null;
  let examStart       = null;
  let currentScore    = 100;
  let currentViols    = 0;
  let currentCheat    = 0;
  let recentEvents    = [];

  let mediaStream     = null;
  let audioCtx        = null;
  let analyser        = null;
  let faceCheckTimer  = null;
  let faceCanvas      = null;
  let faceAbsentStart = null;
  let lastFacePresent = true;

  // Temporal tracking
  let faceHistory     = [];
  let faceCountHist   = [];
  const HIST_SIZE     = 5;

  // Sentinel
  let devtoolsTimer   = null;
  let focusHistory    = [];
  const cooldowns     = {};

  // Mouse
  let lastMX = 0, lastMY = 0, lastMT = Date.now();

  // ── Boot ─────────────────────────────────────────────────────────────────
  chrome.storage.local.get('examSession', ({ examSession }) => {
    if (examSession?.active) {
      examActive = true;
      injectStyles();
      attachBehaviourMonitors();
      attachSentinelMonitors();
      showOverlayPanel();
    }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    switch (msg.type) {
      case 'EXAM_STARTED':
        examActive = true;
        currentScore = 100; currentViols = 0; recentEvents = [];
        examStart = Date.now();
        injectStyles();
        attachBehaviourMonitors();
        attachSentinelMonitors();
        showDisclaimerModal();
        break;
      case 'EXAM_ENDED':
        examActive = false;
        teardown();
        break;
      case 'SCORE_UPDATED':
        currentScore = msg.payload.score;
        currentViols = msg.payload.violations ?? currentViols;
        currentCheat = msg.payload.cheatingProbability ?? 0;
        updateOverlay();
        break;
      case 'AI_SCORES_UPDATED':
        currentCheat = msg.payload.cheatingProbability ?? 0;
        updateOverlay();
        break;
      case 'SHOW_WARNING':
        showWarning(msg.payload.message);
        break;
    }
  });

  // ── Disclaimer modal ──────────────────────────────────────────────────────
  function showDisclaimerModal() {
    const existing = document.getElementById('__aegis_disclaimer__');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = '__aegis_disclaimer__';
    modal.innerHTML = `
      <div class="aeg-backdrop">
        <div class="aeg-modal">
          <div class="aeg-modal-head">
            <span class="aeg-modal-logo">◈ AEGIS v4.0</span>
            <span class="aeg-modal-badge">AI MONITORING</span>
          </div>
          <h2 class="aeg-modal-title">Exam Session Active</h2>
          <p class="aeg-modal-desc">AI-powered integrity monitoring is now running for this session.</p>
          <div class="aeg-rules">
            <div class="aeg-rule"><span class="aeg-dot cyan"></span><div><strong>AI Behavior Analysis</strong><p>Mouse patterns, keyboard rhythm, and interaction anomalies detected in real-time.</p></div></div>
            <div class="aeg-rule"><span class="aeg-dot green"></span><div><strong>Fullscreen Required</strong><p>You must stay in fullscreen. Exits are logged as violations.</p></div></div>
            <div class="aeg-rule"><span class="aeg-dot amber"></span><div><strong>Face Detection (NMS)</strong><p>Spatial face detection with temporal smoothing. Multiple faces flagged immediately.</p></div></div>
            <div class="aeg-rule"><span class="aeg-dot red"></span><div><strong>Screen &amp; DevTools Detection</strong><p>Screen capture attempts and DevTools access are actively detected.</p></div></div>
          </div>
          <button id="__aegis_begin__" class="aeg-start-btn">▶ &nbsp; Begin Exam</button>
          <p class="aeg-consent">Clicking Begin confirms your consent to AI-powered monitoring.</p>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('__aegis_begin__').addEventListener('click', () => {
      modal.remove();
      examStart = Date.now();
      startExamInPage();
    });
  }

  async function startExamInPage() {
    showOverlayPanel();
    startElapsedTimer();
    requestFullscreen();
    await startMediaMonitors();
    pushEvent({ eventType: 'EXAM_STARTED', ts: now() });
    showWarning('AEGIS Secure Mode Active — AI Monitoring Started', 'success');
  }

  // ── Overlay panel ─────────────────────────────────────────────────────────
  function showOverlayPanel() {
    if (document.getElementById('__aegis_panel__')) return;
    overlayPanel = document.createElement('div');
    overlayPanel.id = '__aegis_panel__';
    overlayPanel.innerHTML = `
      <div class="aeg-ph">
        <span class="aeg-pl">◈</span>
        <span class="aeg-pt">AEGIS SECURE</span>
        <span class="aeg-pp"></span>
      </div>
      <div class="aeg-sr">
        <span class="aeg-sl">Integrity</span>
        <span class="aeg-sv" id="__aegis_score__">100</span>
      </div>
      <div class="aeg-ar">
        <span class="aeg-al">Cheat Prob.</span>
        <span class="aeg-av" id="__aegis_cheat__">0%</span>
      </div>
      <div class="aeg-ss">
        <div class="aeg-sc"><span class="aeg-d" id="__aegis_d_cam__"></span><span class="aeg-n">Camera</span><span class="aeg-s" id="__aegis_cam__">Init</span></div>
        <div class="aeg-sc"><span class="aeg-d" id="__aegis_d_mic__"></span><span class="aeg-n">Mic</span><span class="aeg-s" id="__aegis_mic__">Init</span></div>
        <div class="aeg-sc"><span class="aeg-d" id="__aegis_d_fs__"></span><span class="aeg-n">Fullscreen</span><span class="aeg-s" id="__aegis_fs__">Check</span></div>
      </div>
      <div class="aeg-vr"><span>Violations</span><span class="aeg-vc" id="__aegis_viols__">0</span></div>
      <div class="aeg-tlh">RECENT EVENTS</div>
      <div class="aeg-tl" id="__aegis_tl__"><div class="aeg-tle">Monitoring active...</div></div>
      <div class="aeg-ft" id="__aegis_elapsed__">00:00</div>
    `;
    document.body.appendChild(overlayPanel);
  }

  function updateOverlay() {
    const el = document.getElementById('__aegis_score__');
    if (el) {
      el.textContent = currentScore;
      el.style.color = currentScore >= 75 ? '#00FF88' : currentScore >= 50 ? '#FFB800' : '#FF4444';
    }
    const viols = document.getElementById('__aegis_viols__');
    if (viols) viols.textContent = currentViols;
    const cheat = document.getElementById('__aegis_cheat__');
    if (cheat) {
      cheat.textContent = currentCheat + '%';
      cheat.style.color = currentCheat > 60 ? '#FF4444' : currentCheat > 30 ? '#FFB800' : '#00FF88';
    }
  }

  function setStatus(type, text, state) {
    const t = document.getElementById(`__aegis_${type}__`);
    const d = document.getElementById(`__aegis_d_${type}__`);
    if (t) t.textContent = text;
    if (d) { d.className = 'aeg-d'; d.classList.add(`aeg-dot-${state}`); }
  }

  function pushEvent({ eventType, ts }) {
    const tl = document.getElementById('__aegis_tl__');
    if (!tl) return;
    tl.querySelector('.aeg-tle')?.remove();
    recentEvents.unshift({ eventType, ts });
    if (recentEvents.length > 8) recentEvents.pop();
    tl.innerHTML = recentEvents.map(e => `
      <div class="aeg-tlr">
        <span class="aeg-tlt">${e.ts}</span>
        <span class="aeg-tle2">${e.eventType.replace(/_/g,' ')}</span>
      </div>
    `).join('');
  }

  function startElapsedTimer() {
    if (elapsedInterval) clearInterval(elapsedInterval);
    elapsedInterval = setInterval(() => {
      if (!examStart) return;
      const s  = Math.floor((Date.now() - examStart) / 1000);
      const el = document.getElementById('__aegis_elapsed__');
      if (el) el.textContent = `${pad(Math.floor(s/60))}:${pad(s%60)}`;
    }, 1000);
  }

  // ── Camera preview ────────────────────────────────────────────────────────
  function showCamPreview(stream) {
    if (document.getElementById('__aegis_cam_prev__')) return;
    cameraPreview = document.createElement('div');
    cameraPreview.id = '__aegis_cam_prev__';
    cameraPreview.innerHTML = `
      <div class="aeg-cb">◉ LIVE</div>
      <video id="__aegis_video__" autoplay muted playsinline></video>
      <canvas id="__aegis_canvas__" style="display:none;width:160px;height:120px;"></canvas>
      <div class="aeg-cl" id="__aegis_face_lbl__">Detecting...</div>
    `;
    document.body.appendChild(cameraPreview);
    const video = document.getElementById('__aegis_video__');
    video.srcObject = stream;
    video.play().catch(() => {});
  }

  // ── Behaviour monitors ────────────────────────────────────────────────────
  const handlers = {};

  function attachBehaviourMonitors() {
    handlers.copy        = () => violation('COPY_ATTEMPT');
    handlers.paste       = () => violation('PASTE_ATTEMPT');
    handlers.cut         = () => violation('COPY_ATTEMPT');
    handlers.contextmenu = (e) => { e.preventDefault(); violation('RIGHT_CLICK'); };
    handlers.keydown     = handleKeydown;
    handlers.blur        = () => { if (!cooldown('WINDOW_BLUR', 5000)) violation('WINDOW_BLUR'); };
    handlers.visibility  = () => { if (document.hidden) violation('TAB_SWITCH'); };
    handlers.beforeunload= (e) => { violation('PAGE_REFRESH'); e.preventDefault(); e.returnValue = ''; return ''; };
    handlers.fullscreen  = handleFullscreenChange;
    handlers.mousemove   = handleMouseMove;

    document.addEventListener('copy',             handlers.copy);
    document.addEventListener('paste',            handlers.paste);
    document.addEventListener('cut',              handlers.cut);
    document.addEventListener('contextmenu',      handlers.contextmenu);
    document.addEventListener('keydown',          handlers.keydown);
    document.addEventListener('visibilitychange', handlers.visibility);
    document.addEventListener('fullscreenchange', handlers.fullscreen);
    document.addEventListener('mousemove',        handlers.mousemove);
    window.addEventListener('blur',               handlers.blur);
    window.addEventListener('beforeunload',       handlers.beforeunload);
  }

  function detachBehaviourMonitors() {
    document.removeEventListener('copy',             handlers.copy);
    document.removeEventListener('paste',            handlers.paste);
    document.removeEventListener('cut',              handlers.cut);
    document.removeEventListener('contextmenu',      handlers.contextmenu);
    document.removeEventListener('keydown',          handlers.keydown);
    document.removeEventListener('visibilitychange', handlers.visibility);
    document.removeEventListener('fullscreenchange', handlers.fullscreen);
    document.removeEventListener('mousemove',        handlers.mousemove);
    window.removeEventListener('blur',               handlers.blur);
    window.removeEventListener('beforeunload',       handlers.beforeunload);
  }

  function handleKeydown(e) {
    if (!examActive) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const bad  = ctrl && ['c','v','x','a','p','f','u','s'].includes(e.key.toLowerCase());
    const devt = e.key === 'F12' || (ctrl && e.shiftKey && ['i','j','k'].includes(e.key.toLowerCase()));
    if (bad || devt) { e.preventDefault(); violation(devt ? 'DEVTOOLS_OPEN' : 'KEYBOARD_SHORTCUT', { key: e.key }); }
  }

  function handleMouseMove(e) {
    if (!examActive) return;
    const nt = Date.now();
    const dx = e.clientX - lastMX, dy = e.clientY - lastMY, dt = nt - lastMT;
    if (dt > 0) {
      const v = Math.sqrt(dx*dx + dy*dy) / dt * 100;
      chrome.runtime.sendMessage({ type: 'MOUSE_ACTIVITY', payload: { velocity: v } }).catch(() => {});
    }
    lastMX = e.clientX; lastMY = e.clientY; lastMT = nt;
  }

  // ── Sentinel monitors ─────────────────────────────────────────────────────
  function attachSentinelMonitors() {
    // Screen capture hook
    if (navigator.mediaDevices?.getDisplayMedia) {
      const orig = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getDisplayMedia = async (...args) => {
        violation('SCREEN_CAPTURE_ATTEMPT', { method: 'getDisplayMedia' });
        return orig(...args);
      };
    }

    // DevTools size heuristic
    devtoolsTimer = setInterval(() => {
      if (!examActive) return;
      if ((window.outerWidth - window.innerWidth > 160 || window.outerHeight - window.innerHeight > 160)
          && !cooldown('DEVTOOLS_OPEN', 30000)) {
        violation('DEVTOOLS_OPEN', { method: 'size_heuristic' });
      }
    }, 2000);

    // Focus loss pattern
    window.addEventListener('blur', () => {
      focusHistory.push(Date.now());
      if (focusHistory.length > 50) focusHistory.shift();
      const recent = focusHistory.filter(t => Date.now() - t < 10000);
      if (recent.length >= 4 && !cooldown('SCREEN_CAPTURE_PATTERN', 30000))
        violation('SCREEN_CAPTURE_ATTEMPT', { method: 'focus_pattern', count: recent.length });
    });

    // Overlay extension detection
    const obs = new MutationObserver(mutations => {
      if (!examActive) return;
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue;
          const id    = node.id || '';
          if (id.startsWith('__aegis')) continue;
          const style = node.getAttribute?.('style') || '';
          if ((style.includes('position: fixed') || style.includes('z-index: 2147483647'))
              && !cooldown('OVERLAY_EXTENSION', 30000)) {
            violation('OVERLAY_EXTENSION_DETECTED', { elementId: id.substr(0,50) });
          }
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: false });
  }

  // ── Fullscreen ────────────────────────────────────────────────────────────
  function requestFullscreen() {
    document.documentElement.requestFullscreen()
      .then(() => setStatus('fs', 'Active', 'ok'))
      .catch(() => setStatus('fs', 'Denied', 'warn'));
  }

  function handleFullscreenChange() {
    if (!examActive) return;
    if (!document.fullscreenElement) {
      violation('EXIT_FULLSCREEN');
      setStatus('fs', 'Exited', 'err');
      showWarning('⚠ Fullscreen exited. Restoring...');
      setTimeout(() => {
        document.documentElement.requestFullscreen()
          .then(() => setStatus('fs', 'Restored', 'ok')).catch(() => {});
      }, 800);
    } else {
      setStatus('fs', 'Active', 'ok');
    }
  }

  // ── Camera ────────────────────────────────────────────────────────────────
  async function startMediaMonitors() {
    await startCamera();
    await startVoice();
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) { setStatus('cam', 'N/A', 'err'); return; }
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false
      });
      showCamPreview(mediaStream);
      setStatus('cam', 'Active', 'ok');

      const video = document.getElementById('__aegis_video__');
      await new Promise(resolve => {
        if (video.readyState >= 2) { resolve(); return; }
        video.addEventListener('canplay', resolve, { once: true });
        setTimeout(resolve, 3000);
      });

      faceCanvas = document.getElementById('__aegis_canvas__');
      faceCanvas.width = 160; faceCanvas.height = 120;
      faceHistory = []; faceCountHist = [];
      await new Promise(r => setTimeout(r, 600));
      faceCheckTimer = setInterval(runFaceCheck, 1500);
    } catch (err) {
      setStatus('cam', 'Denied', 'err');
      violation('CAMERA_DISABLED', { reason: err.message });
    }
  }

  function runFaceCheck() {
    if (!examActive || !mediaStream || !faceCanvas) return;
    const video = document.getElementById('__aegis_video__');
    if (!video || video.videoWidth === 0 || video.paused) return;
    try {
      const ctx = faceCanvas.getContext('2d');
      ctx.clearRect(0, 0, 160, 120);
      ctx.drawImage(video, 0, 0, 160, 120);
      const imageData = ctx.getImageData(0, 0, 160, 120);

      if (avgBrightness(imageData) < 8) return;

      const regions   = findSkinRegions(imageData, 160, 120);
      const faceCount = applyNMS(regions);
      const present   = faceCount > 0;

      faceHistory.push({ present, faceCount });
      if (faceHistory.length > HIST_SIZE) faceHistory.shift();
      faceCountHist.push(faceCount);
      if (faceCountHist.length > HIST_SIZE) faceCountHist.shift();

      const stablePresent = faceHistory.filter(f => f.present).length / faceHistory.length >= 0.6;
      const stableMulti   = faceCountHist.filter(c => c > 1).length >= Math.ceil(HIST_SIZE * 0.6);
      const lbl           = document.getElementById('__aegis_face_lbl__');

      if (stablePresent) {
        faceAbsentStart = null; lastFacePresent = true;
        if (stableMulti && !cooldown('MULTIPLE_FACE_DETECTED', 30000)) {
          if (lbl) lbl.textContent = '⚠ Multiple faces';
          violation('MULTIPLE_FACE_DETECTED', { count: faceCount });
          showWarning('Multiple faces detected. Ensure you are alone.');
        } else {
          if (lbl) lbl.textContent = '✓ Face detected';
        }
      } else {
        if (lastFacePresent) { faceAbsentStart = Date.now(); lastFacePresent = false; }
        if (lbl) lbl.textContent = '⚠ Face absent';
        const absent = Date.now() - (faceAbsentStart || Date.now());
        if (absent >= 5000 && !cooldown('FACE_NOT_DETECTED', 15000)) {
          violation('FACE_NOT_DETECTED', { durationMs: absent });
          showWarning('Face not detected. Please look at the camera.');
        }
      }
    } catch {}
  }

  // ── Face detection helpers ────────────────────────────────────────────────
  function findSkinRegions(imageData, width, height) {
    const d = imageData.data, GRID = 4;
    const cw = Math.floor(width/GRID), ch = Math.floor(height/GRID);
    const cells = [];
    for (let gy = 0; gy < GRID; gy++) {
      for (let gx = 0; gx < GRID; gx++) {
        let skin = 0, total = 0;
        for (let y = gy*ch; y < (gy+1)*ch && y < height; y++) {
          for (let x = gx*cw; x < (gx+1)*cw && x < width; x++) {
            const i = (y * width + x) * 4;
            if (isSkin(d[i], d[i+1], d[i+2])) skin++;
            total++;
          }
        }
        if (skin/total > 0.25) cells.push({ x:gx*cw, y:gy*ch, w:cw, h:ch, cx:gx*cw+cw/2, cy:gy*ch+ch/2 });
      }
    }
    if (!cells.length) return [];
    const visited = new Set(), clusters = [];
    for (let i = 0; i < cells.length; i++) {
      if (visited.has(i)) continue;
      const cluster = [cells[i]]; visited.add(i);
      for (let j = i+1; j < cells.length; j++) {
        if (visited.has(j)) continue;
        if (Math.abs(cells[i].cx-cells[j].cx) < cw*1.5 && Math.abs(cells[i].cy-cells[j].cy) < ch*1.5) {
          cluster.push(cells[j]); visited.add(j);
        }
      }
      clusters.push({
        x: Math.min(...cluster.map(c=>c.x)), y: Math.min(...cluster.map(c=>c.y)),
        w: Math.max(...cluster.map(c=>c.x+c.w)) - Math.min(...cluster.map(c=>c.x)),
        h: Math.max(...cluster.map(c=>c.y+c.h)) - Math.min(...cluster.map(c=>c.y))
      });
    }
    return clusters;
  }

  function applyNMS(regions) {
    if (!regions.length) return 0;
    const kept = [];
    for (const r of regions) {
      let dup = false;
      for (const k of kept) {
        const ox = Math.max(0, Math.min(r.x+r.w,k.x+k.w) - Math.max(r.x,k.x));
        const oy = Math.max(0, Math.min(r.y+r.h,k.y+k.h) - Math.max(r.y,k.y));
        if ((ox*oy) / (Math.min(r.w*r.h,k.w*k.h)||1) > 0.70) { dup = true; break; }
      }
      if (!dup) kept.push(r);
    }
    return kept.filter(r => r.w*r.h > 100).length;
  }

  function isSkin(r, g, b) {
    return (r>95&&g>40&&b>20&&Math.max(r,g,b)-Math.min(r,g,b)>15&&Math.abs(r-g)>15&&r>g&&r>b) ||
           (r>220&&g>210&&b>170&&Math.abs(r-g)<=15&&r>b&&g>b) ||
           (r>80&&g>30&&b>15&&r>g&&(r-b)>20);
  }

  function avgBrightness(imageData) {
    let sum = 0;
    for (let i = 0; i < imageData.data.length; i += 4) sum += (imageData.data[i]+imageData.data[i+1]+imageData.data[i+2])/3;
    return sum / (imageData.data.length / 4);
  }

  // ── Voice monitor ─────────────────────────────────────────────────────────
  let speechStart = null, isSpeaking = false, silenceFrames = 0, voiceRaf = null;

  async function startVoice() {
    try {
      const vs = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation:false, noiseSuppression:false }, video:false });
      audioCtx = new (window.AudioContext||window.webkitAudioContext)();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.8;
      audioCtx.createMediaStreamSource(vs).connect(analyser);
      setStatus('mic', 'Listening', 'ok');
      runVoiceLoop();
    } catch (err) {
      setStatus('mic', 'Denied', 'err');
      violation('MIC_DISABLED', { reason: err.message });
    }
  }

  function runVoiceLoop() {
    const buf = new Uint8Array(analyser.frequencyBinCount);
    function loop() {
      if (!examActive) return;
      analyser.getByteTimeDomainData(buf);
      let s = 0; for (let i = 0; i < buf.length; i++) { const n = (buf[i]/128)-1; s += n*n; }
      const rms = Math.sqrt(s/buf.length) * 100;
      if (rms > 28) {
        silenceFrames = 0;
        if (!isSpeaking) { isSpeaking = true; speechStart = Date.now(); }
        const dur = Date.now() - speechStart;
        if (dur >= 5000 && !cooldown('VOICE_DETECTED', 20000)) {
          violation('VOICE_DETECTED', { durationMs: dur, rms: Math.round(rms) });
          showWarning('Voice activity detected. Please remain silent.');
          speechStart = Date.now();
        }
      } else {
        silenceFrames++;
        if (silenceFrames > 20) { isSpeaking = false; speechStart = null; }
      }
      voiceRaf = requestAnimationFrame(() => setTimeout(loop, 150));
    }
    loop();
  }

  // ── Warning banner ────────────────────────────────────────────────────────
  function showWarning(msg, type = 'danger') {
    if (warningBanner) warningBanner.remove();
    warningBanner = document.createElement('div');
    warningBanner.className = `__aegis_warn__ __aegis_warn_${type}__`;
    warningBanner.textContent = msg;
    document.body.appendChild(warningBanner);
    if (warnTimeout) clearTimeout(warnTimeout);
    warnTimeout = setTimeout(() => warningBanner?.remove(), 4500);
  }

  function violation(type, metadata = {}) {
    if (!examActive) return;
    pushEvent({ eventType: type, ts: now() });
    chrome.runtime.sendMessage({ type: 'LOG_VIOLATION', payload: { eventType: type, metadata } });
  }

  // ── Teardown ──────────────────────────────────────────────────────────────
  function teardown() {
    detachBehaviourMonitors();
    if (elapsedInterval) clearInterval(elapsedInterval);
    if (faceCheckTimer)  clearInterval(faceCheckTimer);
    if (devtoolsTimer)   clearInterval(devtoolsTimer);
    if (voiceRaf)        cancelAnimationFrame(voiceRaf);
    if (audioCtx)        audioCtx.close().catch(() => {});
    if (mediaStream)     mediaStream.getTracks().forEach(t => t.stop());
    overlayPanel?.remove();  overlayPanel = null;
    cameraPreview?.remove(); cameraPreview = null;
    document.exitFullscreen?.().catch(() => {});
  }

  // ── Styles ────────────────────────────────────────────────────────────────
  function injectStyles() {
    if (document.getElementById('__aegis_css__')) return;
    const s = document.createElement('style');
    s.id = '__aegis_css__';
    s.textContent = `
      @import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@400;600;700&family=Share+Tech+Mono&display=swap');
      #__aegis_disclaimer__{position:fixed;inset:0;z-index:2147483647;font-family:'Rajdhani',system-ui,sans-serif}
      .aeg-backdrop{position:absolute;inset:0;background:rgba(0,5,15,.96);backdrop-filter:blur(12px);display:flex;align-items:center;justify-content:center}
      .aeg-modal{background:linear-gradient(135deg,#070D1A,#0D1A2E);border:1px solid rgba(0,200,255,.18);border-radius:10px;padding:28px 26px 22px;width:420px;max-width:94vw;box-shadow:0 0 60px rgba(0,180,255,.08),0 24px 80px rgba(0,0,0,.8)}
      .aeg-modal-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}
      .aeg-modal-logo{font-family:'Share Tech Mono',monospace;font-size:12px;color:#00C8FF;letter-spacing:.15em}
      .aeg-modal-badge{font-family:'Share Tech Mono',monospace;font-size:8px;color:#1A3A5C;background:#020A14;padding:3px 8px;border-radius:3px;border:1px solid rgba(0,200,255,.12)}
      .aeg-modal-title{font-size:22px;font-weight:700;color:#E0F0FF;margin-bottom:8px;letter-spacing:.04em}
      .aeg-modal-desc{font-size:12px;color:#4A7A9B;line-height:1.6;margin-bottom:16px}
      .aeg-rules{display:flex;flex-direction:column;gap:8px;margin-bottom:20px}
      .aeg-rule{display:flex;gap:12px;background:rgba(0,200,255,.04);border:1px solid rgba(0,200,255,.07);border-radius:6px;padding:10px 12px}
      .aeg-dot{width:6px;height:6px;border-radius:50%;flex-shrink:0;margin-top:5px}
      .aeg-dot.cyan{background:#00C8FF;box-shadow:0 0 6px #00C8FF}.aeg-dot.green{background:#00FF88;box-shadow:0 0 6px #00FF88}.aeg-dot.amber{background:#FFB800;box-shadow:0 0 6px #FFB800}.aeg-dot.red{background:#FF4444;box-shadow:0 0 6px #FF4444}
      .aeg-rule strong{display:block;font-size:11px;font-weight:600;color:#B0D8F0;margin-bottom:2px}
      .aeg-rule p{font-size:11px;color:#4A7A9B;line-height:1.5;margin:0}
      .aeg-start-btn{width:100%;padding:13px;background:linear-gradient(135deg,#003A6B,#005A9E);border:1px solid rgba(0,200,255,.28);border-radius:7px;color:#00C8FF;font-family:'Rajdhani',sans-serif;font-size:13px;font-weight:600;cursor:pointer;letter-spacing:.1em;text-transform:uppercase;transition:all .2s;margin-bottom:10px}
      .aeg-start-btn:hover{background:linear-gradient(135deg,#005A9E,#0070C4);box-shadow:0 0 20px rgba(0,200,255,.25)}
      .aeg-consent{font-size:9px;color:#1A3A5C;text-align:center;font-family:'Share Tech Mono',monospace}

      #__aegis_panel__{position:fixed;top:12px;right:12px;z-index:2147483646;width:196px;background:rgba(7,13,26,.96);border:1px solid rgba(0,200,255,.18);border-radius:7px;font-family:'Rajdhani',system-ui,sans-serif;box-shadow:0 0 30px rgba(0,180,255,.08);backdrop-filter:blur(10px)}
      .aeg-ph{display:flex;align-items:center;gap:7px;padding:7px 11px;background:rgba(0,200,255,.04);border-bottom:1px solid rgba(0,200,255,.08)}
      .aeg-pl{color:#00C8FF;font-size:12px}.aeg-pt{font-family:'Share Tech Mono',monospace;font-size:8px;color:#00C8FF;letter-spacing:.12em;flex:1}
      .aeg-pp{width:5px;height:5px;border-radius:50%;background:#00FF88;box-shadow:0 0 5px #00FF88;animation:aeg-pulse 2s infinite}
      @keyframes aeg-pulse{0%,100%{opacity:1}50%{opacity:.2}}
      .aeg-sr,.aeg-ar{display:flex;align-items:center;justify-content:space-between;padding:6px 11px 3px}
      .aeg-sl,.aeg-al{font-size:8px;color:#2A5A7A;text-transform:uppercase;letter-spacing:.08em}
      .aeg-sv{font-family:'Share Tech Mono',monospace;font-size:20px;color:#00FF88;transition:color .3s}
      .aeg-av{font-family:'Share Tech Mono',monospace;font-size:10px;color:#00FF88;transition:color .3s}
      .aeg-ss{padding:0 7px 5px;display:flex;flex-direction:column;gap:2px}
      .aeg-sc{display:flex;align-items:center;gap:5px;padding:3px 5px;background:rgba(0,0,20,.4);border-radius:3px}
      .aeg-d{width:4px;height:4px;border-radius:50%;background:#1A3A5C;transition:all .3s;flex-shrink:0}
      .aeg-dot-ok{background:#00FF88!important;box-shadow:0 0 4px #00FF88!important}
      .aeg-dot-warn{background:#FFB800!important;box-shadow:0 0 4px #FFB800!important}
      .aeg-dot-err{background:#FF4444!important;box-shadow:0 0 4px #FF4444!important}
      .aeg-n{font-size:9px;color:#4A7A9B;flex:1}.aeg-s{font-family:'Share Tech Mono',monospace;font-size:7px;color:#1A3A5C}
      .aeg-vr{display:flex;align-items:center;justify-content:space-between;padding:4px 11px;border-top:1px solid rgba(0,200,255,.05);border-bottom:1px solid rgba(0,200,255,.05)}
      .aeg-vr span:first-child{font-size:8px;color:#2A5A7A;text-transform:uppercase;letter-spacing:.08em}.aeg-vc{font-family:'Share Tech Mono',monospace;font-size:13px;color:#FF4444}
      .aeg-tlh{font-family:'Share Tech Mono',monospace;font-size:6px;color:#1A3A5C;letter-spacing:.1em;padding:4px 11px 2px;text-transform:uppercase}
      .aeg-tl{max-height:80px;overflow-y:auto;padding:0 7px 3px}
      .aeg-tl::-webkit-scrollbar{width:1px}.aeg-tl::-webkit-scrollbar-thumb{background:#1A3A5C}
      .aeg-tle{font-size:8px;color:#1A3A5C;padding:6px;text-align:center}
      .aeg-tlr{display:flex;gap:5px;padding:2px 0}
      .aeg-tlt{font-family:'Share Tech Mono',monospace;font-size:7px;color:#2A5A7A;flex-shrink:0}.aeg-tle2{font-size:7px;color:#4A7A9B;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .aeg-ft{font-family:'Share Tech Mono',monospace;font-size:7px;color:#1A3A5C;text-align:center;padding:4px;border-top:1px solid rgba(0,200,255,.04)}

      #__aegis_cam_prev__{position:fixed;top:12px;left:12px;z-index:2147483645;width:160px;border:1px solid rgba(0,200,255,.2);border-radius:6px;overflow:hidden;background:#020A14;box-shadow:0 0 18px rgba(0,0,0,.6)}
      #__aegis_cam_prev__ video{width:160px;height:120px;object-fit:cover;display:block;transform:scaleX(-1)}
      .aeg-cb{position:absolute;top:5px;left:5px;z-index:2;background:rgba(255,50,50,.9);color:#fff;font-family:'Share Tech Mono',monospace;font-size:7px;padding:2px 5px;border-radius:2px}
      .aeg-cl{font-family:'Share Tech Mono',monospace;font-size:7px;color:#4A7A9B;text-align:center;padding:4px;background:#070D1A}

      .__aegis_warn__{position:fixed;top:52px;left:50%;transform:translateX(-50%);z-index:2147483644;padding:10px 20px;border-radius:5px;font-family:'Rajdhani',system-ui,sans-serif;font-size:13px;font-weight:600;max-width:500px;white-space:nowrap;box-shadow:0 8px 32px rgba(0,0,0,.6);letter-spacing:.04em;text-transform:uppercase}
      .__aegis_warn_danger__{background:linear-gradient(135deg,#3A0A0A,#800000);color:#FFD0D0;border:1px solid rgba(255,68,68,.3)}
      .__aegis_warn_success__{background:linear-gradient(135deg,#002A1A,#004D2E);color:#C0FFE0;border:1px solid rgba(0,255,136,.3)}
    `;
    document.head.appendChild(s);
  }

  // ── Utils ─────────────────────────────────────────────────────────────────
  function cooldown(key, ms) {
    if (cooldowns[key] && Date.now() - cooldowns[key] < ms) return true;
    cooldowns[key] = Date.now(); return false;
  }
  function now() { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
  function pad(n) { return String(n).padStart(2, '0'); }
})();
