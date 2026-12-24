
/* =========================================================
   ChatAUR — PROGRESSIVE WEB APP SERVICE WORKER
   Version: 2.0.0
   Reliable caching, offline shell and automatic updates
   ========================================================= */

"use strict";

const CACHE_VERSION = "chataur-v2.0.0";

const APP_CACHE = `${CACHE_VERSION}-app`;

const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

const APP_SHELL = [
    "./",
    "./index.html",
    "./style.css",
    "./script.js",
    "./manifest.json",
    "./assets/logo.png",
    "./assets/icon-192.png",
    "./assets/icon-512.png",
    "./assets/apple-touch-icon.png"
];

/* ================= INSTALL ================= */

self.addEventListener("install", event => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(APP_CACHE);

            // Cache available local app files.
            await Promise.all(
                APP_SHELL.map(async path => {
                    try {
                        const response = await fetch(path, {
                            cache: "reload"
                        });

                        if (response.ok) {
                            await cache.put(path, response);
                        }
                    } catch (error) {
                        console.warn(
                            "Unable to cache:",
                            path
                        );
                    }
                })
            );

            await self.skipWaiting();
        })()
    );
});

/* ================= ACTIVATE ================= */

self.addEventListener("activate", event => {
    event.waitUntil(
        (async () => {
            const keys = await caches.keys();

            await Promise.all(
                keys.map(key => {
                    if (
                        key.startsWith("chataur-") &&
                        key !== APP_CACHE &&
                        key !== RUNTIME_CACHE
                    ) {
                        return caches.delete(key);
                    }
                })
            );

            await self.clients.claim();
        })()
    );
});

/* ================= FETCH ================= */

self.addEventListener("fetch", event => {
    const request = event.request;

    if (request.method !== "GET") return;

    const url = new URL(request.url);

    // Never cache AI requests or third-party API responses.
    if (
        url.pathname.startsWith("/api/") ||
        url.hostname.includes("workers.dev")
    ) {
        return;
    }

    // Ignore cross-origin requests.
    if (url.origin !== self.location.origin) {
        return;
    }

    // Navigation: network first, cached app shell fallback.
    if (request.mode === "navigate") {
        event.respondWith(
            (async () => {
                try {
                    const response = await fetch(request);

                    if (response.ok) {
                        const cache = await caches.open(APP_CACHE);

                        await cache.put(
                            "./index.html",
                            response.clone()
                        );
                    }

                    return response;

                } catch (error) {
                    return (
                        await caches.match("./index.html")
                    ) || new Response(
                        `
                        <!DOCTYPE html>
                        <html>
                        <head>
                            <meta charset="UTF-8">
                            <meta name="viewport"
                                  content="width=device-width,initial-scale=1">
                            <title>ChatAUR Offline</title>
                            <style>
                                body {
                                    font-family: Arial,sans-serif;
                                    display:grid;
                                    place-items:center;
                                    min-height:100vh;
                                    margin:0;
                                    background:#f7f7f8;
                                    color:#202123;
                                    text-align:center;
                                }
                                main { padding:25px; }
                            </style>
                        </head>
                        <body>
                            <main>
                                <h1>ChatAUR</h1>
                                <h2>You're offline</h2>
                                <p>Reconnect to the internet and try again.</p>
                                <button onclick="location.reload()">
                                    Retry
                                </button>
                            </main>
                        </body>
                        </html>
                        `,
                        {
                            headers: {
                                "Content-Type": "text/html;charset=utf-8"
                            }
                        }
                    );
                }
            })()
        );

        return;
    }

    // Static resources: cache first, network fallback.
    event.respondWith(
        (async () => {
            const cached = await caches.match(request);

            if (cached) return cached;

            try {
                const response = await fetch(request);

                if (
                    response.ok &&
                    response.type === "basic"
                ) {
                    const cache = await caches.open(RUNTIME_CACHE);

                    await cache.put(
                        request,
                        response.clone()
                    );
                }

                return response;

            } catch (error) {
                return new Response(
                    "This resource is unavailable offline.",
                    {
                        status: 503,
                        headers: {
                            "Content-Type": "text/plain"
                        }
                    }
                );
            }
        })()
    );
});

/* ================= MESSAGE HANDLER ================= */

self.addEventListener("message", event => {
    if (!event.data) return;

    if (event.data.type === "SKIP_WAITING") {
        self.skipWaiting();
    }

    if (event.data.type === "CLEAR_RUNTIME_CACHE") {
        event.waitUntil(
            caches.delete(RUNTIME_CACHE)
        );
    }
});
