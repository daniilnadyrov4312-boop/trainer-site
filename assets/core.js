/* ==========================================================================
   Тренажёр — ядро: утилиты, тема, роутер, экзамен, общий каркас страницы.
   Один источник правды для вещей, которые раньше делались по-разному.
   ========================================================================== */
(function (global) {
"use strict";

/* ---------- 1. УТИЛИТЫ ---------- */

/** Единственная функция экранирования на весь проект.
 *  Безопасна и для текста, и для значений атрибутов, и для любых типов. */
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
function esc(v) {
  return String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ESC[c]);
}

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => [...(root || document).querySelectorAll(sel)];

/** Перемешать копию массива. */
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** Перестановка индексов 0..n-1, по возможности отличная от исходной. */
function reshuffled(n) {
  const base = [...Array(n).keys()];
  let s = shuffle(base);
  if (n > 1) { let guard = 0; while (s.every((v, i) => v === i) && guard++ < 20) s = shuffle(base); }
  return s;
}

/** Ответ соответствия: число или массив → всегда массив. */
const asList = (v) => (Array.isArray(v) ? v : [v]);

const LETTERS = ["А", "Б", "В", "Г", "Д", "Е", "Ж", "З"];

/** localStorage, не падающий в приватном режиме. */
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  },
  del(key) { try { localStorage.removeItem(key); } catch (e) {} },
};

/* ---------- 2. MARKDOWN → HTML ---------- */

function mdInline(s) {
  let out = esc(s);
  out = out.replace(/&lt;br\s*\/?&gt;/gi, "<br>");
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  out = out.replace(/__([^_]+)__/g, "<b>$1</b>");
  out = out.replace(/\*([^*]+)\*/g, "<i>$1</i>");
  return out;
}
const splitRow = (r) => r.trim().replace(/^\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim());
const isSepRow = (cells) => cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s/g, "")));

function renderTable(rows) {
  const parsed = rows.map(splitRow);
  let head = null, start = 0;
  if (parsed.length >= 2 && isSepRow(parsed[1])) { head = parsed[0]; start = 2; }
  let h = '<div class="tablewrap"><table class="qtable">';
  if (head) h += "<thead><tr>" + head.map((c) => "<th>" + mdInline(c) + "</th>").join("") + "</tr></thead>";
  h += "<tbody>";
  for (let r = start; r < parsed.length; r++) {
    if (isSepRow(parsed[r])) continue;
    h += "<tr>" + parsed[r].map((c) => "<td>" + mdInline(c) + "</td>").join("") + "</tr>";
  }
  return h + "</tbody></table></div>";
}

function md2html(md) {
  const lines = String(md == null ? "" : md).split("\n");
  let html = "", inList = false, para = [], i = 0;
  const flushP = () => { if (para.length) { html += "<p>" + mdInline(para.join(" ")) + "</p>"; para = []; } };
  const closeL = () => { if (inList) { html += "</ul>"; inList = false; } };
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) { flushP(); closeL(); i++; continue; }
    if (line.startsWith("|")) {
      flushP(); closeL();
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) { rows.push(lines[i].trim()); i++; }
      html += renderTable(rows); continue;
    }
    const hd = line.match(/^(#{2,4})\s+(.*)$/);
    const li = line.match(/^[-*•]\s+(.*)$/);
    const nl = line.match(/^(\d+[.)])\s+(.*)$/);
    if (hd) { flushP(); closeL(); html += '<h4 class="qh">' + mdInline(hd[2]) + "</h4>"; }
    else if (li) { flushP(); if (!inList) { html += "<ul>"; inList = true; } html += "<li>" + mdInline(li[1]) + "</li>"; }
    else if (nl) { flushP(); closeL(); html += '<div class="numline"><span class="nn">' + esc(nl[1]) + "</span><span>" + mdInline(nl[2]) + "</span></div>"; }
    else { closeL(); para.push(line); }
    i++;
  }
  flushP(); closeL();
  return html;
}

