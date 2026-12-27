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
    draw: { icon: '🎨', name: 'ارسم وخمّن', desc: 'واحد يرسم والتاني يخمّن' },
    tug: { icon: '🪢', name: 'شد الحبل', desc: 'دوس بأسرع ما عندك' },
    tanks: { icon: '💥', name: 'حرب الدبابات', desc: 'ظبّط الزاوية والقوة واقصف' },
    race: { icon: '🏎️', name: 'سباق العربيات', desc: 'اهرب من الزحمة ولم النجوم' },
    arena: { icon: '🔫', name: 'مبارزة أكشن', desc: 'اجري ونط واضرب' },
    ships: { icon: '🚢', name: 'حرب السفن', desc: 'غرّق أسطوله الأول' },
    mines: { icon: '💣', name: 'صيد الألغام', desc: 'اللي يلاقي ألغام أكتر يكسب' },
    mole: { icon: '🐹', name: 'اضرب الفار', desc: 'أسرع إيد تكسب' },
    chain: { icon: '🌈', name: 'سلسلة الألوان', desc: 'احفظ وزوّد لون' },
    dots: { icon: '🟩', name: 'النقط والمربعات', desc: 'اقفل مربعات أكتر' },
    rps: { icon: '✊✋✌️', name: 'حجر ورقة مقص', desc: 'اختيار سري والنتيجة للاتنين' },
    trivia: { icon: '🏆', name: 'سباق المعلومات', desc: '10 أسئلة، الأسرع بياخد نقط أكتر' },
    number: { icon: '🔢', name: 'خمّن الرقم', desc: 'رقم من 1 لـ 100، 3 جولات' },
    reaction: { icon: '⚡', name: 'اضغط بسرعة', desc: 'مين أسرع إصبع؟' },
    wyr: { icon: '🤔', name: 'هتختار إيه؟', desc: 'اختاروا وشوفوا هتتفقوا ولا لأ' },
    compat: { icon: '💞', name: 'اختبار التوافق', desc: '8 أسئلة وتعرفوا نسبتكم' },
    tod: { icon: '🔥', name: 'صراحة وتحدي', desc: 'أسئلة وتحديات ممتعة' }
  };
  const ORDER = ['arena', 'tanks', 'race', 'ships', 'mines', 'mole', 'chain', 'draw', 'tug', 'xo', 'c4', 'dots', 'memory', 'number', 'reaction', 'rps', 'trivia', 'wyr', 'compat', 'tod'];

  /** idle | pending (I invited) | invited (I was invited) | active */
  const G = { phase: 'idle', type: null, view: null, minimized: false, prevTurn: null, draft: '', goShown: 0, goKey: '', ui: null };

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

  /** countdown bar that stays correct when the game is redrawn in the middle of a turn */
  function timerBar(left, limit) {
    const bar = el('div', 'g-timer');
    const fill = el('i');
    fill.style.animationDuration = `${limit}ms`;
    fill.style.animationDelay = `-${Math.max(0, limit - left)}ms`;
    bar.append(fill);
    return bar;
  }

  const buzz = (pattern) => {
    if (navigator.vibrate) navigator.vibrate(pattern);
  };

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
    if (!v.over && !v.locked) body.append(timerBar(v.left, v.limit));
    const grid = el('div', 'mem-grid mem-16');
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
      b.disabled = v.over || v.turn !== v.you || v.st[i] !== 0 || v.locked;
      b.addEventListener('click', () => act({ t: 'flip', i }));
      grid.append(b);
    });
    body.append(grid, el('div', 'g-hint', `الماتشات: أنت ${v.wins[v.you]} - ${v.wins[1 - v.you]} ${partner()} • الزوج الصح بيديك دور كمان`));
    if (v.over) body.append(againButton());
    if (v.over) return resultLine(v, v.winner);
    if (v.locked) return 'مش زي بعض ❌';
    const combo = v.streak > 1 ? ` 🔥 ×${v.streak}` : '';
    return v.turn === v.you ? `دورك.. اقلب كارتين${combo}` : `دور ${partner()}${combo}`;
  };

  R.number = (v, body) => {
    body.append(scoreBar(v));
    const myTurn = v.roundWinner === null && v.turn === v.you;
    body.append(el('div', 'g-hint', `الجولة ${v.round} • أول واحد يكسب جولتين`));
    if (v.roundWinner === null) body.append(timerBar(v.left, v.limit));
    body.append(el('div', 'num-range', v.roundWinner !== null ? `الرقم كان ${v.secret} 🎯` : `الرقم بين ${v.lo} و ${v.hi}`));
    // the part of 1..100 that is still possible
    const track = el('div', 'num-track');
    const zone = el('i');
    zone.style.right = `${v.lo - 1}%`;
    zone.style.width = `${Math.max(1, v.hi - v.lo + 1)}%`;
    track.append(zone);
    body.append(track);

    const last = v.hist[v.hist.length - 1];
    if (last && v.roundWinner === null) {
      const heat = { hot: '🔥 سخن جداً', warm: '🌤️ قريب', cold: '❄️ بعيد' }[last.heat];
      body.append(el('div', `num-last ${last.heat}`, `${last.s === v.you ? 'أنت' : partner()}: ${last.n} — ${heat} ${last.h === 'up' ? '⬆️ أعلى' : '⬇️ أقل'}`));
    }

    // own keypad: no phone keyboard covering the game, no Arabic-digit problems
    if (myTurn) {
      const shown = el('div', 'num-input', G.draft || '؟');
      const keys = el('div', 'num-keys');
      const go = button('خمّن', 'g-btn primary', () => {
        const n = Number(G.draft);
        if (!G.draft || n < v.lo || n > v.hi) return;
        G.draft = '';
        go.disabled = true;
        act({ t: 'guess', n });
      });
      const paint = () => {
        const n = Number(G.draft);
        shown.textContent = G.draft || '؟';
        const bad = Boolean(G.draft) && (n < v.lo || n > v.hi);
        shown.classList.toggle('bad', bad);
        go.disabled = !G.draft || bad;
      };
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0'].forEach((k) => {
        keys.append(
          button(k, 'num-key', () => {
            if (k === '⌫') G.draft = G.draft.slice(0, -1);
            else if (Number(G.draft + k) >= 1 && Number(G.draft + k) <= 100) G.draft += k;
            paint();
          })
        );
      });
      keys.append(go);
      body.append(shown, keys);
      paint();
    } else {
      G.draft = '';
    }

    const hist = el('div', 'num-hist');
    v.hist
      .slice(-6)
      .reverse()
      .forEach((h) => {
        const who = h.s === v.you ? 'أنت' : partner();
        const hint = h.h === 'up' ? '⬆️' : h.h === 'down' ? '⬇️' : '🎯';
        hist.append(el('span', `num-chip ${h.h}`, `${who}: ${h.n} ${hint}`));
      });
    body.append(hist);
    if (v.over) {
      body.append(againButton());
      return resultLine(v, v.winner);
    }
    if (v.roundWinner !== null) return v.roundWinner === v.you ? '🎯 كسبت الجولة!' : `${partner()} كسب الجولة`;
    return myTurn ? 'دورك.. خمّن' : `دور ${partner()}`;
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
    const key = `${v.round}`;
    if (v.phase === 'wait') G.goKey = '';
    if (v.phase === 'go' && G.goKey !== key) {
      // start measuring when the green colour is really on this screen
      G.goKey = key;
      G.goShown = 0;
      requestAnimationFrame(() => {
        G.goShown = performance.now();
      });
      buzz(40);
    }
    const pressed = v.phase === 'go' && v.mine !== null;
    const pad = el('button', `react-pad ${pressed ? 'result' : v.phase}`);
    pad.type = 'button';
    const time = (ms) => (ms === null ? 'مضغطش' : `${ms}ms`);
    let label = '';
    let detail = '';
    if (v.phase === 'wait') label = 'استنى... 🔴';
    else if (v.phase === 'go') label = pressed ? `⏱️ ${v.mine}ms` : 'اضغط دلوقتي! 🟢';
    else if (v.phase === 'result' && v.res) {
      const { winner, falseStart, ms } = v.res;
      if (falseStart !== undefined && falseStart !== null) {
        label = falseStart === v.you ? 'ضغطت بدري! ❌' : `${partner()} ضغط بدري ❌`;
      } else {
        label = winner === 'none' ? 'ولا حد 😅' : winner === v.you ? 'أسرع! ⚡' : `${partner()} أسرع`;
        detail = `أنت: ${time(ms[v.you])}  •  ${partner()}: ${time(ms[1 - v.you])}`;
      }
    } else if (v.over) label = v.winner === 'draw' ? 'تعادل 🤝' : v.winner === v.you ? '🏆 فزت!' : `🏆 ${partner()} فاز`;
    pad.textContent = label;
    pad.disabled = v.phase === 'result' || v.over || pressed;
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (v.phase === 'wait') act({ t: 'press' });
      else act({ t: 'press', n: G.goShown ? Math.round(performance.now() - G.goShown) : 80 });
      pad.disabled = true;
      buzz(20);
    });
    body.append(pad);
    if (detail) body.append(el('div', 'num-range', detail));
    if (v.over && v.best[v.you] !== null) body.append(el('div', 'g-hint', `أحسن وقت ليك: ${v.best[v.you]}ms`));
    body.append(el('div', 'g-hint', `الجولة ${Math.min(v.round, v.total)} من ${v.total} • اضغط أول ما يتحول للأخضر، ولو ضغطت قبلها بتخسر الجولة`));
    if (v.over) body.append(againButton());
    if (v.over) return 'انتهت الجولات';
    if (v.phase === 'go') return pressed ? `مستنيين ${partner()}..` : v.partnerPressed ? `${partner()} ضغط!` : 'دلوقتي!';
    return v.phase === 'wait' ? 'جهز صباعك..' : 'نتيجة الجولة';
  };

  R.tug = (v, body) => {
    // built once per match: redrawing the button while tapping would swallow taps
    const key = `tug-${v.match}-${v.phase}`;
    if (!G.ui || G.ui.key !== key || !body.contains(G.ui.root)) {
      body.innerHTML = '';
      const root = el('div', 'tug');
      const score = el('div');
      const rope = el('div', 'tug-rope');
      const knot = el('span', 'tug-knot', '🪢');
      rope.append(el('span', 'tug-side me', 'أنت'), knot, el('span', 'tug-side them', partner()));
      const counts = el('div', 'num-range');
      root.append(score, rope, counts);
      const ui = { key, root, score, knot, counts, pending: 0, timer: null };
      if (v.phase !== 'over') {
        root.append(timerBar(v.left, v.phase === 'ready' ? 3000 : v.limit));
        const pad = el('button', `react-pad ${v.phase === 'go' ? 'go' : 'wait'}`, v.phase === 'go' ? 'دوس بسرعة! 💪' : 'جهّز صباعك...');
        pad.type = 'button';
        pad.disabled = v.phase !== 'go';
        pad.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          ui.pending++;
          buzz(8);
        });
        root.append(pad);
        if (v.phase === 'go') {
          // taps are sent in small batches so the server is not flooded
          ui.timer = setInterval(() => {
            if (!root.isConnected) return clearInterval(ui.timer);
            if (!ui.pending) return;
            act({ t: 'pull', n: Math.min(ui.pending, 8) });
            ui.pending = 0;
          }, 300);
        }
      } else {
        root.append(againButton());
      }
      root.append(el('div', 'g-hint', `اسحب العقدة ناحيتك: فرق ${v.goal} دوسة يكسّبك على طول`));
      stopUi();
      G.ui = ui;
      body.append(root);
    }
    const lead = v.taps[v.you] - v.taps[1 - v.you];
    G.ui.score.replaceChildren(scoreBar(v));
    // RTL: "me" is on the right side
    G.ui.knot.style.right = `${50 - Math.max(-1, Math.min(1, lead / v.goal)) * 42}%`;
    G.ui.counts.textContent = `${v.taps[v.you]}  ×  ${v.taps[1 - v.you]}`;
    if (v.over) return resultLine(v, v.winner);
    return v.phase === 'ready' ? 'استعد...' : lead > 0 ? 'أنت متقدم 💪' : lead < 0 ? `${partner()} متقدم!` : 'متعادلين';
  };
  R.tug.keep = true;

  R.dots = (v, body) => {
    body.append(scoreBar(v));
    const grid = el('div', 'dots-grid');
    const size = v.n * 2 + 1;
    const hCount = (v.n + 1) * v.n;
    const who = (s) => (s === v.you ? 'me' : 'them');
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (r % 2 === 0 && c % 2 === 0) {
          grid.append(el('span', 'dots-dot'));
        } else if (r % 2 === 1 && c % 2 === 1) {
          const owner = v.boxes[((r - 1) / 2) * v.n + (c - 1) / 2];
          grid.append(el('span', `dots-box ${owner === -1 ? '' : who(owner)}`, owner === -1 ? '' : owner === v.you ? '✓' : '✕'));
        } else {
          const horizontal = r % 2 === 0;
          const i = horizontal ? (r / 2) * v.n + (c - 1) / 2 : hCount + ((r - 1) / 2) * (v.n + 1) + c / 2;
          const owner = v.edges[i];
          const b = el('button', `dots-edge ${horizontal ? 'h' : 'v'} ${owner === -1 ? '' : who(owner)}${i === v.last ? ' last' : ''}`);
          b.type = 'button';
          b.setAttribute('aria-label', 'خط');
          b.disabled = v.over || v.turn !== v.you || owner !== -1;
          b.addEventListener('click', () => act({ t: 'line', i }));
          grid.append(b);
        }
      }
    }
    body.append(grid, el('div', 'g-hint', 'ارسم خط بين نقطتين.. اللي يقفل المربع ياخده ويلعب تاني'));
    if (v.over) body.append(againButton());
    return v.over ? resultLine(v, v.winner) : v.turn === v.you ? 'دورك.. ارسم خط' : `دور ${partner()}`;
  };

  /* ---- draw and guess ---- */
  function paintStroke(ui, stroke) {
    const { ctx } = ui;
    ctx.beginPath();
    const from = !stroke.start && ui.last ? ui.last : stroke.pts[0];
    ctx.moveTo(from[0], from[1]);
    stroke.pts.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.stroke();
    ui.last = stroke.pts[stroke.pts.length - 1];
  }

  function paintAll(ui, strokes) {
    ui.ctx.clearRect(0, 0, 1000, 1000);
    ui.last = null;
    strokes.forEach((s) => paintStroke(ui, s));
  }

  function makeCanvas(ui, drawer) {
    const canvas = el('canvas', `draw-canvas${drawer ? ' mine' : ''}`);
    canvas.width = 1000;
    canvas.height = 1000;
    const ctx = canvas.getContext('2d');
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    ui.ctx = ctx;
    if (!drawer) return canvas;

    let down = false;
    let buffer = [];
    let newStroke = false;
    const point = (e) => {
      const r = canvas.getBoundingClientRect();
      const clamp = (n) => Math.max(0, Math.min(999, Math.round(n)));
      return [clamp(((e.clientX - r.left) / r.width) * 1000), clamp(((e.clientY - r.top) / r.height) * 1000)];
    };
    ui.flush = () => {
      if (!buffer.length) return;
      // at most 60 points per message
      const step = Math.ceil(buffer.length / 59);
      const pts = buffer.filter((_, i) => i % step === 0 || i === buffer.length - 1);
      act({ t: 'ink', c: newStroke ? 1 : 0, p: pts.map((p) => `${p[0]},${p[1]};`).join('') });
      newStroke = false;
      buffer = [];
    };
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      ui.flush();
      down = true;
      newStroke = true;
      canvas.setPointerCapture(e.pointerId);
      const p = point(e);
      buffer.push(p);
      paintStroke(ui, { start: true, pts: [p] });
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!down) return;
      const p = point(e);
      if (ui.last && Math.hypot(p[0] - ui.last[0], p[1] - ui.last[1]) < 8) return;
      buffer.push(p);
      paintStroke(ui, { start: false, pts: [p] });
    });
    const up = () => {
      down = false;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    ui.timer = setInterval(() => {
      if (!canvas.isConnected) return clearInterval(ui.timer);
      ui.flush();
    }, 300);
    return canvas;
  }

  R.draw = (v, body) => {
    const key = `draw-${v.match}-${v.round}`;
    if (!G.ui || G.ui.key !== key || !body.contains(G.ui.root)) {
      body.innerHTML = '';
      stopUi();
      const ui = { key, root: el('div', 'draw'), top: el('div', 'draw-top'), bottom: el('div', 'draw-bottom'), timer: null, ctx: null, last: null };
      G.ui = ui;
      ui.root.append(ui.top, makeCanvas(ui, v.drawer), ui.bottom);
      paintAll(ui, v.strokes);
      body.append(ui.root);
    } else if (!v.drawer) {
      paintAll(G.ui, v.strokes);
    }
    const ui = G.ui;
    ui.top.replaceChildren(el('div', 'g-hint', `الجولة ${v.round} من ${v.total} • نقط الفريق: ${v.team}`));
    if (v.phase === 'draw') ui.top.append(timerBar(v.left, v.limit));
    if (v.drawer && v.phase === 'draw') ui.top.append(el('div', 'draw-word', `ارسم: ${v.word}`));
    ui.bottom.replaceChildren();

    if (v.phase === 'reveal' || v.over) {
      ui.bottom.append(el('div', `wyr-verdict ${v.solved ? 'same' : 'diff'}`, v.solved ? `صح! ${v.word} (+${v.gain})` : `الكلمة كانت: ${v.word}`));
      if (v.over) ui.bottom.append(againButton());
      return v.over ? `خلصنا! جمعتوا ${v.team} نقطة 🎉` : v.solved ? '🎉 إجابة صح' : 'معلش 😅';
    }
    if (v.drawer) {
      ui.bottom.append(
        button('🧽 امسح', 'g-btn', () => {
          paintAll(ui, []);
          act({ t: 'clear' });
        })
      );
      return v.tried.length ? `${partner()} بيجرب (${v.tried.length} غلط)` : `${partner()} بيخمّن..`;
    }
    const opts = el('div', 'cmp-opts draw-opts');
    v.options.forEach((text, i) => {
      // the emoji is left out so the picture still has to be recognised
      const b = button(text.slice(text.indexOf(' ') + 1), `cmp-opt${v.tried.includes(i) ? ' wrong' : ''}`, () => act({ t: 'guess', i }));
      b.disabled = v.tried.includes(i);
      opts.append(b);
    });
    ui.bottom.append(opts);
    return `خمّن الرسمة (${3 - v.tried.length} محاولات)`;
  };
  R.draw.keep = true;

  R.ships = (v, body) => {
    const cellsGrid = (cls) => {
      const grid = el('div', `sea ${cls}`);
      grid.style.gridTemplateColumns = `repeat(${v.size}, 1fr)`;
      return grid;
    };
    const mine = new Set(v.ships);
    const incoming = new Set(v.incoming);
    const own = cellsGrid('own');
    for (let i = 0; i < v.size * v.size; i++) {
      const hit = incoming.has(i);
      own.append(el('span', `sea-c${mine.has(i) ? ' ship' : ''}${hit ? (mine.has(i) ? ' hit' : ' miss') : ''}`, hit ? (mine.has(i) ? '💥' : '•') : ''));
    }
    if (!v.over) body.append(timerBar(v.left, v.limit));

    if (v.phase === 'place') {
      own.classList.add('big');
      body.append(el('div', 'g-hint', 'ده أسطولك.. لو مش عاجبك مكانه غيّره'), own);
      if (!v.ready) {
        const row = el('div', 'sea-actions');
        row.append(
          button('🔀 غيّر الأماكن', 'g-btn', () => act({ t: 'shuffle' })),
          button('✅ جاهز', 'g-btn primary', () => act({ t: 'ready' }))
        );
        body.append(row);
      }
      return v.ready ? `مستنيين ${partner()}..` : v.foeReady ? `${partner()} جاهز!` : 'جهّز أسطولك';
    }

    const myTurn = !v.over && v.turn === v.you;
    const fired = new Map(v.fired.map((f) => [f.i, f.hit]));
    const sunk = new Set(v.sunk);
    const reveal = new Set(v.reveal || []);
    const target = cellsGrid('foe');
    for (let i = 0; i < v.size * v.size; i++) {
      const done = fired.has(i);
      const b = el('button', 'sea-c');
      b.type = 'button';
      b.setAttribute('aria-label', 'اضرب');
      if (done) {
        b.classList.add(fired.get(i) ? (sunk.has(i) ? 'sunk' : 'hit') : 'miss');
        b.textContent = fired.get(i) ? (sunk.has(i) ? '🔥' : '💥') : '•';
      } else if (reveal.has(i)) b.classList.add('ship');
      b.disabled = !myTurn || done;
      b.addEventListener('click', () => act({ t: 'fire', i }));
      target.append(b);
    }
    const boards = el('div', 'sea-boards');
    const side = el('div', 'sea-side');
    side.append(el('div', 'g-hint', 'أسطولك'), own, el('div', 'g-hint', `فاضله: ${v.left_ships.map((n) => '🟦'.repeat(n)).join(' ') || '—'}`));
    boards.append(target, side);
    body.append(boards);
    if (v.over) body.append(againButton());
    if (v.over) return resultLine(v, v.winner);
    if (v.note) {
      const who = v.note.s === v.you ? 'أنت' : partner();
      if (v.note.sunk) return `🔥 ${who} غرّق سفينة!`;
      if (v.note.hit) return `💥 ${who} أصاب وبيضرب تاني`;
    }
    return myTurn ? 'دورك.. اضرب في البحر' : `دور ${partner()}`;
  };

  R.mines = (v, body) => {
    body.append(scoreBar(v));
    if (!v.over) body.append(timerBar(v.left, v.limit));
    const myTurn = !v.over && v.turn === v.you;
    const hidden = new Set(v.hidden || []);
    const grid = el('div', 'mine-grid');
    v.cells.forEach((c, i) => {
      const b = el('button', `mine-c${i === v.last ? ' last' : ''}`);
      b.type = 'button';
      b.setAttribute('aria-label', 'خانة');
      if (c === 'me' || c === 'them') {
        b.classList.add('flag', c);
        b.textContent = '🚩';
      } else if (c !== null) {
        b.classList.add('open', `n${Math.min(c, 4)}`);
        b.textContent = c ? String(c) : '';
      } else if (hidden.has(i)) b.textContent = '💣';
      b.disabled = !myTurn || c !== null;
      b.addEventListener('click', () => act({ t: 'open', i }));
      grid.append(b);
    });
    const need = Math.floor(v.total / 2) + 1;
    body.append(grid, el('div', 'g-hint', `لقيت لغم؟ نقطة ودور كمان • أول واحد يوصل ${need} يكسب`));
    if (v.over) body.append(againButton());
    return v.over ? resultLine(v, v.winner) : myTurn ? 'دورك.. دوّر على لغم 🔎' : `دور ${partner()}`;
  };

  R.mole = (v, body) => {
    const key = `mole-${v.match}-${v.phase}`;
    if (!G.ui || G.ui.key !== key || !body.contains(G.ui.root)) {
      body.innerHTML = '';
      stopUi();
      const ui = { key, root: el('div', 'tug'), score: el('div'), timer: null, done: new Set() };
      G.ui = ui;
      ui.root.append(ui.score);
      if (v.phase !== 'over') ui.root.append(timerBar(v.left, v.phase === 'ready' ? 3000 : v.limit));
      const grid = el('div', 'mole-grid');
      const holes = Array.from({ length: 9 }, () => {
        const b = el('button', 'mole-hole');
        b.type = 'button';
        b.setAttribute('aria-label', 'جحر');
        grid.append(b);
        return b;
      });
      ui.root.append(grid, el('div', 'g-hint', '🐹 = 1  •  🌟 = 3  •  💣 = ‎-3'));
      if (v.phase === 'over') ui.root.append(againButton());
      body.append(ui.root);

      if (v.phase === 'go') {
        // the moles run on this phone's own clock
        const start = performance.now() - (v.limit - v.left);
        let shown = -1;
        const face = { mole: '🐹', gold: '🌟', bomb: '💣' };
        const clear = () => holes.forEach((h) => {
          if (!h.dataset.hit) h.textContent = '';
          delete h.dataset.i;
        });
        holes.forEach((h) => {
          h.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            const i = Number(h.dataset.i);
            if (h.dataset.i === undefined || ui.done.has(i)) return;
            ui.done.add(i);
            const bomb = v.list[i].kind === 'bomb';
            h.textContent = bomb ? '💥' : '✨';
            h.dataset.hit = '1';
            setTimeout(() => {
              delete h.dataset.hit;
              if (h.textContent === '✨' || h.textContent === '💥') h.textContent = '';
            }, 220);
            buzz(bomb ? [60, 40, 60] : 15);
            S.tone(bomb ? 180 : 720, 0.07);
            act({ t: 'hit', i });
          });
        });
        ui.timer = setInterval(() => {
          if (!ui.root.isConnected) return clearInterval(ui.timer);
          const t = performance.now() - start;
          const i = Math.floor(t / v.step);
          const up = i < v.list.length && t - i * v.step < v.show;
          if (up && shown !== i) {
            shown = i;
            clear();
            const hole = holes[v.list[i].hole];
            hole.dataset.i = String(i);
            hole.textContent = face[v.list[i].kind];
          } else if (!up) clear();
        }, 50);
      }
    }
    G.ui.score.replaceChildren(scoreBar(v));
    if (v.over) return `${resultLine(v, v.winner)} (الماتشات ${v.wins[v.you]}-${v.wins[1 - v.you]})`;
    return v.phase === 'ready' ? 'استعد... 3 ثواني' : 'اضرب! 🔨';
  };
  R.mole.keep = true;

  R.chain = (v, body) => {
    const key = `chain-${v.turnNo}-${v.over}`;
    if (!G.ui || G.ui.key !== key || !body.contains(G.ui.root)) {
      body.innerHTML = '';
      stopUi();
      const ui = { key, root: el('div', 'tug'), top: el('div', 'draw-top'), info: el('div', 'num-range'), pads: [], timer: null, watching: false, taps: v.taps };
      G.ui = ui;
      const grid = el('div', 'chain-grid');
      for (let i = 0; i < 4; i++) {
        const b = el('button', `chain-pad c${i}`);
        b.type = 'button';
        b.setAttribute('aria-label', ['أحمر', 'أزرق', 'أصفر', 'أخضر'][i]);
        b.addEventListener('click', () => act({ t: 'tap', i }));
        ui.pads.push(b);
        grid.append(b);
      }
      ui.flash = (i) => {
        ui.pads[i].classList.add('lit');
        S.tone(300 + i * 130, 0.18);
        setTimeout(() => ui.pads[i].classList.remove('lit'), 320);
      };
      ui.root.append(ui.top, grid, ui.info);
      if (v.over) ui.root.append(againButton());
      else ui.top.append(timerBar(v.left, v.limit));
      body.append(ui.root);
      // play the chain to the player who has to repeat it
      if (!v.over && v.turn === v.you && v.length) {
        ui.watching = true;
        let n = 0;
        ui.timer = setInterval(() => {
          if (!ui.root.isConnected) return clearInterval(ui.timer);
          if (n < v.chain.length) return ui.flash(v.chain[n++]);
          clearInterval(ui.timer);
          ui.watching = false;
          ui.update(G.view);
        }, 600);
      }
      ui.update = (now) => {
        const myTurn = !now.over && now.turn === now.you;
        ui.pads.forEach((p) => (p.disabled = !myTurn || ui.watching));
        ui.info.textContent = now.over
          ? `وصلتوا لسلسلة طولها ${now.length}`
          : ui.watching
            ? 'ركّز واحفظ 👀'
            : !myTurn
              ? `${partner()} بيلعب.. (${now.pos}/${now.length})`
              : now.pos < now.length
                ? `كرر السلسلة ${now.pos}/${now.length}`
                : 'برافو! زوّد لون جديد ➕';
      };
    }
    const ui = G.ui;
    // show the other player's taps as they happen
    if (v.taps !== ui.taps && v.lastTap >= 0) ui.flash(v.lastTap);
    ui.taps = v.taps;
    ui.update(v);
    if (v.over) return resultLine(v, v.winner);
    return `${v.turn === v.you ? 'دورك' : `دور ${partner()}`} • الانتصارات ${v.scores[v.you]}-${v.scores[1 - v.you]}`;
  };
  R.chain.keep = true;

  /* ---- arena: a small side-view shooter ---- */
  const WORLD = { w: 800, h: 450, floor: 410 };
  const LEDGES = [
    { x: 100, y: 300, w: 180 },
    { x: 520, y: 300, w: 180 },
    { x: 310, y: 200, w: 180 }
  ];
  const HELD_KEYS = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'jump', KeyW: 'jump', Space: 'fire', KeyF: 'fire'
  };
  const typing = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  function onArenaKey(e) {
    const name = HELD_KEYS[e.code];
    const ui = G.ui;
    if (!name || G.type !== 'arena' || G.minimized || !ui || !ui.held || typing(e.target)) return;
    e.preventDefault();
    ui.held[name] = e.type === 'keydown';
  }
  document.addEventListener('keydown', onArenaKey);
  document.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
    if (!d || G.type !== 'race' || G.minimized || !G.ui || !G.ui.steer || typing(e.target)) return;
    e.preventDefault();
    G.ui.steer(d);
  });
  document.addEventListener('keyup', onArenaKey);

  function drawFighter(ctx, p, color, label, time) {
    const { x, y, f } = p;
    const step = p.walking ? Math.sin(time / 70) * 11 : 0;
    ctx.globalAlpha = p.hurtUntil > time && Math.floor(time / 80) % 2 ? 0.25 : 1;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y - 24); // legs
    ctx.lineTo(x - 9 + step, y - 3);
    ctx.moveTo(x, y - 24);
    ctx.lineTo(x + 9 - step, y - 3);
    ctx.moveTo(x, y - 24); // body
    ctx.lineTo(x, y - 46);
    ctx.moveTo(x, y - 40); // arm
    ctx.lineTo(x + 15 * f, y - 34);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y - 56, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 3 * f - 2, y - 59, 4, 4); // eye
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(f > 0 ? x + 13 : x - 31, y - 38, 18, 7); // gun
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y - 76);
    ctx.globalAlpha = 1;
  }

  let arenaSeq = 0;
  function startArena(ui, v, canvas) {
    const ctx = canvas.getContext('2d');
    const spawn = (s) => ({ x: s === 0 ? 90 : 710, y: WORLD.floor, vy: 0, f: s === 0 ? 1 : -1, walking: false, hurtUntil: 0 });
    const me = { ...spawn(v.you), move: 0 };
    const foe = spawn(1 - v.you);
    const target = { x: foe.x, y: foe.y, m: 0, at: 0 };
    const bullets = [];
    let nextShot = 0;
    let shotId = 0;
    let last = performance.now();
    const name = partner().slice(0, 10);

    // Only a few updates may be "on the road" at once. On a slow network we skip old positions
    // instead of queueing them, so the delay can't keep growing.
    const WINDOW = 4;
    let acked = arenaSeq;
    let sent = '';
    let lastSend = 0;
    let queued = []; // shots waiting for the next update
    const sentAt = new Map();

    const flush = (time) => {
      queued = queued.filter((q) => time - q.born < 1200);
      const state = `${Math.round(me.x)},${Math.round(me.y)},${me.f},${me.move}`;
      if (state === sent && !queued.length) return;
      if (time - lastSend < 60) return;
      if (arenaSeq - acked >= WINDOW && time - lastSend < 2500) return;
      const msg = { type: 'arena', n: ++arenaSeq, x: Math.round(me.x), y: Math.round(me.y), f: me.f, m: me.move };
      if (queued.length) msg.shots = queued.splice(0, 4).map((q) => q.shot);
      S.send(msg);
      sent = state;
      lastSend = time;
      sentAt.set(arenaSeq, time);
    };

    ui.remote = (d) => {
      const time = performance.now();
      if (d.ack !== undefined) {
        const t = sentAt.get(d.ack);
        if (t !== undefined) ui.ping = Math.round(time - t);
        sentAt.forEach((_, n) => n <= d.ack && sentAt.delete(n));
        acked = Math.max(acked, d.ack);
        return;
      }
      S.send({ type: 'arena', ack: d.n });
      target.x = d.x;
      target.y = d.y;
      target.m = d.m;
      target.at = time;
      foe.f = d.f;
      if (d.shots && G.view.phase === 'go') {
        d.shots.forEach((b) => bullets.push({ x: b.x, y: b.y, d: b.d, i: b.i, mine: false }));
        S.tone(240, 0.05);
      }
    };

    const frame = (time) => {
      if (G.ui !== ui || !canvas.isConnected) return;
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      const live = G.view.phase === 'go';

      // me
      const move = live ? (ui.held.right ? 1 : 0) - (ui.held.left ? 1 : 0) : 0;
      if (move) me.f = move;
      me.move = move;
      me.walking = Boolean(move);
      me.x = Math.max(20, Math.min(WORLD.w - 20, me.x + move * 270 * dt));
      const standing = (me.y >= WORLD.floor || LEDGES.some((l) => me.y === l.y && me.x > l.x - 8 && me.x < l.x + l.w + 8)) && me.vy >= 0;
      if (live && ui.held.jump && standing) me.vy = -660;
      else if (standing) me.vy = 0;
      if (!standing || me.vy < 0) {
        const before = me.y;
        me.vy += 1600 * dt;
        me.y += me.vy * dt;
        const ledge = me.vy > 0 && LEDGES.find((l) => before <= l.y && me.y >= l.y && me.x > l.x - 8 && me.x < l.x + l.w + 8);
        if (ledge) {
          me.y = ledge.y;
          me.vy = 0;
        }
        if (me.y > WORLD.floor) {
          me.y = WORLD.floor;
          me.vy = 0;
        }
      }
      if (live && ui.held.fire && time >= nextShot) {
        nextShot = time + 450;
        const shot = { i: ++shotId, x: Math.round(me.x + 30 * me.f), y: Math.round(me.y - 34), d: me.f };
        bullets.push({ x: shot.x, y: shot.y, d: shot.d, i: shot.i, mine: true });
        queued.push({ shot, born: time });
        S.tone(520, 0.05);
      }
      if (live) flush(time);

      // the other player, smoothed between updates
      const k = Math.min(1, dt * 16);
      // keep walking the way they were going until the next update arrives
      if (target.m && time - target.at < 350) target.x = Math.max(20, Math.min(WORLD.w - 20, target.x + target.m * 270 * dt));
      foe.walking = Math.abs(target.x - foe.x) > 3;
      foe.x += (target.x - foe.x) * k;
      foe.y += (target.y - foe.y) * k;

      // bullets
      for (let n = bullets.length - 1; n >= 0; n--) {
        const b = bullets[n];
        const from = b.x;
        b.x += b.d * 520 * dt;
        const who = b.mine ? foe : me;
        const hit = Math.min(from, b.x) <= who.x + 14 && Math.max(from, b.x) >= who.x - 14 && b.y >= who.y - 68 && b.y <= who.y;
        if (hit) {
          who.hurtUntil = time + 500;
          if (!b.mine && live) {
            act({ t: 'hurt', i: b.i });
            buzz(80);
          }
        }
        if (hit || b.x < -20 || b.x > WORLD.w + 20) bullets.splice(n, 1);
      }

      // draw
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, WORLD.w, WORLD.h);
      ctx.fillStyle = '#1e293b';
      [[60, 210], [200, 150], [590, 190], [700, 240]].forEach(([x, y]) => ctx.fillRect(x, y, 70, WORLD.floor - y));
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, WORLD.floor, WORLD.w, WORLD.h - WORLD.floor);
      LEDGES.forEach((l) => ctx.fillRect(l.x, l.y, l.w, 14));
      drawFighter(ctx, me, '#22c55e', 'أنت', time);
      drawFighter(ctx, foe, '#f59e0b', name, time);
      if (ui.ping !== undefined) {
        ctx.fillStyle = ui.ping < 250 ? '#86efac' : ui.ping < 700 ? '#fde68a' : '#fca5a5';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`📶 ${ui.ping}ms`, 12, 28);
      }
      bullets.forEach((b) => {
        ctx.fillStyle = b.mine ? '#bbf7d0' : '#fde68a';
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, 10, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      });
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  R.arena = (v, body) => {
    const key = `arena-${v.match}-${v.phase}`;
    if (!G.ui || G.ui.key !== key || !body.contains(G.ui.root)) {
      const held = G.ui && G.ui.held; // keep a button that is still pressed when the countdown ends
      body.innerHTML = '';
      stopUi();
      const ui = { key, root: el('div', 'arena'), hud: el('div', 'arena-hud'), timer: null, held: held || { left: false, right: false, jump: false, fire: false }, remote: null };
      G.ui = ui;
      ui.root.append(ui.hud);
      if (v.phase !== 'over') {
        ui.root.append(timerBar(v.left, v.phase === 'ready' ? 3000 : v.limit));
        const canvas = el('canvas', 'arena-canvas');
        canvas.width = WORLD.w;
        canvas.height = WORLD.h;
        const pad = el('div', 'arena-pad');
        const key_ = (label, name, title) => {
          const b = el('button', `arena-btn ${name}`, label);
          b.type = 'button';
          b.setAttribute('aria-label', title);
          const set = (on) => (e) => {
            e.preventDefault();
            ui.held[name] = on;
            b.classList.toggle('on', on);
          };
          b.addEventListener('pointerdown', set(true));
          ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => b.addEventListener(t, set(false)));
          b.addEventListener('contextmenu', (e) => e.preventDefault());
          b.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
          return b;
        };
        const walk = el('div', 'arena-keys');
        walk.append(key_('◀', 'left', 'شمال'), key_('▶', 'right', 'يمين'));
        const fight = el('div', 'arena-keys');
        fight.append(key_('⤒', 'jump', 'نط'), key_('🔫', 'fire', 'اضرب'));
        pad.append(walk, fight);
        ui.root.append(canvas, pad);
        const fine = window.matchMedia('(pointer: fine)').matches;
        ui.root.append(el('div', 'g-hint', fine ? 'الأسهم للحركة والنط • المسافة للضرب' : 'امشي ونط من الرصاص.. 5 إصابات وتخسر'));
        body.append(ui.root);
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        startArena(ui, v, canvas);
      } else {
        ui.root.append(againButton());
        body.append(ui.root);
      }
    }
    const hearts = (n) => '❤️'.repeat(Math.max(0, n)) + '🖤'.repeat(v.max - Math.max(0, n));
    G.ui.hud.replaceChildren(el('span', '', `أنت ${hearts(v.hp[v.you])}`), el('span', '', `${partner().slice(0, 10)} ${hearts(v.hp[1 - v.you])}`));
    if (v.over) return `${resultLine(v, v.winner)} (الماتشات ${v.wins[v.you]}-${v.wins[1 - v.you]})`;
    return v.phase === 'ready' ? 'استعد... 3 ثواني' : 'اضرب ونط من الرصاص! 🔥';
  };
  R.arena.keep = true;

  /* ---- tanks: artillery duel ---- */
  function drawTanks(ctx, ui, v, ground, ball, boom) {
    const sky = ctx.createLinearGradient(0, 0, 0, 450);
    sky.addColorStop(0, '#0f172a');
    sky.addColorStop(1, '#1e3a5f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 800, 450);
    ctx.fillStyle = '#4d7c0f';
    ctx.beginPath();
    ctx.moveTo(0, 450);
    ground.forEach((y, i) => ctx.lineTo(i * 10, y));
    ctx.lineTo(800, 450);
    ctx.fill();
    v.tanks.forEach((x, s) => {
      const y = ground[Math.round(x / 10)];
      const dir = s === 0 ? 1 : -1;
      const mine = s === v.you;
      const angle = ((mine ? ui.angle : 45) * Math.PI) / 180;
      ctx.fillStyle = mine ? '#22c55e' : '#f59e0b';
      ctx.strokeStyle = ctx.fillStyle;
      ctx.fillRect(x - 22, y - 16, 44, 16);
      ctx.beginPath();
      ctx.arc(x, y - 16, 12, Math.PI, 0);
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x, y - 20);
      ctx.lineTo(x + dir * Math.cos(angle) * 32, y - 20 - Math.sin(angle) * 32);
      ctx.stroke();
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(mine ? 'أنت' : partner().slice(0, 10), x, y - 62);
    });
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    // world x grows to the right, so the arrow is literal
    ctx.fillText(v.wind === 0 ? 'مفيش هوا' : `الهوا ${v.wind > 0 ? '→' : '←'} ${Math.abs(v.wind)}`, 400, 34);
    if (ball) {
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(ball[0], ball[1], 7, 0, Math.PI * 2);
      ctx.fill();
    }
    if (boom) {
      ctx.fillStyle = `rgba(251, 146, 60, ${1 - boom.k})`;
      ctx.beginPath();
      ctx.arc(boom.x, boom.y, 15 + boom.k * 45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  R.tanks = (v, body) => {
    const key = `tanks-${v.match}-${v.over}`;
    if (!G.ui || G.ui.key !== key || !body.contains(G.ui.root)) {
      const old = G.ui && G.type === 'tanks' && G.ui.match === v.match ? G.ui : null;
      body.innerHTML = '';
      stopUi();
      const ui = {
        key, match: v.match, root: el('div', 'tanks'), hud: el('div', 'arena-hud'), top: el('div', 'draw-top'), timer: null,
        angle: old ? old.angle : 45, power: old ? old.power : 60,
        shotId: old ? old.shotId : v.shot ? v.shot.id : 0, ground: old ? old.ground : v.ground, hp: old ? old.hp : v.hp, busy: false
      };
      G.ui = ui;
      const canvas = el('canvas', 'arena-canvas');
      canvas.width = 800;
      canvas.height = 450;
      ui.ctx = canvas.getContext('2d');
      const controls = el('div', 'tank-controls');
      const slider = (label, field, min, max) => {
        const row = el('label', 'tank-row');
        const value = el('b', '', String(ui[field]));
        const input = el('input');
        input.type = 'range';
        input.min = String(min);
        input.max = String(max);
        input.value = String(ui[field]);
        input.addEventListener('input', () => {
          ui[field] = Number(input.value);
          value.textContent = input.value;
          if (!ui.busy) drawTanks(ui.ctx, ui, G.view, ui.ground);
        });
        row.append(el('span', '', label), input, value);
        controls.append(row);
      };
      slider('الزاوية', 'angle', 10, 85);
      slider('القوة', 'power', 30, 100);
      ui.fire = button('💥 اضرب', 'g-btn primary', () => {
        ui.fire.disabled = true;
        act({ t: 'fire', i: ui.angle, n: ui.power });
      });
      ui.controls = controls;
      controls.append(ui.fire);
      ui.root.append(ui.hud, ui.top, canvas);
      ui.root.append(v.over ? againButton() : controls);
      body.append(ui.root);
    }
    const ui = G.ui;
    const settle = () => {
      const now = G.view;
      ui.busy = false;
      ui.ground = now.ground;
      ui.hp = now.hp;
      drawTanks(ui.ctx, ui, now, ui.ground);
      paint(now);
    };
    const paint = (now) => {
      ui.hud.replaceChildren(el('span', '', `أنت ❤️ ${ui.hp[now.you]}`), el('span', '', `${partner().slice(0, 10)} ❤️ ${ui.hp[1 - now.you]}`));
      ui.top.replaceChildren();
      if (!now.over && !ui.busy) ui.top.append(timerBar(now.left, now.limit));
      const can = !now.over && now.turn === now.you && !ui.busy;
      ui.controls.classList.toggle('off', !can);
      ui.fire.disabled = !can;
    };
    if (v.shot && v.shot.id !== ui.shotId) {
      // play the shell's flight, then show the damage
      ui.shotId = v.shot.id;
      ui.busy = true;
      const { path, id } = v.shot;
      const started = performance.now();
      S.tone(160, 0.2);
      const frame = (time) => {
        if (G.ui !== ui || ui.shotId !== id) return;
        const t = Math.max(0, time - started);
        const i = Math.floor(t / 30);
        if (i < path.length) drawTanks(ui.ctx, ui, v, ui.ground, path[i]);
        else {
          const k = (t - path.length * 30) / 400;
          if (k >= 1) return settle();
          const end = path[path.length - 1];
          drawTanks(ui.ctx, ui, v, ui.ground, null, { x: end[0], y: end[1], k: Math.max(0, k) });
        }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      paint(v);
    } else if (!ui.busy) {
      settle();
    }
    if (v.over) return resultLine(v, v.winner);
    return v.turn === v.you ? 'دورك.. ظبّط واضرب' : `دور ${partner()}`;
  };
  R.tanks.keep = true;

  /* ---- road race: same traffic for both, each drives on their own screen ---- */
  R.race = (v, body) => {
    const key = `race-${v.match}-${v.phase}`;
    if (!G.ui || G.ui.key !== key || !body.contains(G.ui.root)) {
      body.innerHTML = '';
      stopUi();
      const ui = { key, root: el('div', 'tanks'), hud: el('div', 'arena-hud'), timer: null, lane: 1, held: null };
      G.ui = ui;
      ui.root.append(ui.hud);
      if (v.phase !== 'over') {
        ui.root.append(timerBar(v.left, v.phase === 'ready' ? 3000 : v.limit));
        const canvas = el('canvas', 'race-canvas');
        canvas.width = 300;
        canvas.height = 420;
        const pad = el('div', 'arena-pad');
        const steer = (d) => {
          ui.lane = Math.max(0, Math.min(2, ui.lane + d));
        };
        [['◀', -1, 'شمال'], ['▶', 1, 'يمين']].forEach(([label, d, title]) => {
          const b = el('button', 'arena-btn wide', label);
          b.type = 'button';
          b.setAttribute('aria-label', title);
          b.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            steer(d);
          });
          pad.append(b);
        });
        ui.steer = steer;
        canvas.addEventListener('pointerdown', (e) => {
          const r = canvas.getBoundingClientRect();
          steer(e.clientX < r.left + r.width / 2 ? -1 : 1);
        });
        ui.root.append(canvas, pad);
        body.append(ui.root);
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();

        const ctx = canvas.getContext('2d');
        const start = performance.now() - (v.limit - v.left);
        const done = new Set();
        let x = 150;
        let flash = 0;
        const lanes = [60, 150, 240];
        const frame = (time) => {
          if (G.ui !== ui || !canvas.isConnected) return;
          const now = G.view;
          const t = now.phase === 'go' ? time - start : 0;
          const alive = now.lives[now.you] > 0;
          x += (lanes[ui.lane] - x) * 0.3;
          ctx.fillStyle = time < flash ? '#7f1d1d' : '#334155';
          ctx.fillRect(0, 0, 300, 420);
          ctx.fillStyle = '#94a3b8';
          const scroll = (t * 0.3) % 60;
          [105, 195].forEach((lx) => {
            for (let y = -60; y < 420; y += 60) ctx.fillRect(lx - 2, y + scroll, 4, 30);
          });
          ctx.font = '46px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (now.phase === 'go') {
            now.items.forEach(([at, lane, coin], i) => {
              // things fall faster as the race goes on
              const fall = 2000 - 1000 * Math.min(1, at / now.limit);
              const k = (t - at) / fall;
              if (k < -0.02 || k > 1.3 || done.has(i)) return;
              const y = -30 + k * 390;
              if (alive && y > 325 && y < 395 && lane === ui.lane) {
                done.add(i);
                act({ t: coin ? 'coin' : 'crash', i });
                if (coin) S.tone(880, 0.07);
                else {
                  flash = time + 250;
                  S.tone(130, 0.2);
                  buzz(120);
                }
                return;
              }
              ctx.fillText(coin ? '⭐' : '🚚', lanes[lane], y);
            });
          }
          // my car (drawn, so it always points up the road)
          ctx.fillStyle = alive ? '#22c55e' : '#64748b';
          ctx.fillRect(x - 20, 336, 40, 62);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(x - 15, 346, 30, 16);
          [[-25, 340], [19, 340], [-25, 378], [19, 378]].forEach(([dx, y]) => ctx.fillRect(x + dx, y, 6, 16));
          if (!alive) {
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 22px sans-serif';
            ctx.fillText('عربيتك اتكسرت 💥', 150, 200);
          }
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      } else {
        ui.root.append(againButton());
        body.append(ui.root);
      }
    }
    const line = (s, name) => el('span', '', `${name} ${'❤️'.repeat(v.lives[s])}${'🖤'.repeat(3 - v.lives[s])} ⭐${v.coins[s]}`);
    G.ui.hud.replaceChildren(line(v.you, 'أنت'), line(1 - v.you, partner().slice(0, 10)));
    if (v.over) return `${resultLine(v, v.winner)} (الماتشات ${v.wins[v.you]}-${v.wins[1 - v.you]})`;
    return v.phase === 'ready' ? 'استعد... 3 ثواني' : 'اهرب من العربيات ولم النجوم! 🏁';
  };
  R.race.keep = true;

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

  function stopUi() {
    if (G.ui) clearInterval(G.ui.timer);
    G.ui = null;
  }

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
    const exitBtn = button('إنهاء اللعبة', 'gs-btn exit', () => {
      if (exitBtn.classList.contains('confirm')) {
        clearTimeout(exitTimer);
        S.send({ type: 'game_exit' });
        return;
      }
      exitBtn.classList.add('confirm');
      exitBtn.textContent = 'متأكد؟';
      exitTimer = setTimeout(() => {
        exitBtn.classList.remove('confirm');
        exitBtn.textContent = 'إنهاء اللعبة';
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
    if (!R[G.type].keep) body.innerHTML = '';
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
    stopUi();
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
    G.goKey = '';
    stopUi();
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

  // only the new line of a drawing is sent, no need to redraw the whole game
  S.on('game_patch', (d) => {
    if (G.phase !== 'active' || d.game !== 'draw' || !G.ui || !G.view || d.patch.round !== G.view.round) return;
    G.view.strokes.push(d.patch.stroke);
    paintStroke(G.ui, d.patch.stroke);
  });

  S.on('arena', (d) => {
    if (G.phase === 'active' && G.type === 'arena' && G.ui && G.ui.remote) G.ui.remote(d);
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

  ['matched', 'partner_left', 'chat_ended', 'reported', 'searching', 'socket_closed'].forEach((t) => S.on(t, hardReset));
})();
