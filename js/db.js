/* Typewriter++ — armazenamento local (IndexedDB) */
window.TW = window.TW || {};

(function (TW) {
  'use strict';
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const req = indexedDB.open('typewriter-pp', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('kv');
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    return dbp;
  }

  async function tx(mode, fn) {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction('kv', mode);
      const store = t.objectStore('kv');
      let result;
      Promise.resolve(fn(store)).then((r) => (result = r));
      t.oncomplete = () => res(result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }

  const req2p = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

  const get = (k) => tx('readonly', (s) => req2p(s.get(k)));
  const set = (k, v) => tx('readwrite', (s) => { s.put(v, k); });
  const del = (k) => tx('readwrite', (s) => { s.delete(k); });

  // fila para escritas no índice não se atropelarem
  let chain = Promise.resolve();
  const serial = (fn) => (chain = chain.then(fn, fn));

  TW.db = {
    async listDocs() {
      const idx = (await get('index')) || [];
      return idx.sort((a, b) => b.updatedAt - a.updatedAt);
    },
    getDoc: (id) => get('doc:' + id),
    saveDoc(rec, snippet, thumb) {
      return serial(async () => {
        await set('doc:' + rec.id, rec);
        const idx = (await get('index')) || [];
        const meta = {
          id: rec.id, title: rec.title, createdAt: rec.createdAt, updatedAt: rec.updatedAt,
          snippet: (snippet || '').slice(0, 400), layerCount: rec.layers.length, thumb: thumb || null,
        };
        const i = idx.findIndex((d) => d.id === rec.id);
        if (i >= 0) idx[i] = meta; else idx.push(meta);
        await set('index', idx);
      });
    },
    deleteDoc(id) {
      return serial(async () => {
        await del('doc:' + id);
        const idx = ((await get('index')) || []).filter((d) => d.id !== id);
        await set('index', idx);
      });
    },
    async listFonts() { return (await get('fonts')) || []; },
    saveFonts: (fonts) => set('fonts', fonts),
  };
})(window.TW);
