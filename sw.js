/* 기록 수첩 — Service Worker
   Chrome '앱 설치(PWA)' 조건 충족용: install / activate / fetch 이벤트 처리.
   · 화면(문서) 요청: 네트워크 우선 → 실패하면 캐시에 있는 index.html
   · 그 밖의 같은 사이트 파일: 캐시 우선 → 없으면 네트워크(받은 것은 캐시에 저장)
   인터넷이 없어도 마지막으로 연 수첩이 열리고, 온라인일 때는 항상 최신 화면을 받습니다. */

const VERSION = 'daily-note-v2';
const CACHE = `${VERSION}-assets`;

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './stickers/gingham-bow.png',
  './stickers/gingham-tape.png',
  './stickers/strawberry.png',
  './stickers/jam-toast.png',
  './stickers/strawberry-basket.png',
  './stickers/apple-mascot.png',
  './stickers/strawberry-shortcake.png',
  './stickers/strawberry-daifuku.png',
  './stickers/toast-duo.png',
  './stickers/cream-cookie.png',
  './stickers/strawberry-macaron.png',
  './stickers/strawberry-clock.png',
  './stickers/strawberry-milk.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // 한 파일이 실패해도 설치 자체는 끝나도록 개별 처리
      await Promise.all(
        PRECACHE.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
        )
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
      );
      if (self.registration.navigationPreload) {
        try { await self.registration.navigationPreload.disable(); } catch (e) {}
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isDocument =
    req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html');

  if (isDocument) {
    // 네트워크 우선, 오프라인이면 캐시 → 마지막 수단으로 index.html
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req);
          const cache = await caches.open(CACHE);
          cache.put(req, fresh.clone()).catch(() => {});
          return fresh;
        } catch (e) {
          const cache = await caches.open(CACHE);
          const cached =
            (await cache.match(req)) ||
            (await cache.match('./index.html')) ||
            (await cache.match('./'));
          return (
            cached ||
            new Response(
              '<!doctype html><meta charset="utf-8"><title>기록 수첩</title>' +
                '<body style="background:#FBEDE2;color:#3E2027;font-family:system-ui;' +
                'display:flex;align-items:center;justify-content:center;height:100vh;margin:0">' +
                '<p>지금은 오프라인이라 수첩을 열 수 없어요. 연결된 뒤 다시 열어 주세요.</p>',
              { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
            )
          );
        }
      })()
    );
    return;
  }

  // 정적 파일: 캐시 우선
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(req);
      if (cached) {
        // 뒤에서 조용히 최신본으로 갱신
        fetch(req)
          .then((res) => { if (res && res.ok) cache.put(req, res.clone()); })
          .catch(() => {});
        return cached;
      }
      try {
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      } catch (e) {
        return Response.error();
      }
    })()
  );
});

// 새 버전이 준비되면 바로 대기 없이 적용 (다음 새로고침에서 최신 화면)
self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});
