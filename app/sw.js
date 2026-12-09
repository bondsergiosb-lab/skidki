// Всё — сначала из сети (чтобы новая версия приложения появлялась сразу), без сети — последнее сохранённое.
// Здесь же — ежедневное уведомление в браузере и на iPhone (его присылает scraper/push.py).
const SHELL = "skidki-shell-v11";
const DATA = "skidki-data";
const FILES = ["./", "index.html", "styles.css", "app.js", "manifest.webmanifest", "icons/icon-192.png"];

self.addEventListener("install", e => {
  // cache: "reload" — мимо кэша браузера, иначе в новую версию мог попасть старый app.js
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== DATA).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;  // картинки магазинов не трогаем
  const store = url.pathname.includes("/data/") || url.pathname.endsWith("/push.json") ? DATA : SHELL;
  // no-cache — сверяться с сайтом, а не брать из кэша браузера (страницу открываем по адресу: у запроса-перехода
  // нельзя менять настройки)
  e.respondWith(fetch(e.request.mode === "navigate" ? url.href : e.request, { cache: "no-cache" }).then(r => {
    if (r.ok) {
      const copy = r.clone();  // клонируем сразу: страница может успеть прочитать тело ответа
      caches.open(store).then(c => c.put(e.request, copy));
    }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: store === DATA })));
});

self.addEventListener("push", e => {
  let msg = {};
  try { msg = e.data ? e.data.json() : {}; } catch { msg = { title: e.data.text() }; }
  e.waitUntil(self.registration.showNotification(msg.title || "Знижки для своїх", {
    body: msg.body || "", icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: "hot",
    data: { url: msg.url || "./" },
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "./", self.registration.scope).href;
  const hot = url.includes("#hot=") ? decodeURIComponent(url.split("#hot=")[1]) : null;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    const win = list.find(c => c.url.startsWith(self.registration.scope));
    if (win) {  // приложение уже открыто — показываем горящие в нём
      if (hot !== null) win.postMessage({ hot });
      return win.focus();
    }
    return self.clients.openWindow(url);
  }));
});
