/* Liquid Reader — shelf, reader (scroll / paged), contents, bookmarks, search, read-aloud. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const html = document.documentElement;
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const frames = (n = 1) => new Promise((r) => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ua = navigator.userAgent;
  if (/Safari\//.test(ua) && !/Chrome|Chromium|Edg|CriOS/.test(ua)) html.dataset.ua = "safari";

  /* ---------- settings ---------- */
  const THEMES = [
    { id: "ink", bg: "#111111", fg: "#e9e9e9", tone: "dark", name: "墨" },
    { id: "black", bg: "#000000", fg: "#9a9a9a", tone: "dark", name: "夜" },
    { id: "slate", bg: "#161a21", fg: "#dbe3ee", tone: "dark", name: "青" },
    { id: "paper", bg: "#f2ead9", fg: "#3a2e20", tone: "light", name: "纸" },
    { id: "sage", bg: "#dde7d4", fg: "#24331f", tone: "light", name: "竹" },
    { id: "white", bg: "#f8f8f6", fg: "#1d1d1f", tone: "light", name: "白" },
  ];
  const FONTS = { sans: "var(--sans)", serif: "var(--serif)", kai: "var(--kai)" };
  const DEFAULTS = { fs: 19, lh: 1.9, pg: 0.8, mw: 720, font: "sans", theme: "ink", mode: "scroll", indent: true, rate: 1, autoRate: 1, dark: "ink", light: "paper" };
  const RANGES = {
    fs: { min: 14, max: 30, step: 1, fmt: (v) => String(v) },
    lh: { min: 1.4, max: 2.6, step: 0.05, fmt: (v) => v.toFixed(2) },
    pg: { min: 0, max: 2, step: 0.1, fmt: (v) => v.toFixed(1) },
    mw: { min: 480, max: 1100, step: 20, fmt: (v) => String(v) },
    rate: { min: 0.6, max: 2, step: 0.1, fmt: (v) => v.toFixed(1) + "×" },
  };
  let S = Store.settings(DEFAULTS);
  const saveSettings = () => Store.saveSettings(S);

  /* ---------- material presets (portfolio values) ---------- */
  const LENS = {
    btn: { bezel: 16, scale: 36, blur: 1.6 },
    sm: { bezel: 12, scale: 28, blur: 1.6 },
    pill: { bezel: 24, scale: 56, blur: 1.6 },
    seg: { bezel: 14, scale: 30, blur: 1.6 },
    panel: { bezel: 18, scale: 46, blur: 18, extra: "saturate(170%)" },
    drop: { bezel: 46, scale: 84, blur: 2 },
    thumb: { bezel: 12, scale: 20, blur: 0.4, extra: "saturate(140%) brightness(1.08)" },
  };
  const JELLY = {
    btn: { pull: 0.2, stretch: 0.08 },
    pill: { pull: 0.05, stretch: 0.03 },
    card: { pull: 0.06, stretch: 0.03, reach: 120, decay: 40 },
  };
  function glassify(root = document) {
    const els = $$("[data-lens]", root);
    if (root.matches && root.matches("[data-lens]")) els.push(root);
    const items = [];
    for (const el of els) {
      if (el.classList.contains("thumb") && !el.hasAttribute("data-active")) continue;
      if (!el._lg || el.dataset.liquid !== "on") items.push({ el, opts: LENS[el.dataset.lens] || LENS.btn });
    }
    if (items.length) LG.liquidBatch(items);
  }
  function jellyify(root = document) {
    for (const el of $$("[data-jelly]", root)) if (!el._jelly) el._jelly = LG.jelly(el, JELLY[el.dataset.jelly] || JELLY.btn);
  }
  function unjelly(root) {
    for (const el of $$("[data-jelly]", root)) if (el._jelly) { el._jelly.destroy(); el._jelly = null; }
  }

  /* ---------- small helpers ---------- */
  const fmtWan = (n) => (n >= 10000 ? (n / 10000).toFixed(n >= 1e6 ? 0 : 1) + "万" : String(n));
  const fmtK = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + "k" : String(n));
  const fmtDate = (t) => {
    const d = new Date(t);
    return `${String(d.getMonth() + 1).padStart(2, "0")}·${String(d.getDate()).padStart(2, "0")}`;
  };
  const chNo = (i) => {
    const t = TXT.splitTitle(R.book.chapters[i].title);
    return t.no || String(i + 1);
  };
  function splitCoverTitle(t) {
    const m = t.match(/^(.{1,8}?)[：:（(—\-·，,\s]+(.+)$/);
    if (m) return { main: m[1], sub: m[2].replace(/[）)]$/, "") };
    return { main: t, sub: "" };
  }
  function coverHTML(e, mini) {
    const { main, sub } = splitCoverTitle(e.title || "");
    const seal = (e.author || e.title || "书").trim().charAt(0);
    const long = main.length > 6 ? ' style="font-size:11cqw"' : "";
    return `<div class="cover" style="--h:${e.hue || 210}">
      <div class="cv-text"><div class="cv-title"${long}>${esc(main)}</div>${sub ? `<div class="cv-sub">${esc(sub)}</div>` : ""}</div>
      <div class="cv-seal">${esc(seal)}</div><div class="cv-author">${esc(e.author || "")}</div>
      ${mini ? "" : `<div class="cv-bar"><i style="width:${((e.pct || 0) * 100).toFixed(1)}%"></i></div>`}
    </div>`;
  }

  /* ---------- theme & type ---------- */
  function applyTheme() {
    const t = THEMES.find((x) => x.id === S.theme) || THEMES[0];
    html.dataset.theme = t.id;
    html.dataset.tone = t.tone;
    $('meta[name="theme-color"]').content = t.bg;
    $("[data-tone-icon]").toggleAttribute("data-on", t.tone === "light");
    for (const b of $$("#themes button")) b.setAttribute("aria-pressed", String(b.dataset.theme === t.id));
  }
  function applyType() {
    const st = html.style;
    st.setProperty("--fs", S.fs + "px");
    st.setProperty("--lh", String(S.lh));
    st.setProperty("--pg", S.pg + "em");
    st.setProperty("--mw", S.mw + "px");
    st.setProperty("--font", FONTS[S.font] || FONTS.sans);
    st.setProperty("--indent", S.indent ? "2em" : "0");
    for (const b of $$("#fonts [data-font]")) b.setAttribute("aria-pressed", String(b.dataset.font === S.font));
    $("#indentBtn").setAttribute("aria-pressed", String(!!S.indent));
  }

  /* ---------- glass bar lens: two springs for its edges (SiteNav) ---------- */
  function pillLens(pill) {
    const node = $(".lens", pill);
    const L = {
      l: new LG.Spring(0, { response: 0.4, damping: 0.78 }),
      r: new LG.Spring(0, { response: 0.4, damping: 0.78 }),
      o: new LG.Spring(0, { response: 0.3, damping: 1 }),
      raf: 0,
      last: 0,
    };
    let restEl = null;
    const move = (el) => {
      if (el && el.offsetParent) {
        const p = pill.getBoundingClientRect();
        const b = el.getBoundingClientRect();
        const sx = pill.offsetWidth ? p.width / pill.offsetWidth : 1;
        const tl = (b.left - p.left) / sx;
        const tr = (b.right - p.left) / sx;
        if (L.o.x < 0.05) {
          L.l.snap(tl);
          L.r.snap(tr);
        } else {
          const right = tl > L.l.target;
          (right ? L.r : L.l).tune(0.3, 0.8);
          (right ? L.l : L.r).tune(0.52, 0.86);
          L.l.target = tl;
          L.r.target = tr;
        }
        L.o.target = 1;
      } else L.o.target = 0;
      const tick = (now) => {
        const dt = L.last ? (now - L.last) / 1000 : 1 / 60;
        L.last = now;
        L.l.step(dt);
        L.r.step(dt);
        L.o.step(dt);
        const w = Math.max(8, L.r.x - L.l.x);
        const rest = L.r.target - L.l.target;
        const pull = Math.min(Math.max((w - rest) / Math.max(rest, 1), 0), 0.6);
        node.style.transform = `translateX(${L.l.x.toFixed(2)}px) scaleY(${(1 - pull * 0.22).toFixed(3)})`;
        node.style.width = `${w.toFixed(2)}px`;
        node.style.opacity = clamp(L.o.x, 0, 1).toFixed(3);
        const busy = !(L.l.settled(0.1) && L.r.settled(0.1) && L.o.settled(0.005));
        L.raf = busy ? requestAnimationFrame(tick) : 0;
        if (!busy) L.last = 0;
      };
      if (!L.raf) L.raf = requestAnimationFrame(tick);
    };
    for (const b of $$(".tb", pill)) b.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && move(b));
    for (const s of $$(".slider", pill)) s.addEventListener("pointerenter", () => move(restEl));
    pill.addEventListener("pointerleave", () => move(restEl));
    return { rest: (el) => { restEl = el; move(el); }, move };
  }

  /* ---------- segmented control (CaseTabs) ---------- */
  function segmented(el, key, onPick) {
    const lens = $(".seg-lens", el);
    const btns = $$("button", el);
    let cur = null;
    let placed = false;
    const place = () => {
      const b = btns.find((x) => x.dataset[key] === cur);
      if (!b || !el.offsetWidth) return;
      if (!placed) lens.style.transition = "none";
      lens.style.width = b.offsetWidth + "px";
      lens.style.translate = b.offsetLeft + "px 0";
      if (!placed) {
        void lens.offsetWidth;
        lens.style.transition = "";
        placed = true;
      }
    };
    const set = (v) => {
      cur = v;
      for (const b of btns) b.setAttribute("aria-selected", String(b.dataset[key] === v));
      place();
    };
    for (const b of btns) b.addEventListener("click", () => onPick(b.dataset[key]));
    return { set, refresh: () => { placed = false; place(); } };
  }

  /* ---------- slider: the knob becomes a liquid lens while dragged ---------- */
  function makeSlider(el, o) {
    const track = $(".track", el);
    const fill = $(".fill", el);
    const thumb = $(".thumb", el);
    const bub = $(".bubble", el);
    const X = new LG.Spring(0, { response: 0.24, damping: 0.8 });
    let v = o.value ?? o.min;
    let drag = false, raf = 0, last = 0, w = 0, moved = false;
    const span = () => Math.max(1e-6, o.max - o.min);
    const frac = (val) => clamp((val - o.min) / span(), 0, 1);
    const measure = () => (w = track.offsetWidth);
    const draw = () => {
      thumb.style.translate = `${X.x.toFixed(2)}px 0`;
      const s = drag ? clamp(Math.abs(X.v) / 2600, 0, 0.24) : 0;
      thumb.style.scale = `${(1 + s).toFixed(3)} ${(1 - s * 0.6).toFixed(3)}`;
      fill.style.width = `${Math.max(0, X.x).toFixed(2)}px`;
      if (bub) bub.style.translate = `${clamp(X.x, 110, Math.max(110, w - 110)).toFixed(1)}px 0`;
    };
    const tick = (now) => {
      const dt = last ? (now - last) / 1000 : 1 / 60;
      last = now;
      X.step(dt);
      draw();
      if (!drag && X.settled(0.15)) {
        X.snap();
        draw();
        raf = 0;
        last = 0;
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
    const snap = (val) => clamp(+(Math.round((val - o.min) / o.step) * o.step + o.min).toFixed(4), o.min, o.max);
    const move = (e) => {
      const r = track.getBoundingClientRect();
      const f = clamp((e.clientX - r.left) / r.width, 0, 1);
      X.target = f * w;
      const val = snap(o.min + f * span());
      if (val !== v) {
        v = val;
        o.onInput && o.onInput(v);
      }
      kick();
    };
    const applyThumbGlass = (on) => {
      if (!LG.liquidSupported()) return;
      if (on) {
        const id = LG.ensureFilter(46, 30, 15, 12, 18);
        thumb.style.backdropFilter = `url(#${id}) blur(0.4px) saturate(140%) brightness(1.08)`;
        thumb.dataset.liquid = "on";
      } else {
        thumb.style.backdropFilter = "";
        delete thumb.dataset.liquid;
      }
    };
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      drag = true;
      moved = false;
      measure();
      el.dataset.dragging = "true";
      thumb.setAttribute("data-active", "");
      applyThumbGlass(true);
      o.onStart && o.onStart(v);
      move(e);
      dispatchEvent(new Event("cursor-reread"));
    });
    el.addEventListener("pointermove", (e) => { if (drag) { moved = true; move(e); } });
    const end = () => {
      if (!drag) return;
      drag = false;
      delete el.dataset.dragging;
      thumb.removeAttribute("data-active");
      applyThumbGlass(false);
      X.target = frac(v) * w;
      kick();
      o.onChange && o.onChange(v);
      dispatchEvent(new Event("cursor-reread"));
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("lostpointercapture", end);
    el.addEventListener("click", (e) => e.stopPropagation());
    el.addEventListener("keydown", (e) => {
      let d = 0;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") d = 1;
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") d = -1;
      else return;
      e.preventDefault();
      e.stopPropagation();
      set(snap(Math.round(v / o.step) * o.step + d * o.step));
      o.onInput && o.onInput(v);
      o.onChange && o.onChange(v);
    });
    const set = (val, instant) => {
      v = clamp(val, o.min, o.max);
      if (drag) return;
      measure();
      X.target = frac(v) * w;
      if (instant) { X.snap(); draw(); } else kick();
    };
    new ResizeObserver(() => {
      measure();
      if (!drag) { X.snap(frac(v) * w); draw(); }
    }).observe(track);
    return {
      set,
      get: () => v,
      config(c) { Object.assign(o, c); set(v, true); },
      get dragging() { return drag; },
      bubble: bub,
    };
  }

  /* ======================================================================
     Shelf
     ====================================================================== */
  const shelf = $("#shelf");
  function upsertEntry(e) {
    const list = Store.shelf();
    const i = list.findIndex((x) => x.id === e.id);
    if (i >= 0) list[i] = Object.assign({}, list[i], e);
    else list.push(e);
    Store.saveShelf(list);
  }
  function renderShelf() {
    unjelly(shelf);
    const list = Store.shelf().sort((a, b) => (b.last || b.added || 0) - (a.last || a.added || 0));
    $("#libCount").textContent = String(list.length).padStart(2, "0");
    html.toggleAttribute("data-empty", !list.length);
    shelf.innerHTML = list
      .map((e, i) => {
        const pct = e.pct || 0;
        const p = pct >= 0.995 ? icon("check") : pct > 0 ? Math.floor(pct * 100) + "%" : "";
        return `<article class="book" data-id="${esc(e.id)}" data-cursor="view" data-jelly="card" style="--i:${i}" tabindex="0" role="button" aria-label="${esc(e.title)}">
          ${coverHTML(e)}
          <div class="book-meta"><span class="bk-title">${esc(e.title)}</span><span class="bk-pct label${pct >= 0.995 ? " done" : ""}">${p}</span></div>
          <button class="del gbtn sm liquid clear" data-lens="sm" data-goo data-goo-host aria-label="删除"><span class="swap">${"<span>" + icon("trash") + "</span><span>" + icon("check") + "</span>"}</span></button>
        </article>`;
      })
      .join("");
    const hues = list.slice(0, 3).map((e) => e.hue);
    ["--a1", "--a2", "--a3"].forEach((k, i) => hues[i] != null && html.style.setProperty(k, hues[i]));
    if (!list.length) glassify($("#emptyDrop"));
    glassify(shelf);
    jellyify(shelf);
    LG.refreshJellies();
  }
  const ensureDelGlass = (e) => {
    const card = e.target.closest && e.target.closest(".book");
    if (!card) return;
    const del = $(".del", card);
    if (del && del.dataset.liquid !== "on") glassify(del);
  };
  shelf.addEventListener("pointerover", ensureDelGlass, { passive: true });
  shelf.addEventListener("focusin", ensureDelGlass);
  shelf.addEventListener("click", async (e) => {
    const card = e.target.closest(".book");
    if (!card) return;
    const del = e.target.closest(".del");
    if (del) {
      e.stopPropagation();
      if (!del.hasAttribute("data-confirm")) {
        del.setAttribute("data-confirm", "");
        $(".swap", del).setAttribute("data-on", "");
        playIcon($(".i-check", del));
        clearTimeout(del._t);
        del._t = setTimeout(() => {
          del.removeAttribute("data-confirm");
          $(".swap", del).removeAttribute("data-on");
        }, 2600);
        return;
      }
      const id = card.dataset.id;
      card.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(0.86)" }], { duration: 280, easing: "cubic-bezier(0.4,0,0.2,1)" }).onfinish = async () => {
        await Store.delBook(id);
        Store.saveShelf(Store.shelf().filter((x) => x.id !== id));
        renderShelf();
      };
      return;
    }
    location.hash = "#/read/" + encodeURIComponent(card.dataset.id);
  });
  shelf.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches(".book")) {
      e.preventDefault();
      location.hash = "#/read/" + encodeURIComponent(e.target.dataset.id);
    }
  });

  /* ---------- import ---------- */
  const fileInput = $("#file");
  async function importFiles(files) {
    const list = Array.from(files || []).filter((f) => /\.(txt|text)$/i.test(f.name) || f.type === "text/plain");
    if (!list.length) return toast("x");
    let lastEntry = null;
    for (const f of list) {
      try {
        const parsed = TXT.parse(TXT.decode(await f.arrayBuffer()), f.name);
        if (!parsed.chapters.length) continue;
        const id = "b" + TXT.hash(parsed.title + "\u0001" + parsed.author + "\u0001" + parsed.chars);
        const prev = Store.shelf().find((x) => x.id === id);
        await Store.putBook(Object.assign({ id }, parsed));
        const hue = parseInt(TXT.hash(parsed.title + parsed.author), 36) % 360;
        const entry = Object.assign({ id, added: Date.now(), last: 0, pct: 0, pos: null }, prev || {}, {
          title: parsed.title,
          author: parsed.author,
          chapters: parsed.chapters.length,
          chars: parsed.chars,
          hue,
        });
        upsertEntry(entry);
        lastEntry = entry;
      } catch (err) {
        console.error(err);
        toast("x", f.name);
      }
    }
    if (lastEntry) {
      toast(null, lastEntry.title, lastEntry);
      if (document.body.dataset.view === "library") renderShelf();
    }
  }
  const pickFiles = () => fileInput.click();
  fileInput.addEventListener("change", () => {
    importFiles(fileInput.files);
    fileInput.value = "";
  });
  $("#importBtn").addEventListener("click", pickFiles);
  $("#emptyDrop").addEventListener("click", pickFiles);
  const dz = $("#dropzone");
  let dragDepth = 0;
  const hasFiles = (e) => Array.from((e.dataTransfer && e.dataTransfer.types) || []).includes("Files");
  addEventListener("dragenter", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    dz.setAttribute("data-on", "");
    glassify(dz);
  });
  addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener("dragleave", (e) => {
    if (!hasFiles(e)) return;
    if (--dragDepth <= 0) { dragDepth = 0; dz.removeAttribute("data-on"); }
  });
  addEventListener("drop", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    dz.removeAttribute("data-on");
    importFiles(e.dataTransfer.files);
  });

  /* ---------- toast ---------- */
  let toastT = 0;
  function toast(ico, text, entry) {
    const el = $("#toast");
    el.innerHTML =
      (entry ? coverHTML(entry, true) : `<span class="t-ico">${icon(ico || "check")}</span>`) +
      (text ? `<span>${esc(text)}</span>` : "") +
      (entry ? icon("circle-check") : "");
    el.setAttribute("data-on", "");
    glassify(el);
    $$(".ico", el).forEach(playIcon);
    clearTimeout(toastT);
    toastT = setTimeout(() => el.removeAttribute("data-on"), 2400);
  }

  /* ======================================================================
     Reader
     ====================================================================== */
  const reader = $("#reader");
  const scroller = $("#scroller");
  const flow = $("#flow");
  const pagesEl = $("#pages");
  const clip = $("#pageClip");
  const R = { book: null, entry: null, ch: 0, frac: 0, marks: [], page: 0, pages: 1, rendered: [], barsShown: null, reverse: false };
  const isScroll = () => S.mode !== "page";

  function chapterEl(i) {
    const n = R.book.chapters.length;
    const ch = R.book.chapters[i];
    const { no, name } = TXT.splitTitle(ch.title);
    let chars = 0;
    for (const p of ch.paras) chars += p.length;
    const sec = document.createElement("section");
    sec.className = "chap";
    sec.dataset.ch = i;
    const end =
      i === n - 1
        ? `<div class="book-end">${icon("circle-check", "big")}<button class="gbtn liquid clear" data-lens="btn" data-jelly="btn" data-goo data-goo-host data-act="home" aria-label="书架">${icon("library")}</button></div>`
        : icon("ellipsis");
    sec.innerHTML =
      (ch.vol ? `<div class="vol label">${esc(ch.vol)}</div>` : "") +
      `<header class="chap-head"><span class="chap-no">${no ? esc(no.length < 2 ? "0" + no : no) : icon("sparkles")}</span>` +
      `<h2>${esc(name || ch.title)}</h2>` +
      `<div class="chap-meta label">${icon("clock-3")}<span>${Math.max(1, Math.round(chars / 500))}′</span>${icon("file-text")}<span>${fmtK(chars)}</span></div></header>` +
      ch.paras.map((p, j) => `<p data-p="${j}">${esc(p)}</p>`).join("") +
      `<div class="chap-end">${end}</div>`;
    return sec;
  }
  const sectionOf = (ch, root = flow) => root.querySelector(`.chap[data-ch="${ch}"]`);
  const paraEl = (ch, p, root) => {
    const s = sectionOf(ch, root || (isScroll() ? flow : pagesEl));
    if (!s) return null;
    return p < 0 ? $(".chap-head", s) : s.querySelector(`p[data-p="${p}"]`);
  };

  /* ---------- scroll mode ---------- */
  const TOP_GAP = 96;
  function scrollToPara(ch, p, align) {
    const el = p > 0 ? paraEl(ch, p, flow) : sectionOf(ch);
    if (!el) return;
    const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    const off = align === "center" ? scroller.clientHeight * 0.36 : p > 0 ? TOP_GAP : 60;
    scroller.scrollTop = Math.max(0, top - off);
  }
  function renderScroll(ch, p, align) {
    flow.innerHTML = "";
    R.rendered = [ch];
    R.ch = ch;
    flow.append(chapterEl(ch));
    scrollToPara(ch, p, align);
    lastY = scroller.scrollTop;
    fillScroll(true);
  }
  let filling = false;
  function fillScroll(forceSync) {
    if (filling || !R.book || !isScroll()) return;
    filling = true;
    const n = R.book.chapters.length;
    const h = scroller.clientHeight;
    let guard = 0;
    let changed = !!forceSync;
    while (scroller.scrollHeight - (scroller.scrollTop + h) < h * 1.6 && R.rendered[R.rendered.length - 1] < n - 1 && guard++ < 3) {
      const next = R.rendered[R.rendered.length - 1] + 1;
      flow.append(chapterEl(next));
      R.rendered.push(next);
      changed = true;
    }
    if (scroller.scrollTop < h * 1.2 && R.rendered[0] > 0) {
      const prev = R.rendered[0] - 1;
      const before = scroller.scrollHeight;
      const st = scroller.scrollTop;
      flow.prepend(chapterEl(prev));
      R.rendered.unshift(prev);
      const dPre = scroller.scrollHeight - before;
      scroller.scrollTop = st + dPre;
      if (A.on) A.y += dPre;
      lastY = scroller.scrollTop;
      changed = true;
    }
    while (R.rendered.length > 5) {
      const first = sectionOf(R.rendered[0]);
      const lastSec = sectionOf(R.rendered[R.rendered.length - 1]);
      if (first && first.getBoundingClientRect().bottom < -h * 2) {
        const st = scroller.scrollTop;
        const before = scroller.scrollHeight;
        first.remove();
        R.rendered.shift();
        const dTrim = before - scroller.scrollHeight;
        scroller.scrollTop = st - dTrim;
        if (A.on) A.y -= dTrim;
        lastY = scroller.scrollTop;
        changed = true;
      } else if (lastSec && lastSec.getBoundingClientRect().top > h * 3) {
        lastSec.remove();
        R.rendered.pop();
        changed = true;
      } else break;
    }
    if (changed) {
      glassify(flow);
      jellyify(flow);
      applyMarks();
    }
    filling = false;
  }
  function currentScroll() {
    const line = scroller.clientHeight * 0.3;
    let ch = R.rendered[0];
    let frac = 0;
    for (const i of R.rendered) {
      const s = sectionOf(i);
      if (!s) continue;
      const r = s.getBoundingClientRect();
      if (r.top <= line) {
        ch = i;
        frac = clamp((line - r.top) / Math.max(1, r.height - scroller.clientHeight * 0.5), 0, 1);
      }
    }
    return { ch, frac };
  }
  function firstVisiblePara(ch) {
    const s = sectionOf(ch);
    if (!s) return 0;
    const ps = s.querySelectorAll("p[data-p]");
    if (!ps.length || $(".chap-head", s).getBoundingClientRect().bottom > TOP_GAP - 10) return 0;
    let lo = 0, hi = ps.length - 1, ans = ps.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (ps[mid].getBoundingClientRect().bottom > TOP_GAP - 10) { ans = mid; hi = mid - 1; } else lo = mid + 1;
    }
    return +ps[ans].dataset.p;
  }
  function lastVisiblePara(ch) {
    const s = sectionOf(ch);
    if (!s) return 0;
    const ps = s.querySelectorAll("p[data-p]");
    const limit = scroller.clientHeight - 100;
    let lo = 0, hi = ps.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (ps[mid].getBoundingClientRect().top < limit) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans < 0 ? 0 : +ps[ans].dataset.p;
  }

  let lastY = 0, scrollTick = false;
  scroller.addEventListener(
    "scroll",
    () => {
      if (scrollTick) return;
      scrollTick = true;
      requestAnimationFrame(() => {
        scrollTick = false;
        const y = scroller.scrollTop;
        if (Math.abs(y - lastY) > 6) {
          if (!openName && !prog.dragging && !A.on) setBars(!(y > lastY && y > 120));
          lastY = y;
        }
        fillScroll();
        updateCurrent();
        scheduleSave();
      });
    },
    { passive: true },
  );
  flow.addEventListener("click", (e) => {
    if (e.target.closest("button, a")) return;
    if (String(getSelection())) return;
    setBars(!R.barsShown);
  });

  /* ---------- paged mode ---------- */
  const P = { x: new LG.Spring(0, { response: 0.42, damping: 0.86 }), raf: 0, last: 0, W: 0, gap: 64, step: 1, spread: false };
  function measurePager() {
    const vw = innerWidth;
    const side = vw < 720 ? 22 : 56;
    const avail = vw - side * 2;
    P.spread = vw >= 1100 && avail >= Math.min(S.mw, 640) * 2 + 80;
    P.gap = P.spread ? 88 : 64;
    let W = P.spread ? Math.min(avail, S.mw * 2 + P.gap) : Math.min(avail, S.mw);
    W = Math.floor(W);
    if (P.spread && (W - P.gap) % 2) W -= 1;
    P.W = W;
    P.step = W + P.gap;
    clip.style.width = W + "px";
    clip.style.marginLeft = -W / 2 + "px";
    pagesEl.style.columnWidth = (P.spread ? (W - P.gap) / 2 : W) + "px";
    pagesEl.style.columnGap = P.gap + "px";
  }
  const pagesBase = () => pagesEl.getBoundingClientRect().left;
  const screenOf = (x) => Math.floor((x + 2) / P.step);
  function countPages() {
    const sec = pagesEl.firstElementChild;
    if (!sec) return (R.pages = 1);
    const base = pagesBase();
    let right = 0;
    for (const r of sec.lastElementChild.getClientRects()) right = Math.max(right, r.right - base);
    R.pages = Math.max(1, Math.ceil((right - 1) / P.step));
  }
  function pageOfPara(p) {
    const el = paraEl(R.ch, p, pagesEl);
    if (!el) return 0;
    const r = el.getClientRects()[0];
    return r ? clamp(screenOf(r.left - pagesBase()), 0, R.pages - 1) : 0;
  }
  function paraAtPage(page) {
    const sec = pagesEl.firstElementChild;
    if (!sec) return 0;
    const base = pagesBase();
    const ps = sec.querySelectorAll("p[data-p]");
    for (const p of ps) {
      const rs = p.getClientRects();
      const r = rs[rs.length - 1];
      if (r && screenOf(r.left - base) >= page) return +p.dataset.p;
    }
    return ps.length ? +ps[ps.length - 1].dataset.p : 0;
  }
  const drawPager = () => (pagesEl.style.transform = `translate3d(${(-P.x.x).toFixed(2)}px,0,0)`);
  function kickPager() {
    if (P.raf) return;
    const tick = (now) => {
      const dt = P.last ? (now - P.last) / 1000 : 1 / 60;
      P.last = now;
      P.x.step(dt);
      drawPager();
      if (P.x.settled(0.3)) {
        P.x.snap();
        drawPager();
        P.raf = 0;
        P.last = 0;
        return;
      }
      P.raf = requestAnimationFrame(tick);
    };
    P.raf = requestAnimationFrame(tick);
  }
  function renderPaged(ch, p, opts = {}) {
    measurePager();
    pagesEl.innerHTML = "";
    pagesEl.style.transform = "none";
    pagesEl.append(chapterEl(ch));
    glassify(pagesEl);
    jellyify(pagesEl);
    R.ch = ch;
    R.rendered = [ch];
    countPages();
    R.page = opts.last ? R.pages - 1 : p > 0 ? pageOfPara(p) : 0;
    const target = R.page * P.step;
    if (opts.from != null && !reduced) {
      P.x.snap(target + opts.from);
      P.x.target = target;
      drawPager();
      kickPager();
    } else {
      P.x.snap(target);
      drawPager();
    }
    updatePageNo();
    applyMarks();
  }
  function updatePageNo() {
    $("#pageNo").textContent = `${R.page + 1} / ${R.pages}`;
  }
  function turn(d, fromAuto) {
    if (!R.book) return;
    const n = R.book.chapters.length;
    const np = R.page + d;
    if (np < 0 || np >= R.pages) {
      const nc = R.ch + d;
      if (nc < 0 || nc >= n) {
        P.x.v = d * 1400;
        kickPager();
        return;
      }
      renderPaged(nc, 0, d > 0 ? { from: -P.step * 0.55 } : { last: true, from: P.step * 0.55 });
    } else {
      R.page = np;
      P.x.target = np * P.step;
      kickPager();
      updatePageNo();
    }
    if (!fromAuto) setBars(false);
    updateCurrent();
    scheduleSave();
  }
  $(".z-prev").addEventListener("click", () => !swiped && turn(-1));
  $(".z-next").addEventListener("click", () => !swiped && turn(1));
  $(".z-mid").addEventListener("click", () => !swiped && setBars(!R.barsShown));
  // swipe (touch / pen): the page follows the finger, then springs on or back
  let swipe = null, swiped = false;
  $("#pager").addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || !e.target.closest(".zone")) return;
    swipe = { x0: e.clientX, base: R.page * P.step };
    swiped = false;
  });
  $("#pager").addEventListener("pointermove", (e) => {
    if (!swipe) return;
    const dx = e.clientX - swipe.x0;
    if (Math.abs(dx) > 8) swiped = true;
    if (!swiped) return;
    P.x.snap(swipe.base - dx);
    drawPager();
  });
  const endSwipe = (e) => {
    if (!swipe) return;
    const dx = e.clientX - swipe.x0;
    swipe = null;
    if (!swiped) return;
    if (Math.abs(dx) > 50) turn(dx < 0 ? 1 : -1);
    else { P.x.target = R.page * P.step; kickPager(); }
    setTimeout(() => (swiped = false), 30);
  };
  $("#pager").addEventListener("pointerup", endSwipe);
  $("#pager").addEventListener("pointercancel", endSwipe);
  // wheel / trackpad: supports continuous two-finger swiping without locking out during inertia,
  // while keeping single flicks to 1 page and allowing native horizontal swipe-right back on page 1
  let wheelAcc = 0, lastWheel = 0, lastTurnTime = 0, lastDir = 0;
  let wheelLocked = false, prevAbs = 0, risingCount = 0, steadyAcc = 0;
  $("#pager").addEventListener(
    "wheel",
    (e) => {
      const isHoriz = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      const d = isHoriz ? e.deltaX : e.deltaY;
      // At the very beginning of the book, don't block macOS two-finger swipe-right browser navigation
      if (isHoriz && d < 0 && R.ch === 0 && R.page === 0) return;
      e.preventDefault();
      const abs = Math.abs(d);
      const dir = d > 0 ? 1 : d < 0 ? -1 : 0;
      if (!dir) return;
      const now = performance.now();
      const gap = now - lastWheel;
      lastWheel = now;
      if (gap > 140 || dir !== lastDir) {
        wheelLocked = false;
        wheelAcc = 0;
        prevAbs = 0;
        risingCount = 0;
        steadyAcc = 0;
        lastDir = dir;
      }
      if (!wheelLocked) {
        wheelAcc += d;
        if (Math.abs(wheelAcc) >= 28) {
          turn(wheelAcc > 0 ? 1 : -1);
          wheelLocked = true;
          lastTurnTime = now;
          wheelAcc = 0;
          steadyAcc = 0;
          risingCount = 0;
        }
      } else {
        // Detect either a fresh re-accelerating swipe during decaying inertia OR sustained continuous dragging
        if (abs > prevAbs + 2) risingCount++;
        else if (abs < prevAbs) risingCount = 0;
        if (abs >= 4 && abs >= prevAbs * 0.85) steadyAcc += abs;
        else if (abs < prevAbs * 0.7) steadyAcc = 0;
        if ((now - lastTurnTime > 240 && risingCount >= 2 && abs >= 10) || (now - lastTurnTime > 300 && steadyAcc >= 140)) {
          turn(dir);
          lastTurnTime = now;
          steadyAcc = 0;
          risingCount = 0;
        }
      }
      prevAbs = abs;
    },
    { passive: false },
  );

  /* ---------- shared ---------- */
  function renderAt(ch, p, align) {
    const n = R.book.chapters.length;
    ch = clamp(ch | 0, 0, n - 1);
    p = Math.max(0, p | 0);
    if (isScroll()) renderScroll(ch, p, align);
    else renderPaged(ch, p);
    updateCurrent(true);
  }
  function anchor() {
    if (isScroll()) {
      const { ch } = currentScroll();
      return { ch, p: firstVisiblePara(ch) };
    }
    return { ch: R.ch, p: R.page === 0 ? 0 : paraAtPage(R.page) };
  }
  function visibleRange() {
    if (isScroll()) {
      const { ch } = currentScroll();
      return { ch, p0: firstVisiblePara(ch), p1: lastVisiblePara(ch) };
    }
    const p0 = R.page === 0 ? 0 : paraAtPage(R.page);
    const p1 = R.page + 1 >= R.pages ? Infinity : Math.max(p0, paraAtPage(R.page + 1) - 1);
    return { ch: R.ch, p0, p1 };
  }
  function relayout() {
    if (!R.book) return;
    const a = anchor();
    applyType();
    if (isScroll()) scrollToPara(a.ch, a.p);
    else renderPaged(a.ch, a.p);
    updateCurrent(true);
  }
  function goTo(ch, p, opts = {}) {
    if (opts.user) ttsStop();
    if (!isScroll() && opts.from != null) renderPaged(ch, p, { from: opts.from });
    else renderAt(ch, p, opts.align);
    if (A.on) { A.y = scroller.scrollTop; A.pageElapsed = 0; }
    updateCurrent(true);
    scheduleSave();
  }
  function goChapter(d) {
    if (!R.book) return;
    const c = clamp(R.ch + d, 0, R.book.chapters.length - 1);
    if (c === R.ch) return;
    goTo(c, 0, { user: true, from: d > 0 ? -P.step * 0.55 : P.step * 0.55 });
  }

  const pctEl = $("#pct");
  const prevBtn = $("#bar [data-act='prev']");
  const nextBtn = $("#bar [data-act='next']");
  const rdNoEl = $("#rdNo");
  const rdNameEl = $("#rdName");
  const pageHeadEl = $("#pageHead");
  const markBtn = $('#tools [data-act="mark"]');
  let lastPctStr = "";

  function updateCurrent(force) {
    if (!R.book) return;
    let ch, frac;
    if (isScroll()) ({ ch, frac } = currentScroll());
    else {
      ch = R.ch;
      frac = R.pages > 1 ? R.page / (R.pages - 1) : 1;
    }
    const changed = ch !== R.shownCh || force;
    R.ch = ch;
    R.shownCh = ch;
    R.frac = frac;
    const n = R.book.chapters.length;
    const pct = clamp((ch + frac) / n, 0, 1);
    const pctStr = Math.floor(pct * 100) + "%";
    if (pctStr !== lastPctStr) {
      lastPctStr = pctStr;
      pctEl.textContent = pctStr;
    }
    if (!prog.dragging) prog.set(ch + frac, false);
    const prevDis = ch === 0;
    const nextDis = ch === n - 1;
    if (prevBtn.disabled !== prevDis) prevBtn.disabled = prevDis;
    if (nextBtn.disabled !== nextDis) nextBtn.disabled = nextDis;
    if (changed) {
      const { no, name } = TXT.splitTitle(R.book.chapters[ch].title);
      rdNoEl.textContent = no;
      rdNameEl.textContent = name || R.book.chapters[ch].title;
      pageHeadEl.textContent = R.book.chapters[ch].title;
      markTocCurrent(openName === "toc" && force);
    }
    updateMarkBtn(ch);
  }

  /* ---------- dynamic island (compact · notice · tts · search) ---------- */
  const island = $("#island");
  const islandShell = $("#islandShell");
  const islandGlass = $("#islandGlass");
  const islandCompact = $("#islandCompact");
  const islandNoticeEl = $("#islandNotice");
  const islTtsTitle = $("#islTtsTitle");
  const islTtsSub = $("#islTtsSub");
  const islRate = $("#islRate");
  const islTtsStop = $("#islTtsStop");
  const islTtsCollapse = $("#islTtsCollapse");
  const islAutoToggle = $("#islAutoToggle");
  const islAutoSlow = $("#islAutoSlow");
  const islAutoSpd = $("#islAutoSpd");
  const islAutoCompactSpd = $("#islAutoCompactSpd");
  const islAutoFast = $("#islAutoFast");
  const islAutoStop = $("#islAutoStop");
  const islAutoProg = $("#islAutoProg");
  let islandState = "compact";
  let islandMorphT = 0;
  let islandNoticeT = 0;

  function syncIslandGlass(mode) {
    const isPanel = mode === "search" || mode === "tts" || mode === "auto";
    islandGlass.classList.toggle("clear", !isPanel);
    const wantLens = isPanel ? "panel" : "pill";
    if (islandGlass.dataset.lens !== wantLens) {
      islandGlass.dataset.lens = wantLens;
      if (islandGlass._lg) {
        islandGlass._lg();
        islandGlass._lg = null;
      }
    }
    glassify(islandGlass);
    if (islandGlass._lg && islandGlass._lg.update) islandGlass._lg.update();
  }

  function setIsland(next, { instant } = {}) {
    if (next === islandState && !instant) return;
    clearTimeout(islandMorphT);
    const prev = islandState;
    const w0 = islandShell.offsetWidth;
    const h0 = islandShell.offsetHeight;
    islandState = next;
    island.dataset.state = next;
    reader.dataset.island = next;
    if (next !== "compact") island.removeAttribute("data-hidden");
    else if (R.barsShown === false) island.setAttribute("data-hidden", "");
    if (islandShell._jelly) islandShell._jelly.setGain(next === "compact" || next === "notice" ? 1 : 0);

    const isPanel = next === "search" || next === "tts" || next === "auto";
    islandGlass.classList.toggle("clear", !isPanel);

    if (!instant && !reduced && w0 > 0 && h0 > 0 && prev !== next) {
      islandShell.style.transition = "none";
      islandShell.style.width = "";
      islandShell.style.height = "";
      const w1 = islandShell.offsetWidth;
      const h1 = islandShell.offsetHeight;
      islandShell.style.width = w0 + "px";
      islandShell.style.height = h0 + "px";
      void islandShell.offsetWidth;
      islandShell.style.transition = "";
      islandShell.style.width = w1 + "px";
      islandShell.style.height = h1 + "px";
      islandMorphT = setTimeout(() => {
        islandShell.style.width = "";
        islandShell.style.height = "";
        syncIslandGlass(islandState);
        LG.refreshJellies();
      }, 480);
    } else {
      islandShell.style.width = "";
      islandShell.style.height = "";
      syncIslandGlass(next);
    }
  }

  function islandNotice(ico, text) {
    if (!R.book || document.body.dataset.view !== "reader") return toast(ico, text);
    if (islandState === "search" || islandState === "tts" || islandState === "auto") return;
    clearTimeout(islandNoticeT);
    islandNoticeEl.innerHTML = (ico ? icon(ico) : "") + `<span>${esc(text)}</span>`;
    $$(".ico", islandNoticeEl).forEach(playIcon);
    setIsland("notice");
    islandNoticeT = setTimeout(() => {
      if (islandState === "notice") setIsland("compact");
    }, 1800);
  }

  islandCompact.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!R.book) return;
    if (A.on) autoShowControls(true);
    else if (T.on) openPanel("tts");
    else openPanel("toc");
  });
  islTtsCollapse.addEventListener("click", (e) => {
    e.stopPropagation();
    closePanel();
  });
  const TTS_RATES = [0.8, 1.0, 1.2, 1.5, 1.8, 2.0];
  islRate.addEventListener("click", (e) => {
    e.stopPropagation();
    const idx = TTS_RATES.findIndex((r) => r > S.rate + 0.01);
    S.rate = TTS_RATES[idx >= 0 ? idx : 0];
    saveSettings();
    syncTypo();
    islRate.textContent = RANGES.rate.fmt(S.rate);
    if (T.on) ttsRestart();
  });
  islTtsStop.addEventListener("click", (e) => {
    e.stopPropagation();
    ttsStop();
    closePanel();
  });

  /* ---------- hands-free auto-read (smooth sub-pixel auto-scroll + paged auto-turn + Wake Lock) ---------- */
  const A = { on: false, paused: false, raf: 0, last: 0, y: 0, pageElapsed: 0, yieldUntil: 0, wake: null, hideT: 0, hovering: false };
  const AUTO_STEPS = [0.4, 0.6, 0.8, 1.0, 1.2, 1.5, 1.8, 2.2, 2.8, 3.5];

  function autoPeriod() {
    const baseSec = P.spread ? 18 : 12;
    return clamp(baseSec / (S.autoRate || 1), 3, 45);
  }
  function autoLabel() {
    const r = S.autoRate || 1;
    return isScroll() ? r.toFixed(1) + "×" : Math.round(autoPeriod()) + "s";
  }
  function autoSyncUI() {
    const b = $('#bar [data-act="auto"]');
    if (b) b.setAttribute("aria-pressed", String(A.on));
    const ico = $("[data-auto-icon]");
    if (ico) ico.toggleAttribute("data-on", A.on && !A.paused);
    const pIco = $("[data-auto-pause-icon]");
    if (pIco) pIco.toggleAttribute("data-on", A.paused);
    island.dataset.auto = A.on ? "on" : "";
    island.dataset.autoPaused = A.on && A.paused ? "on" : "";
    const lbl = autoLabel();
    islAutoSpd.textContent = lbl;
    islAutoCompactSpd.textContent = A.paused ? "⏸" : lbl;
    if (!A.on || isScroll()) islAutoProg.style.transform = "scaleX(0)";
  }
  async function acquireWake() {
    if (!("wakeLock" in navigator) || A.wake || document.hidden) return;
    try {
      A.wake = await navigator.wakeLock.request("screen");
      A.wake.addEventListener("release", () => (A.wake = null));
    } catch (_) {}
  }
  function releaseWake() {
    if (!A.wake) return;
    try { A.wake.release(); } catch (_) {}
    A.wake = null;
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && A.on && !A.paused) acquireWake();
    else if (document.hidden) releaseWake();
  });

  function autoArmHide(ms = 3400) {
    clearTimeout(A.hideT);
    if (!A.on || A.paused || A.hovering) return;
    A.hideT = setTimeout(() => {
      if (!A.on || A.paused || A.hovering) return;
      if (islandState === "auto") setIsland("compact");
      if (!openName) setBars(false);
    }, ms);
  }
  function autoShowControls(stay) {
    clearTimeout(islandNoticeT);
    clearTimeout(A.hideT);
    setBars(true);
    autoSyncUI();
    setIsland("auto");
    if (!stay) autoArmHide(3400);
  }
  function autoBump(dir) {
    const cur = S.autoRate || 1;
    let idx = AUTO_STEPS.findIndex((x) => x >= cur - 0.01);
    if (idx < 0) idx = AUTO_STEPS.length - 1;
    const next = clamp(idx + dir, 0, AUTO_STEPS.length - 1);
    S.autoRate = AUTO_STEPS[next];
    saveSettings();
    autoSyncUI();
    if (A.on && islandState === "auto") autoArmHide(2600);
  }
  function autoTick(now) {
    if (!A.on) return;
    const dt = A.last ? Math.min(0.1, (now - A.last) / 1000) : 0;
    A.last = now;
    const modalPause = openName === "toc" || openName === "search" || openName === "typo";
    if (!A.paused && !modalPause && !prog.dragging && R.book && !document.hidden) {
      if (isScroll()) {
        if (now < A.yieldUntil) {
          A.y = scroller.scrollTop;
        } else {
          if (Math.abs(scroller.scrollTop - A.y) > 4) A.y = scroller.scrollTop;
          A.y += 42 * (S.autoRate || 1) * dt;
          const maxTop = scroller.scrollHeight - scroller.clientHeight;
          const atLastCh = R.rendered[R.rendered.length - 1] >= R.book.chapters.length - 1;
          if (atLastCh && A.y >= maxTop - 1) {
            scroller.scrollTop = maxTop;
            autoStop();
            islandNotice("circle-check", "已读完本书");
            return;
          }
          scroller.scrollTop = A.y;
        }
      } else {
        const period = autoPeriod();
        A.pageElapsed += dt;
        const frac = clamp(A.pageElapsed / period, 0, 1);
        islAutoProg.style.transform = `scaleX(${frac.toFixed(4)})`;
        if (A.pageElapsed >= period) {
          A.pageElapsed = 0;
          if (R.ch >= R.book.chapters.length - 1 && R.page >= R.pages - 1) {
            autoStop();
            islandNotice("circle-check", "已读完本书");
            return;
          }
          turn(1, true);
        }
      }
    } else if (isScroll()) {
      A.y = scroller.scrollTop;
    }
    A.raf = requestAnimationFrame(autoTick);
  }
  function autoStart() {
    if (!R.book) return;
    ttsStop();
    if (openName) closePanel();
    A.on = true;
    A.paused = false;
    A.last = 0;
    A.y = scroller.scrollTop;
    A.pageElapsed = 0;
    A.yieldUntil = 0;
    acquireWake();
    autoShowControls(false);
    if (!A.raf) A.raf = requestAnimationFrame(autoTick);
  }
  function autoTogglePause() {
    if (!A.on) return;
    A.paused = !A.paused;
    A.last = 0;
    A.y = scroller.scrollTop;
    if (A.paused) {
      releaseWake();
      clearTimeout(A.hideT);
    } else {
      acquireWake();
      autoArmHide(2400);
    }
    autoSyncUI();
  }
  function autoStop() {
    if (!A.on) return;
    A.on = false;
    A.paused = false;
    cancelAnimationFrame(A.raf);
    A.raf = 0;
    clearTimeout(A.hideT);
    releaseWake();
    if (islandState === "auto") setIsland("compact");
    autoSyncUI();
  }

  // Gentle yield when user scrolls manually during auto-scroll
  const yieldAuto = () => {
    if (A.on && !A.paused) A.yieldUntil = performance.now() + 1400;
  };
  scroller.addEventListener("wheel", yieldAuto, { passive: true });
  scroller.addEventListener("touchstart", yieldAuto, { passive: true });

  islandShell.addEventListener("pointerenter", () => {
    A.hovering = true;
    clearTimeout(A.hideT);
  });
  islandShell.addEventListener("pointerleave", () => {
    A.hovering = false;
    if (A.on && !A.paused && islandState === "auto") autoArmHide(2200);
  });
  islAutoToggle.addEventListener("click", (e) => { e.stopPropagation(); autoTogglePause(); });
  islAutoSlow.addEventListener("click", (e) => { e.stopPropagation(); autoBump(-1); });
  islAutoFast.addEventListener("click", (e) => { e.stopPropagation(); autoBump(1); });
  islAutoSpd.addEventListener("click", (e) => {
    e.stopPropagation();
    clearTimeout(A.hideT);
    setIsland("compact");
    if (A.on && !A.paused) setBars(false);
  });
  islAutoStop.addEventListener("click", (e) => { e.stopPropagation(); autoStop(); });

  function setBars(show) {
    if (R.barsShown === show) return;
    R.barsShown = show;
    $("#rdTop").toggleAttribute("data-hidden", !show);
    $("#rdBottom").toggleAttribute("data-hidden", !show);
    island.toggleAttribute("data-hidden", !show && islandState === "compact");
  }
  reader.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || !R.book) return;
    if (e.clientY < 72 || e.clientY > innerHeight - 84) setBars(true);
  });

  /* ---------- progress ---------- */
  let saveT = 0;
  function scheduleSave() {
    clearTimeout(saveT);
    saveT = setTimeout(saveNow, 500);
  }
  function saveNow() {
    if (!R.book || !R.entry || document.body.dataset.view !== "reader") return;
    const a = anchor();
    const n = R.book.chapters.length;
    R.entry.pos = a;
    R.entry.pct = clamp((R.ch + R.frac) / n, 0, 1);
    R.entry.last = Date.now();
    upsertEntry({ id: R.entry.id, pos: R.entry.pos, pct: R.entry.pct, last: R.entry.last });
  }
  addEventListener("pagehide", saveNow);
  document.addEventListener("visibilitychange", () => document.hidden && saveNow());

  /* ---------- bottom bar progress slider ---------- */
  const prog = makeSlider($("#progress"), {
    min: 0,
    max: 1,
    step: 1,
    value: 0,
    onStart: () => setBars(true),
    onInput: (v) => {
      const i = clamp(Math.floor(v), 0, R.book.chapters.length - 1);
      const { no, name } = TXT.splitTitle(R.book.chapters[i].title);
      prog.bubble.innerHTML = `<span class="label">${esc(no || i + 1)}</span>${esc(name || R.book.chapters[i].title)}`;
    },
    onChange: (v) => {
      const i = clamp(Math.floor(v), 0, R.book.chapters.length - 1);
      if (i !== R.ch) goTo(i, 0, { user: true });
      else prog.set(R.ch + R.frac);
    },
  });

  /* ---------- top tools / bottom bar ---------- */
  const tools = pillLens($("#tools"));
  const bar = pillLens($("#bar"));
  function act(name, btn) {
    switch (name) {
      case "toc":
      case "search":
      case "typo":
        return togglePanel(name);
      case "mark":
        return toggleMark();
      case "full":
        return toggleFull();
      case "prev":
        return goChapter(-1);
      case "next":
        return goChapter(1);
      case "auto":
        return A.on ? autoStop() : autoStart();
      case "tts":
        return T.on ? ttsStop() : ttsStart();
      case "home":
        return (location.hash = "");
    }
  }
  reader.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (b && !b.disabled) act(b.dataset.act, b);
  });
  $("#backBtn").addEventListener("click", () => (location.hash = ""));
  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (html.requestFullscreen) html.requestFullscreen().catch(() => {});
  }
  document.addEventListener("fullscreenchange", () => $("[data-full-icon]").toggleAttribute("data-on", !!document.fullscreenElement));

  /* ---------- panels (toc · typo · island:search · island:tts) ---------- */
  const panels = { toc: $("#toc"), search: island, tts: island, typo: $("#typo") };
  const scrim = $("#scrim");
  let openName = null;
  function togglePanel(name) {
    if (openName === name) closePanel();
    else openPanel(name);
  }
  function openPanel(name) {
    if (!R.book) return;
    closePanel();
    openName = name;
    scrim.dataset.on = name;
    const btn = $(`#tools [data-act="${name}"]`);
    if (btn) {
      btn.setAttribute("aria-expanded", "true");
      tools.rest(btn);
    }
    setBars(true);
    if (name === "search" || name === "tts") {
      clearTimeout(islandNoticeT);
      clearTimeout(A.hideT);
      if (name === "tts") syncIslandTts();
      setIsland(name);
      if (name === "search") setTimeout(() => { q.focus(); q.select(); }, 90);
    } else {
      if (islandState === "auto") setIsland("compact");
      panels[name].setAttribute("data-open", "");
      glassify(panels[name]);
      jellyify(panels[name]);
      if (name === "toc") {
        if (tocDirty) buildToc();
        tocTabs.refresh();
        markTocCurrent(true);
      } else if (name === "typo") {
        syncTypo();
        modeSeg.refresh();
      }
    }
    LG.refreshJellies();
    dispatchEvent(new Event("cursor-reread"));
  }
  function closePanel() {
    if (!openName) return;
    const prev = openName;
    if (panels[prev] && panels[prev].contains(document.activeElement)) document.activeElement.blur();
    if (prev === "search" || prev === "tts") {
      if (prev === "search") q.blur();
      setIsland("compact");
    } else if (panels[prev]) {
      panels[prev].removeAttribute("data-open");
    }
    delete scrim.dataset.on;
    for (const b of $$("#tools [aria-expanded]")) b.removeAttribute("aria-expanded");
    tools.rest(null);
    openName = null;
    dispatchEvent(new Event("cursor-reread"));
  }
  scrim.addEventListener("click", closePanel);

  /* ---------- contents & bookmarks ---------- */
  const tocList = $("#tocList");
  const marksList = $("#marksList");
  let tocItems = [];
  let tocDirty = true;
  function renderBookHead() {
    const b = R.book;
    const words = (b.meta.words || "").replace(/\s*字$/, "").replace(/\s+/g, "") || fmtWan(b.chars);
    const done = /完/.test(b.meta.status || "");
    const hours = Math.max(1, Math.round(b.chars / 500 / 60));
    $("#bookHead").innerHTML =
      coverHTML(R.entry, true) +
      `<div><div class="bh-title">${esc(b.title)}</div><div class="bh-author">${esc(b.author)}</div>
        <div class="stats label"><span>${icon("list-ordered")}${b.chapters.length}</span><span>${icon("file-text")}${esc(words)}</span><span>${icon("clock-3")}${hours}h</span>${
          b.meta.status ? `<span title="${esc(b.meta.status)}">${icon(done ? "circle-check" : "circle-dashed")}</span>` : ""
        }</div></div>` +
      (b.intro.length ? `<div class="intro" id="intro">${b.intro.map((p) => `<p>${esc(p)}</p>`).join("")}</div>` : "");
    const intro = $("#intro");
    if (intro) intro.addEventListener("click", () => intro.toggleAttribute("data-open"));
  }
  function buildToc() {
    tocDirty = false;
    const chs = R.book.chapters;
    const marked = new Set(R.marks.map((m) => m.ch));
    const order = chs.map((_, i) => i);
    if (R.reverse) order.reverse();
    let out = "";
    for (const i of order) {
      const c = chs[i];
      if (c.vol && !R.reverse) out += `<div class="toc-vol label">${esc(c.vol)}</div>`;
      const { no, name } = TXT.splitTitle(c.title);
      out += `<button class="toc-item" data-ch="${i}"><span class="ti-no label">${esc(no || "·")}</span><span class="ti-name">${esc(name || c.title)}</span>${marked.has(i) ? '<span class="ti-mark"></span>' : ""}</button>`;
    }
    tocList.innerHTML = out;
    tocItems = [];
    for (const el of tocList.querySelectorAll(".toc-item")) tocItems[+el.dataset.ch] = el;
    markTocCurrent(false, true);
  }
  let tocCur = -1;
  function markTocCurrent(scroll, all) {
    if (!tocItems.length) return;
    const ch = R.ch;
    if (all || tocCur < 0) {
      for (let i = 0; i < tocItems.length; i++) {
        const el = tocItems[i];
        if (!el) continue;
        el.classList.toggle("read", i < ch);
        if (i === ch) el.setAttribute("aria-current", "true");
        else el.removeAttribute("aria-current");
      }
      tocCur = ch;
    } else if (tocCur !== ch) {
      const lo = Math.min(tocCur, ch);
      const hi = Math.max(tocCur, ch);
      for (let i = lo; i <= hi; i++) {
        const el = tocItems[i];
        if (!el) continue;
        el.classList.toggle("read", i < ch);
        if (i === ch) el.setAttribute("aria-current", "true");
        else el.removeAttribute("aria-current");
      }
      tocCur = ch;
    }
    if (scroll && tocItems[ch]) {
      const el = tocItems[ch];
      tocList.scrollTop = el.offsetTop - tocList.clientHeight / 2 + el.offsetHeight / 2;
    }
  }
  tocList.addEventListener("click", (e) => {
    const b = e.target.closest(".toc-item");
    if (!b) return;
    closePanel();
    goTo(+b.dataset.ch, 0, { user: true });
  });
  $("#locate").addEventListener("click", () => {
    if (lists.dataset.tab !== "list") tabPick("list");
    const el = tocItems[R.ch];
    if (el) tocList.scrollTo({ top: el.offsetTop - tocList.clientHeight / 2 + el.offsetHeight / 2, behavior: reduced ? "auto" : "smooth" });
  });
  $("#reverse").addEventListener("click", () => {
    R.reverse = !R.reverse;
    $("#reverse").setAttribute("aria-pressed", String(R.reverse));
    buildToc();
    tocList.scrollTop = 0;
  });
  const lists = $("#toc .lists");
  const tabPick = (t) => {
    lists.dataset.tab = t;
    tocTabs.set(t);
    $("#locate").style.visibility = $("#reverse").style.visibility = t === "list" ? "" : "hidden";
  };
  const tocTabs = segmented($("#tocTabs"), "tab", tabPick);

  function renderMarks() {
    const list = [...R.marks].sort((a, b) => a.ch - b.ch || a.p - b.p);
    $("#markCount").textContent = list.length ? String(list.length) : "";
    if (!list.length) {
      marksList.innerHTML = `<div class="void">${icon("bookmark")}</div>`;
      return;
    }
    marksList.innerHTML = list
      .map(
        (m) => `<div class="mark-item" data-ch="${m.ch}" data-p="${m.p}" role="button" tabindex="0">
          <div class="mi-body"><div class="mi-text">${esc(m.text)}</div><div class="mi-sub label"><span>#${esc(chNo(m.ch))}</span><span>${fmtDate(m.t)}</span></div></div>
          <button class="mi-del" data-t="${m.t}" aria-label="删除书签">${icon("x")}</button></div>`,
      )
      .join("");
  }
  marksList.addEventListener("click", (e) => {
    const del = e.target.closest(".mi-del");
    if (del) {
      e.stopPropagation();
      R.marks = R.marks.filter((m) => String(m.t) !== del.dataset.t);
      marksChanged();
      return;
    }
    const it = e.target.closest(".mark-item");
    if (!it) return;
    closePanel();
    goTo(+it.dataset.ch, +it.dataset.p, { user: true });
  });
  function marksChanged() {
    Store.saveMarks(R.book.id, R.marks);
    renderMarks();
    if (openName === "toc") buildToc();
    else tocDirty = true;
    applyMarks();
    updateMarkBtn();
  }
  function applyMarks() {
    if (!R.book) return;
    const root = isScroll() ? flow : pagesEl;
    for (const el of root.querySelectorAll("p.marked")) el.classList.remove("marked");
    for (const m of R.marks) {
      const el = paraEl(m.ch, m.p, root);
      if (el) el.classList.add("marked");
    }
  }
  let markBtnState = null;
  function updateMarkBtn(chHint) {
    if (!R.book) return;
    let on = false;
    if (R.marks.length) {
      const chCheck = chHint !== undefined ? chHint : R.ch;
      let hasInCh = false;
      for (let i = 0; i < R.marks.length; i++) {
        if (R.marks[i].ch === chCheck) { hasInCh = true; break; }
      }
      if (hasInCh) {
        const v = visibleRange();
        on = R.marks.some((m) => m.ch === v.ch && m.p >= v.p0 && m.p <= v.p1);
      }
    }
    if (on !== markBtnState) {
      markBtnState = on;
      markBtn.setAttribute("aria-pressed", String(on));
      island.dataset.marked = on ? "on" : "";
    }
  }
  function toggleMark() {
    if (!R.book) return;
    const v = visibleRange();
    const hits = R.marks.filter((m) => m.ch === v.ch && m.p >= v.p0 && m.p <= v.p1);
    const removed = hits.length > 0;
    if (removed) R.marks = R.marks.filter((m) => !hits.includes(m));
    else {
      const p = v.p0;
      const text = R.book.chapters[v.ch].paras[p] || R.book.chapters[v.ch].title;
      R.marks.push({ ch: v.ch, p, text: text.slice(0, 80), t: Date.now() });
    }
    marksChanged();
    playIcon($('#tools [data-act="mark"] .ico'));
    islandNotice("bookmark", removed ? "已移除书签" : "已添加书签");
  }

  /* ---------- search ---------- */
  const q = $("#q");
  const results = $("#results");
  let qTimer = 0, hits = [], focusHit = -1;
  q.addEventListener("input", () => {
    clearTimeout(qTimer);
    qTimer = setTimeout(runSearch, 150);
  });
  $("#qClear").addEventListener("click", () => {
    if (!q.value) return closePanel();
    q.value = "";
    runSearch();
    q.focus();
  });
  let searchGlassT = 0;
  function refreshSearchIslandGlass() {
    if (islandState !== "search") return;
    islandShell.style.height = "";
    clearTimeout(searchGlassT);
    searchGlassT = setTimeout(() => islandState === "search" && syncIslandGlass("search"), 120);
  }
  function runSearch() {
    const term = q.value.trim();
    hits = [];
    focusHit = -1;
    if (!term || !R.book) {
      results.innerHTML = "";
      $("#qCount").textContent = "";
      refreshSearchIslandGlass();
      return;
    }
    const low = term.toLowerCase();
    const caseless = low !== term.toUpperCase();
    let total = 0;
    const chs = R.book.chapters;
    for (let i = 0; i < chs.length; i++) {
      const ps = chs[i].paras;
      for (let j = 0; j < ps.length; j++) {
        const s = caseless ? ps[j].toLowerCase() : ps[j];
        let k = s.indexOf(low);
        while (k >= 0) {
          total++;
          if (hits.length < 300) hits.push({ ch: i, p: j, off: k });
          k = s.indexOf(low, k + low.length);
        }
      }
    }
    $("#qCount").textContent = total ? (total > 999 ? "999+" : String(total)) : "0";
    const L = term.length;
    results.innerHTML =
      hits
        .map((h, idx) => {
          const t = chs[h.ch].paras[h.p];
          const a = Math.max(0, h.off - 24);
          const b = Math.min(t.length, h.off + L + 40);
          const { no, name } = TXT.splitTitle(chs[h.ch].title);
          return `<button class="hit" data-h="${idx}"><span class="label">${esc(no ? "#" + no : "")} ${esc(name || chs[h.ch].title)}</span><span class="hit-text">${a > 0 ? "…" : ""}${esc(t.slice(a, h.off))}<mark>${esc(t.slice(h.off, h.off + L))}</mark>${esc(t.slice(h.off + L, b))}${b < t.length ? "…" : ""}</span></button>`;
        })
        .join("") + (total > hits.length ? `<div class="more">${icon("ellipsis")}</div>` : "");
    refreshSearchIslandGlass();
  }
  results.addEventListener("click", (e) => {
    const b = e.target.closest(".hit");
    if (b) jumpHit(+b.dataset.h);
  });
  function jumpHit(i) {
    const h = hits[i];
    if (!h) return;
    const len = q.value.trim().length;
    closePanel();
    goTo(h.ch, h.p, { user: true, align: "center" });
    if (!isScroll()) {
      R.page = pageOfPara(h.p);
      P.x.snap(R.page * P.step);
      drawPager();
      updatePageNo();
      updateCurrent(true);
    }
    const el = paraEl(h.ch, h.p);
    if (!el) return;
    const t = R.book.chapters[h.ch].paras[h.p];
    el.innerHTML = esc(t.slice(0, h.off)) + '<mark class="flash">' + esc(t.slice(h.off, h.off + len)) + "</mark>" + esc(t.slice(h.off + len));
    setTimeout(() => el.isConnected && (el.textContent = t), 3000);
  }
  q.addEventListener("keydown", (e) => {
    const btns = $$(".hit", results);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!btns.length) return;
      focusHit = clamp(focusHit + (e.key === "ArrowDown" ? 1 : -1), 0, btns.length - 1);
      btns.forEach((b, i) => b.toggleAttribute("data-focus", i === focusHit));
      btns[focusHit].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      jumpHit(Math.max(0, focusHit));
    } else if (e.key === "Escape") closePanel();
  });

  /* ---------- typography card ---------- */
  const typoSliders = {};
  for (const row of $$("#typo .row[data-key]")) {
    const key = row.dataset.key;
    const rg = RANGES[key];
    const val = $(".val", row);
    typoSliders[key] = makeSlider($(".slider", row), {
      ...rg,
      value: S[key],
      onInput: (v) => {
        S[key] = v;
        val.textContent = rg.fmt(v);
        if (key === "rate") return;
        relayout();
      },
      onChange: (v) => {
        S[key] = v;
        saveSettings();
        if (key === "rate" && T.on) ttsRestart();
      },
    });
  }
  function syncTypo() {
    for (const k in typoSliders) {
      typoSliders[k].set(S[k], true);
      $(`#typo .row[data-key="${k}"] .val`).textContent = RANGES[k].fmt(S[k]);
    }
  }
  $("#themes").innerHTML = THEMES.map(
    (t) => `<button data-theme="${t.id}" style="--sw-bg:${t.bg};--sw-fg:${t.fg}" aria-label="${t.name}" aria-pressed="false"></button>`,
  ).join("");
  $("#themes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-theme]");
    if (!b) return;
    const t = THEMES.find((x) => x.id === b.dataset.theme);
    S.theme = t.id;
    S[t.tone] = t.id;
    applyTheme();
    saveSettings();
  });
  $("#fonts").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.font) S.font = b.dataset.font;
    else S.indent = !S.indent;
    relayout();
    saveSettings();
  });
  const modeSeg = segmented($("#modeSeg"), "mode", (m) => setMode(m));
  function setMode(m) {
    if (S.mode === m) return;
    const a = R.book ? anchor() : null;
    ttsStop();
    S.mode = m;
    saveSettings();
    reader.dataset.mode = m;
    modeSeg.set(m);
    if (R.book) {
      renderAt(a.ch, a.p);
      if (m === "page") setBars(true);
      if (A.on) { A.y = scroller.scrollTop; A.pageElapsed = 0; autoSyncUI(); }
      islandNotice(m === "page" ? "book-open" : "scroll-text", m === "page" ? "翻页模式" : "滚动模式");
    }
  }
  $("#resetTypo").addEventListener("click", () => {
    Object.assign(S, { fs: DEFAULTS.fs, lh: DEFAULTS.lh, pg: DEFAULTS.pg, mw: DEFAULTS.mw, font: DEFAULTS.font, indent: DEFAULTS.indent, rate: DEFAULTS.rate });
    syncTypo();
    relayout();
    saveSettings();
    islandNotice("rotate-ccw", "已恢复默认排版");
  });
  $("#themeQuick").addEventListener("click", () => {
    const t = THEMES.find((x) => x.id === S.theme) || THEMES[0];
    S.theme = t.tone === "dark" ? S.light || "paper" : S.dark || "ink";
    applyTheme();
    saveSettings();
  });

  /* ---------- read aloud (Web Speech — lazy voice lookup to avoid cold-start IPC stall) ---------- */
  const T = { on: false, token: 0, voice: null, ch: 0, p: 0, wired: false };
  const synth = window.speechSynthesis;
  function pickVoice() {
    if (!synth) return;
    const vs = synth.getVoices();
    T.voice =
      vs.find((v) => /zh[-_]CN/i.test(v.lang) && /Tingting|婷婷|Yu-shu|Meijia|Xiaoxiao|晓晓/i.test(v.name)) ||
      vs.find((v) => /zh[-_](CN|Hans)/i.test(v.lang)) ||
      vs.find((v) => /^zh/i.test(v.lang)) ||
      null;
  }
  function ensureTTS() {
    if (!synth || T.wired) return;
    T.wired = true;
    pickVoice();
    synth.addEventListener && synth.addEventListener("voiceschanged", pickVoice);
  }
  function syncIslandTts() {
    if (!R.book) return;
    const ch = R.book.chapters[T.ch] || R.book.chapters[R.ch];
    if (!ch) return;
    const { name } = TXT.splitTitle(ch.title);
    islTtsTitle.textContent = name || ch.title;
    const total = ch.paras.length;
    islTtsSub.textContent = T.p < 0 ? ch.title : `${T.p + 1} / ${total}`;
    islRate.textContent = RANGES.rate.fmt(S.rate);
  }
  function ttsUI() {
    const b = $('#bar [data-act="tts"]');
    b.setAttribute("aria-pressed", String(T.on));
    $("[data-tts-icon]").toggleAttribute("data-on", T.on);
    island.dataset.tts = T.on ? "on" : "";
    if (!T.on && openName === "tts") closePanel();
  }
  function ttsStart() {
    if (!synth || !R.book) return islandNotice("headphones", "当前浏览器不支持朗读");
    autoStop();
    ensureTTS();
    T.on = true;
    ttsUI();
    const a = anchor();
    speak(a.ch, a.p === 0 ? -1 : a.p);
    syncIslandTts();
    islandNotice("headphones", "开始朗读");
  }
  function ttsRestart() {
    if (!T.on) return;
    synth.cancel();
    speak(T.ch, T.p);
  }
  function ttsStop() {
    if (!T.on) return;
    T.on = false;
    T.token++;
    synth && synth.cancel();
    for (const el of $$(".chap p.speaking")) el.classList.remove("speaking");
    ttsUI();
  }
  function speak(ch, p) {
    const token = ++T.token;
    const chs = R.book.chapters;
    if (ch >= chs.length) return ttsStop();
    if (p >= chs[ch].paras.length) return speak(ch + 1, -1);
    T.ch = ch;
    T.p = p;
    syncIslandTts();
    follow(ch, p);
    const text = p < 0 ? chs[ch].title : chs[ch].paras[p];
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "zh-CN";
    if (T.voice) u.voice = T.voice;
    u.rate = S.rate;
    u.onend = () => token === T.token && T.on && speak(ch, p + 1);
    u.onerror = (e) => {
      if (token !== T.token) return;
      if (e.error === "interrupted" || e.error === "canceled") return;
      ttsStop();
    };
    synth.speak(u);
  }
  function follow(ch, p) {
    for (const el of $$(".chap p.speaking")) el.classList.remove("speaking");
    if (isScroll()) {
      if (!sectionOf(ch)) renderScroll(ch, Math.max(0, p));
      const el = paraEl(ch, p, flow);
      if (!el) return;
      if (p >= 0) el.classList.add("speaking");
      const r = el.getBoundingClientRect();
      const h = scroller.clientHeight;
      if (r.top < TOP_GAP || r.bottom > h - 120) scroller.scrollTo({ top: scroller.scrollTop + r.top - h * 0.3, behavior: reduced ? "auto" : "smooth" });
    } else {
      if (R.ch !== ch) renderPaged(ch, 0, { from: -P.step * 0.55 });
      const el = paraEl(ch, p, pagesEl);
      if (!el) return;
      if (p >= 0) el.classList.add("speaking");
      const pg = p < 0 ? 0 : pageOfPara(p);
      if (pg !== R.page) {
        R.page = pg;
        P.x.target = pg * P.step;
        kickPager();
        updatePageNo();
      }
      updateCurrent();
      scheduleSave();
    }
  }

  /* ---------- routing (with the portfolio's tile curtain) ---------- */
  let lastPt = null;
  addEventListener("pointerdown", (e) => (lastPt = { x: e.clientX, y: e.clientY }), true);
  let curtainBusy = Promise.resolve();
  function curtain(swap) {
    const run = async () => {
      if (reduced) return swap();
      const el = $("#curtain");
      const vw = innerWidth, vh = innerHeight;
      const { x, y } = lastPt || { x: vw / 2, y: vh / 2 };
      const cols = Math.max(6, Math.min(14, Math.round(vw / 110)));
      const size = vw / cols;
      const rows = Math.ceil(vh / size);
      const far = Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y));
      let out = "";
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const cx = (c + 0.5) * size, cy = (r + 0.5) * size;
          const jitter = Math.abs((Math.sin((c + 1) * 12.9898 + (r + 1) * 78.233) * 43758.5453) % 1) * 0.08;
          out += `<span class="route-tile" style="--d:${Math.min(1, Math.hypot(cx - x, cy - y) / far + jitter).toFixed(3)}"></span>`;
        }
      el.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
      el.innerHTML = out;
      dispatchEvent(new Event("route-curtain"));
      el.dataset.state = "armed";
      await frames(2);
      el.dataset.state = "in";
      await wait(660);
      await swap();
      dispatchEvent(new Event("cursor-reread"));
      await frames(2);
      el.dataset.state = "out";
      await wait(780);
      delete el.dataset.state;
      el.innerHTML = "";
      lastPt = null;
    };
    curtainBusy = curtainBusy.then(run, run);
    return curtainBusy;
  }
  async function route(first) {
    const m = location.hash.match(/^#\/read\/([^/?#]+)/);
    const go = async () => {
      if (m) await openBook(decodeURIComponent(m[1]));
      else showLibrary();
    };
    if (first) await go();
    else await curtain(go);
  }
  addEventListener("hashchange", () => route(false));

  async function openBook(id) {
    const entry = Store.shelf().find((e) => e.id === id);
    const book = entry && (await Store.getBook(id));
    if (!book) {
      history.replaceState(null, "", location.pathname + location.search);
      return showLibrary();
    }
    if (R.book) saveNow();
    autoStop();
    ttsStop();
    closePanel();
    R.book = book;
    R.entry = entry;
    R.marks = Store.marks(id);
    R.reverse = false;
    markBtnState = null;
    tocCur = -1;
    R.shownCh = -1;
    document.body.dataset.view = "reader";
    reader.dataset.mode = S.mode;
    modeSeg.set(S.mode);
    document.title = book.title;
    prog.config({ max: book.chapters.length });
    renderBookHead();
    tocDirty = true;
    tocItems = [];
    tocList.innerHTML = "";
    renderMarks();
    tabPick("list");
    const pos = entry.pos || { ch: 0, p: 0 };
    clearTimeout(islandNoticeT);
    setIsland("compact", { instant: true });
    R.barsShown = null;
    setBars(true);
    renderAt(pos.ch, pos.p);
    upsertEntry({ id, last: Date.now() });
    glassify($("#rdTop"));
    glassify(island);
    glassify($("#rdBottom"));
    jellyify($("#rdTop"));
    jellyify(island);
    jellyify($("#rdBottom"));
    LG.refreshJellies();
  }
  function showLibrary() {
    if (R.book) saveNow();
    autoStop();
    ttsStop();
    closePanel();
    R.book = null;
    document.body.dataset.view = "library";
    document.title = "Reader";
    renderShelf();
    glassify($("#library"));
    jellyify($("#library"));
    LG.refreshJellies();
    scrollTo(0, 0);
  }

  /* ---------- keyboard ---------- */
  addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, textarea")) return;
    if ((e.metaKey || e.ctrlKey) && (e.key === "f" || e.key === "F") && R.book) {
      e.preventDefault();
      return openPanel("search");
    }
    if ((e.metaKey || e.ctrlKey) && (e.key === "o" || e.key === "O")) {
      e.preventDefault();
      return pickFiles();
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!R.book) return;
    const paged = !isScroll();
    switch (e.key) {
      case "Escape":
        if (openName) closePanel();
        else if (islandState === "auto") setIsland("compact");
        else if (A.on) autoStop();
        else location.hash = "";
        break;
      case "ArrowRight":
        e.preventDefault();
        paged ? turn(1) : goChapter(1);
        break;
      case "ArrowLeft":
        e.preventDefault();
        paged ? turn(-1) : goChapter(-1);
        break;
      case "PageDown":
      case "ArrowDown":
        if (paged) { e.preventDefault(); turn(1); }
        break;
      case "PageUp":
      case "ArrowUp":
        if (paged) { e.preventDefault(); turn(-1); }
        break;
      case " ":
        if (paged) { e.preventDefault(); turn(e.shiftKey ? -1 : 1); }
        break;
      case "[":
        goChapter(-1);
        break;
      case "]":
        goChapter(1);
        break;
      case "t":
        togglePanel("toc");
        break;
      case "/":
      case "s":
        e.preventDefault();
        togglePanel("search");
        break;
      case "a":
        togglePanel("typo");
        break;
      case "b":
        toggleMark();
        break;
      case "f":
        toggleFull();
        break;
      case "m":
        setMode(paged ? "scroll" : "page");
        break;
      case "p":
        T.on ? ttsStop() : ttsStart();
        break;
      case "g":
        A.on ? autoStop() : autoStart();
        break;
      case "-":
      case "_":
        if (A.on) autoBump(-1);
        break;
      case "=":
      case "+":
        if (A.on) autoBump(1);
        break;
    }
  });

  /* ---------- icons replay their motion when their control is reached or used ---------- */
  const playIn = (b) => b && $$(".ico", b).forEach(playIcon);
  document.addEventListener("pointerover", (e) => {
    const b = e.target.closest("button, .lib-mark, [data-play]");
    if (!b || (e.relatedTarget && b.contains(e.relatedTarget))) return;
    if (b.closest(".toc-item, .hit, .mark-item, .themes, .fonts [data-font]")) return;
    playIn(b);
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".tb, .gbtn, .seg button");
    if (b && !b.closest(".book")) playIn(b);
  });

  /* ---------- resize ---------- */
  let rzT = 0;
  addEventListener("resize", () => {
    clearTimeout(rzT);
    rzT = setTimeout(() => {
      if (R.book) relayout();
      tocTabs.refresh();
      modeSeg.refresh();
    }, 160);
  });

  /* ---------- grain tile (8-bit indexed grayscale BMP via blob URL — zero canvas/PNG stall) ---------- */
  (function grain() {
    const size = 180;
    const header = 54;
    const palette = 256 * 4;
    const offset = header + palette;
    const buf = new Uint8Array(offset + size * size);
    const dv = new DataView(buf.buffer);
    buf[0] = 0x42; // 'B'
    buf[1] = 0x4d; // 'M'
    dv.setUint32(2, buf.length, true);
    dv.setUint32(10, offset, true);
    dv.setUint32(14, 40, true);
    dv.setInt32(18, size, true);
    dv.setInt32(22, -size, true);
    dv.setUint16(26, 1, true);
    dv.setUint16(28, 8, true);
    dv.setUint32(46, 256, true);
    for (let i = 0; i < 256; i++) {
      const p = header + i * 4;
      buf[p] = buf[p + 1] = buf[p + 2] = i;
    }
    let s = (Date.now() ^ 0x9e3779b9) >>> 0 || 1;
    for (let i = offset; i < buf.length; i++) {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      buf[i] = s & 255;
    }
    let b64;
    if (typeof buf.toBase64 === "function") b64 = buf.toBase64();
    else {
      let str = "";
      for (let i = 0; i < buf.length; i += 8192) str += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
      b64 = btoa(str);
    }
    $(".grain").style.backgroundImage = `url(data:image/bmp;base64,${b64})`;
  })();

  /* ---------- boot ---------- */
  for (const el of $$("[data-i]")) el.insertAdjacentHTML("beforeend", icon(el.dataset.i));
  applyTheme();
  applyType();
  syncTypo();
  modeSeg.set(S.mode);
  tocTabs.set("list");
  route(true);

  // a tiny hook for debugging in the console
  window.__reader = { R, S, importFiles, goTo, setMode, openPanel };
})();
