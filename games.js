'use strict';

/**
 * Server-authoritative game engines for two players.
 * slot 0 = the player who sent the invite, slot 1 = the one who accepted. slot -1 = the server (timers).
 * Each engine has: init(g), act(g, slot, action, now), view(g, slot, now).
 * Engines may push timers into g.delays as { ms, a } (the server runs them later as server actions).
 */

const rand = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[rand(arr.length)];
const other = (s) => 1 - s;
const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/* ------------------------------------------------------------------ content */

const WYR = [
  ['تقدر تطير', 'تقدر تبقى مخفي'],
  ['تسافر للماضي', 'تسافر للمستقبل'],
  ['تعيش على البحر', 'تعيش في الجبل'],
  ['تاكل أكلتك المفضلة كل يوم', 'تجرب أكلة جديدة كل يوم'],
  ['تعرف كل اللغات', 'تعزف كل الآلات الموسيقية'],
  ['صيف دايم', 'شتا دايم'],
  ['تفقد موبايلك أسبوع', 'تفقد النت أسبوع'],
  ['تبقى مشهور جداً', 'تبقى غني جداً ومحدش يعرفك'],
  ['تنام 12 ساعة كل يوم', 'تنام 4 ساعات وتصحى مرتاح'],
  ['تقرأ أفكار الناس', 'تشوف المستقبل'],
  ['يكون عندك حيوان أليف بيتكلم', 'يكون عندك روبوت بيساعدك في كل حاجة'],
  ['تسمع نفس الأغنية بقية عمرك', 'ما تسمعش موسيقى تاني'],
  ['كل أحلامك تتحقق بعد 30 سنة', 'نص أحلامك تتحقق دلوقتي'],
  ['تعيش جوه فيلم كرتون', 'تعيش جوه فيلم أكشن'],
  ['تقدر توقف الوقت', 'تقدر ترجعه 10 دقايق'],
  ['سفرية مع أصحابك', 'سفرية لوحدك'],
  ['تبقى أذكى واحد في الدنيا ووحيد', 'تبقى عادي ومحاط بناس بتحبك'],
  ['تفهم كلام الحيوانات', 'تفهم كلام الأطفال الرضع'],
  ['تاكل بيتزا بس طول حياتك', 'تاكل كشري بس طول حياتك'],
  ['تعيش من غير شاي وقهوة', 'تعيش من غير سوشيال ميديا']
];

const COMPAT = [
  ['إجازتك المثالية؟', ['رحلة سفر', 'قعدة في البيت', 'مغامرة في الطبيعة', 'سهرة مع الأصحاب']],
  ['أحب وقت في اليوم؟', ['الصبح بدري', 'الضهر', 'المغرب', 'سهر الليل']],
  ['مشروبك المفضل؟', ['شاي', 'قهوة', 'عصير', 'مشروب غازي']],
  ['نوع الأفلام اللي بتحبه؟', ['كوميدي', 'أكشن', 'رعب', 'رومانسي']],
  ['أقرب وصف لشخصيتك؟', ['هادي ومنظم', 'مجنون ومغامر', 'اجتماعي وضاحك', 'منطوي ومفكر']],
  ['أكلة تاكلها كل يوم؟', ['مكرونة', 'كشري', 'شاورما', 'برجر']],
  ['الموسيقى اللي بتسمعها؟', ['راب', 'أغاني عربية قديمة', 'بوب', 'شعبي ومهرجانات']],
  ['هوايتك؟', ['ألعاب فيديو', 'رياضة', 'قراءة', 'رسم وفن']],
  ['تفضل تتواصل بـ؟', ['رسايل', 'مكالمات', 'فويس', 'لقاء وجهاً لوجه']],
  ['السفر لـ؟', ['شواطئ', 'جبال', 'مدن وتسوق', 'أماكن تاريخية']],
  ['بتسهر لحد؟', ['12', '2', 'الفجر', 'بنام بدري']],
  ['الحيوان الأليف المفضل؟', ['قطة', 'كلب', 'عصفور', 'مفيش']],
  ['في الخروجة بتحب؟', ['كافيه', 'مول', 'كورنيش', 'مطعم']],
  ['لما بتتضايق بتعمل إيه؟', ['بنام', 'بسمع موسيقى', 'بخرج أتمشى', 'بتكلم مع حد']]
];

