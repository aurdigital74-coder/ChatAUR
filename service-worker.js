
/* ============================================================
   ChatAUR — PREMIUM SERVICE WORKER
   Version 6.0.0
   Developed by AUR Digital

   Features:
   - App shell caching
   - Offline fallback
   - Network-first HTML navigation
   - Cache-first local assets
   - Automatic cache cleanup
   - Safe API request handling
   - Automatic service worker updates
   ============================================================ */

"use strict";

const SW_VERSION = "6.0.0";

const CACHE_PREFIX = "chataur";

const STATIC_CACHE = `${CACHE_PREFIX}-static-${SW_VERSION}`;
const DYNAMIC_CACHE = `${CACHE_PREFIX}-dynamic-${SW_VERSION}`;

const APP_SHELL = [
    "./",
    "./index.html",
    "./style.css",
    "./script.js",
    "./manifest.json",
    "./logo-light.png",
    "./logo-dark.png",
    "./assets/icon-192.png",
    "./assets/icon-512.png",
    "./assets/apple-touch-icon.png"
];

const OFFLINE_PAGE = "./index.html";

const MAX_DYNAMIC_ENTRIES = 60;


/* ============================================================
   01. INSTALL
   ============================================================ */

self.addEventListener("install", event => {

    event.waitUntil(
        (async () => {

            const cache = await caches.open(STATIC_CACHE);

            await Promise.allSettled(
                APP_SHELL.map(async url => {

                    try {

                        const response = await fetch(url, {
                            cache: "reload"
                        });

                        if (response.ok && response.type === "basic") {
                            await cache.put(url, response);
                        }

                    } catch (error) {

                        console.warn(
                            "ChatAUR cache skipped:",
                            url
                        );

                    }

                })
            );

            await self.skipWaiting();

        })()
    );

});


/* ============================================================
   02. ACTIVATE
   ============================================================ */

self.addEventListener("activate", event => {

    event.waitUntil(
        (async () => {

            const keys = await caches.keys();

            await Promise.all(

                keys
                    .filter(key =>
                        key.startsWith(CACHE_PREFIX) &&
                        ![
                            STATIC_CACHE,
                            DYNAMIC_CACHE
                        ].includes(key)
                    )
                    .map(key => caches.delete(key))

            );

            await self.clients.claim();

        })()
    );

});


/* ============================================================
   03. REQUEST FILTER
   ============================================================ */

function isSameOrigin(url) {

    return url.origin === self.location.origin;

}


function isAPIRequest(url) {

    return (
        url.pathname.includes("/api/") ||
        url.hostname.includes("workers.dev")
    );

}


function isStaticAsset(request) {

    return (
        request.destination === "style" ||
        request.destination === "script" ||
        request.destination === "image" ||
        request.destination === "font" ||
        /\.(css|js|png|jpg|jpeg|webp|svg|ico|woff2?)$/i.test(
            new URL(request.url).pathname
        )
    );

}


/* ============================================================
   04. CACHE MANAGEMENT
   ============================================================ */

async function saveDynamicResponse(request, response) {

    if (!response || !response.ok || response.type !== "basic") {
        return;
    }

    const cache = await caches.open(DYNAMIC_CACHE);

    await cache.put(request, response.clone());

    const keys = await cache.keys();

    if (keys.length > MAX_DYNAMIC_ENTRIES) {

        await cache.delete(keys[0]);

    }

}


/* ============================================================
   05. NETWORK-FIRST NAVIGATION
   ============================================================ */

async function handleNavigation(request) {

    try {

        const response = await fetch(request);

        if (response.ok && response.type === "basic") {

            const cache = await caches.open(STATIC_CACHE);

            await cache.put(
                OFFLINE_PAGE,
                response.clone()
            );

        }

        return response;

    } catch (error) {

        const cached =
            await caches.match(request) ||
            await caches.match(OFFLINE_PAGE);

        if (cached) {
            return cached;
        }

        return new Response(
            "ChatAUR is currently unavailable offline.",
            {
                status: 503,
                headers: {
                    "Content-Type": "text/plain; charset=utf-8"
                }
            }
        );

    }

}


/* ============================================================
   06. CACHE-FIRST STATIC ASSETS
   ============================================================ */

async function handleStaticAsset(request) {

    const cached = await caches.match(request);

    if (cached) {
        return cached;
    }

    try {

        const response = await fetch(request);

        if (response.ok && response.type === "basic") {

            await saveDynamicResponse(
                request,
                response
            );

        }

        return response;

    } catch (error) {

        return new Response(
            "",
            {
                status: 503,
                statusText: "Asset unavailable offline"
            }
        );

    }

}


/* ============================================================
   07. FETCH HANDLER
   ============================================================ */

self.addEventListener("fetch", event => {

    const request = event.request;

    if (request.method !== "GET") {
        return;
    }

    const url = new URL(request.url);

    if (!isSameOrigin(url)) {
        return;
    }

    // Never cache AI requests or API responses.

    if (isAPIRequest(url)) {
        return;
    }

    // HTML page navigation.

    if (request.mode === "navigate") {

        event.respondWith(
            handleNavigation(request)
        );

        return;
    }

    // Local application resources.

    if (isStaticAsset(request)) {

        event.respondWith(
            handleStaticAsset(request)
        );

    }

});


/* ============================================================
   08. UPDATE MESSAGE
   ============================================================ */

self.addEventListener("message", event => {

    if (!event.data) {
        return;
    }

    if (event.data.type === "SKIP_WAITING") {

        self.skipWaiting();

    }

});


/* ============================================================
   09. BACKGROUND UPDATE CHECK
   ============================================================ */

self.addEventListener("periodicsync", event => {

    if (event.tag === "chataur-update") {

        event.waitUntil(
            self.registration.update()
        );

    }

});


/* ============================================================
   END — ChatAUR SERVICE WORKER
   ============================================================ */
