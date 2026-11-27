/* Persistence. Book bodies in IndexedDB (they're big); the shelf, progress, bookmarks and
   settings in localStorage (small, read synchronously at start). */
(function () {
  "use strict";
  const DB = "liquid-reader";
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore("books", { keyPath: "id" });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction("books", mode);
      const out = fn(t.objectStore("books"));
      t.oncomplete = () => res(out && "result" in out ? out.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }
  const mem = new Map();

  const ls = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v == null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {}
    },
    del(k) {
      try {
        localStorage.removeItem(k);
      } catch (e) {}
    },
  };

  window.Store = {
    async putBook(book) {
      mem.set(book.id, book);
      await tx("readwrite", (s) => s.put(book));
    },
    async getBook(id) {
      if (mem.has(id)) return mem.get(id);
      const b = await tx("readonly", (s) => s.get(id));
      if (b) mem.set(id, b);
      return b;
    },
    async delBook(id) {
      mem.delete(id);
      await tx("readwrite", (s) => s.delete(id));
      ls.del("lr.bm." + id);
    },
    shelf: () => ls.get("lr.shelf", []),
    saveShelf: (list) => ls.set("lr.shelf", list),
    settings: (d) => Object.assign({}, d, ls.get("lr.settings", {})),
    saveSettings: (s) => ls.set("lr.settings", s),
    marks: (id) => ls.get("lr.bm." + id, []),
    saveMarks: (id, list) => ls.set("lr.bm." + id, list),
  };
})();
