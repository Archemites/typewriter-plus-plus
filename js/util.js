/* Typewriter++ — utilitários gerais */
window.TW = window.TW || {};

(function (TW) {
  'use strict';

  const MM = 96 / 25.4;
  const PT = 96 / 72;
  const PAGE_GAP = 28;

  const PAGE_SIZES = {
    A4: { label: 'A4 (21 × 29,7 cm)', w: 210, h: 297 },
    A5: { label: 'A5 (14,8 × 21 cm)', w: 148, h: 210 },
    A3: { label: 'A3 (29,7 × 42 cm)', w: 297, h: 420 },
    Letter: { label: 'Carta (21,6 × 27,9 cm)', w: 215.9, h: 279.4 },
    Legal: { label: 'Ofício (21,6 × 35,6 cm)', w: 215.9, h: 355.6 },
  };

  const DEFAULT_PAGE = {
    size: 'A4',
    orientation: 'portrait',
    margins: { top: 25, right: 25, bottom: 25, left: 25 },
    pageNumbers: false,
    pageColor: null,
  };

  function pageGeom(p, gap = PAGE_GAP) {
    const s = PAGE_SIZES[p.size] || PAGE_SIZES.A4;
    const land = p.orientation === 'landscape';
    const wmm = land ? s.h : s.w;
    const hmm = land ? s.w : s.h;
    const w = wmm * MM, h = hmm * MM;
    const mt = p.margins.top * MM, mr = p.margins.right * MM, mb = p.margins.bottom * MM, ml = p.margins.left * MM;
    return { w, h, wmm, hmm, mt, mr, mb, ml, cw: w - ml - mr, ch: h - mt - mb, pitch: h + gap, gap };
  }

  const uid = (p = '') => p + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function debounce(fn, ms) {
    let t;
    const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
    d.cancel = () => clearTimeout(t);
    d.flush = (...a) => { clearTimeout(t); fn(...a); };
    return d;
  }

  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k === 'html') el.innerHTML = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      el.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  const safeFileName = (s) => (s || 'documento').replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 120) || 'documento';

  function readAsDataURL(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.readAsDataURL(file);
    });
  }

  function bufToBase64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function dataURLToBytes(dataUrl) {
    const i = dataUrl.indexOf(',');
    const head = dataUrl.slice(0, i);
    const body = dataUrl.slice(i + 1);
    const mime = (/data:([^;,]+)/.exec(head) || [])[1] || 'application/octet-stream';
    if (head.includes(';base64')) return { bytes: base64ToBytes(body), mime };
    return { bytes: new TextEncoder().encode(decodeURIComponent(body)), mime };
  }

  function loadImage(src) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('Não foi possível carregar a imagem'));
      img.src = src;
    });
  }

  /** Lê um arquivo de imagem; reduz se for gigantesco para manter o editor leve. */
  async function prepareImage(file, maxDim = 4000) {
    let src = await readAsDataURL(file);
    const img = await loadImage(src);
    let w = img.naturalWidth || 800, hh = img.naturalHeight || 600;
    if (Math.max(w, hh) > maxDim) {
      const s = maxDim / Math.max(w, hh);
      w = Math.round(w * s); hh = Math.round(hh * s);
      const c = document.createElement('canvas');
      c.width = w; c.height = hh;
      c.getContext('2d').drawImage(img, 0, 0, w, hh);
      src = c.toDataURL(/jpe?g/.test(file.type) ? 'image/jpeg' : 'image/png', 0.92);
    }
    return { src, w, h: hh };
  }

  /** Converte para bytes PNG/JPEG (DOCX não aceita svg/webp diretamente). */
  async function toRasterBytes(src) {
    if (src.startsWith('data:')) {
      const { bytes, mime } = dataURLToBytes(src);
      if (mime === 'image/png') return { bytes, type: 'png' };
      if (mime === 'image/jpeg' || mime === 'image/jpg') return { bytes, type: 'jpg' };
    }
    const img = await loadImage(src);
    const scale = /svg/.test(src.slice(0, 40)) ? 2 : 1;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((img.naturalWidth || 600) * scale));
    c.height = Math.max(1, Math.round((img.naturalHeight || 400) * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    return { bytes: new Uint8Array(await blob.arrayBuffer()), type: 'png' };
  }

  async function urlToDataURL(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('falha ao baixar');
    return readAsDataURL(await res.blob());
  }

  function formatRelative(ts) {
    const d = Date.now() - ts, min = 60000;
    if (d < min) return 'agora mesmo';
    if (d < 60 * min) return `há ${Math.floor(d / min)} min`;
    if (d < 24 * 60 * min) return `há ${Math.floor(d / (60 * min))} h`;
    return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function pickFiles(accept, multiple = true) {
    return new Promise((res) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.multiple = multiple;
      input.style.display = 'none';
      document.body.appendChild(input);
      input.onchange = () => { res(Array.from(input.files || [])); input.remove(); };
      input.click();
    });
  }

  /** requestAnimationFrame com reserva por timer (rAF pausa em abas em segundo plano) */
  function frame(fn) {
    let done = false;
    const run = () => { if (done) return; done = true; fn(); };
    requestAnimationFrame(run);
    setTimeout(run, 80);
  }

  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const MOD = isMac ? '⌘' : 'Ctrl';

  function rgbToHex(c) {
    if (!c) return null;
    if (c.startsWith('#')) return c.length === 4 ? '#' + [...c.slice(1)].map((x) => x + x).join('') : c.slice(0, 7);
    const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c);
    if (!m) return null;
    if (m[4] !== undefined && Number(m[4]) === 0) return null;
    return '#' + [m[1], m[2], m[3]].map((x) => Math.round(Number(x)).toString(16).padStart(2, '0')).join('');
  }

  Object.assign(TW, {
    MM, PT, PAGE_GAP, PAGE_SIZES, DEFAULT_PAGE, pageGeom, uid, clamp, debounce, h, esc, downloadBlob, safeFileName,
    readAsDataURL, bufToBase64, base64ToBytes, dataURLToBytes, loadImage, prepareImage, toRasterBytes, urlToDataURL,
    formatRelative, pickFiles, frame, isMac, MOD, rgbToHex,
  });
})(window.TW);
