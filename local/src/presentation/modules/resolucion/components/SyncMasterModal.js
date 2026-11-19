import { Toast } from '../../../components/Toast.js';

/**
 * SyncMasterModal.js
 * Modal para validar y sincronizar campos técnicos faltantes entre una Novedad y el lote Master.
 */
export class SyncMasterModal {
    /**
     * @param {Object} options
     * @param {HTMLElement} options.container
     * @param {import('../../../core/usecases/resolucion/SyncNovedadMasterUseCase.js').SyncNovedadMasterUseCase} options.syncNovedadMasterUseCase
     * @param {Function} [options.onSuccess]
     */
    constructor({ container, syncNovedadMasterUseCase, onSuccess = null }) {
        this.container = container;
        this.syncNovedadMasterUseCase = syncNovedadMasterUseCase;
        this.onSuccess = onSuccess;
        this.currentNovedad = null;
        this.missingData = null;

        this._renderBase();
    }

    _renderBase() {
        let backdrop = this.container.querySelector('#res-sync-backdrop');
        if (!backdrop) {
            backdrop = document.createElement('div');
            backdrop.id = 'res-sync-backdrop';
            backdrop.className = 'res-chat-backdrop';
            backdrop.innerHTML = `
                <div class="res-chat-modal" style="max-height:450px;">
                    <div class="res-chat-header">
                        <div class="res-chat-title-wrap">
                            <span class="res-chat-title">Sincronizar con Master</span>
                            <span class="res-chat-sub" id="res-sync-sub">Actualizar campos técnicos</span>
                        </div>
                        <button type="button" class="icon-btn" id="res-btn-close-sync" aria-label="Cerrar">
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                                <line x1="18" y1="6" x2="6" y2="18"></line>
                                <line x1="6" y1="6" x2="18" y2="18"></line>
                            </svg>
                        </button>
                    </div>

                    <div class="res-chat-body" id="res-sync-body" style="background:#ffffff;">
                        <p style="font-size:0.84rem;color:#334155;margin:0 0 12px;">
                            Se han detectado los siguientes datos disponibles en la base técnica <b>Master</b> para completar esta novedad:
                        </p>
                        <div id="res-sync-diffs" style="display:flex;flex-direction:column;gap:8px;"></div>
                    </div>

                    <div class="res-chat-footer" style="justify-content:flex-end;gap:10px;">
                        <button type="button" class="res-btn-action" id="res-btn-cancel-sync">Cancelar</button>
                        <button type="button" class="res-btn-action" id="res-btn-apply-sync" style="background:#2563eb;color:#ffffff;border-color:#2563eb;">
                            Aplicar Sincronización
                        </button>
                    </div>
                </div>
            `;
            this.container.appendChild(backdrop);
            this._bindEvents(backdrop);
        }
    }

    _bindEvents(backdrop) {
        backdrop.querySelector('#res-btn-close-sync')?.addEventListener('click', () => this.close());
        backdrop.querySelector('#res-btn-cancel-sync')?.addEventListener('click', () => this.close());
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) this.close();
        });

        backdrop.querySelector('#res-btn-apply-sync')?.addEventListener('click', async () => {
            await this._handleApply();
        });
    }

    open(novedad, missingData) {
        this.currentNovedad = novedad;
        this.missingData = missingData;

        const backdrop = this.container.querySelector('#res-sync-backdrop');
        if (!backdrop) return;

        backdrop.querySelector('#res-sync-sub').textContent = `OP / Lote: ${novedad.op || novedad.lote} — ${novedad.idNovedad}`;
        const diffsEl = backdrop.querySelector('#res-sync-diffs');

        if (diffsEl && missingData) {
            diffsEl.innerHTML = Object.entries(missingData).map(([key, val]) => `
                <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:3px solid #f59e0b;border-radius:6px;padding:8px 12px;display:flex;justify-content:space-between;align-items:center;">
                    <span style="font-size:0.75rem;font-weight:700;color:#64748b;text-transform:uppercase;">${key}</span>
                    <strong style="font-size:0.82rem;color:#0f172a;">${val}</strong>
                </div>
            `).join('');
        }

        backdrop.classList.add('active');
    }

    close() {
        const backdrop = this.container.querySelector('#res-sync-backdrop');
        if (backdrop) backdrop.classList.remove('active');
        this.currentNovedad = null;
        this.missingData = null;
    }

    async _handleApply() {
        if (!this.currentNovedad || !this.missingData) return;

        const btn = this.container.querySelector('#res-btn-apply-sync');
        if (btn) btn.disabled = true;

        try {
            await this.syncNovedadMasterUseCase.execute({
                idNovedad: this.currentNovedad.idNovedad,
                dataMaster: this.missingData
            });

            Toast.success('Novedad sincronizada con Master exitosamente.');
            this.close();
            if (typeof this.onSuccess === 'function') this.onSuccess();
        } catch (err) {
            console.error('[SyncMasterModal] Error sincronizando:', err);
            Toast.error(err.message || 'Error al sincronizar con Master.');
        } finally {
            if (btn) btn.disabled = false;
        }
    }
}
