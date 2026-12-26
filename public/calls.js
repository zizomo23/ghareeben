(function () {
  'use strict';

  // Voice calls inside a chat (WebRTC). The server only passes the signalling messages.
  const S = window.Sodfa;
  if (!S) return;

  const $ = (id) => document.getElementById(id);
  const callBtn = $('call-btn');
  const bar = $('call-bar');
  const titleEl = $('call-title');
  const statusEl = $('call-status');
  const acceptBtn = $('call-accept');
  const muteBtn = $('call-mute');
  const endBtn = $('call-end');
  const audioEl = $('call-audio');
  const CONNECT_MS = 20000;

  /** null or { phase: 'opening'|'outgoing'|'incoming'|'connecting'|'active', ... } */
  let call = null;

  S.inCall = () => Boolean(call);

  function ui(status) {
    bar.classList.toggle('hidden', !call);
    callBtn.classList.toggle('in-call', Boolean(call));
    if (!call) return;
    const incoming = call.phase === 'incoming';
    titleEl.textContent = `${incoming ? 'مكالمة صوتية من' : 'مكالمة صوتية مع'} ${S.partner()}`;
    if (status !== undefined) statusEl.textContent = status;
    acceptBtn.classList.toggle('hidden', !incoming);
    muteBtn.classList.toggle('hidden', call.phase !== 'connecting' && call.phase !== 'active');
    endBtn.textContent = incoming ? 'رفض' : call.phase === 'active' ? 'إنهاء' : 'إلغاء';
  }

  function startRing(c) {
    const beep = () => {
      S.tone(c.phase === 'incoming' ? 880 : 440, 0.35, 0.14);
      if (c.phase === 'incoming' && navigator.vibrate) navigator.vibrate([200, 100, 200]);
    };
    beep();
    c.ring = setInterval(beep, 2000);
  }

  function stopRing(c) {
    clearInterval(c.ring);
    if (navigator.vibrate) navigator.vibrate(0);
  }

  /** Releases everything on this side. `message` is written in the chat. */
  function cleanup(message) {
    const c = call;
    if (!c) return;
    call = null;
    stopRing(c);
    clearInterval(c.clock);
    clearTimeout(c.watchdog);
    if (c.pc) c.pc.close();
    if (c.stream) c.stream.getTracks().forEach((t) => t.stop());
    audioEl.srcObject = null;
    muteBtn.setAttribute('aria-pressed', 'false');
    muteBtn.textContent = '🎙️ كتم';
    ui();
    if (message) S.system(message);
  }

  function hangUp(reason, message) {
    if (!call) return;
    if (call.phase !== 'opening') S.send({ type: 'call_end', reason });
    cleanup(message);
  }

  function supported() {
    if (window.RTCPeerConnection && navigator.mediaDevices) return true;
    S.system('المكالمات مش مدعومة في المتصفح ده، أو محتاجة اتصال آمن (HTTPS).');
    return false;
  }

  async function openMic() {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (err) {
      S.system(err && err.name === 'NotAllowedError' ? 'اسمح باستخدام الميكروفون من إعدادات المتصفح عشان تعمل مكالمة 🎤' : 'مقدرتش أشغل الميكروفون.');
      return null;
    }
  }

  async function startCall() {
    if (call || !S.isChat() || !supported()) return;
    if (S.stopRecording) S.stopRecording();
    const c = { phase: 'opening', queue: [], chain: Promise.resolve() };
    call = c;
    ui('بنجهّز المايك...');
    const stream = await openMic();
    if (call !== c) {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      return;
    }
    if (!stream) return cleanup();
    c.stream = stream;
    c.phase = 'outgoing';
    ui('بيرن...');
    S.send({ type: 'call_invite' });
  }

  async function accept() {
    const c = call;
    if (!c || c.phase !== 'incoming' || !supported()) return;
    if (S.stopRecording) S.stopRecording();
    stopRing(c);
    c.phase = 'connecting';
    ui('بيتم التوصيل...');
    audioEl.play().catch(() => {}); // unlock playback while we still have the tap
    const stream = await openMic();
    if (call !== c) {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      return;
    }
    if (!stream) return hangUp('ended');
    c.stream = stream;
    createPeer(c);
    S.send({ type: 'call_accept' });
  }

  function createPeer(c) {
    const pc = new RTCPeerConnection(c.config);
    c.pc = pc;
    c.stream.getTracks().forEach((t) => pc.addTrack(t, c.stream));
    pc.onicecandidate = (e) => {
      if (e.candidate && call === c) S.send({ type: 'call_signal', candidate: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => {
      audioEl.srcObject = e.streams[0] || new MediaStream([e.track]);
      audioEl.play().catch(() => S.system('دوس على أي مكان في الصفحة عشان تسمع صوت المكالمة.'));
    };
    pc.onconnectionstatechange = () => {
      if (call !== c) return;
      if (pc.connectionState === 'connected') connected(c);
      else if (pc.connectionState === 'failed') fail();
      else if (pc.connectionState === 'disconnected') {
        ui('الشبكة ضعيفة، بنحاول نرجّع الصوت...');
        clearTimeout(c.watchdog);
        c.watchdog = setTimeout(fail, CONNECT_MS);
      }
    };
    c.watchdog = setTimeout(fail, CONNECT_MS);
  }

  function fail() {
    hangUp('failed', 'المكالمة متوصلتش. ممكن الشبكة مانعة الاتصال المباشر.');
  }

  function connected(c) {
    clearTimeout(c.watchdog);
    c.phase = 'active';
    c.since = c.since || Date.now();
    const tick = () => {
      const sec = Math.floor((Date.now() - c.since) / 1000);
      statusEl.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    };
    clearInterval(c.clock);
    c.clock = setInterval(tick, 1000);
    ui();
    tick();
  }

  // signals are handled one by one so candidates never overtake the description
  async function handleSignal(c, data) {
    const pc = c.pc;
    if (!pc || call !== c) return;
    if (data.sdp) {
      await pc.setRemoteDescription(data.sdp);
      if (data.sdp.type === 'offer') {
        await pc.setLocalDescription(await pc.createAnswer());
        S.send({ type: 'call_signal', sdp: { type: 'answer', sdp: pc.localDescription.sdp } });
      }
      for (const cand of c.queue.splice(0)) await pc.addIceCandidate(cand).catch(() => {});
    } else if (data.candidate) {
      if (pc.remoteDescription) await pc.addIceCandidate(data.candidate).catch(() => {});
      else c.queue.push(data.candidate);
    }
  }

  callBtn.addEventListener('click', () => {
    if (!call) startCall();
  });
  acceptBtn.addEventListener('click', accept);
  endBtn.addEventListener('click', () => hangUp('ended', call && call.phase === 'active' ? 'انتهت المكالمة.' : 'اتلغت المكالمة.'));
  muteBtn.addEventListener('click', () => {
    if (!call || !call.stream) return;
    const muted = muteBtn.getAttribute('aria-pressed') !== 'true';
    call.stream.getAudioTracks().forEach((t) => (t.enabled = !muted));
    muteBtn.setAttribute('aria-pressed', String(muted));
    muteBtn.textContent = muted ? '🔇 مكتوم' : '🎙️ كتم';
  });

  S.on('call_ringing', (d) => {
    if (!call || call.phase !== 'outgoing') return;
    call.config = d.config;
    startRing(call);
  });

  S.on('call_incoming', (d) => {
    if (call) cleanup(); // both pressed call together: the one that reached the server first wins
    call = { phase: 'incoming', config: d.config, queue: [], chain: Promise.resolve() };
    ui('مكالمة واردة...');
    startRing(call);
  });

  S.on('call_accepted', async () => {
    const c = call;
    if (!c || c.phase !== 'outgoing') return;
    stopRing(c);
    c.phase = 'connecting';
    ui('بيتم التوصيل...');
    try {
      createPeer(c);
      await c.pc.setLocalDescription(await c.pc.createOffer());
      if (call === c) S.send({ type: 'call_signal', sdp: { type: 'offer', sdp: c.pc.localDescription.sdp } });
    } catch {
      if (call === c) fail();
    }
  });

  S.on('call_signal', (d) => {
    const c = call;
    if (!c) return;
    c.chain = c.chain.then(() => handleSignal(c, d)).catch(() => call === c && fail());
  });

  S.on('call_ended', (d) => {
    if (!call) return;
    const incoming = call.phase === 'incoming';
    cleanup(
      {
        rejected: 'المكالمة اترفضت.',
        cancelled: 'فاتتك مكالمة صوتية 📞',
        timeout: incoming ? 'فاتتك مكالمة صوتية 📞' : 'مفيش رد على المكالمة.',
        failed: 'المكالمة متوصلتش.',
        unavailable: 'مش قادر أبدأ المكالمة دلوقتي، جرّب بعد شوية.'
      }[d.reason] || 'انتهت المكالمة.'
    );
  });

  ['partner_left', 'chat_ended', 'reported', 'matched', 'searching', 'socket_closed'].forEach((t) => S.on(t, () => cleanup()));
})();
