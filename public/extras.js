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
  const TAP_MS = 350;

  // live waveform bars
  for (let i = 0; i < 30; i++) waveEl.append(document.createElement('i'));
  const bars = Array.from(waveEl.children);

  // The send button turns into a microphone while the box is empty (like WhatsApp)
  function updateMode() {
    sendBtn.classList.toggle('mic-mode', !input.value.trim());
  }
  input.addEventListener('input', updateMode);
  form.addEventListener('submit', () => setTimeout(updateMode, 0));
  updateMode();

  let rec = null;
  let gesture = null;
  let starting = false;

  const elapsedMs = () => (rec ? rec.elapsed + (rec.paused ? 0 : Date.now() - rec.segStart) : 0);

  function resetButtonVisual() {
    sendBtn.style.transform = '';
    lockEl.style.transform = '';
    lockEl.classList.remove('ready');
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

  async function startRecording(mode) {
    if (rec || starting || !S.isChat()) return false;
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      S.system('التسجيل الصوتي مش مدعوم في المتصفح ده، أو محتاج اتصال آمن (HTTPS).');
      return false;
    }
    starting = true;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      starting = false;
      S.system(err && err.name === 'NotAllowedError' ? 'اسمح باستخدام الميكروفون من إعدادات المتصفح عشان تبعت رسالة صوتية 🎤' : 'مقدرتش أشغل الميكروفون.');
      return false;
    }
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 });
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
    recorder.start();
    S.setRecording(true); // the other person sees "بيسجل رسالة صوتية"
    setMode(mode);
    recTime.textContent = '0:00';
    startMeter(state);
    state.timer = setInterval(() => {
      const sec = elapsedMs() / 1000;
      recTime.textContent = fmt(sec);
      if (sec >= MAX_REC_SEC) stopRecording(false);
    }, 200);
    return true;
  }

  function lockRecording() {
    if (!rec || rec.stopping || rec.mode === 'locked') return;
    rec.mode = 'locked';
    if (gesture) {
      gesture.locked = true;
      try {
        sendBtn.releasePointerCapture(gesture.id);
      } catch {
        /* ignore */
      }
    }
    setMode('locked');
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

  // WhatsApp-style gestures: hold = record, release = send, slide to the side = cancel,
  // slide up = lock (hands-free), quick tap = start hands-free recording.
  sendBtn.addEventListener('pointerdown', async (e) => {
    if (!sendBtn.classList.contains('mic-mode') || rec || starting || !S.isChat()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const r = sendBtn.getBoundingClientRect();
    const g = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      t0: Date.now(),
      released: false,
      locked: false,
      cancelDir: r.left + r.width / 2 < window.innerWidth / 2 ? 1 : -1
    };
    gesture = g;
    try {
      sendBtn.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    hintEl.textContent = g.cancelDir > 0 ? 'اسحب للإلغاء →' : '← اسحب للإلغاء';
    const ok = await startRecording('hold');
    if (!ok) {
      if (gesture === g) gesture = null;
      return;
    }
    if (g.released && gesture === g) lockRecording(); // finger lifted while the mic was starting
  });

  sendBtn.addEventListener('pointermove', (e) => {
    const g = gesture;
    if (!g || e.pointerId !== g.id || !rec || g.locked || rec.mode !== 'hold') return;
    const dx = (e.clientX - g.x0) * g.cancelDir;
    const dy = g.y0 - e.clientY;
    hintEl.style.opacity = String(Math.max(0, 1 - dx / 90));
    lockEl.style.transform = `translateY(${-Math.min(Math.max(dy, 0), 70)}px)`;
    lockEl.classList.toggle('ready', dy > 45);
    sendBtn.style.transform = `translate(${(e.clientX - g.x0) * 0.6}px, ${Math.min(0, -Math.max(dy, 0) * 0.6)}px) scale(1.3)`;
    if (dy > 70) lockRecording();
    else if (dx > 80) stopRecording(true);
  });

  function endGesture(e, cancelled) {
    const g = gesture;
    if (!g || e.pointerId !== g.id) return;
    g.released = true;
    if (!rec) return; // recorder still starting: handled in pointerdown
    resetButtonVisual();
    if (g.locked) {
      gesture = null;
      return;
    }
    gesture = null;
    if (cancelled) stopRecording(true);
    else if (Date.now() - g.t0 < TAP_MS) lockRecording();
    else stopRecording(false);
  }
  sendBtn.addEventListener('pointerup', (e) => endGesture(e, false));
  sendBtn.addEventListener('pointercancel', (e) => endGesture(e, true));
  sendBtn.addEventListener('contextmenu', (e) => {
    if (sendBtn.classList.contains('mic-mode')) e.preventDefault();
  });

  // clicks on the mic never submit the form (keyboard users: Enter/Space starts a hands-free recording)
  sendBtn.addEventListener(
    'click',
    (e) => {
      if (!sendBtn.classList.contains('mic-mode')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.detail === 0 && !rec) startRecording('locked');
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
  ['partner_left', 'chat_ended', 'reported', 'matched'].forEach((t) => S.on(t, () => stopRecording(true)));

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

  function statusOf(id) {
    return presence[id] === 'free' ? ['متاح 🟢', 'free'] : presence[id] === 'busy' ? ['في محادثة 🟠', 'busy'] : ['غير متصل', 'off'];
  }

  function renderFriends() {
    listEl.innerHTML = '';
    if (!friends.length) {
      listEl.append(el('p', 'friends-empty', 'لسه معندكش أصدقاء. وانت بتدردش مع حد، دوس ➕ صديق جنب اسمه وابعتله طلب.'));
      return;
    }
    const order = { free: 0, busy: 1, off: 2 };
    [...friends]
      .sort((a, b) => order[statusOf(a.id)[1]] - order[statusOf(b.id)[1]])
      .forEach((f) => {
        const [label, kind] = statusOf(f.id);
        const row = el('div', `friend-row ${kind}`);
        row.append(el('span', 'friend-avatar', (f.alias || '؟').trim().charAt(0) || '؟'));
        const info = el('div', 'friend-info');
        info.append(el('strong', '', f.alias || 'صديق'), el('span', 'friend-status', f.country ? `${label} • ${f.country}` : label));
        const chat = el('button', 'g-btn primary friend-chat', '💬 دردشة');
        chat.type = 'button';
        chat.disabled = kind !== 'free' || S.isChat();
        chat.title = S.isChat() ? 'أنهِ المحادثة الحالية الأول' : '';
        chat.addEventListener('click', () => {
          modal.classList.add('hidden');
          S.send({ type: 'friend_chat', id: f.id });
          S.banner({ id: 'fchat-wait', tone: 'wait', ttl: 20000, text: `⏳ بنبعت دعوة دردشة لـ ${f.alias || 'صديقك'}...` });
        });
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
        row.append(info, chat, del);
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

  S.on('hello_ok', () => {
    syncFriends();
  });

  S.on('friends_online', (d) => {
    presence = d.map || {};
    updateBadge();
    if (!modal.classList.contains('hidden')) renderFriends();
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

  S.on('matched', (d) => setChip(d.friend ? 'friend' : 'add'));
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
  S.on('friend_chat_invite', (d) => {
    const name = d.name || 'صديقك';
    S.banner({
      id: 'fchat-in',
      tone: 'invite',
      ttl: 60000,
      text: `💬 ${name} (صديقك) عايز يدردش معاك دلوقتي`,
      actions: [
        {
          label: S.isChat() ? 'قبول (هتنهي المحادثة الحالية)' : 'قبول',
          kind: 'primary',
          onClick: () => {
            if (S.isChat()) S.send({ type: 'disconnect_chat' });
            S.send({ type: 'friend_chat_respond', id: d.id, accept: true });
          }
        },
        { label: 'رفض', onClick: () => S.send({ type: 'friend_chat_respond', id: d.id, accept: false }) }
      ]
    });
    S.tone(700, 0.12);
    S.tone(900, 0.12);
  });

  S.on('friend_chat_sent', () => {});
  S.on('friend_chat_declined', (d) => {
    S.closeBanner('fchat-wait');
    S.banner({ tone: 'info', ttl: 4000, text: `${d.name || 'صديقك'} مش فاضي دلوقتي.` });
  });
  S.on('friend_chat_unavailable', (d) => {
    S.closeBanner('fchat-wait');
    const why = d.reason === 'busy' ? 'صديقك بقى في محادثة تانية.' : d.reason === 'expired' ? 'الدعوة انتهت.' : 'صديقك مش متصل دلوقتي.';
    S.banner({ tone: 'info', ttl: 4000, text: why });
  });
  S.on('matched', () => {
    S.closeBanner('fchat-wait');
    S.closeBanner('fchat-in');
    modal.classList.add('hidden');
  });

  updateBadge();
})();
