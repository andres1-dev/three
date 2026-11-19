/**
 * NuevaCitaView — Formulario de nueva cita de pedido.
 * Cambios:
 *  - Dropzones reemplazados por capturadores mínimos con ícono check/X
 *  - Curva inline eliminada (ya está en la imagen composite)
 *  - cita-form-body mismo ancho que f-lote-card-wrapper
 *  - Mensaje de compartir mejorado: bajo la imagen, con OP, lote, ref, cant, cuento, taller, cita
 */
import { Toast }            from '../../../components/Toast.js';
import { Store }            from '../../../state/Store.js';
import { LoteSelectorCard } from '../../formularios/components/LoteSelectorCard.js';
import { MediaDropzone }    from '../../formularios/components/MediaDropzone.js';
import { generarImagenCita } from '../utils/generarImagenCita.js';

export class NuevaCitaView {
    constructor({
        container,
        submitUseCase,
        dataService,
        currentUser,
        productoras      = [],
        initialLote      = null,
        onBack,
        onSuccess,
        onSearchLotes       = null,
        onFetchExtensiones  = null,
    }) {
        this.container          = container;
        this.submitUseCase      = submitUseCase;
        this.dataService        = dataService;
        this.currentUser        = currentUser;
        this.productoras        = productoras;
        this.initialLote        = initialLote;
        this.onBack             = onBack;
        this.onSuccess          = onSuccess;
        this.onSearchLotes      = onSearchLotes;
        this.onFetchExtensiones = onFetchExtensiones;

        this.activeLote       = null;
        this.loteSelector     = null;
        this.dropzonePrenda   = null;
        this.dropzoneEtiqueta = null;

        this._previewCanvas = null;
        this._lastBlob      = null;

        this._render();
        this._aplicarLoteInicial();
    }

    /**
     * Precarga la OP recibida por parámetro (botón "Cita" de Mis Reportes):
     * marca el lote activo en el selector y muestra el formulario.
     */
    _aplicarLoteInicial() {
        if (!this.initialLote || !this.loteSelector) return;
        const lote = { ...this.initialLote };
        if (!lote.op && lote.lote) lote.op = lote.lote;
        if (!lote.lote && lote.op) lote.lote = lote.op;
        this.loteSelector.setActiveLote(lote);
        this._onLoteSeleccionado(lote);
    }

    // ─────────────────────────────────────────────────────────────
    //  RENDER
    // ─────────────────────────────────────────────────────────────

