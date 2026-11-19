import { Toast } from '../../../components/Toast.js';

export const RESOLUCION_COBRO_OPCIONES = [
    {
        key: 'TALLER',
        label: 'Taller',
        desc: 'Cobro a taller',
        iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 20h20M4 20V10l6 4V10l6 4V4h4v16"/></svg>`,
        plantilla: 'Lamentamos informarle que, de acuerdo con nuestras políticas internas de calidad y control de procesos, así como con los lineamientos establecidos en los acuerdos contractuales entre las partes, es necesario proceder con el cobro correspondiente al faltante identificado en la presente novedad.\n\nEste proceso se encuentra alineado con las condiciones de nuestra relación comercial, las cuales contemplan que cualquier faltante, inconsistencia o incumplimiento en las especificaciones técnicas acordadas debe ser reportado dentro de un plazo máximo de 24 horas o 1 día hábil posterior a la recepción del material. En caso contrario, se aplican las medidas administrativas y compensatorias definidas en nuestro reglamento.\n\nAgradecemos de antemano su comprensión y colaboración. Asimismo, aprovechamos para reiterar la importancia del reporte oportuno de novedades, ya que esto nos permite gestionar de manera más ágil las soluciones, optimizar la operación y continuar fortaleciendo la calidad de nuestros procesos conjuntos, en beneficio de ambas partes.'
    },
    {
        key: 'MANO_A_MANO',
        label: 'Mano a Mano',
        desc: 'Compensación directa sin cobro',
        iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4"/></svg>`,
        plantilla: 'Nos complace informarle que la presente novedad ha sido resuelta de manera satisfactoria mediante un proceso de compensación directa, sin generar cargos adicionales a su operación. El material correspondiente se encuentra disponible para su retiro en nuestras instalaciones, en el horario de atención establecido de 7:10 a.m. a 4:43 p.m., de lunes a viernes.\n\nEsta modalidad de resolución refleja nuestro compromiso con la agilidad operativa y la construcción de relaciones comerciales basadas en la confianza mutua. Agradecemos su disposición para coordinar el retiro del material en el menor tiempo posible, contribuyendo así a la continuidad de los procesos productivos.'
    },
    {
        key: 'LINEA',
        label: 'Línea',
        desc: 'Línea de producción interna',
        iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M6 9v6m3 3h6"/></svg>`,
        plantilla: 'Tras realizar el análisis técnico correspondiente, hemos determinado que la situación reportada tuvo su origen en nuestra línea de producción interna. En consecuencia, y en cumplimiento de nuestros protocolos de calidad y responsabilidad operativa, hemos procedido a implementar las acciones correctivas necesarias de manera inmediata.\n\nLos ajustes requeridos han sido gestionados íntegramente por nuestro equipo técnico, sin generar impacto en sus procesos ni costos adicionales para su operación. Esta resolución se enmarca dentro de nuestro compromiso con la excelencia en la manufactura y la mejora continua de nuestros estándares de producción.\n\nAgradecemos su reporte oportuno, el cual nos permite identificar oportunidades de mejora y garantizar la continuidad de la calidad en nuestros productos.'
    },
    {
        key: 'REFERENCIA',
        label: 'Referencia',
        desc: 'Especificación de referencia',
        iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>`,
        plantilla: 'Después de efectuar la revisión técnica detallada del caso, hemos identificado que la inconsistencia reportada está directamente relacionada con las especificaciones de la referencia en cuestión. Esta situación ha sido abordada mediante la actualización de los parámetros técnicos y la implementación de los ajustes necesarios en nuestros sistemas de control de calidad.\n\nTodas las correcciones han sido gestionadas internamente por nuestro departamento técnico, sin afectar sus tiempos de entrega ni generar costos adicionales a su operación. Este tipo de intervenciones forma parte de nuestro proceso de mejora continua y actualización de fichas técnicas, garantizando la precisión en las especificaciones de nuestros productos.\n\nValoramos su colaboración al reportar esta situación, lo cual contribuye al fortalecimiento de nuestros procesos de desarrollo y control de referencias.'
    },
    {
        key: 'FICHA',
        label: 'Ficha Técnica',
        desc: 'Actualización técnica/ficha',
        iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
        plantilla: 'Una vez realizado el análisis exhaustivo de la novedad reportada, confirmamos que la situación está vinculada con la información contenida en la ficha técnica del producto. En respuesta a ello, hemos procedido a realizar las actualizaciones y correcciones pertinentes en la documentación técnica, así como en los sistemas de control de producción asociados.\n\nLas modificaciones implementadas han sido gestionadas completamente por nuestro equipo de ingeniería y calidad, sin impactar sus procesos operativos ni generar cargos a su cuenta. Esta acción se enmarca dentro de nuestro compromiso con la precisión documental y la estandarización de nuestros procesos técnicos.\n\nAgradecemos su atención al detalle y su reporte oportuno, elementos fundamentales para mantener la integridad de nuestra información técnica y la calidad de nuestros productos.'
    },
    {
        key: 'ENTREGA',
        label: 'Entrega',
        desc: 'Proceso logístico/distribución',
        iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>`,
        plantilla: 'Tras la investigación correspondiente, hemos determinado que la situación reportada se originó durante el proceso de entrega y distribución del material. En consecuencia, y de acuerdo con nuestros protocolos de responsabilidad logística, hemos implementado las medidas correctivas necesarias para resolver la incidencia de manera efectiva.\n\nLos ajustes y compensaciones requeridos han sido gestionados íntegramente por nuestro departamento de logística y operaciones, sin afectar sus tiempos de producción ni generar costos adicionales a su operación. Esta resolución refleja nuestro compromiso con la excelencia en el servicio y la responsabilidad en cada etapa de la cadena de suministro.\n\nValoramos su comunicación oportuna, la cual nos permite fortalecer nuestros controles logísticos y garantizar la integridad del material en todo momento.'
    },
    {
        key: 'PERSONALIZADO',
        label: 'Personalizado',
        desc: 'Redactar resolución particular',
        iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`,
        plantilla: ''
    }
];

export class ResolucionCobroModal {
    /**
     * @param {Object} options
     * @param {HTMLElement} options.container
     * @param {Function} options.onConfirm - async ({ novedad, cobro, comentarios }) => void
     * @param {Function} [options.onCancel] - ({ novedad, selectEl }) => void
     */
    constructor({ container, onConfirm, onCancel = null }) {
        this.container = container;
        this.onConfirm = onConfirm;
        this.onCancel = onCancel;

        this.currentNovedad = null;
        this.currentSelectEl = null;
        this.selectedCobro = null;
        this.isSubmitting = false;

        this._renderBase();
    }

    _renderBase() {
        let backdrop = this.container.querySelector('#res-cobro-backdrop');
        if (!backdrop) {
            backdrop = document.createElement('div');
            backdrop.id = 'res-cobro-backdrop';
            backdrop.className = 'f-modal-backdrop res-cobro-backdrop';
            backdrop.innerHTML = `
                <div class="f-modal-sheet res-cobro-modal">
                    <!-- Header estándar -->
                    <div class="f-sheet-header">
                        <div class="f-sheet-pill"></div>
                        <div class="f-sheet-title-row">
                            <div class="f-sheet-title-icon" style="background:#eef2ff;color:#3F51B5;">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M9 11l3 3L22 4"/>
                                    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
                                </svg>
                            </div>
                            <div style="flex:1;min-width:0;">
                                <h3 class="f-sheet-title">Finalizar Novedad</h3>
                                <p class="f-sheet-subtitle" id="res-cobro-sub">Selecciona el tipo de cobro y confirma la resolución</p>
                            </div>
                            <button type="button" class="icon-btn" id="res-btn-close-cobro" aria-label="Cerrar">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                                    <line x1="18" y1="6" x2="6" y2="18"></line>
                                    <line x1="6" y1="6" x2="18" y2="18"></line>
                                </svg>
                            </button>
                        </div>
                    </div>

                    <!-- Body -->
                    <div class="f-sheet-body" style="padding:4px 0 0;display:flex;flex-direction:column;gap:14px;overflow-y:auto;">
                        <!-- Selector Tipo de Cobro -->
                        <div>
                            <label class="res-cobro-section-label">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                    <polygon points="12 2 2 7 12 12 22 7 12 2"/>
                                    <polyline points="2 17 12 22 22 17"/>
                                    <polyline points="2 12 12 17 22 12"/>
                                </svg>
                                Tipo de resolución<span style="color:#ef4444;">*</span>
                            </label>
                            <div class="res-cobro-grid" id="res-cobro-grid">
                                ${RESOLUCION_COBRO_OPCIONES.map(op => `
                                    <button type="button" class="res-cobro-card-btn" data-cobro="${op.key}">
                                        <div class="res-cobro-btn-icon">
                                            ${op.iconSvg}
                                        </div>
                                        <div class="res-cobro-btn-texts">
                                            <span class="res-cobro-btn-title">${op.label}</span>
                                            <span class="res-cobro-btn-desc">${op.desc}</span>
                                        </div>
                                        <div class="res-cobro-radio-dot"></div>
                                    </button>
                                `).join('')}
                            </div>
                        </div>

                        <!-- Comentarios y Plantilla -->
                        <div>
                            <label class="res-cobro-section-label" style="margin-bottom:6px;" for="res-cobro-comentarios">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                                </svg>
                                Comentarios de Resolución <span style="color:#ef4444;">*</span>
                            </label>
                            <textarea id="res-cobro-comentarios" class="res-cobro-textarea" rows="6"
                                placeholder="Seleccione una opción arriba para cargar la plantilla oficial, o redacte los detalles..."></textarea>
                        </div>
                    </div>

                    <!-- Footer estándar como los demás modales -->
                    <div class="f-sheet-footer">
                        <button type="button" class="f-btn-secondary" id="res-btn-cancel-cobro">Cancelar</button>
                        <button type="button" class="f-btn-primary" id="res-btn-confirm-finalizar">
                            <span id="res-btn-confirm-text">Finalizar Novedad</span>
                        </button>
                    </div>
                </div>
            `;
            this.container.appendChild(backdrop);
            this._bindEvents(backdrop);
        }
    }

    _bindEvents(backdrop) {
        backdrop.querySelector('#res-btn-close-cobro')?.addEventListener('click', () => this.cancel());
        backdrop.querySelector('#res-btn-cancel-cobro')?.addEventListener('click', () => this.cancel());

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) this.cancel();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && backdrop.classList.contains('visible')) {
                this.cancel();
            }
        });

        // Click en tarjetas de cobro
        const grid = backdrop.querySelector('#res-cobro-grid');
        grid?.addEventListener('click', (e) => {
            const btn = e.target.closest('.res-cobro-card-btn');
            if (!btn) return;
            const cobroKey = btn.dataset.cobro;
            this._selectCobro(cobroKey);
        });

        // Botón confirmar
        backdrop.querySelector('#res-btn-confirm-finalizar')?.addEventListener('click', async () => {
            await this._handleConfirm();
        });
    }

    _selectCobro(key) {
        this.selectedCobro = key;
        const backdrop = this.container.querySelector('#res-cobro-backdrop');
        if (!backdrop) return;

        // Actualizar estado visual de los botones
        backdrop.querySelectorAll('.res-cobro-card-btn').forEach(btn => {
            btn.classList.toggle('selected', btn.dataset.cobro === key);
        });

        // Buscar plantilla
        const opt = RESOLUCION_COBRO_OPCIONES.find(o => o.key === key);
        const textarea = backdrop.querySelector('#res-cobro-comentarios');

        if (textarea && opt) {
            if (key === 'PERSONALIZADO') {
                if (!textarea.value || RESOLUCION_COBRO_OPCIONES.some(o => o.key !== 'PERSONALIZADO' && o.plantilla === textarea.value)) {
                    textarea.value = '';
                }
                textarea.placeholder = 'Escriba aquí los términos y acuerdos de la resolución personalizada...';
                textarea.focus();
            } else {
                textarea.value = opt.plantilla;
            }
        }
    }

    open(novedad, selectEl) {
        this.currentNovedad = novedad;
        this.currentSelectEl = selectEl;
        this.selectedCobro = null;
        this.isSubmitting = false;

        // Inmediatamente mantener el select visible en la tarjeta en el estado real de la novedad
        if (selectEl && novedad) {
            selectEl.value = novedad.estado;
        }

        const backdrop = this.container.querySelector('#res-cobro-backdrop');
        if (!backdrop) return;

        // Subtítulo breve y limpio
        const sub = backdrop.querySelector('#res-cobro-sub');
        if (sub) {
            sub.textContent = 'Selecciona el tipo de cobro y confirma la resolución';
        }

        const textarea = backdrop.querySelector('#res-cobro-comentarios');
        if (textarea) {
            textarea.value = novedad.comentarios || '';
        }

        // Limpiar selección previa
        backdrop.querySelectorAll('.res-cobro-card-btn').forEach(btn => btn.classList.remove('selected'));

        // Resetear botón de confirmación
        const confirmBtn = backdrop.querySelector('#res-btn-confirm-finalizar');
        const confirmText = backdrop.querySelector('#res-btn-confirm-text');
        if (confirmBtn) confirmBtn.disabled = false;
        if (confirmText) confirmText.textContent = 'Finalizar Novedad';

        backdrop.classList.add('visible', 'active');
    }

    cancel() {
        if (this.isSubmitting) return;
        const nov = this.currentNovedad;
        const sel = this.currentSelectEl;
        this.close(false);
        if (typeof this.onCancel === 'function') {
            this.onCancel({ novedad: nov, selectEl: sel });
        }
    }

    close(isConfirmed = false) {
        const backdrop = this.container.querySelector('#res-cobro-backdrop');
        if (backdrop) backdrop.classList.remove('visible', 'active');
        if (!isConfirmed && this.currentSelectEl && this.currentNovedad) {
            this.currentSelectEl.value = this.currentNovedad.estado;
        }
        this.currentNovedad = null;
        this.currentSelectEl = null;
        this.selectedCobro = null;
        this.isSubmitting = false;
    }

    async _handleConfirm() {
        if (this.isSubmitting) return;

        const backdrop = this.container.querySelector('#res-cobro-backdrop');
        if (!backdrop) return;

        if (!this.selectedCobro) {
            Toast.warning('Por favor seleccione un Tipo de Cobro / Causa de Resolución.');
            return;
        }

        const textarea = backdrop.querySelector('#res-cobro-comentarios');
        const comentarios = (textarea?.value || '').trim();

        if (!comentarios) {
            Toast.warning('Por favor complete los comentarios de resolución.');
            if (textarea) textarea.focus();
            return;
        }

        const confirmBtn = backdrop.querySelector('#res-btn-confirm-finalizar');
        const confirmText = backdrop.querySelector('#res-btn-confirm-text');
        this.isSubmitting = true;

        if (confirmBtn) confirmBtn.disabled = true;
        if (confirmText) confirmText.textContent = 'Finalizando...';

        try {
            if (typeof this.onConfirm === 'function') {
                await this.onConfirm({
                    novedad: this.currentNovedad,
                    cobro: this.selectedCobro,
                    comentarios,
                    selectEl: this.currentSelectEl
                });
            }
            this.close(true);
        } catch (err) {
            console.error('[ResolucionCobroModal] Error confirmando resolución:', err);
            Toast.error(err.message || 'Error al finalizar la novedad');
            if (confirmBtn) confirmBtn.disabled = false;
            if (confirmText) confirmText.textContent = 'Finalizar Novedad';
            this.isSubmitting = false;
        }
    }
}
