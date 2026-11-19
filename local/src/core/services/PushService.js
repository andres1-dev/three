/**
 * PushService.js
 * Servicio para gestionar suscripciones Web Push.
 *
 * Flujo:
 *   1. Registrar el Service Worker (/sw.js)
 *   2. Solicitar permiso de notificaciones al usuario
 *   3. Crear PushSubscription con la clave VAPID pública
 *   4. Enviar la suscripción al backend (EF /push-subscriptions)
 *
 * Soporta Android, Windows, macOS e iOS 16.4+ (PWA instalada).
 */

import { ENV } from '../../infrastructure/config/env.js';
import { getSupabaseClient } from '../../infrastructure/supabase/SupabaseClient.js';

export class PushService {
    /** @type {PushService|null} */
    static _instance = null;

    static getInstance() {
        if (!PushService._instance) {
            PushService._instance = new PushService();
        }
        return PushService._instance;
    }

    constructor() {
        this._swRegistration = null;
        this._subscribed = false;
    }

    /**
     * Detecta si el navegador soporta Web Push.
     */
    isSupported() {
        return ('serviceWorker' in navigator) &&
               ('PushManager' in window) &&
               ('Notification' in window);
    }

    /**
     * Detecta si la app está corriendo como PWA instalada (standalone).
     * iOS requiere que la app esté instalada para que el push funcione.
     */
    isStandalone() {
        return window.matchMedia('(display-mode: standalone)').matches ||
               window.navigator?.standalone === true;
    }

    /**
     * Estado actual del permiso de notificaciones.
     */
    getPermissionState() {
        if (!('Notification' in window)) return 'unsupported';
        return Notification.permission; // 'granted' | 'denied' | 'default' | 'unsupported'
    }

    /**
     * Inicializa el servicio: registra SW y suscribe si hay permiso.
     * @param {string} userId — cédula del usuario actual
     */
    async init(userId) {
        if (!this.isSupported()) {
            console.debug('[PushService] Navegador sin soporte para Web Push');
            return false;
        }

        try {
            // 1. Registrar Service Worker (sin suscribir automáticamente)
            this._swRegistration = await navigator.serviceWorker.register('/sw.js', {
                scope: '/',
                updateViaCache: 'none'
            });

            if (this._swRegistration.active === null) {
                await new Promise((resolve) => {
                    const check = () => {
                        if (this._swRegistration?.active) resolve();
                        else setTimeout(check, 100);
                    };
                    check();
                });
            }

            console.debug('[PushService] SW registrado:', this._swRegistration.scope);

            // 2. Verificar si ya existe una suscripción en el navegador (sin crear nueva)
            const existing = await this._swRegistration.pushManager.getSubscription();
            if (existing) {
                this._subscribed = true;
                // Sincronizar con backend (por si la suscripción del navegador no está en BD)
                await this._sendSubscriptionToBackend(existing, userId);
            }

            return true;
        } catch (err) {
            console.error('[PushService] Error al init:', err);
            return false;
        }
    }

