/* ============================================================
   app.js — Controlador principal del módulo Novedad Pública
   Maneja la vista activa:
   - Si la URL contiene ?id= (o ?track=), muestra el Seguimiento.
   - De lo contrario, muestra exclusivamente el Formulario de Registro.
   ============================================================ */

window.npApp = {
    view: 'reportar',

    init() {
        const params = new URLSearchParams(window.location.search);
        const id = (params.get('id') || params.get('track') || '').trim();

        if (id) {
            this.switchTab('seguimiento', id, false);
        } else {
            this.switchTab('reportar', null, false);
        }

        document.getElementById('btnVolverAlFormulario')?.addEventListener('click', () => {
            this.switchTab('reportar');
        });

        window.addEventListener('popstate', () => {
            const currentParams = new URLSearchParams(window.location.search);
            const currentId = (currentParams.get('id') || currentParams.get('track') || '').trim();
            if (currentId) {
                this.switchTab('seguimiento', currentId, false);
            } else {
                this.switchTab('reportar', null, false);
            }
        });
    },

    switchTab(tab, idNovedad = null, updateUrl = true) {
        this.view = tab;
        const viewReportar = document.getElementById('view-reportar');
        const viewSeguimiento = document.getElementById('view-seguimiento');
        const headerTitle = document.getElementById('headerMainTitle');
        const headerSub = document.getElementById('headerSubtitle');

        if (tab === 'reportar') {
            viewReportar?.classList.remove('hidden');
            viewSeguimiento?.classList.add('hidden');

            if (headerTitle) headerTitle.textContent = 'Reporte de Novedades';
            if (headerSub) headerSub.textContent = 'GRUPO TDM';

            if (updateUrl) {
                const url = new URL(window.location.href);
                url.searchParams.delete('id');
                url.searchParams.delete('track');
                window.history.pushState({}, '', url.pathname + (url.search ? url.search : ''));
            }

            try { cleanupRealtime(); } catch (_) {}
        } else {
            viewReportar?.classList.add('hidden');
            viewSeguimiento?.classList.remove('hidden');

            if (headerTitle) headerTitle.textContent = 'Seguimiento de Novedad';

            const activeId = idNovedad || '';
            if (activeId) {
                if (headerSub) headerSub.textContent = activeId;
                if (updateUrl) {
                    const url = new URL(window.location.href);
                    url.searchParams.set('id', activeId);
                    window.history.pushState({}, '', url.pathname + url.search);
                }
                loadTracking(activeId);
            } else {
                if (headerSub) headerSub.textContent = 'GRUPO TDM';
            }
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    window.npApp.init();
});
