(function () {
"use strict";
/* ======================= справочники ======================= */
var SC = window.OsipovScanner;
var JSETUP = {
  breakK: "Слом: коррекция = импульс → ретест",
  breakN: "Слом: импульс не обновил → ретест",
  prevHigh: "Ретест предыдущего максимума / минимума",
  line: "Линия поддержки / сопротивления, 3-е касание",
  flatLow: "Флет: от границы",
  flatRetest: "Флет: выход + ретест накопления",
  third: "Пробой с 3-го раза (ложный пробой / пробой / ретест)",
  dbl: "Двойное дно / вершина"
};
var SETUPS = Object.keys(JSETUP).map(function (k) { return JSETUP[k]; }).concat(["Отскок от сильного уровня", "Голова и плечи", "Флаг / вымпел", "Другое"]);
var TRIGGERS = ["Ложный пробой одной свечой", "Ложный пробой двумя свечами", "Харами", "Поглощение",
  "Отскок: пинбар (нужно подтверждение младшим ТФ)", "Отскок: две свечи (нужно подтверждение младшим ТФ)",
  "Пробой: закрытие свечи над уровнем", "Ретест пробитого уровня", "Слом структуры на младшем ТФ",
  "Молот / перевёрнутый молот (лучше с подтверждающей свечой)", "Утренняя / вечерняя звезда", "Пинцет", "Три внутри вверх / вниз",
  "Марибозу или три солдата (продолжение)"];
var CHECKS = [
  { g: "MN — тренд и зона", items: [
    { id: "c1", t: "Тренд по 4 точкам определён, сделка в его сторону (во флете — от границы к границе)", crit: 1 },
    { id: "c2", t: "Цена в коррекции, а не в импульсе", crit: 1 },
    { id: "c3", t: "Цена в зоне: ретест предыдущего максимума, нижняя граница флета или уровень слома" }] },
  { g: "W — подтверждение", items: [
    { id: "c4", t: "На неделе нет противоположной тенденции", crit: 1 },
    { id: "c5", t: "Есть слом, «импульс не обновил» или выход из флета с ретестом" }] },
  { g: "D — точка входа", items: [
    { id: "c6", t: "Есть паттерн: слом → ретест, 1-2-3, ГиП, двойное дно, пробой с 3-го раза" },
    { id: "c7", t: "Триггер есть и свеча закрылась", crit: 1 },
    { id: "c8", t: "Для отскока пинбаром или двумя свечами есть слом на младшем ТФ" },
    { id: "c16", t: "Прайс экшен: свеча-сигнал на уровне по контексту, своя сторона не слабеет; факторов слияния 3 и больше (уровень, свеча, тренд, запас хода, скользящие, RSI)" },
    { id: "c15", t: "Доп. подтверждение RSI по тренду: выход из перепроданности через 30 (шорт — из перекупленности через 70) или конвергенция; можно смотреть на H4" }] },
  { g: "Фильтры и риск", items: [
    { id: "c9", t: "Не середина флета", crit: 1 },
    { id: "c10", t: "Нет отчёта в ближайшие ~2 недели", crit: 1 },
    { id: "c17", t: "Фундамент: сегодня нет сильных новостей (ставка, ВВП, NFP, инфляция), не понедельник; EPS и выручка не против, бета не ниже 1; сектор не перегружен" },
    { id: "c11", t: "Ниже нет неотретестированного уровня, ради которого стоит подождать" },
    { id: "c12", t: "Стоп за ближайшим минимумом (при шорте — максимумом), не ближе, чем требует структура", crit: 1 },
    { id: "c13", t: "Тейк — следующий ценовой уровень или высота фигуры" },
    { id: "c14", t: "Спокойное состояние: не после серии плюсов и не «отыграться»" }] }
];
var STATUS = { open: "открыта", take: "тейк", stop: "стоп", be: "безубыток", manual: "вручную" };
var PSTATUS = { wait: "жду", alert: "сработал алерт", in: "вошёл", cancel: "отменён" };
var TREND = { up: "вверх", down: "вниз", flat: "флет" };

/* ======================= утилиты ======================= */
function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function num(v) { var n = parseFloat(String(v).replace(",", ".")); return isFinite(n) ? n : NaN; }
function fmt(n, d) { if (!isFinite(n)) return "—"; d = d == null ? 2 : d; return n.toLocaleString("ru-RU", { minimumFractionDigits: d, maximumFractionDigits: d }); }
function px(n) { if (!isFinite(n)) return "—"; return fmt(n, Math.abs(n) >= 1 ? 2 : 4); }
function money(n) { return isFinite(n) ? (n < 0 ? "−" : "") + "$" + fmt(Math.abs(n), 0) : "—"; }
function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function uid(p) { return p + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7); }
function lsGet(k, def) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* нет хранилища */ } }
function opts(list, sel) { return list.map(function (x) { return "<option" + (x === sel ? " selected" : "") + ">" + esc(x) + "</option>"; }).join(""); }
function daysTo(d) { if (!d) return NaN; return Math.round((new Date(d + "T00:00:00") - new Date(today() + "T00:00:00")) / 864e5); }
function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
var toastTimer;
function toast(msg) { var t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("on"); }, 3200); }
function kv(k, v, cls) { return '<div class="kv ' + (cls || "") + '"><div class="k">' + esc(k) + '</div><div class="v">' + v + "</div></div>"; }
function rsiHtml(r) {
  if (!r) return "";
  return r.ok.map(function (x) { return '<span class="tag up">' + esc(x) + "</span>"; }).concat(r.warn.map(function (x) { return '<span class="tag">' + esc(x) + "</span>"; })).join(" ");
}
function paHtml(r) {
  if (!r) return "";
  return r.ok.map(function (x) { return '<span class="tag up">' + esc(x) + "</span>"; }).concat(r.warn.map(function (x) { return '<span class="tag">' + esc(x) + "</span>"; })).join(" ");
}
function cfHtml(cf) {
  if (!cf) return "";
  return '<div class="small"><b>Факторы слияния: ' + cf.n + " из " + cf.of + '</b> <span class="muted">(каждый ≈ +15–20% к вероятности; 100% не бывает — стоп обязателен)</span></div><ul class="cf">' +
    cf.f.map(function (x) { return '<li class="' + (x.ok ? "pos" : "muted") + '">' + (x.ok ? "✓ " : "· ") + esc(x.t) + (x.ok && x.d ? ": " + esc(x.d) : "") + "</li>"; }).join("") + "</ul>";
}
// Прайс экшен по таймфреймам для панели бумаги
function paBlock(t) {
  var rows = ["M", "W", "D", "H4"].filter(function (k) { return t[k] && t[k].wv; }).map(function (k) {
    var x = SC.paInfo(t[k], 1), name = k === "M" ? "MN" : k;
    var ctrl = x.ctrl === "our" ? '<span class="tag up">быки</span>' : x.ctrl === "their" ? '<span class="tag down">медведи</span>' : x.ctrl ? '<span class="tag">равновесие</span>' : "";
    var bulls = x.own.length ? "быки слабеют (" + x.own.join(", ") + ")" : "", bears = x.opp.length ? "медведи слабеют (" + x.opp.join(", ") + ")" : "";
    var cp = (t[k].cp || []).map(function (c) { return (SC.CANDLES[c] || c) + (c.slice(-1) === "+" ? " ↑" : c.slice(-1) === "-" ? " ↓" : ""); });
    var ma = t[k].ma || {}, maTxt = "";
    if (isFinite(ma.s50) && isFinite(ma.s200) && t.px > 0) maTxt = " · скользящие " + (t.px > ma.s200 && ma.s50 > ma.s200 ? "снизу ↑" : t.px < ma.s200 && ma.s50 < ma.s200 ? "сверху ↓" : "перемешаны") +
      (ma.x && ma.x[1] <= 20 ? " (50/200 пересеклись " + (ma.x[0] > 0 ? "вверх" : "вниз") + " " + ma.x[1] + " св. назад)" : "");
    return '<div class="small"><b>' + name + "</b> " + ctrl + esc(maTxt) + (x.ch && SC.CH_TEXT[x.ch] ? ' · <span class="muted">' + esc(x.ch === "strong+" ? "свеча силы быков" : x.ch === "strong-" ? "свеча силы медведей" : SC.CH_TEXT[x.ch]) + "</span>" : "") +
      (cp.length ? " · свеча: <b>" + esc(cp.join(", ")) + "</b>" : "") + ([bulls, bears].filter(Boolean).length ? '<div class="note">' + esc([bulls, bears].filter(Boolean).join("; ")) + "</div>" : "") + "</div>";
  });
  return rows.length ? '<div class="stack" style="gap:4px"><h3>Прайс экшен</h3>' + rows.join("") + "</div>" : "";
}
function base0(h, found) { return h || (found && found[0]) || null; }
// Фундамент (урок «Фундамент»): показатели под графиком Finviz + запрос к ИИ из рабочего процесса автора
function aiPrompt(s, name) {
  return "Акция " + s + (name ? " (" + name + ")" : "") + ". Ответь по-русски, кратко и по пунктам:\n" +
    "1. Последние важные события компании.\n2. Ближайшие важные события (отчёт, продукты, суды, регуляторы, сделки).\n" +
    "3. Сравни с основными конкурентами — таблицей по ключевым показателям (рост выручки и EPS, маржа, P/E, долг).\n" +
    "4. Основные риски для покупки сейчас.";
}
function fundBlock(t, hit) {
  var dirS = hit && hit.dir === "short" ? -1 : 1, x = SC.fundInfo(t, dirS);
  var h = '<div class="stack" style="gap:6px"><h3>Фундамент</h3>';
  if (!x) h += '<div class="note">Показателей пока нет — они подгружаются по кругу, около недели на весь рынок. Смотрите столбики под графиком Finviz.</div>';
  else {
    var f = x.f, bars = function (arr, k) { if (!arr || !arr.length) return ""; var m = Math.max.apply(null, arr.map(function (v) { return Math.abs(v || 0); })) || 1;
      return '<span class="qbars" title="по кварталам, от старых к новым">' + arr.map(function (v) { return '<i class="' + (v < 0 ? "neg" : "") + '" style="height:' + Math.max(2, Math.round(Math.abs(v || 0) / m * 26)) + 'px" title="' + (v == null ? "—" : fmt(v, k)) + '"></i>'; }).join("") + "</span>"; };
    var pct = function (v) { return isFinite(v) ? (v >= 0 ? "+" : "") + Math.round(v * 100) + "%" : "—"; };
    h += '<div class="tiles">' +
      kv("Бета", isFinite(f.b) ? fmt(f.b, 2) + (f.b < 1 ? ' <span class="tag">< 1</span>' : "") : "—") +
      kv("Short float", isFinite(f.sf) ? fmt(f.sf, 1) + "%" + (f.sf >= 10 ? ' <span class="tag up">топливо</span>' : "") : "—") +
      kv("Цель аналитиков", isFinite(f.tp) ? px(f.tp) + " (" + pct(x.up) + (f.na ? ", " + f.na + " анал." : "") + ")" : "—") +
      kv("EPS г/г", pct(x.epsY) + (isFinite(f.eg) ? ' <span class="muted">ожид. ' + pct(f.eg) + "</span>" : "") + " " + bars(f.eq, 2)) +
      kv("Выручка г/г", pct(x.revY) + " " + bars(f.rq, 2)) +
      kv("Акций г/г", pct(x.shY) + " " + bars(f.sq, 0)) + "</div>";
    if (x.ok.length || x.warn.length) h += '<div class="row">' + paHtml({ ok: x.ok, warn: x.warn }) + "</div>";
    if (x.epsUp && SC.trend(SC.view(t.W, 1)) === "down") h += '<div class="note"><b>EPS растёт, а цена падает:</b> по уроку графики рано или поздно сойдутся — ищем точку разворота по технике.</div>';
    h += '<div class="note">Прогноз аналитиков — только повод для watchlist и алерта. Покупаем, когда есть разворот и точка входа по технике.</div>';
  }
  h += '<div class="row"><button class="btn" type="button" id="copyPrompt">Запрос для ИИ: события, конкуренты, риски</button></div></div>';
  return h;
}
function rsiVal(t, tf) { var r = t && t[tf] && t[tf].r; var x = r && r[r.length - 1]; return x == null ? NaN : x; }
function rsiZone(x) { return !isFinite(x) ? "" : x > 70 ? " (перекупл.)" : x < 30 ? " (перепрод.)" : ""; }
function trendTag(t, label) { var c = t === "up" ? "up" : t === "down" ? "down" : ""; return '<span class="tag ' + c + '">' + esc(label) + " " + esc(TREND[t] || "—") + "</span>"; }

/* ======================= хранилище и синхронизация ======================= */
var LS_STATE = "osipov.state.v2", LS_SYNC = "osipov.sync.v1", LS_UI = "osipov.ui.v2", LS_SCAN = "osipov.scan.v1";
var Store = {
  st: lsGet(LS_STATE, { trades: [], plans: [], settings: {} }),
  list: function (k) { return (this.st[k] || []).filter(function (x) { return !x.del; }); },
  get: function (k, id) { return (this.st[k] || []).find(function (x) { return x.id === id; }); },
  put: function (k, obj) {
    obj.u = Date.now();
    var arr = this.st[k] = this.st[k] || [];
    var i = arr.findIndex(function (x) { return x.id === obj.id; });
    if (i >= 0) arr[i] = obj; else arr.push(obj);
    this.saved();
  },
  del: function (k, id) { var o = this.get(k, id); if (o) { o.del = true; o.u = Date.now(); this.saved(); } },
  saved: function () { lsSet(LS_STATE, this.st); renderAll(); Sync.schedule(); }
};
function mergeArr(a, b) {
  var m = {};
  (a || []).forEach(function (x) { m[x.id] = x; });
  (b || []).forEach(function (x) { var y = m[x.id]; if (!y || (x.u || 0) >= (y.u || 0)) m[x.id] = x; });
  return Object.keys(m).map(function (k) { return m[k]; });
}
function b64enc(s) { var bytes = new TextEncoder().encode(s), bin = ""; for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(bin); }
function b64dec(b) { var bin = atob(b.replace(/\s/g, "")), bytes = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder().decode(bytes); }

