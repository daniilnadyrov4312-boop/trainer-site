/* ==========================================================================
   Тренажёр — экраны заданий. Четыре типа: match, seq, qa, prep.
   Раньше почти одинаковая логика была расписана отдельно для каждого
   предмета; здесь это один набор функций, параметризованный конфигом.
   ========================================================================== */
(function (global) {
"use strict";

const { esc, $, $$, shuffle, reshuffled, asList, LETTERS, md2html,
        reportBtn, bindReports, toolbar, bindToolbar, Router, examStart } = global.T;

/* ---------- общие мелочи ---------- */

function taskHead({ num, topic, pills = [], hint }) {
  return `<div class="task-head">
    <div class="task-head__meta">
      <span class="task-head__num">${esc(num)}</span>
      ${pills.map((p) => `<span class="pill">${esc(p)}</span>`).join("")}
    </div>
    ${topic ? `<div class="task-head__topic">${esc(topic)}</div>` : ""}
    ${hint ? `<div class="hint">${esc(hint)}</div>` : ""}
  </div>`;
}

/** Правая часть строки соответствия (может быть несколько вариантов). */
function rightOf(t, i) {
  if (!t.answer || t.answer[i] == null) return '<span class="hint">—</span>';
  const txt = asList(t.answer[i]).map((n) => t.right[n - 1]).filter(Boolean).join("; ");
  return txt ? esc(txt) : '<span class="hint">—</span>';
}

/** Ссылка на фото билета — если задание её предоставляет. */
function photoLink(task, t) {
  const url = task && typeof task.photo === "function" ? task.photo(t) : "";
  return url ? `<p class="hint"><a href="${esc(url)}" target="_blank" rel="noopener">🖼 открыть фото билета</a></p>` : "";
}

/** Единая отрисовка итога проверки. */
function showResult(el, correct, total, extra) {
  if (correct === total) {
    el.textContent = `✓ Всё верно! ${correct}/${total}`;
    el.className = "result result--good";
  } else {
    el.textContent = `${correct}/${total} верно${extra ? " — " + extra : ""}`;
    el.className = "result result--part";
  }
}

/** Переключатель способа ответа (перетаскивание / цифры). */
function inputToggle(cur) {
  return `<div class="bar" style="margin:var(--s-3) 0">
    <span class="hint">Способ ответа:</span>
    <div class="seg" role="group" aria-label="Способ ответа">
      <button type="button" data-input="drag" aria-pressed="${cur === "drag"}">Перетаскивание</button>
      <button type="button" data-input="digits" aria-pressed="${cur === "digits"}">Цифрами</button>
    </div>
  </div>`;
}

/* ==========================================================================
   ТИП 1 — MATCH (соответствия)
   ========================================================================== */
const matchState = { leftOrder: [], pool: [], assign: {}, selected: null, input: "drag",
                     deckOrder: [], deckPos: 0, deckSeen: {} };

const Match = {
  modes: [
    { id: "study", label: "Запоминание" },
    { id: "deck",  label: "Вперемешку" },
    { id: "train", label: "Тренировка" },
    { id: "exam",  label: "🎯 Экзамен" },
  ],
  label: (t) => `${t.num} — ${t.topic}`,

  render(ctx) {
    const { items, idx, mode } = ctx;
    const t = items[idx];
    if (mode === "deck") return Match.renderDeck(ctx);
    if (mode === "train") return Match.renderTrain(ctx, t);
    return Match.renderStudy(ctx, t);
  },

  renderStudy(ctx, t) {
    const rows = t.left.map((l, i) =>
      `<tr><td class="ltr">${LETTERS[i]}</td><td class="l">${esc(l)}</td><td class="r">${rightOf(t, i)}</td></tr>`
    ).join("");
    $("#app").innerHTML =
      taskHead({ num: t.num, topic: t.topic, pills: [`${ctx.idx + 1} из ${ctx.items.length}`] }) +
      photoLink(ctx.task, t) +
      `<div class="bar" style="margin-top:0">
         <button class="btn" id="toggle-col" type="button">🙈 Скрыть правый столбец</button>
         <span class="hint">кликни по скрытой ячейке, чтобы подсмотреть</span>
       </div>
       <div class="tablewrap"><table class="std"><tbody>${rows}</tbody></table></div>` +
      reportBtn(`${t.num} ${t.topic}`);

    let hidden = false;
    const tbl = $("#app table.std");
    $("#toggle-col").onclick = (e) => {
      hidden = !hidden;
      $$("tr", tbl).forEach((tr) => tr.classList.toggle("is-hidden", hidden));
      e.currentTarget.textContent = hidden ? "👁 Показать правый столбец" : "🙈 Скрыть правый столбец";
    };
    $$("td.r", tbl).forEach((td) => {
      td.onclick = () => td.parentElement.classList.remove("is-hidden");
    });
    bindReports($("#app"));
  },

  renderDeck(ctx) {
    const { items } = ctx;
    const n = items.length;
    const s = matchState;
    if (s.deckOrder.length !== n) { s.deckOrder = reshuffled(n); s.deckPos = 0; s.deckSeen = {}; }
    const t = items[s.deckOrder[s.deckPos]];
    s.deckSeen[s.deckOrder[s.deckPos]] = true;
    const seen = Object.keys(s.deckSeen).length;
    const done = seen >= n;
    const rows = t.left.map((l, i) =>
      `<tr><td class="ltr">${LETTERS[i]}</td><td class="l">${esc(l)}</td><td class="r">${rightOf(t, i)}</td></tr>`
    ).join("");

    $("#app").innerHTML =
      taskHead({ num: t.num, topic: t.topic, pills: [`пройдено ${seen} из ${n}`] }) +
      `<div class="tablewrap"><table class="std"><tbody>${rows}</tbody></table></div>
       ${done ? `<p class="result result--good" style="margin-top:var(--s-4)">✓ Всё пройдено! ${n} из ${n}</p>` : ""}
       <div class="bar">
         <button class="btn btn--primary" id="d-next" type="button">${done ? "Заново 🔀" : "Дальше ▶"}</button>
         <button class="btn" id="d-shuffle" type="button">🔀 Перемешать</button>
       </div>` + reportBtn(`${t.num} ${t.topic}`);

    $("#d-next").onclick = () => {
      if (done) { s.deckOrder = reshuffled(n); s.deckPos = 0; s.deckSeen = {}; }
      else s.deckPos = Math.min(s.deckPos + 1, n - 1);
      Match.renderDeck(ctx);
    };
    $("#d-shuffle").onclick = () => { s.deckOrder = reshuffled(n); s.deckPos = 0; s.deckSeen = {}; Match.renderDeck(ctx); };
    bindReports($("#app"));
  },

  renderTrain(ctx, t) {
    if (matchState.input === "digits") return Match.renderDigits(ctx, t);
    const s = matchState;
    const n = t.left.length;
    s.leftOrder = reshuffled(n); s.pool = reshuffled(n); s.assign = {}; s.selected = null;

    $("#app").innerHTML =
      taskHead({ num: t.num, topic: t.topic, pills: [`${ctx.idx + 1} из ${ctx.items.length}`] }) +
      photoLink(ctx.task, t) + inputToggle("drag") +
      `<p class="hint">Перетащи вариант к пункту (или кликни вариант, затем строку). Порядок каждый раз новый.</p>
       <div class="rows" id="rows"></div>
       <div class="pool"><h3>${esc(t.rightHeader || "Варианты")}</h3><div class="chips" id="pool"></div></div>
       <div class="bar">
         <button class="btn btn--primary" id="check" type="button">Проверить</button>
         <button class="btn" id="reshuffle" type="button">Перемешать заново</button>
         <span class="result" id="res" role="status"></span>
       </div>` + reportBtn(`${t.num} ${t.topic}`);

    Match.drawRows(t); Match.drawPool(t);
    $("#check").onclick = () => Match.check(t);
    $("#reshuffle").onclick = () => Match.renderTrain(ctx, t);
    Match.bindInput(ctx, t);
    bindReports($("#app"));
  },

  drawRows(t) {
    const s = matchState;
    $("#rows").innerHTML = s.leftOrder.map((L) => {
      const filled = s.assign[L] != null;
      return `<div class="row">
        <div class="lcell"><span class="ltr">•</span><span>${esc(t.left[L])}</span></div>
        <button class="slot ${filled ? "is-filled" : ""}" type="button" data-l="${L}">${
          filled ? esc(t.right[s.assign[L]]) : "перетащи сюда вариант"}</button>
      </div>`;
    }).join("");

    $$("#rows .slot").forEach((sl) => {
      const L = +sl.dataset.l;
      sl.onclick = () => {
        if (s.selected != null) { Match.place(t, s.selected, L); s.selected = null; }
        else if (s.assign[L] != null) { delete s.assign[L]; Match.drawRows(t); Match.drawPool(t); }
      };
      sl.addEventListener("dragover", (e) => { e.preventDefault(); sl.classList.add("is-target"); });
      sl.addEventListener("dragleave", () => sl.classList.remove("is-target"));
      sl.addEventListener("drop", (e) => {
        e.preventDefault(); sl.classList.remove("is-target");
        Match.place(t, +e.dataTransfer.getData("text/plain"), L);
      });
    });
  },

  drawPool(t) {
    const s = matchState;
    const used = new Set(Object.values(s.assign).map(Number));
    $("#pool").innerHTML = s.pool.filter((R) => !used.has(R)).map((R) =>
      `<button class="chip ${s.selected === R ? "is-sel" : ""}" type="button" draggable="true" data-r="${R}">
         <span class="gr" aria-hidden="true">≡</span><span>${esc(t.right[R])}</span></button>`
    ).join("") || '<span class="hint">Все варианты расставлены.</span>';

    $$("#pool .chip").forEach((ch) => {
      const R = +ch.dataset.r;
      ch.onclick = () => { s.selected = s.selected === R ? null : R; Match.drawPool(t); };
      ch.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", R); ch.classList.add("is-dragging"); });
      ch.addEventListener("dragend", () => ch.classList.remove("is-dragging"));
    });
  },

  place(t, R, L) {
    const s = matchState;
    for (const k in s.assign) if (s.assign[k] === R) delete s.assign[k];
    s.assign[L] = R;
    Match.drawRows(t); Match.drawPool(t);
  },

  check(t) {
    if (!t.answer) { $("#res").textContent = "Нет ключа."; return; }
    const s = matchState;
    let correct = 0;
    $$("#rows .slot").forEach((sl) => {
      const L = +sl.dataset.l;
      sl.classList.remove("is-ok", "is-bad");
      if (s.assign[L] == null) return;
      if (asList(t.answer[L]).includes(s.assign[L] + 1)) { sl.classList.add("is-ok"); correct++; }
      else sl.classList.add("is-bad");
    });
    showResult($("#res"), correct, t.left.length);
  },

  renderDigits(ctx, t) {
    const n = t.left.length;
    $("#app").innerHTML =
      taskHead({ num: t.num, topic: t.topic, pills: [`${ctx.idx + 1} из ${ctx.items.length}`] }) +
      photoLink(ctx.task, t) + inputToggle("digits") +
      `<p class="hint">Запиши цифры под буквами. Например <b>2 3 1 5 4</b> = А→2, Б→3, В→1, Г→5, Д→4.</p>
       <div class="refcols">
         <div class="refcol"><h4>${esc(t.leftHeader || "Слева")}</h4>${
           t.left.map((l, i) => `<div class="refitem"><b>${LETTERS[i]}</b><span>${esc(l)}</span></div>`).join("")}</div>
         <div class="refcol"><h4>${esc(t.rightHeader || "Справа")}</h4>${
           t.right.map((r, i) => `<div class="refitem"><b>${i + 1}</b><span>${esc(r)}</span></div>`).join("")}</div>
       </div>
       <div class="bar">
         <label class="sr-only" for="digits">Ответ цифрами</label>
         <input class="digit-in" id="digits" maxlength="${n}" inputmode="numeric"
                placeholder="${"•".repeat(n)}" autocomplete="off">
         <button class="btn btn--primary" id="d-check" type="button">Проверить</button>
         <span class="result" id="d-res" role="status"></span>
       </div>` + reportBtn(`${t.num} ${t.topic}`);

    const inp = $("#digits");
    inp.oninput = () => { inp.value = inp.value.replace(/[^1-9]/g, "").slice(0, n); };
    inp.onkeydown = (e) => { if (e.key === "Enter") Match.checkDigits(t, n); };
    $("#d-check").onclick = () => Match.checkDigits(t, n);
    Match.bindInput(ctx, t);
    bindReports($("#app"));
    inp.focus();
  },

  checkDigits(t, n) {
    const v = $("#digits").value;
    const res = $("#d-res");
    if (v.length !== n) { res.textContent = `нужно ${n} цифр`; res.className = "result result--part"; return; }
    let correct = 0;
    const detail = [];
    for (let i = 0; i < n; i++) {
      const good = asList(t.answer[i]).includes(+v[i]);
      if (good) correct++;
      detail.push(`${LETTERS[i]}${good ? "✓" : "✗"}`);
    }
    showResult(res, correct, n, `${detail.join(" ")} (верно: ${t.answer.map((a) => asList(a).join("/")).join(" ")})`);
  },

  bindInput(ctx, t) {
    $$("[data-input]").forEach((b) => {
      b.onclick = () => { matchState.input = b.dataset.input; Match.renderTrain(ctx, t); };
    });
  },

  examCfg(ctx) {
    const { task, items } = ctx;
    return {
      key: task.statKey,
      title: task.title + " — экзамен",
      items: items.slice(),
      label: Match.label,
      question: (t) => taskHead({ num: t.num, topic: t.topic }) +
        `<p class="hint">Сопоставь каждой букве правильный вариант (в уме), затем открой ответ.</p>
         <div class="tablewrap"><table class="std"><tbody>${
           t.left.map((l, i) => `<tr><td class="ltr">${LETTERS[i]}</td><td class="l">${esc(l)}</td></tr>`).join("")
         }</tbody></table></div>
         <details class="exam-variants"><summary>Показать варианты «${esc(t.rightHeader || "правый столбец")}»</summary>
           <ol>${t.right.map((r) => `<li>${esc(r)}</li>`).join("")}</ol></details>`,
      answer: (t) => `<div class="tablewrap"><table class="std"><tbody>${
        t.left.map((l, i) => `<tr><td class="ltr">${LETTERS[i]}</td><td class="l">${esc(l)}</td><td class="r">${rightOf(t, i)}</td></tr>`).join("")
      }</tbody></table></div>`,
      onExit: () => Router.go(task.id),
    };
  },
};

/* ==========================================================================
   ТИП 2 — SEQ (последовательности)
   ========================================================================== */
const seqState = { order: [], ref: [], input: "drag" };

const Seq = {
  modes: [
    { id: "study", label: "Запоминание" },
    { id: "train", label: "Тренировка" },
    { id: "exam",  label: "🎯 Экзамен" },
  ],
  label: (s) => `${s.num} — ${s.topic}`,

  render(ctx) {
    const { items, idx, mode } = ctx;
    const s = items[idx];
    const head = taskHead({ num: s.num, topic: s.topic, pills: [`${idx + 1} из ${items.length}`] });

    if (mode === "study") {
      $("#app").innerHTML = head +
        `<p class="hint">Запомни правильный порядок:</p>
         <div class="seqlist">${s.items.map((it, i) =>
           `<div class="seqitem"><span class="pos">${i + 1}</span><span class="txt">${esc(it)}</span></div>`).join("")}</div>` +
        reportBtn(`${s.num} ${s.topic}`);
      bindReports($("#app"));
      return;
    }
    if (seqState.input === "digits") return Seq.renderDigits(ctx, s, head);

    seqState.order = reshuffled(s.items.length);
    $("#app").innerHTML = head + inputToggle("drag") +
      `<p class="hint">Расставь шаги в правильном порядке (кнопками ▲▼ или перетаскиванием), затем проверь.</p>
       <div class="seqlist" id="seqlist"></div>
       <div class="bar">
         <button class="btn btn--primary" id="s-check" type="button">Проверить</button>
         <button class="btn" id="s-shuffle" type="button">Перемешать заново</button>
         <span class="result" id="s-res" role="status"></span>
       </div>` + reportBtn(`${s.num} ${s.topic}`);

    Seq.draw(s);
    $("#s-check").onclick = () => Seq.check(s);
    $("#s-shuffle").onclick = () => Seq.render(ctx);
    Seq.bindInput(ctx);
    bindReports($("#app"));
  },

  draw(s) {
    $("#seqlist").innerHTML = seqState.order.map((orig, pos) =>
      `<div class="seqitem" draggable="true" data-pos="${pos}">
         <span class="pos">${pos + 1}</span><span class="txt">${esc(s.items[orig])}</span>
         <span class="mv">
           <button class="btn btn--sm" type="button" data-up="${pos}" aria-label="Выше">▲</button>
           <button class="btn btn--sm" type="button" data-dn="${pos}" aria-label="Ниже">▼</button>
         </span>
       </div>`).join("");

    $$("#seqlist [data-up]").forEach((b) => b.onclick = () => {
      const p = +b.dataset.up;
      if (p > 0) { const o = seqState.order; [o[p - 1], o[p]] = [o[p], o[p - 1]]; Seq.draw(s); }
    });
    $$("#seqlist [data-dn]").forEach((b) => b.onclick = () => {
      const p = +b.dataset.dn, o = seqState.order;
      if (p < o.length - 1) { [o[p + 1], o[p]] = [o[p], o[p + 1]]; Seq.draw(s); }
    });

    let dragPos = null;
    $$("#seqlist .seqitem").forEach((it) => {
      it.addEventListener("dragstart", () => { dragPos = +it.dataset.pos; it.classList.add("is-dragging"); });
      it.addEventListener("dragend", () => it.classList.remove("is-dragging"));
      it.addEventListener("dragover", (e) => e.preventDefault());
      it.addEventListener("drop", (e) => {
        e.preventDefault();
        const to = +it.dataset.pos;
        if (dragPos != null && dragPos !== to) {
          const v = seqState.order.splice(dragPos, 1)[0];
          seqState.order.splice(to, 0, v);
          Seq.draw(s);
        }
      });
    });
  },

  check(s) {
    let correct = 0;
    $$("#seqlist .seqitem").forEach((el, pos) => {
      el.classList.remove("is-ok", "is-bad");
      if (seqState.order[pos] === pos) { el.classList.add("is-ok"); correct++; }
      else el.classList.add("is-bad");
    });
    showResult($("#s-res"), correct, s.items.length);
  },

  renderDigits(ctx, s, head) {
    const n = s.items.length;
    seqState.ref = reshuffled(n);
    $("#app").innerHTML = head + inputToggle("digits") +
      `<p class="hint">Шаги даны вперемешку. Запиши их номера в правильном порядке.</p>
       <div class="seqlist">${seqState.ref.map((orig, pos) =>
         `<div class="seqitem"><span class="pos">${pos + 1}</span><span class="txt">${esc(s.items[orig])}</span></div>`).join("")}</div>
       <div class="bar">
         <label class="sr-only" for="sdigits">Ответ цифрами</label>
         <input class="digit-in" id="sdigits" maxlength="${n}" inputmode="numeric"
                placeholder="${"•".repeat(n)}" autocomplete="off" style="width:${Math.max(11, n * 2)}rem">
         <button class="btn btn--primary" id="sd-check" type="button">Проверить</button>
         <span class="result" id="sd-res" role="status"></span>
       </div>` + reportBtn(`${s.num} ${s.topic}`);

    const inp = $("#sdigits");
    const bad = n <= 9 ? new RegExp(`[^1-${n}]`, "g") : /[^0-9]/g;
    inp.oninput = () => { inp.value = inp.value.replace(bad, "").slice(0, n); };
    inp.onkeydown = (e) => { if (e.key === "Enter") Seq.checkDigits(n); };
    $("#sd-check").onclick = () => Seq.checkDigits(n);
    Seq.bindInput(ctx);
    bindReports($("#app"));
    inp.focus();
  },

  checkDigits(n) {
    const v = $("#sdigits").value;
    const res = $("#sd-res");
    if (v.length !== n) { res.textContent = `нужно ${n} цифр`; res.className = "result result--part"; return; }
    const expected = [...Array(n).keys()].map((k) => seqState.ref.indexOf(k) + 1).join("");
    let correct = 0;
    for (let i = 0; i < n; i++) if (v[i] === expected[i]) correct++;
    showResult(res, correct, n, `правильно: ${expected}`);
  },

  bindInput(ctx) {
    $$("[data-input]").forEach((b) => {
      b.onclick = () => { seqState.input = b.dataset.input; Seq.render(ctx); };
    });
  },

  examCfg(ctx) {
    const { task, items } = ctx;
    return {
      key: task.statKey,
      title: task.title + " — экзамен",
      items: items.slice(),
      label: Seq.label,
      question: (s) => taskHead({ num: s.num, topic: s.topic }) +
        `<p class="hint">Восстанови правильный порядок этапов (в уме), затем открой ответ.</p>
         <div class="seqlist">${shuffle([...Array(s.items.length).keys()]).map((o) =>
           `<div class="seqitem"><span class="pos">•</span><span class="txt">${esc(s.items[o])}</span></div>`).join("")}</div>`,
      answer: (s) => `<div class="seqlist">${s.items.map((it, i) =>
        `<div class="seqitem"><span class="pos">${i + 1}</span><span class="txt">${esc(it)}</span></div>`).join("")}</div>`,
      onExit: () => Router.go(task.id),
    };
  },
};

/* ==========================================================================
   ТИП 3 — QA (вопрос → ответ). Один экран на микро-теорию, задачи патана,
   определения и все наборы патфиза. Отличия задаются конфигом задания.
   ========================================================================== */
const QA = {
  modes: [
    { id: "read",  label: "Чтение" },
    { id: "cards", label: "Карточки" },
    { id: "exam",  label: "🎯 Экзамен" },
  ],
  noun: (task) => task.noun || "Вопрос",
  // Сигнатура едина для всех типов: label(item, task)
  label(q, task) {
    task = task || {};
    return task.showTitle === false
      ? `${QA.noun(task)} № ${q.num}`
      : `№${q.num} — ${String(q.title || "").slice(0, 60)}`;
  },

  head(ctx, q) {
    const { task, items, idx } = ctx;
    return taskHead({
      num: `${QA.noun(task)} № ${q.num}`,
      topic: task.showTitle === false ? "" : q.title,
      pills: [`${idx + 1} из ${items.length}`].concat(q.section ? [q.section] : []),
    });
  },

  body(q, task) {
    // картинка у ситуационной задачи — часть условия, а не ответа:
    // показываем её вместе с условием, до того как ответ открыт
    const pics = (q.images || []).length
      ? `<div class="prepimgs">${q.images.map((src) =>
          `<a href="${esc(prepSrc(src))}" target="_blank" rel="noopener">
             <img src="${esc(prepSrc(src))}" loading="lazy"
                  alt="Иллюстрация к заданию «${esc(task.title)}», № ${esc(q.num)}"></a>`).join("")}</div>`
      : "";
    const label = esc(task.promptLabel || "Условие");
    const cond = q.prompt
      ? `<h4 class="qh">${label}:</h4><div class="answer">${md2html(q.prompt)}</div>${pics}`
      : (pics ? `<h4 class="qh">${label}:</h4>${pics}` : "");
    const ans = `<h4 class="qh">${esc(task.answerLabel || "Ответ")}:</h4>
                 <div class="answer">${md2html(q.answer || "— нет ответа —")}</div>`;
    return { cond, ans };
  },

  render(ctx) {
    const { task, items, idx, mode } = ctx;
    const q = items[idx];
    const { cond, ans } = QA.body(q, task);
    const label = `${task.title}, ${QA.noun(task).toLowerCase()} ${q.num}`;

    if (mode === "read") {
      $("#app").innerHTML = QA.head(ctx, q) + cond + ans + reportBtn(label);
      bindReports($("#app"));
      return;
    }

    const revealed = ctx.revealed;
    $("#app").innerHTML = QA.head(ctx, q) + cond +
      (revealed ? ans : `<div class="cardhint">${esc(task.cardHint || "Ответь в голове")}, затем открой ответ.</div>`) +
      `<div class="bar">
         ${revealed ? "" : `<button class="btn btn--primary" id="reveal" type="button">👁 Открыть ответ</button>`}
         <button class="btn" id="rnd" type="button">🎲 Случайный</button>
         <button class="btn" id="next" type="button">Следующий ▶</button>
       </div>` + (revealed ? reportBtn(label) : "");

    const rv = $("#reveal");
    if (rv) rv.onclick = () => { ctx.setRevealed(true); };
    $("#rnd").onclick = () => ctx.goIdx((Math.random() * items.length) | 0);
    $("#next").onclick = () => ctx.goIdx((idx + 1) % items.length);
    bindReports($("#app"));
  },

  examCfg(ctx) {
    const { task, items } = ctx;
    return {
      key: task.statKey,
      title: task.title + " — экзамен",
      items: items.slice(),
      label: (q) => QA.label(q, task),
      question: (q) => taskHead({
          num: `${QA.noun(task)} № ${q.num}`,
          topic: task.showTitle === false ? "" : q.title,
          hint: q.section,
        }) +
        (q.prompt ? `<h4 class="qh">${esc(task.promptLabel || "Условие")}:</h4><div class="answer">${md2html(q.prompt)}</div>` : "") +
        `<p class="cardhint">${esc(task.cardHint || "Ответь в уме")}, затем открой ответ.</p>`,
      answer: (q) => `<div class="answer">${md2html(q.answer || "— нет ответа —")}</div>`,
      onExit: () => Router.go(task.id),
    };
  },
};

/* ==========================================================================
   ТИП 4 — PREP (макро/микропрепараты)
   ========================================================================== */
const ASSET_VER = 3;
const prepSrc = (src) => src + (src.indexOf("?") < 0 ? "?v=" + ASSET_VER : "");

const Prep = {
  modes: [
    { id: "read",  label: "Просмотр" },
    { id: "cards", label: "Карточки" },
    { id: "exam",  label: "🎯 Экзамен" },
  ],
  label: (q) => `№${q.num} — ${q.name}`,

  plan(q) {
    const micro = String(q.section || "").indexOf("Микро") >= 0;
    const items = micro
      ? ["А) орган (ткань)", "Б) окраска", "В) патологические процессы", "Г) диагноз (название препарата)", "Д) причины", "Е) исходы, осложнения"]
      : ["А) орган", "Б) патологические процессы", "В) диагноз (название препарата)", "Г) причины", "Д) исходы", "Е) осложнения"];
    return `<div class="plan"><b>Опиши ${micro ? "микро" : "макро"}препарат по схеме:</b>${
      items.map((x) => `<div>${esc(x)}</div>`).join("")}</div>`;
  },

  photos(q) {
    return `<div class="prepimgs">${(q.images || []).map((src) =>
      `<a href="${esc(prepSrc(src))}" target="_blank" rel="noopener">
         <img src="${esc(prepSrc(src))}" loading="lazy" alt="Препарат № ${esc(q.num)}"></a>`).join("")}</div>`;
  },

  answer(q) {
    return `<h4 class="qh">Ответ:</h4>
      <div class="answer"><p class="prep-name"><b>${esc(q.name)}</b></p>${md2html(q.description || "— нет описания —")}</div>`;
  },

  render(ctx) {
    const { items, idx, mode, revealed } = ctx;
    const q = items[idx];
    const pills = [`${idx + 1} из ${items.length}`].concat(q.section ? [q.section] : []);
    const label = `Препарат ${q.num} ${q.name}`;

    if (mode === "read") {
      $("#app").innerHTML =
        taskHead({ num: `Препарат № ${q.num}`, topic: q.name, pills }) +
        Prep.photos(q) + Prep.plan(q) + Prep.answer(q) + reportBtn(label);
      bindReports($("#app"));
      return;
    }

    $("#app").innerHTML =
      taskHead({ num: `Препарат № ${q.num}`, topic: revealed ? q.name : "❓ Определи препарат сам", pills }) +
      Prep.photos(q) + Prep.plan(q) +
      (revealed ? Prep.answer(q) : `<div class="cardhint">Определи препарат и опиши по плану в уме, затем открой ответ.</div>`) +
      `<div class="bar">
         <button class="btn btn--primary" id="reveal" type="button">${revealed ? "🙈 Скрыть ответ" : "👁 Открыть ответ"}</button>
         <button class="btn" id="rnd" type="button">🎲 Случайный</button>
         <button class="btn" id="next" type="button">Следующий ▶</button>
       </div>` + (revealed ? reportBtn(label) : "");

    $("#reveal").onclick = () => ctx.setRevealed(!revealed);
    $("#rnd").onclick = () => ctx.goIdx((Math.random() * items.length) | 0);
    $("#next").onclick = () => ctx.goIdx((idx + 1) % items.length);
    bindReports($("#app"));
  },

  examCfg(ctx) {
    const { task, items } = ctx;
    return {
      key: task.statKey,
      title: task.title + " — экзамен",
      items: items.slice(),
      label: Prep.label,
      question: (q) => taskHead({ num: `Препарат № ${q.num}`, hint: q.section }) +
        Prep.photos(q) + Prep.plan(q) +
        `<p class="cardhint">Определи препарат и опиши его по плану, затем открой ответ.</p>`,
      answer: (q) => `<div class="answer"><p class="prep-name"><b>${esc(q.name)}</b></p>${md2html(q.description || "— нет описания —")}</div>`,
      onExit: () => Router.go(task.id),
    };
  },
};

/* ---------- реестр типов ---------- */
global.T.kinds = { match: Match, seq: Seq, qa: QA, prep: Prep };
global.T.taskHead = taskHead;

})(window);
