(function () {
  'use strict';

  const S = window.Sodfa;
  if (!S) return;

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

  /* ================================================================
     Voice messages
     ================================================================ */

  const form = $('chat-form');
  const input = $('message-input');
  const sendBtn = $('send-btn');
  const recBar = $('rec-bar');
  const recTime = $('rec-time');
  const lockEl = $('rec-lock');
  const hintEl = $('rec-hint');
  const pauseBtn = $('rec-pause');
  const waveEl = $('rec-wave');
  const MAX_REC_SEC = 90;
  const HOLD_MS = 280; // the mic only starts after a long press (like WhatsApp)

  // live waveform bars
  for (let i = 0; i < 30; i++) waveEl.append(document.createElement('i'));
  const bars = Array.from(waveEl.children);

  // The send button turns into a microphone while the box is empty (like WhatsApp)
  function updateMode() {
    sendBtn.classList.toggle('mic-mode', !input.value.trim());
  }
  input.addEventListener('input', updateMode);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') setTimeout(updateMode, 0); // Enter sends without a submit event
  });
  form.addEventListener('submit', () => setTimeout(updateMode, 0));
  updateMode();

  let rec = null;
  let gesture = null;
  let starting = false;

  const elapsedMs = () => (rec ? rec.elapsed + (rec.paused ? 0 : Date.now() - rec.segStart) : 0);

  function setLockProgress(p) {
    lockEl.style.setProperty('--p', p.toFixed(2));
    lockEl.classList.toggle('ready', p > 0.75);
    lockEl.firstElementChild.textContent = p > 0.75 ? '🔒' : '🔓';
  }

  function resetButtonVisual() {
    sendBtn.style.transform = '';
    setLockProgress(0);
    hintEl.style.opacity = '';
  }

  /** mode: 'hold' (finger down) | 'locked' (hands-free) | null (idle) */
  function setMode(mode) {
    recBar.classList.toggle('hidden', !mode);
    recBar.classList.toggle('hold', mode === 'hold');
    recBar.classList.toggle('locked', mode === 'locked');
    sendBtn.classList.toggle('rec-hold', mode === 'hold');
    lockEl.classList.toggle('hidden', mode !== 'hold');
    form.classList.toggle('hidden', mode === 'locked');
    form.classList.toggle('holding', mode === 'hold');
    if (!mode) {
      recBar.classList.remove('paused');
      pauseBtn.textContent = '⏸';
      pauseBtn.setAttribute('aria-label', 'إيقاف مؤقت');
      resetButtonVisual();
    }
  }

  function startMeter(state) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.55;
      ctx.createMediaStreamSource(state.stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      state.audioCtx = ctx;
      const loop = () => {
        if (rec !== state || state.stopping) return;
        if (state.paused) {
          bars.forEach((b) => (b.style.height = '14%'));
        } else {
          analyser.getByteFrequencyData(data);
          bars.forEach((b, i) => {
            const v = data[Math.min(data.length - 1, (i % 16) + 1)] / 255;
            b.style.height = `${14 + Math.round(v * 86)}%`;
          });
        }
        state.raf = requestAnimationFrame(loop);
      };
      loop();
    } catch {
      /* the CSS fallback keeps the bars moving */
    }
  }

  // Some phones refuse the first request (mic still busy, or the audio options aren't supported): try again simply.
  async function openMicStream() {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      if (err && (err.name === 'NotAllowedError' || err.name === 'NotFoundError')) throw err;
      await new Promise((resolve) => setTimeout(resolve, 400));
      return navigator.mediaDevices.getUserMedia({ audio: true });
    }
  }

  function micErrorText(err) {
    const name = (err && err.name) || 'Error';
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      return 'المايك ممنوع 🎤 دوس على علامة القفل جنب عنوان الموقع واسمح بالميكروفون، واتأكد إن المتصفح نفسه مسموحله بالمايك من إعدادات الجهاز.';
    }
    if (name === 'NotFoundError') return 'مفيش ميكروفون متوصل بالجهاز 🎤 وصّل مايك أو سماعة بمايك وجرّب تاني.';
    if (name === 'NotReadableError' || name === 'AbortError') {
      return `المايك مشغول أو الجهاز قافله (${name}). اقفل أي برنامج بيستخدمه (مكالمة، زووم، ديسكورد) وجرّب تاني.`;
    }
    return `مقدرتش أشغل الميكروفون (${name}).`;
  }

  async function startRecording(mode) {
    if (rec || starting || !S.isChat()) return false;
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      S.system('التسجيل الصوتي مش مدعوم في المتصفح ده، أو محتاج اتصال آمن (HTTPS).');
      return false;
    }
    starting = true;
    let stream;
    try {
      stream = await openMicStream();
    } catch (err) {
      starting = false;
      S.system(micErrorText(err));
      return false;
    }
    if (!S.isChat()) {
      stream.getTracks().forEach((t) => t.stop());
      starting = false;
      return false;
    }
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
    let recorder;
    try {
      recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 });
      recorder.start();
    } catch (err) {
      stream.getTracks().forEach((t) => t.stop());
      starting = false;
      S.system(micErrorText(err));
      return false;
    }
    const state = {
      stream,
      recorder,
      chunks: [],
      cancelled: false,
      stopping: false,
      paused: false,
      elapsed: 0,
      segStart: Date.now(),
      finalMs: 0,
      mode,
      mime: recorder.mimeType || mime || 'audio/webm',
      timer: null,
      raf: 0,
      audioCtx: null
    };
    rec = state;
    starting = false;
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) state.chunks.push(e.data);
    };
    recorder.onstop = () => finishRecording(state);
    S.setRecording(true); // the other person sees "بيسجل رسالة صوتية"
    setMode(state.mode);
    recTime.textContent = '0:00';
    startMeter(state);
    state.timer = setInterval(() => {
      const sec = elapsedMs() / 1000;
      recTime.textContent = fmt(sec);
      if (sec >= MAX_REC_SEC) stopRecording(false);
    }, 200);
    return true;
  }

  function stopRecording(cancel) {
    if (!rec || rec.stopping) return;
    const state = rec;
    state.stopping = true;
    state.finalMs = elapsedMs();
    state.cancelled = cancel;
    S.setRecording(false);
    clearInterval(state.timer);
    cancelAnimationFrame(state.raf);
    if (state.audioCtx) state.audioCtx.close().catch(() => {});
    try {
      if (state.recorder.state !== 'inactive') state.recorder.stop();
    } catch {
      /* ignore */
    }
    state.stream.getTracks().forEach((t) => t.stop());
    gesture = null;
    setMode(null);
  }

  function finishRecording(state) {
    if (rec === state) rec = null;
    if (state.cancelled) return;
    const duration = Math.round(state.finalMs / 1000);
    if (duration < 1 || !state.chunks.length) {
      S.system('التسجيل قصير جداً. اضغط مطولاً على المايك عشان تسجّل.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      if (url.length > 1300000) {
        S.system('التسجيل طويل جداً، جرّب تسجيل أقصر.');
        return;
      }
      S.sendAudio(url, duration);
    };
    reader.readAsDataURL(new Blob(state.chunks, { type: state.mime }));
  }

  // Phone (like WhatsApp): long press = record, release = send, slide up = lock, slide sideways = cancel.
  // Computer: one normal click starts a hands-free recording.
  const LOCK_PX = 80;
  const CANCEL_PX = 90;
  const tipEl = el('div', 'rec-tip hidden', 'اضغط مطولاً على المايك للتسجيل');
  $('composer-row').append(tipEl);
  let tipTimer = null;
  let pointerKind = '';
  function showTip(text) {
    tipEl.textContent = text || 'اضغط مطولاً على المايك للتسجيل';
    tipEl.classList.remove('hidden');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => tipEl.classList.add('hidden'), 1800);
  }

  // forget the finger: the screen goes back to normal or to the locked bar
  function dropGesture() {
    if (!gesture) return;
    clearTimeout(gesture.timer);
    try {
      sendBtn.releasePointerCapture(gesture.id);
    } catch {
      /* already released */
    }
    gesture = null;
  }

  function lockGesture(g) {
    g.locked = true;
    dropGesture();
    resetButtonVisual();
    if (navigator.vibrate) navigator.vibrate(20);
    if (rec) {
      rec.mode = 'locked';
      setMode('locked');
    } // otherwise beginHold() locks it as soon as the microphone opens
  }

  function cancelGesture(g) {
    g.cancelled = true;
    dropGesture();
    if (rec) stopRecording(true);
    else setMode(null);
  }

  async function beginHold(g) {
    if (gesture !== g) return;
    g.held = true;
    tipEl.classList.add('hidden');
    if (navigator.vibrate) navigator.vibrate(30);
    // show the lock immediately, opening the microphone can take a moment on phones
    recTime.textContent = '0:00';
    setMode('hold');
    const ok = await startRecording('hold');
    if (!ok || g.cancelled) {
      if (ok) stopRecording(true);
      else setMode(null);
      if (gesture === g) dropGesture();
      return;
    }
    if (g.locked) {
      rec.mode = 'locked';
      setMode('locked');
    } else if (g.released) {
      // finger lifted before the microphone opened (usually the permission prompt)
      stopRecording(true);
      showTip('المايك جاهز، اضغط مطولاً وسجّل');
    }
  }

  sendBtn.addEventListener('pointerdown', (e) => {
    pointerKind = e.pointerType;
    if (e.pointerType === 'mouse') return; // handled by the click
    if (!sendBtn.classList.contains('mic-mode') || rec || starting || !S.isChat()) return;
    e.preventDefault();
    dropGesture();
    const r = sendBtn.getBoundingClientRect();
    const g = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      axis: '',
      held: false,
      released: false,
      locked: false,
      cancelled: false,
      timer: null,
      cancelDir: r.left + r.width / 2 < window.innerWidth / 2 ? 1 : -1
    };
    gesture = g;
    try {
      sendBtn.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    hintEl.textContent = g.cancelDir > 0 ? 'اسحب للإلغاء →' : '← اسحب للإلغاء';
    g.timer = setTimeout(() => beginHold(g), HOLD_MS);
  });

  sendBtn.addEventListener('pointermove', (e) => {
    const g = gesture;
    if (!g || e.pointerId !== g.id || !g.held) return;
    const dx = Math.max(0, (e.clientX - g.x0) * g.cancelDir);
    const dy = Math.max(0, g.y0 - e.clientY);
    // one direction at a time: a thumb moving up never cancels by accident
    if (Math.max(dx, dy) < 12) g.axis = '';
    else if (!g.axis) g.axis = dy >= dx * 0.8 ? 'up' : 'side';
    const up = g.axis === 'up' ? dy : 0;
    const side = g.axis === 'side' ? dx : 0;
    setLockProgress(Math.min(1, up / LOCK_PX));
    hintEl.style.opacity = String(Math.max(0, 1 - side / CANCEL_PX - up / LOCK_PX));
    sendBtn.style.transform = `translate(${side * g.cancelDir}px, ${-Math.min(up, LOCK_PX)}px) scale(1.25)`;
    if (up >= LOCK_PX) lockGesture(g);
    else if (side >= CANCEL_PX) cancelGesture(g);
  });

  function endGesture(e, interrupted) {
    const g = gesture;
    if (!g || e.pointerId !== g.id) return;
    clearTimeout(g.timer);
    g.released = true;
    if (!g.held) {
      gesture = null;
      if (!interrupted) showTip();
      return;
    }
    if (interrupted && rec) return lockGesture(g); // the system took the touch away: keep the audio
    gesture = null;
    resetButtonVisual();
    if (rec) stopRecording(false);
    else setMode(null); // still opening the microphone: beginHold() cleans up
  }
  sendBtn.addEventListener('pointerup', (e) => endGesture(e, false));
  sendBtn.addEventListener('pointercancel', (e) => endGesture(e, true));
  sendBtn.addEventListener('contextmenu', (e) => {
    if (sendBtn.classList.contains('mic-mode')) e.preventDefault();
  });
  // stops the phone's own long-press (text selection / menu) and keeps the keyboard as it is
  sendBtn.addEventListener(
    'touchstart',
    (e) => {
      if (sendBtn.classList.contains('mic-mode')) e.preventDefault();
    },
    { passive: false }
  );

  // a mouse click (or Enter/Space) records hands-free; the mic never submits the form
  sendBtn.addEventListener(
    'click',
    async (e) => {
      if (!sendBtn.classList.contains('mic-mode')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if ((e.detail === 0 || pointerKind === 'mouse') && !rec && (await startRecording('locked'))) $('rec-send').focus();
    },
    true
  );

  pauseBtn.addEventListener('click', () => {
    if (!rec || rec.stopping) return;
    if (!rec.paused) {
      rec.elapsed += Date.now() - rec.segStart;
      rec.paused = true;
      try {
        rec.recorder.pause();
      } catch {
        /* ignore */
      }
      S.setRecording(false);
      recBar.classList.add('paused');
      pauseBtn.textContent = '🎙️';
      pauseBtn.setAttribute('aria-label', 'استكمال التسجيل');
      pauseBtn.title = 'استكمال التسجيل';
    } else {
      rec.paused = false;
      rec.segStart = Date.now();
      try {
        rec.recorder.resume();
      } catch {
        /* ignore */
      }
      S.setRecording(true);
      recBar.classList.remove('paused');
      pauseBtn.textContent = '⏸';
      pauseBtn.setAttribute('aria-label', 'إيقاف مؤقت');
      pauseBtn.title = 'إيقاف مؤقت';
    }
  });
  $('rec-cancel').addEventListener('click', () => stopRecording(true));
  $('rec-send').addEventListener('click', () => stopRecording(false));
  ['partner_left', 'chat_ended', 'reported', 'matched', 'searching', 'socket_closed'].forEach((t) => S.on(t, () => stopRecording(true)));
  ['partner_left', 'chat_ended', 'reported', 'matched', 'searching', 'socket_closed'].forEach((t) =>
    S.on(t, () => {
      if (gesture) cancelGesture(gesture);
    })
  );

  // Voice bubble player (custom look: play button, waveform, speed, time)
  let playing = null;

  S.renderAudio = function renderAudio(url, duration) {
    const total = Math.max(1, Number(duration) || 1);
    const wrap = el('div', 'voice-msg');
    const play = el('button', 'voice-play', '▶');
    play.type = 'button';
    play.setAttribute('aria-label', 'تشغيل الرسالة الصوتية');
    const wave = el('div', 'voice-wave');
    const bars = [];
    let seed = (url.length % 997) + total * 13;
    for (let i = 0; i < 28; i++) {
      seed = (seed * 9301 + 49297) % 233280;
      const bar = el('i');
      bar.style.height = `${22 + Math.round((seed / 233280) * 68)}%`;
      wave.append(bar);
      bars.push(bar);
    }
    const time = el('span', 'voice-time', fmt(total));
    const speed = el('button', 'voice-speed', '1×');
    speed.type = 'button';
    speed.setAttribute('aria-label', 'سرعة التشغيل');
    wrap.append(play, wave, time, speed);

    let audio = null;
    let raf = 0;
    let rate = 1;
    let lit = 0;

    const paint = (p) => {
      const n = Math.floor(p * bars.length);
      if (n === lit) return;
      lit = n;
      bars.forEach((b, i) => b.classList.toggle('on', i < n));
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      if (audio) audio.pause();
      play.textContent = '▶';
      wrap.classList.remove('playing');
    };
    const tick = () => {
      if (!audio) return;
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : total;
      paint(Math.min(1, audio.currentTime / dur));
      time.textContent = fmt(Math.max(0, dur - audio.currentTime));
      raf = requestAnimationFrame(tick);
    };

    play.addEventListener('click', () => {
      if (!audio) {
        audio = new Audio(url);
        audio.addEventListener('ended', () => {
          stop();
          paint(0);
          lit = 0;
          bars.forEach((b) => b.classList.remove('on'));
          time.textContent = fmt(total);
          audio.currentTime = 0;
        });
      }
      if (!audio.paused) {
        stop();
        return;
      }
      if (playing && playing !== stop) playing();
      playing = stop;
      audio.playbackRate = rate;
      audio
        .play()
        .then(() => {
          play.textContent = '⏸';
          wrap.classList.add('playing');
          raf = requestAnimationFrame(tick);
        })
        .catch(() => {
          play.textContent = '▶';
        });
    });

    speed.addEventListener('click', () => {
      rate = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
      speed.textContent = `${rate}×`;
      if (audio) audio.playbackRate = rate;
    });

    return wrap;
  };

  /* ================================================================
     Emoji picker
     ================================================================ */

  const EMOJI = {
    '😀': '😀 😃 😄 😁 😆 😅 😂 🤣 ☺️ 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 😈 👿 👹 👺 🤡 💩 👻 💀 👽 🤖 🎃',
    '👋': '👍 👎 👌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🤝 👏 🙌 👐 🤲 🙏 ✍️ 💪 🤳 💅 👀 👁️ 👅 👄 🧠 👂 👃 🙋 🙆 🙅 🤷 🤦 💁 🙇',
    '❤️': '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 ♥️ 💋 💌 🌹 🥀 🌸 🌺 🌻 💐 😻 💑 💏 ✨ ⭐ 🌟 💫 🔥 💯',
    '🐶': '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐜 🐢 🐍 🦎 🐙 🦑 🦀 🐠 🐟 🐬 🐳 🦈 🐊 🐘 🦒 🦓 🐪 🐫 🦘 🐕 🐈',
    '🍕': '🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🥦 🥕 🌽 🌶️ 🥔 🍞 🥐 🧀 🥚 🍳 🥞 🥓 🍗 🍖 🌭 🍔 🍟 🍕 🌮 🌯 🥙 🍝 🍜 🍲 🍣 🍤 🍦 🍩 🍪 🎂 🍰 🍫 🍬 🍭 ☕ 🍵 🥤 🍺 🧃',
    '⚽': '⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🏓 🏸 🥊 🥋 ⛳ 🎣 🏊 🚴 🏋️ 🧘 🎮 🕹️ 🎲 🧩 ♟️ 🎯 🎳 🎸 🎹 🥁 🎤 🎧 🎬 🎨 📚 ✈️ 🚗 🚀 🏖️ 🏝️ ⛺ 🎉 🎊 🎁 🏆 🥇 🥈 🥉',
    '💡': '✅ ❌ ⭕ ❗ ❓ ‼️ 💤 💬 💭 🔔 🔕 📢 ⚡ ☀️ 🌙 ☁️ 🌧️ ❄️ 🌈 💧 🎵 🎶 ➕ ➖ ✔️ 💡 🔒 🔑 📱 💻 📷 ⏰ 💰 🎈'
  };
  const RECENT_KEY = 'sodfa-recent-emoji';
  const panel = $('emoji-panel');
  const emojiBtn = $('emoji-btn');
  let activeTab = '😀';

  function readRecent() {
    try {
      const raw = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string').slice(0, 24) : [];
    } catch {
      return [];
    }
  }

  function pushRecent(emoji) {
    try {
      const list = [emoji, ...readRecent().filter((x) => x !== emoji)].slice(0, 24);
      localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    } catch {
      /* storage may be unavailable */
    }
  }

  function insertEmoji(emoji) {
    const start = input.selectionStart == null ? input.value.length : input.selectionStart;
    const end = input.selectionEnd == null ? start : input.selectionEnd;
    const next = input.value.slice(0, start) + emoji + input.value.slice(end);
    if (next.length > input.maxLength) return;
    input.value = next;
    const pos = start + emoji.length;
    try {
      input.setSelectionRange(pos, pos);
    } catch {
      /* ignore */
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    pushRecent(emoji);
    // desktop: keep typing/Enter-to-send working; phones: don't pop the keyboard up
    if (window.matchMedia('(pointer: fine)').matches) input.focus();
  }

  function renderPanel() {
    panel.innerHTML = '';
    const recents = readRecent();
    const tabs = el('div', 'emoji-tabs');
    const keys = recents.length ? ['🕘', ...Object.keys(EMOJI)] : Object.keys(EMOJI);
    if (!keys.includes(activeTab)) activeTab = keys[0];
    keys.forEach((k) => {
      const b = el('button', `emoji-tab${k === activeTab ? ' active' : ''}`, k);
      b.type = 'button';
      b.addEventListener('click', () => {
        activeTab = k;
        renderPanel();
      });
      tabs.append(b);
    });
    const grid = el('div', 'emoji-grid');
    const list = activeTab === '🕘' ? recents : EMOJI[activeTab].split(' ');
    list.forEach((emoji) => {
      const b = el('button', 'emoji-item', emoji);
      b.type = 'button';
      b.addEventListener('click', () => insertEmoji(emoji));
      grid.append(b);
    });
    panel.append(tabs, grid);
  }

  function closeEmoji() {
    if (panel.classList.contains('hidden')) return;
    panel.classList.add('hidden');
    emojiBtn.classList.remove('active');
  }

  emojiBtn.addEventListener('click', () => {
    if (panel.classList.contains('hidden')) {
      renderPanel();
      panel.classList.remove('hidden');
      emojiBtn.classList.add('active');
      S.scroll();
    } else {
      closeEmoji();
    }
  });
  document.addEventListener('click', (e) => {
    if (!panel.classList.contains('hidden') && !panel.contains(e.target) && !emojiBtn.contains(e.target)) closeEmoji();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeEmoji();
  });
  form.addEventListener('submit', closeEmoji);
  ['partner_left', 'chat_ended', 'reported', 'matched'].forEach((t) => S.on(t, closeEmoji));

  /* ================================================================
     Friends (private list on this device, presence only for mutual friends)
     ================================================================ */

  const FKEY = 'sodfa-friends';
  const friendBtn = $('friends-btn');
  const badge = $('friends-badge');
  const modal = $('friends-modal');
  const listEl = $('friends-list');
  const chip = $('friend-add-btn');
  let presence = {};

  function loadFriends() {
    try {
      const raw = JSON.parse(localStorage.getItem(FKEY) || '[]');
      return Array.isArray(raw) ? raw.filter((f) => f && /^[a-f0-9]{32}$/.test(f.id)) : [];
    } catch {
      return [];
    }
  }
  let friends = loadFriends();

  function saveFriends() {
    try {
      localStorage.setItem(FKEY, JSON.stringify(friends));
    } catch {
      /* storage may be unavailable */
    }
  }

  function syncFriends() {
    S.send({ type: 'friends_sync', ids: friends.map((f) => f.id) });
  }

  function updateBadge() {
    const free = friends.filter((f) => presence[f.id] === 'free').length;
    badge.textContent = String(free);
    badge.classList.toggle('hidden', free === 0);
  }

  // key -> [label, can be invited, sort order]
  const STATUS = {
    me: ['معاك في المحادثة دلوقتي', false, 0],
    free: ['نشط الآن', true, 1],
    searching: ['بيدوّر على غريب', true, 2],
    away: ['متصل بس مش فاتح الشات', true, 3],
    stranger: ['في محادثة مع غريب تاني', false, 4],
    off: ['غير متصل', false, 5]
  };
  const statusKey = (id) => (STATUS[presence[id]] ? presence[id] : 'off');

  function lastSeen(ts) {
    if (!ts) return 'غير متصل';
    const min = Math.floor((Date.now() - ts) / 60000);
    if (min < 1) return 'كان متصل من لحظات';
    if (min < 60) return `آخر ظهور من ${min} دقيقة`;
    if (min < 24 * 60) return `آخر ظهور من ${Math.floor(min / 60)} ساعة`;
    return `آخر ظهور من ${Math.floor(min / 1440)} يوم`;
  }

  function info_(text) {
    S.banner({ id: 'fchat-info', tone: 'info', ttl: 4000, text });
  }

  function invite(f) {
    const name = f.alias || 'صديقك';
    const key = statusKey(f.id);
    if (S.isChat()) return info_(key === 'me' ? `${name} معاك في المحادثة أصلاً 🙂` : 'أنهِ المحادثة الحالية الأول وبعدين ابعت الدعوة.');
    if (key === 'off') return info_(`${name} مش متصل دلوقتي.`);
    if (key === 'stranger') return info_(`${name} في محادثة مع غريب تاني، جرّب بعد شوية.`);
    modal.classList.add('hidden');
    S.send({ type: 'friend_chat', id: f.id, profile: S.profile() });
  }

  function renderFriends() {
    listEl.innerHTML = '';
    if (!friends.length) {
      listEl.append(el('p', 'friends-empty', 'لسه معندكش أصدقاء. وانت بتدردش مع حد، دوس ➕ صديق جنب اسمه وابعتله طلب.'));
      return;
    }
    [...friends]
      .sort((a, b) => STATUS[statusKey(a.id)][2] - STATUS[statusKey(b.id)][2])
      .forEach((f) => {
        const key = statusKey(f.id);
        const [label, canInvite] = STATUS[key];
        const row = el('div', `friend-row st-${key}`);
        const avatar = el('span', 'friend-avatar', (f.alias || '؟').trim().charAt(0) || '؟');
        avatar.append(el('i', 'friend-dot'));
        const info = el('div', 'friend-info');
        const text = key === 'off' ? lastSeen(f.seen) : label;
        info.append(el('strong', '', f.alias || 'صديق'), el('span', 'friend-status', text));
        if (f.country) info.append(el('span', 'friend-country', f.country));
        const chat = el('button', 'g-btn primary friend-chat', '💬 دردشة');
        chat.type = 'button';
        // stays tappable so the user is told why it can't be sent right now
        const blocked = !canInvite || S.isChat();
        chat.classList.toggle('is-off', blocked);
        chat.setAttribute('aria-disabled', String(blocked));
        chat.addEventListener('click', () => invite(f));
        const del = el('button', 'friend-del', '🗑');
        del.type = 'button';
        del.setAttribute('aria-label', 'حذف الصديق');
        del.addEventListener('click', () => {
          if (del.classList.contains('confirm')) {
            friends = friends.filter((x) => x.id !== f.id);
            saveFriends();
            syncFriends();
            updateBadge();
            renderFriends();
            return;
          }
          del.classList.add('confirm');
          del.textContent = 'تأكيد؟';
          setTimeout(() => {
            del.classList.remove('confirm');
            del.textContent = '🗑';
          }, 2200);
        });
        row.append(avatar, info, chat, del);
        listEl.append(row);
      });
  }

  friendBtn.addEventListener('click', () => {
    renderFriends();
    modal.classList.remove('hidden');
  });
  $('close-friends-modal').addEventListener('click', () => modal.classList.add('hidden'));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });

  const sendVisibility = () => S.send({ type: 'visibility', hidden: document.hidden });
  document.addEventListener('visibilitychange', sendVisibility);

  S.on('hello_ok', () => {
    syncFriends();
    sendVisibility();
  });

  function refreshFriendsUI() {
    updateBadge();
    if (!modal.classList.contains('hidden')) renderFriends();
  }

  S.on('friends_online', (d) => {
    const next = d.map || {};
    let changed = false;
    friends.forEach((f) => {
      if (presence[f.id] && !next[f.id]) {
        f.seen = Date.now(); // remember when this device last saw them
        changed = true;
      }
    });
    if (changed) saveFriends();
    presence = next;
    if (S.isChat() && friends.some((f) => presence[f.id] === 'me')) setChip('friend');
    refreshFriendsUI();
  });

  S.on('socket_closed', () => {
    presence = {};
    setChip('hidden');
    closeInviteBanners();
    refreshFriendsUI();
  });

  // the "add friend" chip inside a chat
  function setChip(mode) {
    chip.classList.toggle('hidden', mode === 'hidden');
    chip.disabled = mode === 'sent' || mode === 'friend' || mode === 'declined';
    chip.textContent = { add: '➕ صديق', sent: '⏳ تم الإرسال', friend: '✓ صديق', declined: '✖ اتّرفض', hidden: '' }[mode] || '';
    chip.classList.toggle('is-friend', mode === 'friend');
  }

  chip.addEventListener('click', () => {
    if (!chip.disabled) S.send({ type: 'friend_request' });
  });

  S.on('matched', (d) => {
    setChip(d.friend ? 'friend' : 'add');
    // keep the saved name/country up to date
    const f = d.friend && friends.find((x) => x.id === d.partnerId);
    if (f && d.partnerAlias && d.partnerAlias !== 'مجهول') {
      f.alias = d.partnerAlias;
      f.country = d.partnerCountry || f.country;
      saveFriends();
    }
  });
  ['partner_left', 'chat_ended', 'reported'].forEach((t) =>
    S.on(t, () => {
      setChip('hidden');
      S.closeBanner('freq');
    })
  );

  S.on('friend_request_sent', () => {
    setChip('sent');
    S.system(`بعتّ طلب صداقة لـ ${S.partner()}.`);
  });

  S.on('friend_request_in', (d) => {
    S.banner({
      id: 'freq',
      tone: 'invite',
      ttl: 90000,
      text: `👋 ${d.name || S.partner()} عايز يضيفك كصديق`,
      actions: [
        { label: 'قبول', kind: 'primary', onClick: () => S.send({ type: 'friend_respond', accept: true }) },
        { label: 'تجاهل', onClick: () => S.send({ type: 'friend_respond', accept: false }) }
      ]
    });
    S.tone(700, 0.1);
    S.tone(900, 0.1);
  });

  S.on('friend_declined', () => {
    setChip('declined');
    S.system('الطرف التاني مرضيش على طلب الصداقة.');
  });

  S.on('friend_added', (d) => {
    const entry = { id: d.id, alias: d.alias || 'صديق', country: d.country || '', gender: d.gender || '', added: Date.now() };
    friends = [entry, ...friends.filter((f) => f.id !== d.id)];
    saveFriends();
    syncFriends();
    setChip('friend');
    S.closeBanner('freq');
    S.system(`أصبحتم أصدقاء 🎉 هتلاقيه في قائمة أصدقائك (👥) لما يكون متصل.`);
  });

  // chat invitation from a friend
  const INVITE_SEC = 30;
  let waitTimer = null;
  let incomingId = '';

  function stopWaiting() {
    clearInterval(waitTimer);
    waitTimer = null;
    S.closeBanner('fchat-wait');
  }

  function closeInviteBanners() {
    stopWaiting();
    S.closeBanner('fchat-in');
  }

  S.on('friend_chat_invite', (d) => {
    const saved = friends.find((f) => f.id === d.id);
    const name = (d.name && d.name !== 'مجهول' ? d.name : saved && saved.alias) || 'صديقك';
    incomingId = d.id;
    S.banner({
      id: 'fchat-in',
      tone: 'invite',
      ttl: INVITE_SEC * 1000,
      text: `💬 ${name} (صديقك) عايز يدردش معاك دلوقتي`,
      actions: [
        {
          label: S.isChat() ? 'قبول (هتنهي المحادثة الحالية)' : 'قبول',
          kind: 'primary',
          onClick: () => {
            if (S.isChat()) S.send({ type: 'disconnect_chat' });
            S.send({ type: 'friend_chat_respond', id: d.id, accept: true, profile: S.profile() });
          }
        },
        { label: 'رفض', onClick: () => S.send({ type: 'friend_chat_respond', id: d.id, accept: false }) }
      ]
    });
    S.tone(700, 0.12);
    S.tone(900, 0.12);
  });

  S.on('friend_chat_closed', (d) => {
    if (d.id === incomingId) S.closeBanner('fchat-in');
  });

  S.on('friend_chat_sent', (d) => {
    stopWaiting();
    const f = friends.find((x) => x.id === d.id);
    const name = (f && f.alias) || 'صديقك';
    let left = INVITE_SEC;
    const banner = S.banner({
      id: 'fchat-wait',
      tone: 'wait',
      text: `⏳ مستنيين رد ${name}... ${left}`,
      actions: [
        {
          label: 'إلغاء',
          onClick: () => {
            stopWaiting();
            S.send({ type: 'friend_chat_cancel' });
          }
        }
      ]
    });
    const label = banner.el.querySelector('.banner-text');
    waitTimer = setInterval(() => {
      left -= 1;
      label.textContent = `⏳ مستنيين رد ${name}... ${left}`;
      if (left > 0) return;
      stopWaiting();
      S.send({ type: 'friend_chat_cancel' });
      info_(`${name} مردّش. تقدر تبعتله دعوة تاني.`);
    }, 1000);
  });

  S.on('friend_chat_declined', (d) => {
    stopWaiting();
    info_(`${d.name || 'صديقك'} مش فاضي دلوقتي.`);
  });
  S.on('friend_chat_unavailable', (d) => {
    stopWaiting();
    const why = {
      busy: 'صديقك بقى في محادثة تانية.',
      expired: 'الدعوة انتهت.',
      wait: 'بعتّ دعوات كتير ورا بعض، استنى دقيقة وجرّب تاني.',
      self_busy: 'أنهِ المحادثة الحالية الأول.',
      error: 'الاتصال لسه بيجهز، جرّب تاني بعد ثانية.'
    }[d.reason];
    info_(why || 'صديقك مش متصل دلوقتي.');
  });
  S.on('matched', () => {
    closeInviteBanners();
    modal.classList.add('hidden');
  });

  updateBadge();
})();