/* ---------- 3. ТЕМА ---------- */
const THEME_KEY = "trainer_theme";
function initTheme() {
  const saved = store.get(THEME_KEY, null);
  if (saved === "light" || saved === "dark") document.documentElement.dataset.theme = saved;
}
function toggleTheme() {
  const cur = document.documentElement.dataset.theme
    || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  store.set(THEME_KEY, next);
  updateThemeButton();
}
function themeButtonHtml() {
  return '<button class="btn btn--ghost btn--icon" id="theme-btn" type="button" aria-label="Переключить тему">🌗</button>';
}
function updateThemeButton() {
  const b = $("#theme-btn");
  if (!b) return;
  const isLight = (document.documentElement.dataset.theme
    || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")) === "light";
  b.textContent = isLight ? "🌙" : "☀️";
  b.setAttribute("aria-label", isLight ? "Включить тёмную тему" : "Включить светлую тему");
}

/* ---------- 4. СТАТИСТИКА ЭКЗАМЕНОВ ---------- */
const EXAM_KEY = "trainer_exam_stats_v1";
const examStats = () => store.get(EXAM_KEY, {}) || {};
function saveExamStat(key, rec) { const s = examStats(); s[key] = rec; store.set(EXAM_KEY, s); }
function examStatBadge(key) {
  const r = examStats()[key];
  if (!r) return "";
  return `<div class="stat-badge ${r.pct >= 70 ? "" : "stat-badge--low"}">🎯 последний экзамен: ${r.correct}/${r.total} (${r.pct}%)</div>`;
}

/* ---------- 5. РОУТЕР (hash → состояние) ----------
   Хеш — единственный источник правды. Переходы делаются присваиванием
   location.hash, поэтому история браузера ведётся им самим: «назад» и
   «вперёд» работают на всех уровнях, включая перелистывание вопросов.   */

const Router = {
  parse() {
    const raw = decodeURIComponent(location.hash.replace(/^#/, ""));
    const parts = raw.split("/").filter((p) => p !== "");
    return { task: parts[0] || "", a: parts[1] || "", b: parts[2] || "" };
  },
  /** Перейти (добавляет запись в историю). */
  go(...parts) {
    const h = "#" + parts.filter((p) => p !== "" && p != null).join("/");
    if (location.hash === h) Router.render();
    else location.hash = h;
  },
  /** Заменить текущую запись (без новой записи в истории). */
  replace(...parts) {
    const h = "#" + parts.filter((p) => p !== "" && p != null).join("/");
    history.replaceState(null, "", location.pathname + location.search + h);
    Router.render();
  },
  render() { if (typeof Router._onChange === "function") Router._onChange(Router.parse()); },
  start(onChange) {
    Router._onChange = onChange;
    addEventListener("hashchange", () => { scrollTo(0, 0); Router.render(); });
    Router.render();
  },
};

/* ---------- 6. ЭКЗАМЕН (один движок на все типы заданий) ---------- */

let exam = null;

/** cfg: {key, title, items, label(it), question(it), answer(it), onExit()} */
function examStart(cfg, subset) {
  const items = subset && subset.length ? subset : cfg.items;
  if (!items.length) { alert("Нет данных для экзамена."); return; }
  exam = { cfg, items, order: reshuffled(items.length), pos: 0, revealed: false,
           results: new Array(items.length).fill(null) };
  renderExam();
}
function examActive() { return !!exam; }
/** Выйти из экзамена и вернуться к заданию. */
function examExit() {
  const cfg = exam && exam.cfg;
  exam = null;
  if (cfg && typeof cfg.onExit === "function") cfg.onExit();
}
/** Погасить сессию без навигации — когда адрес уже сменился (кнопка «Назад»). */
function examCancel() { exam = null; }
function examMark(ok) {
  if (!exam || exam.pos >= exam.items.length) return;
  exam.results[exam.pos] = ok;
  exam.pos++;
  exam.revealed = false;
  scrollTo(0, 0);
  renderExam();
}
function renderExam() {
  const app = $("#app");
  if (!exam) return;
  const { cfg, items, order, pos } = exam;
  const n = items.length;
  if (pos >= n) return renderExamResult(app);
  const it = items[order[pos]];

  app.innerHTML = `
    <div class="exam-top">
      <div class="exam-bar"><div class="exam-bar__fill" style="width:${Math.round((pos / n) * 100)}%"></div></div>
      <div class="exam-meta">
        <span class="pill">${pos + 1} из ${n}</span>
        <span class="hint">${esc(cfg.title)}</span>
        <span class="grow"></span>
        <button class="btn btn--sm" id="ex-quit" type="button">Выйти</button>
      </div>
    </div>
    <div>${cfg.question(it)}</div>
    ${exam.revealed
      ? `<div class="exam-a"><h4 class="qh">Правильный ответ:</h4>${cfg.answer(it)}</div>
         <div class="bar">
           <button class="btn btn--ok" id="ex-know" type="button">✓ Знал</button>
           <button class="btn btn--bad" id="ex-dont" type="button">✗ Не знал</button>
         </div>
         <p class="exam-kbd"><kbd>1</kbd> — знал · <kbd>2</kbd> — не знал</p>`
      : `<div class="bar"><button class="btn btn--primary" id="ex-reveal" type="button">👁 Открыть ответ</button></div>
         <p class="exam-kbd"><kbd>Пробел</kbd> — открыть ответ</p>`}`;

  $("#ex-quit").onclick = () => {
    if (confirm("Выйти из экзамена? Результат текущей сессии не сохранится.")) examExit();
  };
  if (exam.revealed) {
    $("#ex-know").onclick = () => examMark(true);
    $("#ex-dont").onclick = () => examMark(false);
  } else {
    $("#ex-reveal").onclick = () => { exam.revealed = true; renderExam(); };
  }
}
function renderExamResult(app) {
  const { cfg, items, order, results } = exam;
  const n = items.length;
  const correct = results.filter((r) => r === true).length;
  const wrong = results.filter((r) => r === false).length;
  const pct = Math.round((correct / n) * 100);
  const wrongItems = order.map((oi, pos) => ({ it: items[oi], ok: results[pos] }))
    .filter((x) => x.ok === false).map((x) => x.it);

  saveExamStat(cfg.key, { date: new Date().toLocaleString("ru-RU"), ts: Date.now(), total: n, correct, pct });

  app.innerHTML = `
    <div class="exam-result">
      <h2>${pct >= 80 ? "🎉" : pct >= 50 ? "👍" : "📚"} Итог: ${correct} из ${n} (${pct}%)</h2>
      <div class="exam-score">
        <span class="result result--good">✓ Знал: ${correct}</span>
        <span class="result result--part">✗ Не знал: ${wrong}</span>
      </div>
      ${wrongItems.length
        ? `<div class="exam-wrong"><b>Повторить (${wrongItems.length}):</b>
             <ul>${wrongItems.map((it) => `<li>${esc(cfg.label(it))}</li>`).join("")}</ul></div>`
        : `<p class="result result--good">Всё отмечено как знакомое 🎯</p>`}
      <div class="bar">
        ${wrongItems.length ? `<button class="btn btn--primary" id="ex-retry" type="button">🔁 Повторить ошибки (${wrongItems.length})</button>` : ""}
        <button class="btn" id="ex-again" type="button">🔀 Заново всё (${n})</button>
        <button class="btn" id="ex-back" type="button">← К заданиям</button>
      </div>
    </div>`;

  if (wrongItems.length) $("#ex-retry").onclick = () => examStart(cfg, wrongItems);
  $("#ex-again").onclick = () => examStart(cfg);
  $("#ex-back").onclick = () => examExit();
}

/* Клавиатура экзамена */
addEventListener("keydown", (e) => {
  if (!exam || exam.pos >= exam.items.length) return;
  if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (!exam.revealed) {
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); exam.revealed = true; renderExam(); }
  } else {
    if (e.key === "1") { e.preventDefault(); examMark(true); }
    else if (e.key === "2") { e.preventDefault(); examMark(false); }
  }
});

/* ---------- 7. КАРКАС СТРАНИЦЫ ---------- */

/** Шапка: слева — «назад», справа — тема. Центр задаёт страница. */
function renderHeader({ back, backLabel, title, middle }) {
  const hdr = $("#hdr");
  hdr.innerHTML = `
    <div class="site-header__inner">
      ${back
        ? `<a class="btn btn--ghost" href="${esc(back)}" id="back-link">← ${esc(backLabel || "Назад")}</a>`
        : `<span class="btn btn--ghost" style="cursor:default">🎓 Тренажёр</span>`}
      ${middle || ""}
      <span class="grow"></span>
      ${title ? `<span class="pill">${esc(title)}</span>` : ""}
      ${themeButtonHtml()}
    </div>`;
  $("#theme-btn").onclick = toggleTheme;
  updateThemeButton();
}

/** Хлебные крошки. items: [{label, href}] — последний без href. */
function crumbs(items) {
  return `<nav class="crumbs" aria-label="Хлебные крошки">` +
    items.map((it, i) => (it.href
      ? `<a href="${esc(it.href)}">${esc(it.label)}</a><span class="sep">/</span>`
      : `<span aria-current="page">${esc(it.label)}</span>`)).join("") +
    `</nav>`;
}

/** Карточка меню. */
function cardHtml({ id, ico, title, sub, count, statKey, locked }) {
  return `
    <button class="card${locked ? " card--locked" : ""}" id="${esc(id)}" type="button">
      <span class="card__ico" aria-hidden="true">${ico}</span>
      <h2>${esc(title)}${locked ? " 🔒" : ""}</h2>
      <span class="card__sub">${esc(sub)}</span>
      <span class="card__cnt">${esc(count)} →</span>
      ${statKey ? examStatBadge(statKey) : ""}
    </button>`;
}

/** Кнопка «сообщить об ошибке» — без inline-обработчиков. */
function reportBtn(label) {
  return `<div class="report">
    <button class="btn" type="button" data-report="${esc(label)}">⚠ Сообщить об ошибке</button>
  </div>`;
}
/** Навесить обработчики на все кнопки отчёта внутри контейнера. */
function bindReports(root) {
  $$("[data-report]", root).forEach((b) => { b.onclick = () => sendReport(b.dataset.report); });
}
const REPORTS_KEY = "trainer_reports";
function sendReport(label) {
  const txt = prompt("Опиши, что не так (опечатка, неверный ответ и т.п.):");
  if (!txt) return;
  const list = store.get(REPORTS_KEY, []) || [];
  list.push({ label, text: txt, time: new Date().toLocaleString("ru-RU") });
  store.set(REPORTS_KEY, list);
  const msg = `Замечание\n«${label}»\n${txt}`;
  const url = global.REPORT_RELAY_URL;
  if (url) {
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
                 body: JSON.stringify({ label, text: txt }) })
      .then(() => alert("Спасибо! Замечание отправлено."))
      .catch(() => {
        if (navigator.clipboard) navigator.clipboard.writeText(msg).catch(() => {});
        alert("Замечание сохранено и скопировано в буфер (отправить не удалось).");
      });
  } else {
    if (navigator.clipboard) navigator.clipboard.writeText(msg).catch(() => {});
    alert("Замечание сохранено и скопировано в буфер.");
  }
}