const TRIVIA = [
  ['عاصمة مصر؟', ['القاهرة', 'الإسكندرية', 'الجيزة', 'أسوان'], 0],
  ['أكبر كوكب في المجموعة الشمسية؟', ['زحل', 'المشتري', 'الأرض', 'المريخ'], 1],
  ['كم عدد قارات العالم حسب التقسيم الشائع؟', ['5', '6', '7', '8'], 2],
  ['أكبر محيط في العالم؟', ['الأطلسي', 'الهندي', 'المتجمد الشمالي', 'الهادئ'], 3],
  ['أصغر دولة عربية مساحةً؟', ['البحرين', 'قطر', 'الكويت', 'لبنان'], 0],
  ['عاصمة السعودية؟', ['جدة', 'الرياض', 'مكة', 'الدمام'], 1],
  ['أسرع حيوان بري؟', ['الأسد', 'الحصان', 'الفهد', 'النمر'], 2],
  ['كم لاعباً في فريق كرة القدم داخل الملعب؟', ['9', '10', '12', '11'], 3],
  ['الغاز اللي بنتنفسه ونحتاجه للحياة؟', ['الأكسجين', 'الهيدروجين', 'النيتروجين', 'الهيليوم'], 0],
  ['أكبر دولة في العالم مساحةً؟', ['الصين', 'روسيا', 'كندا', 'أمريكا'], 1],
  ['في أي قارة تقع البرازيل؟', ['أفريقيا', 'آسيا', 'أمريكا الجنوبية', 'أوروبا'], 2],
  ['أكبر عضو في جسم الإنسان؟', ['الكبد', 'القلب', 'الرئتين', 'الجلد'], 3],
  ['كم عدد ألوان قوس قزح؟', ['7', '5', '6', '8'], 0],
  ['عاصمة اليابان؟', ['كيوتو', 'طوكيو', 'أوساكا', 'سيول'], 1],
  ['مين رسم لوحة الموناليزا؟', ['بيكاسو', 'فان جوخ', 'ليوناردو دا فينشي', 'ميكل أنجلو'], 2],
  ['الكوكب المعروف بالكوكب الأحمر؟', ['الزهرة', 'عطارد', 'نبتون', 'المريخ'], 3],
  ['اللغة الرسمية في البرازيل؟', ['البرتغالية', 'الإسبانية', 'الإنجليزية', 'الفرنسية'], 0],
  ['كم لاعباً في فريق كرة السلة داخل الملعب؟', ['6', '5', '7', '4'], 1],
  ['أعلى جبل في العالم؟', ['كليمنجارو', 'إلبروز', 'إيفرست', 'مون بلان'], 2],
  ['مين فاز بكأس العالم 2022؟', ['فرنسا', 'البرازيل', 'كرواتيا', 'الأرجنتين'], 3],
  ['عاصمة المغرب؟', ['الرباط', 'الدار البيضاء', 'مراكش', 'فاس'], 0],
  ['كم عدد أسنان الإنسان البالغ؟', ['28', '32', '30', '36'], 1],
  ['أكبر صحراء حارة في العالم؟', ['صحراء جوبي', 'صحراء كالاهاري', 'الصحراء الكبرى', 'الربع الخالي'], 2],
  ['عاصمة الإمارات؟', ['دبي', 'الشارقة', 'العين', 'أبوظبي'], 3]
];

const TRUTHS = [
  'إيه أكتر موقف محرج حصلك ومبتنساهوش؟',
  'لو تقدر تغير قرار واحد خدته السنة اللي فاتت، هيكون إيه؟',
  'إيه أكتر صفة بتحبها في نفسك؟',
  'مين آخر شخص بعتله رسالة وإنت مبتسم؟',
  'إيه أغرب حاجة عملتها وإنت لوحدك؟',
  'لو معاك مليون جنيه النهاردة، هتعمل بيهم إيه أول حاجة؟',
  'إيه الحاجة اللي بتخاف منها وبتخبيها؟',
  'إيه أكتر كدبة كدبتها ومحدش اكتشفها؟',
  'لو هتختار شخص واحد تقضي معاه يوم كامل، مين؟',
  'إيه أكتر حاجة بتخليك تضحك من قلبك؟',
  'إيه الحلم اللي لسه مكسوف تحكيه للناس؟',
  'إيه أسوأ هدية جاتلك في حياتك؟'
];

const DARES = [
  'اكتب رسالة مدح لطيفة للطرف التاني من 5 كلمات على الأقل!',
  'احكي نكتة أو موقف مضحك في سطرين!',
  'وصف مودك دلوقتي باستخدام 3 إيموجي بس!',
  'قول اسم أكتر أكلة بتحبها واحكي بتاكلها إزاي!',
  'رشح أغنية أو فيلم للطرف التاني وقوله ليه يتابعه!',
  'ابعت رسالة صوتية تقول فيها "صباح الخير" بأغرب نبرة تعرفها!',
  'اكتب جملة من غير ما تستخدم حرف الألف!',
  'قلّد صوت حيوان واكتب اسمه من غير ما تقوله، والطرف التاني يخمن!',
  'احكي أطول جملة تقدر عليها في نفس واحد (اكتبها بدون نقط)!',
  'اختار لقب جديد لنفسك والطرف التاني هيناديك بيه لحد آخر اللعبة!',
  'ابعت أحلى صورة إيموجي تعبر عن يومك واشرح ليه!',
  'قول 3 حاجات بتحبها في الشخص اللي بتكلمه (حتى لو لسه ما تعرفوش)!'
];

const MEMORY_EMOJIS = ['🐶', '🐱', '🦁', '🐸', '🐼', '🦊', '🐵', '🐯', '🐰', '🦄', '🐙', '🦋', '🍕', '🍓', '⚽', '🚀'];

/* ------------------------------------------------------------------ games */

const GAMES = {};