var Sync = {
  cfg: lsGet(LS_SYNC, {}), sha: null, timer: null, busy: false, again: false, ok: false,
  ready: function () { return !!(this.cfg.owner && this.cfg.repo && this.cfg.token); },
  url: function (path) { return "https://api.github.com/repos/" + encodeURIComponent(this.cfg.owner) + "/" + encodeURIComponent(this.cfg.repo) + path; },
  hdr: function () { return { "Authorization": "Bearer " + this.cfg.token, "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }; },
  status: function (kind, text) { $("#syncStatus").innerHTML = '<span class="dot ' + kind + '"></span><span>' + esc(text) + "</span>"; },
  pull: function () {
    var self = this;
    if (!this.ready()) { this.status("warn", "Журнал: только на этом устройстве"); return Promise.resolve(); }
    this.status("", "Журнал: синхронизация…");
    return fetch(this.url("/contents/journal.json") + "?t=" + Date.now(), { headers: this.hdr(), cache: "no-store" }).then(function (r) {
      if (r.status === 404) { self.sha = null; return null; }
      if (r.status === 401) throw new Error("Ключ не подходит или истёк");
      if (r.status === 403) throw new Error("У ключа нет доступа к репозиторию");
      if (!r.ok) throw new Error("GitHub ответил " + r.status);
      return r.json();
    }).then(function (j) {
      var remote = j ? JSON.parse(b64dec(j.content)) : { trades: [], plans: [], settings: {} };
      self.sha = j ? j.sha : null;
      var loc = Store.st;
      // поля, которые пишет только скрипт алертов: удалённое там не должно возвращаться из локальной копии
      ["tgError", "tgChat", "lastAlertRun", "newsSent", "massSent"].forEach(function (k) { if (loc.settings && !(remote.settings && k in remote.settings)) delete loc.settings[k]; });
      var lp = loc.prefs || {}, rp = remote.prefs || {};
      var merged = { version: 2, trades: mergeArr(remote.trades, loc.trades), plans: mergeArr(remote.plans, loc.plans), settings: Object.assign({}, loc.settings || {}, remote.settings || {}),
        prefs: (rp.u || 0) > (lp.u || 0) ? rp : lp, calendar: remote.calendar || loc.calendar,
        strategies: mergeArr(remote.strategies, loc.strategies) };  // календарь пишет только скрипт алертов
      var changed = JSON.stringify(merged.trades) !== JSON.stringify(remote.trades || []) || JSON.stringify(merged.plans) !== JSON.stringify(remote.plans || []) ||
        JSON.stringify(merged.strategies) !== JSON.stringify(remote.strategies || []) ||
        stable(merged.prefs || {}) !== stable(rp);
      var newPrefs = merged.prefs === rp && rp.u && rp.u !== lp.u;
      // открытая форма: если её не трогали — подтягиваем свежую версию с другого устройства, если правят — не мешаем
      var fresher = function (ed, arr) { if (!ed || ed.isNew || ed.dirty) return; var f = arr.find(function (x) { return x.id === ed.obj.id; }); if (f && (f.u || 0) > (ed.obj.u || 0)) ed.obj = JSON.parse(JSON.stringify(f)); };
      fresher(editing, merged.trades); fresher(pEdit, merged.plans);
      Store.st = merged; lsSet(LS_STATE, merged); renderAll(true); renderSettingsInfo();
      if (newPrefs) applyPrefs(rp);
      self.ok = true;
      self.status("ok", "Журнал: синхронизирован");
      if (changed || !j) return self.push();
    }).catch(function (e) { self.ok = false; self.status("bad", "Журнал: " + e.message); });
  },
  schedule: function () { var self = this; if (!this.ready()) return; clearTimeout(this.timer); this.timer = setTimeout(function () { self.push(); }, 1200); this.status("warn", "Журнал: есть несохранённое"); },
  push: function () {
    var self = this;
    if (!this.ready()) return Promise.resolve();
    if (this.busy) { this.again = true; return Promise.resolve(); }
    this.busy = true;
    var body = { message: "Обновление журнала", content: b64enc(JSON.stringify(Store.st, null, 1)) };
    if (this.sha) body.sha = this.sha;
    return fetch(this.url("/contents/journal.json"), { method: "PUT", headers: Object.assign({ "Content-Type": "application/json" }, this.hdr()), body: JSON.stringify(body) }).then(function (r) {
      if (r.status === 409 || r.status === 422) { self.busy = false; return self.pull(); }
      if (!r.ok) throw new Error("не удалось сохранить (" + r.status + ")");
      return r.json().then(function (j) { self.sha = j.content.sha; self.busy = false; self.status("ok", "Журнал: синхронизирован"); if (self.again) { self.again = false; return self.push(); } });
    }).catch(function (e) { self.busy = false; self.status("bad", "Журнал: " + e.message); });
  },
  dispatch: function (repo, wf) {
    if (!this.ready()) return Promise.reject(new Error("Сначала подключите синхронизацию"));
    return fetch("https://api.github.com/repos/" + encodeURIComponent(this.cfg.owner) + "/" + encodeURIComponent(repo) + "/actions/workflows/" + wf + "/dispatches",
      { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, this.hdr()), body: JSON.stringify({ ref: "main" }) })
      .then(function (r) { if (r.status !== 204) throw new Error(r.status === 403 || r.status === 404 ? "у ключа нет права Actions для " + repo : "GitHub ответил " + r.status); });
  }
};

/* ======================= навигация ======================= */
var VIEWS = ["scan", "trade", "plan", "journal", "strategy", "guide", "settings"];
/* ======================= индивидуальная торговая стратегия (урок 25) ======================= */
// Стратегия = договор с собой из пяти частей: знание и понимание; предпосылка и подготовка;
// ТВХ и подтверждение; риск и сопровождение; дневник. Хранится в journal.json и синхронизируется.
var ST_TF = ["MN", "W", "D", "H4"], DAYS = ["Пн", "Вт", "Ср", "Чт", "Пт"], stEditing = null;
var ST_CHECKS = "Старший ТФ (MN → W → D): тренд, мы в коррекции, а не в импульсе\nЦеновой уровень точный, цена на уровне\nСкользящие 50/100/200 поддерживают, не мешают\nRSI: нет перекупленности против нас\nНет отчёта и сильных новостей\nФундамент: EPS, выручка, бета не ниже 1";
var ST_KIND = { trend: "тренд", flat: "флет", reversal: "разворот", blank: "своя" };
function stTemplate(kind) {
  var b = { id: uid("s"), kind: kind, name: "Моя стратегия", created: Date.now(), dirs: ["long"], tf: ["W", "D"], setups: [], triggers: [TRIGGERS[0], TRIGGERS[6], TRIGGERS[7]],
    sectors: [], tickers: "", ta: "trend", noGap: true, season: "", correl: "", days: [false, true, true, true, false], noFirst: true, time: "close",
    watch: 15, checks: ST_CHECKS, friend: "", alerts: true,
    entryRule: "Ложный пробой одной свечой: закрытие над уровнем; по тренду, от уровня до уровня", confirm: { lower: true, ma: false, rsi: false, candle: true },
    risk: 0.5, rr: 3, safe: false, be: true, manual: false, massPct: 5, massNews: true, target: 100, review: "", signed: "" };
  if (kind === "trend") Object.assign(b, { name: "По тренду", setups: [JSETUP.prevHigh, JSETUP.third, JSETUP.flatRetest, JSETUP.line],
    entryRule: "Пробой с третьего раза или ретест пробитого уровня; вход по закрытию свечи над уровнем; по тренду, от уровня до уровня" });
  if (kind === "flat") Object.assign(b, { name: "Флет", setups: [JSETUP.flatLow], ta: "acc", triggers: [TRIGGERS[0], TRIGGERS[1], TRIGGERS[2], TRIGGERS[3]],
    entryRule: "От нижней границы флета к верхней, желательно по старшему тренду; ложный пробой границы с закрытием внутри флета" });
  if (kind === "reversal") Object.assign(b, { name: "Разворот", setups: [JSETUP.breakK, JSETUP.breakN, JSETUP.dbl, "Голова и плечи"], triggers: [TRIGGERS[0], TRIGGERS[7], TRIGGERS[8]],
    entryRule: "После слома структуры: ретест уровня слома, вход по закрытию свечи; подтверждение сломом на младшем ТФ" });
  return b;
}
function stPairs() { return [["", "— без стратегии —"]].concat(Store.list("strategies").map(function (s) { return [s.id, s.name]; })); }
function fillStratSelect(v) {
  var el = $("#t_strategy"); if (!el) return;
  var cur = v != null ? v : el.value;
  el.innerHTML = stPairs().map(function (p) { return '<option value="' + esc(p[0]) + '"' + (p[0] === cur ? " selected" : "") + ">" + esc(p[1]) + "</option>"; }).join("");
}
// Разрешённые дни: объединение всех договоров; без договоров — правило автора (понедельник не торгуем)
function dayOff(d) {
  d = d || new Date(); var wd = d.getDay(), list = Store.list("strategies");
  if (wd === 0 || wd === 6) return "";
  if (!list.length) return wd === 1 ? "Понедельник" : "";
  var allowed = list.some(function (s) { return (s.days || [])[wd - 1]; });
  if (!allowed) return DAYS[wd - 1] === "Пн" ? "Понедельник" : DAYS[wd - 1] === "Пт" ? "Пятница" : "Сегодня (" + DAYS[wd - 1] + ")";
  if (d.getDate() === 1 && list.every(function (s) { return s.noFirst; })) return "1-е число месяца";
  return "";
}
function stViolations(s, x) {
  var v = [], d = new Date(), wd = d.getDay();
  if ((s.setups || []).length && s.setups.indexOf(x.setup) < 0) v.push("сетап «" + x.setup + "» не из договора");
  if ((s.triggers || []).length && s.triggers.indexOf(x.trigger) < 0) v.push("триггер «" + x.trigger + "» не из договора");
  if ((s.tf || []).length && s.tf.indexOf(x.tf) < 0) v.push("таймфрейм " + x.tf + " не из договора");
  if ((s.dirs || []).length && s.dirs.indexOf(x.dir) < 0) v.push(x.dir === "short" ? "шорты договором не предусмотрены" : "покупки договором не предусмотрены");
  if (wd >= 1 && wd <= 5 && !(s.days || [])[wd - 1]) v.push("сегодня (" + DAYS[wd - 1] + ") по договору не торгуем");
  if (s.noFirst && d.getDate() === 1) v.push("1-е число месяца — по договору не торгуем");
  if (isFinite(x.rr) && s.rr && x.rr < s.rr - 1e-9) v.push("R:R 1 : " + fmt(x.rr, 1) + " меньше договорного 1 : " + s.rr);
  if (isFinite(x.risk) && s.risk && x.risk > s.risk + 1e-9) v.push("риск " + x.risk + "% больше договорного " + s.risk + "%");
  var t = DATA.map[x.ticker];
  if (t) {
    if ((s.sectors || []).length && s.sectors.indexOf(t.sec) < 0) v.push("сектор " + t.sec + " не из договора");
    if (s.noGap && t.D && t.D.gp > 0.15) v.push("бумага ходит гэпами (" + Math.round(t.D.gp * 100) + "% дней)");
  }
  return v;
}
function stStats(id, cl) {
  var arr = cl.filter(function (t) { return t.strategy === id; }), rs = arr.map(tradeR).filter(isFinite);
  var w = arr.filter(function (t) { return num(t.pnl) > 0; }), wr = w.map(tradeR).filter(isFinite), lr = arr.filter(function (t) { return num(t.pnl) < 0; }).map(tradeR).filter(isFinite);
  var viol = arr.filter(function (t) { return (t.viol || []).length; }), vr = viol.map(tradeR).filter(isFinite);
  var sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };
  return { n: arr.length, win: arr.length ? w.length / arr.length : NaN, sumR: sum(rs), avgR: rs.length ? sum(rs) / rs.length : NaN,
    rrFact: wr.length && lr.length ? (sum(wr) / wr.length) / Math.abs(sum(lr) / lr.length) : NaN, viol: viol.length, violR: sum(vr) };
}
function stVerdict(st, target) {
  if (!st.n) return '<span class="tag">нет сделок</span>';
  if (st.n < Math.min(30, target)) return '<span class="tag">набираем статистику</span>';
  if (st.sumR < 0) return '<span class="tag down">коррекция или отказ</span>';
  if (st.n < target) return '<span class="tag up">работает, набираем до ' + target + "</span>";
  return '<span class="tag up">работает — можно добавлять следующую</span>';
}
function renderStratStats(cl) {
  var el = $("#jStrats"); if (!el) return;
  var list = Store.list("strategies");
  var h = '<thead><tr><th>Стратегия</th><th class="n">Сделок</th><th class="n">Прибыльных</th><th class="n">Средний R</th><th class="n">Сумма R</th><th class="n">R:R факт</th><th class="n">С нарушением</th><th>Вывод</th></tr></thead><tbody>';
  if (!list.length) h += '<tr><td colspan="8" class="empty">Создайте договор в разделе «Стратегия» и выбирайте его при входе — здесь появится статистика по нему.</td></tr>';
  list.forEach(function (s) {
    var st = stStats(s.id, cl);
    h += "<tr><td>" + esc(s.name) + '</td><td class="n">' + st.n + " / " + (s.target || 100) + '</td><td class="n">' + (isFinite(st.win) ? fmt(st.win * 100, 0) + "%" : "—") + '</td><td class="n">' + (isFinite(st.avgR) ? fmt(st.avgR, 2) : "—") +
      '</td><td class="n ' + (st.sumR >= 0 ? "pos" : "neg") + '">' + (st.n ? fmt(st.sumR, 2) : "—") + '</td><td class="n">' + (isFinite(st.rrFact) ? "1 : " + fmt(st.rrFact, 1) : "—") +
      '</td><td class="n ' + (st.violR < 0 ? "neg" : "") + '">' + (st.viol ? st.viol + " (" + fmt(st.violR, 2) + " R)" : "—") + "</td><td>" + stVerdict(st, s.target || 100) + "</td></tr>";
  });
  var none = cl.filter(function (t) { return !t.strategy; }).length;
  if (list.length && none) h += '<tr><td class="muted">без стратегии</td><td class="n">' + none + '</td><td colspan="6" class="muted small">Выбирайте договор в разделе «Сделка» — без него сделка вне статистики стратегий.</td></tr>';
  el.innerHTML = h + "</tbody>";
}
function stApply(s) {
  var keys = Object.keys(JSETUP).filter(function (k) { return (s.setups || []).indexOf(JSETUP[k]) >= 0; });
  if (keys.length) { Object.keys(SCFG.setups).forEach(function (k) { SCFG.setups[k] = 0; }); keys.forEach(function (k) { SCFG.setups[k] = 1; }); }
  var tf = s.tf || []; SCFG.tf = tf.indexOf("D") >= 0 ? "D" : tf.indexOf("W") >= 0 ? "W" : tf.indexOf("H4") >= 0 ? "H4" : SCFG.tf;
  var d = s.dirs || []; SCFG.dir = d.length === 2 ? "both" : d[0] || SCFG.dir;
  SCFG.sector = (s.sectors || []).length === 1 ? s.sectors[0] : "";
  SCFG.gap = !!s.noGap;
  if (s.rr >= 3) SCFG.rr = "3"; else if (s.rr >= 2) SCFG.rr = "2";
  lsSet(LS_SCAN, SCFG); savePrefs(); scanInputs(); if ($("#oSector")) $("#oSector").value = SCFG.sector;
  location.hash = "#scan"; if (DATA.uni) runScan();
  toast("Сканер настроен по договору «" + s.name + "»" + (keys.length ? "" : " (сетапы из договора сканер не ищет — проверьте их вручную)"));
}
function renderStrategies(soft) {
  var box = $("#stCards"); if (!box) return;
  fillStratSelect();
  var cl = Store.list("trades").filter(function (t) { return closed(t) && isFinite(num(t.pnl)); }), list = Store.list("strategies");
  box.innerHTML = list.length ? list.map(function (s) {
    var st = stStats(s.id, cl);
    return '<div class="panel hit stack" style="gap:6px"><div class="row between"><b>' + esc(s.name) + '</b><span class="tag acc">' + esc(ST_KIND[s.kind] || "своя") + "</span></div>" +
      '<div class="small">' + esc((s.setups || []).join("; ") || "сетапы не выбраны") + "</div>" +
      '<div class="small muted">ТФ: ' + esc((s.tf || []).join(", ")) + " · риск " + s.risk + "% · R:R от 1:" + s.rr + " · дни: " + DAYS.filter(function (x, i) { return (s.days || [])[i]; }).join(", ") + "</div>" +
      '<div class="small">Сделок: ' + st.n + " / " + (s.target || 100) + (st.n ? " · прибыльных " + fmt(st.win * 100, 0) + "% · сумма " + fmt(st.sumR, 2) + " R" : "") + " " + stVerdict(st, s.target || 100) + "</div>" +
      '<div class="small">' + (s.signed ? '<span class="tag up">подписан ' + esc(s.signed) + "</span>" + (s.changed ? ' <span class="tag">изменён ' + esc(s.changed) + "</span>" : "") : '<span class="tag">не подписан</span>') + "</div>" +
      '<div class="row"><button class="btn" type="button" data-st-edit="' + esc(s.id) + '">Открыть</button><button class="btn ghost" type="button" data-st-apply="' + esc(s.id) + '">Применить к сканеру</button></div></div>';
  }).join("") : '<div class="panel empty">Договора пока нет. Начните с шаблона — «По тренду», «Флет» или «Разворот» — и подстройте под себя.</div>';
  $$("[data-st-edit]").forEach(function (b) { b.onclick = function () { stEditing = { obj: JSON.parse(JSON.stringify(Store.get("strategies", b.dataset.stEdit))) }; renderStEdit(); }; });
  $$("[data-st-apply]").forEach(function (b) { b.onclick = function () { stApply(Store.get("strategies", b.dataset.stApply)); }; });
  if (!(soft && stEditing && stEditing.dirty)) renderStEdit();
}
function cbx(name, value, label, on, id) { return '<label class="chk"><input type="checkbox" name="' + name + '" value="' + esc(value) + '"' + (id ? ' id="' + id + '"' : "") + (on ? " checked" : "") + "><span>" + esc(label) + "</span></label>"; }
function renderStEdit() {
  var w = $("#stEdit"); if (!w) return;
  if (!stEditing) { w.innerHTML = ""; return; }
  var s = stEditing.obj, isNew = !Store.get("strategies", s.id); stEditing.dirty = false;
  var multi = function (name, list, cur, cols) { return '<div class="chkcols"' + (cols ? ' style="columns:' + cols + '"' : "") + ">" + list.map(function (x) { return cbx(name, x, x, (cur || []).indexOf(x) >= 0); }).join("") + "</div>"; };
  var ta = function (n, l, v, ph) { return '<label class="f"><span>' + esc(l) + '</span><textarea name="' + n + '" placeholder="' + esc(ph || "") + '">' + esc(v || "") + "</textarea></label>"; };
  var nm = function (n, l, v, step) { return '<label class="f"><span>' + esc(l) + '</span><input type="number" step="' + (step || "any") + '" name="' + n + '" value="' + esc(v == null ? "" : v) + '"></label>'; };
  var yn = function (n, l, v) { return cbx(n, "1", l, !!v); };
  var secs = (DATA.sectors || []).length ? DATA.sectors : (s.sectors || []);
  w.innerHTML = '<form class="panel stack edit-panel" id="stForm" novalidate>' +
    '<div class="row between"><h2>' + (isNew ? "Новый договор" : "Договор «" + esc(s.name) + "»") + "</h2>" + (s.signed ? '<span class="tag up">подписан ' + esc(s.signed) + "</span>" : "") + "</div>" +
    '<div class="fields"><label class="f"><span>Название</span><input name="name" value="' + esc(s.name) + '"></label></div>' +
    "<h3>1. Знание и понимание</h3>" +
    '<div class="small"><b>Я торгую</b> (самое важное — свой сетап):</div>' + multi("setups", SETUPS, s.setups, 2) +
    '<div class="fields"><div class="f"><span>Направление</span>' + cbx("dirs", "long", "покупки", (s.dirs || []).indexOf("long") >= 0) + cbx("dirs", "short", "шорты", (s.dirs || []).indexOf("short") >= 0) + "</div>" +
    '<div class="f"><span>Таймфреймы</span>' + ST_TF.map(function (t) { return cbx("tf", t, t, (s.tf || []).indexOf(t) >= 0); }).join("") + "</div>" +
    '<label class="f"><span>Как ходят мои бумаги</span><select name="ta"><option value="trend"' + (s.ta === "trend" ? " selected" : "") + '>по тренду (ретесты, пробои)</option><option value="acc"' + (s.ta === "acc" ? " selected" : "") + '>импульс — накопление (флаги, вымпелы)</option><option value="both"' + (s.ta === "both" ? " selected" : "") + ">и так и так</option></select></label></div>" +
    '<div class="small"><b>Сектора, которые я понимаю</b> (пусто — любые):</div>' + (secs.length ? multi("sectors", secs, s.sectors, 3) : '<div class="note">Список секторов появится после загрузки котировок.</div>') +
    '<div class="fields wide">' + ta("tickers", "Мои бумаги (любимчики, которые знаю досконально)", s.tickers, "например: NBIS, NVDA, JPM") + "</div>" +
    yn("noGap", "Не торгую бумаги, которые ходят гэпами (пробивают уровни открытием)", s.noGap) +
    '<div class="fields wide">' + ta("season", "Сезонность", s.season, "например: IV квартал — потребительский и финансовый сектора") + ta("correl", "Корреляции", s.correl, "например: золото против индекса доллара; сектор A против сектора B") + "</div>" +
    '<div class="fields"><div class="f"><span>Дни торговли</span>' + DAYS.map(function (d, i) { return cbx("days", String(i), d, (s.days || [])[i], "st_d" + i); }).join("") + "</div>" +
    '<div class="f"><span>&nbsp;</span>' + yn("noFirst", "1-го числа не торгую", s.noFirst) + "</div>" +
    '<label class="f"><span>Время входа</span><select name="time"><option value="close"' + (s.time === "close" ? " selected" : "") + '>последние 5–10 минут перед закрытием</option><option value="open"' + (s.time === "open" ? " selected" : "") + '>на открытии рынка (17:30 МСК)</option><option value="both"' + (s.time === "both" ? " selected" : "") + '>открытие или закрытие</option><option value="any"' + (s.time === "any" ? " selected" : "") + ">любое</option></select></label></div>" +
    "<h3>2. Предпосылка и подготовка</h3>" +
    '<div class="fields">' + nm("watch", "Бумаг в watchlist на неделю", s.watch, "1") + "</div>" +
    '<div class="fields wide">' + ta("checks", "Проверить всё (по каждой бумаге)", s.checks) + ta("friend", "«Звонок другу»: у кого уточняю фундамент, опционы, сектор", s.friend, "имя — тема; или запрос к ИИ из панели бумаги") + "</div>" +
    yn("alerts", "На каждую отобранную бумагу ставлю алерт — когда сработает, решение уже готово", s.alerts) +
    "<h3>3. ТВХ и подтверждение</h3>" +
    '<div class="small"><b>Мои точки входа:</b></div>' + multi("triggers", TRIGGERS, s.triggers, 2) +
    '<div class="fields wide">' + ta("entryRule", "Конкретные условия входа", s.entryRule) + "</div>" +
    '<div class="f"><span>Подтверждение</span>' + cbx("confirm", "lower", "младший ТФ (слом структуры в нашу сторону)", s.confirm && s.confirm.lower) + cbx("confirm", "ma", "скользящие (отскок от 200-й и т. п.)", s.confirm && s.confirm.ma) +
    cbx("confirm", "rsi", "RSI: выход из перепроданности на H4", s.confirm && s.confirm.rsi) + cbx("confirm", "candle", "свечная модель на уровне", s.confirm && s.confirm.candle) + "</div>" +
    "<h3>4. Риск и сопровождение</h3>" +
    '<div class="fields">' + nm("risk", "Риск на сделку, %", s.risk) + nm("rr", "R:R не меньше 1 :", s.rr) + nm("massPct", "Массовое закрытие: открытые позиции, % к депозиту", s.massPct) + "</div>" +
    yn("safe", "Правило сейфа (треть пути — 50% и стоп в безубыток)", s.safe) + yn("be", "Стоп в безубыток при новой ТВХ / докупке", s.be) +
    yn("manual", "Закрываю вручную (если каждый день в рынке; если нет — только стоп и тейк)", s.manual) +
    yn("massNews", "Перед «казиношной» новостью при достижении порога фиксирую весь прибыльный портфель", s.massNews) +
    "<h3>5. Дневник</h3>" +
    '<div class="fields">' + nm("target", "Сделок для вывода по статистике", s.target, "1") + "</div>" +
    '<div class="fields wide">' + ta("review", "Разбор: что скорректировать или от чего избавиться", s.review) + "</div>" +
    '<div class="row"><button class="btn pri" type="submit">Сохранить</button><button class="btn" type="button" id="stSign">' + (s.signed ? "Переподписать" : "Подписать договор") + '</button>' +
    (isNew ? "" : '<button class="btn" type="button" id="stApplyBtn">Применить к сканеру</button><button class="btn ghost" type="button" id="stDel">Удалить</button>') +
    '<button class="btn ghost" type="button" id="stClose">Закрыть</button></div></form>';
  var f = $("#stForm");
  f.addEventListener("input", function () { stEditing.dirty = true; });
  var save = function (sign) {
    var o = stRead(f, stEditing.obj), was = Store.get("strategies", o.id);
    if (sign) { o.signed = today(); delete o.changed; }
    else if (was && was.signed && stable(Object.assign({}, was, { u: 0, changed: 0 })) !== stable(Object.assign({}, o, { u: 0, changed: 0 }))) o.changed = today();
    Store.put("strategies", o); stEditing = { obj: JSON.parse(JSON.stringify(o)) }; renderStrategies(); fillStratSelect();
    toast(sign ? "Договор подписан. Нарушать его нельзя — приложение будет напоминать" : "Договор сохранён");
  };
  f.addEventListener("submit", function (e) { e.preventDefault(); save(false); });
  $("#stSign").onclick = function () { save(true); };
  $("#stClose").onclick = function () { stEditing = null; renderStEdit(); };
  if ($("#stApplyBtn")) $("#stApplyBtn").onclick = function () { stApply(stRead(f, stEditing.obj)); };
  if ($("#stDel")) $("#stDel").onclick = function () { Store.del("strategies", s.id); stEditing = null; renderStrategies(); toast("Договор удалён"); };
}
function stRead(f, base) {
  var o = JSON.parse(JSON.stringify(base));
  var val = function (n) { var el = f.querySelector('[name="' + n + '"]'); return el ? el.value : ""; };
  var many = function (n) { return [].slice.call(f.querySelectorAll('[name="' + n + '"]:checked')).map(function (i) { return i.value; }); };
  var on = function (n) { var el = f.querySelector('[name="' + n + '"]'); return !!(el && el.checked); };
  ["name", "tickers", "season", "correl", "checks", "friend", "entryRule", "review", "ta", "time"].forEach(function (k) { o[k] = val(k); });
  o.name = o.name.trim() || "Моя стратегия";
  o.setups = many("setups"); o.dirs = many("dirs"); o.tf = many("tf"); o.triggers = many("triggers"); o.sectors = many("sectors");
  if (!f.querySelector('[name="sectors"]')) o.sectors = base.sectors || [];
  var dd = many("days"); o.days = [0, 1, 2, 3, 4].map(function (i) { return dd.indexOf(String(i)) >= 0; });
  ["noGap", "noFirst", "alerts", "safe", "be", "manual", "massNews"].forEach(function (k) { o[k] = on(k); });
  var cf = many("confirm"); o.confirm = { lower: cf.indexOf("lower") >= 0, ma: cf.indexOf("ma") >= 0, rsi: cf.indexOf("rsi") >= 0, candle: cf.indexOf("candle") >= 0 };
  ["watch", "risk", "rr", "massPct", "target"].forEach(function (k) { var x = num(val(k)); o[k] = isFinite(x) ? x : base[k]; });
  return o;
}
// Открытый портфель: результат открытых позиций (по последнему закрытию дня) к депозиту
function portfolioOpen() {
  var dep = num((Store.st.prefs && Store.st.prefs.calc && Store.st.prefs.calc.dep)) || num(readCalc().dep), pnl = 0, n = 0, prof = [];
  Store.list("trades").forEach(function (t) {
    if ((t.status || "open") !== "open") return;
    var q = DATA.map[t.ticker], e = num(t.entry), sh = num(t.shares); if (!q || !isFinite(e) || !(sh > 0)) return;
    var p = sgn(t) * (q.px - e) * sh + partialSum(t); pnl += p; n++; if (p > 0) prof.push(t.ticker);
  });
  return { pnl: pnl, pct: dep > 0 ? pnl / dep * 100 : NaN, n: n, prof: prof.join(", ") };
}
function massThreshold() {
  var list = Store.list("strategies");
  if (!list.length) return 5; // по опыту автора: +5% и больше к депозиту
  var th = list.filter(function (s) { return s.massNews; }).map(function (s) { return num(s.massPct); }).filter(isFinite);
  return th.length ? Math.min.apply(null, th) : 0;
}

