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

// Draw & guess words
const DRAW_WORDS = [
  '🐱 قطة', '🐟 سمكة', '🐘 فيل', '🦒 زرافة', '🐍 تعبان', '🦋 فراشة', '🐢 سلحفاة', '🐪 جمل',
  '🍎 تفاحة', '🍌 موزة', '🍕 بيتزا', '🍦 آيس كريم', '🍉 بطيخة', '☕ كوباية قهوة', '🎂 تورتة', '🍔 برجر',
  '🏠 بيت', '🚗 عربية', '✈️ طيارة', '🚲 عجلة', '⛵ مركب', '🚀 صاروخ', '🌳 شجرة', '🌸 وردة',
  '☀️ شمس', '🌙 قمر', '⭐ نجمة', '🌧️ مطر', '⛰️ جبل', '🔑 مفتاح', '⏰ منبه', '👓 نضارة',
  '☂️ شمسية', '📱 موبايل', '💡 لمبة', '✂️ مقص', '🎸 جيتار', '⚽ كورة', '👑 تاج', '🔺 هرم'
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

/* ---- Memory pairs: a match keeps the turn, every turn has a time limit ---- */
const MEM_PAIRS = 8;
const MEM_TURN_MS = 20000;

/** (re)starts the turn clock; older timeouts are ignored thanks to the sequence number */
function startTurn(g, now, ms) {
  g.seq = (g.seq || 0) + 1;
  g.deadline = now + ms;
  g.delays.push({ ms, a: { t: 'timeout', i: g.seq } });
}

GAMES.memory = {
  init(g, now = Date.now()) {
    const faces = shuffle(MEMORY_EMOJIS).slice(0, MEM_PAIRS);
    g.cards = shuffle([...faces, ...faces]);
    g.st = Array(MEM_PAIRS * 2).fill(0); // 0 hidden, 1 face up, 2 matched
    g.owner = Array(MEM_PAIRS * 2).fill(-1);
    g.scores = [0, 0];
    g.wins = g.wins || [0, 0];
    g.streak = 0;
    g.up = [];
    g.lock = false;
    if (g.starter === undefined) g.starter = rand(2);
    g.turn = g.starter;
    g.over = false;
    g.winner = null;
    startTurn(g, now, MEM_TURN_MS);
  },
  act(g, s, a, now) {
    if (a.t === 'again') {
      if (!g.over) return false;
      g.starter = other(g.starter);
      GAMES.memory.init(g, now);
      return true;
    }
    const passTurn = () => {
      g.up.forEach((i) => {
        g.st[i] = 0;
      });
      g.up = [];
      g.lock = false;
      g.streak = 0;
      g.turn = other(g.turn);
      startTurn(g, now, MEM_TURN_MS);
    };
    if (a.t === 'resolve' && s === -1) {
      if (!g.lock || a.i !== g.seq) return false;
      passTurn();
      return true;
    }
    if (a.t === 'timeout' && s === -1) {
      if (a.i !== g.seq || g.over || g.lock) return false;
      passTurn();
      return true;
    }
    if (a.t !== 'flip' || g.over || g.lock || s !== g.turn) return false;
    const i = a.i;
    if (!Number.isInteger(i) || i < 0 || i >= g.cards.length || g.st[i] !== 0) return false;
    g.st[i] = 1;
    g.up.push(i);
    if (g.up.length === 2) {
      const [x, y] = g.up;
      if (g.cards[x] === g.cards[y]) {
        g.st[x] = 2;
        g.st[y] = 2;
        g.owner[x] = s;
        g.owner[y] = s;
        g.scores[s]++;
        g.streak++;
        g.up = [];
        if (g.st.every((v) => v === 2)) {
          g.over = true;
          g.winner = g.scores[0] === g.scores[1] ? 'draw' : g.scores[0] > g.scores[1] ? 0 : 1;
          if (g.winner !== 'draw') g.wins[g.winner]++;
          g.seq++;
        } else {
          startTurn(g, now, MEM_TURN_MS);
        }
      } else {
        g.lock = true;
        g.seq++; // stop the turn clock while both cards are showing
        g.delays.push({ ms: 1100, a: { t: 'resolve', i: g.seq } });
      }
    }
    return true;
  },
  view(g, s, now) {
    return {
      you: s,
      cards: g.cards.map((c, i) => (g.st[i] === 0 ? null : c)),
      st: g.st,
      owner: g.owner,
      turn: g.turn,
      over: g.over,
      winner: g.winner,
      scores: g.scores,
      wins: g.wins,
      streak: g.streak,
      locked: g.lock,
      left: g.over || g.lock ? 0 : Math.max(0, g.deadline - now),
      limit: MEM_TURN_MS
    };
  }
};

/* ---- Guess the number: best of 3 rounds ---- */
const NUM_TURN_MS = 20000;
const NUM_ROUNDS_TO_WIN = 2;
GAMES.number = {
  init(g, now = Date.now()) {
    g.scores = [0, 0];
    g.round = 0;
    g.over = false;
    g.winner = null;
    if (g.starter === undefined) g.starter = rand(2);
    GAMES.number.startRound(g, now);
  },
  startRound(g, now) {
    g.round++;
    g.secret = 1 + rand(100);
    g.turn = (g.starter + g.round - 1) % 2;
    g.hist = [];
    g.lo = 1;
    g.hi = 100;
    g.roundWinner = null;
    startTurn(g, now, NUM_TURN_MS);
  },
  act(g, s, a, now) {
    if (a.t === 'again') {
      if (!g.over) return false;
      g.starter = other(g.starter);
      GAMES.number.init(g, now);
      return true;
    }
    if (a.t === 'next' && s === -1) {
      if (a.i !== g.round || g.roundWinner === null || g.over) return false;
      GAMES.number.startRound(g, now);
      return true;
    }
    if (g.over || g.roundWinner !== null) return false;
    if (a.t === 'timeout' && s === -1) {
      if (a.i !== g.seq) return false;
      g.turn = other(g.turn);
      startTurn(g, now, NUM_TURN_MS);
      return true;
    }
    if (a.t !== 'guess' || s !== g.turn) return false;
    const n = a.n;
    if (!Number.isInteger(n) || n < g.lo || n > g.hi) return false;
    let h = 'hit';
    if (n < g.secret) {
      h = 'up';
      g.lo = n + 1;
    } else if (n > g.secret) {
      h = 'down';
      g.hi = n - 1;
    }
    const off = Math.abs(n - g.secret);
    g.hist.push({ s, n, h, heat: off === 0 ? 'hit' : off <= 5 ? 'hot' : off <= 15 ? 'warm' : 'cold' });
    if (h === 'hit') {
      g.roundWinner = s;
      g.scores[s]++;
      g.seq++;
      if (g.scores[s] >= NUM_ROUNDS_TO_WIN) {
        g.over = true;
        g.winner = s;
      } else {
        g.delays.push({ ms: 3000, a: { t: 'next', i: g.round } });
      }
    } else {
      g.turn = other(s);
      startTurn(g, now, NUM_TURN_MS);
    }
    return true;
  },
  view(g, s, now) {
    return {
      you: s,
      turn: g.turn,
      round: g.round,
      hist: g.hist,
      lo: g.lo,
      hi: g.hi,
      over: g.over,
      winner: g.winner,
      roundWinner: g.roundWinner,
      secret: g.roundWinner === null ? null : g.secret,
      scores: g.scores,
      left: g.roundWinner === null ? Math.max(0, g.deadline - now) : 0,
      limit: NUM_TURN_MS
    };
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

/* ---- Reaction duel: each phone measures its own reaction time, so a slow network doesn't lose ---- */
const REACTION_ROUNDS = 5;
const REACTION_WINDOW_MS = 3000;
GAMES.reaction = {
  init(g) {
    g.scores = [0, 0];
    g.best = [null, null];
    g.round = 1;
    g.over = false;
    GAMES.reaction.startRound(g);
  },
  startRound(g) {
    g.phase = 'wait';
    g.res = null;
    g.ms = [null, null];
    g.goAt = 0;
    g.delays.push({ ms: 1500 + rand(2800), a: { t: 'go', r: g.round } });
  },
  finishRound(g, falseStart) {
    const [x, y] = g.ms;
    let winner = 'none';
    if (falseStart !== undefined) winner = other(falseStart);
    else if (x !== null && y !== null) winner = x === y ? 'none' : x < y ? 0 : 1;
    else if (x !== null) winner = 0;
    else if (y !== null) winner = 1;
    if (winner !== 'none') g.scores[winner]++;
    [0, 1].forEach((k) => {
      if (g.ms[k] !== null && (g.best[k] === null || g.ms[k] < g.best[k])) g.best[k] = g.ms[k];
    });
    g.phase = 'result';
    g.res = { winner, ms: g.ms.slice(), falseStart };
    g.delays.push({ ms: 2600, a: { t: 'next', r: g.round } });
  },
  act(g, s, a, now) {
    if (a.t === 'again') {
      if (!g.over) return false;
      GAMES.reaction.init(g);
      return true;
    }
    if (a.t === 'go' && s === -1) {
      if (a.r !== g.round || g.phase !== 'wait') return false;
      g.phase = 'go';
      g.goAt = now;
      g.delays.push({ ms: REACTION_WINDOW_MS, a: { t: 'close', r: g.round } });
      return true;
    }
    if (a.t === 'close' && s === -1) {
      if (a.r !== g.round || g.phase !== 'go') return false;
      GAMES.reaction.finishRound(g);
      return true;
    }
    if (a.t === 'next' && s === -1) {
      if (a.r !== g.round || g.phase !== 'result') return false;
      if (g.round >= REACTION_ROUNDS) {
        g.over = true;
        g.phase = 'over';
        return true;
      }
      g.round++;
      GAMES.reaction.startRound(g);
      return true;
    }
    if (a.t !== 'press' || g.over) return false;
    // no measured time = the screen was still red when the finger touched it
    const early = !Number.isFinite(a.n);
    if (g.phase === 'wait' || (g.phase === 'go' && early && g.ms[s] === null)) {
      GAMES.reaction.finishRound(g, s);
      return true;
    }
    if (g.phase !== 'go' || g.ms[s] !== null) return false;
    g.ms[s] = Math.round(Math.max(80, Math.min(a.n, Math.max(80, now - g.goAt))));
    if (g.ms[0] !== null && g.ms[1] !== null) GAMES.reaction.finishRound(g);
    return true;
  },
  view(g, s) {
    const winner = g.over ? (g.scores[0] === g.scores[1] ? 'draw' : g.scores[0] > g.scores[1] ? 0 : 1) : null;
    return {
      you: s,
      phase: g.phase,
      round: g.round,
      total: REACTION_ROUNDS,
      res: g.res,
      mine: g.ms[s],
      partnerPressed: g.ms[other(s)] !== null,
      best: g.best,
      scores: g.scores,
      over: g.over,
      winner
    };
  }
};

/* ---- Tug of war: tap as fast as you can ---- */
const TUG_READY_MS = 3000;
const TUG_MS = 15000;
const TUG_GOAL = 30; // lead needed to win before the time ends
GAMES.tug = {
  init(g, now = Date.now()) {
    g.taps = [0, 0];
    g.wins = g.wins || [0, 0];
    g.phase = 'ready';
    g.over = false;
    g.winner = null;
    g.match = (g.match || 0) + 1;
    g.startAt = now + TUG_READY_MS;
    g.delays.push({ ms: TUG_READY_MS, a: { t: 'go', i: g.match } });
  },
  finish(g) {
    const lead = g.taps[0] - g.taps[1];
    g.phase = 'over';
    g.over = true;
    g.winner = lead === 0 ? 'draw' : lead > 0 ? 0 : 1;
    if (g.winner !== 'draw') g.wins[g.winner]++;
  },
  act(g, s, a, now) {
    if (a.t === 'again') {
      if (!g.over) return false;
      GAMES.tug.init(g, now);
      return true;
    }
    if (a.t === 'go' && s === -1) {
      if (a.i !== g.match || g.phase !== 'ready') return false;
      g.phase = 'go';
      g.startAt = now;
      g.delays.push({ ms: TUG_MS, a: { t: 'end', i: g.match } });
      return true;
    }
    if (a.t === 'end' && s === -1) {
      if (a.i !== g.match || g.phase !== 'go') return false;
      GAMES.tug.finish(g);
      return true;
    }
    if (a.t !== 'pull' || g.phase !== 'go' || !Number.isInteger(a.n) || a.n < 1) return false;
    // humanly possible speed only
    const max = Math.ceil(((now - g.startAt) / 1000) * 15) + 5;
    g.taps[s] = Math.min(max, g.taps[s] + Math.min(a.n, 8));
    if (Math.abs(g.taps[0] - g.taps[1]) >= TUG_GOAL) GAMES.tug.finish(g);
    return true;
  },
  view(g, s, now) {
    return {
      you: s,
      phase: g.phase,
      match: g.match,
      left: g.phase === 'ready' ? Math.max(0, g.startAt - now) : g.phase === 'go' ? Math.max(0, g.startAt + TUG_MS - now) : 0,
      limit: TUG_MS,
      goal: TUG_GOAL,
      taps: g.taps,
      scores: g.wins,
      over: g.over,
      winner: g.winner
    };
  }
};

/* ---- Dots and boxes (4x4 boxes) ---- */
const DOTS_N = 4;
const DOTS_H = (DOTS_N + 1) * DOTS_N; // horizontal edges come first, then the vertical ones
function boxEdges(r, c) {
  return [r * DOTS_N + c, (r + 1) * DOTS_N + c, DOTS_H + r * (DOTS_N + 1) + c, DOTS_H + r * (DOTS_N + 1) + c + 1];
}
GAMES.dots = {
  init(g) {
    if (g.starter === undefined) g.starter = rand(2);
    g.edges = Array(DOTS_H * 2).fill(-1);
    g.boxes = Array(DOTS_N * DOTS_N).fill(-1);
    g.scores = [0, 0];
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
    const i = a.i;
    if (a.t !== 'line' || g.over || s !== g.turn || !Number.isInteger(i) || i < 0 || i >= g.edges.length || g.edges[i] !== -1) return false;
    g.edges[i] = s;
    g.last = i;
    let closed = 0;
    for (let r = 0; r < DOTS_N; r++) {
      for (let c = 0; c < DOTS_N; c++) {
        const k = r * DOTS_N + c;
        if (g.boxes[k] === -1 && boxEdges(r, c).every((e) => g.edges[e] !== -1)) {
          g.boxes[k] = s;
          g.scores[s]++;
          closed++;
        }
      }
    }
    if (g.boxes.every((b) => b !== -1)) {
      g.over = true;
      g.winner = g.scores[0] === g.scores[1] ? 'draw' : g.scores[0] > g.scores[1] ? 0 : 1;
    } else if (!closed) {
      g.turn = other(s);
    }
    return true;
  },
  view(g, s) {
    return { you: s, n: DOTS_N, edges: g.edges, boxes: g.boxes, turn: g.turn, last: g.last, scores: g.scores, over: g.over, winner: g.winner };
  }
};

/* ---- Draw and guess (co-op, roles swap every round) ---- */
const DRAW_ROUNDS = 4;
const DRAW_MS = 60000;
const DRAW_MAX_POINTS = 4000;
const STROKE_RE = /^(\d{1,3},\d{1,3};){1,60}$/;
GAMES.draw = {
  init(g, now = Date.now()) {
    g.words = shuffle(DRAW_WORDS);
    g.round = 0;
    g.team = 0;
    g.over = false;
    if (g.starter === undefined) g.starter = rand(2);
    else g.starter = other(g.starter);
    GAMES.draw.startRound(g, now);
  },
  startRound(g, now) {
    g.round++;
    g.drawer = (g.starter + g.round - 1) % 2;
    g.word = g.words[g.round - 1];
    g.options = shuffle([g.word, ...shuffle(g.words.filter((w) => w !== g.word)).slice(0, 5)]);
    g.strokes = [];
    g.points = 0;
    g.tried = [];
    g.phase = 'draw';
    g.solved = false;
    g.gain = 0;
    startTurn(g, now, DRAW_MS);
  },
  reveal(g, solved, now) {
    g.phase = 'reveal';
    g.solved = solved;
    g.gain = solved ? 10 + Math.ceil(Math.max(0, g.deadline - now) / 6000) - g.tried.length * 3 : 0;
    g.team += g.gain;
    g.seq++;
    g.delays.push({ ms: 3500, a: { t: 'next', i: g.round } });
  },
  act(g, s, a, now) {
    if (a.t === 'again') {
      if (!g.over) return false;
      GAMES.draw.init(g, now);
      return true;
    }
    if (a.t === 'next' && s === -1) {
      if (a.i !== g.round || g.phase !== 'reveal' || g.over) return false;
      if (g.round >= DRAW_ROUNDS) g.over = true;
      else GAMES.draw.startRound(g, now);
      return true;
    }
    if (g.over || g.phase !== 'draw') return false;
    if (a.t === 'timeout' && s === -1) {
      if (a.i !== g.seq) return false;
      GAMES.draw.reveal(g, false, now);
      return true;
    }
    if (a.t === 'ink' && s === g.drawer) {
      if (typeof a.p !== 'string' || !STROKE_RE.test(a.p)) return false;
      const pts = a.p.slice(0, -1).split(';').map((xy) => xy.split(',').map(Number));
      if (g.points + pts.length > DRAW_MAX_POINTS) return false;
      g.points += pts.length;
      const stroke = { start: a.c === 1, pts };
      g.strokes.push(stroke);
      g.patch = { to: other(s), data: { round: g.round, stroke } }; // only the guesser needs the new line
      return true;
    }
    if (a.t === 'clear' && s === g.drawer) {
      g.strokes = [];
      g.points = 0;
      return true;
    }
    if (a.t === 'guess' && s !== g.drawer) {
      if (!Number.isInteger(a.i) || a.i < 0 || a.i >= g.options.length || g.tried.includes(a.i)) return false;
      if (g.options[a.i] === g.word) {
        GAMES.draw.reveal(g, true, now);
      } else {
        g.tried.push(a.i);
        if (g.tried.length >= 3) GAMES.draw.reveal(g, false, now);
      }
      return true;
    }
    return false;
  },
  view(g, s, now) {
    const drawing = s === g.drawer;
    const shown = g.phase === 'reveal' || g.over;
    return {
      you: s,
      round: g.round,
      total: DRAW_ROUNDS,
      match: g.starter,
      phase: g.phase,
      drawer: drawing,
      word: drawing || shown ? g.word : null,
      options: drawing ? null : g.options,
      tried: g.tried,
      solved: g.solved,
      gain: g.gain,
      team: g.team,
      strokes: g.strokes,
      over: g.over,
      left: g.phase === 'draw' ? Math.max(0, g.deadline - now) : 0,
      limit: DRAW_MS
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
