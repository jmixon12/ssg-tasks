/* Soundslinger Tasks service worker: push notifications only (adapted from ChoreTrek).
   No offline caching, so a new release is never stuck behind an old copy. */
self.addEventListener('install', function() { self.skipWaiting(); });
self.addEventListener('activate', function(event) { event.waitUntil(self.clients.claim()); });

// Only open addresses inside this app
function safeUrl(url) {
  var scope = self.registration.scope;
  return typeof url === 'string' && url.indexOf(scope) === 0 ? url : scope;
}

self.addEventListener('push', function(event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { title: 'SSG Tasks', body: event.data ? event.data.text() : '' }; }
  var scope = self.registration.scope;
  event.waitUntil(self.registration.showNotification(data.title || 'SSG Tasks', {
    body: data.body || '',
    icon: scope + 'ssg-icon-180.png',
    badge: scope + 'ssg-icon-180.png',
    tag: data.tag || undefined,       // a newer notice about the same task replaces the older one
    renotify: !!data.tag,
    data: { url: safeUrl(data.url) }
  }));
});

// Tapping a notification opens the task: in the app that's already open, or by starting it
self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(windows) {
    for (var i = 0; i < windows.length; i++) {
      if (windows[i].url.indexOf(self.registration.scope) === 0) {
        var w = windows[i];
        return w.focus().then(function() { w.postMessage({ type: 'navigate', url: url }); });
      }
    }
    return self.clients.openWindow(url);
  }));
});
