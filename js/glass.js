/* Liquid glass, ported from the portfolio (src/lib/liquidGlass.ts · useJelly.ts · spring.ts).
   window.LG = { Spring, liquidSupported, ensureFilter, liquid, liquidBatch, jelly, refreshJellies } */
(function () {
  "use strict";

  /* ---------- Spring (SwiftUI response / dampingFraction, time-based, retargetable) ---------- */
  class Spring {
    constructor(x, { response = 0.5, damping = 0.85 } = {}) {
      this.x = x;
      this.v = 0;
      this.target = x;
      this.tune(response, damping);
    }
    tune(response, damping) {
      this.k = Math.pow((2 * Math.PI) / response, 2);
      this.c = (4 * Math.PI * damping) / response;
    }
    step(dt) {
      let t = Math.min(dt, 0.064);
      while (t > 0) {
        const h = Math.min(t, 1 / 240);
        const a = -this.k * (this.x - this.target) - this.c * this.v;
        this.v += a * h;
        this.x += this.v * h;
        t -= h;
      }
    }
    settled(eps = 0.05) {
      return Math.abs(this.x - this.target) < eps && Math.abs(this.v) < eps * 4;
    }
    snap(x = this.target) {
      this.x = this.target = x;
      this.v = 0;
    }
  }

  /* ---------- Liquid glass: the backdrop bent by a lens-shaped rim ----------
     A displacement map is drawn from the element's rounded-rect SDF (flat middle, curved bezel whose
     slope pushes samples inward → the rim magnifies like a convex lens) and fed to an SVG
     feDisplacementMap referenced from backdrop-filter. R and B are split at the rim for dispersion.
     Only Chromium honours backdrop-filter: url(); elsewhere the frosted .liquid fallback stays. */
  const NS = "http://www.w3.org/2000/svg";
  const CHROMA = 0.14;
  const made = new Set();
  let host = null;

  function liquidSupported() {
    const ua = navigator.userAgent;
    return /Chrome\/|Chromium\/|Edg\//.test(ua) && !/Firefox\//.test(ua);
  }

  function bytesToBmpDataUrl(buf) {
    if (typeof buf.toBase64 === "function") return "data:image/bmp;base64," + buf.toBase64();
    let s = "";
    for (let i = 0; i < buf.length; i += 8192) {
      s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
    }
    return "data:image/bmp;base64," + btoa(s);
  }

  /* Build a 24-bit top-down BMP directly in memory using 4-way symmetry and bezel-only iteration.
     Neutral displacement is RGB(128,128,128), so a single memset fills the entire flat interior,
     avoiding canvas creation, putImageData, PNG deflate compression, and BlobRegistry IPC. */
  function displacementMap(w, h, r, bezel, power = 2.2) {
    const stride = (w * 3 + 3) & ~3;
    const size = 54 + stride * h;
    const buf = new Uint8Array(size);
    const dv = new DataView(buf.buffer);
    buf[0] = 0x42; // 'B'
    buf[1] = 0x4d; // 'M'
    dv.setUint32(2, size, true);
    dv.setUint32(10, 54, true);
    dv.setUint32(14, 40, true);
    dv.setInt32(18, w, true);
    dv.setInt32(22, -h, true); // top-down
    dv.setUint16(26, 1, true);
    dv.setUint16(28, 24, true);
    buf.fill(128, 54);

    if (bezel <= 0) return bytesToBmpDataUrl(buf);

    const bx = w * 0.5;
    const by = h * 0.5;
    const hw = Math.ceil(bx);
    const hh = Math.ceil(by);
    const bMax = Math.ceil(bezel);
    const rMax = Math.ceil(r);
    const band = Math.max(bMax, rMax);
    const cornerX = Math.min(hw, band);
    const cornerY = Math.min(hh, band);

    // 1. Corner + bezel overlap region (top-left quadrant, mirrored to all 4 quadrants)
    for (let y = 0; y < cornerY; y++) {
      const py = y + 0.5 - by;
      const qy = Math.abs(py) - by + r;
      const sy = py < 0 ? -1 : py > 0 ? 1 : 0;
      const rowT = 54 + y * stride;
      const rowB = 54 + (h - 1 - y) * stride;
      const yInBezel = y < bMax;
      const xLim = yInBezel ? cornerX : Math.min(hw, rMax);
      for (let x = 0; x < xLim; x++) {
        if (!yInBezel && x >= bMax && x >= rMax) continue;
        const px = x + 0.5 - bx;
        const qx = Math.abs(px) - bx + r;
        const sx = px < 0 ? -1 : px > 0 ? 1 : 0;
        let nx, ny, sd;
        if (qx > 0 && qy > 0) {
          const len = Math.hypot(qx, qy);
          sd = len - r;
          nx = (qx / len) * sx;
          ny = (qy / len) * sy;
        } else if (qx > qy) {
          sd = qx - r;
          nx = sx;
          ny = 0;
        } else {
          sd = qy - r;
          nx = 0;
          ny = sy;
        }
        const t = -sd / bezel;
        if (t >= 1) continue;
        const m = t <= 0 ? 1 : Math.pow(1 - t, power);
        const dr = Math.round(-nx * m * 127);
        const dg = Math.round(-ny * m * 127);
        if (!dr && !dg) continue;
        const x3 = x * 3;
        const xr3 = (w - 1 - x) * 3;
        const rTL = 128 + dr;
        const rTR = 128 - dr;
        const gTL = 128 + dg;
        const gBL = 128 - dg;
        // BMP pixel order is BGR; B is already 128
        buf[rowT + x3 + 1] = gTL;
        buf[rowT + x3 + 2] = rTL;
        buf[rowT + xr3 + 1] = gTL;
        buf[rowT + xr3 + 2] = rTR;
        buf[rowB + x3 + 1] = gBL;
        buf[rowB + x3 + 2] = rTL;
        buf[rowB + xr3 + 1] = gBL;
        buf[rowB + xr3 + 2] = rTR;
      }
    }

    // 2. Straight top & bottom bezel bands (constant G per row, R = 128)
    const xStart = cornerX;
    const xEnd = w - cornerX;
    if (xStart < xEnd) {
      const yLim = Math.min(hh, bMax);
      for (let y = 0; y < yLim; y++) {
        const t = (y + 0.5) / bezel;
        if (t >= 1) break;
        const dg = Math.round(Math.pow(1 - t, power) * 127);
        if (!dg) continue;
        const gTop = 128 + dg;
        const gBot = 128 - dg;
        const rowT = 54 + y * stride;
        const rowB = 54 + (h - 1 - y) * stride;
        for (let x = xStart; x < xEnd; x++) {
          const off = x * 3 + 1;
          buf[rowT + off] = gTop;
          buf[rowB + off] = gBot;
        }
      }
    }

    // 3. Straight left & right bezel bands (constant R per column, G = 128)
    const yStart = cornerY;
    const yEnd = h - cornerY;
    if (yStart < yEnd) {
      const xLim = Math.min(hw, bMax);
      const rLeft = new Uint8Array(xLim);
      const rRight = new Uint8Array(xLim);
      let activeCols = 0;
      for (let x = 0; x < xLim; x++) {
        const t = (x + 0.5) / bezel;
        if (t >= 1) break;
        const dr = Math.round(Math.pow(1 - t, power) * 127);
        rLeft[x] = 128 + dr;
        rRight[x] = 128 - dr;
        activeCols = x + 1;
      }
      if (activeCols) {
        for (let y = yStart; y < yEnd; y++) {
          const row = 54 + y * stride;
          for (let x = 0; x < activeCols; x++) {
            buf[row + x * 3 + 2] = rLeft[x];
            buf[row + (w - 1 - x) * 3 + 2] = rRight[x];
          }
        }
      }
    }

    return bytesToBmpDataUrl(buf);
  }

  function ensureFilter(w, h, r, bezel, scale) {
    const id = `lg2-${w}x${h}-r${r}-b${bezel}-s${scale}`;
    if (made.has(id)) return id;
    if (!host) {
      host = document.createElementNS(NS, "svg");
      host.setAttribute("aria-hidden", "true");
      host.setAttribute("width", "0");
      host.setAttribute("height", "0");
      host.style.position = "absolute";
      host.style.pointerEvents = "none";
      document.body.appendChild(host);
    }
    const el = (tag, attrs) => {
      const n = document.createElementNS(NS, tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      return n;
    };
    const spread = Math.max(2, scale * CHROMA * 2.2);
    // Displacement reach is at most 0.5 * (scale + spread); add modest margin for rounding/quantization
    const room = Math.ceil((scale + spread) * 0.5) + 16;
    const filter = el("filter", {
      id,
      x: -room,
      y: -room,
      width: w + room * 2,
      height: h + room * 2,
      filterUnits: "userSpaceOnUse",
      "color-interpolation-filters": "sRGB",
    });
    const img = (href, result) => el("feImage", { href, x: 0, y: 0, width: w, height: h, preserveAspectRatio: "none", result });
    const flat = el("feFlood", { "flood-color": "rgb(128,128,128)", result: "flat" });
    // Large frosted panels (>50k px²) sample smoothly at half-res (4× less RAM & DOM string size)
    const ds = w * h > 50000 ? 2 : 1;
    const mw = ds > 1 ? Math.max(2, Math.round(w / ds)) : w;
    const mh = ds > 1 ? Math.max(2, Math.round(h / ds)) : h;
    const map = img(displacementMap(mw, mh, r / ds, bezel / ds), "lens");
    const over = el("feComposite", { in: "lens", in2: "flat", operator: "over", result: "map" });
    const band = Math.max(4, Math.min(bezel * 0.45, 12));
    const edgeImg = img(displacementMap(mw, mh, r / ds, band / ds, 2.6), "edgeLens");
    const edgeOver = el("feComposite", { in: "edgeLens", in2: "flat", operator: "over", result: "edge" });
    const displace = (input, mapName, k, result) =>
      filter.append(el("feDisplacementMap", { in: input, in2: mapName, scale: Math.round(k * 10) / 10, xChannelSelector: "R", yChannelSelector: "G", result }));
    const keep = (input, rgb, result) =>
      filter.append(el("feColorMatrix", { in: input, type: "matrix", values: `${rgb[0]} 0 0 0 0  0 ${rgb[1]} 0 0 0  0 0 ${rgb[2]} 0 0  0 0 0 1 0`, result }));
    displace("SourceGraphic", "map", scale, "base");
    displace("base", "edge", spread, "rd");
    displace("base", "edge", -spread, "bd");
    keep("rd", [1, 0, 0], "r");
    keep("base", [0, 1, 0], "g");
    keep("bd", [0, 0, 1], "b");
    const rg = el("feComposite", { in: "r", in2: "g", operator: "arithmetic", k2: 1, k3: 1, result: "rg" });
    const rgb = el("feComposite", { in: "rg", in2: "b", operator: "arithmetic", k2: 1, k3: 1 });
    filter.prepend(flat, map, over, edgeImg, edgeOver);
    filter.append(rg, rgb);
    host.appendChild(filter);
    made.add(id);
    return id;
  }

  const qSize = (v) => Math.max(2, Math.round(v / 2) * 2);

  function readLiquidBox(el) {
    const w = qSize(el.offsetWidth);
    const h = qSize(el.offsetHeight);
    if (w < 10 || h < 10) return { w, h, vis: false, rawR: 0 };
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden") return { w, h, vis: false, rawR: 0 };
    return { w, h, vis: true, rawR: parseFloat(cs.borderTopLeftRadius) || 0 };
  }

  /** Give an element liquid-glass refraction, following its CSS size and radius. Returns a disposer with .update(). */
  function liquid(el, { bezel = 14, scale = 26, blur = 1.6, extra = "saturate(160%)", defer = false } = {}) {
    const noop = () => {};
    noop.update = () => {};
    if (!el || !liquidSupported()) return noop;
    let timer = 0;
    let lastW = 0;
    let lastH = 0;
    let lastR = -1;
    let active = false;

    const applyMeasured = (box) => {
      if (!box.vis) {
        if (active) {
          el.style.backdropFilter = "";
          delete el.dataset.liquid;
          active = false;
          lastW = lastH = 0;
          lastR = -1;
        }
        return;
      }
      const { w, h, rawR } = box;
      const r = Math.round(Math.min(rawR, w / 2, h / 2));
      if (active && w === lastW && h === lastH && r === lastR) return;
      lastW = w;
      lastH = h;
      lastR = r;
      const b = Math.min(bezel, Math.floor(Math.min(w, h) / 2) - 1);
      const s = Math.min(scale, Math.round(Math.min(w, h) * 0.6));
      const id = ensureFilter(w, h, r, b, s);
      el.style.backdropFilter = `url(#${id}) blur(${blur}px) ${extra}`;
      el.dataset.liquid = "on";
      active = true;
    };

    const apply = () => applyMeasured(readLiquidBox(el));

    if (!defer) apply();

    let firstRO = true;
    const ro = new ResizeObserver((entries) => {
      if (firstRO) {
        firstRO = false;
        // Skip redundant initial callback if we already measured synchronously
        if (!defer && active) return;
      }
      const entry = entries[entries.length - 1];
      if (entry && entry.borderBoxSize && entry.borderBoxSize.length) {
        const sz = entry.borderBoxSize[0];
        const nw = qSize(sz.inlineSize);
        const nh = qSize(sz.blockSize);
        if (active && nw === lastW && nh === lastH) return;
        if (!active && (nw < 10 || nh < 10)) return;
      }
      clearTimeout(timer);
      timer = setTimeout(apply, 90);
    });
    ro.observe(el);

    const dispose = () => {
      clearTimeout(timer);
      ro.disconnect();
      el.style.backdropFilter = "";
      delete el.dataset.liquid;
      active = false;
    };
    dispose.update = apply;
    dispose._applyMeasured = applyMeasured;
    return dispose;
  }

  /** Batch-initialize or update liquid glass on multiple { el, opts } entries without layout thrashing. */
  function liquidBatch(items) {
    if (!liquidSupported() || !items.length) return;
    // Phase 1: batch DOM reads
    const measured = new Array(items.length);
    for (let i = 0; i < items.length; i++) {
      const { el } = items[i];
      measured[i] = el ? readLiquidBox(el) : null;
    }
    // Phase 2: attach observers & batch DOM writes
    for (let i = 0; i < items.length; i++) {
      const { el, opts } = items[i];
      if (!el) continue;
      if (!el._lg) el._lg = liquid(el, Object.assign({}, opts, { defer: true }));
      if (el._lg._applyMeasured && measured[i]) el._lg._applyMeasured(measured[i]);
    }
  }

  /* ---------- Jelly: drawn toward the pointer, stretches along the pull, springs home ----------
     The pull is a field — exponential decay with distance from the edge, smoothly cut at `reach`. */
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  const reducedMQ = matchMedia("(prefers-reduced-motion: reduce)");
  const jellies = new Set();
  const activeJellies = new Set();
  const pointer = { x: 0, y: 0, on: false };
  let wired = false;
  let aimRaf = 0;
  let stepRaf = 0;
  let rectsDirty = true;

  function scheduleAim() {
    if (!aimRaf) aimRaf = requestAnimationFrame(flushAim);
  }

  function flushAim() {
    aimRaf = 0;
    if (rectsDirty) {
      rectsDirty = false;
      // Batch-read bounding rects once before any writes
      for (const j of jellies) j._measure();
    }
    for (const j of jellies) j._aim();
  }

  function stepAll() {
    stepRaf = 0;
    for (const j of activeJellies) {
      if (!j._step()) activeJellies.delete(j);
    }
    if (activeJellies.size) stepRaf = requestAnimationFrame(stepAll);
  }

  function kickJelly(j) {
    activeJellies.add(j);
    if (!stepRaf) stepRaf = requestAnimationFrame(stepAll);
  }

  function refreshJellies() {
    rectsDirty = true;
    if (pointer.on && jellies.size) scheduleAim();
  }

  function wire() {
    if (wired) return;
    wired = true;
    addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType !== "mouse") return;
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.on = true;
        if (jellies.size) scheduleAim();
      },
      { passive: true },
    );
    document.addEventListener("pointerout", (e) => {
      if (e.relatedTarget) return;
      pointer.on = false;
      if (jellies.size) scheduleAim();
    });
    document.addEventListener(
      "scroll",
      () => {
        rectsDirty = true;
        if (pointer.on && jellies.size) scheduleAim();
      },
      { passive: true, capture: true },
    );
    addEventListener(
      "resize",
      () => {
        rectsDirty = true;
      },
      { passive: true },
    );
  }

  function jelly(el, { pull = 0.18, stretch = 0.08, stiffness = 0.16, damping = 0.72, reach = 90, decay = 18, gain = 1 } = {}) {
    const api = { gain, aim() {}, destroy() {}, setGain(g) { api.gain = g; api.aim(); } };
    if (!el || !fine.matches || reducedMQ.matches) return api;
    wire();
    const cur = { x: 0, y: 0, sx: 1, sy: 1 };
    const vel = { x: 0, y: 0, sx: 0, sy: 0 };
    const target = { x: 0, y: 0, sx: 1, sy: 1 };
    let rect = null;

    api._measure = () => {
      if (!el.isConnected) {
        rect = null;
        return;
      }
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) {
        rect = null;
        return;
      }
      rect = {
        cx: r.left + r.width * 0.5 - cur.x,
        cy: r.top + r.height * 0.5 - cur.y,
        hw: r.width * 0.5,
        hh: r.height * 0.5,
      };
    };

    api._step = () => {
      vel.x = (vel.x + (target.x - cur.x) * stiffness) * damping;
      vel.y = (vel.y + (target.y - cur.y) * stiffness) * damping;
      vel.sx = (vel.sx + (target.sx - cur.sx) * stiffness) * damping;
      vel.sy = (vel.sy + (target.sy - cur.sy) * stiffness) * damping;
      cur.x += vel.x;
      cur.y += vel.y;
      cur.sx += vel.sx;
      cur.sy += vel.sy;
      el.style.translate = `${cur.x.toFixed(2)}px ${cur.y.toFixed(2)}px`;
      el.style.scale = `${cur.sx.toFixed(4)} ${cur.sy.toFixed(4)}`;
      return (
        Math.abs(vel.x) + Math.abs(vel.y) + Math.abs(vel.sx) * 100 + Math.abs(vel.sy) * 100 > 0.02 ||
        Math.abs(target.x - cur.x) + Math.abs(target.y - cur.y) > 0.05
      );
    };

    api._aim = () => {
      if (!rect) return;
      const dx = pointer.x - rect.cx;
      const dy = pointer.y - rect.cy;
      const out = Math.hypot(Math.max(Math.abs(dx) - rect.hw, 0), Math.max(Math.abs(dy) - rect.hh, 0));
      const t = pointer.on ? Math.max(0, 1 - out / reach) : 0;
      const w = Math.exp(-out / decay) * t * t * (3 - 2 * t) * api.gain;
      if (w === 0 && target.x === 0 && target.y === 0 && target.sx === 1 && target.sy === 1) return;
      target.x = dx * pull * w;
      target.y = dy * pull * 1.3 * w;
      const nx = Math.min(1, Math.abs(dx) / rect.hw) * w;
      const ny = Math.min(1, Math.abs(dy) / rect.hh) * w;
      target.sx = 1 + stretch * nx - stretch * 0.5 * ny;
      target.sy = 1 + stretch * ny - stretch * 0.5 * nx;
      kickJelly(api);
    };

    api.aim = () => {
      rectsDirty = true;
      scheduleAim();
    };

    const onDown = () => {
      target.sx = 1.06;
      target.sy = 0.9;
      kickJelly(api);
    };
    const onUp = () => {
      target.sx = target.sy = 1;
      vel.sy += 0.05;
      kickJelly(api);
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointerleave", onUp);
    jellies.add(api);
    rectsDirty = true;

    api.destroy = () => {
      activeJellies.delete(api);
      jellies.delete(api);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointerleave", onUp);
      el.style.translate = "";
      el.style.scale = "";
    };
    return api;
  }

  window.LG = { Spring, liquidSupported, ensureFilter, liquid, liquidBatch, jelly, refreshJellies };
})();
