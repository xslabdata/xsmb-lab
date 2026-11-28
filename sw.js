/* XS Lab – service worker: lưu sẵn khung app và tài nguyên để mở nhanh, mạng yếu vẫn vào được.
   Kết quả và dữ liệu luôn lấy mới từ mạng trước; chỉ dùng bản lưu khi mất mạng. */
const V = 'xs-2026-11-28b';
const SHELL = ['/', '/assets/i.svg', '/manifest.webmanifest', '/icon-192.png', '/icon-180.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const BYPASS = /\/(lv\.html|yt-live\.json|admin\/)|[?&]t=\d/;
function timeout(ms) { return new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms)); }
async function netFirst(req, ms) {
  const c = await caches.open(V);
  try {
    const r = await (ms ? Promise.race([fetch(req), timeout(ms)]) : fetch(req));
    if (r && r.ok && r.type === 'basic') c.put(req, r.clone()).catch(() => {});
    return r;
  } catch (e) {
    const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    if (req.mode === 'navigate') { const home = await c.match('/'); if (home) return home; }
    throw e;
  }
}
async function cacheFirst(req) {
  const c = await caches.open(V), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r && r.ok && r.type === 'basic') c.put(req, r.clone()).catch(() => {});
  return r;
}
async function swr(req) {
  const c = await caches.open(V), hit = await c.match(req);
  const net = fetch(req).then(r => { if (r && r.ok && r.type === 'basic') c.put(req, r.clone()).catch(() => {}); return r; }).catch(() => hit);
  return hit || net;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== location.origin || BYPASS.test(u.pathname + u.search)) return;
  if (req.mode === 'navigate') { e.respondWith(netFirst(req, 3500)); return; }                 // trang: mạng trước, chậm quá 3,5 giây hoặc mất mạng thì dùng bản lưu
  if (/^\/assets\//.test(u.pathname) && u.search) { e.respondWith(cacheFirst(req)); return; }   // css/js có số phiên bản: lưu hẳn
  if (/\.(png|webp|svg|jpg|ico|woff2?)$/.test(u.pathname)) { e.respondWith(swr(req)); return; } // ảnh, biểu tượng
  if (/\.(json|csv)$/.test(u.pathname)) { e.respondWith(netFirst(req, 0)); return; }           // dữ liệu kết quả: luôn lấy mới, mất mạng mới dùng bản lưu
});
