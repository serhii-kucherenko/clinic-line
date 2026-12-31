/**
 * A browser only gives a page several processor cores when the page arrives with
 * two headers. A plain web host can't send them, so this small service worker adds them.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (new URL(request.url).origin !== location.origin) return;
  if (request.mode !== "navigate" && request.destination !== "worker") return;
  event.respondWith(
    fetch(request).then((response) => {
      if (!response.ok) return response;
      const headers = new Headers(response.headers);
      headers.set("Cross-Origin-Opener-Policy", "same-origin");
      headers.set("Cross-Origin-Embedder-Policy", "require-corp");
      return new Response(response.body, { status: response.status, headers });
    }),
  );
});