/* ---- XO ---- */
const XO_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];
GAMES.xo = {
  init(g) {
    if (g.starter === undefined) g.starter = rand(2);
    g.board = Array(9).fill(-1);
    g.turn = g.starter;
    g.over = false;
    g.winner = null;
    g.line = null;
    g.draws = g.draws || 0;
  },
  act(g, s, a) {
    if (a.t === 'again') {
      if (!g.over) return false;
      g.starter = other(g.starter);
      GAMES.xo.init(g);
      return true;
    }
    if (a.t !== 'move' || g.over || s !== g.turn) return false;
    const i = a.i;
    if (!Number.isInteger(i) || i < 0 || i > 8 || g.board[i] !== -1) return false;
    g.board[i] = s;
    for (const line of XO_LINES) {
      if (line.every((k) => g.board[k] === s)) {
        g.over = true;
        g.winner = s;
        g.line = line;
        g.scores[s]++;
        return true;
      }
    }
    if (g.board.every((c) => c !== -1)) {
      g.over = true;
      g.winner = 'draw';
      g.draws++;
      return true;
    }
    g.turn = other(s);
    return true;
  },
  view(g, s) {
    return { you: s, board: g.board, turn: g.turn, over: g.over, winner: g.winner, line: g.line, scores: g.scores, draws: g.draws };
  }
};

/* ---- Rock paper scissors ---- */
GAMES.rps = {
  init(g) {
    g.pick = [null, null];
    g.reveal = null;
  },
  act(g, s, a) {
    if (a.t === 'again') {
      if (!g.reveal) return false;
      GAMES.rps.init(g);
      return true;
    }
    if (a.t !== 'pick' || g.reveal || g.pick[s] !== null) return false;
    if (!['rock', 'paper', 'scissors'].includes(a.c)) return false;
    g.pick[s] = a.c;
    if (g.pick[0] && g.pick[1]) {
      const [x, y] = g.pick;
      let winner = 'draw';
      if (x !== y) {
        const xWins = (x === 'rock' && y === 'scissors') || (x === 'paper' && y === 'rock') || (x === 'scissors' && y === 'paper');
        winner = xWins ? 0 : 1;
        g.scores[winner]++;
      }
      g.reveal = { c: [x, y], winner };
    }
    return true;
  },
  view(g, s) {
    return { you: s, mine: g.pick[s], partnerPicked: g.pick[other(s)] !== null, reveal: g.reveal, scores: g.scores };
  }
};

/* ---- Connect four ---- */
const C4_ROWS = 6;
const C4_COLS = 7;
GAMES.c4 = {
  init(g) {
    if (g.starter === undefined) g.starter = rand(2);
    g.board = Array(C4_ROWS * C4_COLS).fill(0);
    g.turn = g.starter;
    g.over = false;
    g.winner = null;
    g.line = null;
    g.last = -1;
    g.draws = g.draws || 0;
  },
  act(g, s, a) {
    if (a.t === 'again') {
      if (!g.over) return false;
      g.starter = other(g.starter);
      GAMES.c4.init(g);
      return true;
    }
    if (a.t !== 'drop' || g.over || s !== g.turn) return false;
    const c = a.c;
    if (!Number.isInteger(c) || c < 0 || c >= C4_COLS) return false;
    let r = -1;
    for (let row = C4_ROWS - 1; row >= 0; row--) {
      if (g.board[row * C4_COLS + c] === 0) {
        r = row;
        break;
      }
    }
    if (r === -1) return false;
    const mark = s + 1;
    g.board[r * C4_COLS + c] = mark;
    g.last = r * C4_COLS + c;
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const cells = [r * C4_COLS + c];
      for (const dir of [1, -1]) {
        let rr = r + dr * dir;
        let cc = c + dc * dir;
        while (rr >= 0 && rr < C4_ROWS && cc >= 0 && cc < C4_COLS && g.board[rr * C4_COLS + cc] === mark) {
          cells.push(rr * C4_COLS + cc);
          rr += dr * dir;
          cc += dc * dir;
        }
      }
      if (cells.length >= 4) {
        g.over = true;
        g.winner = s;
        g.line = cells;
        g.scores[s]++;
        return true;
      }
    }
    if (g.board.every((v) => v !== 0)) {
      g.over = true;
      g.winner = 'draw';
      g.draws++;
      return true;
    }
    g.turn = other(s);
    return true;
  },
  view(g, s) {
    return { you: s, board: g.board, turn: g.turn, over: g.over, winner: g.winner, line: g.line, last: g.last, scores: g.scores, draws: g.draws };
  }
};

/* ---- Memory pairs ---- */
const MEMORY_PAIRS = 8;
GAMES.memory = {
  init(g) {
    const faces = shuffle(MEMORY_EMOJIS).slice(0, MEMORY_PAIRS);
    g.cards = shuffle([...faces, ...faces]);
    g.st = Array(MEMORY_PAIRS * 2).fill(0); // 0 hidden, 1 face up, 2 matched
    g.owner = Array(MEMORY_PAIRS * 2).fill(-1);
    g.pairs = [0, 0]; // this round only (g.scores counts rounds won)
    g.up = [];
    g.lock = false;
    g.note = null;
    if (g.starter === undefined) g.starter = rand(2);
    g.turn = g.starter;
    g.over = false;
    g.winner = null;
  },
  act(g, s, a) {
    if (a.t === 'again') {
      if (!g.over) return false;
      g.starter = other(g.starter);
      GAMES.memory.init(g);
      return true;
    }
    if (a.t === 'resolve' && s === -1) {
      if (!g.lock) return false;
      g.up.forEach((i) => {
        g.st[i] = 0;
      });
      g.up = [];
      g.lock = false;
      g.note = null;
      g.turn = other(g.turn);
      return true;
    }
    if (a.t !== 'flip' || g.over || g.lock || s !== g.turn) return false;
    const i = a.i;
    if (!Number.isInteger(i) || i < 0 || i >= g.cards.length || g.st[i] !== 0) return false;
    g.st[i] = 1;
    g.up.push(i);
    g.note = null;
    if (g.up.length === 2) {
      const [x, y] = g.up;
      const ok = g.cards[x] === g.cards[y];
      g.note = { by: s, ok };
      if (ok) {
        g.st[x] = 2;
        g.st[y] = 2;
        g.owner[x] = s;
        g.owner[y] = s;
        g.pairs[s]++;
        g.up = [];
        if (g.st.every((v) => v === 2)) {
          g.over = true;
          g.winner = g.pairs[0] === g.pairs[1] ? 'draw' : g.pairs[0] > g.pairs[1] ? 0 : 1;
          if (g.winner !== 'draw') g.scores[g.winner]++;
        }
      } else {
        g.lock = true;
        g.delays.push({ ms: 1300, a: { t: 'resolve' } });
      }
    }
    return true;
  },
  view(g, s) {
    return {
      you: s,
      cards: g.cards.map((c, i) => (g.st[i] === 0 ? null : c)),
      st: g.st,
      owner: g.owner,
      pairs: g.pairs,
      note: g.note,
      turn: g.turn,
      over: g.over,
      winner: g.winner,
      scores: g.scores
    };
  }
};