/** Панель навигации по элементам задания: выбор + ◀ ▶ + режимы. */
function toolbar({ items, idx, labelOf, modes, mode, onPick, onMode }) {
  const opts = items.map((it, i) => `<option value="${i}"${i === idx ? " selected" : ""}>${esc(labelOf(it, i))}</option>`).join("");
  return `
    <div class="bar" style="margin:0 0 var(--s-4)">
      <select id="tb-pick" aria-label="Выбрать">${opts}</select>
      <button class="btn btn--icon" id="tb-prev" type="button" aria-label="Предыдущий">◀</button>
      <button class="btn btn--icon" id="tb-next" type="button" aria-label="Следующий">▶</button>
      <span class="grow"></span>
      <div class="seg" role="group" aria-label="Режим">
        ${modes.map((m) => `<button type="button" data-mode="${esc(m.id)}" aria-pressed="${m.id === mode}">${esc(m.label)}</button>`).join("")}
      </div>
    </div>`;
}
function bindToolbar({ items, idx, onPick, onMode }) {
  const pick = $("#tb-pick");
  if (pick) pick.onchange = (e) => onPick(+e.target.value);
  const prev = $("#tb-prev"), next = $("#tb-next");
  if (prev) prev.onclick = () => onPick((idx - 1 + items.length) % items.length);
  if (next) next.onclick = () => onPick((idx + 1) % items.length);
  $$("[data-mode]").forEach((b) => { b.onclick = () => onMode(b.dataset.mode); });
}

/* ---------- 8. ЭКСПОРТ ---------- */
global.T = {
  esc, $, $$, shuffle, reshuffled, asList, LETTERS, store,
  md2html, mdInline,
  initTheme, toggleTheme, updateThemeButton,
  examStats, saveExamStat, examStatBadge,
  Router, examStart, examActive, examExit, examCancel, renderExam,
  renderHeader, crumbs, cardHtml, reportBtn, bindReports, sendReport,
  toolbar, bindToolbar,
};

initTheme();

})(window);
