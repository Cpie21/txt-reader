/* Cursor, ported from the portfolio (src/components/Cursor.tsx).
   A particle dot wearing a small liquid-glass tile that springs behind it and bends what it passes
   over. The tile reshapes by context (nearest [data-cursor], else link / text) and says what a click
   will do with an icon, not words. Close to a [data-goo] control the drop melts into it — one
   smooth-union SDF outline (融球), traced with d3-contour, one glass body, one edge.
   Only on devices with a fine, hovering pointer. */
(function () {
  "use strict";
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  const SHAPES = {
    default: { w: 26, h: 26, r: 8 },
    link: { w: 46, h: 46, r: 14 },
    view: { w: 76, h: 44, r: 22 },
    drag: { w: 70, h: 40, r: 20 },
    prev: { w: 52, h: 52, r: 26 },
    next: { w: 52, h: 52, r: 26 },
    text: { w: 2, h: 24, r: 1 },
    hidden: { w: 26, h: 26, r: 8 },
  };
  const GLASS_MODES = new Set(["default", "link", "view", "drag", "prev", "next"]);
  const LENS = { bezel: 30, scale: 26 };
  const SHAPE_RESPONSE = 0.48;
  const SHAPE_DAMPING = 0.92;
  const SHAPE_K = ((2 * Math.PI) / SHAPE_RESPONSE) ** 2;
  const SHAPE_C = (4 * Math.PI * SHAPE_DAMPING) / SHAPE_RESPONSE;
  const BLEND = 14;
  const STEP = 2;

  const sdBox = (x, y, b) => {
    const qx = Math.abs(x - b.cx) - b.hw + b.r;
    const qy = Math.abs(y - b.cy) - b.hh + b.r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - b.r;
  };
  const smin = (a, b, k) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  };
  const roundRect = (b, ox, oy) => {
    const x0 = b.cx - b.hw - ox, y0 = b.cy - b.hh - oy, x1 = b.cx + b.hw - ox, y1 = b.cy + b.hh - oy, r = b.r;
    const f = (n) => n.toFixed(1);
    return `M${f(x0 + r)} ${f(y0)}H${f(x1 - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(y0 + r)}V${f(y1 - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x1 - r)} ${f(y1)}H${f(x0 + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x0)} ${f(y1 - r)}V${f(y0 + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x0 + r)} ${f(y0)}Z`;
  };

  function init() {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const glass = LG.liquidSupported();
    const layer = document.createElement("div");
    layer.className = "cursor-layer";
    layer.setAttribute("aria-hidden", "true");
    layer.innerHTML = `
      <div class="cursor-tile" data-mode="hidden">
        <span class="cursor-icon ci-view">${icon("book-open")}${icon("chevron-right", "ci-arrow")}</span>
        <span class="cursor-icon ci-drag">${icon("chevrons-left-right")}</span>
        <span class="cursor-icon ci-prev">${icon("chevron-left")}</span>
        <span class="cursor-icon ci-next">${icon("chevron-right")}</span>
      </div>
      <div class="cursor-union"></div>
      <svg class="cursor-union-edge" width="0" height="0">
        <defs><linearGradient id="union-lit" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
          <stop offset="0" stop-color="#fff" stop-opacity="0.62"/><stop offset="0.28" stop-color="#fff" stop-opacity="0.12"/>
          <stop offset="0.72" stop-color="#fff" stop-opacity="0.06"/><stop offset="1" stop-color="#fff" stop-opacity="0.36"/>
        </linearGradient></defs>
        <path fill="none" stroke="rgba(0,0,0,0.34)" stroke-width="1.5"/>
        <path fill="none" stroke="url(#union-lit)" stroke-width="1"/>
      </svg>
      <div class="cursor-dot" data-mode="hidden"></div>`;
    document.body.appendChild(layer);
    const tile = layer.querySelector(".cursor-tile");
    const dot = layer.querySelector(".cursor-dot");
    const body = layer.querySelector(".cursor-union");
    const edge = layer.querySelector(".cursor-union-edge");
    const [darkPath, litPath] = edge.querySelectorAll("path");
    const litGrad = edge.querySelector("linearGradient");
    const root = document.documentElement;
    root.dataset.cursor = "on";

    const target = { x: -100, y: -100 };
    const pos = { x: -100, y: -100 };
    const vel = { x: 0, y: 0 };
    const shape = { ...SHAPES.default };
    const sv = { w: 0, h: 0, r: 0 };
    let goal = SHAPES.default;
    let mode = "hidden";
    let raf = 0;
    let lastT = 0;

    // Lazy, on-demand lens maps: zero work at boot; each shape and transition pair is created on first use
    const lenses = [];
    const lensKeySet = new Set();
    const pairBuilt = new Set();
    let lensId = "";
    const lensFor = (s) => {
      if (!glass) return;
      const w = Math.max(2, Math.round(s.w / 2) * 2);
      const h = Math.max(2, Math.round(s.h / 2) * 2);
      const r = Math.round(Math.min(s.r, w / 2, h / 2));
      const key = `${w}x${h}r${r}`;
      if (lensKeySet.has(key)) return;
      lensKeySet.add(key);
      const bezel = Math.min(LENS.bezel, Math.floor(Math.min(w, h) / 2) - 1);
      lenses.push({ w, h, r, id: LG.ensureFilter(w, h, r, bezel, LENS.scale) });
    };
    const ensureTransition = (fromMode, toMode) => {
      if (!glass || !GLASS_MODES.has(toMode)) return;
      const toKey = toMode === "next" ? "prev" : toMode;
      lensFor(SHAPES[toKey]);
      if (!GLASS_MODES.has(fromMode)) return;
      const fromKey = fromMode === "next" ? "prev" : fromMode;
      if (fromKey === toKey) return;
      const pk = fromKey < toKey ? `${fromKey}|${toKey}` : `${toKey}|${fromKey}`;
      if (pairBuilt.has(pk)) return;
      pairBuilt.add(pk);
      const a = SHAPES[fromKey], b = SHAPES[toKey];
      for (const t of [0.25, 0.5, 0.75]) {
        lensFor({ w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t, r: a.r + (b.r - a.r) * t });
      }
    };
    const wearLens = () => {
      if (!glass) return;
      if (shape.w < 10 || shape.h < 10) {
        if (lensId) tile.style.backdropFilter = "";
        lensId = "";
        return;
      }
      if (!lenses.length) lensFor(SHAPES.default);
      let best = lenses[0], bd = Infinity;
      for (let i = 0; i < lenses.length; i++) {
        const l = lenses[i];
        const d = Math.abs(l.w - shape.w) + Math.abs(l.h - shape.h) + Math.abs(l.r - shape.r) * 0.5;
        if (d < bd) { bd = d; best = l; }
      }
      if (best && best.id !== lensId) {
        lensId = best.id;
        tile.style.backdropFilter = `url(#${lensId}) blur(0.5px) saturate(165%) brightness(1.06)`;
      }
    };

    const setMode = (next) => {
      if (next === mode) return;
      const prev = mode;
      mode = next;
      goal = SHAPES[next];
      ensureTransition(prev, next);
      tile.dataset.mode = next;
      dot.dataset.mode = next;
      kick();
    };
    const resolve = (el) => {
      if (!el) return setMode("default");
      if (document.querySelector("[data-dragging='true']")) return setMode("hidden");
      // over a goo host the cursor stays a plain drop, so it can melt into the control — unless a
      // [data-cursor] inside that host asks for its own shape
      const h = el.closest("[data-cursor]:not(html)");
      const gh = el.closest("[data-goo-host]");
      if (h && h.dataset.cursor in SHAPES && (!gh || gh.contains(h))) return setMode(h.dataset.cursor);
      if (gh) return setMode("default");
      if (el.closest("a, button, [role='button'], label, summary, select")) return setMode("link");
      if (el.closest("input[type='search'], input[type='text'], textarea, [contenteditable='true']")) return setMode("text");
      setMode("default");
    };

    // 融球
    let merged = null;
    let kNow = 0;
    let lastGoo = 0;
    let lastGooSig = "";
    let gridBuf = new Float64Array(0);
    const radiusCache = new WeakMap();

    const unmerge = () => {
      kNow = 0;
      lastGooSig = "";
      if (!merged) return;
      merged.removeAttribute("data-merged");
      merged.style.removeProperty("--k");
      merged = null;
      goal = SHAPES[mode];
      tile.removeAttribute("data-merged");
      tile.style.opacity = "";
      body.style.opacity = "0";
      edge.style.opacity = "0";
      body.style.background = "";
      body.style.backdropFilter = "";
    };
    const field = window.d3 && d3.contours ? d3.contours().thresholds([0]) : null;
    let covered = false, uncover = 0;
    addEventListener("route-curtain", () => {
      covered = true;
      clearTimeout(uncover);
      uncover = setTimeout(() => (covered = false), 1400);
      if (!merged) return;
      const k = parseFloat(body.style.opacity) || 0;
      const fade = { duration: 380, easing: "cubic-bezier(0.3, 0.7, 0.2, 1)" };
      body.animate([{ opacity: k }, { opacity: 0 }], fade);
      edge.animate([{ opacity: k }, { opacity: 0 }], fade);
      tile.animate([{ opacity: 1 - k }, { opacity: 1 }], fade);
      unmerge();
      kick();
    });

    const boxFromRect = (el, r) => {
      let rad = radiusCache.get(el);
      if (rad === undefined) {
        rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
        radiusCache.set(el, rad);
      }
      const hw = r.width * 0.5;
      const hh = r.height * 0.5;
      return { cx: r.left + hw, cy: r.top + hh, hw, hh, r: Math.min(rad, hw, hh) };
    };

    /* Phase 1 (DOM READS ONLY — called before any style writes in loop to avoid forced layout) */
    const gooRead = (me) => {
      if (!field || reduced || covered || mode === "hidden" || mode === "text" || mode === "drag") return null;
      const maxReach = BLEND + Math.max(me.hw, me.hh) + 4;
      const minHalf = Math.min(me.hw, me.hh);
      let best = null;
      const candidates = document.querySelectorAll("[data-goo]");
      for (let i = 0; i < candidates.length; i++) {
        const el = candidates[i];
        if (el.hasAttribute("data-active")) continue;
        if (el.style.opacity && parseFloat(el.style.opacity) < 0.5) continue;
        if (el.closest("[data-hidden]")) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
        // Fast AABB reject before expensive checkVisibility / getComputedStyle
        if (me.cx < r.left - maxReach || me.cx > r.right + maxReach || me.cy < r.top - maxReach || me.cy > r.bottom + maxReach) continue;
        if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        const b = boxFromRect(el, r);
        const gap = sdBox(me.cx, me.cy, b) - minHalf;
        if (gap < BLEND && (!best || gap < best.gap)) best = { el, b, gap };
      }
      if (!best && merged && kNow >= 0.01 && merged.hasAttribute("data-goo") && !merged.hasAttribute("data-active") && merged.isConnected) {
        const r = merged.getBoundingClientRect();
        if (r.width) {
          const b = boxFromRect(merged, r);
          const gap = sdBox(me.cx, me.cy, b) - minHalf;
          if (gap <= 160) best = { el: merged, b, gap };
        }
      }
      if (best && merged !== best.el) {
        // Read computed style now during read phase before writes begin
        const cs = getComputedStyle(best.el);
        const isThumb = best.el.classList.contains("thumb");
        best.bg = best.el.classList.contains("liquid") && !isThumb
          ? `linear-gradient(180deg, rgba(255,255,255,0.1), rgba(255,255,255,0.06)), ${cs.backgroundColor}`
          : cs.backgroundColor;
        const bf = cs.backdropFilter.replace(/url\([^)]*\)\s*/g, "").trim();
        best.bf = !isThumb && bf && bf !== "none" ? bf : "none";
        best.useScale = !!best.el.style.transform || cs.transform !== "none";
      }
      return best;
    };

    /* Phase 2 (DOM WRITES ONLY) — returns true if goo animation is still settling */
    const gooWrite = (me, best, now) => {
      const dt = lastGoo ? Math.min(64, now - lastGoo) : 16;
      lastGoo = now;
      if (!best) {
        unmerge();
        return false;
      }
      if (merged !== best.el) {
        unmerge();
        merged = best.el;
        merged.setAttribute("data-merged", "");
        tile.setAttribute("data-merged", "");
        body.style.background = best.bg;
        body.style.backdropFilter = best.bf;
        const dx = pos.x - best.b.cx, dy = pos.y - best.b.cy;
        const side = Math.abs(dx) / best.b.hw > Math.abs(dy) / best.b.hh;
        const sq = side ? [1.015, 0.993] : [0.995, 1.02];
        const prop = best.useScale ? "scale" : "transform";
        const at = (x, y) => (prop === "scale" ? `${x} ${y}` : `scale(${x}, ${y})`);
        merged.animate([{ [prop]: at(1, 1) }, { [prop]: at(sq[0], sq[1]), offset: 0.4 }, { [prop]: at(1, 1) }], {
          duration: 520,
          easing: "cubic-bezier(0.25, 0.8, 0.3, 1)",
        });
      }
      if (mode === "default" && best.el.hasAttribute("data-goo-match")) {
        const d = Math.min(best.b.hw, best.b.hh) * 2;
        if (goal.w !== d) goal = { w: d, h: d, r: d / 2 };
      }
      const u = Math.min(1, Math.max(0, (BLEND - best.gap) / (BLEND * 0.85)));
      const kTarget = u * u * (3 - 2 * u);
      const kDiff = kTarget - kNow;
      if (Math.abs(kDiff) < 0.002) kNow = kTarget;
      else kNow += kDiff * (1 - Math.exp(-dt / 70));
      const k = kNow;
      const t = best.b;

      // Skip expensive SDF contour & SVG path rebuild if geometry and blend factor are unchanged
      const sig = `${me.cx.toFixed(1)},${me.cy.toFixed(1)},${me.hw.toFixed(1)},${me.hh.toFixed(1)},${me.r.toFixed(1)}|${t.cx.toFixed(1)},${t.cy.toFixed(1)},${t.hw.toFixed(1)},${t.hh.toFixed(1)}|${k.toFixed(3)}`;
      if (sig !== lastGooSig) {
        lastGooSig = sig;
        const kStr = k.toFixed(3);
        merged.style.setProperty("--k", kStr);
        tile.style.opacity = (1 - k).toFixed(3);
        const x0 = Math.floor(Math.min(me.cx - me.hw, t.cx - t.hw) - BLEND - 2);
        const y0 = Math.floor(Math.min(me.cy - me.hh, t.cy - t.hh) - BLEND - 2);
        const x1 = Math.ceil(Math.max(me.cx + me.hw, t.cx + t.hw) + BLEND + 2);
        const y1 = Math.ceil(Math.max(me.cy + me.hh, t.cy + t.hh) + BLEND + 2);
        const nx = Math.ceil((x1 - x0) / STEP) + 1;
        const ny = Math.ceil((y1 - y0) / STEP) + 1;
        const need = nx * ny;
        if (gridBuf.length < need) gridBuf = new Float64Array(need);
        const values = gridBuf.length === need ? gridBuf : gridBuf.subarray(0, need);
        for (let j = 0; j < ny; j++) {
          const y = y0 + j * STEP;
          const row = j * nx;
          for (let i = 0; i < nx; i++) {
            const x = x0 + i * STEP;
            values[row + i] = -smin(sdBox(x, y, me), sdBox(x, y, t), BLEND);
          }
        }
        const [geo] = field.size([nx, ny])(values);
        let d = "";
        const polys = geo.coordinates;
        for (let p = 0; p < polys.length; p++) {
          const poly = polys[p];
          for (let r = 0; r < poly.length; r++) {
            const ring = poly[r];
            for (let q = 0; q < ring.length; q++) {
              const pt = ring[q];
              d += (q === 0 ? "M" : "L") + ((pt[0] - 0.5) * STEP).toFixed(1) + " " + ((pt[1] - 0.5) * STEP).toFixed(1);
            }
            d += "Z";
          }
        }
        const w = (nx - 1) * STEP, h = (ny - 1) * STEP;
        body.style.translate = `${x0}px ${y0}px`;
        body.style.width = `${w}px`;
        body.style.height = `${h}px`;
        body.style.clipPath = `path(evenodd, "${d}${roundRect(t, x0, y0)}")`;
        body.style.opacity = kStr;
        edge.style.translate = `${x0}px ${y0}px`;
        edge.setAttribute("width", w);
        edge.setAttribute("height", h);
        edge.setAttribute("viewBox", `0 0 ${w} ${h}`);
        litGrad.setAttribute("y1", String(t.cy - t.hh - y0));
        litGrad.setAttribute("y2", String(t.cy + t.hh - y0));
        darkPath.setAttribute("d", d);
        litPath.setAttribute("d", d);
        edge.style.opacity = kStr;
      }
      return Math.abs(kTarget - kNow) >= 0.002;
    };

    let lastWStr = "";
    let lastHStr = "";
    let lastRStr = "";
    let lastTransform = "";

    const loop = () => {
      // 1. Pure JS physics step
      const k = reduced ? 1 : 0.2;
      const damp = reduced ? 0 : 0.7;
      vel.x = (vel.x + (target.x - pos.x) * k) * damp;
      vel.y = (vel.y + (target.y - pos.y) * k) * damp;
      pos.x = reduced ? target.x : pos.x + vel.x;
      pos.y = reduced ? target.y : pos.y + vel.y;
      const now = performance.now();
      const dt = lastT ? Math.min(0.064, (now - lastT) / 1000) : 1 / 60;
      lastT = now;
      if (reduced) {
        Object.assign(shape, goal);
        sv.w = sv.h = sv.r = 0;
      } else
        for (let left = dt; left > 0; left -= 1 / 240) {
          const step = Math.min(left, 1 / 240);
          for (const key of ["w", "h", "r"]) {
            sv[key] += (-SHAPE_K * (shape[key] - goal[key]) - SHAPE_C * sv[key]) * step;
            shape[key] += sv[key] * step;
          }
        }
      shape.w = Math.max(1, shape.w);
      shape.h = Math.max(1, shape.h);
      shape.r = Math.max(0, shape.r);

      const me = { cx: pos.x, cy: pos.y, hw: shape.w * 0.5, hh: shape.h * 0.5, r: Math.min(shape.r, shape.w * 0.5, shape.h * 0.5) };

      // 2. DOM reads BEFORE any style writes
      const gooBest = gooRead(me);

      // 3. Batched DOM writes (only write dimensions when changed to avoid unnecessary layout)
      tile.style.translate = `${pos.x}px ${pos.y}px`;
      dot.style.translate = `${target.x}px ${target.y}px`;
      const wStr = `${shape.w.toFixed(2)}px`;
      const hStr = `${shape.h.toFixed(2)}px`;
      const rStr = `${me.r.toFixed(2)}px`;
      if (wStr !== lastWStr) { lastWStr = wStr; tile.style.width = wStr; }
      if (hStr !== lastHStr) { lastHStr = hStr; tile.style.height = hStr; }
      if (rStr !== lastRStr) { lastRStr = rStr; tile.style.borderRadius = rStr; }
      wearLens();
      const gooBusy = gooWrite(me, gooBest, now);
      const speed = Math.hypot(vel.x, vel.y);
      const s = reduced || mode === "text" ? 0 : Math.min(speed / 38, 0.38);
      const a = Math.atan2(vel.y, vel.x);
      const tf = s > 0.0005
        ? `translate(-50%, -50%) rotate(${a.toFixed(4)}rad) scale(${(1 + s).toFixed(4)}, ${(1 - s * 0.55).toFixed(4)}) rotate(${(-a).toFixed(4)}rad)`
        : "translate(-50%, -50%)";
      if (tf !== lastTransform) { lastTransform = tf; tile.style.transform = tf; }

      const settled =
        Math.abs(goal.w - shape.w) + Math.abs(goal.h - shape.h) + Math.abs(goal.r - shape.r) < 0.05 &&
        Math.abs(sv.w) + Math.abs(sv.h) + Math.abs(sv.r) < 1;
      const still = Math.abs(target.x - pos.x) + Math.abs(target.y - pos.y) < 0.1 && speed < 0.05;
      raf = still && settled && !gooBusy ? 0 : requestAnimationFrame(loop);
      if (!raf) {
        lastT = 0;
        lastGoo = 0;
      }
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };

    let pointerInside = false;
    addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType !== "mouse") return;
        pointerInside = true;
        target.x = e.clientX;
        target.y = e.clientY;
        if (mode === "hidden") {
          pos.x = target.x;
          pos.y = target.y;
        }
        resolve(e.target);
        kick();
      },
      { passive: true },
    );
    addEventListener("pointerdown", (e) => {
      root.setAttribute("data-cursor-press", "");
      if (e.target && e.target.closest && e.target.closest(".slider")) {
        setMode("hidden");
        unmerge();
      }
    });
    addEventListener("pointerup", () => {
      root.removeAttribute("data-cursor-press");
      if (pointerInside && mode === "hidden") requestAnimationFrame(() => { reread(); kick(); });
    });
    root.addEventListener("pointerleave", () => {
      pointerInside = false;
      setMode("hidden");
    });
    const reread = () => {
      if (!pointerInside) return;
      resolve(document.elementFromPoint(target.x, target.y));
      if (merged) kick();
    };
    let scrollRaf = 0;
    document.addEventListener(
      "scroll",
      () => {
        if (!pointerInside || scrollRaf) return;
        scrollRaf = requestAnimationFrame(() => {
          scrollRaf = 0;
          reread();
        });
      },
      { passive: true, capture: true },
    );
    // panels open and close under a still pointer
    addEventListener("cursor-reread", () => requestAnimationFrame(() => { reread(); kick(); }));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