/* ======================= общие настройки (синхронизируются) ======================= */
// Депозит, риск, комиссии и настройки сканера — общие для всех устройств.
var prefsTimer = null;
function prefsLocal() {
  var c = readCalc();
  return { calc: { dep: c.dep, risk: c.risk, comm: c.comm, fix: c.fix, tp: c.tp }, scan: JSON.parse(JSON.stringify(SCFG)) };
}
// JSON без зависимости от порядка ключей: иначе два устройства переписывали бы настройки друг другу по кругу
function stable(o) {
  if (o === null || typeof o !== "object") return JSON.stringify(o === undefined || (typeof o === "number" && !isFinite(o)) ? null : o);
  if (Array.isArray(o)) return "[" + o.map(stable).join(",") + "]";
  return "{" + Object.keys(o).filter(function (k) { return o[k] !== undefined; }).sort().map(function (k) { return JSON.stringify(k) + ":" + stable(o[k]); }).join(",") + "}";
}
function savePrefs(now) {
  clearTimeout(prefsTimer);
  prefsTimer = setTimeout(function () {
    var p = prefsLocal(), cur = Store.st.prefs || {};
    if (stable({ calc: cur.calc, scan: cur.scan }) === stable(p)) return;
    p.u = Date.now(); Store.st.prefs = p; lsSet(LS_STATE, Store.st); Sync.schedule();
  }, now ? 0 : 800);
}
function applyPrefs(p) {
  if (!p) return;
  if (p.calc) {
    var c = readCalc();
    ["dep", "risk", "comm", "fix"].forEach(function (k) { if (isFinite(num(p.calc[k]))) c[k] = p.calc[k]; });
    if (p.calc.tp) c.tp = p.calc.tp;
    setCalc(c);
  }
  if (p.scan) { Object.assign(SCFG, p.scan); lsSet(LS_SCAN, SCFG); scanInputs(); }
  onTradeChange();
}

