/* ==========================================================================
   SoundService.js — Servicio de sonidos sintetizados para la app
   
   Capa: CORE / SERVICES (Arquitectura Hexagonal)
   
   Reemplaza los archivos MP3 (inicio.mp3, chat.mp3, estado.mp3) por
   sonidos sintetizados vía Web Audio API, usando el catálogo de 120
   sonidos definido en SoundCatalog.js.
   
   Sonidos funcionales:
   - INICIO:  se reproduce al cargar la sesión         → 'sistema-listo-v2'
   - CHAT:    nuevo mensaje de chat                    → 'mensaje'
   - ESTADO:  cambio de estado / notificación          → 'cristal'
   ========================================================================== */

import { getSoundById, SOUND_ROLES } from '../domain/sounds/SoundCatalog.js';

const SOUND_PREFS_KEY = 'busint_sound_prefs';

export class SoundService {
    constructor() {
        /** @type {AudioContext|null} */
        this._audioCtx = null;
        /** @type {GainNode|null} */
        this._masterGain = null;

        this._audioUnlocked = false;
        this._soundEnabled = true;

        /** Volumen maestro (0-1) */
        this._volume = 1.0;

        this._init();
    }

    /* ══════════════════════════════════════════════════════════════════════
       Inicialización
       ══════════════════════════════════════════════════════════════════════ */
    _init() {
        // Cargar preferencias del usuario
        try {
            const prefs = localStorage.getItem(SOUND_PREFS_KEY);
            if (prefs) {
                const parsed = JSON.parse(prefs);
                this._soundEnabled = parsed.enabled !== false;
                if (parsed.volume != null) this._volume = parsed.volume;
            }
        } catch (_) { /* noop */ }

        // Desbloqueo pasivo en el primer gesto real del usuario
        const unlock = () => {
            this._unlockAudio();
            if (typeof document !== 'undefined') {
                document.removeEventListener('pointerdown', unlock);
                document.removeEventListener('touchstart', unlock);
                document.removeEventListener('click', unlock);
                document.removeEventListener('keydown', unlock);
            }
        };

        if (typeof document !== 'undefined') {
            document.addEventListener('pointerdown', unlock, { passive: true });
            document.addEventListener('touchstart', unlock, { passive: true });
            document.addEventListener('click', unlock, { passive: true });
            document.addEventListener('keydown', unlock, { passive: true });
        }
    }

    /* ══════════════════════════════════════════════════════════════════════
       Audio Context (lazy init + resume dentro de gesto)
       ══════════════════════════════════════════════════════════════════════ */
    /**
     * Indica si el navegador reconoce una activación REAL del usuario en este
     * instante (gesto físico: tap, click, tecla). Evita crear el AudioContext
     * desde eventos sintéticos, donde Chrome bloquea el audio y emite el
     * warning "The AudioContext was not allowed to start".
     * @returns {boolean}
     */
    _hasUserActivation() {
        if (typeof navigator === 'undefined' || !navigator.userActivation) return true;
        return navigator.userActivation.isActive === true;
    }

    _getAudioContext({ requireActivation = false } = {}) {
        if (!this._audioCtx) {
            const Ctx = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
            if (!Ctx) return null;
            if (requireActivation && !this._hasUserActivation()) return null;
            try {
                this._audioCtx = new Ctx();
                this._masterGain = this._audioCtx.createGain();
                this._masterGain.gain.value = this._volume * 1.5;
                this._masterGain.connect(this._audioCtx.destination);
            } catch (_) {
                return null;
            }
        }
        return this._audioCtx;
    }

    /* ══════════════════════════════════════════════════════════════════════
       Desbloquear audio (iOS/Android)
       ══════════════════════════════════════════════════════════════════════ */
    async _unlockAudio() {
        // Solo se crea/reanuda el contexto dentro de un gesto real del usuario.
        // Si el evento no otorga activación (sintético o posterior al gesto),
        // se difiere a la próxima interacción válida para no disparar el warning
        // de autoplay de Chrome.
        if (!this._hasUserActivation()) return;

        this._audioUnlocked = true;

        const ctx = this._getAudioContext();
        if (ctx && ctx.state === 'suspended') {
            try { await ctx.resume(); } catch (_) {}
        }
    }

    /* ══════════════════════════════════════════════════════════════════════
       Reproducir un sonido del catálogo por ID
       ══════════════════════════════════════════════════════════════════════ */

    /**
     * Reproduce un sonido sintetizado del catálogo inmediatamente.
     * @param {string} soundId — ID del sonido en el catálogo
     * @returns {Promise<boolean>}
     */
    async play(soundId) {
        if (!this._soundEnabled) return false;

        const sound = getSoundById(soundId);
        if (!sound) return false;

        const ctx = this._getAudioContext({ requireActivation: true });
        if (!ctx || !this._masterGain) return false;

        // iOS Safari: el AudioContext arranca en 'suspended' y ctx.currentTime
        // permanece en 0 hasta que el resume completa. Si programamos osciladores
        // antes del resume, se programan en tiempo pasado y nunca suenan.
        // Solución: esperar el resume antes de invocar sound.play().
        if (ctx.state === 'suspended') {
            if (!this._hasUserActivation()) return false;
            try { await ctx.resume(); } catch (_) { return false; }
        }

        try {
            sound.play(ctx, this._masterGain);
            return true;
        } catch (_) {
            return false;
        }
    }

    /**
     * Reproduce un sonido por su rol semántico (SOUND_ROLES).
     * @param {string} role — Clave del rol (ej: 'INICIO', 'CHAT', 'ESTADO')
     * @returns {Promise<boolean>}
     */
    playRole(role) {
        const soundId = SOUND_ROLES[role];
        if (!soundId) return Promise.resolve(false);
        return this.play(soundId);
    }

    /* ══════════════════════════════════════════════════════════════════════
       Sonidos específicos — API pública
       ══════════════════════════════════════════════════════════════════════ */

    /** Sonido de nuevo mensaje de chat */
    playChat() {
        this.play(SOUND_ROLES.CHAT);
    }

    /** Sonido de cambio de estado / notificación */
    playState() {
        this.play(SOUND_ROLES.ESTADO);
    }

    /* ══════════════════════════════════════════════════════════════════════
       Volumen y Preferencias
       ══════════════════════════════════════════════════════════════════════ */

    setVolume(value) {
        this._volume = Math.max(0, Math.min(2, value));
        if (this._masterGain) {
            this._masterGain.gain.value = this._volume * 1.5;
        }
        this._savePrefs();
    }

    get volume() {
        return this._volume;
    }

    toggle(enabled) {
        this._soundEnabled = enabled !== false;
        this._savePrefs();
    }

    get enabled() {
        return this._soundEnabled;
    }

    _savePrefs() {
        try {
            localStorage.setItem(
                SOUND_PREFS_KEY,
                JSON.stringify({
                    enabled: this._soundEnabled,
                    volume: this._volume
                })
            );
        } catch (_) {}
    }
}