/* ---- Guess the number ---- */
GAMES.number = {
  init(g) {
    g.secret = 1 + rand(100);
    if (g.starter === undefined) g.starter = rand(2);
    g.turn = g.starter;
    g.hist = [];
    g.lo = 1;
    g.hi = 100;
    g.over = false;
    g.winner = null;
  },
  act(g, s, a) {
    if (a.t === 'again') {
      if (!g.over) return false;
      g.starter = other(g.starter);
      GAMES.number.init(g);
      return true;
    }
    if (a.t !== 'guess' || g.over || s !== g.turn) return false;
    const n = a.n;
    if (!Number.isInteger(n) || n < g.lo || n > g.hi) return false;
    let h = 'hit';
    if (n < g.secret) {
      h = 'up';
      g.lo = Math.max(g.lo, n + 1);
    } else if (n > g.secret) {
      h = 'down';
      g.hi = Math.min(g.hi, n - 1);
    }
    const gap = Math.abs(n - g.secret);
    g.hist.push({ s, n, h, heat: gap <= 5 ? 'hot' : gap <= 15 ? 'warm' : 'cold' });
    if (g.hist.length > 30) g.hist.shift();
    if (h === 'hit') {
      g.over = true;
      g.winner = s;
      g.scores[s]++;
    } else {
      g.turn = other(s);
    }
    return true;
  },
  view(g, s) {
    return { you: s, turn: g.turn, hist: g.hist, lo: g.lo, hi: g.hi, over: g.over, winner: g.winner, secret: g.over ? g.secret : null, scores: g.scores };
  }
};

/* ---- Would you rather ---- */
GAMES.wyr = {
  init(g) {
    g.order = shuffle(WYR.map((_, i) => i));
    g.r = 0;
    g.ch = [null, null];
    g.reveal = false;
    g.agree = 0;
    g.total = 0;
  },
  act(g, s, a) {
    if (a.t === 'next') {
      if (!g.reveal) return false;
      g.r++;
      if (g.r >= g.order.length) {
        g.order = shuffle(g.order);
        g.r = 0;
      }
      g.ch = [null, null];
      g.reveal = false;
      return true;
    }
    if (a.t !== 'pick' || g.reveal || g.ch[s] !== null) return false;
    if (a.c !== 0 && a.c !== 1) return false;
    g.ch[s] = a.c;
    if (g.ch[0] !== null && g.ch[1] !== null) {
      g.reveal = true;
      g.total++;
      if (g.ch[0] === g.ch[1]) g.agree++;
    }
    return true;
  },
  view(g, s) {
    const [x, y] = WYR[g.order[g.r]];
    return {
      you: s,
      opts: [x, y],
      mine: g.ch[s],
      partnerPicked: g.ch[other(s)] !== null,
      reveal: g.reveal,
      choices: g.reveal ? g.ch : null,
      agree: g.agree,
      total: g.total
    };
  }
};

/* ---- Compatibility quiz ---- */
GAMES.compat = {
  init(g) {
    g.qs = shuffle(COMPAT).slice(0, 8);
    g.i = 0;
    g.ans = [[], []];
    g.done = false;
  },
  act(g, s, a) {
    if (a.t === 'again') {
      if (!g.done) return false;
      GAMES.compat.init(g);
      return true;
    }
    if (a.t === 'adv' && s === -1) {
      if (a.i !== g.i || g.done) return false;
      if (g.ans[0][g.i] === undefined || g.ans[1][g.i] === undefined) return false;
      g.i++;
      return true;
    }
    if (a.t !== 'ans' || g.done) return false;
    if (!Number.isInteger(a.c) || a.c < 0 || a.c > 3 || g.ans[s][g.i] !== undefined) return false;
    g.ans[s][g.i] = a.c;
    if (g.ans[0][g.i] !== undefined && g.ans[1][g.i] !== undefined) {
      if (g.i === g.qs.length - 1) g.done = true;
      else g.delays.push({ ms: 700, a: { t: 'adv', i: g.i } });
    }
    return true;
  },
  view(g, s) {
    const base = { you: s, total: g.qs.length, i: Math.min(g.i, g.qs.length - 1), done: g.done };
    if (g.done) {
      const details = g.qs.map(([q, opts], k) => ({ q, opts, a: [g.ans[0][k], g.ans[1][k]] }));
      const matches = details.filter((d) => d.a[0] === d.a[1]).length;
      return { ...base, matches, pct: Math.round((matches / g.qs.length) * 100), details };
    }
    const [q, opts] = g.qs[g.i];
    return { ...base, q, opts, mine: g.ans[s][g.i] === undefined ? null : g.ans[s][g.i], partnerAnswered: g.ans[other(s)][g.i] !== undefined };
  }
};

