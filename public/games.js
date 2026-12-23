(function () {
  'use strict';

  const S = window.Sodfa;
  if (!S) return;

  const $ = (id) => document.getElementById(id);
  const hub = $('game-hub');
  const stage = $('game-stage');
  const toggleBtn = $('games-toggle-btn');

  const META = {
    xo: { icon: '❌⭕', name: 'إكس أو', desc: 'اللعبة الكلاسيكية' },
    c4: { icon: '🔴🟡', name: '4 في صف', desc: 'وصّل 4 قبل خصمك' },
    memory: { icon: '🧠', name: 'لعبة الذاكرة', desc: 'دوّر على الأزواج' },
    rps: { icon: '✊✋✌️', name: 'حجر ورقة مقص', desc: 'اختيار سري والنتيجة للاتنين' },
    trivia: { icon: '🏆', name: 'سباق المعلومات', desc: '10 أسئلة، الأسرع بياخد نقط أكتر' },
    number: { icon: '🔢', name: 'خمّن الرقم', desc: 'رقم من 1 لـ 100' },
    hangman: { icon: '🔤', name: 'المشنقة', desc: 'كملوا الكلمة سوا' },
    reaction: { icon: '⚡', name: 'اضغط بسرعة', desc: 'مين أسرع إصبع؟' },
    wyr: { icon: '🤔', name: 'هتختار إيه؟', desc: 'اختاروا وشوفوا هتتفقوا ولا لأ' },
    compat: { icon: '💞', name: 'اختبار التوافق', desc: '8 أسئلة وتعرفوا نسبتكم' },
    tod: { icon: '🔥', name: 'صراحة وتحدي', desc: 'أسئلة وتحديات ممتعة' }
  };
  const ORDER = ['xo', 'c4', 'memory', 'rps', 'trivia', 'number', 'hangman', 'reaction', 'wyr', 'compat', 'tod'];
  const AR_KEYS = Array.from('ابتثجحخدذرزسشصضطظعغفقكلمنهوية');

  /** idle | pending (I invited) | invited (I was invited) | active */
  const G = { phase: 'idle', type: null, view: null, minimized: false, prevTurn: null, draft: '' };

  /* ------------------------------------------------------------ helpers */

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(label, cls, onClick) {
    const b = el('button', cls, label);
    b.type = 'button';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }

  const act = (a) => S.send({ type: 'game_action', a });
  const partner = () => S.partner() || 'الطرف التاني';
  const gameName = (t) => (META[t] ? META[t].name : 'لعبة');

  function scoreBar(v) {
    const bar = el('div', 'g-score');
    const me = el('span', 'g-score-me');
    me.append('أنت ', el('b', '', String(v.scores[v.you])));
    const them = el('span', 'g-score-them');
    them.append(el('b', '', String(v.scores[1 - v.you])), ` ${partner()}`);
    bar.append(me, el('span', 'g-score-vs', '×'), them);
    if (typeof v.draws === 'number' && v.draws > 0) bar.append(el('span', 'g-score-draw', `تعادل ${v.draws}`));
    return bar;
  }

  function resultLine(v, winner) {
    if (winner === 'draw') return 'تعادل 🤝';
    return winner === v.you ? '🎉 فزت!' : `${partner()} فاز 👏`;
  }

  function againButton(label = '🔁 العب تاني') {
    return button(label, 'g-btn primary', () => act({ t: 'again' }));
  }

  /* ------------------------------------------------------------ renderers */

  const R = {};

  R.xo = (v, body) => {
    const marks = ['X', 'O'];
    body.append(scoreBar(v));
    const grid = el('div', 'xo-grid');
    v.board.forEach((cell, i) => {
      const b = el('button', 'xo-c', cell === -1 ? '' : marks[cell]);
      b.type = 'button';
      if (cell === v.you) b.classList.add('mine');
      if (cell !== -1 && cell !== v.you) b.classList.add('theirs');
      if (v.line && v.line.includes(i)) b.classList.add('win');
      b.disabled = v.over || v.turn !== v.you || cell !== -1;
      b.addEventListener('click', () => act({ t: 'move', i }));
      grid.append(b);
    });
    body.append(grid, el('div', 'g-hint', `أنت بتلعب بـ ${marks[v.you]}`));
    if (v.over) body.append(againButton());
    return v.over ? resultLine(v, v.winner) : v.turn === v.you ? `دورك (${marks[v.you]})` : `دور ${partner()}`;
  };

  R.rps = (v, body) => {
    const items = { rock: ['🪨', 'حجر'], paper: ['📄', 'ورقة'], scissors: ['✂️', 'مقص'] };
    body.append(scoreBar(v));
    if (!v.reveal) {
      const row = el('div', 'rps-row');
      Object.entries(items).forEach(([key, [icon, name]]) => {
        const b = el('button', 'rps-b');
        b.type = 'button';
        b.append(el('span', 'rps-i', icon), el('span', '', name));
        if (v.mine === key) b.classList.add('picked');
        b.disabled = Boolean(v.mine);
        b.addEventListener('click', () => act({ t: 'pick', c: key }));
        row.append(b);
      });
      body.append(row);
      return v.mine ? `اخترت.. مستنيين ${partner()}` : v.partnerPicked ? `${partner()} اختار! دورك` : 'اختار حركتك السرية';
    }
    const [x, y] = v.reveal.c;
    const mine = v.you === 0 ? x : y;
    const theirs = v.you === 0 ? y : x;
    const duel = el('div', 'rps-duel');
    duel.append(el('div', 'rps-side', `${items[mine][0]}`), el('span', 'rps-vs', 'ضد'), el('div', 'rps-side', `${items[theirs][0]}`));
    body.append(duel, againButton());
    return resultLine(v, v.reveal.winner);
  };

  R.c4 = (v, body) => {
    body.append(scoreBar(v));
    const grid = el('div', 'c4-grid');
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 7; c++) {
        const idx = r * 7 + c;
        const val = v.board[idx];
        const cell = el('button', 'c4-cell');
        cell.type = 'button';
        cell.setAttribute('aria-label', `عمود ${c + 1}`);
        if (val !== 0) {
          const disc = el('span', `c4-disc ${val - 1 === v.you ? 'me' : 'them'}`);
          if (idx === v.last) disc.classList.add('last');
          if (v.line && v.line.includes(idx)) disc.classList.add('win');
          cell.append(disc);
        }
        cell.disabled = v.over || v.turn !== v.you;
        cell.addEventListener('click', () => act({ t: 'drop', c }));
        grid.append(cell);
      }
    }
    body.append(grid, el('div', 'g-hint', 'أنت اللون الأخضر 🟢 والخصم الأصفر 🟡'));
    if (v.over) body.append(againButton());
    return v.over ? resultLine(v, v.winner) : v.turn === v.you ? 'دورك.. اختار عمود' : `دور ${partner()}`;
  };

  R.memory = (v, body) => {
    body.append(scoreBar(v));
    const locked = v.st.filter((s) => s === 1).length >= 2;
    const grid = el('div', 'mem-grid');
    v.cards.forEach((face, i) => {
      const b = el('button', 'mem-card');
      b.type = 'button';
      if (v.st[i] === 0) {
        b.textContent = '❓';
      } else {
        b.textContent = face;
        b.classList.add('up');
        if (v.st[i] === 2) b.classList.add(v.owner[i] === v.you ? 'mine' : 'theirs');
      }
      b.disabled = v.over || v.turn !== v.you || v.st[i] !== 0 || locked;
      b.addEventListener('click', () => act({ t: 'flip', i }));
      grid.append(b);
    });
    body.append(grid);
    if (v.over) body.append(againButton());
    return v.over ? resultLine(v, v.winner) : v.turn === v.you ? 'دورك.. اقلب كارتين' : `دور ${partner()}`;
  };

  R.number = (v, body) => {
    body.append(scoreBar(v));
    body.append(el('div', 'num-range', v.over ? `الرقم كان ${v.secret} 🎯` : `الرقم بين ${v.lo} و ${v.hi}`));
    if (!v.over) {
      const row = el('div', 'num-row');
      const input = el('input', 'num-input');
      input.type = 'number';
      input.inputMode = 'numeric';
      input.min = '1';
      input.max = '100';
      input.placeholder = '؟';
      input.value = G.draft;
      input.disabled = v.turn !== v.you;
      input.addEventListener('input', () => {
        G.draft = input.value;
      });
      const send = () => {
        const n = Number(input.value);
        if (!Number.isInteger(n) || n < 1 || n > 100) return;
        G.draft = '';
        act({ t: 'guess', n });
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          send();
        }
      });
      const go = button('خمّن', 'g-btn primary', send);
      go.disabled = v.turn !== v.you;
      row.append(input, go);
      body.append(row);
    }
    const hist = el('div', 'num-hist');
    v.hist
      .slice(-6)
      .reverse()
      .forEach((h) => {
        const who = h.s === v.you ? 'أنت' : partner();
        const hint = h.h === 'up' ? '⬆️ أعلى' : h.h === 'down' ? '⬇️ أقل' : '🎯 صح!';
        hist.append(el('span', `num-chip ${h.h}`, `${who}: ${h.n} ${hint}`));
      });
    body.append(hist);
    if (v.over) body.append(againButton());
    return v.over ? resultLine(v, v.winner) : v.turn === v.you ? 'دورك.. خمّن' : `دور ${partner()}`;
  };

  function gallows(wrong) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 120 120');
    svg.setAttribute('class', 'hang-svg');
    const parts = [
      ['line', { x1: 10, y1: 112, x2: 70, y2: 112 }],
      ['line', { x1: 25, y1: 112, x2: 25, y2: 10 }],
      ['line', { x1: 25, y1: 10, x2: 85, y2: 10 }],
      ['line', { x1: 85, y1: 10, x2: 85, y2: 26 }]
    ];
    const body = [
      ['circle', { cx: 85, cy: 36, r: 10 }],
      ['line', { x1: 85, y1: 46, x2: 85, y2: 78 }],
      ['line', { x1: 85, y1: 54, x2: 70, y2: 68 }],
      ['line', { x1: 85, y1: 54, x2: 100, y2: 68 }],
      ['line', { x1: 85, y1: 78, x2: 72, y2: 98 }],
      ['line', { x1: 85, y1: 78, x2: 98, y2: 98 }]
    ];
    const draw = ([tag, attrs]) => {
      const node = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([k, val]) => node.setAttribute(k, String(val)));
      node.setAttribute('fill', 'none');
      node.setAttribute('stroke', 'currentColor');
      node.setAttribute('stroke-width', '4');
      node.setAttribute('stroke-linecap', 'round');
      svg.append(node);
    };
    parts.forEach(draw);
    body.slice(0, Math.min(wrong, 6)).forEach(draw);
    return svg;
  }

  R.hangman = (v, body) => {
    body.append(scoreBar(v));
    const top = el('div', 'hang-top');
    const side = el('div', 'hang-side');
    side.append(el('span', 'hang-cat', `التصنيف: ${v.cat}`), el('span', 'hang-lives', '❤️'.repeat(Math.max(0, v.lives)) + '🖤'.repeat(Math.max(0, 6 - v.lives))));
    top.append(gallows(v.wrong.length), side);
    body.append(top);
    const word = el('div', 'hang-word');
    v.mask.forEach((ch) => word.append(el('span', `hang-l${ch ? ' on' : ''}`, ch || '')));
    body.append(word);
    const keys = el('div', 'hang-keys');
    AR_KEYS.forEach((k) => {
      const b = el('button', 'hang-k', k);
      b.type = 'button';
      const used = v.guessed.includes(k);
      if (used) b.classList.add(v.wrong.includes(k) ? 'bad' : 'good');
      b.disabled = used || v.over || v.turn !== v.you;
      b.addEventListener('click', () => act({ t: 'letter', l: k }));
      keys.append(b);
    });
    body.append(keys);
    if (v.over) {
      const answer = v.mask.join('');
      body.append(el('div', 'g-hint', v.won ? `الكلمة: ${answer}` : `الكلمة كانت: ${answer}`), againButton());
      return v.won ? '🎉 أنقذتوا الرجل!' : '😢 خلصت المحاولات';
    }
    return v.turn === v.you ? 'دورك.. اختار حرف' : `دور ${partner()}`;
  };

  R.wyr = (v, body) => {
    body.append(el('div', 'wyr-title', 'هتختار إيه؟'));
    const wrap = el('div', 'wyr-wrap');
    v.opts.forEach((text, i) => {
      const b = el('button', 'wyr-opt');
      b.type = 'button';
      b.append(el('span', 'wyr-letter', i === 0 ? 'أ' : 'ب'), el('span', 'wyr-text', text));
      if (v.mine === i) b.classList.add('picked');
      if (v.reveal) {
        const tags = el('span', 'wyr-tags');
        if (v.choices[v.you] === i) tags.append(el('i', 'tag me', 'أنت'));
        if (v.choices[1 - v.you] === i) tags.append(el('i', 'tag them', partner()));
        b.append(tags);
      }
      b.disabled = v.mine !== null || v.reveal;
      b.addEventListener('click', () => act({ t: 'pick', c: i }));
      wrap.append(b);
    });
    body.append(wrap);
    if (v.reveal) {
      const same = v.choices[0] === v.choices[1];
      body.append(el('div', `wyr-verdict ${same ? 'same' : 'diff'}`, same ? 'اتفقتوا! 🤝' : 'اختلفتوا 😄'));
      body.append(el('div', 'g-hint', `اتفقتوا في ${v.agree} من ${v.total}`));
      body.append(button('السؤال التالي ←', 'g-btn primary', () => act({ t: 'next' })));
      return same ? 'نفس الذوق!' : 'كل واحد بذوقه';
    }
    return v.mine !== null ? `اخترت.. مستنيين ${partner()}` : v.partnerPicked ? `${partner()} اختار! دورك` : 'اختار الأول';
  };

  R.compat = (v, body) => {
    if (v.done) {
      const ring = el('div', 'cmp-ring');
      ring.style.setProperty('--pct', `${v.pct}%`);
      ring.append(el('span', '', `${v.pct}%`));
      const msg =
        v.pct >= 85 ? 'توأم روح! 💞' : v.pct >= 60 ? 'تفاهم حلو جداً 😍' : v.pct >= 35 ? 'اختلافات بتحلّي الحياة 😄' : 'أضداد بتتجاذب 😂';
      body.append(ring, el('div', 'cmp-msg', msg), el('div', 'g-hint', `اتفقتوا في ${v.matches} من ${v.total} أسئلة`));
      const list = el('div', 'cmp-list');
      v.details.forEach((d) => {
        const row = el('div', `cmp-row ${d.a[0] === d.a[1] ? 'ok' : ''}`);
        row.append(el('strong', '', d.q));
        row.append(el('span', '', `أنت: ${d.opts[d.a[v.you]]}`), el('span', '', `${partner()}: ${d.opts[d.a[1 - v.you]]}`));
        list.append(row);
      });
      body.append(list, againButton('🔁 اختبار جديد'));
      return `نسبة التوافق ${v.pct}%`;
    }
    const bar = el('div', 'cmp-progress');
    const fill = el('i');
    fill.style.width = `${(v.i / v.total) * 100}%`;
    bar.append(fill);
    body.append(bar, el('div', 'cmp-q', v.q));
    const opts = el('div', 'cmp-opts');
    v.opts.forEach((text, i) => {
      const b = el('button', 'cmp-opt', text);
      b.type = 'button';
      if (v.mine === i) b.classList.add('picked');
      b.disabled = v.mine !== null;
      b.addEventListener('click', () => act({ t: 'ans', c: i }));
      opts.append(b);
    });
    body.append(opts);
    return v.mine !== null ? `مستنيين ${partner()}..` : `سؤال ${v.i + 1} من ${v.total}`;
  };

  R.trivia = (v, body) => {
    body.append(scoreBar(v));
    if (v.over) {
      body.append(el('div', 'wyr-verdict same', v.winner === 'draw' ? 'تعادل 🤝' : v.winner === v.you ? '🏆 كسبت السباق!' : `🏆 ${partner()} كسب`), againButton());
      return 'انتهى السباق';
    }
    body.append(el('div', 'tri-meta', `سؤال ${v.i + 1} من ${v.total}`));
    if (!v.reveal) {
      const t = el('div', 'tri-timer');
      const fill = el('i');
      fill.style.animationDuration = `${Math.max(0, v.left)}ms`;
      t.append(fill);
      body.append(t);
    }
    body.append(el('div', 'tri-q', v.q));
    const opts = el('div', 'cmp-opts');
    v.opts.forEach((text, i) => {
      const b = el('button', 'cmp-opt', text);
      b.type = 'button';
      if (v.mine === i) b.classList.add('picked');
      if (v.reveal) {
        if (i === v.correct) b.classList.add('right');
        else if (v.mine === i || v.partnerAns === i) b.classList.add('wrong');
        if (v.partnerAns === i) b.append(el('i', 'tag them', partner()));
      }
      b.disabled = v.mine !== null || v.reveal;
      b.addEventListener('click', () => act({ t: 'ans', c: i }));
      opts.append(b);
    });
    body.append(opts);
    if (v.reveal) {
      body.append(el('div', 'g-hint', `نقطك: +${v.gain[v.you]}  •  ${partner()}: +${v.gain[1 - v.you]}`));
      return v.mine === v.correct ? '✅ إجابة صح' : v.mine === null ? '⏱️ الوقت خلص' : '❌ إجابة غلط';
    }
    return v.mine !== null ? `مستنيين ${partner()}..` : 'جاوب بسرعة ⏱️';
  };

  R.reaction = (v, body) => {
    body.append(scoreBar(v));
    const pad = el('button', `react-pad ${v.phase}`);
    pad.type = 'button';
    let label = '';
    if (v.phase === 'wait') label = 'استنى... 🔴';
    else if (v.phase === 'go') label = 'اضغط دلوقتي! 🟢';
    else if (v.phase === 'result' && v.res) {
      if (v.res.falseStart !== undefined) {
        label = v.res.falseStart === v.you ? 'ضغطت بدري! ❌' : `${partner()} ضغط بدري ❌`;
      } else {
        label = v.res.winner === v.you ? `أسرع! ⚡ ${v.res.ms}ms` : `${partner()} أسرع (${v.res.ms}ms)`;
      }
    } else if (v.over) label = v.winner === 'draw' ? 'تعادل 🤝' : v.winner === v.you ? '🏆 فزت!' : `🏆 ${partner()} فاز`;
    pad.textContent = label;
    pad.disabled = v.phase === 'result' || v.over;
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      act({ t: 'press' });
    });
    body.append(pad, el('div', 'g-hint', `الجولة ${Math.min(v.round, v.total)} من ${v.total} • اضغط أول ما يتحول للأخضر، ولو ضغطت قبلها بتخسر الجولة`));
    if (v.over) body.append(againButton());
    return v.over ? 'انتهت الجولات' : v.phase === 'wait' ? 'جهز صباعك..' : v.phase === 'go' ? 'دلوقتي!' : 'نتيجة الجولة';
  };

  R.tod = (v, body) => {
    body.append(el('div', 'g-hint', `تحديات اتعملت: ${v.done}`));
    if (!v.card) {
      if (v.turn === v.you) {
        body.append(el('div', 'tod-ask', `اختار لـ ${partner()}:`));
        const row = el('div', 'tod-row');
        row.append(button('💬 صراحة', 'g-btn primary', () => act({ t: 'pick', kind: 'truth' })), button('🔥 تحدي', 'g-btn', () => act({ t: 'pick', kind: 'dare' })));
        body.append(row);
        return 'دورك تختار';
      }
      body.append(el('div', 'tod-ask', `${partner()} بيختار لك صراحة ولا تحدي...`));
      return 'استنى الاختيار';
    }
    const card = el('div', `tod-card ${v.card.kind}`);
    card.append(el('strong', '', v.card.kind === 'truth' ? '💬 صراحة' : '🔥 تحدي'), el('p', '', v.card.text));
    body.append(card);
    if (v.card.target === v.you) {
      const row = el('div', 'tod-row');
      row.append(button('تم ✔', 'g-btn primary', () => act({ t: 'done' })), button('تخطي', 'g-btn', () => act({ t: 'skip' })));
      body.append(row);
      return 'ده عليك!';
    }
    body.append(el('div', 'g-hint', `ده على ${partner()}`));
    return `مستنيين ${partner()}`;
  };

  /* ------------------------------------------------------------ stage / hub UI */

  let exitTimer = null;

  function buildStageShell() {
    stage.innerHTML = '';
    const head = el('div', 'gs-head');
    const title = el('div', 'gs-title');
    title.append(el('span', 'gs-icon', META[G.type].icon), el('strong', '', META[G.type].name));
    const status = el('span', 'gs-status');
    status.id = 'gs-status';
    const minBtn = button('', 'gs-btn', () => {
      G.minimized = !G.minimized;
      applyMinimized();
    });
    minBtn.id = 'gs-min';
    minBtn.setAttribute('aria-label', 'تصغير أو تكبير اللعبة');
    const exitBtn = button('خروج', 'gs-btn exit', () => {
      if (exitBtn.classList.contains('confirm')) {
        clearTimeout(exitTimer);
        S.send({ type: 'game_exit' });
        return;
      }
      exitBtn.classList.add('confirm');
      exitBtn.textContent = 'متأكد؟';
      exitTimer = setTimeout(() => {
        exitBtn.classList.remove('confirm');
        exitBtn.textContent = 'خروج';
      }, 2500);
    });
    head.append(title, status, minBtn, exitBtn);
    const body = el('div', 'gs-body');
    body.id = 'gs-body';
    stage.append(head, body);
  }

  function applyMinimized() {
    stage.classList.toggle('min', G.minimized);
    const m = $('gs-min');
    if (m) m.textContent = G.minimized ? '▴' : '▾';
    toggleBtn.classList.toggle('active', G.phase === 'active' && !G.minimized);
  }

  function renderGame() {
    if (G.phase !== 'active' || !G.view || !R[G.type]) return;
    if (!$('gs-body')) buildStageShell();
    const body = $('gs-body');
    body.innerHTML = '';
    const status = R[G.type](G.view, body);
    const st = $('gs-status');
    if (st) st.textContent = status || '';
    stage.classList.remove('hidden');
    applyMinimized();

    const turn = G.view.turn;
    if (turn !== undefined && turn === G.view.you && G.prevTurn !== turn) S.tone(560, 0.07, 0.09);
    G.prevTurn = turn === undefined ? null : turn;
  }

  function closeHub() {
    hub.classList.add('hidden');
    toggleBtn.classList.toggle('active', G.phase === 'active' && !G.minimized);
  }

  function openHub() {
    hub.innerHTML = '';
    const head = el('div', 'hub-head');
    head.append(el('strong', '', '🎮 اختار لعبة'), el('span', 'hub-sub', 'هتتبعت دعوة للطرف التاني، واللعبة بتفتح لما يوافق'));
    head.append(button('×', 'close-games-btn', closeHub));
    const grid = el('div', 'hub-grid');
    ORDER.forEach((id) => {
      const m = META[id];
      const card = el('button', 'hub-card');
      card.type = 'button';
      card.append(el('span', 'hub-icon', m.icon), el('strong', '', m.name), el('span', 'hub-desc', m.desc));
      card.addEventListener('click', () => {
        if (G.phase !== 'idle' || !S.isChat()) return;
        S.send({ type: 'game_invite', game: id });
        closeHub();
      });
      grid.append(card);
    });
    hub.append(head, grid);
    hub.classList.remove('hidden');
    toggleBtn.classList.add('active');
  }

  function hardReset() {
    clearTimeout(exitTimer);
    G.phase = 'idle';
    G.type = null;
    G.view = null;
    G.minimized = false;
    G.prevTurn = null;
    G.draft = '';
    stage.classList.add('hidden');
    stage.classList.remove('min');
    stage.innerHTML = '';
    hub.classList.add('hidden');
    S.closeBanner('game');
    toggleBtn.classList.remove('active');
  }

  toggleBtn.addEventListener('click', () => {
    if (!S.isChat()) return;
    if (G.phase === 'active') {
      G.minimized = !G.minimized;
      applyMinimized();
    } else if (G.phase === 'idle') {
      if (hub.classList.contains('hidden')) openHub();
      else closeHub();
    } else {
      S.system(G.phase === 'pending' ? 'لسه مستنيين الطرف التاني يرد على دعوة اللعبة.' : 'في دعوة لعبة مستنياك — اضغط قبول أو رفض فوق.');
    }
  });

  /* ------------------------------------------------------------ server events */

  S.on('game_pending', (d) => {
    G.phase = 'pending';
    G.type = d.game;
    S.banner({
      id: 'game',
      tone: 'wait',
      text: `⏳ في انتظار ${partner()} يوافق على لعبة ${gameName(d.game)}...`,
      actions: [{ label: 'إلغاء', onClick: () => S.send({ type: 'game_cancel' }) }]
    });
    S.system(`بعتّ دعوة للعبة ${gameName(d.game)} لـ ${partner()}.`);
  });

  S.on('game_invite', (d) => {
    G.phase = 'invited';
    G.type = d.game;
    closeHub();
    S.banner({
      id: 'game',
      tone: 'invite',
      ttl: 60000,
      text: `🎮 ${partner()} عايز يلعب معاك ${gameName(d.game)}`,
      actions: [
        { label: 'قبول', kind: 'primary', onClick: () => S.send({ type: 'game_respond', accept: true }) },
        { label: 'رفض', onClick: () => S.send({ type: 'game_respond', accept: false }) }
      ]
    });
    S.system(`${partner()} بعتلك دعوة للعبة ${gameName(d.game)}.`);
    S.tone(700, 0.12);
    S.tone(880, 0.12);
  });

  S.on('game_started', (d) => {
    S.closeBanner('game');
    closeHub();
    G.phase = 'active';
    G.type = d.game;
    G.view = d.view;
    G.minimized = false;
    G.prevTurn = null;
    G.draft = '';
    buildStageShell();
    renderGame();
    S.system(`بدأت لعبة ${gameName(d.game)} 🎉`);
    S.tone(740, 0.12);
  });

  S.on('game_state', (d) => {
    if (G.phase !== 'active' || d.game !== G.type) return;
    G.view = d.view;
    renderGame();
  });

  S.on('game_declined', () => {
    const name = gameName(G.type);
    hardReset();
    S.system(`${partner()} رفض لعبة ${name}.`);
  });

  S.on('game_cancelled', () => {
    hardReset();
    S.system('تم إلغاء دعوة اللعبة.');
  });

  S.on('game_expired', () => {
    hardReset();
    S.system('انتهت مهلة دعوة اللعبة.');
  });

  S.on('game_ended', (d) => {
    hardReset();
    S.system(d.by === 'partner' ? `${partner()} خرج من اللعبة.` : 'خرجت من اللعبة.');
  });

  ['matched', 'partner_left', 'chat_ended', 'reported'].forEach((t) => S.on(t, hardReset));
})();
