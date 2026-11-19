/**
 * Store Reactivo Ligero (Observer / Pub-Sub)
 * Maneja el estado global sin librerías pesadas y sin contaminar window.
 */
class AppStore {
    constructor() {
        this.state = {
            currentUser: null,
            currentRoute: 'apps',
            themePalette: localStorage.getItem('calidad2_palette') || 'Azul',
            iconConfig: this._loadIconConfig(),
            fallbackConfig: this._loadFallbackConfig(),
            isLoading: false,
            notificationsCount: 0
        };
        this.listeners = new Map();
    }

    _loadIconConfig() {
        try {
            return JSON.parse(localStorage.getItem('calidad2_icon_config') || '{}');
        } catch (_) {
            return {};
        }
    }

    _loadFallbackConfig() {
        try {
            return JSON.parse(localStorage.getItem('calidad_fallback_config') || '{"master":true,"calidad":true,"metricas":true,"mis_reportes":true,"sync":true}');
        } catch (_) {
            return { master: true, calidad: true, metricas: true, mis_reportes: true, sync: true };
        }
    }

    isFallbackEnabled(tipo) {
        const cfg = this.state.fallbackConfig || {};
        if (cfg.master === false) return false;
        if (!tipo) return true;
        return cfg[tipo] !== false;
    }

    setFallbackConfig(newConfig) {
        const current = this.state.fallbackConfig || {};
        const merged = { ...current, ...newConfig };
        try {
            localStorage.setItem('calidad_fallback_config', JSON.stringify(merged));
        } catch (_) {}
        this.setState({ fallbackConfig: merged });
    }

    getState() {
        return { ...this.state };
    }

    get(key) {
        return this.state[key];
    }

    setState(partialState) {
        const prevState = { ...this.state };
        this.state = { ...this.state, ...partialState };

        Object.keys(partialState).forEach(key => {
            if (this.listeners.has(key)) {
                this.listeners.get(key).forEach(cb => cb(this.state[key], prevState[key]));
            }
        });

        if (this.listeners.has('*')) {
            this.listeners.get('*').forEach(cb => cb(this.state, prevState));
        }
    }

    subscribe(key, callback) {
        if (!this.listeners.has(key)) {
            this.listeners.set(key, new Set());
        }
        this.listeners.get(key).add(callback);

        // Retornar función para desuscribirse
        return () => {
            this.listeners.get(key)?.delete(callback);
        };
    }
}

export const Store = new AppStore();
