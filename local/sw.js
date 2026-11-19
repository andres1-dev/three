// ================================================================
// sw.js — Service Worker para Web Push Notifications
// CALIDAD PWA · Versión 1.0
//
// Responsabilidades:
//   1. Recibir eventos `push` y mostrar notificaciones del OS
//   2. Manejar `notificationclick` para abrir/navegar la app
//   3. Limpiar notificaciones antiguas del mismo tag
// ================================================================

const CACHE_NAME = 'calidad-push-v1';

// ── Instalación: activar inmediatamente sin esperar ──────────────
self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

// ── Push: mostrar notificación nativa del OS ─────────────────────
self.addEventListener('push', (event) => {
    console.log('[SW:push] Evento push recibido');

    let data = {};
    try {
        data = event.data?.json() ?? {};
        console.log('[SW:push] Payload parseado:', JSON.stringify(data));
    } catch (_) {
        data = { title: 'Calidad', body: event.data?.text() ?? 'Nueva notificación' };
        console.log('[SW:push] Payload no-JSON, texto plano:', data.body);
    }

    const title = data.title || 'Calidad';
    const options = {
        body:      data.body      || '',
        icon:      data.icon      || '/assets/icons/favicon.png',
        badge:     data.badge     || '/assets/icons/favicon.png',
        tag:       data.tag       || 'calidad-general',
        renotify:  true,
        requireInteraction: false,
        silent:    false,
        vibrate:   [200, 100, 200],
        data: {
            url:        data.url        || '/index.html#apps',
            type:       data.data?.type || 'general',
            idNovedad:  data.data?.idNovedad || null,
        }
    };

    console.log('[SW:push] Título:', title, '| Tag:', options.tag, '| Type:', options.data.type);

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true })
            .then((clientList) => {
                console.log('[SW:push] Clientes encontrados:', clientList.length);
                if (clientList.length > 0) {
                    clientList.forEach((c, i) => {
                        console.log(`[SW:push] Cliente ${i}: visibility=${c.visibilityState} url=${c.url.slice(0, 50)}`);
                    });
                }

                const hasVisible = clientList.some(
                    (c) => c.visibilityState === 'visible' &&
                           new URL(c.url).origin === self.location.origin
                );

                console.log('[SW:push] App visible:', hasVisible, '| type:', data.data?.type, '| suprimir:', hasVisible && data.data?.type !== 'test');

                if (hasVisible && data.data?.type !== 'test') {
                    console.log('[SW:push] SUPRIMIDO — app visible y no es test');
                    return;
                }

                console.log('[SW:push] Llamando showNotification...');
                return self.registration.showNotification(title, options)
                    .then(() => console.log('[SW:push] showNotification OK'))
                    .catch(err => console.error('[SW:push] showNotification ERROR:', err));
            })
            .catch(err => console.error('[SW:push] matchAll ERROR:', err))
    );
});

// ── NotificationClick: abrir o enfocar la app ────────────────────
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    const targetUrl = event.notification.data?.url || '/index.html#apps';
    const fullUrl   = new URL(targetUrl, self.location.origin).href;

    event.waitUntil(
        self.clients
            .matchAll({ type: 'window', includeUncontrolled: true })
            .then((clientList) => {
                // Si la app ya está abierta en alguna pestaña → enfocar y navegar
                for (const client of clientList) {
                    const clientOrigin = new URL(client.url).origin;
                    if (clientOrigin === self.location.origin && 'focus' in client) {
                        // Enviar mensaje al cliente para que navegue internamente
                        client.postMessage({
                            type: 'PUSH_NAVIGATE',
                            url:  targetUrl,
                        });
                        return client.focus();
                    }
                }
                // App cerrada → abrir nueva ventana
                if (self.clients.openWindow) {
                    return self.clients.openWindow(fullUrl);
                }
            })
    );
});

// ── NotificationClose: telemetría opcional (no bloquea) ──────────
self.addEventListener('notificationclose', () => {
    // Espacio para analytics si se necesita en el futuro
});