    _render() {
        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="cita-btn-back" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Nueva Cita</h1>
                <button type="button" class="icon-btn" id="cita-btn-submit" aria-label="Guardar cita">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                        <polyline points="17 21 17 13 7 13 7 21"/>
                        <polyline points="7 3 7 8 15 8"/>
                    </svg>
                </button>
            </div>

            <!-- Selector de Lote (mismo ancho que el form) -->
            <div id="cita-lote-mount" class="f-mount-section"></div>

            <!-- Formulario principal -->
            <div id="cita-form-body" class="cita-form-body" style="display:none;">

                <!-- FECHA Y HORA -->
                <div class="cita-section-card">
                    <div class="cita-section-label">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                            <rect x="3" y="4" width="18" height="18" rx="2"/>
                            <line x1="16" y1="2" x2="16" y2="6"/>
                            <line x1="8" y1="2" x2="8" y2="6"/>
                            <line x1="3" y1="10" x2="21" y2="10"/>
                        </svg>
                        Día y hora de la cita
                    </div>
                    <div class="cita-datetime-row">
                        <div class="cita-input-group">
                            <label class="f-label" for="cita-fecha">Día <span class="f-required">*</span></label>
                            <input type="date" id="cita-fecha" class="f-input" required />
                        </div>
                        <div class="cita-input-group">
                            <label class="f-label" for="cita-hora">Hora <span class="f-required">*</span></label>
                            <input type="time" id="cita-hora" class="f-input" required />
                        </div>
                    </div>
                </div>

                <!-- FOTOS — captura mínima sin preview individual -->
                <div class="cita-section-card">
                    <div class="cita-section-label">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                            <circle cx="12" cy="13" r="4"/>
                        </svg>
                        Fotos
                    </div>

                    <div class="cita-fotos-row">
                        <!-- Prenda -->
                        <div class="cita-foto-slot" id="cita-slot-prenda">
                            <div class="cita-foto-trigger" id="cita-trigger-prenda">
                                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5">
                                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                                    <circle cx="12" cy="13" r="4"/>
                                </svg>
                                <span>Prenda</span>
                            </div>
                            <div class="cita-foto-ok" id="cita-ok-prenda" style="display:none;">
                                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5">
                                    <polyline points="20 6 9 17 4 12"/>
                                </svg>
                                <span>Prenda</span>
                                <button type="button" class="cita-foto-remove" id="cita-remove-prenda" aria-label="Quitar foto">
                                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5">
                                        <line x1="18" y1="6" x2="6" y2="18"/>
                                        <line x1="6" y1="6" x2="18" y2="18"/>
                                    </svg>
                                </button>
                            </div>
                            <div id="cita-dz-prenda" style="display:none;"></div>
                        </div>

                        <!-- Etiqueta -->
                        <div class="cita-foto-slot" id="cita-slot-etiqueta">
                            <div class="cita-foto-trigger" id="cita-trigger-etiqueta">
                                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5">
                                    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
                                    <line x1="7" y1="7" x2="7.01" y2="7"/>
                                </svg>
                                <span>Etiqueta</span>
                            </div>
                            <div class="cita-foto-ok" id="cita-ok-etiqueta" style="display:none;">
                                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5">
                                    <polyline points="20 6 9 17 4 12"/>
                                </svg>
                                <span>Etiqueta</span>
                                <button type="button" class="cita-foto-remove" id="cita-remove-etiqueta" aria-label="Quitar foto">
                                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5">
                                        <line x1="18" y1="6" x2="6" y2="18"/>
                                        <line x1="6" y1="6" x2="18" y2="18"/>
                                    </svg>
                                </button>
                            </div>
                            <div id="cita-dz-etiqueta" style="display:none;"></div>
                        </div>
                    </div>
                </div>

                <!-- VISTA PREVIA IMAGEN COMPOSITE -->
                <div class="cita-section-card" id="cita-preview-section" style="display:none;">
                    <div class="cita-section-label">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                            <rect x="3" y="3" width="18" height="18" rx="2"/>
                            <circle cx="8.5" cy="8.5" r="1.5"/>
                            <polyline points="21 15 16 10 5 21"/>
                        </svg>
                        Vista previa
                        <button type="button" class="cita-preview-refresh" id="cita-preview-refresh" title="Regenerar">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="23 4 23 10 17 10"/>
                                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
                            </svg>
                        </button>
                    </div>
                    <div class="cita-preview-wrap" id="cita-preview-wrap">
                        <div class="cita-preview-loading" id="cita-preview-loading">
                            <span class="f-spinner"></span>
                        </div>
                        <img id="cita-preview-img" class="cita-preview-img" style="display:none;" alt="Vista previa" />
                    </div>
                </div>

                <div style="height:40px;"></div>
            </div>
        `;

        this._montarLoteSelector();
        this._montarDropzones();
        this._bindEvents();
        this._setFechaDefault();
    }

    // ─────────────────────────────────────────────────────────────
    //  LOTE SELECTOR
    // ─────────────────────────────────────────────────────────────

    _montarLoteSelector() {
        const mount = this.container.querySelector('#cita-lote-mount');
        if (!mount) return;

        this.loteSelector = new LoteSelectorCard({
            container: mount,
            productoras: this.productoras,
            selectedProductora: '',
            showProductoraFilter: false,
            onSearchLotes: this.onSearchLotes,
            onFetchExtensiones: this.onFetchExtensiones,
            onExtensionesLoaded: (lote) => {
                if (this.activeLote && lote) {
                    this.activeLote.extensiones = lote.extensiones || [];
                    this._actualizarPreviewSiProcede();
                }
            },
            onSelectLote: (lote) => this._onLoteSeleccionado(lote)
        });
    }

    _onLoteSeleccionado(lote) {
        this.activeLote = lote;
        const formBody = this.container.querySelector('#cita-form-body');
        if (!lote) { if (formBody) formBody.style.display = 'none'; return; }
        if (formBody) formBody.style.display = 'flex';
        this._actualizarPreviewSiProcede();
    }

    // ─────────────────────────────────────────────────────────────
    //  DROPZONES (ocultos, activados por los slots)
    // ─────────────────────────────────────────────────────────────

    _montarDropzones() {
        const dzP = this.container.querySelector('#cita-dz-prenda');
        const dzE = this.container.querySelector('#cita-dz-etiqueta');

        if (dzP) {
            this.dropzonePrenda = new MediaDropzone({
                container: dzP,
                maxFiles: 1,
                onChange: (files) => {
                    this._updateSlotUI('prenda', files.length > 0);
                    this._actualizarPreviewSiProcede();
                }
            });
            // Ocultar botón de galería — solo cámara
            dzP.querySelector('#btn-dropzone-gallery')?.parentElement?.removeChild(
                dzP.querySelector('#btn-dropzone-gallery')
            );
        }
        if (dzE) {
            this.dropzoneEtiqueta = new MediaDropzone({
                container: dzE,
                maxFiles: 1,
                onChange: (files) => {
                    this._updateSlotUI('etiqueta', files.length > 0);
                    this._actualizarPreviewSiProcede();
                }
            });
            dzE.querySelector('#btn-dropzone-gallery')?.parentElement?.removeChild(
                dzE.querySelector('#btn-dropzone-gallery')
            );
        }
    }

    /**
     * Muestra el estado del slot: trigger (vacío) o ok (con foto + X).
     */
    _updateSlotUI(cual, tieneImagen) {
        const trigger = this.container.querySelector(`#cita-trigger-${cual}`);
        const ok      = this.container.querySelector(`#cita-ok-${cual}`);
        if (!trigger || !ok) return;

        if (tieneImagen) {
            trigger.style.display = 'none';
            ok.style.display      = 'flex';
        } else {
            trigger.style.display = 'flex';
            ok.style.display      = 'none';
        }
    }

