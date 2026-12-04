/* Сканер по правилам Осипова.
 * Вход: структура бумаги из universe.json (развороты по таймфреймам M, W, D).
 * Каждый разворот: [индекс бара, тип, цена по тени, цена по телу, RSI], тип 1 — максимум, -1 — минимум,
 * ±2 — текущий экстремум, ещё не подтверждённый разворотом. tf.r — RSI(14) последних 5 свечей.
 * Все детекторы написаны для покупки; для шорта цены зеркалятся (умножаются на -1).
 */
(function (root) {
  "use strict";

  var SETUPS = {
    breakK: "Слом: коррекция = импульс → ретест",
    breakN: "Слом: импульс не обновил → ретест",
    prevHigh: "Ретест предыдущего максимума",
    line: "Линия поддержки, 3-е касание",
    flatLow: "Флет: от нижней границы",
    flatRetest: "Флет: выход + ретест накопления",
    third: "Накопление у уровня: пробой с 3-го раза",
    dbl: "Двойное дно → ретест шеи"
  };
  var SETUPS_SHORT = {
    breakK: "Слом: коррекция = импульс → ретест",
    breakN: "Слом: импульс не обновил → ретест",
    prevHigh: "Ретест предыдущего минимума",
    line: "Линия сопротивления, 3-е касание",
    flatLow: "Флет: от верхней границы",
    flatRetest: "Флет: выход вниз + ретест",
    third: "Накопление у уровня: пробой вниз с 3-го раза",
    dbl: "Двойная вершина → ретест шеи"
  };

  // ---------- представление в «пространстве покупки»
  function view(tf, sgn) {
    if (!tf || !tf.p || !tf.p.length) return null;
    var p = tf.p.map(function (x) {
      return { i: x[0], t: sgn * Math.sign(x[1]), tent: Math.abs(x[1]) === 2, w: sgn * x[2], b: sgn * x[3], r: mr(x[4], sgn) };
    });
    var lb = tf.lb, pb = tf.pb;
    var bar = function (b) { return sgn > 0 ? { o: b[0], h: b[1], l: b[2], c: b[3] } : { o: -b[0], h: -b[2], l: -b[1], c: -b[3] }; };
    return { p: p, a: tf.a, n: tf.n, P: sgn * lb[3], last: bar(lb), prev: bar(pb), cp: tf.cp || [], sgn: sgn,
      r: (tf.r || []).map(function (x) { return mr(x, sgn); }) };
  }
  // RSI в «пространстве покупки»: для шорта перекупленность (70) становится перепроданностью (30)
  function mr(x, sgn) { return x == null ? NaN : sgn > 0 ? x : 100 - x; }

  // ---------- RSI (урок «RSI»): 30 / 70, середина — «зона неинтересно»
  // exit — выход из перепроданности: пересечение 30 снизу вверх за последние 3 свечи (для шорта — 70 сверху вниз);
  // conv — конвергенция у минимумов: цена обновила минимум, RSI — нет, первый минимум был в перепроданности
  // (для шорта — дивергенция у максимумов); div — дивергенция против позиции: повод зафиксировать вручную.
  function rsiInfo(v) {
    var r = v.r || [], now = r[r.length - 1], o = { now: now, exit: false, os: false, ob: false, conv: false, div: false };
    if (!isFinite(now)) return o;
    o.os = now < 30; o.ob = now > 70;
    for (var k = Math.max(1, r.length - 3); k < r.length; k++) if (r[k - 1] < 30 && r[k] >= 30) o.exit = true;
    if (now < 30) o.exit = false;
    var lows = v.p.filter(function (x) { return x.t < 0 && isFinite(x.r); }).slice(-2);
    if (lows.length === 2 && lows[1].w < lows[0].w && lows[1].r > lows[0].r + 2 && lows[0].r < 35) o.conv = true;
    var highs = v.p.filter(function (x) { return x.t > 0 && isFinite(x.r); }).slice(-2);
    if (highs.length === 2 && highs[1].w > highs[0].w && highs[1].r < highs[0].r - 2 && highs[0].r > 65) o.div = true;
    return o;
  }
  var real = function (v, x) { return v.sgn * x; };

  // ---------- тренд по правилу четырёх точек
  // 3 последних разворота (включая текущий экстремум) + текущая цена.
  function trend(v) {
    if (!v || v.p.length < 3) return "flat";
    var p = v.p, A = v.a, last = p[p.length - 1];
    var inImpulse = last.tent && Math.abs(last.w - v.P) < 1.0 * A;
    var pts;
    if (inImpulse) {
      var conf = p.slice(0, -1).slice(-3);
      pts = conf.map(function (x) { return { t: x.t, w: x.w }; }).concat([{ t: last.t, w: v.P }]);
    } else {
      pts = p.slice(-3).map(function (x) { return { t: x.t, w: x.w }; }).concat([{ t: -last.t, w: v.P }]);
    }
    var H = pts.filter(function (x) { return x.t > 0; }).map(function (x) { return x.w; });
    var L = pts.filter(function (x) { return x.t < 0; }).map(function (x) { return x.w; });
    if (H.length < 2 || L.length < 2) return "flat";
    var tol = 0.25 * A;
    var hu = H[1] - H[0] > tol, hd = H[0] - H[1] > tol, lu = L[1] - L[0] > tol, ld = L[0] - L[1] > tol;
    if (hu && lu) return "up";
    if (hd && ld) return "down";
    return "flat";
  }
  // Фаза текущего движения: импульс по тренду или коррекция
  function phase(v) {
    var last = v.p[v.p.length - 1];
    if (last.tent && Math.abs(last.w - v.P) < 1.0 * v.a) return last.t > 0 ? "impulseUp" : "impulseDown";
    return last.t > 0 ? "corrDown" : "corrUp";
  }

  // ---------- вспомогательное
  function nextResistance(v, above, minDist) {
    // ближайший максимум (по телу) выше уровня
    var best = Infinity;
    v.p.forEach(function (x) { if (x.t > 0 && x.b > above + minDist && x.b < best) best = x.b; });
    v.p.forEach(function (x) { if (x.t > 0 && x.w > above + minDist && x.w < best) best = x.w; });
    return isFinite(best) ? best : NaN;
  }
  function zoneStatus(v, level, tolUp, tolDown) {
    var d = (v.P - level) / v.a; // в ATR: >0 цена выше уровня
    if (d >= -tolDown && d <= tolUp) return { z: "in", d: d };
    if (d > tolUp && d <= tolUp + 4) return { z: "near", d: d };
    return { z: "far", d: d };
  }
  function trigger(v, level) {
    var res = [];
    var L = v.last, A = v.a;
    if (isFinite(level) && L.l < level - 0.05 * A && L.c > level) res.push("ложный пробой одной свечой");
    if (isFinite(level) && v.prev.l < level - 0.05 * A && v.prev.c < level && L.c > level && L.c > L.o) res.push("ложный пробой двумя свечами");
    return res.concat(candlesFor(v.cp, v.sgn));
  }
  // ---------- прайс экшен: свечные модели (урок «Прайс экшен»)
  // код из данных: имя + «+» (бычья) / «-» (медвежья); доджи и волчок — нейтральные
  var CANDLES = {
    "pin+": "пинбар", "pin-": "пинбар", "eng+": "поглощение", "eng-": "поглощение", "har+": "харами", "har-": "харами",
    "ham+": "молот", "hang-": "повешенный", "ihm+": "перевёрнутый молот", "star-": "падающая звезда",
    "ms+": "утренняя звезда", "es-": "вечерняя звезда", "twz+": "пинцет", "twz-": "пинцет",
    "3in+": "три внутри вверх", "3in-": "три внутри вниз", "mar+": "бычий марибозу", "mar-": "медвежий марибозу",
    "3ws+": "три белых солдата", "3bc-": "три чёрных вороны", "doji": "доджи", "top": "волчок"
  };
  // модели в нашу сторону (для шорта — медвежьи)
  function candlesFor(cp, sgn) {
    return (cp || []).filter(function (c) { var z = c.slice(-1); return (z === "+" && sgn > 0) || (z === "-" && sgn < 0); })
      .map(function (c) { return CANDLES[c] || c; });
  }
  function candlesAgainst(cp, sgn) { return candlesFor(cp, -sgn); }
  function candlesNeutral(cp) { return (cp || []).filter(function (c) { return c === "doji" || c === "top"; }).map(function (c) { return CANDLES[c]; }); }

  // Сила тренда по волнам: признаки затухания стороны (урок «Прайс экшен»).
  // wv: [направление, длина/ATR, свечей, средн. тело/ATR]; side: +1 — быки (импульсы вверх), −1 — медведи.
  function exhaustion(wv, side) {
    var imp = (wv || []).filter(function (w) { return w[0] === side; }).slice(-2);
    var cor = (wv || []).filter(function (w) { return w[0] === -side; }).slice(-2);
    var f = [];
    if (imp.length === 2) {
      var a = imp[0], b = imp[1];
      if (b[1] < 0.85 * a[1]) f.push("импульсы короче");
      if (b[1] / b[2] < 0.8 * (a[1] / a[2])) f.push("импульсы положе");
      if (b[3] < 0.8 * a[3]) f.push("свечи импульсов мельче");
    }
    if (cor.length === 2) {
      var c = cor[0], d = cor[1];
      if (d[1] / d[2] > 1.25 * (c[1] / c[2])) f.push("коррекции круче");
      if (d[3] > 1.25 * c[3]) f.push("свечи коррекций крупнее");
    }
    return f;
  }
  // Кто контролирует рынок и затухает ли тренд — с точки зрения нашей стороны (sgn)
  function paInfo(tf, sgn) {
    if (!tf) return null;
    var own = exhaustion(tf.wv, sgn), opp = exhaustion(tf.wv, -sgn);
    var bb = tf.bb == null ? NaN : (sgn > 0 ? tf.bb : 1 - tf.bb);
    var ch = tf.ch || null;
    if (ch && sgn < 0) ch = ch === "strong+" ? "strong-" : ch === "strong-" ? "strong+" : ch;
    return { own: own, opp: opp, ctrl: !isFinite(bb) ? "" : bb >= 0.6 ? "our" : bb <= 0.4 ? "their" : "balance", bb: bb, ch: ch,
      fav: candlesFor(tf.cp, sgn), against: candlesAgainst(tf.cp, sgn), neutral: candlesNeutral(tf.cp) };
  }
  var CH_TEXT = { "strong+": "свеча силы в нашу сторону", "strong-": "свеча силы против нас", vol: "большое тело и длинные тени: высокая волатильность",
    indec: "маленькое тело, большие тени: нерешительность", quiet: "маленькая свеча: нет интереса" };
  function paTags(t, tf, sgn) {
    var ok = [], warn = [], x = paInfo(t[tf], sgn);
    if (!x) return { ok: ok, warn: warn };
    var us = sgn > 0 ? "покупатели" : "продавцы", them = sgn > 0 ? "продавцы" : "покупатели";
    if (x.opp.length >= 2) ok.push(them + " выдыхаются");
    if (x.own.length >= 3) warn.push(us + " слабеют: " + x.own.join(", "));
    if (x.ctrl === "our") ok.push("контроль у " + (sgn > 0 ? "быков" : "медведей"));
    else if (x.ctrl === "their") warn.push("контроль у " + (sgn > 0 ? "медведей" : "быков"));
    if (x.ch === "strong-") warn.push("свеча силы против нас");
    if (x.neutral.length) warn.push(x.neutral.join(", ") + ": неопределённость — не сигнал");
    if (x.against.length) warn.push("против нас: " + x.against.join(", "));
    return { ok: ok, warn: warn, info: x };
  }
  // ---------- фундамент (урок «Фундамент»): то, что автор смотрит под графиком Finviz
  // f: {b: бета, sf: short float %, tp: цель аналитиков, na: число аналитиков, eg: ожид. рост EPS (доля),
  //     rg: рост выручки г/г (доля), eq: EPS по кварталам, rq: выручка по кварталам (млрд $), sq: акции (млн)}
  function yoy(arr) { return arr && arr.length >= 5 && isFinite(arr[0]) && isFinite(arr[4]) && arr[0] !== 0 ? (arr[4] - arr[0]) / Math.abs(arr[0]) : NaN; }
  function fundInfo(t, sgn) {
    var f = t.f;
    if (!f) return null;
    var epsY = yoy(f.eq), revY = isFinite(f.rg) ? f.rg : yoy(f.rq), shY = yoy(f.sq);
    var epsUp = (isFinite(epsY) && epsY > 0) || f.eg >= 0.2, epsDown = isFinite(epsY) && epsY < 0 && !(f.eg > 0);
    var revUp = isFinite(revY) && revY > 0, revDown = isFinite(revY) && revY < 0;
    var ok = [], warn = [], long = sgn > 0;
    if (isFinite(f.b)) { if (f.b < 1) warn.push("бета " + f.b.toFixed(2) + " < 1: ходит медленно"); else ok.push("бета " + f.b.toFixed(2)); }
    if (long) {
      if (epsUp) ok.push("EPS растёт" + (f.eg >= 0.2 ? " (ожидают +" + Math.round(f.eg * 100) + "%)" : ""));
      else if (epsDown) warn.push("EPS падает — в лонг осторожно");
      if (revUp) ok.push("выручка растёт"); else if (revDown) warn.push("выручка падает");
      if (isFinite(f.sf) && f.sf >= 10) ok.push("short float " + f.sf + "%: топливо для роста");
    } else {
      if (epsDown) ok.push("EPS падает"); else if (epsUp) warn.push("EPS растёт — шорт против фундамента");
      if (revDown) ok.push("выручка падает"); else if (revUp) warn.push("выручка растёт");
      if (isFinite(f.sf) && f.sf >= 10) warn.push("short float " + f.sf + "%: риск шорт-сквиза");
    }
    if (isFinite(shY)) { if (shY <= -0.01) ok.push(long ? "байбэк (акций меньше)" : ""); else if (shY >= 0.03) (long ? warn : ok).push("допэмиссия +" + Math.round(shY * 100) + "% акций"); }
    var up = isFinite(f.tp) && t.px > 0 ? f.tp / t.px - 1 : NaN;
    return { ok: ok.filter(Boolean), warn: warn, fav: long ? (epsUp && !revDown) : (epsDown || revDown), betaLow: isFinite(f.b) && f.b < 1,
      epsY: epsY, revY: revY, shY: shY, up: up, f: f, epsUp: epsUp };
  }

  // ---------- круглая цифра (финальный урок): шаг зависит от цены — у бумаги за 11 $ круглые 11 и 11,5, за 300 $ — 300, 310
  function roundStep(px) {
    var steps = [0.1, 0.25, 0.5, 1, 2.5, 5, 10, 25, 50, 100], x = px / 20, st = steps[0];
    steps.forEach(function (q) { if (q <= x) st = q; });
    return st;
  }
  function roundNear(lvl, A) {
    if (!isFinite(lvl) || !(lvl > 0)) return null;
    var st = roundStep(lvl), r = Math.round(lvl / st) * st;
    return Math.abs(lvl - r) <= 0.1 * st ? +r.toFixed(2) : null;   // ±0,5% цены: «300 → 301–302» у автора
  }
  // ---------- скользящие (финальный урок): снизу — тенденция вверх, сверху — вниз; пересечение 50 и 200 — точка входа
  var LOWER = { M: "W", W: "D", D: "H4" };
  function maName(k) { return k === "e200" ? "EMA 200" : "SMA " + k.slice(1); }
  function maTags(t, tf, sgn) {
    var ok = [], warn = [], d = t[tf], ma = (d && d.ma) || {}, px = t.px;
    if (isFinite(ma.s200) && isFinite(ma.s50) && px > 0) {
      var up = px > ma.s200 && ma.s50 > ma.s200, dn = px < ma.s200 && ma.s50 < ma.s200;
      if (sgn > 0 ? up : dn) ok.push("скользящие " + (sgn > 0 ? "снизу" : "сверху") + ": тенденция за нас");
      else if (sgn > 0 ? dn : up) warn.push("скользящие " + (sgn > 0 ? "сверху" : "снизу") + ": тенденция против нас");
    }
    if (ma.x && ma.x[1] <= 20) {
      var golden = ma.x[0] > 0;
      (golden === (sgn > 0) ? ok : warn).push((golden ? "50-я пересекла 200-ю вверх" : "50-я пересекла 200-ю вниз") + " " + (ma.x[1] ? ma.x[1] + " св. назад" : "на последней свече"));
    }
    return { ok: ok, warn: warn };
  }

  // Структурные факторы слияния: каждый ≈ +15–20% к вероятности, 100% не бывает
  function confluence(t, tf, sgn, h, rsi, pa, mt) {
    var tfd = t[tf], lvl = h.lvl, A = tfd.a;
    var near = function (ma, label) { return Object.keys(ma || {}).filter(function (k) { return k !== "x" && isFinite(ma[k]) && isFinite(lvl) && Math.abs(ma[k] - lvl) <= 0.6 * A; })
      .map(function (k) { return maName(k) + label; }); };
    // скопление скользящих ищем и на младшем ТФ: «может, здесь нет, а на младшем их целый сгусток»
    var lo = LOWER[tf], maNear = near(tfd.ma, "").concat(lo && t[lo] ? near(t[lo].ma, " (" + (lo === "M" ? "MN" : lo) + ")") : []);
    var rn = roundNear(lvl, A);
    var f = [
      { k: "level", t: "Ключевой уровень: цена в зоне", ok: h.zs.z === "in" },
      { k: "round", t: "Уровень у круглой цифры", ok: rn != null, d: rn != null ? "≈ " + rn : "" },
      { k: "candle", t: "Свеча-сигнал на уровне", ok: h.trg.length > 0, d: h.trg.join(", ") },
      { k: "trend", t: "Тренд в нашу сторону (MN или W)", ok: trend(view(t.M, sgn)) === "up" || trend(view(t.W, sgn)) === "up" },
      { k: "space", t: "Свободное пространство до цели (R:R ≥ 3)", ok: h.pl.rr >= 3 },
      { k: "ma", t: "Скользящие: рядом с уровнем или пересечение 50/200 за нас", ok: maNear.length > 0 || (mt && mt.ok.some(function (x) { return /пересекла/.test(x); })),
        d: maNear.concat(mt ? mt.ok.filter(function (x) { return /пересекла/.test(x); }) : []).join(", ") },
      { k: "rsi", t: "Подтверждение RSI", ok: rsi.ok.length > 0, d: rsi.ok.join(", ") },
      { k: "pa", t: "Прайс экшен за нас (контроль или противник выдыхается)", ok: pa.ok.length > 0, d: pa.ok.join(", ") }
    ];
    var fu = fundInfo(t, sgn);
    if (fu) f.push({ k: "fund", t: "Фундамент за нас (EPS, выручка; бета не ниже 1)", ok: fu.fav && !fu.betaLow, d: fu.ok.join(", ") });
    return { n: f.filter(function (x) { return x.ok; }).length, of: f.length, f: f };
  }

  function plan(v, entry, stop, take, k80) {
    var t80 = entry + (take - entry) * (k80 || 0.8);
    var rr = (t80 - entry) / (entry - stop);
    return { entry: real(v, entry), stop: real(v, stop), take: real(v, t80), level: real(v, take), rr: isFinite(rr) && rr > 0 ? rr : NaN };
  }

  // ---------- детекторы (всё в пространстве покупки)
  // 1–2. Слом: ...H_a, L_a, H_b, L0, H_c(> H_b), [L_d] — ретест уровня H_b
  function detBreak(v, cfg) {
    var p = v.p, out = [];
    for (var j = Math.max(3, p.length - 4); j < p.length - 1; j++) {
      var Ha = p[j - 3], La = p[j - 2], Hb = p[j - 1], L0 = p[j], Hc = p[j + 1];
      if (!(Ha.t > 0 && La.t < 0 && Hb.t > 0 && L0.t < 0 && Hc.t > 0)) continue;
      if (!(Hb.w < Ha.w - 0.25 * v.a)) continue;        // до слома структура нисходящая
      if (!(Hc.w > Hb.w + 0.25 * v.a)) continue;        // коррекция стала больше импульса — слом
      var rest = p.slice(j + 2);
      if (rest.length > 1) continue;                     // после слома не больше одного разворота
      if (rest.length === 1 && !(rest[0].t < 0 && rest[0].w > L0.w)) continue;
      if (v.P <= L0.w) continue;
      var level = Hb.b;
      var zs = zoneStatus(v, level, cfg.tol, 0.6);
      if (zs.z === "far") continue;
      if (phase(v) !== "corrDown" && zs.z !== "in") continue;
      var stop = Math.min(v.P, level, v.last.l) - cfg.stopAtr * v.a;
      var take = nextResistance(v, level, 1.5 * v.a);
      if (!isFinite(take)) take = Hc.w;
      var kind = L0.w > La.w + 0.25 * v.a ? "breakN" : "breakK";
      out.push({ k: kind, zs: zs, pl: plan(v, level, stop, take), lvl: real(v, level), trg: zs.z === "in" ? trigger(v, level) : [],
        why: kind === "breakN" ? "импульс не обновил минимум, затем слом; ретест уровня слома" : "коррекция больше последнего импульса — слом; ретест уровня слома" });
    }
    return out;
  }

  // 3. Ретест предыдущего максимума: тренд вверх, H_prev, L, H_last(> H_prev), сейчас коррекция к H_prev
  function detPrevHigh(v, cfg) {
    var p = v.p, n = p.length;
    if (n < 3 || trend(v) !== "up" || phase(v) !== "corrDown") return [];
    var Hl = p[n - 1], L = p[n - 2], Hp = p[n - 3];
    if (!(Hl.t > 0 && L.t < 0 && Hp.t > 0 && Hl.w > Hp.w + 0.5 * v.a)) return [];
    var retr = (Hl.w - v.P) / (Hl.w - L.w);
    if (retr > 0.618) return [];
    var level = Hp.b;
    var zs = zoneStatus(v, level, cfg.tol, 0.6);
    if (zs.z === "far") return [];
    var stop = Math.min(v.P, level, v.last.l) - cfg.stopAtr * v.a;
    return [{ k: "prevHigh", zs: zs, pl: plan(v, level, stop, Hl.w), lvl: real(v, level), trg: zs.z === "in" ? trigger(v, level) : [],
      why: "восходящая структура, коррекция к пробитому максимуму (" + Math.round(retr * 100) + "% от импульса)" }];
  }

  // 4. Линия поддержки по двум повышающимся минимумам, цена у линии
  function detLine(v, cfg) {
    var p = v.p, n = p.length;
    if (n < 4 || phase(v) !== "corrDown" || trend(v) !== "up") return [];
    var lows = p.filter(function (x) { return x.t < 0 && !x.tent; }).slice(-2);
    if (lows.length < 2 || !(lows[1].w > lows[0].w + 0.5 * v.a) || lows[1].i === lows[0].i) return [];
    var slope = (lows[1].w - lows[0].w) / (lows[1].i - lows[0].i);
    var lineNow = lows[1].w + slope * (v.n - 1 - lows[1].i);
    var zs = zoneStatus(v, lineNow, cfg.tol, 0.4);
    if (zs.z === "far") return [];
    var top = p[n - 1].t > 0 ? p[n - 1].w : nextResistance(v, v.P, v.a);
    var stop = Math.min(v.P, lineNow, v.last.l) - cfg.stopAtr * v.a;
    return [{ k: "line", zs: zs, pl: plan(v, lineNow, stop, top), lvl: real(v, lineNow), trg: zs.z === "in" ? trigger(v, lineNow) : [],
      why: "линия поддержки по двум повышающимся минимумам, третье касание" }];
  }

  // Ищем флет в окне разворотов: максимумы и минимумы держатся в коридоре
  function findFlat(ptsAll, A) {
    var pts = ptsAll.filter(function (x) { return !x.tent; });
    var H = pts.filter(function (x) { return x.t > 0; }), L = pts.filter(function (x) { return x.t < 0; });
    if (H.length < 2 || L.length < 2) return null;
    var hs = H.map(function (x) { return x.w; }), ls = L.map(function (x) { return x.w; });
    var top = Math.max.apply(null, hs), bot = Math.min.apply(null, ls), hgt = top - bot;
    if (hgt < 3 * A) return null;
    var hSpread = top - Math.min.apply(null, hs), lSpread = Math.max.apply(null, ls) - bot;
    if (hSpread > 0.35 * hgt || lSpread > 0.35 * hgt) return null;
    var tn = ptsAll.filter(function (x) { return x.tent; })[0];
    if (tn && (tn.w > top + 0.5 * A || tn.w < bot - 0.5 * A)) return null;
    return { top: top, bot: bot, h: hgt, topB: Math.max.apply(null, H.map(function (x) { return x.b; })), botB: Math.min.apply(null, L.map(function (x) { return x.b; })) };
  }

  // 5. Флет: от нижней границы
  function detFlatLow(v, cfg) {
    var p = v.p;
    if (p.length < 4) return [];
    var f = findFlat(p.slice(-6), v.a) || findFlat(p.slice(-5), v.a);
    if (!f) return [];
    if (v.P > f.bot + 0.25 * f.h || v.P < f.bot - 0.6 * v.a) {
      var zsF = zoneStatus(v, f.botB, cfg.tol, 0.6);
      if (zsF.z !== "near") return [];
    }
    var level = f.botB;
    var zs = zoneStatus(v, level, Math.max(cfg.tol, 0.25 * f.h / v.a), 0.6);
    if (zs.z === "far") return [];
    var stop = Math.min(f.bot, v.last.l) - cfg.stopAtr * v.a;
    return [{ k: "flatLow", zs: zs, pl: plan(v, Math.max(level, Math.min(v.P, level + 0.25 * f.h)), stop, f.topB), lvl: real(v, level), trg: zs.z === "in" ? trigger(v, f.bot) : [],
      why: "боковик высотой " + (f.h / v.a).toFixed(1) + " ATR, цена у нижней границы" }];
  }

  // 6. Флет: выход вверх + ретест верхней границы
  function detFlatRetest(v, cfg) {
    var p = v.p, n = p.length;
    if (n < 5) return [];
    var last = p[n - 1];
    var brk = last.t > 0 ? last : (n >= 2 && p[n - 2].t > 0 ? p[n - 2] : null);
    if (!brk) return [];
    var k = p.indexOf(brk);
    var f = findFlat(p.slice(Math.max(0, k - 5), k), v.a) || findFlat(p.slice(Math.max(0, k - 4), k), v.a);
    if (!f || !(brk.w > f.top + 1 * v.a)) return [];
    if (v.P < f.top - 0.8 * v.a) return [];
    var level = f.topB;
    var zs = zoneStatus(v, level, cfg.tol, 0.6);
    if (zs.z === "far") return [];
    var stop = Math.min(v.P, level, v.last.l) - cfg.stopAtr * v.a;
    var take = Math.max(brk.w, f.top + f.h);
    return [{ k: "flatRetest", zs: zs, pl: plan(v, level, stop, take), lvl: real(v, level), trg: zs.z === "in" ? trigger(v, level) : [],
      why: "выход из накопления и возврат к его верхней границе" }];
  }

  // 7. Накопление у уровня: два теста одного максимума, минимумы растут — ждём пробой с 3-го раза
  function detThird(v, cfg) {
    var p = v.p, n = p.length;
    if (n < 5) return [];
    var H = p.filter(function (x) { return x.t > 0; }).slice(-2);
    if (H.length < 2) return [];
    var h1 = H[0], h2 = H[1];
    if (Math.abs(h1.w - h2.w) > 0.75 * v.a) return [];
    var level = Math.max(h1.w, h2.w), levelB = Math.max(h1.b, h2.b);
    var lowsBetween = p.filter(function (x) { return x.t < 0 && x.i > h1.i; });
    var lowsBefore = p.filter(function (x) { return x.t < 0 && x.i < h1.i; });
    if (!lowsBetween.length || !lowsBefore.length) return [];
    var accLow = Math.min.apply(null, lowsBetween.map(function (x) { return x.w; }));
    var pre = lowsBefore[lowsBefore.length - 1];
    if (!(accLow > pre.w + 0.5 * v.a)) return [];        // восходящая структура: минимумы растут
    if (v.P > level + 0.5 * v.a || v.P < accLow - 0.6 * v.a) return [];
    var d = (level - v.P) / v.a;
    var zs = { z: d <= cfg.tol + 0.5 ? "in" : d <= 4 ? "near" : "far", d: -d };
    if (zs.z === "far") return [];
    var pole = level - pre.w;
    var entry = level + 0.1 * v.a, stop = accLow - 0.25 * v.a;
    return [{ k: "third", zs: zs, pl: plan(v, entry, stop, level + pole, 0.8), lvl: real(v, levelB), trg: trigger(v, accLow),
      why: "два теста уровня, минимумы растут: ТВХ-1 ложный пробой низа накопления, ТВХ-2 пробой с 3-го раза" }];
  }

  // 8. Двойное дно: два минимума на одном уровне, шея пробита — ретест шеи
  function detDouble(v, cfg) {
    var p = v.p, n = p.length;
    if (n < 5) return [];
    for (var j = n - 4; j < n - 2; j++) {
      if (j < 1) continue;
      var Hpre = p[j - 1], L1 = p[j], N = p[j + 1], L2 = p[j + 2], B = p[j + 3];
      if (!(Hpre && L1 && N && L2 && Hpre.t > 0 && L1.t < 0 && N.t > 0 && L2.t < 0)) continue;
      if (Math.abs(L1.w - L2.w) > 0.75 * v.a || !(Hpre.w > N.w)) continue;
      var neck = N.b, hgt = N.w - Math.min(L1.w, L2.w);
      if (hgt < 2 * v.a) continue;
      var broke = B && B.t > 0 && B.w > N.w + 0.5 * v.a;
      if (!broke) continue;
      var zs = zoneStatus(v, neck, cfg.tol, 0.6);
      if (zs.z === "far") continue;
      var stop = Math.min(v.P, neck, v.last.l) - cfg.stopAtr * v.a;
      return [{ k: "dbl", zs: zs, pl: plan(v, neck, stop, N.w + hgt), lvl: real(v, neck), trg: zs.z === "in" ? trigger(v, neck) : [],
        why: "двойное дно, шея пробита; тейк — высота фигуры" }];
    }
    return [];
  }

  var DETECTORS = { breakK: detBreak, breakN: detBreak, prevHigh: detPrevHigh, line: detLine, flatLow: detFlatLow, flatRetest: detFlatRetest, third: detThird, dbl: detDouble };

  // Подсказки RSI для находки: rsi.ok — доп. подтверждения входа, rsi.warn — предупреждения
  function rsiTags(t, tf, sgn) {
    var ok = [], warn = [], e = rsiInfo(view(t[tf], sgn)), w = rsiInfo(view(t.W, sgn)), m = rsiInfo(view(t.M, sgn));
    var long = sgn > 0;
    if (e.exit) ok.push(long ? "RSI вышел из перепроданности" : "RSI вышел из перекупленности");
    if (e.conv) ok.push(long ? "RSI конвергенция" : "RSI дивергенция у максимумов");
    if (e.os) warn.push(long ? "RSI в перепроданности: ждём выхода через 30" : "RSI в перекупленности: ждём выхода через 70");
    if (tf !== "H4" && t.H4) {  // автор ищет RSI-входы на H4: выход из зоны там — ранний сигнал для дневного сетапа
      var h4 = rsiInfo(view(t.H4, sgn));
      if (h4.exit) ok.push(long ? "H4: RSI вышел из перепроданности" : "H4: RSI вышел из перекупленности");
      if (h4.conv) ok.push(long ? "H4: RSI конвергенция" : "H4: RSI дивергенция у максимумов");
      if (h4.ob) ok.push(long ? "H4 в перекупленности: идут активные покупки" : "H4 в перепроданности: идут активные продажи");
    }
    var hiW = long ? "перекупленности" : "перепроданности";
    if (w.ob && m.ob && rsiInfo(view(t.D, sgn)).ob) warn.push("все ТФ в " + hiW + ": продолжение 50/50");
    else if (w.ob || m.ob) warn.push((m.ob ? "MN" : "W") + " в " + hiW + ": ближе к фиксации, чем ко входу");
    // финальный урок: месяц в перекупленности — «покупать уже нечего», ищем продажу после технического разворота
    if (m.os) ok.push(long ? "MN в перепроданности: продавать уже нечего" : "MN в перекупленности: покупать уже нечего — ищем продажу");
    return { ok: ok, warn: warn, now: isFinite(e.now) ? (long ? e.now : 100 - e.now) : null };
  }

  function daysTo(d, today) {
    if (!d) return NaN;
    return Math.round((new Date(d + "T00:00:00Z") - new Date(today + "T00:00:00Z")) / 864e5);
  }

  /* cfg: {tf:'H4'|'D'|'W', dirs:['long','short'], setups:{key:true}, tol:0.75, stopAtr:0.5,
           mnFilter:true, wFilter:true, earnDays:14, earnExclude:true, minRR:2, zones:['in','near'],
           minCap:10, sector:'', today:'YYYY-MM-DD', minCf:0} */
  function scanTicker(t, cfg) {
    var res = [];
    var dirs = cfg.dirs || ["long"];
    dirs.forEach(function (dir) {
      var sgn = dir === "long" ? 1 : -1;
      var v = view(t[cfg.tf], sgn);
      if (!v || !(v.a > 0)) return;
      var mT = trend(view(t.M, sgn)), wT = trend(view(t.W, sgn));
      if (cfg.mnFilter && mT === "down") return;           // против месячного тренда не торгуем
      if (cfg.wFilter && (cfg.tf === "D" || cfg.tf === "H4") && wT === "down") return;
      var seen = {};
      Object.keys(DETECTORS).forEach(function (key) {
        if (!cfg.setups[key]) return;
        var fn = DETECTORS[key];
        if (seen[fn.name]) return;
        seen[fn.name] = 1;
        fn(v, cfg).forEach(function (h) {
          if (!cfg.setups[h.k]) return;
          if (cfg.zones.indexOf(h.zs.z) < 0) return;
          if (cfg.minRR && !(h.pl.rr >= cfg.minRR)) return;
          var ed = daysTo(t.e, cfg.today);
          if (cfg.earnExclude && isFinite(ed) && ed >= 0 && ed <= cfg.earnDays) return;
          if (cfg.noGap && t.D && t.D.gp > 0.15) return;        // ходит гэпами: уровни пробивает открытием
          var fu = fundInfo(t, sgn);
          if (cfg.betaMin && fu && fu.betaLow) return;          // автор: где бета меньше единицы — не торгуем
          var rs = rsiTags(t, cfg.tf, sgn), pa = paTags(t, cfg.tf, sgn), mt = maTags(t, cfg.tf, sgn);
          var cf = confluence(t, cfg.tf, sgn, h, rs, pa, mt);
          if (cfg.minCf && cf.n < cfg.minCf) return;
          res.push({
            s: t.s, n: t.n, sec: t.sec, mc: t.mc, px: t.px, dir: dir, tf: cfg.tf, k: h.k,
            name: (dir === "long" ? SETUPS : SETUPS_SHORT)[h.k], why: h.why, zone: h.zs.z, dAtr: h.zs.d,
            entry: h.pl.entry, stop: h.pl.stop, take: h.pl.take, level: h.lvl, takeLevel: h.pl.level, rr: h.pl.rr,
            trg: h.trg, mT: mT, wT: wT, e: t.e || null, eDays: ed, atr: t[cfg.tf].a, rsi: rs, pa: { ok: pa.ok.concat(mt.ok), warn: pa.warn.concat(mt.warn) }, cf: cf, fu: fu ? { ok: fu.ok, warn: fu.warn, up: fu.up } : null
          });
        });
      });
    });
    return res;
  }

  function scan(universe, cfg) {
    var out = [];
    universe.forEach(function (t) {
      if (cfg.minCap && t.mc < cfg.minCap) return;
      if (cfg.sector && t.sec !== cfg.sector) return;
      try { out = out.concat(scanTicker(t, cfg)); } catch (e) { /* пропускаем битую запись */ }
    });
    var zr = { in: 0, near: 1, far: 2 };
    out.sort(function (a, b) {
      return (zr[a.zone] - zr[b.zone]) || (b.cf.n - a.cf.n) || ((b.trg.length > 0) - (a.trg.length > 0)) || ((b.rr || 0) - (a.rr || 0));
    });
    return out;
  }

  var api = { scan: scan, scanTicker: scanTicker, trend: trend, view: view, phase: phase, rsiInfo: rsiInfo, rsiTags: rsiTags, paInfo: paInfo, paTags: paTags, fundInfo: fundInfo, maTags: maTags, roundNear: roundNear, candlesFor: candlesFor, CANDLES: CANDLES, CH_TEXT: CH_TEXT, SETUPS: SETUPS, SETUPS_SHORT: SETUPS_SHORT };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.OsipovScanner = api;
})(this);