/* ---- Trivia race ---- */
const TRIVIA_MS = 15000;
GAMES.trivia = {
  init(g, now = Date.now()) {
    g.qs = shuffle(TRIVIA).slice(0, 10);
    g.scores = [0, 0];
    g.i = 0;
    g.over = false;
    GAMES.trivia.startQuestion(g, now);
  },
  startQuestion(g, now) {
    g.ans = [null, null];
    g.at = [0, 0];
    g.reveal = false;
    g.gain = [0, 0];
    g.deadline = now + TRIVIA_MS;
    g.delays.push({ ms: TRIVIA_MS + 300, a: { t: 'timeout', i: g.i } });
  },
  doReveal(g) {
    g.reveal = true;
    const correct = g.qs[g.i][2];
    const right = [0, 1].filter((k) => g.ans[k] === correct);
    right.forEach((k) => {
      g.gain[k] = 10;
    });
    if (right.length === 2) {
      const first = g.at[0] <= g.at[1] ? 0 : 1;
      g.gain[first] += 5;
    } else if (right.length === 1) {
      g.gain[right[0]] += 5;
    }
    g.scores[0] += g.gain[0];
    g.scores[1] += g.gain[1];
    g.delays.push({ ms: 2600, a: { t: 'next', i: g.i } });
  },
  act(g, s, a, now) {
    if (a.t === 'again') {
      if (!g.over) return false;
      GAMES.trivia.init(g, now);
      return true;
    }
    if (a.t === 'timeout' && s === -1) {
      if (a.i !== g.i || g.reveal || g.over) return false;
      GAMES.trivia.doReveal(g);
      return true;
    }
    if (a.t === 'next' && s === -1) {
      if (a.i !== g.i || !g.reveal || g.over) return false;
      if (g.i >= g.qs.length - 1) {
        g.over = true;
        return true;
      }
      g.i++;
      GAMES.trivia.startQuestion(g, now);
      return true;
    }
    if (a.t !== 'ans' || g.reveal || g.over || g.ans[s] !== null) return false;
    if (!Number.isInteger(a.c) || a.c < 0 || a.c > 3) return false;
    g.ans[s] = a.c;
    g.at[s] = now;
    if (g.ans[0] !== null && g.ans[1] !== null) GAMES.trivia.doReveal(g);
    return true;
  },
  view(g, s, now) {
    const [q, opts, correct] = g.qs[g.i];
    const winner = g.over ? (g.scores[0] === g.scores[1] ? 'draw' : g.scores[0] > g.scores[1] ? 0 : 1) : null;
    return {
      you: s,
      i: g.i,
      total: g.qs.length,
      q,
      opts,
      mine: g.ans[s],
      partnerAnswered: g.ans[other(s)] !== null,
      reveal: g.reveal,
      correct: g.reveal ? correct : null,
      partnerAns: g.reveal ? g.ans[other(s)] : null,
      gain: g.reveal ? g.gain : null,
      left: g.reveal ? 0 : Math.max(0, g.deadline - now),
      scores: g.scores,
      over: g.over,
      winner
    };
  }
};

/* ---- Reaction duel ----
 * Each phone measures its own reaction time (from the moment IT turned green),
 * so a slower internet connection doesn't lose the round. */