    /**
     * Abre solo la cámara del dropzone oculto.
     */
    _abrirCaptura(cual) {
        const dzEl = this.container.querySelector(`#cita-dz-${cual}`);
        const btnCamara = dzEl?.querySelector('#btn-dropzone-camera');
        if (btnCamara) {
            btnCamara.click();
        } else {
            // Fallback: si por alguna razón no existe el botón de cámara, abrir galería
            dzEl?.querySelector('#btn-dropzone-gallery')?.click();
        }
    }

    _removerFoto(cual) {
        const dz = cual === 'prenda' ? this.dropzonePrenda : this.dropzoneEtiqueta;
        dz?.clear();
        // Forzar actualización visual inmediatamente (clear() no dispara onChange)
        this._updateSlotUI(cual, false);
        // Re-vincular el botón X por si el DOM se regeneró
        const btnRemove = this.container.querySelector(`#cita-remove-${cual}`);
        if (btnRemove) {
            // Clonar para eliminar listeners previos y re-vincular
            const newBtn = btnRemove.cloneNode(true);
            btnRemove.parentNode.replaceChild(newBtn, btnRemove);
            newBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this._removerFoto(cual);
            });
        }
        this._actualizarPreviewSiProcede();
    }

    // ─────────────────────────────────────────────────────────────
    //  PREVIEW IMAGEN COMPOSITE
    // ─────────────────────────────────────────────────────────────

    _getFileSrc(dropzone) {
        const files = dropzone?.getFiles() || [];
        if (!files.length) return null;
        const f = files[0];
        return f.url || (f.base64 ? `data:${f.mimeType || 'image/jpeg'};base64,${f.base64}` : null);
    }

    _actualizarPreviewSiProcede() {
        const srcP = this._getFileSrc(this.dropzonePrenda);
        const srcE = this._getFileSrc(this.dropzoneEtiqueta);
        const sec  = this.container.querySelector('#cita-preview-section');

        if (!srcP || !srcE || !this.activeLote) {
            if (sec) sec.style.display = 'none';
            return;
        }
        if (sec) sec.style.display = 'block';
        this._generarPreview();
    }

    async _generarPreview() {
        const loadEl = this.container.querySelector('#cita-preview-loading');
        const imgEl  = this.container.querySelector('#cita-preview-img');
        if (loadEl) loadEl.style.display = 'flex';
        if (imgEl)  imgEl.style.display  = 'none';

        try {
            const lote        = this.activeLote || {};
            const fotoPrenda   = (this.dropzonePrenda?.getFiles()   || [])[0] || null;
            const fotoEtiqueta = (this.dropzoneEtiqueta?.getFiles() || [])[0] || null;

            const result = await generarImagenCita({
                op:            lote.op || lote.lote || '',
                referencia:    lote.referencia || '',
                planta:        lote.planta || '',
                productora:    lote.nombreProductora || lote.productora || '',
                genero:        lote.genero || '',
                proceso:       lote.proceso || '',
                cantidadTotal: Number(lote.cantidad || 0),
                auditor:       this.currentUser?.displayName || this.currentUser?.nombre || '',
                fechaCita:     this.container.querySelector('#cita-fecha')?.value || '',
                horaCita:      this.container.querySelector('#cita-hora')?.value || '',
                fotoPrenda,
                fotoEtiqueta,
                extensiones:   lote.extensiones || [],
                escala:        window.devicePixelRatio > 1 ? 2 : 1.5
            });

            this._previewCanvas = result.canvas;
            this._lastBlob      = result.blob;

            if (imgEl) { imgEl.src = result.dataUrl; imgEl.style.display = 'block'; }
        } catch (err) {
            console.warn('[NuevaCitaView] preview error:', err);
        } finally {
            if (loadEl) loadEl.style.display = 'none';
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  FECHA DEFAULT
    // ─────────────────────────────────────────────────────────────

    _setFechaDefault() {
        const inputFecha = this.container.querySelector('#cita-fecha');
        const inputHora  = this.container.querySelector('#cita-hora');
        const ahora      = new Date();
        const pad        = (n) => String(n).padStart(2, '0');
        // Fecha LOCAL (no UTC) para evitar saltos de día en Colombia (UTC-5)
        const hoy        = `${ahora.getFullYear()}-${pad(ahora.getMonth() + 1)}-${pad(ahora.getDate())}`;

        // Día: siempre HOY. `min` deshabilita días anteriores en el selector.
        if (inputFecha) {
            inputFecha.min   = hoy;
            inputFecha.value = hoy;
        }

        // Hora: hora EXACTA actual, sin redondear.
        if (inputHora) {
            inputHora.value = `${pad(ahora.getHours())}:${pad(ahora.getMinutes())}`;
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  EVENTOS
    // ─────────────────────────────────────────────────────────────

    _bindEvents() {
        this.container.querySelector('#cita-btn-back')?.addEventListener('click', () => {
            if (typeof this.onBack === 'function') this.onBack();
        });

        this.container.querySelector('#cita-btn-submit')?.addEventListener('click', () => {
            this._handleSubmit();
        });

        // Slots de fotos — abrir captura al hacer clic en trigger
        this.container.querySelector('#cita-trigger-prenda')?.addEventListener('click', () => {
            this._abrirCaptura('prenda');
        });
        this.container.querySelector('#cita-trigger-etiqueta')?.addEventListener('click', () => {
            this._abrirCaptura('etiqueta');
        });

        // Quitar foto
        this.container.querySelector('#cita-remove-prenda')?.addEventListener('click', (e) => {
            e.stopPropagation();
            this._removerFoto('prenda');
        });
        this.container.querySelector('#cita-remove-etiqueta')?.addEventListener('click', (e) => {
            e.stopPropagation();
            this._removerFoto('etiqueta');
        });

        // Regenerar preview al cambiar fecha/hora
        ['#cita-fecha', '#cita-hora'].forEach(sel => {
            this.container.querySelector(sel)?.addEventListener('change', () => {
                this._actualizarPreviewSiProcede();
            });
        });

        this.container.querySelector('#cita-preview-refresh')?.addEventListener('click', () => {
            this._generarPreview();
        });
    }

    // ─────────────────────────────────────────────────────────────
    //  SUBMIT
    // ─────────────────────────────────────────────────────────────

    async _handleSubmit() {
        if (!this.activeLote) { Toast.warning('Selecciona una OP primero.'); return; }

        const fechaCita = this.container.querySelector('#cita-fecha')?.value;
        const horaCita  = this.container.querySelector('#cita-hora')?.value;

        if (!fechaCita) { Toast.warning('Ingresa el día de la cita.'); return; }
        if (!horaCita)  { Toast.warning('Ingresa la hora de la cita.'); return; }

        // Bloqueo de fechas anteriores a HOY (el selector ya las deshabilita,
        // esto cubre valores puestos a mano o formularios abiertos de un día
        // anterior).
        const _hoy = new Date();
        const _pad = (n) => String(n).padStart(2, '0');
        const hoyStr = `${_hoy.getFullYear()}-${_pad(_hoy.getMonth() + 1)}-${_pad(_hoy.getDate())}`;
        if (String(fechaCita) < hoyStr) {
            Toast.warning('La fecha de la cita no puede ser anterior a hoy.');
            return;
        }

        const fotosPrenda   = this.dropzonePrenda?.getFiles()   || [];
        const fotosEtiqueta = this.dropzoneEtiqueta?.getFiles() || [];

        if (!fotosPrenda.length)   { Toast.warning('Captura la foto de la prenda.');            return; }
        if (!fotosEtiqueta.length) { Toast.warning('Captura la foto de la etiqueta / precio.'); return; }

        // Generar composite si no hay preview aún
        let blob = this._lastBlob;
        const lote = this.activeLote;
        const user = this.currentUser || Store.getState().currentUser;

        if (!blob) {
            try {
                const result = await generarImagenCita({
                    op:            lote.op || lote.lote || '',
                    referencia:    lote.referencia || '',
                    planta:        lote.planta || '',
                    productora:    lote.nombreProductora || lote.productora || '',
                    genero:        lote.genero || '',
                    proceso:       lote.proceso || '',
                    cantidadTotal: Number(lote.cantidad || 0),
                    auditor:       user?.displayName || user?.nombre || '',
                    fechaCita,
                    horaCita,
                    fotoPrenda:   fotosPrenda[0],
                    fotoEtiqueta: fotosEtiqueta[0],
                    extensiones:  lote.extensiones || [],
                    escala: 1.5
                });
                blob = result.blob;
                this._lastBlob = blob;
            } catch (_) { /* composite opcional */ }
        }

        let compositeBase64 = null;
        if (blob) {
            compositeBase64 = await new Promise(resolve => {
                const reader = new FileReader();
                reader.onload = () => resolve((reader.result || '').split(',')[1] || '');
                reader.readAsDataURL(blob);
            });
        }

        const payload = {
            lote:             lote.lote || lote.op,
            op:               lote.op || lote.lote,
            planta:           lote.planta || '',
            referencia:       lote.referencia || '',
            proceso:          lote.proceso || '',
            genero:           lote.genero || '',
            tejido:           lote.tejido || '',
            descripcion:      lote.descripcion || lote.tipoPrenda || '',
            cantidadTotal:    lote.cantidad || 0,
            cuento:           lote.cuento || lote.modulo || lote.linea || '',
            productora:       lote.idProductora || lote.productora || '',
            idProductora:     lote.idProductora || lote.productora || '',
            nombreProductora: lote.nombreProductora || '',
            fechaSalida:      lote.fechaSalida || lote.salida || '',
            fechaEntrega:     lote.fechaEntrega || lote.entrada || '',
            fechaCita,
            horaCita,
            fotoPrenda:       fotosPrenda[0]   || null,
            fotoEtiqueta:     fotosEtiqueta[0] || null,
            imagenComposite:  compositeBase64 ? {
                base64: compositeBase64, mimeType: 'image/jpeg',
                fileName: `cita_op${lote.op || lote.lote}.jpg`
            } : null,
            extensiones:      lote.extensiones || [],
            auditor:          user?.displayName || user?.nombre || '',
            email:            user?.email || user?.correo || ''
        };

        const btn = this.container.querySelector('#cita-btn-submit');
        if (btn) { btn.disabled = true; btn.classList.add('is-loading'); }

        try {
            const res = await this.submitUseCase.execute(payload);
            Toast.success(res?.message || 'Cita guardada correctamente.');
            if (typeof this.onSuccess === 'function') this.onSuccess(res);
        } catch (err) {
            Toast.error(err.message || 'Error al guardar la cita.');
        } finally {
            if (btn) { btn.disabled = false; btn.classList.remove('is-loading'); }
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  LIMPIAR
    // ─────────────────────────────────────────────────────────────

    _limpiar() {
        this.activeLote     = null;
        this._lastBlob      = null;
        this._citaGuardada  = null;
        this._previewCanvas = null;

        this.dropzonePrenda?.clear();
        this.dropzoneEtiqueta?.clear();
        this._updateSlotUI('prenda',   false);
        this._updateSlotUI('etiqueta', false);

        const formBody = this.container.querySelector('#cita-form-body');
        if (formBody) formBody.style.display = 'none';

        const accionesEl = this.container.querySelector('#cita-acciones-post');
        if (accionesEl) accionesEl.style.display = 'none';

        const previewSec = this.container.querySelector('#cita-preview-section');
        if (previewSec) previewSec.style.display = 'none';

        this.loteSelector?.setActiveLote(null);
        this._setFechaDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    unmount() {
        this.dropzonePrenda   = null;
        this.dropzoneEtiqueta = null;
        this.loteSelector     = null;
        this._lastBlob        = null;
    }
}