/* ======================= подключение устройства ======================= */
function b64url(s) { return b64enc(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function pairCode() { var c = Sync.cfg; return "OSV1-" + b64url(JSON.stringify({ o: c.owner, r: c.repo, s: c.scanRepo || "osipov-scanner", t: c.token })); }
function pairLink() { return location.origin + location.pathname + "#connect=" + pairCode(); }
function readPairCode(code) {
  var m = String(code || "").match(/OSV1-([A-Za-z0-9_-]+)/); if (!m) return null;
  var b = m[1].replace(/-/g, "+").replace(/_/g, "/"); while (b.length % 4) b += "=";
  try { var j = JSON.parse(b64dec(b)); return j.o && j.r && j.t ? { owner: j.o, repo: j.r, scanRepo: j.s || "osipov-scanner", token: j.t } : null; } catch (e) { return null; }
}
var PAIRED = null; // сообщение после подключения по ссылке
(function () {
  if (!/^#connect=/.test(location.hash)) return;
  var cfg = readPairCode(location.hash);
  try { history.replaceState(null, "", location.pathname + "#journal"); } catch (e) { location.hash = "#journal"; }
  if (cfg) { Sync.cfg = cfg; lsSet(LS_SYNC, cfg); PAIRED = "Устройство подключено: журнал, watchlist и настройки загружаются"; }
  else PAIRED = "Код подключения не распознан — скопируйте его заново";
})();
function route() {
  var v = (location.hash || "#scan").slice(1);
  if (VIEWS.indexOf(v) < 0) v = "scan";
  $$(".view").forEach(function (s) { s.classList.toggle("on", s.id === "v-" + v); });
  $$("nav a").forEach(function (a) { a.classList.toggle("on", a.dataset.v === v); });
}
window.addEventListener("hashchange", route);

/* ======================= данные рынка ======================= */
var DATA = { uni: null, meta: null, map: {}, sectors: [] };
function loadData() {
  return Promise.all([
    fetch("data/universe.json", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch("data/meta.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
    fetch("data/calendar.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
  ]).then(function (res) {
    DATA.cal = res[2] || null; renderNews();
    DATA.uni = res[0].t || []; DATA.meta = res[1] || { updated: res[0].updated, count: DATA.uni.length };
    DATA.map = {}; var secs = {};
    DATA.uni.forEach(function (t) { DATA.map[t.s] = t; if (t.sec) secs[t.sec] = 1; });
    DATA.sectors = Object.keys(secs).sort();
    var upd = DATA.meta.updated ? new Date(DATA.meta.updated) : null;
    var info = DATA.uni.length + " бумаг" + (DATA.meta.h4 ? " (H4: " + DATA.meta.h4 + ")" : "") + " · " + (upd ? upd.toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
    $("#dataInfo").textContent = info;
    $("#metaInfo").textContent = "Котировки: " + info + (DATA.meta.failedCount ? " · не загрузилось: " + DATA.meta.failedCount : "");
    var sel = $("#oSector"), cur = SCFG.sector;
    sel.innerHTML = '<option value="">все</option>' + DATA.sectors.map(function (s) { return "<option" + (s === cur ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("");
    $("#runScan").disabled = false;
    renderSectors(); renderNews(); renderJournal(true);   // цены появились: портфель и массовое закрытие
    if (SCFG.auto !== false) runScan();
  }).catch(function () {
    $("#dataInfo").textContent = "данные недоступны";
    $("#hits").innerHTML = '<div class="panel empty">Котировки ещё не загружены. После первого запуска обновления на GitHub (15–25 минут) здесь появится весь рынок.</div>';
  });
}

/* ======================= сканер ======================= */
var SCFG = Object.assign({ tf: "D", dir: "long", setups: { breakK: 1, breakN: 1, prevHigh: 1, line: 1, flatLow: 1, flatRetest: 1, third: 1, dbl: 1 },
  zIn: true, zNear: true, mn: true, w: true, earn: true, trg: false, rsi: false, cf: "0", beta: true, gap: false, rr: "2", cap: 10, sector: "" }, lsGet(LS_SCAN, {}));
var LAST = [];
function initScan() {
  var box = $("#oSetups"), html = "";
  Object.keys(SC.SETUPS).forEach(function (k) { html += '<label><input type="checkbox" data-setup="' + k + '"' + (SCFG.setups[k] ? " checked" : "") + "> " + esc(SC.SETUPS[k]) + "</label>"; });
  box.innerHTML = html;
  scanInputs();
  $$("[data-o-tf]").forEach(function (b) { b.onclick = function () { SCFG.tf = b.dataset.oTf; segSync(); saveScanCfg(); }; });
  $$("[data-o-dir]").forEach(function (b) { b.onclick = function () { SCFG.dir = b.dataset.oDir; segSync(); saveScanCfg(); }; });
  $("#scanOpts").addEventListener("change", function () { readScanCfg(); saveScanCfg(); });
  if (window.innerWidth < 900) $("#scanDetails").open = false;
  $("#runScan").disabled = true;
  $("#runScan").onclick = function () { runScan(); if (window.innerWidth < 900) setTimeout(function () { $("#scanSummary").scrollIntoView({ block: "start", behavior: "smooth" }); }, 120); };
  $("#hits").addEventListener("click", function (e) { var b = e.target.closest("[data-hit]"); if (b) openChart(b.dataset.s, LAST[+b.dataset.hit]); });
  var open = function () { var s = ($("#tickerSearch").value || "").trim().toUpperCase(); if (!s) return; if (DATA.map[s]) openChart(s, null); else toast("Тикера " + s + " нет в списке (капитализация от 10 млрд $)"); };
  $("#openTicker").onclick = open;
  $("#tickerSearch").addEventListener("keydown", function (e) { if (e.key === "Enter") open(); });
}
function scanInputs() {
  $$("[data-setup]").forEach(function (i) { i.checked = !!SCFG.setups[i.dataset.setup]; });
  $("#oZoneIn").checked = SCFG.zIn; $("#oZoneNear").checked = SCFG.zNear; $("#oMn").checked = SCFG.mn; $("#oW").checked = SCFG.w;
  $("#oEarn").checked = SCFG.earn; $("#oTrg").checked = SCFG.trg; $("#oRsi").checked = !!SCFG.rsi; $("#oRR").value = SCFG.rr; $("#oCf").value = SCFG.cf || "0"; $("#oBeta").checked = SCFG.beta !== false; $("#oGap").checked = !!SCFG.gap; $("#oCap").value = SCFG.cap;
  if (SCFG.sector != null && $("#oSector").querySelector('option[value="' + SCFG.sector.replace(/"/g, "") + '"]')) $("#oSector").value = SCFG.sector;
  segSync();
}
function segSync() {
  $$("[data-o-tf]").forEach(function (b) { b.classList.toggle("on", b.dataset.oTf === SCFG.tf); });
  $$("[data-o-dir]").forEach(function (b) { b.classList.toggle("on", b.dataset.oDir === SCFG.dir); });
}
function readScanCfg() {
  $$("[data-setup]").forEach(function (i) { SCFG.setups[i.dataset.setup] = i.checked ? 1 : 0; });
  SCFG.zIn = $("#oZoneIn").checked; SCFG.zNear = $("#oZoneNear").checked; SCFG.mn = $("#oMn").checked; SCFG.w = $("#oW").checked;
  SCFG.earn = $("#oEarn").checked; SCFG.trg = $("#oTrg").checked; SCFG.rsi = $("#oRsi").checked; SCFG.rr = $("#oRR").value; SCFG.cf = $("#oCf").value; SCFG.beta = $("#oBeta").checked; SCFG.gap = $("#oGap").checked; SCFG.cap = num($("#oCap").value) || 0; SCFG.sector = $("#oSector").value;
}
function saveScanCfg() { lsSet(LS_SCAN, SCFG); savePrefs(); }
function engineCfg(all) {
  var setups = all ? { breakK: 1, breakN: 1, prevHigh: 1, line: 1, flatLow: 1, flatRetest: 1, third: 1, dbl: 1 } : SCFG.setups;
  var zones = all ? ["in", "near"] : [].concat(SCFG.zIn ? ["in"] : [], SCFG.zNear ? ["near"] : []);
  return { tf: SCFG.tf, dirs: SCFG.dir === "both" ? ["long", "short"] : [SCFG.dir], setups: setups, tol: 0.75, stopAtr: 0.5,
    mnFilter: all ? false : SCFG.mn, wFilter: all ? false : SCFG.w, earnDays: 14, earnExclude: all ? false : SCFG.earn,
    minRR: all ? 0 : num(SCFG.rr) || 0, zones: zones, minCap: all ? 0 : SCFG.cap, sector: all ? "" : SCFG.sector, today: today(), minCf: all ? 0 : num(SCFG.cf) || 0, betaMin: all ? false : SCFG.beta !== false, noGap: all ? false : !!SCFG.gap };
}
function runScan() {
  if (!DATA.uni) return;
  readScanCfg(); saveScanCfg();
  var bar = $("#scanProg"); bar.style.width = "30%";
  setTimeout(function () {
    var t0 = performance.now();
    var res = SC.scan(DATA.uni, engineCfg(false));
    if (SCFG.trg) res = res.filter(function (h) { return h.trg && h.trg.length; });
    if (SCFG.rsi) res = res.filter(function (h) { return h.rsi && h.rsi.ok.length; });
    // группируем по бумаге и стороне: лучшая находка + остальные сетапы
    var groups = {}, order = [];
    res.forEach(function (h) { var key = h.s + "|" + h.dir; if (!groups[key]) { groups[key] = h; h.more = []; order.push(key); } else if (groups[key].more.indexOf(h.name) < 0 && groups[key].name !== h.name) groups[key].more.push(h.name); });
    LAST = order.map(function (k) { return groups[k]; });
    bar.style.width = "100%"; setTimeout(function () { bar.style.width = "0"; }, 400);
    var inZ = LAST.filter(function (h) { return h.zone === "in"; }).length;
    $("#scanSummary").textContent = "Найдено " + LAST.length + " бумаг (в зоне: " + inZ + ", на подходе: " + (LAST.length - inZ) + ") · " + Math.round(performance.now() - t0) + " мс";
    renderHits(); renderSectors();
  }, 30);
}
function renderHits() {
  var el = $("#hits");
  if (!LAST.length) { el.innerHTML = '<div class="panel empty">По этим условиям сейчас ничего нет. Ослабьте фильтры (R:R, «на подходе», шорты) или смените таймфрейм.</div>'; return; }
  el.innerHTML = LAST.slice(0, 300).map(function (h, i) {
    var zone = h.zone === "in" ? '<span class="tag up">в зоне</span>' : '<span class="tag acc">до зоны ' + fmt(Math.abs(h.dAtr), 1) + " ATR</span>";
    var trg = (h.trg || []).map(function (x) { return '<span class="tag warn">' + esc(x) + "</span>"; }).join(" ");
    var rs = rsiHtml(h.rsi) + (h.pa ? " " + paHtml(h.pa) : "") + (h.fu ? " " + paHtml(h.fu) + (isFinite(h.fu.up) ? ' <span class="tag">цель аналитиков ' + (h.fu.up >= 0 ? "+" : "") + Math.round(h.fu.up * 100) + "%</span>" : "") : "");
    var cfb = h.cf ? '<span class="tag ' + (h.cf.n >= 4 ? "up" : h.cf.n >= 3 ? "acc" : "") + '" title="Структурные факторы слияния">слияние ' + h.cf.n + "/" + h.cf.of + "</span>" : "";
    var earn = isFinite(h.eDays) && h.eDays >= 0 ? '<span class="tag' + (h.eDays <= 14 ? " down" : "") + '">отчёт ' + (h.eDays <= 30 ? "через " + h.eDays + " дн." : esc(h.e)) + "</span>" : "";
    return '<button type="button" class="hit ' + h.dir + '" data-hit="' + i + '" data-s="' + esc(h.s) + '">' +
      '<div class="row between"><span class="tk">' + esc(h.s) + '</span><span class="tag ' + (h.dir === "long" ? "up" : "down") + '">' + (h.dir === "long" ? "покупка" : "шорт") + " · " + esc(h.tf) + "</span></div>" +
      '<div class="nm">' + esc(h.n || "") + (h.sec ? " · " + esc(h.sec) : "") + "</div>" +
      '<div class="small"><b>' + esc(h.name) + "</b>" + (h.more.length ? ' <span class="muted">+ ' + esc(h.more.join(", ")) + "</span>" : "") + "</div>" +
      '<div class="row">' + zone + " " + cfb + " " + trg + " " + earn + "</div>" + (rs.trim() ? '<div class="row">' + rs + "</div>" : "") +
      '<div class="nums"><div><span>Вход</span>' + px(h.entry) + "</div><div><span>Стоп</span>" + px(h.stop) + "</div><div><span>Тейк</span>" + px(h.take) + "</div><div><span>R:R</span>" + (isFinite(h.rr) ? "1:" + fmt(h.rr, 1) : "—") + "</div></div>" +
      '<div class="row">' + trendTag(h.mT, "MN") + " " + trendTag(h.wT, "W") + "</div></button>";
  }).join("") + (LAST.length > 300 ? '<div class="note">Показаны первые 300. Сузьте фильтры.</div>' : "");
}

/* ======================= график ======================= */
var CH = { chart: null, s: null, hit: null, tf: "D", data: null, ro: null };
function openChart(s, hit) {
  CH.s = s; CH.hit = hit; CH.tf = hit ? (hit.tf === "W" || hit.tf === "H4" ? hit.tf : "D") : "D";
  var t = DATA.map[s] || {};
  $("#chTitle").textContent = s; $("#chName").textContent = (t.n || "") + (t.sec ? " · " + t.sec : "") + (t.mc ? " · " + fmt(t.mc, 0) + " млрд $" : "");
  $("#chartModal").classList.add("on"); document.body.style.overflow = "hidden";
  $("#chartBox").innerHTML = '<div class="empty">Загрузка графика…</div>';
  renderSide();
  fetch("data/charts/" + encodeURIComponent(s) + ".json").then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (d) { CH.data = d; drawChart(); })
    .catch(function () { $("#chartBox").innerHTML = '<div class="empty">График не загрузился. Откройте в TradingView по кнопке справа.</div>'; });
}
function closeChart() { $("#chartModal").classList.remove("on"); document.body.style.overflow = ""; if (CH.chart) { CH.chart.remove(); CH.chart = null; } }
function drawChart() {
  if (!CH.data || !window.LightweightCharts) return;
  $$("[data-ctf]").forEach(function (b) { b.classList.toggle("on", b.dataset.ctf === CH.tf); });
  if (CH.chart) { CH.chart.remove(); CH.chart = null; }
  var box = $("#chartBox"); box.innerHTML = "";
  var LC = window.LightweightCharts;
  var chart = LC.createChart(box, { autoSize: true, layout: { background: { type: "solid", color: css("--panel") }, textColor: css("--muted"), fontFamily: css("--font-body") },
    grid: { vertLines: { color: css("--line") }, horzLines: { color: css("--line") } }, rightPriceScale: { borderColor: css("--line") },
    timeScale: { borderColor: css("--line"), timeVisible: CH.tf === "H4", secondsVisible: false }, localization: { locale: "ru-RU" } });
  var up = css("--up"), dn = css("--down");
  var ser = chart.addCandlestickSeries({ upColor: up, downColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: false });
  var rows = CH.data[CH.tf] || [];
  if (!rows.length) { chart.remove(); box.innerHTML = '<div class="empty">' + (CH.tf === "H4" ? "4-часовых свечей по этой бумаге пока нет: они появятся после ближайшего обновления котировок." : "Нет данных.") + "</div>"; return; }
  ser.setData(rows.map(function (r) { return { time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }; }));
  // RSI(14) отдельной панелью снизу: 30 / 70, середина — «зона неинтересно»
  ser.priceScale().applyOptions({ scaleMargins: { top: 0.05, bottom: 0.27 } });
  var rv = rsiSeries(rows.map(function (r) { return r[4]; }));
  var rsiS = chart.addLineSeries({ priceScaleId: "rsi", color: css("--warn"), lineWidth: 1, lastValueVisible: true, priceLineVisible: false, title: "RSI" });
  chart.priceScale("rsi").applyOptions({ scaleMargins: { top: 0.78, bottom: 0.02 }, borderColor: css("--line") });
  rsiS.setData(rows.map(function (r, i) { return isFinite(rv[i]) ? { time: r[0], value: +rv[i].toFixed(1) } : null; }).filter(Boolean));
  // отметки свечных моделей (урок «Прайс экшен»): ↑ бычьи под свечой, ↓ медвежьи над свечой
  var pm = CH.data.pm && CH.data.pm[CH.tf];
  if (pm && $("#chMarks") && $("#chMarks").checked) {
    var SHORT = { pin: "Пин", eng: "Погл", har: "Хар", ham: "Молот", hang: "Повеш", ihm: "П.молот", star: "П.звезда", ms: "У.звезда", es: "В.звезда", twz: "Пинцет", "3in": "3 внутри", mar: "Марибозу", "3ws": "3 солдата", "3bc": "3 вороны" };
    ser.setMarkers(pm.map(function (m) {
      var codes = m.slice(1), bull = codes.filter(function (c) { return c.slice(-1) === "+"; }), bear = codes.filter(function (c) { return c.slice(-1) === "-"; });
      var use = bull.length >= bear.length ? bull : bear, isBull = use === bull;
      return { time: m[0], position: isBull ? "belowBar" : "aboveBar", color: isBull ? up : dn, shape: isBull ? "arrowUp" : "arrowDown",
        text: use.map(function (c) { return SHORT[c.slice(0, -1)] || c; }).join("+") };
    }).filter(function (m) { return m.text; }));
  }
  [30, 70].forEach(function (lv) { rsiS.createPriceLine({ price: lv, color: css("--muted"), lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: String(lv) }); });
  // развороты (зигзаг) с этого таймфрейма
  var st = (DATA.map[CH.s] || {})[CH.tf];
  if (st && st.p) {
    var zz = chart.addLineSeries({ color: css("--accent"), lineWidth: 1, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false });
    var pts = st.p.filter(function (p) { return rows[p[0]]; }).map(function (p) { return { time: rows[p[0]][0], value: p[2] }; });
    if (rows.length) pts.push({ time: rows[rows.length - 1][0], value: rows[rows.length - 1][4] });
    var seen = {}; pts = pts.filter(function (p) { if (seen[p.time]) return false; seen[p.time] = 1; return true; });
    zz.setData(pts);
  }
  var h = CH.hit;
  var line = function (price, color, title, style) { if (isFinite(price)) ser.createPriceLine({ price: price, color: color, lineWidth: 1, lineStyle: style == null ? 2 : style, axisLabelVisible: true, title: title }); };
  if (h) { line(h.level, css("--accent"), "уровень", 0); line(h.stop, dn, "стоп"); line(h.take, up, "тейк 80%"); }
  Store.list("plans").filter(function (p) { return p.ticker === CH.s && p.alertOn && !p.alertTriggered; }).forEach(function (p) { line(num(p.alertPrice), css("--warn"), "алерт", 1); });
  var n = rows.length, show = window.innerWidth < 820 ? 90 : CH.tf === "M" ? 180 : 160;
  chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - show), to: n + 3 });
  CH.chart = chart;
}
function rsiSeries(c, n) {
  n = n || 14; var out = c.map(function () { return NaN; });
  if (c.length <= n) return out;
  var au = 0, ad = 0, i;
  for (i = 1; i <= n; i++) { var d = c[i] - c[i - 1]; if (d > 0) au += d; else ad -= d; }
  au /= n; ad /= n; out[n] = ad === 0 ? 100 : 100 - 100 / (1 + au / ad);
  for (i = n + 1; i < c.length; i++) { var e = c[i] - c[i - 1]; au = (au * (n - 1) + Math.max(e, 0)) / n; ad = (ad * (n - 1) + Math.max(-e, 0)) / n; out[i] = ad === 0 ? 100 : 100 - 100 / (1 + au / ad); }
  return out;
}
function renderSide() {
  var s = CH.s, t = DATA.map[s] || {}, h = CH.hit;
  var found = h ? [h] : (DATA.map[s] ? ["D", "W", "H4"].filter(function (tf) { return t[tf]; }).reduce(function (acc, tf) {
    var c = engineCfg(true); c.tf = tf; c.dirs = ["long", "short"];
    return acc.concat(SC.scanTicker(t, c));
  }, []) : []);
  var mT = SC.trend(SC.view(t.M, 1)), wT = SC.trend(SC.view(t.W, 1)), dT = SC.trend(SC.view(t.D, 1));
  var ed = daysTo(t.e);
  var html = '<div class="row">' + trendTag(mT, "MN") + trendTag(wT, "W") + trendTag(dT, "D") + "</div>";
  html += '<div class="small">RSI(14): ' + ["M", "W", "D", "H4"].filter(function (k) { return t[k]; }).map(function (k) { var x = rsiVal(t, k); return (k === "M" ? "MN" : k) + " <b class=\"mono\">" + (isFinite(x) ? fmt(x, 0) : "—") + "</b>" + rsiZone(x); }).join(" · ") + "</div>";
  if (t.D && t.D.gp != null) html += '<div class="small">Гэпы (больше 0,5 ATR): <b>' + Math.round(t.D.gp * 100) + "% дней</b>" + (t.D.gp > 0.15 ? ' <span class="tag">ходит гэпами — уровни пробивает открытием</span>' : "") + "</div>";
  html += '<div class="small">Цена: <b class="mono">' + px(t.px) + "</b>" + (t.e ? ' · отчёт: <b>' + esc(t.e) + "</b>" + (isFinite(ed) && ed >= 0 && ed <= 14 ? ' <span class="tag down">через ' + ed + " дн.</span>" : "") : "") + "</div>";
  if (found.length) {
    var f = found[0];
    html += '<div class="stack" style="gap:6px"><h3>' + (h ? "Находка сканера" : "Паттерны сейчас") + "</h3>";
    found.slice(0, 3).forEach(function (x, i) {
      html += '<div class="kv"><div class="small"><span class="tag ' + (x.dir === "long" ? "up" : "down") + '">' + (x.dir === "long" ? "покупка" : "шорт") + " · " + x.tf + "</span> <b>" + esc(x.name) + '</b></div><div class="note">' + esc(x.why) + "</div>" +
        '<div class="small mono">вход ' + px(x.entry) + " · стоп " + px(x.stop) + " · тейк " + px(x.take) + " · R:R " + (isFinite(x.rr) ? "1:" + fmt(x.rr, 1) : "—") + "</div>" +
        ((x.trg || []).length ? '<div class="small">Триггер: ' + x.trg.map(esc).join(", ") + "</div>" : '<div class="note">Триггера пока нет — ждём свечу в зоне.</div>') +
        (rsiHtml(x.rsi) ? '<div class="row">' + rsiHtml(x.rsi) + "</div>" : "") +
        (x.pa && (x.pa.ok.length || x.pa.warn.length) ? '<div class="row">' + paHtml(x.pa) + "</div>" : "") + cfHtml(x.cf) +
        (!h ? '<button type="button" class="btn ghost small" data-usehit="' + i + '">Показать уровни на графике</button>' : "") + "</div>";
    });
    html += "</div>";
    CH.found = found;
    if (!h) CH.hit = null;
  } else {
    html += '<div class="note">По правилам сканера паттернов сейчас нет. Можно всё равно добавить в watchlist.</div>';
  }
  html += paBlock(t);
  html += fundBlock(t, base0(h, found));
  var base = h || found[0] || null;
  var lvl = base ? base.level : t.px, isAbove = isFinite(t.px) && isFinite(lvl) ? t.px >= lvl : true;
  html += '<form class="stack" id="wlForm" style="gap:8px"><h3>В watchlist и алерт</h3><div class="fields">' +
    '<label class="f"><span>Цена алерта</span><input type="number" step="any" id="wlPrice" value="' + (isFinite(lvl) ? (+lvl).toFixed(Math.abs(lvl) >= 1 ? 2 : 4) : "") + '"></label>' +
    '<label class="f"><span>Условие</span><select id="wlDir"><option value="below"' + (isAbove ? " selected" : "") + '>цена опустится до</option><option value="above"' + (!isAbove ? " selected" : "") + ">цена поднимется до</option></select></label></div>" +
    '<label class="chk"><input type="checkbox" id="wlAlert" checked><span>Прислать алерт в Telegram</span></label>' +
    '<label class="f"><span>Заметка</span><input type="text" id="wlNote" value="' + esc(base ? base.name : "") + '"></label>' +
    '<button class="btn pri" type="submit">Добавить в watchlist</button></form>';
  html += '<div class="row"><button class="btn" type="button" id="toCalc">Записать сделку</button>' +
    '<a class="btn" href="https://www.tradingview.com/chart/?symbol=' + encodeURIComponent(s) + '" target="_blank" rel="noopener">TradingView</a>' +
    '<a class="btn" href="https://finviz.com/quote.ashx?t=' + encodeURIComponent(s) + '" target="_blank" rel="noopener">Finviz</a></div>';
  html += '<div class="note">Синяя ломаная — развороты по ATR. Это подсказка: уровни и триггер проверяйте глазами.</div>';
  var side = $("#chartSide"); side.innerHTML = html;
  var cpb = $("#copyPrompt"); if (cpb) cpb.onclick = function () {
    var text = aiPrompt(s, t.n), done = function () { toast("Запрос скопирован — вставьте в Claude или ChatGPT"); };
    try { navigator.clipboard.writeText(text).then(done, function () { window.prompt("Скопируйте запрос:", text); }); } catch (e) { window.prompt("Скопируйте запрос:", text); }
  };
  $("#wlForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var b = CH.hit || (CH.found && CH.found[0]) || null;
    var p = { id: uid("p"), ticker: s, tf: b ? b.tf : "D", dir: b ? b.dir : "long", trend: TREND[mT], setup: b ? JSETUP[b.k] : SETUPS[SETUPS.length - 1],
      zone: b ? px(b.entry) : "", entry: b ? +(+b.entry).toFixed(4) : "", stop: b ? +(+b.stop).toFixed(4) : "", take: b ? +(+b.takeLevel).toFixed(4) : "",
      alertOn: $("#wlAlert").checked, alertPrice: num($("#wlPrice").value), alertDir: $("#wlDir").value, alertTriggered: null,
      report: t.e || "", status: "wait", note: $("#wlNote").value, created: Date.now() };
    Store.put("plans", p);
    toast(s + " добавлена в watchlist" + (p.alertOn ? ", алерт на " + px(p.alertPrice) : ""));
    drawChart();
  });
  $("#toCalc").onclick = function () { prefillTrade(s, CH.hit || (CH.found && CH.found[0]) || null); closeChart(); location.hash = "#trade"; };
  $$("[data-usehit]", side).forEach(function (b) { b.onclick = function () { CH.hit = CH.found[+b.dataset.usehit]; CH.tf = CH.hit.tf; drawChart(); }; });
}

/* ======================= сделка: чек-лист + калькулятор ======================= */
var UI = lsGet(LS_UI, {});
var dir = UI.dir || "long", checks = UI.checks || {}, lastCalc = null, addTo = null, lastViol = [];
function initTrade() {
  $("#t_setup").innerHTML = opts(SETUPS, UI.setup || SETUPS[0]);
  $("#t_trigger").innerHTML = opts(TRIGGERS, UI.trigger || TRIGGERS[0]);
  $("#t_ticker").value = UI.ticker || ""; $("#t_tf").value = UI.tf || "D";
  fillStratSelect(UI.strategy || "");
  var html = "";
  CHECKS.forEach(function (g) {
    html += '<div class="chk-group"><h3>' + esc(g.g) + "</h3>";
    g.items.forEach(function (it) { html += '<label class="chk"><input type="checkbox" id="' + it.id + '"' + (checks[it.id] ? " checked" : "") + "><span>" + esc(it.t) + (it.crit ? ' <span class="tag crit">обязательно</span>' : "") + "</span></label>"; });
    html += "</div>";
  });
  $("#checklist").innerHTML = html;
  var C = UI.calc || { dep: 100000, risk: 1, comm: 0.05, fix: 0, entry: 250, stop: 242, take: 290, tp: "0.8" };
  setCalc(C);
  if (UI.calc) $("#calcNote").textContent = "Последние введённые значения.";
  setDir(dir, true);
  $("#v-trade").addEventListener("input", onTradeChange);
  $("#v-trade").addEventListener("change", onTradeChange);
  $("#dirLong").onclick = function () { setDir("long"); };
  $("#dirShort").onclick = function () { setDir("short"); };
  $("#resetChecks").onclick = function () { checks = {}; $$("#checklist input").forEach(function (i) { i.checked = false; }); onTradeChange(); };
  $("#toJournal").onclick = tradeToJournal;
}
function setCalc(C) { $("#c_dep").value = C.dep; $("#c_risk").value = C.risk; $("#c_comm").value = C.comm; $("#c_fix").value = C.fix; $("#c_entry").value = C.entry; $("#c_stop").value = C.stop; $("#c_take").value = C.take; $("#c_tp").value = C.tp; }
function prefillTrade(s, h) {
  $("#t_ticker").value = s;
  if (h) {
    $("#t_setup").value = JSETUP[h.k] || SETUPS[0];
    var stm = Store.list("strategies").find(function (x) { return (x.setups || []).indexOf(JSETUP[h.k]) >= 0 && ((x.tf || []).indexOf(h.tf) >= 0 || !(x.tf || []).length); });
    if (stm) $("#t_strategy").value = stm.id; $("#t_tf").value = h.tf === "W" || h.tf === "H4" ? h.tf : "D";
    var c = readCalc(); c.entry = +(+h.entry).toFixed(4); c.stop = +(+h.stop).toFixed(4); c.take = +(+h.takeLevel).toFixed(4); c.tp = "0.8";
    setCalc(c); setDir(h.dir, true);
    $("#calcNote").textContent = "Цифры из сканера: вход у уровня, стоп за уровнем на 0,5 ATR, тейк — следующий уровень. Поправьте по факту на графике.";
    if (h.trg && h.trg.length) { var tm = { "пинбар": TRIGGERS[4], "поглощение": TRIGGERS[3], "харами": TRIGGERS[2], "ложный пробой одной свечой": TRIGGERS[0], "ложный пробой двумя свечами": TRIGGERS[1],
      "молот": TRIGGERS[9], "перевёрнутый молот": TRIGGERS[9], "утренняя звезда": TRIGGERS[10], "вечерняя звезда": TRIGGERS[10], "пинцет": TRIGGERS[11], "три внутри вверх": TRIGGERS[12], "три внутри вниз": TRIGGERS[12],
      "бычий марибозу": TRIGGERS[13], "медвежий марибозу": TRIGGERS[13], "три белых солдата": TRIGGERS[13], "три чёрных вороны": TRIGGERS[13], "повешенный": TRIGGERS[9], "падающая звезда": TRIGGERS[9] }; if (tm[h.trg[0]]) $("#t_trigger").value = tm[h.trg[0]]; }
    checks = {}; if (h.mT !== (h.dir === "long" ? "down" : "up")) checks.c1 = true; if (!(isFinite(h.eDays) && h.eDays >= 0 && h.eDays <= 14)) checks.c10 = true; if (h.rsi && h.rsi.ok.length) checks.c15 = true; var nr = newsRisk(); if (!nr.today.length && !nr.monday && !(h.fu && h.fu.warn.some(function (w) { return /бета|против|падает|растёт —/.test(w); })) && sectorLoad(s) < 2) checks.c17 = true;
    if (h.cf && h.cf.n >= 3 && h.trg.length && !(h.pa && h.pa.warn.some(function (w) { return /слабеют|против нас/.test(w); }))) checks.c16 = true;
    $$("#checklist input").forEach(function (i) { i.checked = !!checks[i.id]; });
  }
  onTradeChange();
}
function setDir(d, silent) { dir = d; $("#dirLong").classList.toggle("on", d === "long"); $("#dirShort").classList.toggle("on", d === "short"); if (!silent) onTradeChange(); else calc(); }
function readCalc() { return { dep: num($("#c_dep").value), risk: num($("#c_risk").value), comm: num($("#c_comm").value) || 0, fix: num($("#c_fix").value) || 0, entry: num($("#c_entry").value), stop: num($("#c_stop").value), take: num($("#c_take").value), tp: $("#c_tp").value }; }
function computePosition(c, direction) {
  var r = { ok: false, err: "" }, sign = direction === "long" ? 1 : -1;
  if (!(c.dep > 0) || !(c.risk > 0)) { r.err = "Укажите депозит и риск."; return r; }
  if (!isFinite(c.entry) || !isFinite(c.stop)) { r.err = "Укажите вход и стоп."; return r; }
  if (sign * (c.entry - c.stop) <= 0) { r.err = direction === "long" ? "Для покупки стоп должен быть ниже входа." : "Для шорта стоп должен быть выше входа."; return r; }
  var hasTake = isFinite(c.take);
  if (hasTake && sign * (c.take - c.entry) <= 0) { r.err = direction === "long" ? "Для покупки тейк должен быть выше входа." : "Для шорта тейк должен быть ниже входа."; return r; }
  var dist = Math.abs(c.entry - c.stop), cp = c.comm / 100, riskUsd = c.dep * c.risk / 100;
  var perShare = dist + c.entry * cp + c.stop * cp;
  var shares = Math.floor((riskUsd - 2 * c.fix) / perShare);
  if (!(shares > 0)) { r.err = "Риска не хватает даже на одну акцию: уменьшите стоп или комиссию."; return r; }
  var vol = shares * c.entry, realRisk = shares * perShare + 2 * c.fix;
  r = { ok: true, dist: dist, riskUsd: riskUsd, shares: shares, vol: vol, volPct: vol / c.dep * 100, realRisk: realRisk, stopPct: dist / c.entry * 100, add: Math.floor(shares / 2) };
  if (hasTake) {
    var k = parseFloat(c.tp) || 1, tEff = c.entry + (c.take - c.entry) * k;
    var gross = Math.abs(tEff - c.entry) * shares, commT = shares * (c.entry + tEff) * cp + 2 * c.fix;
    r.tEff = tEff; r.profit = gross - commT; r.rr = r.profit / realRisk; r.profitPctDep = r.profit / c.dep * 100;
  }
  return r;
}
function calc() {
  var c = readCalc(), r = computePosition(c, dir); lastCalc = { c: c, r: r };
  var o = $("#calcOut");
  if (!r.ok) { o.innerHTML = '<div class="kv" style="grid-column:1/-1"><div class="k">Расчёт</div><div class="small neg">' + esc(r.err) + "</div></div>"; verdict(); return; }
  var h = kv("Акций по риску", fmt(r.shares, 0), "big") + kv("Риск, $", money(r.realRisk)) + kv("Объём", money(r.vol)) + kv("Доля депозита", fmt(r.volPct, 0) + "%") + kv("До стопа", fmt(r.stopPct, 2) + "%");
  if (isFinite(r.rr)) h += kv("Тейк в ордер", px(r.tEff)) + kv("Прибыль на тейке", money(r.profit)) + kv("К депозиту", fmt(r.profitPctDep, 2) + "%") + kv("R:R (чистыми)", "1 : " + fmt(r.rr, 1), "big");
  h += kv("Добор при пробое с 3-го раза (½)", fmt(r.add, 0) + " акц.");
  var par = addTo && Store.get("trades", addTo);
  if (par) h += '<div class="kv" style="grid-column:1/-1"><div class="k">Докупка к сделке ' + esc(par.ticker) + " от " + esc(par.date) + '</div><div class="small">Это отдельная сделка: своя ТВХ, свой стоп за своим паттерном, риск от текущего депозита. После записи в журнал стопы открытых частей перенесутся на стоп докупки. <button class="btn ghost small" type="button" id="cancelAdd">Не докупка</button></div></div>';
  if (r.volPct > 100) h += '<div class="kv" style="grid-column:1/-1"><div class="k">Маржа</div><div class="small">Объём больше депозита в ' + fmt(r.volPct / 100, 1) + " раза: нужно плечо. Допустимо, если риск остаётся 1%.</div></div>";
  o.innerHTML = h; verdict();
  var ca = $("#cancelAdd"); if (ca) ca.onclick = function () { addTo = null; calc(); };
}
function verdict() {
  var missing = [];
  CHECKS.forEach(function (g) { g.items.forEach(function (it) { if (it.crit && !checks[it.id]) missing.push(it.t); }); });
  var el = $("#verdict"), r = lastCalc && lastCalc.r, cls, html;
  var needLower = /Отскок/.test($("#t_trigger").value) && !checks.c8;
  if (r && !r.ok) { cls = "no"; html = "<b>Расчёт не сходится</b><div class='small'>" + esc(r.err) + "</div>"; }
  else if (missing.length) { cls = "wait"; html = "<b>Ждать: не выполнено обязательных пунктов — " + missing.length + "</b><ul class='small'>" + missing.map(function (m) { return "<li>" + esc(m) + "</li>"; }).join("") + "</ul>"; }
  else if (!isFinite(r.rr)) { cls = "wait"; html = "<b>Укажите тейк</b><div class='small'>Тейк — следующий ценовой уровень.</div>"; }
  else if (r.rr < 2) { cls = "no"; html = "<b>Не входить: R:R 1 : " + fmt(r.rr, 1) + "</b><div class='small'>Минимум 1:2 для отработанного сетапа. Ищите вход с более коротким стопом или следующий уровень для тейка.</div>"; }
  else if (needLower) { cls = "wait"; html = "<b>Ждать подтверждения на младшем ТФ</b><div class='small'>Отскок пинбаром или двумя свечами — только после слома структуры на младшем таймфрейме.</div>"; }
  else if (r.rr < 3) { cls = "wait"; html = "<b>Можно, но R:R 1 : " + fmt(r.rr, 1) + " ниже 1:3</b><div class='small'>Для сетапа, который у вас в журнале стабильно в плюсе.</div>"; }
  else { cls = "ok"; html = "<b>Сделка по правилам: R:R 1 : " + fmt(r.rr, 1) + "</b><div class='small'>Вход по закрытию свечи, стоп не двигаем.</div>"; }
  // урок «Индивидуальная стратегия»: сделка должна соответствовать договору
  var stg = Store.get("strategies", $("#t_strategy").value);
  lastViol = [];
  if (stg && !stg.del) {
    lastViol = stViolations(stg, { setup: $("#t_setup").value, trigger: $("#t_trigger").value, tf: $("#t_tf").value, dir: dir, rr: r && r.ok ? r.rr : NaN,
      risk: readCalc().risk, ticker: ($("#t_ticker").value || "").toUpperCase() });
    if (lastViol.length) { cls = "no"; html = "<b>Нарушение договора «" + esc(stg.name) + "» — не входить</b><ul class='small'>" + lastViol.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" + html; }
    else html += "<div class='small'>Сделка соответствует договору «" + esc(stg.name) + "»." + (stg.time === "open" ? " Вход — на открытии рынка." : stg.time === "close" ? " Вход — в последние минуты перед закрытием." : "") + "</div>";
  }
  // урок «Фундамент»: новости, понедельник, диверсификация
  var extra = [], nr = newsRisk(), tk = ($("#t_ticker").value || "").toUpperCase(), sl = sectorLoad(tk);
  if (nr.monday) extra.push("<b>" + esc(nr.offText) + ":</b> по договору новые сделки не открываем — отбираем бумаги и ставим алерты.");
  if (nr.today.length) extra.push("<b>Сегодня сильная новость:</b> " + esc(nr.today.map(newsLine).join("; ")) + ". Новость — казино: перед ней в сделку не входим.");
  else if (nr.tomorrow.length) extra.push("Завтра сильная новость: " + esc(nr.tomorrow.map(newsLine).join("; ")) + ".");
  if (sl >= 2) extra.push("В секторе " + esc((DATA.map[tk] || {}).sec || "") + " уже открыто сделок: " + sl + ". Диверсифицируйте — не все яйца в одну корзину.");
  if (extra.length) { if (cls === "ok" && (nr.monday || nr.today.length)) cls = "wait"; html += extra.map(function (x) { return "<div class='small'>" + x + "</div>"; }).join(""); }
  el.className = "verdict " + cls; el.innerHTML = html;
}

/* ======================= новости, понедельник, сектора (урок «Фундамент») ======================= */
var NEWS_RU = { "Non-Farm Employment Change": "Non-Farm Payrolls (занятость вне с/х)", "Unemployment Rate": "Уровень безработицы", "CPI m/m": "Инфляция CPI м/м", "CPI y/y": "Инфляция CPI г/г",
  "Core CPI m/m": "Базовая инфляция CPI м/м", "Core PCE Price Index m/m": "Базовый индекс цен PCE м/м", "Federal Funds Rate": "Решение ФРС по ставке", "FOMC Statement": "Заявление ФРС",
  "FOMC Press Conference": "Пресс-конференция ФРС", "Advance GDP q/q": "ВВП (предварительный)", "Prelim GDP q/q": "ВВП (уточнённый)", "Final GDP q/q": "ВВП (финальный)",
  "Core Retail Sales m/m": "Базовые розничные продажи", "Retail Sales m/m": "Розничные продажи", "ISM Manufacturing PMI": "ISM производство", "ISM Services PMI": "ISM услуги",
  "PPI m/m": "Цены производителей PPI", "Core PPI m/m": "Базовый PPI", "JOLTS Job Openings": "Вакансии JOLTS", "FOMC Meeting Minutes": "Протокол ФРС" };
function newsEvents() {
  var all = [].concat((DATA.cal && DATA.cal.events) || [], (Store.st.calendar && Store.st.calendar.events) || []), seen = {}, now = Date.now();
  return all.map(function (e) { return { d: new Date(e.t), n: NEWS_RU[e.n] || e.n, f: e.f, p: e.p, rule: e.rule }; })
    .filter(function (e) { var k = e.d.toISOString().slice(0, 13) + e.n; if (isNaN(e.d) || seen[k] || e.d.getTime() < now - 2 * 3600e3 || e.d.getTime() > now + 8 * 864e5) return false; seen[k] = 1; return true; })
    .sort(function (a, b) { return a.d - b.d; });
}
function dayKey(d) { return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate(); }
function newsRisk() {
  var t0 = new Date(), t1 = new Date(Date.now() + 864e5), ev = newsEvents();
  var off = dayOff(t0);
  return { today: ev.filter(function (e) { return dayKey(e.d) === dayKey(t0); }), tomorrow: ev.filter(function (e) { return dayKey(e.d) === dayKey(t1); }), monday: !!off, offText: off, all: ev };
}
function newsLine(e) {
  return e.d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) + " — " + e.n + (e.f ? " (прогноз " + e.f + (e.p ? ", было " + e.p : "") + ")" : "");
}
function renderNews() {
  var bar = $("#newsBar"); if (!bar) return;
  var nr = newsRisk(), parts = [], hidden = lsGet("osipov.newsHide", "") === dayKey(new Date());
  if (nr.monday) parts.push("<b>" + esc(nr.offText) + ":</b> по договору не торгуем — отбираем бумаги и ставим алерты.");
  var pf = portfolioOpen(), thr = massThreshold();
  if (thr && pf.n && pf.pct >= thr && (nr.today.length || nr.tomorrow.length)) parts.push("<b>Массовое закрытие портфеля:</b> открытые позиции дают " + (pf.pct >= 0 ? "+" : "") + fmt(pf.pct, 1) + "% к депозиту, а " + (nr.today.length ? "сегодня" : "завтра") + " «казиношная» новость. По опыту автора — зафиксировать все прибыльные позиции (" + pf.prof + "), около нуля можно оставить.");
  if (nr.today.length) parts.push("<b>Сегодня:</b> " + esc(nr.today.map(newsLine).join("; ")) + ". Перед сильной новостью в новые сделки не входим, прибыльные позиции частично фиксируем.");
  if (nr.tomorrow.length) parts.push("<b>Завтра:</b> " + esc(nr.tomorrow.map(newsLine).join("; ")) + ".");
  if (!parts.length && nr.all.length) { var e = nr.all[0]; parts.push("Ближайшая важная новость США: <b>" + esc(e.d.toLocaleDateString("ru-RU", { weekday: "short", day: "numeric", month: "short" }) + ", " + newsLine(e)) + "</b>."); }
  if (!parts.length || hidden) { bar.hidden = true; return; }
  bar.innerHTML = parts.join(" ") + ' <span class="muted small">Время — ваше местное.' + (nr.all.some(function (x) { return x.rule; }) ? " Даты NFP по правилу «первая пятница» — сверяйте с investing.com." : "") +
    '</span> <button class="btn ghost small" type="button" id="newsHide">Скрыть до завтра</button>';
  bar.hidden = false;
  $("#newsHide").onclick = function () { lsSet("osipov.newsHide", dayKey(new Date())); bar.hidden = true; };
}
function sectorLoad(tk) {
  var sec = (DATA.map[tk] || {}).sec; if (!sec) return 0;
  return Store.list("trades").filter(function (x) { return (x.status || "open") === "open" && x.ticker !== tk && (DATA.map[x.ticker] || {}).sec === sec; }).length;
}
// «Весь сектор смотрит наверх»: доля бумаг сектора с восходящим трендом на MN и W
function renderSectors() {
  var box = $("#secBody"); if (!box || !DATA.uni) return;
  var S = {};
  DATA.uni.forEach(function (t) {
    if (!t.sec) return; var x = S[t.sec] = S[t.sec] || { n: 0, m: 0, w: 0, wd: 0, hits: 0, open: 0 };
    x.n++; if (SC.trend(SC.view(t.M, 1)) === "up") x.m++; var w = SC.trend(SC.view(t.W, 1)); if (w === "up") x.w++; if (w === "down") x.wd++;
  });
  (LAST || []).forEach(function (h) { if (S[h.sec]) S[h.sec].hits++; });
  Store.list("trades").forEach(function (x) { var sec = (DATA.map[x.ticker] || {}).sec; if ((x.status || "open") === "open" && S[sec]) S[sec].open++; });
  var rows = Object.keys(S).map(function (k) { return [k, S[k]]; }).sort(function (a, b) { return b[1].w / b[1].n - a[1].w / a[1].n; });
  var pc = function (a, n) { return n ? Math.round(a / n * 100) : 0; };
  var mo = new Date().getMonth(), season = mo >= 9 ? '<p class="note"><b>Сезонность (IV квартал):</b> по опыту автора перед Новым годом часто растут потребительский и финансовый сектора — проверьте их в первую очередь.</p>' : "";
  box.innerHTML = season + '<p class="note">Сектор часто идёт целиком: если почти весь сектор смотрит вверх, ищите в нём лучшую бумагу — самый сильный фундамент и лучшую точку входа. Но не складывайте все сделки в один сектор. Нажмите на сектор — сканер покажет только его.</p>' +
    '<table class="sectab"><tr><th>Сектор</th><th class="n">Бумаг</th><th class="n">MN вверх</th><th class="n">W вверх</th><th class="n">W вниз</th><th class="n">Находок</th><th class="n">Открыто</th></tr>' +
    rows.map(function (r) { var x = r[1], wu = pc(x.w, x.n);
      return '<tr data-sec="' + esc(r[0]) + '"><td>' + esc(r[0]) + (SCFG.sector === r[0] ? ' <span class="tag acc">фильтр</span>' : "") + '</td><td class="n">' + x.n + '</td><td class="n">' + pc(x.m, x.n) + '%</td><td class="n ' + (wu >= 60 ? "pos" : wu <= 30 ? "neg" : "") + '">' + wu + '%</td><td class="n">' + pc(x.wd, x.n) + '%</td><td class="n">' + (x.hits || "") + '</td><td class="n">' + (x.open || "") + "</td></tr>"; }).join("") + "</table>" +
    (SCFG.sector ? '<div class="row"><button class="btn ghost small" type="button" id="secAll">Показать все сектора</button></div>' : "");
  $$("#secBody tr[data-sec]").forEach(function (tr) { tr.onclick = function () { SCFG.sector = tr.dataset.sec; $("#oSector").value = SCFG.sector; saveScanCfg(); runScan(); }; });
  var all = $("#secAll"); if (all) all.onclick = function () { SCFG.sector = ""; $("#oSector").value = ""; saveScanCfg(); runScan(); };
}
var saveUiTimer = null;
function onTradeChange(e) {
  if (e && e.target && e.target.type === "checkbox") checks[e.target.id] = e.target.checked;
  calc();
  clearTimeout(saveUiTimer);
  savePrefs();
  saveUiTimer = setTimeout(function () { UI = { dir: dir, checks: checks, strategy: $("#t_strategy").value, setup: $("#t_setup").value, trigger: $("#t_trigger").value, ticker: $("#t_ticker").value, tf: $("#t_tf").value, calc: readCalc() }; lsSet(LS_UI, UI); }, 400);
}
function reasonText() {
  var done = []; CHECKS.forEach(function (g) { g.items.forEach(function (it) { if (checks[it.id]) done.push(it.t); }); });
  return $("#t_setup").value + ". Триггер: " + $("#t_trigger").value + (done.length ? ". Выполнено: " + done.join("; ") + "." : "");
}
function tradeToJournal() {
  var c = readCalc(), r = computePosition(c, dir);
  editing = { isNew: true, obj: { id: uid("t"), date: today(), ticker: ($("#t_ticker").value || "").toUpperCase(), tf: $("#t_tf").value, dir: dir, setup: $("#t_setup").value, trigger: $("#t_trigger").value,
    reason: reasonText(), before: "", deposit: c.dep, entry: c.entry, stop: c.stop, take: r.ok && isFinite(r.tEff) ? +r.tEff.toFixed(4) : c.take, shares: r.ok ? r.shares : "", riskPct: c.risk, riskUsd: r.ok ? +r.realRisk.toFixed(2) : "",
    status: "open", exit: "", pnl: "", closeWhy: "", chbd: "", after: "", created: Date.now() } };
  var par = addTo && Store.get("trades", addTo);
  if (par && par.ticker === editing.obj.ticker && (par.dir || "long") === dir) editing.obj.parent = par.id;
  addTo = null;
  if ($("#t_strategy").value) { editing.obj.strategy = $("#t_strategy").value; if (lastViol.length) editing.obj.viol = lastViol.slice(); }
  location.hash = "#journal"; renderJournal();
  setTimeout(function () { var el = $("#editWrap"); if (el) el.scrollIntoView({ block: "start" }); }, 50);
}

/* ======================= журнал ======================= */
var jFilter = "all", editing = null;
var EXAMPLES = [
  { id: "ex1", ex: 1, date: "пример", ticker: "AMZN", tf: "D", dir: "long", setup: JSETUP.prevHigh, status: "take", riskUsd: 1000, pnl: 3100 },
  { id: "ex2", ex: 1, date: "пример", ticker: "NFLX", tf: "D", dir: "long", setup: JSETUP.breakK, status: "stop", riskUsd: 1000, pnl: -1000 },
  { id: "ex3", ex: 1, date: "пример", ticker: "AVGO", tf: "W", dir: "long", setup: JSETUP.third, status: "open", riskUsd: 900, pnl: "" }
];
function tradeR(t) { var p = num(t.pnl), rk = num(t.riskUsd); return isFinite(p) && rk > 0 ? p / rk : NaN; }
function closed(t) { return t.status && t.status !== "open"; }
function renderJournal(soft) {
  var all = Store.list("trades").sort(function (a, b) { return (b.date || "").localeCompare(a.date || "") || (b.created || 0) - (a.created || 0); });
  var showEx = !all.length, base = showEx ? EXAMPLES : all, rows = base;
  if (jFilter === "open") rows = rows.filter(function (t) { return !closed(t); });
  if (jFilter === "closed") rows = rows.filter(closed);
  var cl = base.filter(function (t) { return closed(t) && isFinite(num(t.pnl)); });
  var wins = cl.filter(function (t) { return num(t.pnl) > 0; }), loss = cl.filter(function (t) { return num(t.pnl) < 0; });
  var sum = cl.reduce(function (a, t) { return a + num(t.pnl); }, 0);
  var gp = wins.reduce(function (a, t) { return a + num(t.pnl); }, 0), gl = Math.abs(loss.reduce(function (a, t) { return a + num(t.pnl); }, 0));
  var rs = cl.map(tradeR).filter(isFinite), avgR = rs.length ? rs.reduce(function (a, b) { return a + b; }, 0) / rs.length : NaN;
  var chbd = base.filter(function (t) { return closed(t) && t.chbd; }).length;
  var h = showEx ? '<div class="kv" style="grid-column:1/-1"><div class="k">Журнал пуст</div><div class="small">Серые строки — пример. Они исчезнут после первой вашей записи.</div></div>' : "";
  h += kv("Сделок закрыто", fmt(cl.length, 0) + (base.length - cl.length ? ' <span class="tag">+' + (base.length - cl.length) + " откр.</span>" : ""));
  h += kv("Доля прибыльных", cl.length ? fmt(wins.length / cl.length * 100, 0) + "%" : "—");
  h += kv("Итог, $", '<span class="' + (sum >= 0 ? "pos" : "neg") + '">' + money(sum) + "</span>", "big");
  h += kv("Средний R", isFinite(avgR) ? '<span class="' + (avgR >= 0 ? "pos" : "neg") + '">' + fmt(avgR, 2) + "</span>" : "—");
  h += kv("Профит-фактор", gl > 0 ? fmt(gp / gl, 2) : (gp > 0 ? "∞" : "—"));
  h += kv("Заполнено ЧБД", cl.length ? fmt(chbd, 0) + " из " + fmt(cl.length, 0) : "—");
  var pf = showEx ? null : portfolioOpen();
  if (pf && pf.n) h += kv("Открытые позиции", '<span class="' + (pf.pct >= 0 ? "pos" : "neg") + '">' + (pf.pct >= 0 ? "+" : "") + fmt(pf.pct, 1) + "%</span> к депозиту" + (massThreshold() && pf.pct >= massThreshold() ? ' <span class="tag warn">порог массового закрытия</span>' : ""));
  $("#jStats").innerHTML = h;
  renderStratStats(cl);
  var th = '<thead><tr><th>Дата</th><th>Тикер</th><th>ТФ</th><th>Сторона</th><th>Сетап</th><th>Статус</th><th class="n">Риск $</th><th class="n">Итог $</th><th class="n">R</th><th></th></tr></thead>';
  var tb = rows.map(function (t) {
    var R = tradeR(t), p = num(t.pnl), st = t.status || "open", stc = st === "take" ? "up" : st === "stop" ? "down" : st === "open" ? "acc" : "";
    return '<tr class="' + (t.ex ? "ex" : "") + '"><td class="mono">' + esc(t.date) + "</td><td><b>" + esc(t.ticker || "—") + "</b></td><td>" + esc(t.tf || "") + '</td><td><span class="tag ' + (t.dir === "short" ? "down" : "up") + '">' + (t.dir === "short" ? "шорт" : "покупка") + '</span></td><td class="small">' + esc(t.setup || "") + (t.parent ? ' <span class="tag acc">докупка</span>' : "") + '</td><td><span class="tag ' + stc + '">' + esc(STATUS[st] || st) + "</span>" + (st === "open" && atBE(t) ? ' <span class="tag up">стоп в БУ</span>' : "") + ((t.partials || []).length ? ' <span class="tag">частично</span>' : "") + '</td><td class="n">' + (isFinite(num(t.riskUsd)) ? money(num(t.riskUsd)) : "—") + '</td><td class="n ' + (p > 0 ? "pos" : p < 0 ? "neg" : "") + '">' + (isFinite(p) ? money(p) : "—") + '</td><td class="n">' + (isFinite(R) ? fmt(R, 2) : "—") + "</td><td>" + (t.ex ? "" : '<button class="btn ghost small" type="button" data-edit="' + esc(t.id) + '">Открыть</button>') + "</td></tr>";
  }).join("");
  $("#jTable").innerHTML = th + "<tbody>" + (tb || '<tr><td colspan="10" class="empty">Нет записей в этом фильтре</td></tr>') + "</tbody>";
  var by = {}; cl.forEach(function (t) { var k = t.setup || "Без сетапа"; (by[k] = by[k] || []).push(t); });
  var keys = Object.keys(by);
  var sh = '<thead><tr><th>Сетап</th><th class="n">Сделок</th><th class="n">Прибыльных</th><th class="n">Сумма R</th><th class="n">Средний R</th><th>Вывод</th></tr></thead><tbody>';
  if (!keys.length) sh += '<tr><td colspan="6" class="empty">Появится после первых закрытых сделок</td></tr>';
  keys.sort(function (a, b) { return by[b].length - by[a].length; }).forEach(function (k) {
    var arr = by[k], w = arr.filter(function (t) { return num(t.pnl) > 0; }).length, rr = arr.map(tradeR).filter(isFinite), s = rr.reduce(function (a, b) { return a + b; }, 0), av = rr.length ? s / rr.length : NaN;
    var tag = arr.length < 5 ? '<span class="tag">мало данных</span>' : s < 0 ? '<span class="tag down">убрать или пересмотреть</span>' : av >= 0.5 ? '<span class="tag up">рабочий</span>' : '<span class="tag warn">наблюдать</span>';
    sh += "<tr><td>" + esc(k) + '</td><td class="n">' + arr.length + '</td><td class="n">' + fmt(w / arr.length * 100, 0) + '%</td><td class="n ' + (s >= 0 ? "pos" : "neg") + '">' + fmt(s, 2) + '</td><td class="n">' + fmt(av, 2) + "</td><td>" + tag + "</td></tr>";
  });
  $("#jSetups").innerHTML = sh + "</tbody>";
  if (!(soft && editing && editing.dirty)) renderEdit();
}
function selKV(n, l, pairs, v) { return '<label class="f"><span>' + esc(l) + '</span><select name="' + n + '" id="f_' + n + '">' + pairs.map(function (p) { return '<option value="' + esc(p[0]) + '"' + (p[0] === v ? " selected" : "") + ">" + esc(p[1]) + "</option>"; }).join("") + "</select></label>"; }
function fld(n, l, type, v) { return '<label class="f"><span>' + esc(l) + '</span><input name="' + n + '" id="f_' + n + '" type="' + type + '"' + (type === "number" ? ' step="any"' : "") + ' value="' + esc(v == null ? "" : v) + '"></label>'; }
function sel(n, l, list, v) { return '<label class="f"><span>' + esc(l) + '</span><select name="' + n + '" id="f_' + n + '">' + opts(list, v) + "</select></label>"; }
function area(n, l, v) { return '<label class="f"><span>' + esc(l) + '</span><textarea name="' + n + '" id="f_' + n + '">' + esc(v || "") + "</textarea></label>"; }
function readForm(f, base) {
  var o = JSON.parse(JSON.stringify(base));
  $$("input,select,textarea", f).forEach(function (el) { if (!el.name) return; var v = el.value; if (el.type === "number") v = v === "" ? "" : num(v); if (el.type === "checkbox") v = el.checked; o[el.name] = v; });
  if (o.ticker) o.ticker = String(o.ticker).toUpperCase();
  return o;
}
function renderEdit() {
  var w = $("#editWrap");
  if (!editing) { w.innerHTML = ""; return; }
  var t = editing.obj; editing.dirty = false;
  w.innerHTML = '<form class="panel stack edit-panel" id="tradeForm" novalidate><div class="row between"><h2>' + (editing.isNew ? "Новая запись" : "Сделка " + esc(t.ticker || "")) + '</h2><button class="btn ghost" type="button" id="cancelEdit">Закрыть</button></div>' +
    '<h3>Вход</h3><div class="fields">' + fld("date", "Дата", "date", t.date) + fld("ticker", "Тикер", "text", t.ticker) + sel("tf", "ТФ", ["D", "W", "MN", "H4"], t.tf) +
    '<label class="f"><span>Сторона</span><select name="dir" id="f_dir"><option value="long"' + (t.dir !== "short" ? " selected" : "") + '>Покупка</option><option value="short"' + (t.dir === "short" ? " selected" : "") + ">Шорт</option></select></label>" +
    fld("deposit", "Депозит, $", "number", t.deposit) + fld("riskPct", "Риск, %", "number", t.riskPct) + fld("entry", "Вход", "number", t.entry) + fld("stop", "Стоп", "number", t.stop) + fld("take", "Тейк", "number", t.take) + fld("shares", "Акций", "number", t.shares) + fld("riskUsd", "Риск, $", "number", t.riskUsd) +
    '</div><div class="fields wide">' + sel("setup", "Сетап", SETUPS, t.setup) + sel("trigger", "Триггер", TRIGGERS, t.trigger) + selKV("strategy", "Стратегия", stPairs(), t.strategy || "") + "</div>" +
    ((t.viol || []).length ? '<div class="note neg">При входе нарушено правило договора: ' + esc(t.viol.join("; ")) + "</div>" : "") +
    '<div class="fields wide">' + area("reason", "Почему вхожу (MN → W → D, триггер)", t.reason) + area("before", "Состояние до работы", t.before) + "</div>" +
    (editing.isNew && t.parent ? moveStopsBox(t) : "") +
    (!editing.isNew && (t.status || "open") === "open" ? '<div id="mgmt" class="stack"></div>' : mgmtLog(t)) +
    '<h3>Выход</h3><div class="fields"><label class="f"><span>Как закрылась</span><select name="status" id="f_status">' + Object.keys(STATUS).map(function (k) { return '<option value="' + k + '"' + (t.status === k ? " selected" : "") + ">" + STATUS[k] + "</option>"; }).join("") + "</select></label>" +
    fld("exit", "Цена выхода", "number", t.exit) + fld("pnl", "Итог, $", "number", t.pnl) + '</div><div class="note" id="pnlHint"></div>' +
    '<div class="fields wide">' + area("closeWhy", "Почему закрылась", t.closeWhy) + area("chbd", "ЧБД — что было дальше", t.chbd) + area("after", "Состояние после", t.after) + "</div>" +
    '<div class="row"><button class="btn pri" type="submit">Сохранить</button>' + (editing.isNew ? "" : '<button class="btn danger" type="button" id="delTrade">Удалить</button><span class="note" id="delAsk"></span>') + "</div></form>";
  var f = $("#tradeForm");
  f.addEventListener("input", function (e) { editing.dirty = true; if (["exit", "entry", "shares", "dir"].indexOf(e.target.name) >= 0) autoPnl(); });
  f.addEventListener("submit", function (e) {
    e.preventDefault();
    var o = readForm(f, editing.obj), moved = 0, mv = o.moveStops; delete o.moveStops;
    var orig = Store.get("trades", o.id);
    if (orig && !isFinite(num(o.stop0)) && num(orig.stop) !== num(o.stop)) { o.stop0 = orig.stop; addLog(o, "Стоп изменён вручную: " + px(num(orig.stop)) + " → " + px(num(o.stop))); }
    if (mv && o.parent && isFinite(num(o.stop))) moved = moveSiblingStops(o);
    Store.put("trades", o); editing = null; renderJournal(); toast(moved ? "Сделка сохранена, стопы перенесены: " + moved : "Сделка сохранена");
  });
  if ($("#mgmt")) renderMgmt();
  $("#cancelEdit").onclick = function () { editing = null; renderEdit(); };
  var del = $("#delTrade");
  if (del) { var armed = false; del.onclick = function () { if (!armed) { armed = true; del.textContent = "Точно удалить?"; $("#delAsk").textContent = "Нажмите ещё раз — запись удалится."; return; } Store.del("trades", editing.obj.id); editing = null; renderJournal(); }; }
  autoPnl(true);
}
function autoPnl(onlyHint) {
  var f = $("#tradeForm"); if (!f) return;
  var fe = function (n) { return f.querySelector('[name="' + n + '"]'); };
  var e = num(fe("entry").value), x = num(fe("exit").value), sh = num(fe("shares").value), d = fe("dir").value === "short" ? -1 : 1, h = $("#pnlHint");
  var part = partialSum(editing && editing.obj), pt = part ? " (включая частичные выходы: " + money(part) + ")" : "";
  if (isFinite(e) && isFinite(x) && sh >= 0) { var p = (x - e) * sh * d + part; h.textContent = "По цене выхода без комиссии: " + money(p) + pt + (onlyHint ? "" : " — подставлено в «Итог»"); if (!onlyHint) fe("pnl").value = p.toFixed(2); }
  else h.textContent = "Укажите цену выхода — итог посчитается сам (без комиссии), его можно поправить." + (part ? " Частичные выходы уже дали " + money(part) + "." : "");
}
/* ======================= сопровождение сделки ======================= */
var MGCUR = {};
function sgn(t) { return t && t.dir === "short" ? -1 : 1; }
function atBE(t) { var e = num(t.entry), s = num(t.stop); return isFinite(e) && isFinite(s) && sgn(t) * (s - e) >= 0; }
function partialSum(t) { return ((t && t.partials) || []).reduce(function (a, p) { return a + (num(p.pnl) || 0); }, 0); }
function addLog(t, text) { (t.log = t.log || []).push({ d: today(), t: text }); }
function openSiblings(t) { return Store.list("trades").filter(function (x) { return x.id !== t.id && (x.status || "open") === "open" && x.ticker === t.ticker && (x.dir || "long") === (t.dir || "long"); }); }
function moveStopsBox(t) {
  var sib = openSiblings(t);
  if (!sib.length) return "";
  return '<label class="chk"><input type="checkbox" name="moveStops" checked><span>Перенести стопы открытых частей ' + esc(t.ticker) + " (" + sib.length + " шт.) на стоп этой докупки. По уроку «Сопровождение»: при каждой новой ТВХ все стопы переезжают за её паттерн.</span></label>";
}
function moveSiblingStops(o) {
  var n = 0, ns = num(o.stop), s = sgn(o);
  openSiblings(o).forEach(function (x) {
    var cur = num(x.stop);
    if (isFinite(cur) && s * (ns - cur) <= 0) return; // текущий стоп не хуже нового
    if (!isFinite(num(x.stop0))) x.stop0 = x.stop;
    x.stop = ns; addLog(x, "Стоп перенесён на " + px(ns) + " (докупка от " + o.date + ")"); x.u = Date.now(); n++;
  });
  return n;
}
function mgmtLog(t) {
  var L = t.log || [];
  if (!L.length) return "";
  return '<div class="panel stack"><h3>Сопровождение — история</h3><ul class="small" style="margin:0;padding-left:18px">' + L.map(function (x) { return '<li><span class="mono">' + esc(x.d) + "</span> " + esc(x.t) + "</li>"; }).join("") + "</ul></div>";
}
function mgmtAct(fn) {
  var f = $("#tradeForm"); if (!f) return;
  var o = readForm(f, editing.obj);
  if (fn(o) === false) return;
  editing.obj = o;
  Store.put("trades", JSON.parse(JSON.stringify(o)));
}
function renderMgmt() {
  var box = $("#mgmt"), t = editing.obj, s = sgn(t);
  var e = num(t.entry), st = num(t.stop), tk = num(t.take), sh = num(t.shares), s0 = isFinite(num(t.stop0)) ? num(t.stop0) : st;
  var q = DATA.map[t.ticker], manual = isFinite(MGCUR[t.id]), cur = manual ? MGCUR[t.id] : (q ? q.px : NaN);
  var path = isFinite(cur) && isFinite(tk) && tk !== e ? (cur - e) / (tk - e) : NaN;
  var R = isFinite(cur) && isFinite(s0) && e !== s0 ? s * (cur - e) / Math.abs(e - s0) : NaN;
  var openPnl = isFinite(cur) && sh > 0 ? s * (cur - e) * sh : NaN, part = partialSum(t);
  var third = e + (tk - e) / 3, two = e + 2 * (tk - e) / 3, rep = q && q.e ? daysTo(q.e) : NaN;
  var h = '<h3>Сопровождение</h3><div class="tiles">' +
    kv("Текущая цена", px(cur) + ' <span class="tag">' + (manual ? "вручную" : "закрытие дня") + "</span>") +
    kv("Пройдено пути к тейку", isFinite(path) ? fmt(path * 100, 0) + "%" : "—", "big") +
    kv("Сейчас, R", isFinite(R) ? '<span class="' + (R >= 0 ? "pos" : "neg") + '">' + fmt(R, 2) + "</span>" : "—") +
    kv("Открытый итог", isFinite(openPnl) ? '<span class="' + (openPnl >= 0 ? "pos" : "neg") + '">' + money(openPnl) + "</span>" : "—") +
    (part ? kv("Зафиксировано", money(part)) : "") +
    kv("Стоп", px(st) + (atBE(t) ? ' <span class="tag up">БУ</span>' : "")) +
    kv("1/3 пути (сейф)", px(third)) + kv("2/3 пути", px(two)) + "</div>";
  var cls = "wait", adv;
  if (!isFinite(cur)) adv = "<b>Введите текущую цену</b> — бумаги нет в данных сканера.";
  else if (path < 0) adv = "<b>Позиция в минусе: стоп не двигаем и не убираем.</b><div class='small'>Работаем на статистику. Закрыть раньше стопа — только если структура сломалась против нас: две свечи в обратную сторону и слом, а не «кажется».</div>";
  else if (path < 1 / 3) adv = "<b>Ждём.</b><div class='small'>Стоп переносим только когда появилась новая ТВХ (пробой, ретест, выход из накопления, ложный пробой) и её подтверждает младший ТФ (H4).</div>";
  else if (path < 0.8) { cls = "ok"; adv = "<b>Пройдена треть пути.</b><div class='small'>Есть новая ТВХ — можно докупиться отдельной сделкой со своим риском, все стопы перенести за её паттерн. Правило сейфа (по желанию, лучше на W и MN): закрыть 50% и стоп в безубыток.</div>"; }
  else { cls = "ok"; adv = "<b>Цена у тейка.</b><div class='small'>Варианты: закрыть всё; или на личном счёте, если тренд в силе, закрыть 50% (иногда 80%), стоп в безубыток, тейк убрать и держать по тренду.</div>"; }
  if (atBE(t) && isFinite(cur)) adv += "<div class='small'>Стоп уже в безубытке — эта часть позиции без риска.</div>";
  if (q && path > 0) {
    // RSI в «пространстве позиции»: ob — перекупленность для покупки (для шорта — перепроданность)
    var hiZ = s > 0 ? "перекупленности" : "перепроданности";
    var rw = SC.rsiInfo(SC.view(q.W, s)), rm = SC.rsiInfo(SC.view(q.M, s)), rd = SC.rsiInfo(SC.view(q.D, s));
    if (rw.ob || rm.ob) adv += "<div class='small'><b>RSI: " + (rm.ob ? "MN" : "W") + " в " + hiZ + "</b> — пора думать о фиксации у ближайшего старшего уровня.</div>";
    else if (rd.ob) adv += "<div class='small'>RSI на дневке в " + hiZ + ": идут активные " + (s > 0 ? "покупки" : "продажи") + " — движение в нашу сторону.</div>";
    if (rd.div || rw.div) adv += "<div class='small'><b>RSI: " + (s > 0 ? "дивергенция" : "конвергенция") + " против позиции</b> (" + (rw.div ? "W" : "D") + ") — " + (s > 0 ? "покупатели" : "продавцы") + " заканчиваются. По уроку — фиксировать вручную.</div>";
  }
  if (q && isFinite(cur)) {
    var pd = SC.paInfo(q.D, s), pw = SC.paInfo(q.W, s), us = s > 0 ? "покупатели" : "продавцы";
    if (pd && pd.own.length >= 3) adv += "<div class='small'><b>Прайс экшен (D): " + us + " слабеют</b> — " + esc(pd.own.join(", ")) + ". Тренд затухает: думать о фиксации.</div>";
    else if (pw && pw.own.length >= 3) adv += "<div class='small'><b>Прайс экшен (W): " + us + " слабеют</b> — " + esc(pw.own.join(", ")) + ".</div>";
    if (pd && (pd.ch === "strong-" || pd.against.length)) adv += "<div class='small'><b>Свеча против позиции (D):</b> " + esc(pd.against.length ? pd.against.join(", ") : "большое тело без теней") + ". Если есть слом структуры — закрываем вручную.</div>";
  }
  var nrm = newsRisk();
  if ((nrm.today.length || nrm.tomorrow.length) && isFinite(path) && path > 0) adv += "<div class='small'><b>" + (nrm.today.length ? "Сегодня" : "Завтра") + " сильная новость</b> (" + esc((nrm.today.length ? nrm.today : nrm.tomorrow).map(newsLine).join("; ")) + "): прибыльную позицию перед новостью частично фиксируем — новость это казино.</div>";
  if (isFinite(rep) && rep >= 0 && rep <= 14) { adv += "<div class='small'><b>Через " + rep + " дн. отчёт:</b> прибыльную позицию частично фиксируем.</div>"; if (path > 0) cls = "wait"; }
  var mg = t.mg || {}, ml = { third: "пройдена треть", take: "цена у тейка", stop: "цена у стопа" };
  var tg = Object.keys(ml).filter(function (k) { return mg[k]; }).map(function (k) { return ml[k] + " (" + new Date(mg[k]).toLocaleDateString("ru-RU") + ")"; });
  if (tg.length) adv += "<div class='small muted'>Telegram уже сообщал: " + esc(tg.join(", ")) + ".</div>";
  h += '<div class="verdict ' + cls + '">' + adv + "</div>";
  h += '<div class="fields">' +
    '<label class="f"><span>Текущая цена (если другая)</span><input type="number" step="any" id="mg_cur" value="' + (manual ? MGCUR[t.id] : "") + '" placeholder="' + (isFinite(cur) ? cur : "") + '"></label>' +
    '<label class="f"><span>Новый стоп</span><input type="number" step="any" id="mg_stop"></label>' +
    '<label class="f"><span>Основание</span><select id="mg_why"><option>новая ТВХ: ретест</option><option>новая ТВХ: пробой</option><option>новая ТВХ: выход из накопления</option><option>новая ТВХ: ложный пробой</option><option>подтверждение на H4</option><option>правило сейфа</option></select></label>' +
    '<label class="f"><span>Зафиксировать часть</span><select id="mg_pct"><option value="50">50%</option><option value="80">80%</option><option value="33">33%</option></select></label>' +
    '<label class="f"><span>Цена фиксации</span><input type="number" step="any" id="mg_px" placeholder="' + (isFinite(cur) ? cur : "") + '"></label></div>';
  h += '<div class="row"><button class="btn" type="button" id="mg_be">Стоп в безубыток</button><button class="btn" type="button" id="mg_move">Перенести стоп</button><button class="btn" type="button" id="mg_part">Зафиксировать часть</button><button class="btn" type="button" id="mg_add">Докупка (новая ТВХ)</button></div>';
  h += '<details class="sec"><summary>Когда закрывать вручную</summary><div class="body small"><ul><li>Нарисовался максимум: <b>две свечи в обратную сторону</b>.</li><li>И подтверждён <b>слом структуры</b> (коррекция = импульс, импульс не обновил) — не «мне кажется».</li><li>Причину запишите в «Почему закрылась», а потом заполните ЧБД. Если «зря закрыл» повторяется — не смотрите в терминал: только стоп или тейк.</li></ul></div></details>';
  h += mgmtLog(t);
  box.innerHTML = h;
  $("#mg_cur").addEventListener("change", function () { var v = num(this.value); if (isFinite(v)) MGCUR[t.id] = v; else delete MGCUR[t.id]; renderMgmt(); });
  $("#mg_be").onclick = function () { mgmtAct(function (o) { if (atBE(o)) { toast("Стоп уже в безубытке"); return false; } if (!isFinite(num(o.stop0))) o.stop0 = o.stop; o.stop = o.entry; addLog(o, "Стоп в безубыток (" + px(num(o.entry)) + ")"); toast("Стоп перенесён в безубыток"); }); };
  $("#mg_move").onclick = function () { var ns = num($("#mg_stop").value), why = $("#mg_why").value; mgmtAct(function (o) {
    if (!isFinite(ns)) { toast("Укажите новый стоп"); return false; }
    if (sgn(o) * (ns - num(o.stop)) <= 0) { toast("Стоп двигаем только в сторону прибыли"); return false; }
    if (isFinite(cur) && sgn(o) * (cur - ns) <= 0) { toast("Новый стоп по другую сторону от текущей цены"); return false; }
    if (!isFinite(num(o.stop0))) o.stop0 = o.stop; o.stop = ns; addLog(o, "Стоп перенесён на " + px(ns) + " — " + why); toast("Стоп перенесён"); }); };
  $("#mg_part").onclick = function () { var pct = +$("#mg_pct").value, p = num($("#mg_px").value); if (!isFinite(p)) p = cur; mgmtAct(function (o) {
    var n = Math.floor(num(o.shares) * pct / 100);
    if (!isFinite(p)) { toast("Укажите цену фиксации"); return false; }
    if (!(n >= 1)) { toast("Слишком мало акций для частичного выхода"); return false; }
    var pnl = sgn(o) * (p - num(o.entry)) * n;
    (o.partials = o.partials || []).push({ d: today(), n: n, px: p, pnl: +pnl.toFixed(2) });
    o.shares = num(o.shares) - n; addLog(o, "Зафиксировано " + pct + "% (" + n + " акц.) по " + px(p) + ": " + money(pnl));
    toast("Часть зафиксирована. Не забудьте стоп в безубыток"); }); };
  $("#mg_add").onclick = function () {
    addTo = t.id; $("#t_ticker").value = t.ticker; $("#t_tf").value = t.tf || "D"; setDir(t.dir || "long", true);
    checks = {}; $$("#checklist input").forEach(function (i) { i.checked = false; });
    location.hash = "#trade"; onTradeChange(); toast("Докупка: найдите новую ТВХ, поставьте стоп за её паттерн и посчитайте риск");
  };
}

function toCsv() {
  var cols = ["date", "ticker", "tf", "dir", "setup", "trigger", "reason", "before", "deposit", "riskPct", "riskUsd", "entry", "stop0", "stop", "take", "shares", "status", "exit", "pnl", "closeWhy", "chbd", "after", "log"];
  var head = ["Дата", "Тикер", "ТФ", "Сторона", "Сетап", "Триггер", "Почему вхожу", "Состояние до", "Депозит", "Риск %", "Риск $", "Вход", "Стоп начальный", "Стоп", "Тейк", "Акций", "Статус", "Выход", "Итог $", "Почему закрылась", "ЧБД", "Состояние после", "Сопровождение"];
  var q = function (v) { v = v == null ? "" : String(v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  var val = function (t, c) {
    if (c === "status") return STATUS[t.status] || t.status;
    if (c === "dir") return t.dir === "short" ? "шорт" : "покупка";
    if (c === "stop0") return isFinite(num(t.stop0)) ? t.stop0 : t.stop;
    if (c === "log") return (t.log || []).map(function (x) { return x.d + " " + x.t; }).join(" | ");
    if (c === "setup") return (t.setup || "") + (t.parent ? " (докупка)" : "");
    return t[c];
  };
  return [head.join(";")].concat(Store.list("trades").map(function (t) { return cols.map(function (c) { return q(val(t, c)); }).join(";"); })).join("\n");
}
function initJournal() {
  $$("[data-jf]").forEach(function (b) { b.onclick = function () { jFilter = b.dataset.jf; $$("[data-jf]").forEach(function (x) { x.classList.toggle("on", x === b); }); renderJournal(); }; });
  $("#newTrade").onclick = function () { var c = readCalc(); editing = { isNew: true, obj: { id: uid("t"), date: today(), ticker: "", tf: "D", dir: "long", setup: SETUPS[0], trigger: TRIGGERS[0], reason: "", before: "", deposit: c.dep, riskPct: c.risk, entry: "", stop: "", take: "", shares: "", riskUsd: "", status: "open", exit: "", pnl: "", closeWhy: "", chbd: "", after: "", created: Date.now() } }; renderEdit(); };
  $("#jTable").addEventListener("click", function (e) { var b = e.target.closest("[data-edit]"); if (!b) return; var t = Store.get("trades", b.dataset.edit); if (t) { editing = { obj: JSON.parse(JSON.stringify(t)), isNew: false }; renderEdit(); $("#editWrap").scrollIntoView({ block: "start" }); } });
  $("#copyCsv").onclick = function () {
    var csv = toCsv(), box = $("#csvBox");
    if (!Store.list("trades").length) { box.innerHTML = '<p class="note">В журнале пока нет ваших сделок.</p>'; return; }
    var show = function (msg) { box.innerHTML = '<div class="panel stack"><span class="note">' + msg + '</span><textarea class="copybox" id="csvText" readonly>' + esc(csv) + "</textarea></div>"; var ta = $("#csvText"); ta.focus(); ta.select(); };
    try { navigator.clipboard.writeText(csv).then(function () { show("CSV скопирован. Вставьте в Excel или Google Таблицы (разделитель — точка с запятой)."); }, function () { show("Текст выделен — нажмите Ctrl+C."); }); } catch (err) { show("Текст выделен — нажмите Ctrl+C."); }
  };
}

/* ======================= watchlist ======================= */
var pEdit = null;
function renderPlan(soft) {
  var order = { alert: 0, wait: 1, in: 2, cancel: 3 };
  var rows = Store.list("plans").sort(function (a, b) { return (order[a.status] == null ? 1 : order[a.status]) - (order[b.status] == null ? 1 : order[b.status]) || (b.created || 0) - (a.created || 0); });
  var th = '<thead><tr><th>Тикер</th><th>Сторона</th><th>Чего жду</th><th class="n">Вход / стоп / тейк</th><th>Алерт</th><th>Отчёт</th><th>Статус</th><th></th></tr></thead>';
  var tb = rows.map(function (p) {
    var dt = daysTo(p.report), rep = p.report ? '<span class="mono">' + esc(p.report) + "</span>" + (isFinite(dt) && dt >= 0 && dt <= 14 ? ' <span class="tag warn">через ' + dt + " дн.</span>" : "") : "—";
    var al = p.alertOn ? (p.alertTriggered ? '<span class="tag warn">сработал ' + esc(new Date(p.alertTriggered).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })) + "</span>" : '<span class="tag acc">' + (p.alertDir === "above" ? "≥ " : "≤ ") + px(num(p.alertPrice)) + "</span>") : '<span class="tag">нет</span>';
    var st = p.status || "wait", stc = st === "alert" ? "warn" : st === "in" ? "up" : st === "cancel" ? "" : "acc";
    return "<tr><td><b>" + esc(p.ticker) + "</b>" + (p.note ? '<div class="small muted">' + esc(p.note) + "</div>" : "") + '</td><td><span class="tag ' + (p.dir === "short" ? "down" : "up") + '">' + (p.dir === "short" ? "шорт" : "покупка") + "</span> " + esc(p.tf || "") + '</td><td class="small">' + esc(p.setup || "") + '</td><td class="n">' + px(num(p.entry)) + " / " + px(num(p.stop)) + " / " + px(num(p.take)) + "</td><td>" + al + "</td><td>" + rep + '</td><td><span class="tag ' + stc + '">' + esc(PSTATUS[st] || st) + "</span></td>" +
      '<td class="row" style="flex-wrap:nowrap">' + (DATA.map[p.ticker] ? '<button class="btn ghost small" type="button" data-pchart="' + esc(p.ticker) + '">График</button>' : "") + '<button class="btn ghost small" type="button" data-pedit="' + esc(p.id) + '">Изменить</button></td></tr>';
  }).join("");
  $("#pTable").innerHTML = th + "<tbody>" + (tb || '<tr><td colspan="8" class="empty">Пусто. Добавляйте бумаги из сканера кнопкой «В watchlist» или вручную.</td></tr>') + "</tbody>";
  if (!(soft && pEdit && pEdit.dirty)) renderPlanEdit();
}
function renderPlanEdit() {
  var w = $("#planEdit"); if (!pEdit) { w.innerHTML = ""; return; }
  var p = pEdit.obj; pEdit.dirty = false;
  w.innerHTML = '<form class="panel stack edit-panel" id="planForm" novalidate><div class="row between"><h2>' + (pEdit.isNew ? "Новая бумага" : esc(p.ticker)) + '</h2><button class="btn ghost" type="button" id="pCancel">Закрыть</button></div>' +
    '<div class="fields">' + fld("ticker", "Тикер", "text", p.ticker) + sel("tf", "ТФ", ["D", "W", "MN", "H4"], p.tf) +
    '<label class="f"><span>Сторона</span><select name="dir"><option value="long"' + (p.dir !== "short" ? " selected" : "") + '>Покупка</option><option value="short"' + (p.dir === "short" ? " selected" : "") + ">Шорт</option></select></label>" +
    fld("entry", "Вход", "number", p.entry) + fld("stop", "Стоп", "number", p.stop) + fld("take", "Тейк (уровень)", "number", p.take) + fld("report", "Дата отчёта", "date", p.report) +
    '<label class="f"><span>Статус</span><select name="status">' + Object.keys(PSTATUS).map(function (k) { return '<option value="' + k + '"' + (p.status === k ? " selected" : "") + ">" + PSTATUS[k] + "</option>"; }).join("") + "</select></label></div>" +
    '<div class="fields wide">' + sel("setup", "Чего жду", SETUPS, p.setup) + "</div>" +
    '<h3>Алерт в Telegram</h3><div class="fields"><label class="chk" style="align-self:end"><input type="checkbox" name="alertOn"' + (p.alertOn ? " checked" : "") + "><span>Включён</span></label>" +
    fld("alertPrice", "Цена алерта", "number", p.alertPrice) + '<label class="f"><span>Условие</span><select name="alertDir"><option value="below"' + (p.alertDir !== "above" ? " selected" : "") + '>опустится до</option><option value="above"' + (p.alertDir === "above" ? " selected" : "") + ">поднимется до</option></select></label></div>" +
    (p.alertTriggered ? '<label class="chk"><input type="checkbox" name="rearm"><span>Сработал ' + esc(new Date(p.alertTriggered).toLocaleString("ru-RU")) + " — включить заново</span></label>" : "") +
    area("note", "Заметка (уровни, условия входа)", p.note) +
    '<div class="row"><button class="btn pri" type="submit">Сохранить</button>' + (pEdit.isNew ? "" : '<button class="btn" type="button" id="pToCalc">В калькулятор</button><button class="btn danger" type="button" id="pDel">Удалить</button>') + "</div></form>";
  var f = $("#planForm");
  f.addEventListener("input", function () { pEdit.dirty = true; });
  f.addEventListener("submit", function (e) { e.preventDefault(); var o = readForm(f, pEdit.obj); if (o.rearm) o.alertTriggered = null; delete o.rearm; Store.put("plans", o); pEdit = null; renderPlan(); toast("Сохранено"); });
  $("#pCancel").onclick = function () { pEdit = null; renderPlanEdit(); };
  var c = $("#pToCalc"); if (c) c.onclick = function () { var o = readForm(f, pEdit.obj); $("#t_ticker").value = o.ticker; var cc = readCalc(); cc.entry = o.entry; cc.stop = o.stop; cc.take = o.take; setCalc(cc); setDir(o.dir || "long", true); $("#t_setup").value = o.setup; onTradeChange(); location.hash = "#trade"; };
  var d = $("#pDel"); if (d) { var armed = false; d.onclick = function () { if (!armed) { armed = true; d.textContent = "Точно удалить?"; return; } Store.del("plans", pEdit.obj.id); pEdit = null; renderPlan(); }; }
}
function initPlan() {
  $("#newPlan").onclick = function () { pEdit = { isNew: true, obj: { id: uid("p"), ticker: "", tf: "D", dir: "long", setup: SETUPS[2], entry: "", stop: "", take: "", report: "", status: "wait", alertOn: true, alertPrice: "", alertDir: "below", alertTriggered: null, note: "", created: Date.now() } }; renderPlanEdit(); };
  $("#pTable").addEventListener("click", function (e) {
    var b = e.target.closest("[data-pedit]"); if (b) { var p = Store.get("plans", b.dataset.pedit); if (p) { pEdit = { isNew: false, obj: JSON.parse(JSON.stringify(p)) }; renderPlanEdit(); window.scrollTo(0, 0); } return; }
    var g = e.target.closest("[data-pchart]"); if (g) openChart(g.dataset.pchart, null);
  });
}

/* ======================= шпаргалка ======================= */
function spark(pts, level, mark, labels) {
  var W = 260, H = 120, pad = 12, all = pts.concat(level != null ? [level] : []), min = Math.min.apply(null, all), max = Math.max.apply(null, all);
  var X = function (i) { return pad + i * (W - 2 * pad) / (pts.length - 1); }, Y = function (v) { return H - pad - (v - min) * (H - 2 * pad) / (max - min || 1); };
  var d = pts.map(function (v, i) { return (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1); }).join(" ");
  var s = '<svg viewBox="0 0 ' + W + " " + H + '" aria-hidden="true">';
  if (level != null) s += '<line x1="' + pad + '" x2="' + (W - pad) + '" y1="' + Y(level) + '" y2="' + Y(level) + '" stroke="var(--muted)" stroke-dasharray="4 4"/>';
  s += '<path d="' + d + '" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>';
  (labels || []).forEach(function (l) { s += '<text x="' + X(l[0]) + '" y="' + (Y(pts[l[0]]) + (l[2] || -6)) + '" font-size="10" text-anchor="middle" fill="var(--muted)">' + l[1] + "</text>"; });
  if (mark != null) s += '<circle cx="' + X(mark) + '" cy="' + Y(pts[mark]) + '" r="5" fill="var(--up)"/><text x="' + X(mark) + '" y="' + (Y(pts[mark]) + 18) + '" font-size="10" text-anchor="middle" fill="var(--up)" font-weight="700">ТВХ</text>';
  return s + "</svg>";
}
function initGuide() {
  var cards = [
    { t: "Слом: коррекция = импульс", p: "Нисходящая структура, затем коррекция больше последнего импульса. Вход — ретест уровня начала последнего импульса.", svg: spark([90, 60, 75, 40, 55, 22, 64, 55, 88], 55, 7, [[5, "И", 14], [6, "К=И"]]) },
    { t: "Импульс не обновил → слом", p: "Импульс не обновил минимум (первый признак), коррекция ломает структуру. Вход — ретест уровня слома. Это же 1-2-3.", svg: spark([90, 52, 70, 30, 50, 38, 64, 50, 86], 50, 7, [[3, "1", 14], [4, "2"], [5, "3", 14]]) },
    { t: "Пробой с 3-го раза", p: "Тест 1, тест 2, накопление. ТВХ-1 — ложный пробой низа, ТВХ-2 — пробой (добор в 2 раза меньше), ТВХ-3 — ретест.", svg: spark([20, 70, 52, 70, 58, 62, 55, 73, 69, 92], 70, 6, [[1, "т1"], [3, "т2"], [7, "пробой"]]) },
    { t: "Флет: выход и ретест", p: "Во флете торгуем только от границ. Консервативно — выход из накопления и вход на ретесте.", svg: spark([30, 60, 44, 60, 45, 59, 46, 72, 61, 88], 60, 8, [[7, "выход"]]) }
  ];
  var sec = function (title, body, open) { return '<details class="sec"' + (open ? " open" : "") + "><summary>" + esc(title) + '</summary><div class="body">' + body + "</div></details>"; };
  var html = '<div class="panel stack"><h2>Лучшие сетапы автора</h2><div class="cards">' + cards.map(function (c) { return '<div class="card">' + c.svg + "<h4>" + esc(c.t) + "</h4><p>" + esc(c.p) + "</p></div>"; }).join("") + "</div></div>";
  html += sec("Лист подсказки: весь курс коротко", "<ol><li><b>Месяц → неделя → день.</b> Тренд по четырём точкам: что с максимумами и что с минимумами? Повышаются — только покупки; понижаются — только шорты; хаотично — флет: торгуем от границ, в середине не торгуем, выход из флета — ретест (это уже тренд).</li><li><b>Импульс и коррекция.</b> Торгуем окончание коррекции. Большой импульс на старшем ТФ — переходим на младший и ждём коррекцию там. Импульс не обновил — первый признак слома (это же 1-2-3); коррекция больше импульса — слом.</li><li><b>Уровень.</b> Окончание каждого импульса и коррекции — уровень («здесь был рынок»). ТВХ — только от ценового уровня, желательно у круглой цифры (у бумаги за 11 $ круглые 11 и 11,5). От уровня до уровня на своём ТФ.</li><li><b>Четыре точки входа:</b> ложный пробой (одной свечой, двумя, свечной моделью), отскок (те же варианты), пробой (с 1-го раза — новости, не торгуем; со 2-го — по закрытию свечи; с 3-го — лучший, это флет от низа к верху), ретест (предыдущего максимума, накопления, уровня слома; «кто проспал — ждёт ретест»). Вход по закрытию свечи. По тренду разворотные ТВХ против тренда не ищем.</li><li><b>Скользящие</b> — помощник: психологический уровень и динамическая поддержка. Снизу — тенденция вверх, сверху — вниз. Вход: скользящая вместе с уровнем (ложный пробой скользящей + отскок от круглого уровня — «пушка») или пересечение 50-й и 200-й. Скопление проверяйте и на младшем ТФ.</li><li><b>RSI:</b> 30/70, середина — не торгуем. H4 в перекупленности — пошли покупки; D — покупает крупный игрок; W — смотрим исторические максимумы и крупные уровни; MN — покупать уже нечего, ищем продажу после разворота. Вход: выход из перепроданности через 30 по тренду.</li><li><b>Фигуры</b> — через импульс и коррекцию. Двойная вершина и дно — только на исторических экстремумах, иначе это паттерн M/W, то есть флет: торгуем выход и ретест, на ретесте нужно чёткое подтверждение, иначе пропускаем. ГиП и двойные — тейк на высоту фигуры. Флаг — сильный импульс в 1–3 свечи и флет: лучший вход — ложный пробой низа, тейк — флагшток. Треугольники автор не торгует: ждёт пробой и ретест по тренду.</li><li><b>Идеальная точка входа:</b> 1) по торговому плану (например, коррекция к ретесту предыдущего максимума); 2) импульс, коррекция, тренд; 3) скользящие; 4) RSI у 30; 5) условия ТВХ — закрытие свечи на уровне, проверка на младшем ТФ.</li><li><b>Риск:</b> важно не сколько прошла бумага, а сколько вы её купили. Короткий стоп — большой объём при том же 0,5–1%. 0,75% в калькуляторе с комиссией ≈ 1% риска.</li><li><b>Четыре опоры:</b> торговый план (домашнее задание), риск, дневник, система (своя стратегия). Без дневника не получается ни у кого. Начать — выбрать, что торгуете: тренд (пробой с 3-го раза, ретест), флет (от границ, выход из накопления) или слом. Торговать на одной акции, пока не появится статистика.</li></ol>", true);
  html += sec("Как работает сканер", "<p>Каждый вечер после закрытия рынка США GitHub скачивает котировки ~1000 бумаг с капитализацией от 10 млрд $ и строит развороты (зигзаг по ATR) и RSI на месяце, неделе, дне и 4 часах. H4 — свечи 9:30–13:30 и 13:30–16:00 по Нью-Йорку за прошедшую сессию: для входа внутри дня смотрите живой график в TradingView. Кнопка «Сканировать» проверяет их по правилам ниже прямо на устройстве.</p><ul><li><b>Тренд</b> — по 4 точкам: три последних разворота плюс текущая цена.</li><li><b>Фильтр месяца</b>: против месячного тренда сделок нет.</li><li><b>В зоне</b> — цена в пределах ~0,75 ATR от уровня входа; <b>на подходе</b> — до 4 ATR: ставьте алерт.</li><li><b>Стоп</b> — за уровнем на 0,5 ATR, <b>тейк</b> — 80% пути до следующего уровня (или высота фигуры).</li><li><b>Триггер</b> — ложный пробой уровня, пинбар, поглощение или харами на последней закрытой свече.</li><li><b>RSI</b> — зелёные метки: выход из перепроданности или конвергенция (доп. подтверждение); серые: предупреждения (ждём выхода, старший ТФ в перекупленности).</li></ul><p>Сканер находит кандидатов. Решение о входе — по графику и чек-листу.</p>", true);
  html += sec("Три кита и главное правило", "<ul><li><b>Тренд — твой друг.</b> Против тренда не торгуем.</li><li><b>Цена учитывает всё.</b></li><li><b>История повторяется.</b></li></ul><p><b>В импульсе не покупаем и не продаём. Ждём окончания коррекции.</b> MN → W → D.</p>");
  html += sec("Азбука: шесть «букв»", '<div class="tbl-wrap"><table><thead><tr><th>Импульсы</th><th>Коррекции</th></tr></thead><tbody><tr><td><b>Обновил</b> — тренд</td><td><b>Стандартная</b> — тренд продолжается</td></tr><tr><td><b>Вровень</b> — флет под вопросом</td><td><b>Вровень</b> — флет</td></tr><tr><td><b>Не обновил</b> — первый признак слома</td><td><b>= новый импульс</b> — слом</td></tr></tbody></table></div><p>Пройдено 61,8% старшего импульса — покупки не рассматриваем.</p>');
  html += sec("Триггеры входа", "<ul><li><b>Ложный пробой</b> (1 свеча, 2 свечи, харами, поглощение) — стоп за ложным пробоем.</li><li><b>Отскок</b> пинбаром или двумя свечами — только с подтверждением сломом на младшем ТФ.</li><li><b>Пробой</b>: с 1-го раза не торгуем, со 2-го — по закрытию свечи, с 3-го — любимая ТВХ.</li><li><b>Ретест</b>: уровни, пробитые с 3-го раза, и уровни слома ретестятся почти всегда.</li></ul>");
  html += sec("RSI (индекс относительной силы)", "<ul><li><b>RSI(14), уровни 30 и 70.</b> Выше 70 — перекупленность, ниже 30 — перепроданность, середина — «зона неинтересно»: сигналов там нет.</li><li><b>Только по тренду.</b> Выход из перепроданности (пересечение 30 снизу вверх) — дополнительное подтверждение запланированной ТВХ: ретест, ложный пробой, нижняя граница флета. В шорт — выход из перекупленности через 70. Против тренда сигнал обманный.</li><li><b>Конвергенция</b> у зоны входа: цена обновила минимум, а RSI — нет (продавцы кончаются). Сильный повод искать покупку.</li><li><b>Дивергенция</b> на максимумах: цена обновила максимум, RSI — нет (покупатель кончился). Фиксируем вручную.</li><li>Перекупленность на <b>D</b> — идут активные покупки. На <b>W и MN</b> — пора думать о фиксации. Все ТФ в перекупленности — продолжение 50/50, лучше фиксировать.</li><li>На акциях D, W, MN редко заходят в зоны — входы по RSI ищите на <b>H4</b> (и H1). Уход H1/H4 в перекупленность по тренду — пошли большие деньги: можно войти раньше закрытия дневной свечи (ближе к концу сессии), стоп короче, без риска гэпа.</li><li>Скользящие (MA) запаздывают: если техника уже дала ложный пробой, а 50 и 200 вот-вот пересекутся — входим по технике, не ждём пересечения.</li><li>RSI, свечи, скользящие — только помощники. Основа — теханализ и фундамент.</li></ul>");
  html += sec("Прайс экшен", "<ul><li><b>Кто контролирует рынок</b> — быки или медведи — видно по свечам и волнам, без индикаторов. Основа: уровни + свечи.</li><li><b>Тренд затухает</b>, если: импульсы короче; импульсы положе; коррекции круче; свечи импульсов мельче; свечи коррекций крупнее. Сканер пишет «покупатели слабеют» или «продавцы выдыхаются».</li><li><b>Контекст и место важнее самой свечи.</b> Пинбар на важном уровне значит много, в середине графика — ничего. Заучивать паттерны не нужно — нужно понимать, что свеча говорит о настроении.</li><li><b>Тело и тени:</b> большое тело без теней — сила; маленькое тело и большие тени — нерешительность; маленькое тело без теней — нет интереса; большое тело с длинными тенями — волатильность. Длинные тени у уровня — отторжение уровня.</li><li><b>Одиночные:</b> марибозу — продолжение; волчок и доджи — неопределённость (доджи сам по себе не сигнал); пинбар — отскок от уровня.</li><li><b>Комбинации:</b> поглощение — сильный разворот, на откатах в тренде годится для добора; утренняя / вечерняя звезда (третья свеча подтверждает, гэп усиливает); молот после падения и повешенный после роста — одна форма, разный смысл (молот надёжнее с бычьей свечой следом); перевёрнутый молот / падающая звезда; пинцет — равные экстремумы после тренда; харами, три внутри, три солдата / вороны.</li><li><b>Факторы слияния:</b> ключевой уровень, свеча-сигнал на нём, тренд, свободное пространство до цели, скользящие рядом, RSI. Каждый ≈ +15–20% к вероятности, но 100% не бывает — стоп всегда. В сканере — метка «слияние N/7» и фильтр.</li><li>На графике стрелки ↑ и ↓ — найденные свечные модели (переключатель «Свечные модели»).</li></ul>");
  html += sec("Фундамент", "<ul><li><b>Фундамент работает вместе с техникой.</b> График показывает реальных покупателей и продавцов, фундамент — прогноз. Хороший прогноз без разворота на графике — только watchlist и алерт.</li><li><b>Новости.</b> Экономический календарь (investing.com, фильтр «три звезды», США): процентная ставка ФРС, ВВП, Non-Farm Payrolls (первая пятница месяца), инфляция и индексы цен CPI/PCE (двигатель решения по ставке). Важно не само число, а расхождение с прогнозом: прогноз рынок уже заложил.</li><li><b>Правила:</b> новость — казино (примерно треть — без изменений, треть — против нас, треть — за нас). Перед сильной новостью в новые сделки не входим, прибыльные позиции частично фиксируем. По понедельникам не торгуем. Полоса вверху приложения напоминает о новостях на сегодня и завтра.</li><li><b>Под графиком Finviz:</b> EPS и выручка должны расти; число акций — стабильно или снижается (байбэк). Допэмиссия и конвертируемые облигации давят на цену. Ожидаемый рост EPS больше 20% — плюс. EPS растёт, а цена падает — ищем точку разворота. Замедление роста выручки тоже бьёт по цене.</li><li><b>Бета</b> ниже 1 — бумага ходит медленно, деньги «закопаны»: не торгуем (фильтр в сканере). <b>Short float</b> от 10% — топливо: стопы шортистов разгоняют рост. <b>Цель аналитиков</b> — ориентир потенциала.</li><li><b>Процесс автора:</b> технический отбор (от 10 млрд $, MN → W → D, ~50–60 бумаг) → оставить те, где есть ТВХ или алерт (~25) → по каждой запрос к ИИ: последние события, ближайшие события, сравнение с конкурентами, риски (кнопка в панели бумаги) → проверить показатели Finviz → ~15 бумаг на неделю.</li><li><b>Сектора.</b> Сектор часто идёт целиком — выбирайте в нём лучшую бумагу (панель «Сектора» в сканере). Ставка растёт — выигрывают банки и финансы. Диверсифицируйте: автор работает с риском 0,5% и вдвое большим числом бумаг из разных секторов.</li></ul>");
  html += sec("Индивидуальная стратегия", "<ul><li><b>Стратегия — договор с самим собой</b>: что, как, когда и с каким риском торгуете. Записали, подписали — не нарушаете. Три опоры успешного трейдера: своя стратегия, риск-менеджмент, дневник.</li><li><b>1. Знание и понимание:</b> какой сетап и на каком ТФ я торгую (самое важное); бумаги и сектора, которые знаю; как на них работает теханализ (тренд или накопления), отрабатываются ли уровни и паттерны; гэповые бумаги не торгуем; сезонность; дни и время торговли (автор не торгует в понедельник, пятницу и 1-го числа); корреляции.</li><li><b>2. Предпосылка и подготовка:</b> скринер → watchlist из 10–15 бумаг под свой сетап; по каждой «проверить всё» (старшие ТФ, уровни, скользящие, RSI); «звонок другу» — взгляд знающего человека на фундамент или опционы; алерты, чтобы решение было готово заранее.</li><li><b>3. ТВХ и подтверждение:</b> конкретные условия входа (например, ложный пробой одной свечой с закрытием над уровнем) и время — на открытии или в последние 5–10 минут перед закрытием, а не весь день у графика. Подтверждение — младший ТФ, скользящие, RSI — по желанию. Всегда сначала структура импульс — коррекция, потом свечи.</li><li><b>4. Риск и сопровождение:</b> R:R по статистике дневника (1:3 при 50% прибыльных — очень хорошо, 1:2 при 70% — нормально); правило сейфа, безубыток, ручное закрытие — да или нет. <b>Массовое закрытие портфеля</b> (опыт автора): открытые позиции дают +5% к депозиту и впереди «казиношная» новость — фиксируем всё прибыльное, около нуля оставляем.</li><li><b>5. Дневник:</b> статистика по каждой стратегии; что не работает — корректируем или убираем. До трёх стратегий (тренд, флет, разворот), осваиваем по одной.</li><li>В приложении: раздел «Стратегия» — договор; в «Сделке» выберите договор — вердикт покажет нарушения; в «Журнале» — статистика по стратегиям и отдельно по сделкам с нарушением.</li></ul>");
  html += sec("Риск и тейк", "<ul><li>Риск 1% на сделку с комиссией, до ~15 позиций.</li><li>R:R: 1:1 — минус; 1:2 — минимум; цель 1:3+. При 1:3 доля прибыльных 45% — очень хороший результат, 50% — удвоение депозита.</li><li>Тейк — следующий уровень, ~80% пути.</li><li>Перед отчётом не входим, прибыльные позиции частично фиксируем.</li></ul>");
  html += sec("Сопровождение сделки", "<ul><li><b>Стоп двигаем только при новой ТВХ</b> (ретест, пробой, выход из накопления, ложный пробой), лучше с подтверждением на H4. Стоп всегда за последним минимумом — за паттерном последнего входа.</li><li><b>Докупка</b> — отдельная сделка: своя ТВХ, свой стоп, риск от текущего депозита. Тейк общий (по старшему ТФ). Стопы всех прежних частей переносим на стоп докупки: первые части оказываются в безубытке или в плюсе.</li><li><b>У тейка</b>: закрыть всё; или на личном счёте при сильном тренде — закрыть 50% (иногда 80%), стоп в безубыток, тейк убрать и держать по тренду.</li><li><b>Закрыть вручную</b> — если нарисовался максимум (две свечи против нас) и подтверждён слом структуры, а не «кажется». Причину — в журнал.</li><li><b>Правило сейфа</b> (по желанию): путь до тейка делим на 3 части; прошли треть — закрыть 50% и стоп в безубыток, дальше стоп подтягиваем. Лучше работает на W и MN, на форексе и крипте; придумано, чтобы новичок не терял много.</li><li>Сопровождение — ежедневно ~30 минут. Если по журналу «зря закрыл» повторяется — не смотрите в терминал: только стоп или тейк.</li><li>1–2 числа месяца проверяйте закрытие месячных свечей.</li></ul>");
  html += '<p class="note">Конспект обучающего курса для самостоятельной работы, не инвестиционная рекомендация. Графики: TradingView Lightweight Charts™.</p>';
  $("#guideBody").innerHTML = html;
}

/* ======================= настройки ======================= */
function initSettings() {
  var host = location.hostname, auto = /\.github\.io$/.test(host) ? host.split(".")[0] : "";
  var c = Sync.cfg;
  $("#s_owner").value = c.owner || auto; $("#s_repo").value = c.repo || "osipov-journal"; $("#s_scan").value = c.scanRepo || "osipov-scanner"; $("#s_token").value = c.token ? "••••••••" : "";
  $("#saveSync").onclick = function () {
    var tok = $("#s_token").value.trim();
    Sync.cfg = { owner: $("#s_owner").value.trim(), repo: $("#s_repo").value.trim(), scanRepo: $("#s_scan").value.trim(), token: tok && tok.indexOf("••") < 0 ? tok : c.token };
    lsSet(LS_SYNC, Sync.cfg); c = Sync.cfg; $("#s_token").value = c.token ? "••••••••" : "";
    $("#syncMsg").textContent = "Подключаюсь…";
    Sync.pull().then(function () { $("#syncMsg").textContent = Sync.ok ? "Готово: журнал и watchlist синхронизируются." : "Не получилось — проверьте логин, имя репозитория и ключ."; });
  };
  $("#forgetToken").onclick = function () { Sync.cfg.token = ""; lsSet(LS_SYNC, Sync.cfg); c = Sync.cfg; $("#s_token").value = ""; Sync.status("warn", "Журнал: только на этом устройстве"); $("#syncMsg").textContent = "Ключ удалён с этого устройства."; };
  var pairTimer = null;
  var hidePair = function () { clearTimeout(pairTimer); $("#pairBox").innerHTML = ""; $("#showPair").textContent = "Показать QR-код и ссылку"; };
  $("#showPair").onclick = function () {
    if ($("#pairBox").innerHTML) { hidePair(); return; }
    if (!Sync.ready()) { $("#pairBox").innerHTML = '<p class="note neg">Сначала подключите синхронизацию на этом устройстве (ключ слева), потом показывайте код другим.</p>'; return; }
    var link = pairLink(), qr = "";
    try { var q = window.qrcode(0, "L"); q.addData(link); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 3, scalable: true }); } catch (e) { qr = ""; }
    $("#pairBox").innerHTML = (qr ? '<div class="qr">' + qr + "</div>" : "") +
      '<p class="note">Наведите камеру телефона на код и откройте ссылку. На Android после этого добавьте приложение на главный экран — подключение сохранится. <b>В коде ваш ключ доступа к журналу: не показывайте его и не пересылайте посторонним.</b> Код скроется через 2 минуты.</p>' +
      '<div class="row"><button class="btn" type="button" id="copyLink">Скопировать ссылку</button><button class="btn" type="button" id="copyCode">Скопировать код</button><button class="btn ghost" type="button" id="hidePair">Скрыть</button></div>';
    $("#showPair").textContent = "Скрыть QR-код";
    var copy = function (text, what) { var done = function () { toast(what + " скопирован" + (what === "Код" ? "" : "а")); }; try { navigator.clipboard.writeText(text).then(done, function () { window.prompt("Скопируйте:", text); }); } catch (e) { window.prompt("Скопируйте:", text); } };
    $("#copyLink").onclick = function () { copy(link, "Ссылка"); };
    $("#copyCode").onclick = function () { copy(pairCode(), "Код"); };
    $("#hidePair").onclick = hidePair;
    pairTimer = setTimeout(hidePair, 120000);
  };
  $("#pairConnect").onclick = function () {
    var cfg = readPairCode($("#pairInput").value);
    if (!cfg) { $("#pairMsg").textContent = "Код не распознан: он начинается с OSV1- — скопируйте его целиком."; return; }
    Sync.cfg = cfg; lsSet(LS_SYNC, cfg); c = cfg; $("#pairInput").value = "";
    $("#s_owner").value = cfg.owner; $("#s_repo").value = cfg.repo; $("#s_scan").value = cfg.scanRepo; $("#s_token").value = "••••••••";
    $("#pairMsg").textContent = "Подключаюсь…";
    Sync.pull().then(function () { $("#pairMsg").textContent = Sync.ok ? "Готово: это устройство синхронизируется с остальными." : "Не получилось — проверьте код или ключ на первом устройстве."; });
  };
  $("#refreshData").onclick = function () { Sync.dispatch(Sync.cfg.scanRepo || "osipov-scanner", "build.yml").then(function () { $("#actMsg").textContent = "Запущено. Новые котировки появятся через 15–25 минут — обновите страницу."; }, function (e) { $("#actMsg").textContent = "Не запустилось: " + e.message; }); };
  $("#checkAlerts").onclick = function () { Sync.dispatch(Sync.cfg.repo || "osipov-journal", "alerts.yml").then(function () { $("#actMsg").textContent = "Проверка алертов запущена, займёт 1–2 минуты."; setTimeout(function () { Sync.pull(); }, 120000); }, function (e) { $("#actMsg").textContent = "Не запустилось: " + e.message; }); };
}
function renderSettingsInfo() {
  var s = Store.st.settings || {};
  var t = s.tgError ? "Ошибка: " + s.tgError : s.tgChat ? "Подключён (чат " + s.tgChat + ")." : "Не подключён: добавьте секрет TG_TOKEN и напишите боту /start.";
  if (s.lastAlertRun) t += " Последняя проверка алертов: " + new Date(s.lastAlertRun).toLocaleString("ru-RU") + ".";
  $("#tgInfo").textContent = t;
}

/* ======================= запуск ======================= */
function renderAll(soft) { renderJournal(soft); renderPlan(soft); renderStrategies(soft); renderNews(); }
initScan(); initTrade(); initJournal(); initPlan(); initGuide(); initSettings();
$$("[data-st-new]").forEach(function (b) { b.onclick = function () { stEditing = { obj: stTemplate(b.dataset.stNew) }; renderStEdit(); var el = $("#stEdit"); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth" }); }; });
$("#t_strategy").addEventListener("change", onTradeChange);
if (!Store.st.prefs) { Store.st.prefs = prefsLocal(); Store.st.prefs.u = 1; lsSet(LS_STATE, Store.st); } // любые настройки с другого устройства новее
route(); renderAll(); calc(); renderSettingsInfo();
if (PAIRED) setTimeout(function () { toast(PAIRED); }, 300);
$("#syncStatus").style.cursor = "pointer"; $("#syncStatus").title = "Настройки синхронизации";
$("#syncStatus").addEventListener("click", function () { location.hash = "#settings"; });
$("#chClose").onclick = closeChart;
$("#chartModal").addEventListener("click", function (e) { if (e.target.id === "chartModal") closeChart(); });
document.addEventListener("keydown", function (e) { if (e.key === "Escape" && $("#chartModal").classList.contains("on")) closeChart(); });
$$("[data-ctf]").forEach(function (b) { b.onclick = function () { CH.tf = b.dataset.ctf; drawChart(); }; });
$("#chMarks").addEventListener("change", drawChart);
loadData();
Sync.pull();
document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") Sync.pull(); });
window.addEventListener("focus", function () { if (!Sync.busy) Sync.pull(); });
window.addEventListener("online", function () { Sync.pull(); });
setInterval(function () { if (document.visibilityState === "visible" && !Sync.busy) Sync.pull(); }, 60000);
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(function () { /* без офлайна */ });
})();
