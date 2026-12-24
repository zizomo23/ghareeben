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
    memory: { icon: '🧠', name: 'الذاكرة', desc: '8 أزواج، مين يجمع أكتر؟' },
    rps: { icon: '✊✋✌️', name: 'حجر ورقة مقص', desc: 'اختيار سري والنتيجة للاتنين' },
    trivia: { icon: '🏆', name: 'سباق المعلومات', desc: '10 أسئلة، الأسرع بياخد نقط أكتر' },
    number: { icon: '🔢', name: 'خمّن الرقم', desc: 'ساخن ولا بارد؟ من 1 لـ 100' },
    dots: { icon: '🟩', name: 'قفّل المربعات', desc: 'ارسم خط واكسب المربع' },
    ships: { icon: '🚢', name: 'حرب السفن', desc: 'خبّي سفنك واضرب سفنه' },
    reaction: { icon: '⚡', name: 'اضغط بسرعة', desc: 'مين أسرع إصبع؟' },
    wyr: { icon: '🤔', name: 'هتختار إيه؟', desc: 'اختاروا وشوفوا هتتفقوا ولا لأ' },
    compat: { icon: '💞', name: 'اختبار التوافق', desc: '8 أسئلة وتعرفوا نسبتكم' },
    tod: { icon: '🔥', name: 'صراحة وتحدي', desc: 'أسئلة وتحديات ممتعة' }
  };
  META.war = { icon: '⚔️', name: 'حرب الجيوش', desc: 'خطط واخدع ووقّع القائد' };
  const ORDER = ['war', 'xo', 'c4', 'memory', 'rps', 'trivia', 'number', 'dots', 'ships', 'reaction', 'wyr', 'compat', 'tod'];

  /** idle | pending (I invited) | invited (I was invited) | active */
  const G = { phase: 'idle', type: null, view: null, minimized: false, prevTurn: null, draft: null, seen: [], goRound: 0, goAt: 0, pick: null, spin: 0, seq: 0 };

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

  /** Two player chips; the one whose turn it is lights up. */
  function duelBar(v, points, turn) {
    const bar = el('div', 'duel-bar');
    [v.you, 1 - v.you].forEach((slot) => {
      const chip = el('div', `duel-p ${slot === v.you ? 'me' : 'them'}${turn === slot ? ' turn' : ''}`);
      chip.append(el('span', 'duel-name', slot === v.you ? 'أنت' : partner()), el('b', '', String(points[slot])));
      bar.append(chip);
    });
    return bar;
  }

  /** Rounds won so far (only shown after the first finished round). */
  function matchLine(v, body) {
    if (v.scores[0] || v.scores[1]) body.append(el('div', 'g-hint', `الجولات: أنت ${v.scores[v.you]} - ${v.scores[1 - v.you]} ${partner()}`));
  }

  R.memory = (v, body) => {
    body.append(duelBar(v, v.pairs, v.over ? -1 : v.turn));
    const locked = v.st.filter((s) => s === 1).length >= 2;
    const grid = el('div', 'mem-grid');
    v.cards.forEach((face, i) => {
      const b = el('button', 'mem-card', v.st[i] === 0 ? '؟' : face);
      b.type = 'button';
      b.setAttribute('aria-label', v.st[i] === 0 ? `كارت ${i + 1}` : face);
      if (v.st[i] !== 0) {
        b.classList.add('up');
        if (!G.seen[i]) b.classList.add('flip'); // animate only the card that was just opened
        if (v.st[i] === 2) b.classList.add(v.owner[i] === v.you ? 'mine' : 'theirs');
        else if (locked) b.classList.add('miss');
      }
      b.disabled = v.over || v.turn !== v.you || v.st[i] !== 0 || locked;
      b.addEventListener('click', () => act({ t: 'flip', i }));
      grid.append(b);
    });
    G.seen = v.st.map((s) => s !== 0);
    body.append(grid);
    if (v.over) {
      matchLine(v, body);
      body.append(againButton());
      return resultLine(v, v.winner);
    }
    let note = `فاضل ${v.st.filter((s) => s !== 2).length / 2} أزواج • الزوج الصح بيديك دور كمان`;
    if (v.note) {
      const who = v.note.by === v.you ? 'أنت' : partner();
      note = v.note.ok ? `✨ ${who}: زوج صح! ودور كمان` : '❌ مش زوج.. احفظ أماكنهم';
    }
    body.append(el('div', 'g-hint', note));
    return v.turn === v.you ? 'دورك.. اقلب كارتين' : `دور ${partner()}`;
  };

  const HEAT = { hot: '🔥 قريب جداً', warm: '♨️ دافي', cold: '❄️ بعيد' };

  R.number = (v, body) => {
    body.append(duelBar(v, v.scores, v.over ? -1 : v.turn));

    const track = el('div', 'num-track');
    const zone = el('i');
    zone.style.right = `${v.lo - 1}%`;
    zone.style.width = `${v.hi - v.lo + 1}%`;
    track.append(zone);
    body.append(el('div', 'num-range', v.over ? `الرقم كان ${v.secret} 🎯` : `الرقم بين ${v.lo} و ${v.hi}`), track);

    const last = v.hist[v.hist.length - 1];
    if (last && !v.over) {
      const who = last.s === v.you ? 'أنت' : partner();
      body.append(el('div', `num-last ${last.heat}`, `${who}: ${last.n} • ${last.h === 'up' ? 'الرقم أكبر ⬆️' : 'الرقم أصغر ⬇️'} • ${HEAT[last.heat]}`));
    }

    if (!v.over) {
      // slider + steppers: no keyboard popping up over the game on phones
      const mine = v.turn === v.you;
      if (G.draft === null || G.draft < v.lo || G.draft > v.hi) G.draft = Math.floor((v.lo + v.hi) / 2);
      const range = el('input', 'num-slider');
      range.type = 'range';
      range.min = String(v.lo);
      range.max = String(v.hi);
      range.value = String(G.draft);
      range.disabled = !mine;
      range.setAttribute('aria-label', 'اختار رقم');
      const go = button('', 'g-btn primary num-go', () => act({ t: 'guess', n: G.draft }));
      go.disabled = !mine;
      const set = (n) => {
        G.draft = Math.min(v.hi, Math.max(v.lo, n));
        range.value = String(G.draft);
        go.textContent = mine ? `خمّن ${G.draft}` : 'استنى دورك';
      };
      range.addEventListener('input', () => set(Number(range.value)));
      const minus = button('−', 'g-btn num-step', () => set(G.draft - 1));
      const plus = button('+', 'g-btn num-step', () => set(G.draft + 1));
      minus.disabled = plus.disabled = !mine;
      set(G.draft);
      const row = el('div', 'num-row');
      row.append(minus, go, plus);
      body.append(range, row);
    }

    const hist = el('div', 'num-hist');
    v.hist
      .slice(0, v.over ? undefined : -1)
      .slice(-4)
      .reverse()
      .forEach((h) => {
        const who = h.s === v.you ? 'أنت' : partner();
        const hint = h.h === 'up' ? '⬆️' : h.h === 'down' ? '⬇️' : '🎯';
        hist.append(el('span', `num-chip ${h.h}`, `${who}: ${h.n} ${hint}`));
      });
    body.append(hist);
    if (v.over) body.append(againButton('🔁 رقم جديد'));
    return v.over ? resultLine(v, v.winner) : v.turn === v.you ? 'دورك.. خمّن' : `دور ${partner()}`;
  };

  R.dots = (v, body) => {
    const count = (slot) => v.boxes.filter((b) => b === slot).length;
    body.append(duelBar(v, [count(0), count(1)], v.over ? -1 : v.turn));
    const n = v.size;
    const board = el('div', 'dots-grid');
    const who = (slot) => (slot === v.you ? 'me' : 'them');
    for (let y = 0; y <= n * 2; y++) {
      for (let x = 0; x <= n * 2; x++) {
        const r = y >> 1;
        const c = x >> 1;
        if (y % 2 === 0 && x % 2 === 0) {
          board.append(el('span', 'dots-dot'));
        } else if (y % 2 === 1 && x % 2 === 1) {
          const owner = v.boxes[r * n + c];
          board.append(el('span', `dots-box${owner === -1 ? '' : ` ${who(owner)}`}`, owner === -1 ? '' : owner === v.you ? '✓' : '★'));
        } else {
          const flat = y % 2 === 0;
          const i = flat ? r * n + c : n * (n + 1) + r * (n + 1) + c;
          const owner = v.edges[i];
          const b = el('button', `dots-line ${flat ? 'h' : 'v'}${owner === -1 ? '' : ` ${who(owner)}`}${i === v.last ? ' last' : ''}`);
          b.type = 'button';
          b.setAttribute('aria-label', `خط ${i + 1}`);
          b.disabled = v.over || v.turn !== v.you || owner !== -1;
          b.addEventListener('click', () => act({ t: 'line', i }));
          board.append(b);
        }
      }
    }
    body.append(board);
    if (v.over) {
      matchLine(v, body);
      body.append(againButton());
      return resultLine(v, v.winner);
    }
    body.append(el('div', 'g-hint', 'اللي يقفّل مربع ياخده ويلعب تاني'));
    return v.turn === v.you ? 'دورك' : `دور ${partner()}`;
  };

  R.ships = (v, body) => {
    const icons = { hit: '💥', miss: '•', ship: '🚢', '': '' };
    const sea = (cells, cls, onFire) => {
      const grid = el('div', `sea ${cls}`);
      grid.style.gridTemplateColumns = `repeat(${v.size}, 1fr)`;
      cells.forEach((state, i) => {
        const b = el(onFire ? 'button' : 'span', `sea-c ${state}`, icons[state]);
        if (onFire) {
          b.type = 'button';
          b.setAttribute('aria-label', `خانة ${i + 1}`);
          b.disabled = v.over || v.turn !== v.you || state !== '';
          b.addEventListener('click', () => onFire(i));
        }
        grid.append(b);
      });
      return grid;
    };

    if (!(v.ready[0] && v.ready[1])) {
      body.append(el('div', 'g-hint', 'دي أماكن سفنك (الخصم مش شايفها)'), sea(v.own, 'big'));
      const row = el('div', 'tod-row');
      const mine = v.ready[v.you];
      const mix = button('🔀 غيّر الأماكن', 'g-btn', () => act({ t: 'shuffle' }));
      const ok = button(mine ? '✔ جاهز' : 'أنا جاهز', 'g-btn primary', () => act({ t: 'ready' }));
      mix.disabled = ok.disabled = mine;
      row.append(mix, ok);
      body.append(row);
      return mine ? `مستنيين ${partner()}..` : v.ready[1 - v.you] ? `${partner()} جاهز! دورك` : 'رتّب سفنك';
    }

    const wrap = el('div', 'sea-wrap');
    const main = el('div', 'sea-col');
    main.append(el('span', 'sea-label', v.over ? 'بحر الخصم' : `اضرب هنا • فاضله ${v.left} سفن`), sea(v.enemy, 'big', (i) => act({ t: 'fire', i })));
    const side = el('div', 'sea-col');
    side.append(el('span', 'sea-label', 'سفنك'), sea(v.own, 'small'));
    wrap.append(main, side);
    body.append(wrap);
    if (v.note) {
      const who = v.note.by === v.you ? 'أنت' : partner();
      body.append(el('div', 'g-hint', v.note.sunk ? `💥 ${who}: سفينة غرقت!` : v.note.hit ? `🎯 ${who}: إصابة! ضربة كمان` : `🌊 ${who}: في المية`));
    }
    if (v.over) {
      matchLine(v, body);
      body.append(againButton());
      return resultLine(v, v.winner);
    }
    return v.turn === v.you ? 'دورك.. اضرب' : `دور ${partner()}`;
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
    body.append(duelBar(v, v.pts, -1));

    const dots = el('div', 'react-rounds');
    for (let i = 0; i < v.total; i++) {
      const w = v.hist[i];
      const cls = w === undefined ? (i === v.round - 1 && !v.over ? 'now' : '') : w === null ? 'none' : w === v.you ? 'me' : 'them';
      dots.append(el('i', cls));
    }
    body.append(dots);

    if (v.phase === 'ready') {
      const mine = v.ready[v.you];
      body.append(el('div', 'g-hint', `${v.total} جولات • استنى اللون الأخضر واضغط بأسرع ما عندك. لو ضغطت والشاشة حمرا تخسر الجولة`));
      const ok = button(mine ? '✔ جاهز' : 'أنا جاهز ⚡', 'g-btn primary react-ready', () => act({ t: 'ready' }));
      ok.disabled = mine;
      body.append(ok);
      return mine ? `مستنيين ${partner()}..` : v.ready[1 - v.you] ? `${partner()} جاهز! دورك` : 'جاهز؟';
    }

    if (v.phase === 'go' && G.goRound !== v.round) {
      G.goRound = v.round;
      G.goAt = performance.now();
    }

    let label = '';
    let look = v.phase;
    if (v.phase === 'wait') label = 'استنى... ✋';
    else if (v.phase === 'go') {
      label = v.pressed ? `مستنيين ${partner()}..` : 'اضغط! ⚡';
      if (v.pressed) look = 'result';
    } else if (v.phase === 'result') {
      const r = v.res;
      if (r.falseStart !== null) label = r.falseStart === v.you ? 'ضغطت بدري! ❌' : `${partner()} ضغط بدري 😅`;
      else label = r.winner === v.you ? 'كسبت الجولة ⚡' : r.winner === null ? 'محدش خدها 🤷' : `${partner()} أسرع`;
    } else label = resultLine(v, v.winner);

    const pad = el('button', `react-pad ${look}`, label);
    pad.type = 'button';
    pad.disabled = v.phase === 'result' || v.phase === 'over' || v.pressed;
    const press = (e) => {
      e.preventDefault();
      const a = { t: 'press', i: v.round };
      if (v.phase === 'go') a.n = Math.round(performance.now() - G.goAt);
      act(a);
    };
    pad.addEventListener('pointerdown', press);
    pad.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) press(e);
    });
    body.append(pad);

    if (v.phase === 'result' && v.res.falseStart === null) {
      const time = (slot) => (v.res.times[slot] === null ? '—' : `${v.res.times[slot]}ms`);
      body.append(el('div', 'g-hint', `أنت: ${time(v.you)}  •  ${partner()}: ${time(1 - v.you)}`));
    }
    if (v.over) {
      matchLine(v, body);
      body.append(againButton());
      return 'انتهت الجولات';
    }
    return `الجولة ${v.round} من ${v.total}`;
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

  const WAR = { L: ['👑', 'القائد'], I: ['🛡️', 'مشاة'], A: ['🏹', 'رماة'], C: ['🐎', 'فرسان'] };
  const LAND = { M: '⛰️', F: '🌲', T: '🗼', '~': '', '=': '', '.': '' };

  R.war = (v, body) => {
    const started = v.ready[0] && v.ready[1];
    const flip = (i) => (v.you === 0 ? i : 48 - i); // my army is always at the bottom
    const home = (i) => flip(i) >= 35;
    const at = (i) => v.units.find((u) => u.at === i);
    const sel = at(G.pick);
    if (!sel || sel.s !== v.you) G.pick = null;
    const chosen = at(G.pick);

    const count = (s) => v.units.filter((u) => u.s === s).length;
    if (started) body.append(el('div', 'war-info', v.over ? 'انتهت المعركة' : `${v.turn === v.you ? 'أوامرك' : 'أوامر الخصم'}: ${'⚔️'.repeat(v.ap)} • فاضل ${v.left} دور • جيشك ${count(v.you)}`));

    const board = el('div', 'war-board');
    board.style.setProperty('--spin', `${G.spin}deg`);
    const fresh = v.last && G.seq !== v.last.seq;
    for (let d = 0; d < 49; d++) {
      const i = flip(d);
      const u = at(i);
      const land = v.map[i];
      const cell = el('button', `war-c t${'.MFT~='.indexOf(land)}`);
      cell.type = 'button';
      if (LAND[land]) cell.append(el('span', 'war-land', LAND[land]));
      const target = started ? chosen && chosen.to.includes(i) : chosen && home(i) && i !== G.pick;
      if (target) cell.classList.add(u && started ? 'hit' : 'go');
      if (i === G.pick) cell.classList.add('sel');
      if (v.last && v.last.to === i && v.last.fight && fresh) cell.classList.add('clash');
      if (u) {
        const unit = el('span', `war-u ${u.s === v.you ? 'me' : 'them'}`);
        unit.append(el('b', '', u.k ? WAR[u.k][0] : '❔'));
        if (u.s === v.you && u.seen) unit.append(el('small', '', '👁'));
        if (fresh && v.last.to === i && !v.last.fight) {
          const from = flip(v.last.from);
          unit.style.setProperty('--dx', `${((from % 7) - (d % 7)) * 100}%`);
          unit.style.setProperty('--dy', `${(Math.floor(from / 7) - Math.floor(d / 7)) * 100}%`);
          unit.classList.add('walk');
        }
        cell.append(unit);
      }
      cell.setAttribute('aria-label', `خانة ${d + 1}${u ? ` ${u.k ? WAR[u.k][1] : 'قطعة مجهولة'}` : ''}`);
      cell.addEventListener('click', () => {
        if (chosen && target) {
          G.pick = null;
          act({ t: started ? 'mv' : 'swap', i: chosen.at, n: i });
          return;
        }
        G.pick = u && u.s === v.you && i !== G.pick && (!started || u.to.length) ? i : null;
        renderGame();
      });
      board.append(cell);
    }
    if (v.last) G.seq = v.last.seq;
    const scene = el('div', 'war-scene');
    scene.append(board);
    body.append(scene);

    const bar = el('div', 'tod-row');
    const turnBoard = (deg) => () => {
      G.spin += deg;
      renderGame();
    };
    bar.append(button('⟲', 'g-btn', turnBoard(-45)), button('⟳', 'g-btn', turnBoard(45)));
    let status;
    if (!started) {
      const mine = v.ready[v.you];
      const mix = button('🔀 خلط', 'g-btn', () => act({ t: 'shuffle' }));
      const ok = button(mine ? '✔ جاهز' : 'ابدأ المعركة', 'g-btn primary', () => act({ t: 'ready' }));
      mix.disabled = ok.disabled = mine;
      bar.append(mix, ok);
      status = mine ? `مستنيين ${partner()}..` : 'رتّب جيشك';
    } else if (v.over) {
      bar.append(againButton());
      status = resultLine(v, v.winner);
    } else {
      const end = button('إنهاء الدور', 'g-btn', () => act({ t: 'end' }));
      end.disabled = v.turn !== v.you;
      bar.append(end);
      status = v.turn === v.you ? 'دورك' : `دور ${partner()}`;
    }
    body.append(bar);
    v.log
      .slice()
      .reverse()
      .forEach((l) => {
        const who = l.by === v.you ? 'أنت' : partner();
        const end = l.lost === null ? (l.shot ? 'صدّ السهام' : 'تعادل') : l.lost === v.you ? 'خسرت قطعة' : 'كسبت قطعة';
        body.append(el('div', 'g-hint', `${who}: ${WAR[l.a][0]} ${l.x} ضد ${WAR[l.d][0]} ${l.y} ← ${end}`));
      });
    body.append(el('div', 'g-hint war-help', 'دوس على قطعتك وبعدين على الهدف • 🛡️ تغلب 🐎 • 🐎 تغلب 🏹 • 🏹 تغلب 🛡️ (+2) • كل صاحب جنبك +1 (لحد 2) • ⛰️ +1 • 🌲 بتخبّيك • 🗼 أمر زيادة • وقّع 👑 تكسب'));
    return status;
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
    const exitBtn = button('✕ قفل اللعبة', 'gs-btn exit', () => {
      if (exitBtn.classList.contains('confirm')) {
        clearTimeout(exitTimer);
        S.send({ type: 'game_exit' });
        return;
      }
      exitBtn.classList.add('confirm');
      exitBtn.textContent = 'تقفلها؟ ✔';
      exitTimer = setTimeout(() => {
        exitBtn.classList.remove('confirm');
        exitBtn.textContent = '✕ قفل اللعبة';
      }, 2500);
    });
    head.append(title, status, minBtn, exitBtn);
    const body = el('div', 'gs-body');
    body.id = 'gs-body';
    stage.append(head, body);
  }

  function applyMinimized() {
    stage.classList.toggle('min', G.minimized);
    stage.classList.toggle('full', G.type === 'war' && !G.minimized);
    const m = $('gs-min');
    if (m) m.textContent = G.type === 'war' ? (G.minimized ? '⚔️ ارجع' : '💬 الشات') : G.minimized ? '▴' : '▾';
    if (m && G.minimized) m.classList.remove('news');
    toggleBtn.classList.toggle('active', G.phase === 'active' && !G.minimized);
  }

  function renderGame() {
    if (G.phase !== 'active' || !G.view || !R[G.type]) return;
    if (!$('gs-body')) buildStageShell();
    const body = $('gs-body');
    const scrollPos = stage.scrollTop;
    body.innerHTML = '';
    const status = R[G.type](G.view, body);
    const st = $('gs-status');
    if (st) st.textContent = status || '';
    stage.classList.remove('hidden');
    applyMinimized();
    stage.scrollTop = scrollPos;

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
    G.draft = null;
    G.seen = [];
    G.goRound = 0;
    G.pick = null;
    G.spin = 0;
    G.seq = 0;
    stage.classList.add('hidden');
    stage.classList.remove('min', 'full');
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
    G.draft = null;
    G.seen = [];
    G.goRound = 0;
    G.pick = null;
    G.spin = 0;
    G.seq = 0;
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

  // a chat message arrived while the battle covers the chat
  S.on('message', () => {
    const m = $('gs-min');
    if (m && G.type === 'war' && !G.minimized) m.classList.add('news');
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