    /**
     * Solicita permiso de notificaciones y suscribe al usuario.
     * Debe llamarse en respuesta a un gesto del usuario (click en botón).
     * @param {string} userId
     * @returns {Promise<'granted'|'denied'|'unsupported'>}
     */
    async requestPermissionAndSubscribe(userId) {
        if (!this.isSupported()) return 'unsupported';

        // Asegurar que el SW está registrado
        if (!this._swRegistration) {
            this._swRegistration = await navigator.serviceWorker.register('/sw.js', {
                scope: '/',
                updateViaCache: 'none'
            });
        }

        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
            await this._ensureSubscription(userId);
        }
        return permission;
    }

    /**
     * Envía un push de prueba al usuario actual.
     * Llama a la EF /push-notify con accion TEST.
     */
    async sendTestPush(userId) {
        console.log('[PushService] sendTestPush → userId:', userId);
        try {
            const res = await fetch(`${ENV.FUNCTIONS_URL}/push-notify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'apikey': ENV.SUPABASE_KEY },
                body: JSON.stringify({ accion: 'TEST', userId: String(userId).trim().toUpperCase() })
            });
            console.log('[PushService] Response status:', res.status);
            const json = await res.json();
            console.log('[PushService] Response body:', JSON.stringify(json));
            return json;
        } catch (err) {
            console.error('[PushService] Error en test push:', err);
            return { success: false, error: err.message };
        }
    }

    /**
     * Crea o recupera la PushSubscription y la envía al backend.
     * @param {string} userId
     */
    async _ensureSubscription(userId) {
        if (!this._swRegistration) return;

        // Validar que la VAPID key esté configurada (no sea placeholder)
        if (!ENV.VAPID_PUBLIC_KEY || ENV.VAPID_PUBLIC_KEY.startsWith('VAPID_PUBLIC_KEY')) {
            console.warn('[PushService] VAPID_PUBLIC_KEY no configurada. Reemplazar en env.js');
            return;
        }

        try {
            let subscription = await this._swRegistration.pushManager.getSubscription();

            if (!subscription) {
                const vapidKey = this._urlBase64ToUint8Array(ENV.VAPID_PUBLIC_KEY);
                subscription = await this._swRegistration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: vapidKey
                });
                console.debug('[PushService] Nueva suscripción creada');
            } else {
                console.debug('[PushService] Suscripción existente reutilizada');
            }

            this._subscribed = true;
            await this._sendSubscriptionToBackend(subscription, userId);

        } catch (err) {
            console.error('[PushService] Error al suscribir:', err);
        }
    }

    /**
     * Envía la suscripción al backend (EF /push-subscriptions).
     */
    async _sendSubscriptionToBackend(subscription, userId) {
        const sub = subscription.toJSON();
        if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
            console.warn('[PushService] Suscripción incompleta');
            return;
        }

        const userAgent = navigator.userAgent || '';

        try {
            const client = getSupabaseClient();
            const { data } = await client?.auth?.getSession?.() ?? { data: null };
            const token = data?.session?.access_token;

            const res = await fetch(`${ENV.FUNCTIONS_URL}/push-subscriptions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
                    'apikey': ENV.SUPABASE_KEY
                },
                body: JSON.stringify({
                    accion: 'SAVE',
                    userId: String(userId).trim().toUpperCase(),
                    endpoint: sub.endpoint,
                    p256dh: sub.keys.p256dh,
                    auth: sub.keys.auth,
                    userAgent: userAgent.slice(0, 300)
                })
            });

            const resData = await res.json();
            if (resData?.success) {
                console.debug('[PushService] Suscripción guardada en backend');
            } else {
                console.warn('[PushService] Backend rechazó suscripción:', resData);
            }
        } catch (err) {
            console.error('[PushService] Error al enviar suscripción al backend:', err);
        }
    }

    /**
     * Desuscribe al usuario del push y elimina del backend.
     */
    async unsubscribe() {
        if (!this._swRegistration) return;

        try {
            const subscription = await this._swRegistration.pushManager.getSubscription();
            if (subscription) {
                const sub = subscription.toJSON();

                // Eliminar del backend primero
                try {
                    await fetch(`${ENV.FUNCTIONS_URL}/push-subscriptions`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'apikey': ENV.SUPABASE_KEY },
                        body: JSON.stringify({
                            accion: 'DELETE',
                            endpoint: sub.endpoint
                        })
                    });
                } catch (_) { /* no crítico */ }

                // Desuscribir del navegador
                await subscription.unsubscribe();
            }
            this._subscribed = false;
            console.debug('[PushService] Desuscripción completa');
        } catch (err) {
            console.error('[PushService] Error al desuscribir:', err);
        }
    }

    /**
     * Convierte base64url a Uint8Array (para applicationServerKey).
     */
    _urlBase64ToUint8Array(base64String) {
        const padding = '='.repeat((4 - base64String.length % 4) % 4);
        const base64 = (base64String + padding)
            .replace(/-/g, '+')
            .replace(/_/g, '/');

        const raw = atob(base64);
        const output = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) {
            output[i] = raw.charCodeAt(i);
        }
        return output;
    }

    /**
     * Si el usuario está suscrito actualmente (verifica en el navegador).
     */
    isSubscribed() {
        return this._subscribed;
    }

    /**
     * Verifica el estado real de la suscripción en el navegador.
     */
    async checkSubscription() {
        if (!this._swRegistration) return false;
        const sub = await this._swRegistration.pushManager.getSubscription();
        this._subscribed = !!sub;
        return this._subscribed;
    }
}