const REACTION_ROUNDS = 5;
const REACTION_MIN_MS = 80;
GAMES.reaction = {
  init(g) {
    g.round = 1;
    g.over = false;
    g.winner = null;
    g.phase = 'ready';
    g.ready = [false, false];
    g.pts = [0, 0]; // this match only (g.scores counts matches won)
    g.hist = [];
    g.res = null;
    g.times = [null, null];
  },
  startRound(g) {
    g.phase = 'wait';
    g.res = null;
    g.times = [null, null];
    g.goAt = 0;
    g.delays.push({ ms: 1500 + rand(2800), a: { t: 'go', r: g.round } });
  },
  finishRound(g, falseStart) {
    const [x, y] = g.times;
    let winner = null;
    if (falseStart !== null) winner = other(falseStart);
    else if (x !== null && (y === null || x < y)) winner = 0;
    else if (y !== null && (x === null || y < x)) winner = 1;
    if (winner !== null) g.pts[winner]++;
    g.phase = 'result';
    g.res = { winner, falseStart, times: g.times };
    g.hist.push(winner);
    g.delays.push({ ms: 2600, a: { t: 'next', r: g.round } });
  },
  act(g, s, a, now) {
    if (a.t === 'again') {
      if (!g.over) return false;
      GAMES.reaction.init(g);
      return true;
    }
    if (a.t === 'ready') {
      if (g.phase !== 'ready' || g.ready[s]) return false;
      g.ready[s] = true;
      if (g.ready[0] && g.ready[1]) GAMES.reaction.startRound(g);
      return true;
    }
    if (a.t === 'go' && s === -1) {
      if (a.r !== g.round || g.phase !== 'wait') return false;
      g.phase = 'go';
      g.goAt = now;
      g.delays.push({ ms: 5000, a: { t: 'close', r: g.round } });
      return true;
    }
    if (a.t === 'close' && s === -1) {
      if (a.r !== g.round || g.phase !== 'go') return false;
      GAMES.reaction.finishRound(g, null);
      return true;
    }
    if (a.t === 'next' && s === -1) {
      if (a.r !== g.round || g.phase !== 'result') return false;
      if (g.round >= REACTION_ROUNDS) {
        g.over = true;
        g.phase = 'over';
        g.winner = g.pts[0] === g.pts[1] ? 'draw' : g.pts[0] > g.pts[1] ? 0 : 1;
        if (g.winner !== 'draw') g.scores[g.winner]++;
        return true;
      }
      g.round++;
      GAMES.reaction.startRound(g);
      return true;
    }
    // press: i = round shown on the phone, n = ms measured on the phone (only if it was green)
    if (a.t !== 'press' || a.i !== g.round) return false;
    const sawGreen = Number.isInteger(a.n);
    if (g.phase === 'wait') {
      if (sawGreen) return false;
      GAMES.reaction.finishRound(g, s);
      return true;
    }
    if (g.phase !== 'go' || g.times[s] !== null) return false;
    if (!sawGreen) {
      GAMES.reaction.finishRound(g, s); // pressed while the screen was still red
      return true;
    }
    g.times[s] = Math.max(REACTION_MIN_MS, Math.min(a.n, now - g.goAt));
    if (g.times[other(s)] !== null) GAMES.reaction.finishRound(g, null);
    else g.delays.push({ ms: 1500, a: { t: 'close', r: g.round } });
    return true;
  },
  view(g, s) {
    return {
      you: s,
      phase: g.phase,
      round: g.round,
      total: REACTION_ROUNDS,
      ready: g.ready,
      pressed: g.times[s] !== null,
      res: g.res,
      pts: g.pts,
      hist: g.hist,
      scores: g.scores,
      over: g.over,
      winner: g.winner
    };
  }
};

/* ---- Dots and boxes (3x3) ---- */
const DOTS = 3;
const DOTS_H = DOTS * (DOTS + 1); // horizontal edges come first, then vertical
const boxEdges = (r, c) => [r * DOTS + c, (r + 1) * DOTS + c, DOTS_H + r * (DOTS + 1) + c, DOTS_H + r * (DOTS + 1) + c + 1];
GAMES.dots = {
  init(g) {
    if (g.starter === undefined) g.starter = rand(2);
    g.edges = Array(DOTS_H * 2).fill(-1);
    g.boxes = Array(DOTS * DOTS).fill(-1);
    g.turn = g.starter;
    g.last = -1;
    g.over = false;
    g.winner = null;
  },
  act(g, s, a) {
    if (a.t === 'again') {
      if (!g.over) return false;
      g.starter = other(g.starter);
      GAMES.dots.init(g);
      return true;
    }
    if (a.t !== 'line' || g.over || s !== g.turn) return false;
    const i = a.i;
    if (!Number.isInteger(i) || i < 0 || i >= g.edges.length || g.edges[i] !== -1) return false;
    g.edges[i] = s;
    g.last = i;
    let closed = false;
    g.boxes.forEach((owner, b) => {
      if (owner !== -1) return;
      if (boxEdges(Math.floor(b / DOTS), b % DOTS).every((e) => g.edges[e] !== -1)) {
        g.boxes[b] = s;
        closed = true;
      }
    });
    if (g.boxes.every((b) => b !== -1)) {
      g.over = true;
      g.winner = g.boxes.filter((b) => b === 0).length > g.boxes.length / 2 ? 0 : 1;
      g.scores[g.winner]++;
    } else if (!closed) {
      g.turn = other(s);
    }
    return true;
  },
  view(g, s) {
    return { you: s, size: DOTS, edges: g.edges, boxes: g.boxes, turn: g.turn, last: g.last, over: g.over, winner: g.winner, scores: g.scores };
  }
};

