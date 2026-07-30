/* ==========================================================================
   Страница предмета: меню заданий ↔ экран задания ↔ экзамен.
   Адрес — единственный источник правды, поэтому «назад» и «вперёд»
   браузера работают на каждом уровне, включая перелистывание вопросов.

   Схема адреса:
     (пусто)              меню заданий
     #match               задание, первый элемент, режим по умолчанию
     #match/7             восьмой элемент
     #match/7/train       он же в режиме «Тренировка»
     #match/exam          экзамен по этому заданию

   Разметка страницы: #chrome — крошки и панель навигации, #app — контент.
   ========================================================================== */
(function (global) {
"use strict";

const T = global.T;
const { esc, $, Router, cardHtml, crumbs, renderHeader, toolbar, bindToolbar,
        examStart, examActive, examCancel, kinds } = T;

function startSubject(cfg) {
  const tasks = cfg.tasks;
  let revealed = false;   // «ответ открыт» — намеренно вне истории
  let lastKey = "";       // сменился ли элемент, чтобы сбросить revealed

  const byId = (id) => tasks.find((t) => t.id === id);
  const itemsOf = (task) => (typeof task.data === "function" ? task.data() : task.data) || [];
  const defaultMode = (task) => task.defaultMode || kinds[task.kind].modes[0].id;
  const setChrome = (html) => { $("#chrome").innerHTML = html || ""; };

  /* ---------- меню заданий ---------- */
  function renderMenu() {
    document.title = `${cfg.title} — Тренажёр`;
    renderHeader({ back: "index.html", backLabel: "Предметы", title: `${cfg.ico} ${cfg.title}` });
    setChrome("");

    const cards = tasks.map((task) => cardHtml({
      id: "task-" + task.id,
      ico: task.ico,
      title: task.title,
      sub: task.sub,
      count: `${itemsOf(task).length} ${task.unit || "заданий"}`,
      statKey: task.statKey,
    })).join("");

    $("#app").innerHTML =
      `<div class="hero"><h1>${cfg.ico} ${esc(cfg.title)}</h1><p>Выбери задание</p></div>
       <div class="cards">${cards}</div>`;

    tasks.forEach((task) => {
      const el = $("#task-" + task.id);
      if (el) el.onclick = () => Router.go(task.id);
    });
  }

  /* ---------- экран задания ---------- */
  function renderTask(task, idx, mode) {
    const items = itemsOf(task);
    document.title = `${task.title} — ${cfg.title}`;
    renderHeader({ back: "#", backLabel: "К заданиям", title: `${cfg.ico} ${cfg.title}` });

    if (!items.length) {
      setChrome(crumbs([{ label: cfg.title, href: "#" }, { label: task.title }]));
      $("#app").innerHTML = `<p class="empty">Нет данных для этого задания.</p>`;
      return;
    }
    idx = Math.max(0, Math.min(idx, items.length - 1));

    const kind = kinds[task.kind];
    const key = task.id + "/" + idx;
    if (key !== lastKey) { revealed = false; lastKey = key; }

    const labelOf = (it, i) => (task.pickLabel ? task.pickLabel(it, i, mode) : kind.label(it, task));
    setChrome(
      crumbs([{ label: cfg.title, href: "#" }, { label: task.title }]) +
      toolbar({ items, idx, labelOf, modes: kind.modes, mode })
    );

    const ctx = {
      task, items, idx, mode, revealed,
      goIdx: (i) => Router.go(task.id, i, mode === defaultMode(task) ? "" : mode),
      setRevealed: (v) => { revealed = v; renderTask(task, idx, mode); },
    };
    kind.render(ctx);

    bindToolbar({
      items, idx,
      onPick: (i) => ctx.goIdx(i),
      onMode: (m) => {
        if (m === "exam") return Router.go(task.id, "exam");
        Router.go(task.id, idx, m === defaultMode(task) ? "" : m);
      },
    });
  }

  /* ---------- экзамен ---------- */
  function startExam(task) {
    const items = itemsOf(task);
    if (!items.length) return Router.go(task.id);
    document.title = `Экзамен — ${task.title}`;
    renderHeader({ back: "#" + task.id, backLabel: "Выйти", title: `${cfg.ico} ${cfg.title}` });
    setChrome("");
    examStart(kinds[task.kind].examCfg({ task, items }));
  }

  /* ---------- роутинг ---------- */
  Router.start(({ task: taskId, a, b }) => {
    try {
      const goingToExam = taskId && a === "exam";
      if (examActive() && !goingToExam) examCancel();   // ушли из экзамена — гасим сессию

      if (!taskId) return renderMenu();
      const task = byId(taskId);
      if (!task) return Router.replace();
      if (goingToExam) return startExam(task);

      const idx = a !== "" && Number.isFinite(+a) ? +a : 0;
      const mode = b || defaultMode(task);
      if (!kinds[task.kind].modes.some((m) => m.id === mode)) return Router.replace(task.id, idx);
      renderTask(task, idx, mode);
    } catch (err) {
      // Молчаливая поломка хуже видимой: показываем, что случилось, и путь назад
      console.error(err);
      setChrome("");
      $("#app").innerHTML =
        `<div class="empty">
           <p><b>Не удалось открыть этот экран.</b></p>
           <p class="hint">${esc(err && err.message ? err.message : String(err))}</p>
           <p class="bar" style="justify-content:center">
             <a class="btn btn--primary" href="#">← К заданиям</a>
             <a class="btn" href="index.html">К предметам</a>
           </p>
         </div>`;
    }
  });
}

T.startSubject = startSubject;

})(window);
