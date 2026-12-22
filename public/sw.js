/* 星火学院托管版 Service Worker：页面网络优先、断网用缓存兜底；带哈希的脚本、图片与模型缓存优先。 */
// REVISION 和 ASSETS 由托管构建注入。按部署路径隔离同源不同站点。
const PREFIX = 'word-arena-hosted:' + self.registration.scope + ':';
const CACHE = PREFIX + REVISION;
const SHELL = ['./index.html', './manifest.webmanifest', ...ASSETS];

self.addEventListener('install', (event) => {
  // 任一启动资源失败都保留旧版本，避免离线入口与脚本版本错配。
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL.map(path => new Request(path, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  // 音频分段请求（Range）不进缓存，交给浏览器直连。
  if (req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(
      // 新版 HTML 随对应 SW 安装，在线导航不单独替换旧版离线入口。
      fetch(req).catch(() => caches.match('./index.html', { cacheName: CACHE }))
    );
    return;
  }
  event.respondWith(
    caches.match(req, { cacheName: CACHE }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
    )
  );
});