/* ---- Battleships (5x5) ---- */
const SEA = 5;
const FLEET = [3, 2, 2];
function placeFleet() {
  for (;;) {
    const used = new Set();
    const ships = [];
    for (const len of FLEET) {
      const flat = rand(2) === 0;
      const r = rand(flat ? SEA : SEA - len + 1);
      const c = rand(flat ? SEA - len + 1 : SEA);
      const cells = Array.from({ length: len }, (_, k) => (flat ? r * SEA + c + k : (r + k) * SEA + c));
      if (cells.some((x) => used.has(x))) break;
      cells.forEach((x) => used.add(x));
      ships.push(cells);
    }
    if (ships.length === FLEET.length) return ships;
  }
}
GAMES.ships = {
  init(g) {
    if (g.starter === undefined) g.starter = rand(2);
    g.fleets = [placeFleet(), placeFleet()];
    g.shots = [[], []]; // shots[s] = cells that player s fired at
    g.ready = [false, false];
    g.turn = g.starter;
    g.note = null;
    g.over = false;
    g.winner = null;
  },
  act(g, s, a) {
    if (a.t === 'again') {
      if (!g.over) return false;
      g.starter = other(g.starter);
      GAMES.ships.init(g);
      return true;
    }
    const started = g.ready[0] && g.ready[1];
    if (a.t === 'shuffle' || a.t === 'ready') {
      if (s < 0 || g.ready[s]) return false;
      if (a.t === 'shuffle') g.fleets[s] = placeFleet();
      else g.ready[s] = true;
      return true;
    }
    if (a.t !== 'fire' || !started || g.over || s !== g.turn) return false;
    const i = a.i;
    if (!Number.isInteger(i) || i < 0 || i >= SEA * SEA || g.shots[s].includes(i)) return false;
    g.shots[s].push(i);
    const ship = g.fleets[other(s)].find((cells) => cells.includes(i));
    const sunk = Boolean(ship) && ship.every((x) => g.shots[s].includes(x));
    g.note = { by: s, hit: Boolean(ship), sunk };
    if (g.fleets[other(s)].every((cells) => cells.every((x) => g.shots[s].includes(x)))) {
      g.over = true;
      g.winner = s;
      g.scores[s]++;
    } else if (!ship) {
      g.turn = other(s);
    }
    return true;
  },
  view(g, s) {
    const foe = other(s);
    const foeCells = g.fleets[foe].flat();
    const mineCells = g.fleets[s].flat();
    return {
      you: s,
      size: SEA,
      ready: g.ready,
      turn: g.ready[0] && g.ready[1] ? g.turn : undefined,
      // the opponent's ships are only revealed cell by cell (all of them once the game ends)
      enemy: Array.from({ length: SEA * SEA }, (_, i) =>
        g.shots[s].includes(i) ? (foeCells.includes(i) ? 'hit' : 'miss') : g.over && foeCells.includes(i) ? 'ship' : ''
      ),
      own: Array.from({ length: SEA * SEA }, (_, i) =>
        g.shots[foe].includes(i) ? (mineCells.includes(i) ? 'hit' : 'miss') : mineCells.includes(i) ? 'ship' : ''
      ),
      left: g.fleets[foe].filter((cells) => !cells.every((x) => g.shots[s].includes(x))).length,
      note: g.note,
      over: g.over,
      winner: g.winner,
      scores: g.scores
    };
  }
};

/* ---- Truth or dare ---- */
GAMES.tod = {
  init(g) {
    if (g.starter === undefined) g.starter = rand(2);
    g.turn = g.starter;
    g.card = null;
    g.done = 0;
  },
  act(g, s, a) {
    if (a.t === 'pick') {
      if (g.card || s !== g.turn) return false;
      if (a.kind !== 'truth' && a.kind !== 'dare') return false;
      g.card = { kind: a.kind, text: a.kind === 'truth' ? pick(TRUTHS) : pick(DARES), target: other(g.turn) };
      return true;
    }
    if (a.t === 'done' || a.t === 'skip') {
      if (!g.card || s !== g.card.target) return false;
      if (a.t === 'done') g.done++;
      g.turn = g.card.target;
      g.card = null;
      return true;
    }
    return false;
  },
  view(g, s) {
    return { you: s, turn: g.turn, card: g.card, done: g.done };
  }
};

/* ---- War of armies (7x7, hidden pieces, no luck) ---- */
const WAR_MAP = '.......' + '.......' + '.M...F.' + '~=~T~=~' + '.F...M.' + '.......' + '.......'; // symmetric for both sides
const WAR_ARMY = ['L', 'I', 'I', 'A', 'A', 'C', 'C']; // leader, infantry, archers, cavalry
const WAR_POWER = { L: 2, I: 2, A: 2, C: 3 };
const WAR_BEATS = { I: 'C', C: 'A', A: 'I' };
const WAR_TURNS = 30;
const warDist = (a, b) => Math.abs(Math.floor(a / 7) - Math.floor(b / 7)) + Math.abs((a % 7) - (b % 7));
const warNear = (i) => [i - 7, i + 7, i % 7 ? i - 1 : -1, i % 7 < 6 ? i + 1 : -1].filter((x) => x >= 0 && x < 49);
const warAt = (g, i) => g.units.find((u) => u.at === i);
const warHome = (s) => Array.from({ length: 14 }, (_, k) => (s === 0 ? 35 + k : k));

function warDeploy(g, s) {
  const cells = shuffle(warHome(s));
  g.units = g.units.filter((u) => u.s !== s);
  WAR_ARMY.forEach((k, n) => g.units.push({ s, k, at: cells[n], seen: false }));
}

/** Legal targets of one unit: moves and attacks. */
function warTargets(g, u) {
  const out = new Set();
  const open = (i) => WAR_MAP[i] !== '~' && !(u.k === 'C' && WAR_MAP[i] === 'M');
  warNear(u.at).filter(open).forEach((i) => {
    const there = warAt(g, i);
    if (!there || there.s !== u.s) out.add(i);
    if (u.k === 'C' && !there) {
      warNear(i).filter(open).forEach((j) => {
        const far = warAt(g, j);
        if (!far || far.s !== u.s) out.add(j);
      });
    }
  });
  if (u.k === 'A') g.units.forEach((e) => e.s !== u.s && warDist(u.at, e.at) === 2 && out.add(e.at));
  return [...out];
}

