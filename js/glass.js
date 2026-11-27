/* Liquid glass, ported from the portfolio (src/lib/liquidGlass.ts · useJelly.ts · spring.ts).
   window.LG = { Spring, liquidSupported, ensureFilter, liquid(el, opts), jelly(el, opts) } */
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

  function displacementMap(w, h, r, bezel, power = 2.2) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(w, h);
    const bx = w / 2;
    const by = h / 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x + 0.5 - bx;
        const py = y + 0.5 - by;
        const qx = Math.abs(px) - bx + r;
        const qy = Math.abs(py) - by + r;
        let nx, ny, sd;
        if (qx > 0 && qy > 0) {
          const len = Math.hypot(qx, qy);
          sd = len - r;
          nx = (qx / len) * Math.sign(px);
          ny = (qy / len) * Math.sign(py);
        } else if (qx > qy) {
          sd = qx - r;
          nx = Math.sign(px);
          ny = 0;
        } else {
          sd = qy - r;
          nx = 0;
          ny = Math.sign(py);
        }
        const t = Math.min(1, Math.max(0, -sd / bezel));
        const m = Math.pow(1 - t, power);
        const i = (y * w + x) * 4;
        img.data[i] = 128 - nx * m * 127;
        img.data[i + 1] = 128 - ny * m * 127;
        img.data[i + 2] = 128;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL();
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
      document.body.appendChild(host);
    }
    const el = (tag, attrs) => {
      const n = document.createElementNS(NS, tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      return n;
    };
    const room = Math.max(w, h) + 64;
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
    const map = img(displacementMap(w, h, r, bezel), "lens");
    const over = el("feComposite", { in: "lens", in2: "flat", operator: "over", result: "map" });
    const band = Math.max(4, Math.min(bezel * 0.45, 12));
    const edgeImg = img(displacementMap(w, h, r, band, 2.6), "edgeLens");
    const edgeOver = el("feComposite", { in: "edgeLens", in2: "flat", operator: "over", result: "edge" });
    const displace = (input, mapName, k, result) =>
      filter.append(el("feDisplacementMap", { in: input, in2: mapName, scale: Math.round(k * 10) / 10, xChannelSelector: "R", yChannelSelector: "G", result }));
    const keep = (input, rgb, result) =>
      filter.append(el("feColorMatrix", { in: input, type: "matrix", values: `${rgb[0]} 0 0 0 0  0 ${rgb[1]} 0 0 0  0 0 ${rgb[2]} 0 0  0 0 0 1 0`, result }));
    displace("SourceGraphic", "map", scale, "base");
    const spread = Math.max(2, scale * CHROMA * 2.2);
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

  /** Give an element liquid-glass refraction, following its CSS size and radius. Returns a disposer. */
  function liquid(el, { bezel = 14, scale = 26, blur = 1.6, extra = "saturate(160%)" } = {}) {
    if (!el || !liquidSupported()) return () => {};
    let timer = 0;
    const q = (v) => Math.max(2, Math.round(v / 2) * 2);
    const apply = () => {
      const w = q(el.offsetWidth);
      const h = q(el.offsetHeight);
      if (w < 10 || h < 10) {
        el.style.backdropFilter = "";
        return;
      }
      const raw = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      const r = Math.round(Math.min(raw, w / 2, h / 2));
      const b = Math.min(bezel, Math.floor(Math.min(w, h) / 2) - 1);
      const s = Math.min(scale, Math.round(Math.min(w, h) * 0.6));
      const id = ensureFilter(w, h, r, b, s);
      el.style.backdropFilter = `url(#${id}) blur(${blur}px) ${extra}`;
      el.dataset.liquid = "on";
    };
    apply();
    const ro = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(apply, 90);
    });
    ro.observe(el);
    return () => {
      clearTimeout(timer);
      ro.disconnect();
      el.style.backdropFilter = "";
      delete el.dataset.liquid;
    };
  }

  /* ---------- Jelly: drawn toward the pointer, stretches along the pull, springs home ----------
     The pull is a field — exponential decay with distance from the edge, smoothly cut at `reach`. */
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  const reducedMQ = matchMedia("(prefers-reduced-motion: reduce)");
  const jellies = new Set();
  const pointer = { x: 0, y: 0, on: false };
  let wired = false;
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
        jellies.forEach((j) => j.aim());
      },
      { passive: true },
    );
    document.addEventListener("pointerout", (e) => {
      if (e.relatedTarget) return;
      pointer.on = false;
      jellies.forEach((j) => j.aim());
    });
    document.addEventListener(
      "scroll",
      () => {
        if (pointer.on) jellies.forEach((j) => j.aim());
      },
      { passive: true, capture: true },
    );
  }

  function jelly(el, { pull = 0.18, stretch = 0.08, stiffness = 0.16, damping = 0.72, reach = 90, decay = 18, gain = 1 } = {}) {
    const api = { gain, aim() {}, destroy() {}, setGain(g) { api.gain = g; api.aim(); } };
    if (!el || !fine.matches || reducedMQ.matches) return api;
    wire();
    const cur = { x: 0, y: 0, sx: 1, sy: 1 };
    const vel = { x: 0, y: 0, sx: 0, sy: 0 };
    const target = { x: 0, y: 0, sx: 1, sy: 1 };
    let raf = 0;
    const loop = () => {
      for (const k of ["x", "y", "sx", "sy"]) {
        vel[k] = (vel[k] + (target[k] - cur[k]) * stiffness) * damping;
        cur[k] += vel[k];
      }
      el.style.translate = `${cur.x.toFixed(2)}px ${cur.y.toFixed(2)}px`;
      el.style.scale = `${cur.sx.toFixed(4)} ${cur.sy.toFixed(4)}`;
      const moving =
        Math.abs(vel.x) + Math.abs(vel.y) + Math.abs(vel.sx) * 100 + Math.abs(vel.sy) * 100 > 0.02 ||
        Math.abs(target.x - cur.x) + Math.abs(target.y - cur.y) > 0.05;
      raf = moving ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };
    api.aim = () => {
      if (!el.isConnected) return;
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const cx = r.left + r.width / 2 - cur.x;
      const cy = r.top + r.height / 2 - cur.y;
      const hw = r.width / 2;
      const hh = r.height / 2;
      const dx = pointer.x - cx;
      const dy = pointer.y - cy;
      const out = Math.hypot(Math.max(Math.abs(dx) - hw, 0), Math.max(Math.abs(dy) - hh, 0));
      const t = pointer.on ? Math.max(0, 1 - out / reach) : 0;
      const w = Math.exp(-out / decay) * t * t * (3 - 2 * t) * api.gain;
      if (w === 0 && target.x === 0 && target.y === 0 && target.sx === 1 && target.sy === 1) return;
      target.x = dx * pull * w;
      target.y = dy * pull * 1.3 * w;
      const nx = Math.min(1, Math.abs(dx) / hw) * w;
      const ny = Math.min(1, Math.abs(dy) / hh) * w;
      target.sx = 1 + stretch * nx - stretch * 0.5 * ny;
      target.sy = 1 + stretch * ny - stretch * 0.5 * nx;
      kick();
    };
    const onDown = () => {
      target.sx = 1.06;
      target.sy = 0.9;
      kick();
    };
    const onUp = () => {
      target.sx = target.sy = 1;
      vel.sy += 0.05;
      kick();
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointerleave", onUp);
    jellies.add(api);
    api.destroy = () => {
      cancelAnimationFrame(raf);
      jellies.delete(api);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointerleave", onUp);
      el.style.translate = "";
      el.style.scale = "";
    };
    return api;
  }

  window.LG = { Spring, liquidSupported, ensureFilter, liquid, jelly };
})();
