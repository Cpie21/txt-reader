/* Icons: Lucide (ISC, lucide.dev) — raw paths, every part tagged p0…pn so CSS can move it.
   icon(name) → an <svg>; its parts animate when the svg gets .go (css: "animated icons"). */
(function () {
  const P = {
    "chevron-left": '<path class="p0" pathLength="1" d="m15 18-6-6 6-6"/>',
    "chevron-right": '<path class="p0" pathLength="1" d="m9 18 6-6-6-6"/>',
    "chevrons-left-right": '<path class="p0" pathLength="1" d="m9 7-5 5 5 5"/><path class="p1" pathLength="1" d="m15 7 5 5-5 5"/>',
    "table-of-contents": '<path class="p0" pathLength="1" d="M16 5H3"/><path class="p1" pathLength="1" d="M16 12H3"/><path class="p2" pathLength="1" d="M16 19H3"/><path class="p3" pathLength="1" d="M21 5h.01"/><path class="p4" pathLength="1" d="M21 12h.01"/><path class="p5" pathLength="1" d="M21 19h.01"/>',
    "search": '<path class="p0" pathLength="1" d="m21 21-4.34-4.34"/><circle class="p1" pathLength="1" cx="11" cy="11" r="8"/>',
    "a-large-small": '<path class="p0" pathLength="1" d="m15 16 2.536-7.328a1.02 1.02 1 0 1 1.928 0L22 16"/><path class="p1" pathLength="1" d="M15.697 14h5.606"/><path class="p2" pathLength="1" d="m2 16 4.039-9.69a.5.5 0 0 1 .923 0L11 16"/><path class="p3" pathLength="1" d="M3.304 13h6.392"/>',
    "bookmark": '<path class="p0" pathLength="1" d="M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z"/>',
    "sun": '<circle class="p0" pathLength="1" cx="12" cy="12" r="4"/><path class="p1" pathLength="1" d="M12 2v2"/><path class="p2" pathLength="1" d="M12 20v2"/><path class="p3" pathLength="1" d="m4.93 4.93 1.41 1.41"/><path class="p4" pathLength="1" d="m17.66 17.66 1.41 1.41"/><path class="p5" pathLength="1" d="M2 12h2"/><path class="p6" pathLength="1" d="M20 12h2"/><path class="p7" pathLength="1" d="m6.34 17.66-1.41 1.41"/><path class="p8" pathLength="1" d="m19.07 4.93-1.41 1.41"/>',
    "moon": '<path class="p0" pathLength="1" d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
    "maximize-2": '<path class="p0" pathLength="1" d="M15 3h6v6"/><path class="p1" pathLength="1" d="m21 3-7 7"/><path class="p2" pathLength="1" d="m3 21 7-7"/><path class="p3" pathLength="1" d="M9 21H3v-6"/>',
    "minimize-2": '<path class="p0" pathLength="1" d="m14 10 7-7"/><path class="p1" pathLength="1" d="M20 10h-6V4"/><path class="p2" pathLength="1" d="m3 21 7-7"/><path class="p3" pathLength="1" d="M4 14h6v6"/>',
    "headphones": '<path class="p0" pathLength="1" d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
    "play": '<path class="p0" pathLength="1" d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
    "pause": '<rect class="p0" pathLength="1" x="14" y="3" width="5" height="18" rx="1"/><rect class="p1" pathLength="1" x="5" y="3" width="5" height="18" rx="1"/>',
    "skip-back": '<path class="p0" pathLength="1" d="M17.971 4.285A2 2 0 0 1 21 6v12a2 2 0 0 1-3.029 1.715l-9.997-5.998a2 2 0 0 1-.003-3.432z"/><path class="p1" pathLength="1" d="M3 20V4"/>',
    "skip-forward": '<path class="p0" pathLength="1" d="M21 4v16"/><path class="p1" pathLength="1" d="M6.029 4.285A2 2 0 0 0 3 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z"/>',
    "plus": '<path class="p0" pathLength="1" d="M5 12h14"/><path class="p1" pathLength="1" d="M12 5v14"/>',
    "minus": '<path class="p0" pathLength="1" d="M5 12h14"/>',
    "chevrons-down": '<path class="p0" pathLength="1" d="m7 6 5 5 5-5"/><path class="p1" pathLength="1" d="m7 13 5 5 5-5"/>',
    "x": '<path class="p0" pathLength="1" d="M18 6 6 18"/><path class="p1" pathLength="1" d="m6 6 12 12"/>',
    "scroll-text": '<path class="p0" pathLength="1" d="M15 12h-5"/><path class="p1" pathLength="1" d="M15 8h-5"/><path class="p2" pathLength="1" d="M19 17V5a2 2 0 0 0-2-2H4"/><path class="p3" pathLength="1" d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3"/>',
    "book-open": '<path class="p0" pathLength="1" d="M12 5v16"/><path class="p1" pathLength="1" d="M20.001 19A2 2 0 0022 17V5a2 2 0 00-1.999-2L16 3.002A5 5 0 0012 5a5 5 0 00-4-2H4a2 2 0 00-2 2v12a2 2 0 001.999 2H8a5 5 0 014 2 5 5 0 014-2z"/>',
    "library": '<path class="p0" pathLength="1" d="m16 6 4 14"/><path class="p1" pathLength="1" d="M12 6v14"/><path class="p2" pathLength="1" d="M8 8v12"/><path class="p3" pathLength="1" d="M4 4v16"/>',
    "locate-fixed": '<line class="p0" pathLength="1" x1="2" x2="5" y1="12" y2="12"/><line class="p1" pathLength="1" x1="19" x2="22" y1="12" y2="12"/><line class="p2" pathLength="1" x1="12" x2="12" y1="2" y2="5"/><line class="p3" pathLength="1" x1="12" x2="12" y1="19" y2="22"/><circle class="p4" pathLength="1" cx="12" cy="12" r="7"/><circle class="p5" pathLength="1" cx="12" cy="12" r="3"/>',
    "info": '<circle class="p0" pathLength="1" cx="12" cy="12" r="10"/><path class="p1" pathLength="1" d="M12 16v-4"/><path class="p2" pathLength="1" d="M12 8h.01"/>',
    "clock-3": '<circle class="p0" pathLength="1" cx="12" cy="12" r="10"/><path class="p1" pathLength="1" d="M12 6v6h4"/>',
    "list-ordered": '<path class="p0" pathLength="1" d="M11 5h10"/><path class="p1" pathLength="1" d="M11 12h10"/><path class="p2" pathLength="1" d="M11 19h10"/><path class="p3" pathLength="1" d="M4 4h1v5"/><path class="p4" pathLength="1" d="M4 9h2"/><path class="p5" pathLength="1" d="M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02"/>',
    "move-vertical": '<path class="p0" pathLength="1" d="M12 2v20"/><path class="p1" pathLength="1" d="m8 18 4 4 4-4"/><path class="p2" pathLength="1" d="m8 6 4-4 4 4"/>',
    "move-horizontal": '<path class="p0" pathLength="1" d="m18 8 4 4-4 4"/><path class="p1" pathLength="1" d="M2 12h20"/><path class="p2" pathLength="1" d="m6 8-4 4 4 4"/>',
    "pilcrow": '<path class="p0" pathLength="1" d="M13 4v16"/><path class="p1" pathLength="1" d="M17 4v16"/><path class="p2" pathLength="1" d="M19 4H9.5a4.5 4.5 0 0 0 0 9H13"/>',
    "list-indent-increase": '<path class="p0" pathLength="1" d="M21 5H11"/><path class="p1" pathLength="1" d="M21 12H11"/><path class="p2" pathLength="1" d="M21 19H11"/><path class="p3" pathLength="1" d="m3 8 4 4-4 4"/>',
    "gauge": '<path class="p0" pathLength="1" d="m12 14 4-4"/><path class="p1" pathLength="1" d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    "check": '<path class="p0" pathLength="1" d="M20 6 9 17l-5-5"/>',
    "arrow-up-to-line": '<path class="p0" pathLength="1" d="M5 3h14"/><path class="p1" pathLength="1" d="m18 13-6-6-6 6"/><path class="p2" pathLength="1" d="M12 7v14"/>',
    "sparkles": '<path class="p0" pathLength="1" d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/><path class="p1" pathLength="1" d="M20 2v4"/><path class="p2" pathLength="1" d="M22 4h-4"/><circle class="p3" pathLength="1" cx="4" cy="20" r="2"/>',
    "hash": '<line class="p0" pathLength="1" x1="4" x2="20" y1="9" y2="9"/><line class="p1" pathLength="1" x1="4" x2="20" y1="15" y2="15"/><line class="p2" pathLength="1" x1="10" x2="8" y1="3" y2="21"/><line class="p3" pathLength="1" x1="16" x2="14" y1="3" y2="21"/>',
    "circle-check": '<circle class="p0" pathLength="1" cx="12" cy="12" r="10"/><path class="p1" pathLength="1" d="m16 9-5.5 5.5L8 12"/>',
    "circle-dashed": '<path class="p0" pathLength="1" d="M10.1 2.182a10 10 0 0 1 3.8 0"/><path class="p1" pathLength="1" d="M13.9 21.818a10 10 0 0 1-3.8 0"/><path class="p2" pathLength="1" d="M17.609 3.721a10 10 0 0 1 2.69 2.7"/><path class="p3" pathLength="1" d="M2.182 13.9a10 10 0 0 1 0-3.8"/><path class="p4" pathLength="1" d="M20.279 17.609a10 10 0 0 1-2.7 2.69"/><path class="p5" pathLength="1" d="M21.818 10.1a10 10 0 0 1 0 3.8"/><path class="p6" pathLength="1" d="M3.721 6.391a10 10 0 0 1 2.7-2.69"/><path class="p7" pathLength="1" d="M6.391 20.279a10 10 0 0 1-2.69-2.7"/>',
    "arrow-down-up": '<path class="p0" pathLength="1" d="m3 16 4 4 4-4"/><path class="p1" pathLength="1" d="M7 20V4"/><path class="p2" pathLength="1" d="m21 8-4-4-4 4"/><path class="p3" pathLength="1" d="M17 4v16"/>',
    "rotate-ccw": '<path class="p0" pathLength="1" d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path class="p1" pathLength="1" d="M3 3v5h5"/>',
    "layout-grid": '<rect class="p0" pathLength="1" width="7" height="7" x="3" y="3" rx="1"/><rect class="p1" pathLength="1" width="7" height="7" x="14" y="3" rx="1"/><rect class="p2" pathLength="1" width="7" height="7" x="14" y="14" rx="1"/><rect class="p3" pathLength="1" width="7" height="7" x="3" y="14" rx="1"/>',
    "rows-3": '<rect class="p0" pathLength="1" width="18" height="18" x="3" y="3" rx="2"/><path class="p1" pathLength="1" d="M21 9H3"/><path class="p2" pathLength="1" d="M21 15H3"/>',
    "chevron-up": '<path class="p0" pathLength="1" d="m18 15-6-6-6 6"/>',
    "chevron-down": '<path class="p0" pathLength="1" d="m6 9 6 6 6-6"/>',
    "corner-down-left": '<path class="p0" pathLength="1" d="M20 4v7a4 4 0 0 1-4 4H4"/><path class="p1" pathLength="1" d="m9 10-5 5 5 5"/>',
    "text-search": '<path class="p0" pathLength="1" d="M21 5H3"/><path class="p1" pathLength="1" d="M10 12H3"/><path class="p2" pathLength="1" d="M10 19H3"/><circle class="p3" pathLength="1" cx="17" cy="15" r="3"/><path class="p4" pathLength="1" d="m21 19-1.9-1.9"/>',
    "file-text": '<path class="p0" pathLength="1" d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path class="p1" pathLength="1" d="M14 2v5a1 1 0 0 0 1 1h5"/><path class="p2" pathLength="1" d="M10 9H8"/><path class="p3" pathLength="1" d="M16 13H8"/><path class="p4" pathLength="1" d="M16 17H8"/>',
    "baseline": '<path class="p0" pathLength="1" d="M4 20h16"/><path class="p1" pathLength="1" d="m6 16 6-12 6 12"/><path class="p2" pathLength="1" d="M8 12h8"/>',
    "type": '<path class="p0" pathLength="1" d="M12 4v16"/><path class="p1" pathLength="1" d="M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2"/><path class="p2" pathLength="1" d="M9 20h6"/>',
    "keyboard": '<path class="p0" pathLength="1" d="M10 8h.01"/><path class="p1" pathLength="1" d="M12 12h.01"/><path class="p2" pathLength="1" d="M14 8h.01"/><path class="p3" pathLength="1" d="M16 12h.01"/><path class="p4" pathLength="1" d="M18 8h.01"/><path class="p5" pathLength="1" d="M6 8h.01"/><path class="p6" pathLength="1" d="M7 16h10"/><path class="p7" pathLength="1" d="M8 12h.01"/><rect class="p8" pathLength="1" width="20" height="16" x="2" y="4" rx="2"/>',
    "upload": '<path class="p0" pathLength="1" d="M12 3v12"/><path class="p1" pathLength="1" d="m17 8-5-5-5 5"/><path class="p2" pathLength="1" d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
    "book-plus": '<path class="p0" pathLength="1" d="M12 7v6"/><path class="p1" pathLength="1" d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/><path class="p2" pathLength="1" d="M9 10h6"/>',
    "ellipsis": '<circle class="p0" pathLength="1" cx="12" cy="12" r="1"/><circle class="p1" pathLength="1" cx="19" cy="12" r="1"/><circle class="p2" pathLength="1" cx="5" cy="12" r="1"/>',
    "folder-open": '<path class="p0" pathLength="1" d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',
    "sun-moon": '<path class="p0" pathLength="1" d="M12 2v2"/><path class="p1" pathLength="1" d="M14.837 16.385a6 6 0 1 1-7.223-7.222c.624-.147.97.66.715 1.248a4 4 0 0 0 5.26 5.259c.589-.255 1.396.09 1.248.715"/><path class="p2" pathLength="1" d="M16 12a4 4 0 0 0-4-4"/><path class="p3" pathLength="1" d="m19 5-1.256 1.256"/><path class="p4" pathLength="1" d="M20 12h2"/>',
    "trash": '<path class="p0" pathLength="1" d="M10 11v6"/><path class="p1" pathLength="1" d="M14 11v6"/><path class="p2" pathLength="1" d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path class="p3" pathLength="1" d="M3 6h18"/><path class="p4" pathLength="1" d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    "file-plus": '<path class="p0" pathLength="1" d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path class="p1" pathLength="1" d="M14 2v5a1 1 0 0 0 1 1h5"/><path class="p2" pathLength="1" d="M9 15h6"/><path class="p3" pathLength="1" d="M12 18v-6"/>'
  };
  window.icon = function (name, cls) {
    const body = P[name];
    if (!body) return "";
    return '<svg class="ico i-' + name + ' ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  };
  /* replay an icon's motion (the pointer arrives on its control, or the control is used) */
  window.playIcon = function (svg) {
    if (!svg) return;
    svg.classList.remove("go");
    void svg.getBoundingClientRect();
    svg.classList.add("go");
  };
})();