/** Strength in one battle: type + mountain + counter bonus + up to 2 adjacent friends. */
function warStrength(g, u, enemy) {
  const friends = g.units.filter((f) => f !== u && f.s === u.s && warDist(f.at, u.at) === 1).length;
  return WAR_POWER[u.k] + (WAR_MAP[u.at] === 'M' ? 1 : 0) + (WAR_BEATS[u.k] === enemy.k ? 2 : 0) + Math.min(2, friends);
}

function warFinish(g, winner) {
  g.over = true;
  g.winner = winner;
  if (winner !== 'draw') g.scores[winner]++;
}

function warEndTurn(g) {
  g.played++;
  g.turn = other(g.turn);
  g.moved = [];
  const tower = warAt(g, WAR_MAP.indexOf('T'));
  g.ap = tower && tower.s === g.turn ? 3 : 2;
  if (g.played >= WAR_TURNS) {
    const value = (s) => g.units.filter((u) => u.s === s).reduce((t, u) => t + WAR_POWER[u.k], 0);
    warFinish(g, value(0) === value(1) ? 'draw' : value(0) > value(1) ? 0 : 1);
  }
}

GAMES.war = {
  init(g) {
    g.starter = g.starter === undefined ? rand(2) : g.starter;
    g.units = [];
    warDeploy(g, 0);
    warDeploy(g, 1);
    Object.assign(g, { ready: [false, false], turn: g.starter, ap: 2, moved: [], played: 0, log: [], last: null, seq: 0, over: false, winner: null });
  },
  act(g, s, a) {
    if (a.t === 'again') {
      if (!g.over) return false;
      g.starter = other(g.starter);
      GAMES.war.init(g);
      return true;
    }
    if (s !== 0 && s !== 1) return false;
    const started = g.ready[0] && g.ready[1];
    if (!started) {
      if (g.ready[s]) return false;
      if (a.t === 'ready') g.ready[s] = true;
      else if (a.t === 'shuffle') warDeploy(g, s);
      else if (a.t === 'swap') {
        const u = warAt(g, a.i);
        if (!u || u.s !== s || !warHome(s).includes(a.n)) return false;
        const v = warAt(g, a.n);
        if (v) v.at = u.at;
        u.at = a.n;
      } else return false;
      return true;
    }
    if (g.over || s !== g.turn) return false;
    if (a.t === 'end') {
      warEndTurn(g);
      return true;
    }
    const u = a.t === 'mv' && warAt(g, a.i);
    if (!u || u.s !== s || g.moved.includes(u) || !warTargets(g, u).includes(a.n)) return false;
    const foe = warAt(g, a.n);
    const shot = Boolean(foe) && u.k === 'A' && warDist(u.at, a.n) === 2;
    g.last = { from: u.at, to: a.n, fight: Boolean(foe), seq: ++g.seq };
    if (!foe) u.at = a.n;
    else {
      const x = warStrength(g, u, foe);
      const y = warStrength(g, foe, u);
      u.seen = foe.seen = true;
      const dead = x > y ? foe : x < y && !shot ? u : null;
      g.log.push({ by: s, a: u.k, d: foe.k, x, y, lost: dead ? dead.s : null, shot });
      if (g.log.length > 3) g.log.shift();
      if (dead) g.units.splice(g.units.indexOf(dead), 1);
      if (dead === foe && !shot) u.at = a.n;
      if (dead && dead.k === 'L') {
        warFinish(g, other(dead.s));
        return true;
      }
    }
    g.moved.push(u);
    g.ap--;
    if (g.ap <= 0) warEndTurn(g);
    return true;
  },
  view(g, s) {
    const started = g.ready[0] && g.ready[1];
    const scouts = g.units.filter((u) => u.s === s);
    // enemy types stay on the server until a battle; forest hides the piece itself
    const units = g.units
      .filter((u) => u.s === s || g.over || WAR_MAP[u.at] !== 'F' || scouts.some((m) => warDist(m.at, u.at) === 1))
      .map((u) => ({
        at: u.at,
        s: u.s,
        k: u.s === s || u.seen || g.over ? u.k : null,
        seen: u.seen,
        to: started && !g.over && u.s === s && g.turn === s && !g.moved.includes(u) ? warTargets(g, u).filter((i) => !(WAR_MAP[i] === 'F' && u.k === 'A' && warDist(u.at, i) === 2 && !scouts.some((m) => warDist(m.at, i) === 1))) : []
      }));
    const last = g.last && (units.some((u) => u.at === g.last.to) || g.last.fight) ? g.last : null;
    return { you: s, map: WAR_MAP, units, ready: g.ready, turn: started ? g.turn : undefined, ap: g.ap, left: WAR_TURNS - g.played, log: g.log, last, over: g.over, winner: g.winner, scores: g.scores };
  }
};

/* ------------------------------------------------------------------ API */

function createGame(type, now = Date.now()) {
  const engine = GAMES[type];
  if (!engine) return null;
  const g = { type, scores: [0, 0], delays: [] };
  engine.init(g, now);
  return g;
}

function actGame(g, slot, action, now = Date.now()) {
  const engine = GAMES[g.type];
  if (!engine || !action || typeof action !== 'object' || typeof action.t !== 'string') return false;
  return Boolean(engine.act(g, slot, action, now));
}

function viewGame(g, slot, now = Date.now()) {
  return GAMES[g.type].view(g, slot, now);
}

module.exports = { GAME_IDS: Object.keys(GAMES), createGame, actGame, viewGame };
