import { Toast } from '../../../components/Toast.js';
import { appLoaderHtml } from '../../../components/AppLoader.js';
import { MediaDropzone } from '../components/MediaDropzone.js';
import { AqlModal } from '../components/AqlModal.js';
import { SignaturePadModal } from '../components/SignaturePadModal.js';
import { LoteSelectorCard } from '../components/LoteSelectorCard.js';
import { generarTextoPlantillaCalidad } from '../utils/plantillasCalidad.js';
import { ENV } from '../../../../infrastructure/config/env.js';
import { Store } from '../../../state/Store.js';

export class CalidadSubForm {
    /**
     * @param {Object} options
     * @param {HTMLElement} options.container
     * @param {Object} options.activeLote
     * @param {Array} options.lotes
     * @param {Object} options.submitUseCase
     * @param {Object} options.dataService
     * @param {Object} options.currentUser
     * @param {Function} options.onBack
     * @param {Function} options.onSuccess
     */
    constructor({
        container,
        activeLote = null,
        lotes = [],
        productoras = [],
        selectedProductora = '',
        onSearchLotes = null,
        onFetchExtensiones = null,
        onExtensionesLoaded = null,
        submitUseCase,
        dataService = null,
        getCalidadHistorialUseCase = null,
        currentUser = null,
        onBack = null,
        onSuccess = null,
        // ── Modo edición ──
        initialData = null,
        isEdit = false
    }) {
        this.container = container;
        this.activeLote = activeLote;
        this.lotes = lotes;
        this.productoras = productoras;
        this.selectedProductora = selectedProductora;
        this.onSearchLotes = onSearchLotes;
        this.onFetchExtensiones = onFetchExtensiones;
        this.onExtensionesLoaded = onExtensionesLoaded;
        this.submitUseCase = submitUseCase;
        this.dataService = dataService;
        this.getCalidadHistorialUseCase = getCalidadHistorialUseCase;
        this._historialCache = null;   // cache por OP para evitar re-fetches
        this.currentUser = currentUser;
        this.onBack = onBack;
        this.onSuccess = onSuccess;

        // ── Modo edición ──
        this.initialData = initialData;
        this.isEdit = isEdit || !!initialData;
        this.idReporte = initialData?.id_reporte || initialData?.ID || initialData?.id || '';
        // La cita ya no se captura aquí (módulo Citas). Se conserva el valor
        // previo del reporte al editar para no perder el dato histórico.
        this._citaOriginal = initialData?.cita ?? null;

        this.dropzone = null;
        this.loteSelector = null;
        this.novedadesAgregadas = []; // Lista de novedades reportadas en la auditoría
        this.gpsData = { lat: null, lng: null, enabled: null };
        // Firma digital: SVG vectorial capturado con el modal compartido
        // (SignaturePadModal). Es la única fuente de verdad de la firma.
        this.firmaSvg = null;

        this.aqlConfig = {
            nivel: 'II',
            aqlNivel: '4.0',
            muestra: 0,
            ac: 0,
            re: 1,
            letra: 'A'
        };

        // Configuración de búsqueda por defecto (todo oculto hasta cargar desde Supabase)
        this.searchConfig = {
            searchFields: {
                op: true,
                referencia: true,
                planta: true
            },
            filters: {},
            tabs: {
                aql: false,
                curva: false,
                gps: false
            }
        };

        // ── Caché en memoria de TODAS las plantillas (pocos registros) ──
        // Se precargan UNA vez al abrir el formulario para que los modales
        // abran de inmediato (sin fetch por cada clic). Se invalida en
        // crear/eliminar.
        this._plantillasCache = null;      // Array normalizado o null
        this._plantillasLoading = null;    // Promesa en vuelo (evita doble fetch)

        this._render();
        // Precarga en background: no bloquea el render del formulario
        this._precargarPlantillas();

        // Si viene con datos iniciales (modo edición), precargar todos los campos
        if (this.initialData) {
            // Diferir mínimamente para que el LoteSelectorCard termine de montarse
            setTimeout(() => this.populateData(this.initialData), 0);
        }
    }

    setLotes(lotes) {
        this.lotes = lotes || [];
        if (this.loteSelector && typeof this.loteSelector.setLotes === 'function') {
            this.loteSelector.setLotes(this.lotes);
        }
    }

    setProductoras(productoras) {
        this.productoras = productoras || [];
        if (this.loteSelector) {
            if (typeof this.loteSelector.setProductoras === 'function') {
                this.loteSelector.setProductoras(this.productoras);
            }
            // El catálogo de productoras recién llegó (carga async del módulo):
            // si la OP activa aún no resolvió su curva porque la productora venía
            // como NOMBRE y no se pudo convertir a id_productora, reintentar ahora.
            if (this.activeLote && (!Array.isArray(this.activeLote.extensiones) || this.activeLote.extensiones.length === 0)) {
                this.loteSelector._loadExtensiones?.();
            }
        }
    }

    setLote(lote) {
        this.activeLote = lote;
        this._historialCache = null;  // invalidar cache al cambiar OP

        // El banderín Curva siempre visible; _openCurvaModal maneja internamente
        // el caso sin extensiones mostrando Toast si hace falta.

        if (this.loteSelector) {
            this.loteSelector.setActiveLote(lote);
            // Mantener los selects de configuración AQL alineados con la config vigente
            this.loteSelector.setAqlConfig({ nivel: this.aqlConfig.nivel, aqlNivel: this.aqlConfig.aqlNivel });
        }
        const form = this.container.querySelector('#form-calidad-full');
        // El formulario permanece oculto hasta que se seleccione una OP
        if (form) form.style.display = lote ? 'flex' : 'none';
        this._syncLoteDefaultData();
        this._actualizarVisibilidadCondicional();
    }

    /**
     * Aplica al formulario los valores por defecto derivados de la OP seleccionada:
     * la cantidad del lote define el muestreo AQL y la planta la ubicación del mapa.
     */
    _syncLoteDefaultData() {
        this._recalcAQL();
        this._actualizarMapaPlanta();
    }

    _render() {
        // El auditor se muestra por Nombre Completo (viene de Supabase Auth vía Store)
        const auditorName = this.currentUser?.displayName || this.currentUser?.nombre || '';

        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="btn-back-to-hub" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Calidad</h1>
                <button type="button" class="icon-btn" id="btn-submit-calidad-final" aria-label="Guardar auditoría" title="Guardar auditoría">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                        <polyline points="17 21 17 13 7 13 7 21"></polyline>
                        <polyline points="7 3 7 8 15 8"></polyline>
                    </svg>
                </button>
            </div>

            <!-- ── Banderines de sección ── -->
            <div class="cal-banner-tabs" id="cal-banner-tabs">
                <button type="button" class="cal-bnr cal-bnr-datos" id="bnr-datos" aria-label="Datos del lote">Datos</button>
                <button type="button" class="cal-bnr cal-bnr-aql" id="bnr-aql" aria-label="Parámetros AQL">AQL</button>
                <button type="button" class="cal-bnr cal-bnr-loc" id="bnr-loc" aria-label="Localización GPS">GPS</button>
                <button type="button" class="cal-bnr cal-bnr-curva" id="bnr-curva" aria-label="Curva de producción">Curva</button>
                <button type="button" class="cal-bnr cal-bnr-firma" id="bnr-firma" aria-label="Firma del auditor">Firma</button>
            </div>

            <!-- Selector de Lote Integrado -->
            <div id="cal-lote-mount" class="f-mount-section"></div>

            <form id="form-calidad-full" class="f-subform-body" style="display:none;">
                <!-- 1. LOCALIZACIÓN GPS Y MAPA (Oculto - ahora en pestaña colapsada GPS) -->
                <div class="f-section-title" style="display:none;">
                    <span class="pill-num">1</span>
                    <span>Localización GPS en Planta</span>
                </div>

                <!-- Estado visible del GPS (mini mapa bloqueado) - Solo se muestra si hay datos -->
                <div id="cal-gps-section" class="f-form-group" style="margin-top: 20px; display: none;">
                    <label class="f-label">Localización GPS</label>
                    <div id="cal-gps-container" class="f-gps-preview-container" style="position: relative; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0; min-height: 120px; background: white;">
                        <div id="cal-gps-map" class="f-gps-map" style="display: none; position: relative; height: 120px;">
                            <iframe id="cal-gps-iframe" class="f-map-iframe" style="width: 100%; height: 100%; border: none; pointer-events: none;"></iframe>
                            <div class="f-gps-coords-badge" style="position: absolute; bottom: 8px; left: 8px; background: rgba(255,255,255,0.95); padding: 4px 8px; border-radius: 4px; font-size: 11px; color: #64748b; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
                                <span id="cal-gps-coords">3.4500, -76.5200</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="f-gps-container" style="display:none;">
                    <div class="f-gps-header">
                        <div class="f-gps-status-box">
                            <span class="f-gps-dot active" id="gps-dot"></span>
                            <span class="f-gps-text" id="gps-status-label">Obteniendo señal GPS...</span>
                        </div>
                        <div class="f-gps-actions">
                            <button type="button" class="f-btn-refresh-gps" id="btn-refresh-gps" title="Actualizar ubicación">
                                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2">
                                    <polyline points="23 4 23 10 17 10"></polyline>
                                    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
                                </svg>
                            </button>
                        </div>
                    </div>

                    <!-- Contenedor del Mapa Visual -->
                    <div id="mapa-calidad-frame-wrap" class="f-map-wrap">
                        <div id="map-placeholder" class="f-map-loading">
                            <span class="f-spinner"></span>
                            <span>Cargando mapa de ubicación...</span>
                        </div>
                    </div>
                </div>

                <!-- 2. AUDITOR Y TIPO DE VISITA -->
                <div class="f-form-group">
                    <label class="f-label">Auditor <span class="req">*</span></label>
                    <div class="cal-input-wrap">
                        <input type="text" id="cal-email" class="f-input cal-email-locked" value="${auditorName}" placeholder="Nombre del auditor" required disabled />
                        <span class="cal-lock-icon">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                            </svg>
                        </span>
                    </div>
                </div>

                <div class="f-form-group">
                    <label class="f-label">Tipo de Visita <span class="req">*</span></label>
                    <select id="cal-tipo-visita" class="f-select" required>
                        <option value="">Seleccionar...</option>
                        <option value="AUDITORIA">AUDITORÍA</option>
                        <option value="RONDA">RONDA</option>
                        <option value="CONTRAMUESTRA">CONTRAMUESTRA</option>
                        <option value="SEGUIMIENTO">SEGUIMIENTO</option>
                    </select>
                </div>

                <!-- 3. CONCLUSIÓN + BOTÓN RECHAZAR PROCESO ANTERIOR -->
                <div class="f-form-group" style="margin-top: 16px;">
                    <div class="f-label-row">
                        <label class="f-label">Conclusión <span class="req">*</span></label>
                        <button type="button" class="f-btn-tool-inline" id="btn-rechazar-proc-ant" style="display:none;">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
                            <span>Rechazar Proceso Anterior</span>
                        </button>
                    </div>
                    <select id="cal-conclusion" class="f-select" required>
                        <option value="">Seleccionar...</option>
                        <option value="APROBADO">APROBADO</option>
                        <option value="RECHAZADO">RECHAZADO</option>
                        <option value="PAUSADO">PAUSADO</option>
                    </select>
                </div>

                <!-- 4. RECHAZO DE PROCESO ANTERIOR (oculto inicialmente) -->
                <div id="cal-proc-ant-section" style="display:none;">
                    <div class="f-form-group">
                        <label class="f-label">Proceso rechazado <span class="req">*</span></label>
                        <select id="cal-proc-ant-proceso" class="f-select">
                            <option value="">Seleccionar...</option>
                            <option value="CONFECCION">CONFECCIÓN</option>
                            <option value="CORTE">CORTE</option>
                            <option value="ESTAMPADO">ESTAMPADO</option>
                            <option value="BORDADO">BORDADO</option>
                            <option value="OJAL Y BOTON">OJAL Y BOTÓN</option>
                            <option value="BOTONADO">BOTONADO</option>
                            <option value="TRANSFER">TRANSFER</option>
                            <option value="OJALETE">OJALETE</option>
                            <option value="APLIQUE">APLIQUE</option>
                            <option value="RESORTADO">RESORTADO</option>
                            <option value="FUSIONADO">FUSIONADO</option>
                            <option value="LAVADO">LAVADO</option>
                            <option value="TERMINACION">TERMINACIÓN</option>
                            <option value="EMPAQUE">EMPAQUE</option>
                            <option value="OTROS">OTROS</option>
                        </select>
                    </div>
                    <div class="f-form-group">
                        <label class="f-label">Observaciones del rechazo <span class="req">*</span></label>
                        <textarea id="cal-proc-ant-obs" class="f-textarea" rows="3" placeholder="Describa el motivo del rechazo del proceso anterior..."></textarea>
                    </div>
                </div>

                <!-- 3. DESTINO DEL LOTE (Visible solo si es AUDITORIA y APROBADO) -->
                <div id="cal-destino-section" style="display:none;">
                    <div class="f-form-group">
                        <label class="f-label">Destino <span class="req">*</span></label>
                        <select id="cal-destino-tipo" class="f-select" required>
                            <option value="">Seleccionar...</option>
                            <option value="CDI">CDI (Centro de Distribución)</option>
                            <option value="PROCESO">Otro Proceso / Taller</option>
                        </select>
                    </div>

                    <div class="f-form-group" id="cal-destino-proceso-wrap" style="display:none;">
                        <label class="f-label">Proceso de Destino</label>
                        <select id="cal-destino-proceso" class="f-select">
                            <option value="">Seleccionar...</option>
                            <option value="CONFECCION">CONFECCIÓN</option>
                            <option value="ESTAMPADO">ESTAMPADO</option>
                            <option value="OJAL Y BOTON">OJAL Y BOTÓN</option>
                            <option value="BOTONADO">BOTONADO</option>
                            <option value="TRANSFER">TRANSFER</option>
                            <option value="OJALETE">OJALETE</option>
                            <option value="APLIQUE">APLIQUE</option>
                            <option value="RESORTADO">RESORTADO</option>
                            <option value="FUSIONADO">FUSIONADO</option>
                            <option value="LAVADO">LAVADO</option>
                            <option value="OTROS">OTROS (Especificar...)</option>
                        </select>
                    </div>

                    <div class="f-form-group" id="cal-destino-otro-wrap" style="display:none;">
                        <label class="f-label">Especifique el Otro Proceso</label>
                        <input type="text" id="cal-destino-otro-text" class="f-input" placeholder="Nombre del proceso de destino..." />
                    </div>

                    <div class="f-form-group" id="cal-destino-planta-wrap" style="display:none;">
                        <label class="f-label">¿A qué planta / taller se envía?</label>
                        <input type="text" id="cal-destino-planta-input" class="f-input" placeholder="Nombre de la planta o taller..." />
                    </div>

                    <!-- La fecha/hora de la cita ya NO se captura aquí: se gestiona en el módulo Citas -->
                </div>

                <!-- 6. AVANCE DE PRODUCCIÓN (Visible solo en RONDA y CONTRAMUESTRA) -->
                <!-- Obligatorio en RONDA, opcional en CONTRAMUESTRA -->
                <div id="cal-avance-section" style="display:none; margin-top: 16px;">
                    <div class="f-form-group">
                        <div class="f-range-advanced">
                            <div class="f-range-top-row">
                                <span class="lbl">Avance: <span class="req" id="cal-avance-req" style="display:none;">*</span></span>
                                <span class="val" id="cal-avance-badge">0%</span>
                            </div>
                            <input type="range" id="cal-slider-avance" min="0" max="100" step="5" value="0" class="f-range-track" />
                            <div class="f-range-ticks">
                                <span>0%</span>
                                <span>25%</span>
                                <span>50%</span>
                                <span>75%</span>
                                <span>100%</span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- SECCIÓN RONDA: Fecha de Compromiso -->
                <div id="cal-ronda-section" style="display:none; margin-top:16px;">
                    <div class="f-visit-section-header">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                        Datos de Ronda
                    </div>
                    <div class="f-form-group" style="margin-top:12px;">
                        <label class="f-label">Fecha de Compromiso <span class="req">*</span></label>
                        <input type="date" id="cal-ronda-compromiso" class="f-input" />
                        <span class="f-input-hint">Fecha en que la planta se compromete a entregar el lote.</span>
                    </div>
                </div>

                <!-- SECCIÓN CONTRAMUESTRA: Paqueteo, Etiqueta, Marquilla, Placa, Sesgos, Costuras, Medidas, Atraques, Hilos -->
                <div id="cal-contra-section" style="display:none; margin-top:16px;">
                    <div class="f-visit-section-header">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
                        Datos de Contramuestra
                    </div>

                    <!-- Paqueteo con botón plantillas (OBLIGATORIO) -->
                    <div class="f-form-group" style="margin-top:12px;">
                        <div class="f-label-row">
                            <label class="f-label">Instrucción de Paqueteo <span class="req">*</span></label>
                            <button type="button" class="f-btn-tool-inline" id="btn-plantillas-paqueteo">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                <span>Plantillas</span>
                            </button>
                        </div>
                        <textarea id="cal-contra-paqueteo" class="f-textarea" rows="2" placeholder="Instrucción de paqueteo para la planta..."></textarea>
                    </div>

                    <!-- Etiqueta con botón plantillas (OBLIGATORIO) -->
                    <div class="f-form-group">
                        <div class="f-label-row">
                            <label class="f-label">Ubicación de Etiqueta <span class="req">*</span></label>
                            <button type="button" class="f-btn-tool-inline" id="btn-plantillas-etiqueta">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                <span>Plantillas</span>
                            </button>
                        </div>
                        <textarea id="cal-contra-etiqueta" class="f-textarea" rows="2" placeholder="Instrucción de ubicación de etiqueta..."></textarea>
                    </div>

                    <!-- Marquilla -->
                    <div class="f-form-group">
                        <div class="f-label-row">
                            <label class="f-label">Ubicación de Marquilla</label>
                            <button type="button" class="f-btn-tool-inline" id="btn-plantillas-marquilla">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                <span>Plantillas</span>
                            </button>
                        </div>
                        <textarea id="cal-contra-marquilla" class="f-textarea" rows="2" placeholder="Ej: Escote posterior centrada"></textarea>
                    </div>

                    <!-- Placa -->
                    <div class="f-form-group">
                        <div class="f-label-row">
                            <label class="f-label">Ubicación de Placa</label>
                            <button type="button" class="f-btn-tool-inline" id="btn-plantillas-placa">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                <span>Plantillas</span>
                            </button>
                        </div>
                        <textarea id="cal-contra-placa" class="f-textarea" rows="2" placeholder="Ej: Delantero Izquierdo sobre pretina"></textarea>
                    </div>

                    <!-- Sesgos -->
                    <div class="f-form-group">
                        <div class="f-label-row">
                            <label class="f-label">Sesgos</label>
                            <button type="button" class="f-btn-tool-inline" id="btn-plantillas-sesgos">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                <span>Plantillas</span>
                            </button>
                        </div>
                        <textarea id="cal-contra-sesgos" class="f-textarea" rows="2" placeholder="Ej: Collarin a una aguja..."></textarea>
                    </div>

                    <!-- Hilos e Hilazas -->
                    <div class="f-form-group">
                        <div class="f-label-row">
                            <label class="f-label">Hilos e Hilazas</label>
                            <button type="button" class="f-btn-tool-inline" id="btn-plantillas-hilos" style="display:none;">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                <span>Plantillas</span>
                            </button>
                        </div>
                        <div class="f-locked-field">
                            <textarea id="cal-contra-hilos" class="f-textarea" rows="2" placeholder="Ej: Tono a Tono" readonly disabled>Tono a Tono</textarea>
                            <button type="button" class="f-lock-btn is-locked" id="btn-lock-hilos" aria-label="Desbloquear Hilos e Hilazas" title="Bloqueado: toque para editar">
                                <svg class="f-lock-icon-closed" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                                <svg class="f-lock-icon-open" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" style="display:none;"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>
                            </button>
                        </div>
                    </div>

                    <!-- Atraques -->
                    <div class="f-form-group">
                        <div class="f-label-row">
                            <label class="f-label">Atraques</label>
                            <button type="button" class="f-btn-tool-inline" id="btn-plantillas-atraques">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                <span>Plantillas</span>
                            </button>
                        </div>
                        <textarea id="cal-contra-atraques" class="f-textarea" rows="2" placeholder="Ej: Sisas hacia la espalda sobre elástico"></textarea>
                    </div>

                    <!-- Costuras (Unificado: Internas / Externas) — penúltimo, antes de observaciones -->
                    <div class="f-form-group">
                        <div class="f-label-row">
                            <label class="f-label">Costuras</label>
                            <button type="button" class="f-btn-tool-inline" id="btn-plantillas-costuras">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                <span>Plantillas</span>
                            </button>
                        </div>
                        <textarea id="cal-contra-costuras" class="f-textarea" rows="2" placeholder="Internas / Externas..."></textarea>
                        <input type="hidden" id="cal-contra-costuras-internas" />
                        <input type="hidden" id="cal-contra-costuras-externas" />
                    </div>


                    <!-- Medidas (Unificado: Tiras / Elásticos) — último, antes de observaciones -->
                    <div class="f-form-group">
                        <div class="f-label-row">
                            <label class="f-label">Medidas</label>
                            <button type="button" class="f-btn-tool-inline" id="btn-plantillas-medidas">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                <span>Plantillas</span>
                            </button>
                        </div>
                        <textarea id="cal-contra-medidas" class="f-textarea" rows="2" placeholder="Tiras / Elásticos..."></textarea>
                        <input type="hidden" id="cal-contra-medidas-tiras" />
                        <input type="hidden" id="cal-contra-medidas-elasticos" />
                    </div>
                </div>

                <!-- 7. NOVEDADES DE AUDITORÍA ASOCIADAS (Visible en AUDITORÍA) -->
                <div id="cal-novedades-section" class="f-novedades-section" style="margin-top: 22px;">
                    <div class="f-form-group">
                        <label class="f-label">Novedades</label>
                    </div>

                    <div id="cal-novedades-cards-list" class="f-nov-cards-list">
                    </div>

                    <button type="button" class="f-btn-report-nov" id="btn-open-modal-novedad-cal">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                        <span>Reportar Novedad</span>
                    </button>
                </div>

                <!-- 4. OBSERVACIONES -->
                <div class="f-form-group" style="margin-top: 20px;">
                    <label class="f-label">Observaciones</label>
                    <textarea id="cal-observaciones-text" class="f-textarea" rows="4" placeholder="Detalle los hallazgos encontrados, costuras, tolerancias y motivos de la decisión..." required></textarea>
                </div>

                <!-- 5. SOPORTE FOTOGRÁFICO -->
                <div class="f-form-group" style="margin-top: 20px;">
                    <label class="f-label">Soporte Fotográfico</label>
                    <div id="cal-dropzone-mount"></div>
                </div>

                <!-- 6. FIRMA DIGITAL (modal compartido SignaturePadModal) - Solo se muestra si hay datos -->
                <div id="cal-firma-section" class="f-form-group" style="margin-top: 20px; display: none;">
                    <label class="f-label">Firma de Validación</label>
                    <div id="cal-firma-preview" class="f-sig-preview" style="border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px; background: white; min-height: 80px; display: none;">
                        <!-- SVG de la firma se insertará aquí -->
                    </div>
                </div>

            </form>

            <!-- Modal Novedades de Calidad (Template, se clona a document.body al abrir) -->
            <div id="cal-modal-novedad-dialog" class="f-modal-backdrop" style="display:none;">
                <div class="f-modal-sheet" style="max-width: 480px;">
                    <div class="f-sheet-header">
                        <div class="f-sheet-pill"></div>
                        <div class="f-sheet-title-row">
                            <div class="f-sheet-title-icon">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                                    <circle cx="12" cy="12" r="10"/>
                                    <line x1="12" y1="8" x2="12" y2="12"/>
                                    <line x1="12" y1="16" x2="12.01" y2="16"/>
                                </svg>
                            </div>
                            <div>
                                <h3 class="f-sheet-title">Reportar Novedad de Calidad</h3>
                                <p class="f-sheet-subtitle">Agregue cobros o prendas no conformes</p>
                            </div>
                        </div>
                    </div>

                    <div class="f-sheet-body">
                        <div class="f-form-group">
                            <label class="f-label">Tipo de Novedad <span class="req">*</span></label>
                            <select id="modal-nov-tipo" class="f-select">
                                <option value="">Seleccionar...</option>
                                <option value="SIN CONFECCIONAR">SIN CONFECCIONAR</option>
                                <option value="PROMOCIONES">PROMOCIONES</option>
                                <option value="COBROS">COBROS</option>
                                <option value="LAVADO">LAVADO</option>
                                <option value="PENDIENTES">PENDIENTES</option>
                            </select>
                        </div>

                        <!-- Checkbox Sin Proceso -->
                        <div class="f-checkbox-row" id="modal-sin-proceso-wrap" style="display:none; margin-top:10px;">
                            <label class="f-checkbox-lbl">
                                <input type="checkbox" id="modal-check-sin-proceso" />
                                <span>MARCAR COMO SIN PROCESO (no se cobrarán en este proceso)</span>
                            </label>
                        </div>

                        <!-- Checkbox Cobro Proceso Anterior -->
                        <div id="modal-proceso-anterior-wrap" style="display:none; margin-top:10px;">
                            <label class="f-checkbox-lbl">
                                <input type="checkbox" id="modal-check-proceso-anterior" />
                                <span>PROCESO ANTERIOR (cobro a un proceso previo)</span>
                            </label>
                            <div id="modal-select-proceso-cobro" style="display:none; margin-top:8px;">
                                <label class="f-label">Seleccione el proceso:</label>
                                <select id="modal-cobro-proceso-val" class="f-select">
                                    <option value="">Seleccionar...</option>
                                    <option value="CONFECCION">CONFECCIÓN</option>
                                    <option value="ESTAMPADO">ESTAMPADO</option>
                                    <option value="OJAL Y BOTON">OJAL Y BOTÓN</option>
                                    <option value="BOTONADO">BOTONADO</option>
                                    <option value="TRANSFER">TRANSFER</option>
                                    <option value="OJALETE">OJALETE</option>
                                    <option value="LAVADO">LAVADO</option>
                                    <option value="FUSIONADO">FUSIONADO</option>
                                    <option value="OTROS">OTROS</option>
                                </select>
                            </div>
                        </div>

                        <!-- Lista de Códigos / Tallas / Unidades -->
                        <div class="f-modal-codes-section" style="margin-top:16px;">
                            <div class="f-modal-codes-header">
                                <span class="f-label" style="margin:0;">Unidades Afectadas</span>
                                <button type="button" class="f-btn-add-item" id="btn-modal-add-code">+ Añadir Talla/Color</button>
                            </div>
                            <div id="modal-codes-list" class="f-codes-list"></div>
                        </div>
                    </div>

                    <div class="f-sheet-footer">
                        <button type="button" class="f-btn-secondary" id="btn-close-nov-modal">Cancelar</button>
                        <button type="button" class="f-btn-primary" id="btn-save-nov-modal">Guardar Novedad</button>
                    </div>
                </div>
            </div>

            <!-- Modal Configuración de Búsqueda -->
            <div id="cal-modal-config-dialog" class="f-modal-backdrop" style="display:none;">
                <div class="f-modal-sheet" style="max-width: 480px;">
                    <div class="f-sheet-header">
                        <div class="f-sheet-pill"></div>
                        <div class="f-sheet-title-row">
                            <div class="f-sheet-title-icon">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                                    <circle cx="12" cy="12" r="3"></circle>
                                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                                </svg>
                            </div>
                            <div>
                                <h3 class="f-sheet-title">Campos de Búsqueda</h3>
                                <p class="f-sheet-subtitle">Selecciona los campos de búsqueda</p>
                            </div>
                        </div>
                    </div>

                    <div class="f-sheet-body">
                        <div class="f-config-section">
                            
                            <div class="f-checkbox-row">
                                <label class="f-checkbox-lbl">
                                    <input type="checkbox" id="config-search-op" checked />
                                    <span>OP (Orden de Producción)</span>
                                </label>
                            </div>
                            <div class="f-checkbox-row">
                                <label class="f-checkbox-lbl">
                                    <input type="checkbox" id="config-search-referencia" checked />
                                    <span>Referencia</span>
                                </label>
                            </div>
                            <div class="f-checkbox-row">
                                <label class="f-checkbox-lbl">
                                    <input type="checkbox" id="config-search-planta" checked />
                                    <span>Planta</span>
                                </label>
                            </div>
                        </div>
                    </div>

                    <div class="f-sheet-footer">
                        <button type="button" class="f-btn-secondary" id="btn-close-config-modal">Cancelar</button>
                        <button type="button" class="f-btn-primary" id="btn-save-config-modal">Guardar Configuración</button>
                    </div>
                </div>
            </div>
        `;

        // 1. Instanciar Selector de Lote On-Demand (con solapa informativa AQL)
        const loteMount = this.container.querySelector('#cal-lote-mount');
        this.loteSelector = new LoteSelectorCard({
            container: loteMount,
            productoras: this.productoras,
            selectedProductora: this.selectedProductora,
            onSearchLotes: this.onSearchLotes,
            onProductoraChange: null,
            onFetchExtensiones: this.onFetchExtensiones,
            onExtensionesLoaded: (loteConExts) => {
                // Sincronizar extensiones al activeLote de CalidadSubForm
                if (loteConExts && Array.isArray(loteConExts.extensiones)) {
                    if (this.activeLote) {
                        this.activeLote.extensiones = loteConExts.extensiones;
                    } else {
                        this.activeLote = loteConExts;
                    }
                }
                this._refreshModalCodeRows();
            },
            onSelectLote: (lote) => this.setLote(lote),
            // Configuración del muestreo (legado): recalcular al cambiar Nivel Inspección / Nivel AQL
            onAqlConfigChange: (cfg) => {
                this.aqlConfig.nivel = cfg.nivel;
                this.aqlConfig.aqlNivel = cfg.aqlNivel;
                this._recalcAQL();
            },
            // Capturar GPS al descolapsar pestaña de ubicación
            onGpsTabOpened: () => {
                this._initGPS();
            },
            // Configuración dinámica de búsqueda y pestañas
            searchConfig: this.searchConfig,
            aqlInfo: true,
            // Calidad no filtra por productora: se omite esa solapa por completo
            // (así no queda el contenedor sticky vacío en el card de lote).
            showProductoraFilter: false
        });

        if (this.activeLote) {
            // Restaurar OP preservada: muestra el form y sincroniza AQL/mapa
            this.setLote(this.activeLote);
        }

        // 3. Instanciar Dropzone
        const dropMount = this.container.querySelector('#cal-dropzone-mount');
        this.dropzone = new MediaDropzone({
            container: dropMount,
            maxFiles: 8
        });

        // 4. Inicializar Firma (modal compartido + banderín rojo del banner)
        this._initFirma();

        // 5. Inicializar GPS (similar a firma)
        this._initGPSForm();

        // 7. Cargar configuración de búsqueda del usuario (async, no bloquear)
        this._loadConfigFromUserProfile();

        // 8. Vincular Eventos
        this._bindEvents();
        this._recalcAQL();
        this._actualizarVisibilidadCondicional();
    }

    _bindEvents() {
        // Volver al Menú
        this.container.querySelector('#btn-back-to-hub')?.addEventListener('click', () => {
            if (typeof this.onBack === 'function') this.onBack();
        });

        // Abrir Modal de Configuración (botón dentro del input de búsqueda)
        this.container.addEventListener('click', (e) => {
            if (e.target.closest('#btn-open-config')) this._openConfigModal();
        });

        // ── Banderines de sección ──
        // El estado sólido (.active) se gestiona dentro de cada _open*Modal
        // vía _trackBanderinModal(), ligado al ciclo de vida de SU modal
        // (no a cualquier backdrop global). Aquí solo se dispara la apertura.
        const _bnrOpen = (id, fn) => {
            const btn = this.container.querySelector(`#${id}`);
            btn?.addEventListener('click', () => fn());
        };

        _bnrOpen('bnr-datos',  () => this._openDatosModal());
        _bnrOpen('bnr-aql',    () => this._openAqlModal());
        _bnrOpen('bnr-loc',    () => this._openLocModal());
        _bnrOpen('bnr-curva',  () => this._openCurvaModal());

        // Cerrar Modal de Configuración
        this.container.querySelector('#btn-close-config-modal')?.addEventListener('click', () => {
            this._closeConfigModal();
        });

        // Guardar Configuración
        this.container.querySelector('#btn-save-config-modal')?.addEventListener('click', async () => {
            await this._saveConfig();
        });

        // Cerrar modal al hacer clic fuera
        const configModal = this.container.querySelector('#cal-modal-config-dialog');
        configModal?.addEventListener('click', (e) => {
            if (e.target === configModal) {
                this._closeConfigModal();
            }
        });

        // Cambio de Tipo de Visita y Conclusión
        this.container.querySelector('#cal-tipo-visita')?.addEventListener('change', () => {
            this._actualizarVisibilidadCondicional();
            this._actualizarPlantillaObservaciones(true);
        });

        this.container.querySelector('#cal-conclusion')?.addEventListener('change', () => {
            this._actualizarVisibilidadCondicional();
            this._actualizarPlantillaObservaciones(true);
        });

        // Botón Rechazar Proceso Anterior
        this.container.querySelector('#btn-rechazar-proc-ant')?.addEventListener('click', (e) => {
            e.preventDefault();
            const section = this.container.querySelector('#cal-proc-ant-section');
            if (section) {
                const isHidden = section.style.display === 'none';
                section.style.display = isHidden ? 'block' : 'none';
            }
        });

        // Destino tipo cambio
        this.container.querySelector('#cal-destino-tipo')?.addEventListener('change', (e) => {
            const isProceso = e.target.value === 'PROCESO';
            const pWrap = this.container.querySelector('#cal-destino-proceso-wrap');
            const plWrap = this.container.querySelector('#cal-destino-planta-wrap');
            if (pWrap) pWrap.style.display = isProceso ? 'flex' : 'none';
            if (plWrap) plWrap.style.display = isProceso ? 'flex' : 'none';
            this._actualizarPlantillaObservaciones();
        });

        this.container.querySelector('#cal-destino-proceso')?.addEventListener('change', (e) => {
            const isOtro = e.target.value === 'OTROS';
            const oWrap = this.container.querySelector('#cal-destino-otro-wrap');
            if (oWrap) oWrap.style.display = isOtro ? 'flex' : 'none';
            this._actualizarPlantillaObservaciones();
        });

        this.container.querySelector('#cal-destino-otro-text')?.addEventListener('input', () => {
            this._actualizarPlantillaObservaciones();
        });

        this.container.querySelector('#cal-destino-planta-input')?.addEventListener('input', () => {
            this._actualizarPlantillaObservaciones();
        });

        // Slider de Avance
        const slider = this.container.querySelector('#cal-slider-avance');
        const badge = this.container.querySelector('#cal-avance-badge');
        slider?.addEventListener('input', () => {
            if (badge) badge.textContent = `${slider.value}%`;
            this._actualizarPlantillaObservaciones();
        });

        // Botón AQL Modal
        this.container.querySelector('#btn-trigger-aql-modal')?.addEventListener('click', () => {
            AqlModal.open({
                cantidad: this.activeLote?.cantidad || 0,
                aqlNivel: this.aqlConfig.aqlNivel,
                nivel: this.aqlConfig.nivel
            });
        });

        // Refrescar GPS
        this.container.querySelector('#btn-refresh-gps')?.addEventListener('click', () => {
            this._initGPS();
        });

        // ── BOTONES DE PLANTILLAS DINÁMICAS CONTRAMUESTRA (DESDE SUPABASE) ──
        const openSheet = async (categoria, targetId, titulo, subMappings = null) => {
            const backdropId = 'cal-plantillas-backdrop';
            const sheetId = 'cal-plantillas-sheet';
            
            let backdrop = document.getElementById(backdropId);
            if (!backdrop) {
                backdrop = document.createElement('div');
                backdrop.id = backdropId;
                backdrop.className = 'p-backdrop';
                document.body.appendChild(backdrop);
            }

            let sheet = document.getElementById(sheetId);
            if (!sheet) {
                sheet = document.createElement('div');
                sheet.id = sheetId;
                sheet.className = 'p-sheet';
                document.body.appendChild(sheet);
            }

            // Validar rol del usuario (ADMIN / SUPERADMIN)
            const user = this.currentUser || Store.getState()?.currentUser;
            const userRole = String(user?.rol || user?.role || '').trim().toUpperCase();
            const isAdmin = userRole === 'ADMIN' || userRole === 'SUPERADMIN' || user?.isAdmin === true;

            sheet.innerHTML = `
                <div class="p-sheet-handle"></div>
                <div id="p-sheet-body">
                    <div style="padding: 36px 20px; text-align: center; color: #64748b;">
                        <span class="f-spinner"></span> Cargando plantillas...
                    </div>
                </div>
            `;

            const open = () => {
                backdrop.classList.add('open');
                sheet.classList.add('open');
            };

            const close = () => {
                backdrop.classList.remove('open');
                sheet.classList.remove('open');
            };

            backdrop.onclick = () => close();
            // Abrir de inmediato: las plantillas ya vienen precargadas en memoria
            open();

            // Plantillas desde caché en memoria (precargadas al abrir el formulario).
            // Sin fetch por clic: filtrado local por categoría → modal inmediato.
            let plantillas = [];
            let subs = [];
            let activeSub = null;
            const loadData = async () => {
                plantillas = await this._getPlantillasCategoria(categoria);
                // Recalcular subcategorías del caché (pueden cambiar tras crear)
                subs = [...new Set(plantillas.map(p => (p.subcategoria || '').trim()).filter(Boolean))];
                activeSub = subs.length > 0 ? subs[0] : null;
            };

            await loadData();

            const bodyEl = sheet.querySelector('#p-sheet-body');
            if (!bodyEl) return;

            // Funciones auxiliares para ordenamiento de tallas y progresión de elásticos
            const parseTallaRank = (tallaStr) => {
                const raw = String(tallaStr || '').trim().toUpperCase();
                const s = raw.replace(/^T-?/, '');
                const letterMap = {
                    '4XS': -4, 'XXXXS': -4,
                    '3XS': -3, 'XXXS': -3,
                    '2XS': -2, 'XXS': -2,
                    'XS': -1,
                    'S': 0,
                    'M': 1,
                    'L': 2,
                    'XL': 3,
                    '1X': 3,
                    '2XL': 4, 'XXL': 4, '2X': 4,
                    '3XL': 5, 'XXXL': 5, '3X': 5,
                    '4XL': 6, 'XXXXL': 6, '4X': 6,
                    '5XL': 7, 'XXXXXL': 7, '5X': 7,
                    '6XL': 8, 'XXXXXXL': 8, '6X': 8
                };
                if (letterMap[s] !== undefined) return { type: 1, rank: letterMap[s], label: raw };
                const num = parseFloat(s);
                if (!isNaN(num)) return { type: 2, rank: num, label: raw };
                return { type: 3, rank: raw, label: raw };
            };

            const getSortedTallasFromExts = (extensiones) => {
                if (!Array.isArray(extensiones) || extensiones.length === 0) return [];
                const unique = [...new Set(extensiones.map(e => String(e.talla || '').trim()).filter(Boolean))];
                return unique.sort((a, b) => {
                    const pA = parseTallaRank(a);
                    const pB = parseTallaRank(b);
                    if (pA.type !== pB.type) return pA.type - pB.type;
                    if (typeof pA.rank === 'number' && typeof pB.rank === 'number') {
                        return pA.rank - pB.rank;
                    }
                    return String(pA.rank).localeCompare(String(pB.rank));
                });
            };

            const toTallaLabel = (t) => {
                const raw = String(t || '').trim();
                return /^T/i.test(raw) ? raw : 'T' + raw;
            };

            const calcularProgressionElasticos = (sortedTallas, baseCm, stepCm = 4) => {
                const val = Number(baseCm) || 0;
                const step = Number(stepCm) || 0;
                if (val <= 0 || !sortedTallas || !sortedTallas.length) return '';
                return sortedTallas.map((t, idx) => {
                    const cm = val + (idx * step);
                    return `${toTallaLabel(t)}: ${cm} cm`;
                }).join(', ');
            };

            // Detectar si la categoría tiene subgrupos / subcategorías
            // (subs/activeSub ya vienen calculados en loadData y se recalculan
            // tras crear/eliminar para incluir subcategorías nuevas)
            const refreshSubs = () => {
                subs = [...new Set(plantillas.map(p => (p.subcategoria || '').trim()).filter(Boolean))];
                if (categoria === 'MEDIDAS') {
                    if (!subs.some(s => s.toUpperCase() === 'TIRAS')) subs.unshift('TIRAS');
                    if (!subs.some(s => s.toUpperCase().includes('ELAST') || s.toUpperCase().includes('ELÁST'))) {
                        subs.push('ELÁSTICOS');
                    }
                }
                if (!activeSub || !subs.includes(activeSub)) {
                    activeSub = subs.length > 0 ? subs[0] : null;
                }
            };
            refreshSubs();

            // Mapeo de selecciones previas para subcategorías
            const selectedMap = {};
            if (subs.length > 0 && subMappings) {
                subs.forEach(s => {
                    const inputId = subMappings[s] || subMappings[s.toUpperCase()];
                    if (inputId) {
                        const curVal = this.container.querySelector('#' + inputId)?.value?.trim() || '';
                        if (curVal) selectedMap[s] = curVal;
                    }
                });
            }

            // Sincronizar campos del formulario con selectedMap
            const syncInputs = () => {
                const parts = [];
                subs.forEach(s => {
                    const chosen = selectedMap[s] || '';
                    const inputId = subMappings?.[s] || subMappings?.[s.toUpperCase()];
                    if (inputId) {
                        const subInput = this.container.querySelector('#' + inputId);
                        if (subInput) {
                            subInput.value = chosen;
                            subInput.dispatchEvent(new Event('input', { bubbles: true }));
                        }
                    }
                    if (chosen) {
                        const label = s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
                        parts.push(`${label}: ${chosen}`);
                    }
                });
                const mainInput = this.container.querySelector('#' + targetId);
                if (mainInput) {
                    mainInput.value = parts.join(' | ');
                    mainInput.dispatchEvent(new Event('input', { bubbles: true }));
                }
            };

            // Renderizar modo vista / selección
            const renderViewMode = () => {
                const hasSubs = subs.length > 0;
                const isElasticosSub = (categoria === 'MEDIDAS' && activeSub && (activeSub.toUpperCase().includes('ELAST') || activeSub.toUpperCase().includes('ELÁST')));

                const tabsHtml = hasSubs ? `
                    <div class="p-tabs" style="margin-bottom: 8px;">
                        ${subs.map(s => {
                            const isElast = (s.toUpperCase().includes('ELAST') || s.toUpperCase().includes('ELÁST'));
                            const countBadge = isElast ? (this.activeLote?.extensiones?.length ? 'Curva' : 'Auto') : plantillas.filter(p => (p.subcategoria || '').trim() === s).length;
                            return `
                                <button type="button" class="p-tab ${s === activeSub ? 'active' : ''}" data-sub="${s}">
                                    <span>${s}</span>
                                    <span class="p-tab-count">${countBadge}</span>
                                </button>
                            `;
                        }).join('')}
                    </div>
                ` : '';

                if (isElasticosSub) {
                    // Vista dinámica para Medidas de Elásticos basada en curva de producción (+4 cm por talla)
                    let sortedTallas = getSortedTallasFromExts(this.activeLote?.extensiones);
                    
                    // Extraer base previa si existe (ej: "S 70 cm..." -> 70)
                    let currentVal = selectedMap[activeSub] || this.container.querySelector('#cal-contra-medidas-elasticos')?.value || '';
                    let initialBase = '';
                    const matchNum = currentVal.match(/\b(\d+)\s*cm/i);
                    if (matchNum) {
                        initialBase = Number(matchNum[1]) || '';
                    }

                    // Progresión entre tallas: inferir del valor vigente si ya existe
                    // (ej: "8 70 cm, 10 74 cm, 12 78 cm" → paso 4). Por defecto 4 cm.
                    let stepCm = 4;
                    const allCms = (currentVal.match(/\b\d+\s*cm/gi) || []).map(s => Number(s.match(/\d+/)[0]));
                    if (allCms.length >= 2 && (allCms[1] - allCms[0]) > 0) {
                        stepCm = allCms[1] - allCms[0];
                    }

                    const hasCurva = sortedTallas.length > 0;
                    const menorTalla = hasCurva ? sortedTallas[0] : 'S';
                    const fallbackTallas = ['S', 'M', 'L'];
                    const effectiveTallas = hasCurva ? sortedTallas : fallbackTallas;

                    bodyEl.innerHTML = `
                        <div class="p-sheet-head">
                            <div class="p-sheet-avatar" style="background:linear-gradient(135deg,#0284c7,#2563eb);border-radius:50%;font-size:1.1rem;font-weight:800;color:#fff;width:56px;height:56px;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 3px 8px rgba(0,0,0,.12);">
                                <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                            </div>
                            <div style="flex:1; min-width:0;">
                                <p class="p-sheet-name">Medidas de Elásticos</p>
                                <p class="p-sheet-email">Cálculo según curva de producción (+4 cm por talla)</p>
                            </div>
                        </div>

                        ${tabsHtml}

                        <div class="p-section" style="padding:16px 14px; max-height:48vh; overflow-y:auto;">
                            <div style="background:linear-gradient(135deg,#eff6ff,#f8fafc);border:1px solid #bfdbfe;border-radius:12px;padding:14px;margin-bottom:12px;">
                                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                                    <span style="font-size:0.78rem;font-weight:800;color:#1e40af;text-transform:uppercase;letter-spacing:0.4px;">Curva Detectada</span>
                                    <span style="background:#2563eb;color:#fff;font-size:0.72rem;font-weight:700;padding:2px 8px;border-radius:999px;">OP: ${this.activeLote?.op || this.activeLote?.lote || 'Sin OP'}</span>
                                </div>
                                <div id="p-elasticos-tallas-chips" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
                                    ${effectiveTallas.map((t, i) => `
                                        <div style="background:${i === 0 ? '#1d4ed8' : '#fff'};color:${i === 0 ? '#fff' : '#334155'};border:1px solid ${i === 0 ? '#1d4ed8' : '#cbd5e1'};border-radius:6px;padding:4px 9px;font-size:0.8rem;font-weight:700;display:flex;align-items:center;gap:4px;">
                                            <span>${t}</span>
                                            ${i === 0 ? '<span style="font-size:0.68rem;opacity:0.9;">(Menor)</span>' : `<span style="font-size:0.68rem;color:#64748b;">+${i * stepCm}cm</span>`}
                                        </div>
                                    `).join('')}
                                </div>

                                <label style="font-size:0.82rem;font-weight:700;color:#0f172a;display:block;margin-bottom:6px;">
                                    Medida para la talla menor (<strong style="color:#2563eb;">${hasCurva ? menorTalla : 'S'}</strong>):
                                </label>
                                <div style="display:flex;align-items:center;gap:8px;">
                                    <input type="number" id="p-elasticos-base-input" class="f-input" style="font-size:1.15rem;font-weight:800;color:#1d4ed8;width:105px;text-align:center;padding:8px 10px;border:2px solid #3b82f6;border-radius:8px;" value="${initialBase}" min="1" max="500" step="1" placeholder="70" />
                                    <span id="p-elasticos-base-hint" style="font-size:0.85rem;color:#475569;font-weight:700;">cm (+${stepCm} cm por talla siguiente)</span>
                                </div>
                                <div style="display:flex;align-items:center;gap:8px;margin-top:10px;">
                                    <label style="font-size:0.8rem;font-weight:700;color:#0f172a;">Progresión entre tallas:</label>
                                    <div style="position:relative; display:inline-flex; align-items:center;">
                                        <input type="number" id="p-elasticos-step-input" class="f-input" style="font-size:1rem;font-weight:800;color:#1d4ed8;width:86px;text-align:center;padding:6px 38px 6px 8px;border:2px solid #93c5fd;border-radius:8px;" value="${stepCm}" min="0" max="100" step="0.5" readonly />
                                        <button type="button" id="p-elasticos-lock-step" title="Desbloquear para editar" aria-label="Bloquear o desbloquear progresión" style="position:absolute; right:3px; top:50%; transform:translateY(-50%); width:30px; height:26px; border:none; background:transparent; color:#64748b; cursor:pointer; display:flex; align-items:center; justify-content:center; padding:0; z-index:2;">
                                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                                        </button>
                                    </div>
                                    <span style="font-size:0.8rem;color:#475569;font-weight:600;">cm por talla</span>
                                </div>
                            </div>

                            <div style="background:#fff;border:1.5px solid #e2e8f0;border-radius:10px;padding:12px 14px;box-shadow:0 1px 3px rgba(0,0,0,0.04);">
                                <div style="font-size:0.72rem;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:0.4px;margin-bottom:6px;">Medidas Generadas:</div>
                                <div id="p-elasticos-preview-text" style="font-size:0.9rem;font-weight:700;color:#0f172a;line-height:1.5;min-height:22px;">
                                    ${calcularProgressionElasticos(effectiveTallas, initialBase, stepCm)}
                                </div>
                            </div>
                        </div>

                        <div class="p-sheet-actions">
                            <button type="button" class="p-btn-primary" id="p-btn-aplicar-elasticos">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> Aplicar
                            </button>
                            <button type="button" class="p-btn-secondary" id="p-btn-close-view">Cerrar</button>
                        </div>
                    `;

                    // Eventos de tabs
                    bodyEl.querySelectorAll('.p-tab').forEach(tabBtn => {
                        tabBtn.addEventListener('click', () => {
                            activeSub = tabBtn.dataset.sub;
                            renderViewMode();
                        });
                    });

                    // La medida base se edita libremente; la progresión (+N cm por talla)
                    // viene bloqueada con candado y es la única editable bajo llave.
                    const baseInput = bodyEl.querySelector('#p-elasticos-base-input');
                    const stepInput = bodyEl.querySelector('#p-elasticos-step-input');
                    const lockStepBtn = bodyEl.querySelector('#p-elasticos-lock-step');
                    const previewText = bodyEl.querySelector('#p-elasticos-preview-text');
                    const chipsWrap = bodyEl.querySelector('#p-elasticos-tallas-chips');
                    const baseHint = bodyEl.querySelector('#p-elasticos-base-hint');

                    const LOCK_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
                    const UNLOCK_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>';

                    let stepLocked = true;

                    const setLockState = (btn, input, locked) => {
                        if (!btn || !input) return;
                        input.readOnly = locked;
                        btn.innerHTML = locked ? LOCK_ICON : UNLOCK_ICON;
                        btn.title = locked ? 'Desbloquear para editar' : 'Bloquear';
                        btn.style.color = locked ? '#64748b' : '#2563eb';
                    };

                    const updateAll = () => {
                        const val = Number(baseInput?.value) || 0;
                        const step = Number(stepInput?.value) || 0;
                        const res = calcularProgressionElasticos(effectiveTallas, val, step);
                        if (previewText) previewText.textContent = res;
                        if (baseHint) baseHint.textContent = `cm (+${step} cm por talla siguiente)`;
                        if (chipsWrap) {
                            chipsWrap.innerHTML = effectiveTallas.map((t, i) => `
                                <div style="background:${i === 0 ? '#1d4ed8' : '#fff'};color:${i === 0 ? '#fff' : '#334155'};border:1px solid ${i === 0 ? '#1d4ed8' : '#cbd5e1'};border-radius:6px;padding:4px 9px;font-size:0.8rem;font-weight:700;display:flex;align-items:center;gap:4px;">
                                    <span>${t}</span>
                                    ${i === 0 ? '<span style="font-size:0.68rem;opacity:0.9;">(Menor)</span>' : `<span style="font-size:0.68rem;color:#64748b;">+${i * step}cm</span>`}
                                </div>
                            `).join('');
                        }
                        return res;
                    };

                    setLockState(lockStepBtn, stepInput, stepLocked);

                    baseInput?.addEventListener('input', updateAll);
                    stepInput?.addEventListener('input', updateAll);

                    lockStepBtn?.addEventListener('click', () => {
                        stepLocked = !stepLocked;
                        setLockState(lockStepBtn, stepInput, stepLocked);
                        if (!stepLocked) stepInput?.focus();
                    });

                    // Botón Aplicar (azul grande): guarda la progresión y cierra
                    bodyEl.querySelector('#p-btn-aplicar-elasticos')?.addEventListener('click', () => {
                        const res = updateAll();
                        if (!res) {
                            Toast.warning('Ingrese la medida de la talla menor para generar las medidas.');
                            return;
                        }
                        selectedMap[activeSub] = res;
                        syncInputs();
                        Toast.success('Medidas de elástico aplicadas: ' + res);
                        close();
                    });

                    // Botón Cerrar (gris pequeño): solo cierra este modal (sin modo edición)
                    bodyEl.querySelector('#p-btn-close-view')?.addEventListener('click', () => close());

                    return;
                }

                const activeItems = hasSubs ? plantillas.filter(p => (p.subcategoria || '').trim() === activeSub) : plantillas;
                const count = activeItems.length;

                const itemsHtml = count > 0 ? activeItems.map((t) => {
                    const val = (t.valor || t.texto || '').trim();
                    const isSelected = hasSubs ? (selectedMap[activeSub] === val) : false;
                    return `
                        <div class="p-row p-plantilla-row-select ${isSelected ? 'active-selected' : ''}" data-val="${val}" style="cursor:pointer; transition:background 0.15s; padding:12px 14px; display:flex; align-items:center; justify-content:space-between; gap:10px; ${isSelected ? 'background:#eff6ff; border-left:3px solid #2563eb;' : ''}">
                            <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:0;">
                                <div style="width:6px; height:6px; border-radius:50%; background:${isSelected ? '#2563eb' : '#94a3b8'}; flex-shrink:0;"></div>
                                <span style="font-size:0.83rem; color:${isSelected ? '#1d4ed8' : '#1e293b'}; font-weight:${isSelected ? '600' : '400'}; line-height:1.45; text-align:left;">${val}</span>
                            </div>
                            ${isSelected ? `
                                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#2563eb" stroke-width="2.5" style="flex-shrink:0;"><polyline points="20 6 9 17 4 12"/></svg>
                            ` : `
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#94a3b8" stroke-width="2.2" style="flex-shrink:0;"><polyline points="9 18 15 12 9 6"/></svg>
                            `}
                        </div>
                    `;
                }).join('') : `
                    <div style="padding:28px 16px; text-align:center; color:#94a3b8; font-size:0.84rem;">
                        No hay plantillas registradas para esta categoría en Supabase.
                    </div>
                `;

                bodyEl.innerHTML = `
                    <div class="p-sheet-head">
                        <div class="p-sheet-avatar" style="background:linear-gradient(135deg,#0284c7,#2563eb);border-radius:50%;font-size:1.1rem;font-weight:800;color:#fff;width:56px;height:56px;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 3px 8px rgba(0,0,0,.12);">
                            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                        </div>
                        <div style="flex:1; min-width:0;">
                            <p class="p-sheet-name">${titulo}</p>
                            <p class="p-sheet-email">${hasSubs ? 'Seleccione las opciones deseadas por subgrupo' : 'Toque una opción para insertarla en el reporte'}</p>
                        </div>
                    </div>

                    ${tabsHtml}

                    <div class="p-section" style="max-height: 44vh; overflow-y: auto; background:#fff;">
                        ${count > 1 ? `
                        <div style="padding:0 0 12px 0;">
                            <div style="position:relative;">
                                <input type="search" id="p-search-plantillas" placeholder="Buscar" aria-label="Buscar plantillas" style="width:100%; padding:9px 34px 9px 12px; border:1.5px solid #e2e8f0; border-radius:8px; font-size:0.85rem; background:#fff; color:#0f172a; outline:none; box-shadow:0 1px 2px rgba(0,0,0,0.04);" />
                                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#94a3b8" stroke-width="2" style="position:absolute; right:12px; top:50%; transform:translateY(-50%); pointer-events:none;"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            </div>
                        </div>
                        ` : ''}
                        <div id="p-plantillas-list-wrap">
                            ${itemsHtml}
                        </div>
                    </div>

                    <div class="p-sheet-actions">
                        <button type="button" class="p-btn-primary" id="p-btn-aplicar-view">
                            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> Aplicar
                        </button>
                        ${isAdmin ? `
                            <button type="button" class="p-btn-secondary" id="p-btn-go-edit">
                                <svg viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg> Editar
                            </button>
                        ` : ''}
                    </div>
                `;

                // Eventos de tabs
                bodyEl.querySelectorAll('.p-tab').forEach(tabBtn => {
                    tabBtn.addEventListener('click', () => {
                        activeSub = tabBtn.dataset.sub;
                        renderViewMode();
                    });
                });

                // Seleccionar plantilla
                bodyEl.querySelectorAll('.p-plantilla-row-select').forEach(row => {
                    row.addEventListener('click', () => {
                        const val = (row.dataset.val || '').trim();
                        if (hasSubs) {
                            selectedMap[activeSub] = (selectedMap[activeSub] === val) ? '' : val;
                            syncInputs();
                            renderViewMode();
                        } else {
                            const target = this.container.querySelector(`#${targetId}`);
                            if (target) {
                                target.value = val;
                                target.dispatchEvent(new Event('input', { bubbles: true }));
                            }
                            close();
                        }
                    });
                });

                // Botón Aplicar (azul grande): confirma la selección y cierra
                bodyEl.querySelector('#p-btn-aplicar-view')?.addEventListener('click', () => {
                    syncInputs();
                    close();
                });
                // Botón Editar (gris pequeño, solo Admin): entra al modo edición
                bodyEl.querySelector('#p-btn-go-edit')?.addEventListener('click', () => renderEditMode());

                // Búsqueda / filtro en vivo de plantillas (solo cuando hay varias opciones)
                const searchInput = bodyEl.querySelector('#p-search-plantillas');
                const listWrap = bodyEl.querySelector('#p-plantillas-list-wrap');
                searchInput?.addEventListener('input', () => {
                    const q = (searchInput.value || '').trim().toLowerCase();
                    listWrap?.querySelectorAll('.p-plantilla-row-select').forEach(row => {
                        const val = (row.dataset?.val || '').toLowerCase();
                        row.style.display = (!q || val.includes(q)) ? '' : 'none';
                    });
                });
            };

            // Renderizar modo edición (solo Admin)
            const renderEditMode = () => {
                const hasSubs = subs.length > 0;
                const activeItems = hasSubs ? plantillas.filter(p => (p.subcategoria || '').trim() === activeSub) : plantillas;
                const count = activeItems.length;

                const tabsHtml = hasSubs ? `
                    <div class="p-tabs" style="margin-bottom: 8px;">
                        ${subs.map(s => `
                            <button type="button" class="p-tab ${s === activeSub ? 'active' : ''}" data-sub="${s}">
                                <span>${s}</span>
                                <span class="p-tab-count">${plantillas.filter(p => (p.subcategoria || '').trim() === s).length}</span>
                            </button>
                        `).join('')}
                    </div>
                ` : '';

                const itemsHtml = count > 0 ? activeItems.map((t) => `
                    <div class="p-row" style="padding:10px 14px; display:flex; align-items:flex-start; justify-content:space-between; gap:10px;">
                        <span style="font-size:0.8rem; color:#1e293b; line-height:1.45; flex:1; text-align:left; word-break:break-word;">${t.valor || t.texto || ''}</span>
                        <button type="button" class="p-plantilla-delete-btn" data-id="${t.id || t.valor}" title="Eliminar de Supabase" style="width:28px; height:28px; min-width:28px; border-radius:6px; border:none; background:#fee2e2; color:#ef4444; cursor:pointer; display:flex; align-items:center; justify-content:center; flex-shrink:0; transition:background 0.15s; margin-top:2px;">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                        </button>
                    </div>
                `).join('') : `
                    <div style="padding:18px 14px; text-align:center; color:#94a3b8; font-size:0.82rem;">
                        No hay plantillas registradas para eliminar.
                    </div>
                `;

                bodyEl.innerHTML = `
                    <div class="p-sheet-head">
                        <div class="p-sheet-avatar" style="background:linear-gradient(135deg,#f59e0b,#ea580c);border-radius:50%;font-size:1.1rem;font-weight:800;color:#fff;width:56px;height:56px;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 3px 8px rgba(0,0,0,.12);">
                            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </div>
                        <div style="flex:1; min-width:0;">
                            <p class="p-sheet-name">Administrar Plantillas</p>
                            <p class="p-sheet-email">${titulo}${hasSubs ? ` · ${activeSub}` : ''}</p>
                        </div>
                    </div>

                    ${tabsHtml}

                    <!-- Sección Crear Nueva Plantilla -->
                    <div class="p-section" style="padding:14px;">
                        <div class="p-section-title" style="padding:0 0 8px 0;">Crear Nueva Plantilla ${hasSubs ? `(${activeSub})` : ''}</div>
                        <textarea class="p-field-input" id="p-new-plantilla-input" rows="2" placeholder="Ingrese el texto de la nueva plantilla para Supabase..." style="resize:vertical;"></textarea>
                        <button type="button" class="p-btn-primary" id="p-btn-create-plantilla" style="margin-top:10px; width:100%; padding:10px;">
                            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Guardar Nueva Plantilla
                        </button>
                    </div>

                    <!-- Sección Plantillas Existentes -->
                    <div class="p-section" style="max-height: 24vh; overflow-y: auto;">
                        <div class="p-section-title">Plantillas Actuales (${count})</div>
                        ${itemsHtml}
                    </div>

                    <div class="p-sheet-actions">
                        <button type="button" class="p-btn-secondary" id="p-btn-back-to-view" style="width:100%;">Volver a Selección</button>
                    </div>
                `;

                // Eventos de tabs en modo edición
                bodyEl.querySelectorAll('.p-tab').forEach(tabBtn => {
                    tabBtn.addEventListener('click', () => {
                        activeSub = tabBtn.dataset.sub;
                        renderEditMode();
                    });
                });

                // Botón volver
                bodyEl.querySelector('#p-btn-back-to-view')?.addEventListener('click', () => renderViewMode());

                // Crear nueva plantilla
                const inputNew = bodyEl.querySelector('#p-new-plantilla-input');
                const btnCreate = bodyEl.querySelector('#p-btn-create-plantilla');
                btnCreate?.addEventListener('click', async () => {
                    const valor = (inputNew?.value || '').trim();
                    if (!valor) {
                        Toast.warning('Ingrese el texto de la plantilla');
                        return;
                    }
                    btnCreate.disabled = true;
                    btnCreate.innerHTML = '<span class="f-spinner"></span> Guardando...';
                    try {
                        if (this.dataService && typeof this.dataService.createPlantilla === 'function') {
                            const created = await this.dataService.createPlantilla({
                                categoria,
                                subcategoria: hasSubs ? activeSub : null,
                                valor
                            });
                            // 1. Optimista: inyectar en caché + lista local de inmediato
                            // (visible al instante aunque el refetch tarde/falle)
                            const createdRow = {
                                id: (created?.valor || valor || '').trim(),
                                categoria: ((created?.categoria ?? categoria) || '').trim(),
                                subcategoria: (created?.subcategoria ?? (hasSubs ? activeSub : null)) || null,
                                valor: (created?.valor || valor || '').trim(),
                                texto: (created?.valor || valor || '').trim()
                            };
                            if (Array.isArray(this._plantillasCache)) {
                                const dup = this._plantillasCache.some(p =>
                                    (p.categoria || '').trim().toLowerCase() === createdRow.categoria.toLowerCase() &&
                                    ((p.subcategoria || '') === (createdRow.subcategoria || '')) &&
                                    (p.valor || '').trim() === createdRow.valor
                                );
                                if (!dup) this._plantillasCache = [...this._plantillasCache, createdRow];
                                const inCat = (createdRow.categoria || '').toLowerCase() === (categoria || '').trim().toLowerCase();
                                if (inCat && !plantillas.some(p => (p.valor || '').trim() === createdRow.valor)) {
                                    plantillas = [...plantillas, createdRow];
                                }
                            }
                            Toast.success('Plantilla guardada en Supabase');
                            // 2. Async: revalidar contra servidor en background (corrige
                            // duplicados/upsert y deja el caché consistente)
                            this._invalidarPlantillasCache().then(async () => {
                                await loadData();
                                refreshSubs();
                                renderEditMode();
                            }).catch(() => {
                                // Si la revalidación falla, el registro optimista ya quedó visible
                                refreshSubs();
                                renderEditMode();
                            });
                            inputNew.value = '';
                            renderEditMode();
                        }
                    } catch (err) {
                        Toast.error('Error guardando plantilla: ' + err.message);
                        btnCreate.disabled = false;
                        btnCreate.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Guardar Nueva Plantilla';
                    }
                });

                // Eliminar plantilla
                bodyEl.querySelectorAll('.p-plantilla-delete-btn').forEach(btn => {
                    btn.addEventListener('click', async (e) => {
                        e.stopPropagation();
                        const id = btn.dataset.id;
                        if (!id) return;
                        if (!confirm(`¿Desea eliminar esta plantilla de la base de datos?\n"${id}"`)) return;
                        try {
                            if (this.dataService && typeof this.dataService.deletePlantilla === 'function') {
                                await this.dataService.deletePlantilla(Number(id) || id);
                                // Optimista: remover del caché + lista local de inmediato
                                const key = String(id || '').trim();
                                if (Array.isArray(this._plantillasCache)) {
                                    this._plantillasCache = this._plantillasCache.filter(p =>
                                        String(p.id ?? p.valor ?? '').trim() !== key &&
                                        String(p.valor ?? '').trim() !== key
                                    );
                                }
                                plantillas = plantillas.filter(p =>
                                    String(p.id ?? p.valor ?? '').trim() !== key &&
                                    String(p.valor ?? '').trim() !== key
                                );
                                Toast.success('Plantilla eliminada de Supabase');
                                refreshSubs();
                                renderEditMode();
                                // Async: revalidar contra servidor en background
                                this._invalidarPlantillasCache().then(async () => {
                                    await loadData();
                                    refreshSubs();
                                    renderEditMode();
                                }).catch(() => {});
                            }
                        } catch (err) {
                            Toast.error('Error eliminando plantilla: ' + err.message);
                        }
                    });
                });
            };

            renderViewMode();
        };

        const CONTRA_CONFIG = [
            { btn: '#btn-plantillas-paqueteo', target: 'cal-contra-paqueteo', cat: 'PAQUETEO', title: 'Plantillas de Paqueteo' },
            { btn: '#btn-plantillas-etiqueta', target: 'cal-contra-etiqueta', cat: 'ETIQUETA', title: 'Plantillas de Ubicación de Etiqueta' },
            { btn: '#btn-plantillas-marquilla', target: 'cal-contra-marquilla', cat: 'MARQUILLA', title: 'Plantillas de Marquilla' },
            { btn: '#btn-plantillas-placa', target: 'cal-contra-placa', cat: 'PLACA', title: 'Plantillas de Ubicación de Placa' },
            { btn: '#btn-plantillas-sesgos', target: 'cal-contra-sesgos', cat: 'SESGOS', title: 'Plantillas de Sesgos' },
            { btn: '#btn-plantillas-hilos', target: 'cal-contra-hilos', cat: 'HILOS E HILAZAS', title: 'Plantillas de Hilos e Hilazas' },
            { 
                btn: '#btn-plantillas-costuras', 
                target: 'cal-contra-costuras', 
                cat: 'COSTURAS', 
                title: 'Plantillas de Costuras',
                subMappings: {
                    'INTERNAS': 'cal-contra-costuras-internas',
                    'EXTERNAS': 'cal-contra-costuras-externas'
                }
            },
            { 
                btn: '#btn-plantillas-medidas', 
                target: 'cal-contra-medidas', 
                cat: 'MEDIDAS', 
                title: 'Plantillas de Medidas',
                subMappings: {
                    'TIRAS': 'cal-contra-medidas-tiras',
                    'ELÁSTICOS': 'cal-contra-medidas-elasticos',
                    'ELASTICOS': 'cal-contra-medidas-elasticos'
                }
            },
            { btn: '#btn-plantillas-atraques', target: 'cal-contra-atraques', cat: 'ATRAQUES', title: 'Plantillas de Atraques' }
        ];

        CONTRA_CONFIG.forEach(({ btn, target, cat, title, subMappings }) => {
            this.container.querySelector(btn)?.addEventListener('click', async () => {
                await openSheet(cat, target, title, subMappings);
            });
        });

        // ── Candado Hilos e Hilazas: bloqueado por defecto (valor único).
        // Al desbloquear: habilita textarea + muestra botón Plantillas.
        const lockHilosBtn = this.container.querySelector('#btn-lock-hilos');
        const hilosEl = this.container.querySelector('#cal-contra-hilos');
        const hilosBtn = this.container.querySelector('#btn-plantillas-hilos');
        const setHilosLock = (locked) => {
            if (hilosEl) {
                if (locked) {
                    hilosEl.setAttribute('readonly', '');
                    hilosEl.setAttribute('disabled', '');
                } else {
                    hilosEl.removeAttribute('readonly');
                    hilosEl.removeAttribute('disabled');
                    hilosEl.focus();
                }
            }
            if (hilosBtn) hilosBtn.style.display = locked ? 'none' : '';
            if (lockHilosBtn) {
                lockHilosBtn.classList.toggle('is-locked', locked);
                lockHilosBtn.classList.toggle('is-unlocked', !locked);
                lockHilosBtn.setAttribute('aria-label', locked ? 'Desbloquear Hilos e Hilazas' : 'Bloquear Hilos e Hilazas');
                lockHilosBtn.setAttribute('title', locked ? 'Bloqueado: toque para editar' : 'Desbloqueado: toque para bloquear');
                const closed = lockHilosBtn.querySelector('.f-lock-icon-closed');
                const opened = lockHilosBtn.querySelector('.f-lock-icon-open');
                if (closed) closed.style.display = locked ? '' : 'none';
                if (opened) opened.style.display = locked ? 'none' : '';
            }
        };
        // Estado inicial: bloqueado
        setHilosLock(true);
        lockHilosBtn?.addEventListener('click', () => {
            const locked = hilosEl?.hasAttribute('disabled') ?? true;
            setHilosLock(!locked);
        });

        // Modal Novedades Calidad
        const openNovBtn = this.container.querySelector('#btn-open-modal-novedad-cal');

        openNovBtn?.addEventListener('click', () => {
            this._openModalNovedad();
        });

        // Botón Limpiar Formulario
        this.container.querySelector('#btn-limpiar-calidad')?.addEventListener('click', () => {
            this._limpiarFormulario();
        });

        // Submit Formulario — botón en el header (fuera del form), dispara validación nativa + envío
        this.container.querySelector('#btn-submit-calidad-final')?.addEventListener('click', async () => {
            const form = this.container.querySelector('#form-calidad-full');
            if (form && !form.checkValidity()) {
                form.reportValidity();
                return;
            }
            await this._handleSubmit();
        });
    }

    _openModalNovedad(novedadExistente = null) {
        const modalNov = document.getElementById('cal-modal-novedad-dialog') || this.container.querySelector('#cal-modal-novedad-dialog');
        if (!modalNov) return;

        modalNov.style.display = '';
        if (modalNov.parentElement !== document.body) document.body.appendChild(modalNov);
        requestAnimationFrame(() => modalNov.classList.add('visible'));

        if (novedadExistente) {
            // Poblar modal con datos existentes
            this._poblarModalConNovedad(novedadExistente);
        } else {
            // Nueva novedad: limpiar cualquier índice de edición previo
            this._editingNovedadIdx = null;
            this._editingRowIdx = null;
            this._resetModalNovFields();
        }
        this._rebindModalEvents(modalNov);
    }

    /**
     * Puebla el modal con los datos de una novedad existente
     */
    _poblarModalConNovedad(novedad) {
        const modalNov = document.getElementById('cal-modal-novedad-dialog') || this.container.querySelector('#cal-modal-novedad-dialog');
        if (!modalNov || !novedad) return;

        const base = novedad.tipo_base || novedad.tipo || '';

        // 1. Tipo primero, y disparar change ANTES de poblar checks/filas,
        //    para que los wraps se muestren y NO se reseteen los valores.
        const tipoSel = modalNov.querySelector('#modal-nov-tipo');
        if (tipoSel && base) {
            tipoSel.value = base;
            tipoSel.dispatchEvent(new Event('change'));
        }

        // 2. Sin proceso (PROMOCIONES)
        const sinProcCheck = modalNov.querySelector('#modal-check-sin-proceso');
        if (sinProcCheck) sinProcCheck.checked = !!novedad.sin_proceso;

        // 3. Proceso anterior (COBROS): marcar check, mostrar select y setear proceso
        const procAntCheck = modalNov.querySelector('#modal-check-proceso-anterior');
        const selProcWrap = modalNov.querySelector('#modal-select-proceso-cobro');
        const procSel = modalNov.querySelector('#modal-cobro-proceso-val');
        if (procAntCheck) procAntCheck.checked = !!(novedad.proceso || novedad.procesoAnterior);
        if (selProcWrap) selProcWrap.style.display = (procAntCheck && procAntCheck.checked) ? 'block' : 'none';
        if (procSel && novedad.proceso) procSel.value = novedad.proceso;

        // 4. Limpiar y poblar filas con el contenido REAL de la tarjeta
        const codesWrap = modalNov.querySelector('#modal-codes-list');
        if (codesWrap) {
            codesWrap.innerHTML = '';
            const filas = Array.isArray(novedad.codigos) ? novedad.codigos : [];
            if (filas.length > 0) {
                filas.forEach(c => {
                    this._addModalCodeRow(c.talla ?? '', c.color ?? '', c.cantidad ?? 1);
                });
            } else {
                this._addModalCodeRow();
            }
        }
    }

    _closeModalNovedad() {
        const modalNov = document.getElementById('cal-modal-novedad-dialog');
        if (!modalNov) return;

        // Limpiar estado de edición al cerrar (evita reemplazos involuntarios)
        this._editingNovedadIdx = null;
        this._editingRowIdx = null;

        modalNov.classList.remove('visible');
        setTimeout(() => {
            modalNov.style.display = 'none';
            this.container.appendChild(modalNov);
        }, 250);
    }

    // ── Caché en memoria de TODAS las plantillas (pocos registros) ──────────
    // Se precargan UNA vez al abrir el formulario para que los modales abran
    // de inmediato (sin fetch por cada clic). Se invalida en crear/eliminar.

    /**
     * Precarga TODAS las plantillas en memoria (una sola llamada, sin filtro
     * de categoría — son pocos registros). Deduplica llamadas en vuelo.
     * @returns {Promise<Array>} plantillas normalizadas
     */
    _precargarPlantillas() {
        if (Array.isArray(this._plantillasCache)) return Promise.resolve(this._plantillasCache);
        if (this._plantillasLoading) return this._plantillasLoading;
        if (!this.dataService || typeof this.dataService.getPlantillas !== 'function') {
            return Promise.resolve([]);
        }
        this._plantillasLoading = this.dataService.getPlantillas({})
            .then((rows) => {
                this._plantillasCache = Array.isArray(rows) ? rows : [];
                return this._plantillasCache;
            })
            .catch((err) => {
                console.warn('[CalidadSubForm] Precarga de plantillas falló:', err?.message || err);
                return [];
            })
            .finally(() => { this._plantillasLoading = null; });
        return this._plantillasLoading;
    }

    /** Invalida el caché (tras crear/eliminar) y lo recarga en background. */
    _invalidarPlantillasCache() {
        this._plantillasCache = null;
        return this._precargarPlantillas();
    }

    /**
     * Obtiene plantillas de una categoría desde el caché en memoria.
     * Si el caché aún no cargó, espera la precarga en vuelo; como último
     * recurso hace fetch directo por categoría.
     */
    async _getPlantillasCategoria(categoria) {
        const catNorm = (categoria || '').trim().toLowerCase();
        let todas = Array.isArray(this._plantillasCache) ? this._plantillasCache : null;
        if (!todas) {
            try {
                todas = await this._precargarPlantillas();
            } catch (_) { todas = []; }
        }
        if (Array.isArray(todas) && todas.length) {
            return todas.filter(p => (p.categoria || '').trim().toLowerCase() === catNorm);
        }
        // Fallback: caché vacío (p.ej. precarga falló) → fetch por categoría
        if (this.dataService && typeof this.dataService.getPlantillas === 'function') {
            try {
                const rows = await this.dataService.getPlantillas({ categoria });
                return Array.isArray(rows) ? rows : [];
            } catch (err) {
                console.warn('[CalidadSubForm] Fetch fallback de plantillas falló:', err?.message || err);
            }
        }
        return [];
    }

    _rebindModalEvents(modal) {
        // ⚠️ CRÍTICO: El modal es UN SOLO nodo DOM que se mueve entre container y body.
        // Si rebindeamos listeners en cada apertura, se acumulan y al guardar se
        // ejecuta la acción N veces (creando tarjetas duplicadas).
        if (modal.dataset.eventsBound === 'true') return;
        modal.dataset.eventsBound = 'true';

        const closeBtn = modal.querySelector('#btn-close-nov-modal');
        const saveBtn = modal.querySelector('#btn-save-nov-modal');
        const addCodeBtn = modal.querySelector('#btn-modal-add-code');
        const tipoSel = modal.querySelector('#modal-nov-tipo');
        const checkProcAnt = modal.querySelector('#modal-check-proceso-anterior');

        closeBtn?.addEventListener('click', () => this._closeModalNovedad());
        saveBtn?.addEventListener('click', () => {
            const ok = this._guardarNovedadCalidadModal();
            if (ok) this._closeModalNovedad();
        });
        addCodeBtn?.addEventListener('click', () => this._addModalCodeRow());
        tipoSel?.addEventListener('change', () => {
            const val = tipoSel.value;
            const sinProcWrap = modal.querySelector('#modal-sin-proceso-wrap');
            const sinProcCheck = modal.querySelector('#modal-check-sin-proceso');
            const procAntWrap = modal.querySelector('#modal-proceso-anterior-wrap');
            const procAntCheck = modal.querySelector('#modal-check-proceso-anterior');
            const selProc = modal.querySelector('#modal-select-proceso-cobro');
            const procSel = modal.querySelector('#modal-cobro-proceso-val');

            if (sinProcWrap) sinProcWrap.style.display = (val === 'PROMOCIONES') ? 'block' : 'none';
            if (sinProcCheck && val !== 'PROMOCIONES') sinProcCheck.checked = false;
            if (procAntWrap) procAntWrap.style.display = (val === 'COBROS') ? 'block' : 'none';
            if (val !== 'COBROS') {
                if (procAntCheck) procAntCheck.checked = false;
                if (procSel) procSel.value = '';
                if (selProc) selProc.style.display = 'none';
            }
        });
        checkProcAnt?.addEventListener('change', () => {
            const selProc = modal.querySelector('#modal-select-proceso-cobro');
            if (selProc) selProc.style.display = checkProcAnt.checked ? 'block' : 'none';
        });

        modal.addEventListener('click', (e) => {
            if (e.target === modal) this._closeModalNovedad();
        });
    }

    /**
     * Firma digital con el modal compartido (`SignaturePadModal`) — el mismo
     * que usan los demás formularios: captura en canvas (con botón de pantalla
     * completa horizontal) y exporta SVG vectorial para la columna `firma`,
     * idéntico formato al legacy `FirmaTaller.getSVG()`.
     *
     * Se abre desde el botón "Firmar" y desde el banderín rojo "Firma" de
     * `cal-banner-tabs`.
     */
    _initFirma() {
        const bannerBtn = this.container.querySelector('#bnr-firma');
        if (!bannerBtn) return;

        // Solo el banderín abre el modal, el contenedor no es interactivo
        bannerBtn?.addEventListener('click', () => this._openFirmaModal());
    }

    /**
     * Inicialización del GPS similar a la firma:
     * - Botón "Capturar GPS" abre el modal de localización
     * - Banderín "GPS" también abre el modal
     * - Estado visible muestra si hay coordenadas capturadas
     */
    _initGPSForm() {
        const bannerBtn = this.container.querySelector('#bnr-loc');
        if (!bannerBtn) return;

        // Solo el banderín abre el modal, el contenedor no es interactivo
        bannerBtn?.addEventListener('click', () => this._openLocModal());
    }

    /** Refresca estado, previsualización y banderín de la firma (diseño minimalista). */
    _pintarEstadoFirma() {
        const activa = !!this.firmaSvg;
        const section = this.container.querySelector('#cal-firma-section');
        const preview = this.container.querySelector('#cal-firma-preview');
        const bannerBtn = this.container.querySelector('#bnr-firma');

        // Mostrar/ocultar sección completa según si hay firma
        if (section) section.style.display = activa ? '' : 'none';

        if (preview) {
            preview.innerHTML = activa ? this.firmaSvg : '';
            preview.style.display = activa ? '' : 'none';
        }

        // Activar banderín en sólido solo cuando hay firma registrada
        if (bannerBtn) {
            if (activa) {
                bannerBtn.classList.add('active');
            } else {
                bannerBtn.classList.remove('active');
            }
        }
    }

    /** Refresca estado visible y banderín del GPS (diseño minimalista con mini mapa). */
    _pintarEstadoGPS() {
        const hasCoords = this.gpsData.lat != null && this.gpsData.lng != null;
        const section = this.container.querySelector('#cal-gps-section');
        const mapDiv = this.container.querySelector('#cal-gps-map');
        const iframe = this.container.querySelector('#cal-gps-iframe');
        const coordsBadge = this.container.querySelector('#cal-gps-coords');
        const bannerBtn = this.container.querySelector('#bnr-loc');

        // Mostrar/ocultar sección completa según si hay coordenadas
        if (section) section.style.display = hasCoords ? '' : 'none';

        if (mapDiv) mapDiv.style.display = hasCoords ? '' : 'none';

        if (hasCoords && iframe && coordsBadge) {
            const mapSrc = `https://maps.google.com/maps?q=${this.gpsData.lat},${this.gpsData.lng}&z=17&output=embed`;
            iframe.src = mapSrc;
            coordsBadge.textContent = `${this.gpsData.lat.toFixed(4)}, ${this.gpsData.lng.toFixed(4)}`;
        }

        // Activar banderín en sólido solo cuando hay coordenadas registradas
        if (bannerBtn) {
            if (hasCoords) {
                bannerBtn.classList.add('active');
            } else {
                bannerBtn.classList.remove('active');
            }
        }
    }

    _initGPS(silent = false) {
        if (this.gpsWatchId) {
            navigator.geolocation.clearWatch(this.gpsWatchId);
            this.gpsWatchId = null;
        }
        if (this.gpsTimeoutId) {
            clearTimeout(this.gpsTimeoutId);
            this.gpsTimeoutId = null;
        }

        if (!navigator.geolocation) {
            console.warn('[GPS] Geolocalización no soportada por el navegador');
            this.gpsData = { lat: null, lng: null, enabled: false };
            this._updateLocModalUI();
            return;
        }

        const options = {
            enableHighAccuracy: true,
            timeout: 20000,
            maximumAge: 0
        };

        // Solicitar permisos del navegador y capturar ubicación
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                this.gpsData = {
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    accuracy: pos.coords.accuracy,
                    enabled: true
                };
                this._updateLocModalUI();
                // No actualizar el formulario hasta que se cierre el modal
            },
            (err) => {
                console.warn('[GPS] Error u oposición a geolocalización:', err);
                this.gpsData = { lat: null, lng: null, enabled: false };
                this._updateLocModalUI();
                // No actualizar el formulario hasta que se cierre el modal
            },
            options
        );
    }

    _updateLocModalUI() {
        const modal = document.getElementById('cal-sec-modal-loc');
        if (!modal) return;

        const lote = this.activeLote;
        const gps = this.gpsData;
        const hasCoords = gps.lat != null && gps.lng != null;

        const subtitle = modal.querySelector('.f-sheet-subtitle');
        if (subtitle && lote) {
            subtitle.textContent = `${lote.planta || 'Sin planta'} · ${hasCoords ? `${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)}` : (gps.enabled === false ? 'Función inactiva' : 'Obteniendo GPS...')}`;
        }

        const body = modal.querySelector('.f-sheet-body');
        if (!body) return;

        if (gps.enabled === false) {
            body.innerHTML = `
                <div class="cal-empty-modal-state">
                    <div class="cal-empty-icon">
                        <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="2" y1="2" x2="22" y2="22"/>
                            <path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12a32.5 32.5 0 0 0 3.32-3.88"/>
                            <path d="M19.12 13.48A25.4 25.4 0 0 0 20 10a8 8 0 0 0-6.88-7.93"/>
                            <circle cx="12" cy="10" r="3"/>
                        </svg>
                    </div>
                    <p class="cal-empty-title">Geolocalización no disponible</p>
                    <p class="cal-empty-desc">La captura de coordenadas GPS y posicionamiento en planta se encuentra inhabilitada según políticas de privacidad o por configuración del administrador.</p>
                </div>
            `;
            const refreshBtn = modal.querySelector('#cal-loc-modal-refresh');
            if (refreshBtn) refreshBtn.remove();
            return;
        }

        const latVal = modal.querySelector('#cal-loc-modal-lat');
        const lngVal = modal.querySelector('#cal-loc-modal-lng');
        const mapWrap = modal.querySelector('.f-map-wrap');

        if (latVal && lngVal && mapWrap) {
            if (hasCoords) {
                latVal.textContent = gps.lat.toFixed(6);
                lngVal.textContent = gps.lng.toFixed(6);
                const mapSrc = `https://maps.google.com/maps?q=${gps.lat},${gps.lng}&z=17&output=embed`;
                mapWrap.innerHTML = `<iframe class="f-map-iframe" src="${mapSrc}" allowfullscreen loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`;
            }
        }
    }

    _updateGPSUI(container = null) {
        const searchContainer = container || this.container;
        const frameWrap = searchContainer.querySelector('#mapa-calidad-frame-wrap');

        if (!this.gpsData.enabled) return;

        // Renderizar Iframe de Google Maps interactivo
        if (frameWrap) {
            const lat = this.gpsData.lat;
            const lng = this.gpsData.lng;
            const iframeUrl = `https://maps.google.com/maps?q=${lat}%2C${lng}&z=16&output=embed`;
            
            // Crear iframe dinámicamente para asegurar que se renderice correctamente
            const iframe = document.createElement('iframe');
            iframe.className = 'f-map-iframe';
            iframe.src = iframeUrl;
            iframe.loading = 'lazy';
            iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
            iframe.setAttribute('allowfullscreen', '');
            
            frameWrap.innerHTML = '';
            frameWrap.appendChild(iframe);
        }
    }

    _updateGPSUIError(err, container = null) {
        const searchContainer = container || this.container;
        const frameWrap = searchContainer.querySelector('#mapa-calidad-frame-wrap');

        if (frameWrap) {
            frameWrap.innerHTML = `
                <div class="f-map-loading">
                    <span style="color:#ef4444;">Sin señal de ubicación</span>
                </div>
            `;
        }
    }

    _getGPSErrorMessage(err) {
        switch (err.code) {
            case err.PERMISSION_DENIED:
                return 'Permiso denegado';
            case err.POSITION_UNAVAILABLE:
                return 'Ubicación no disponible';
            case err.TIMEOUT:
                return 'Tiempo de espera agotado';
            default:
                return err.message || 'Error desconocido';
        }
    }

    _actualizarMapaPlanta() {
        // Si hay planta seleccionada y no se tiene GPS exacto, se actualiza la vista
    }

    _recalcAQL() {
        const qty = this.activeLote ? this.activeLote.cantidad : 0;
        const res = AqlModal.calculate(qty, this.aqlConfig.aqlNivel, this.aqlConfig.nivel);

        this.aqlConfig.muestra = res.muestra;
        this.aqlConfig.ac = res.ac;
        this.aqlConfig.re = res.re;
        this.aqlConfig.letra = res.letra;

        const dispMuestra = this.container.querySelector('#aql-display-muestra');
        const dispAc = this.container.querySelector('#aql-display-ac');
        const dispRe = this.container.querySelector('#aql-display-re');

        if (dispMuestra) dispMuestra.textContent = res.muestra;
        if (dispAc) dispAc.textContent = res.ac;
        if (dispRe) dispRe.textContent = res.re;

        // Resumen colapsado en la solapa informativa (bajo el filtro de Productora)
        const dispVal = this.container.querySelector('#aql-tab-value');
        if (dispVal) dispVal.textContent = res.muestra ? `${res.muestra} uds` : '—';
    }

    _actualizarVisibilidadCondicional() {
        const tipo = this.container.querySelector('#cal-tipo-visita')?.value || '';
        const conclusion = this.container.querySelector('#cal-conclusion')?.value || '';

        const destinoSection   = this.container.querySelector('#cal-destino-section');
        const avanceSection    = this.container.querySelector('#cal-avance-section');
        const novedadesSection = this.container.querySelector('#cal-novedades-section');
        const btnRechazarProcAnt = this.container.querySelector('#btn-rechazar-proc-ant');
        const procAntSection   = this.container.querySelector('#cal-proc-ant-section');
        const rondaSection     = this.container.querySelector('#cal-ronda-section');
        const contraSection    = this.container.querySelector('#cal-contra-section');

        const esAuditoria    = tipo === 'AUDITORIA';
        const esRonda        = tipo === 'RONDA';
        const esContra       = tipo === 'CONTRAMUESTRA';

        // Destino: solo AUDITORIA + APROBADO.
        // El `required` se alterna dinámicamente: si queda `required` con la
        // sección oculta (RONDA/CONTRAMUESTRA/SEGUIMIENTO), el navegador bloquea
        // el submit con "An invalid form control ... is not focusable".
        if (destinoSection) {
            const mostrarDestino = esAuditoria && conclusion === 'APROBADO';
            destinoSection.style.display = mostrarDestino ? 'block' : 'none';
            const destinoTipoSel = this.container.querySelector('#cal-destino-tipo');
            if (destinoTipoSel) {
                if (mostrarDestino) destinoTipoSel.setAttribute('required', '');
                else destinoTipoSel.removeAttribute('required');
            }
        }

        // Botón Rechazar Proceso Anterior: solo si AUDITORIA y APROBADO
        if (btnRechazarProcAnt) {
            const mostrar = esAuditoria && conclusion === 'APROBADO';
            btnRechazarProcAnt.style.display = mostrar ? 'inline-flex' : 'none';
            if (!mostrar && procAntSection) {
                procAntSection.style.display = 'none';
            }
        }

        // Avance: RONDA (obligatorio) y CONTRAMUESTRA (opcional)
        if (avanceSection) {
            avanceSection.style.display = (esRonda || esContra) ? 'block' : 'none';
        }
        // Marca de obligatorio (*) en el avance SOLO cuando es RONDA.
        const avanceReq = this.container.querySelector('#cal-avance-req');
        if (avanceReq) avanceReq.style.display = esRonda ? 'inline' : 'none';

        // Novedades: solo AUDITORIA
        if (novedadesSection) {
            novedadesSection.style.display = esAuditoria ? 'block' : 'none';
        }

        // Sección RONDA
        if (rondaSection) {
            rondaSection.style.display = esRonda ? 'block' : 'none';
        }

        // Sección CONTRAMUESTRA
        if (contraSection) {
            contraSection.style.display = esContra ? 'block' : 'none';
        }

        // Paqueteo y Etiqueta: OBLIGATORIOS solo en CONTRAMUESTRA.
        // El `required` se alterna dinámicamente para evitar el error del
        // navegador "An invalid form control ... is not focusable" cuando la
        // sección queda oculta en otros tipos de visita (RONDA/AUDITORÍA).
        const paqueteoEl = this.container.querySelector('#cal-contra-paqueteo');
        const etiquetaEl = this.container.querySelector('#cal-contra-etiqueta');
        [paqueteoEl, etiquetaEl].forEach(el => {
            if (!el) return;
            if (esContra) el.setAttribute('required', '');
            else el.removeAttribute('required');
        });
    }

    _actualizarPlantillaObservaciones(force = false) {
        const obsEl = this.container.querySelector('#cal-observaciones-text');
        if (!obsEl) return;

        const tipo = (this.container.querySelector('#cal-tipo-visita')?.value || '').trim();
        const conclusion = (this.container.querySelector('#cal-conclusion')?.value || '').trim();

        // Si no hay tipo de visita ni conclusión seleccionados, dejar vacío
        if (!tipo && !conclusion && !force) {
            obsEl.value = '';
            obsEl.removeAttribute('data-auto-generated');
            return;
        }

        // Si no hay tipo seleccionado aún pero se eligió conclusión o viceversa
        if (!tipo && !force) return;

        const avance = parseInt(this.container.querySelector('#cal-slider-avance')?.value || 0, 10);
        const destinoTipo = this.container.querySelector('#cal-destino-tipo')?.value || '';
        const destinoProceso = this.container.querySelector('#cal-destino-proceso')?.value || '';
        const destinoOtro = this.container.querySelector('#cal-destino-otro-text')?.value || '';
        const destinoPlanta = this.container.querySelector('#cal-destino-planta-input')?.value || '';

        const nuevaPlantilla = generarTextoPlantillaCalidad({
            tipoVisita: tipo || 'AUDITORIA',
            conclusion: conclusion || 'APROBADO',
            lote: this.activeLote,
            avance,
            destinoTipo,
            destinoProceso,
            destinoOtro,
            destinoPlanta
        });

        // 2. Renderizado inmediato: actualizar si está vacío, si coincide con la plantilla generada previamente o si se fuerza por cambio de estado
        const valActual = obsEl.value.trim();
        const plantillaPrevia = (obsEl.getAttribute('data-auto-generated') || '').trim();
        const esPlantillaPrevia = !valActual || valActual === plantillaPrevia;

        if (force || esPlantillaPrevia) {
            obsEl.value = nuevaPlantilla;
            obsEl.setAttribute('data-auto-generated', nuevaPlantilla);
        }
    }

    _resetModalNovFields() {
        const modal = document.getElementById('cal-modal-novedad-dialog');
        if (!modal) return;

        const tipoSel = modal.querySelector('#modal-nov-tipo');
        if (tipoSel) tipoSel.value = '';
        const sinProcCheck = modal.querySelector('#modal-check-sin-proceso');
        if (sinProcCheck) sinProcCheck.checked = false;
        const procAntCheck = modal.querySelector('#modal-check-proceso-anterior');
        if (procAntCheck) procAntCheck.checked = false;

        modal.querySelector('#modal-sin-proceso-wrap').style.display = 'none';
        modal.querySelector('#modal-proceso-anterior-wrap').style.display = 'none';
        modal.querySelector('#modal-select-proceso-cobro').style.display = 'none';
        const procSel = modal.querySelector('#modal-cobro-proceso-val');
        if (procSel) procSel.value = '';

        const codesList = modal.querySelector('#modal-codes-list');
        if (codesList) {
            codesList.innerHTML = '';
            this._addModalCodeRow();
        }
    }

    /**
     * Opciones REALES de talla/color derivadas de las extensiones de la OP
     * (clave id_productora + op). Si la OP aún no tiene extensiones
     * registradas, los campos quedan como texto libre (fallback).
     */
    _getExtOptions() {
        const exts = Array.isArray(this.activeLote?.extensiones) ? this.activeLote.extensiones : [];
        const tallas = [...new Set(exts.map(e => String(e.talla || '').toUpperCase().trim()).filter(Boolean))];
        const colores = [...new Set(exts.map(e => String(e.color || '').toUpperCase().trim()).filter(Boolean))];
        return { tallas, colores, disponible: exts.length > 0 };
    }

    _addModalCodeRow(talla = '', color = '', cantidad = 1) {
        const modal = document.getElementById('cal-modal-novedad-dialog');
        const container = modal ? modal.querySelector('#modal-codes-list') : this.container.querySelector('#modal-codes-list');
        if (!container) return;

        const row = document.createElement('div');
        row.className = 'f-code-row';
        row.innerHTML = `
            <input type="text" class="f-input-sm c-talla" placeholder="Talla (S, M, 32...)" value="${talla}" style="flex:1;" />
            <input type="text" class="f-input-sm c-color" placeholder="Color" value="${color}" style="flex:1;" />
            <input type="number" class="f-input-sm c-cant" min="1" value="${cantidad}" placeholder="Cant." style="width:70px;" />
            <button type="button" class="f-btn-del-row" title="Quitar">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
            </button>
        `;

        row.querySelector('.f-btn-del-row')?.addEventListener('click', () => row.remove());
        container.appendChild(row);

        // Alimentar con las extensiones REALES de la OP (talla/color como select)
        this._upgradeRowSelects(row);
    }

    /**
     * Convierte los inputs de talla/color de una fila en <select> poblados con
     * las extensiones reales de la OP, preservando el valor ya elegido.
     */
    _upgradeRowSelects(row) {
        if (!row) return;
        const { tallas, colores, disponible } = this._getExtOptions();
        if (!disponible) return;

        const buildSelect = (list, cls, placeholder, cur) => {
            const sel = document.createElement('select');
            sel.className = `f-input-sm ${cls}`;
            sel.style.flex = '1';
            const curU = String(cur || '').toUpperCase().trim();
            sel.innerHTML = [`<option value="">${placeholder}</option>`]
                .concat(list.map(o => `<option value="${o}" ${o === curU ? 'selected' : ''}>${o}</option>`))
                .join('');
            return sel;
        };

        const tallaEl = row.querySelector('.c-talla');
        if (tallaEl && tallaEl.tagName !== 'SELECT' && tallas.length) {
            tallaEl.replaceWith(buildSelect(tallas, 'c-talla', 'Talla...', tallaEl.value.trim()));
        }
        const colorEl = row.querySelector('.c-color');
        if (colorEl && colorEl.tagName !== 'SELECT' && colores.length) {
            colorEl.replaceWith(buildSelect(colores, 'c-color', 'Color...', colorEl.value.trim()));
        }

        // Alimentar cantidad: si existe la combinación Talla+Color en las
        // extensiones de la OP, sugerir la cantidad disponible.
        const syncQty = () => {
            const t = row.querySelector('.c-talla')?.value?.trim().toUpperCase();
            const c = row.querySelector('.c-color')?.value?.trim().toUpperCase();
            if (!t || !c) return;
            const match = (this.activeLote?.extensiones || []).find(e =>
                String(e.talla || '').toUpperCase().trim() === t &&
                String(e.color || '').toUpperCase().trim() === c);
            const qty = row.querySelector('.c-cant');
            if (match && qty && (!qty.value || Number(qty.value) < 1)) qty.value = match.cantidad || 1;
        };
        row.querySelector('.c-talla')?.addEventListener('change', syncQty);
        row.querySelector('.c-color')?.addEventListener('change', syncQty);
    }

    /**
     * Refresca las filas ya creadas del modal cuando llegan las extensiones
     * de la OP (carga async): convierte inputs en selects poblados.
     */
    _refreshModalCodeRows() {
        const { disponible } = this._getExtOptions();
        if (!disponible) return;
        const modal = document.getElementById('cal-modal-novedad-dialog');
        const container = modal ? modal.querySelector('#modal-codes-list') : this.container.querySelector('#modal-codes-list');
        if (!container) return;
        const rows = container.querySelectorAll('.f-code-row');
        rows.forEach(row => this._upgradeRowSelects(row));
    }

    _guardarNovedadCalidadModal() {
        const modal = document.getElementById('cal-modal-novedad-dialog');
        if (!modal) return false;

        const tipo = modal.querySelector('#modal-nov-tipo')?.value;
        if (!tipo) {
            Toast.warning('Seleccione el tipo de novedad.');
            return false;
        }

        const sinProcesoCheck = modal.querySelector('#modal-check-sin-proceso');
        const procAntCheck = modal.querySelector('#modal-check-proceso-anterior');
        const procSel = modal.querySelector('#modal-cobro-proceso-val');

        // Legacy: SIN PROCESO solo aplica a PROMOCIONES
        let sinProceso = false;
        if (tipo === 'PROMOCIONES') sinProceso = !!sinProcesoCheck?.checked;

        // Legacy: PROCESO ANTERIOR solo aplica a COBROS, y el proceso es obligatorio si se marca
        let procesoAnterior = false;
        let procesoCobro = '';
        if (tipo === 'COBROS' && procAntCheck?.checked) {
            procesoAnterior = true;
            procesoCobro = procSel?.value?.trim() || '';
            if (!procesoCobro) {
                Toast.warning('Si marca proceso anterior, debe seleccionar el proceso correspondiente.');
                return false;
            }
        }

        // Validación estricta de filas (legacy: talla, color y cantidad obligatorias en todas)
        const rows = modal.querySelectorAll('#modal-codes-list .f-code-row');
        if (!rows.length) {
            Toast.warning('Agregue al menos una fila de talla/color/cantidad.');
            return false;
        }

        const codigos = [];
        let valido = true;
        rows.forEach(r => {
            const talla = r.querySelector('.c-talla')?.value.trim() || '';
            const color = r.querySelector('.c-color')?.value.trim() || '';
            const cantidad = parseInt(r.querySelector('.c-cant')?.value, 10) || 0;
            if (!talla || !color || !cantidad) { valido = false; return; }
            codigos.push({ talla, color, cantidad });
        });

        if (!valido || codigos.length === 0) {
            Toast.warning('Complete talla, color y cantidad en todas las filas.');
            return false;
        }

        // Compactar códigos repetidos (misma talla+color suman cantidad) — legado
        const codigosCompactados = this._compactarCodigosNovedad(codigos);

        // El tipo de novedad NO se modifica al guardar: SIEMPRE se persiste el
        // tipo base (COBROS, PROMOCIONES, ...). El proceso anterior de COBROS
        // se guarda en el campo `proceso`; la UI sí muestra "COBRO - PROCESO"
        // pero en BD el `tipo` sigue siendo "COBROS".
        const tipoBase = tipo;
        const displayTipo = tipoBase;

        const nuevaNovedad = {
            tipo: displayTipo,
            tipo_base: tipoBase,
            sin_proceso: sinProceso,
            proceso: procesoCobro || null,
            codigos: codigosCompactados,
            totalUnidades: codigosCompactados.reduce((acc, c) => acc + c.cantidad, 0)
        };

        // Si estamos editando, reemplazar la novedad existente
        const esEdicion = (this._editingNovedadIdx !== undefined && this._editingNovedadIdx !== null);
        
        if (esEdicion) {
            // Al editar: si el nuevo tipo/flags coincide con OTRA tarjeta existente,
            // fusionar en una sola (no dejar dos tarjetas iguales en la interfaz)
            const editIdx = this._editingNovedadIdx;
            const dupIdx = (tipoBase === 'COBROS')
                ? -1 // COBROS con proceso distinto mantiene tarjetas separadas
                : this._findIndiceDestinoNovedad(displayTipo, tipoBase, sinProceso, procesoCobro, editIdx);
            if (dupIdx !== -1) {
                const destino = this.novedadesAgregadas[dupIdx];
                destino.codigos = this._compactarCodigosNovedad(destino.codigos.concat(codigosCompactados));
                destino.totalUnidades = destino.codigos.reduce((acc, c) => acc + c.cantidad, 0);
                this.novedadesAgregadas.splice(editIdx, 1);
            } else {
                this.novedadesAgregadas[editIdx] = nuevaNovedad;
            }
            this._editingNovedadIdx = null;
            this._editingRowIdx = null;
        } else {
            // Merge: si ya existe una tarjeta del mismo tipo (+ mismo proceso/sin_proceso),
            // agregar las filas a esa tarjeta en vez de crear una duplicada
            let destinoIdx = -1;
            if (tipoBase === 'COBROS') {
                if (procesoCobro) {
                    // Mismo proceso anterior → misma tarjeta (definido por `proceso`, no por `tipo`)
                    destinoIdx = this.novedadesAgregadas.findIndex(n => (n.tipo_base === 'COBROS' || n.tipo === 'COBROS') && n.proceso === procesoCobro);
                } else {
                    destinoIdx = this.novedadesAgregadas.findIndex(n => (n.tipo_base === 'COBROS' || n.tipo === 'COBROS') && !n.proceso);
                }
            } else {
                destinoIdx = this._findIndiceDestinoNovedad(displayTipo, tipoBase, sinProceso, procesoCobro, -1);
            }

            if (destinoIdx !== -1) {
                const destino = this.novedadesAgregadas[destinoIdx];
                destino.codigos = this._compactarCodigosNovedad(destino.codigos.concat(codigosCompactados));
                destino.totalUnidades = destino.codigos.reduce((acc, c) => acc + c.cantidad, 0);
            } else {
                this.novedadesAgregadas.push(nuevaNovedad);
            }
        }

        this._renderNovedadesCalidadList();
        Toast.success(esEdicion ? 'Novedad actualizada.' : 'Novedad añadida al reporte.');
        return true;
    }

    _compactarCodigosNovedad(codigosArray) {
        const map = {};
        (codigosArray || []).forEach(c => {
            const key = `${c.talla}|${c.color}`;
            if (map[key]) map[key].cantidad += c.cantidad;
            else map[key] = { talla: c.talla, color: c.color, cantidad: c.cantidad };
        });
        return Object.values(map);
    }

    /**
     * Busca el índice de una tarjeta destino con el mismo tipo + flags,
     * ignorando el índice `excluirIdx` (útil al editar para no autofusionarse).
     * Retorna -1 si no hay coincidencia.
     */
    _findIndiceDestinoNovedad(displayTipo, tipoBase, sinProceso, procesoCobro, excluirIdx = -1) {
        // `tipo_base` ya no se persiste; para COBROS la agrupación depende solo
        // de `tipo === "COBROS"` (los objetos cargados sin `tipo_base` igual
        // deben fusionarse con los nuevos).
        const matchTipoBase = (n) => (tipoBase === 'COBROS'
            ? (n.tipo === 'COBROS' || (n.tipo_base || '') === 'COBROS')
            : (n.tipo_base || '') === (tipoBase || ''));
        return this.novedadesAgregadas.findIndex((n, i) =>
            i !== excluirIdx &&
            n.tipo === displayTipo &&
            matchTipoBase(n) &&
            !!n.sin_proceso === !!sinProceso &&
            (n.proceso || '') === (procesoCobro || '')
        );
    }

/**
     * Íconos descriptivos SVG para las novedades del lote (equivalente a FontAwesome del legacy).
     */
    _novIcon(k) {
        const I = {
            tag: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
            scissors: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>',
            alert: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
            percent: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>',
            money: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><line x1="6" y1="12" x2="6.01" y2="12"/><line x1="18" y1="12" x2="18.01" y2="12"/></svg>',
            dollar: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="6" x2="12" y2="18"/><path d="M16 8.5c0-1.5-1.79-2.5-4-2.5s-4 1-4 2.5 1.79 2.5 4 2.5 4 1 4 2.5-1.79 2.5-4 2.5-4-1-4-2.5"/></svg>',
            invoice: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
            water: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>',
            clock: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
            trash: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>'
        };
        return I[k] || I.tag;
    }

    /**
     * Tema (color + ícono + label) por tipo de novedad, replicando el original legacy.
     */
    _novedadTheme(n) {
        const t = n.tipo || '';
        const tb = n.tipo_base || '';
        if (t === 'SIN CONFECCIONAR') return { color: '#ef4444', bg: '#fef2f2', icon: 'scissors', label: t };
        if (t === 'PROMOCIONES') {
            if (n.sin_proceso) return { color: '#db2777', bg: '#fdf2f8', icon: 'alert', label: 'PROMOCIÓN - SIN PROCESO' };
            return { color: '#f59e0b', bg: '#fffbeb', icon: 'percent', label: t };
        }
        // COBROS: en BD `tipo` SIEMPRE es "COBROS" (el detalle está en `proceso`),
        // pero la UI muestra "COBRO - PROCESO" cuando hay proceso anterior.
        if (t.startsWith('COBRO -')) return { color: '#8b5cf6', bg: '#f5f3ff', icon: 'money', label: t }; // legado guardado antes del fix
        if (t === 'COBROS' || tb === 'COBROS') {
            const label = n.proceso ? `COBRO - ${n.proceso}` : 'COBROS';
            return n.proceso
                ? { color: '#8b5cf6', bg: '#f5f3ff', icon: 'money', label }
                : { color: '#10b981', bg: '#ecfdf5', icon: 'invoice', label };
        }
        if (t === 'LAVADO') return { color: '#6366f1', bg: '#eef2ff', icon: 'water', label: t };
        if (t === 'PENDIENTES' || tb === 'PENDIENTES') return { color: '#0891b2', bg: '#ecfeff', icon: 'clock', label: t };
        return { color: '#3b82f6', bg: '#eff6ff', icon: 'tag', label: t };
    }
    _renderNovedadesCalidadList() {
        const container = this.container.querySelector('#cal-novedades-cards-list');
        if (!container) return;

        // Delegación única: se asigna una sola vez por nodo contenedor.
        // El contenedor NO se re-crea en cada render (solo su innerHTML), así el listener nunca se duplica.
        if (!container.dataset.eventsBound) {
            container.onclick = (e) => {
                const btn = e.target.closest('button');
                if (!btn) return;
                e.stopPropagation();
                e.preventDefault();
                const idx = parseInt(btn.dataset.index, 10);
                if (isNaN(idx)) return;

                if (btn.classList.contains('f-btn-edit-nov-card')) {
                    this._editNovedad(idx);
                } else if (btn.classList.contains('f-btn-del-nov-card')) {
                    const ci = parseInt(btn.dataset.code, 10);
                    const grp = this.novedadesAgregadas[idx];
                    if (!grp) return;
                    grp.codigos.splice(ci, 1);
                    if (grp.codigos.length === 0) {
                        this.novedadesAgregadas.splice(idx, 1);
                    } else {
                        grp.totalUnidades = grp.codigos.reduce((a, c) => a + c.cantidad, 0);
                    }
                    this._renderNovedadesCalidadList();
                }
            };
            container.dataset.eventsBound = 'true';
        }

        if (!this.novedadesAgregadas.length) {
            container.innerHTML = '';
            return;
        }

        container.innerHTML = this.novedadesAgregadas.map((n, idx) => {
            const th = this._novedadTheme(n);
            const rows = n.codigos.map((c, ci) => `
                <div class="f-nov-tr" title="${c.talla} / ${c.color}">
                    <span class="f-nov-talla" title="${c.talla}">${c.talla}</span>
                    <span class="f-nov-color" title="${c.color}">${c.color}</span>
                    <span class="f-nov-cant">${c.cantidad}</span>
                    <span class="f-nov-actions">
                        <button type="button" class="f-btn-del-nov-card" data-index="${idx}" data-code="${ci}" title="Eliminar">
                            ${this._novIcon('trash')}
                        </button>
                    </span>
                </div>
            `).join('');

            return `
                <div class="f-nov-table-card" style="border-top-color:${th.color};">
                    <div class="f-nov-table-head" style="background:${th.bg};color:${th.color};">
                        <span class="f-nov-tipo-ico" style="color:inherit;">${this._novIcon(th.icon)}</span>
                        <span class="f-nov-table-tipo">${th.label}</span>
                        <span class="f-nov-table-units">${n.totalUnidades} UDS.</span>
                        <span class="f-nov-card-actions">
                            <button type="button" class="f-btn-edit-nov-card" data-index="${idx}" title="Editar">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
                            </button>
                        </span>
                    </div>
                    <div class="f-nov-table">
                        <div class="f-nov-tr f-nov-tr-head">
                            <span>Talla</span>
                            <span>Color</span>
                            <span style="text-align:center;">Cant.</span>
                            <span style="text-align:right;">Acción</span>
                        </div>
                        ${rows}
                    </div>
                </div>
            `;
        }).join('');

        // FIN: la delegación ya quedó bindeada arriba (una sola vez por contenedor).
    }

    /**
     * Abre el modal de novedad para editar una existente
     */
    _editNovedad(idx) {
        const novedad = this.novedadesAgregadas[idx];
        if (!novedad) return;
        this._editingNovedadIdx = idx;
        this._openModalNovedad(novedad);
    }

    _limpiarFormulario() {
        // 1. Reset básico del formulario HTML
        const form = this.container.querySelector('#form-calidad-full');
        if (form) form.reset();

        // 2. Limpieza explícita de todos los inputs y selects
        const elementsToClear = [
            '#cal-tipo-visita',
            '#cal-conclusion',
            '#cal-destino-tipo',
            '#cal-destino-proceso',
            '#cal-destino-otro-text',
            '#cal-destino-planta-input',
            '#cal-ronda-compromiso',
            '#cal-contra-paqueteo',
            '#cal-contra-etiqueta',
            '#cal-contra-marquilla',
            '#cal-contra-placa',
            '#cal-contra-sesgos',
            '#cal-contra-costuras',
            '#cal-contra-costuras-internas',
            '#cal-contra-costuras-externas',
            '#cal-contra-medidas',
            '#cal-contra-medidas-tiras',
            '#cal-contra-medidas-elasticos',
            '#cal-contra-atraques',
            '#cal-contra-hilos',
            '#cal-observaciones-text',
            '#cal-proc-ant-proceso',
            '#cal-proc-ant-obs'
        ];
        elementsToClear.forEach(selector => {
            const el = this.container.querySelector(selector);
            if (el) el.value = '';
        });
        const hilosEl = this.container.querySelector('#cal-contra-hilos');
        if (hilosEl) hilosEl.value = 'Tono a Tono';
        this.container.querySelector('#cal-observaciones-text')?.removeAttribute('data-auto-generated');

        // 3. Reset Slider de Avance y Badge
        const sliderAvance = this.container.querySelector('#cal-slider-avance');
        if (sliderAvance) sliderAvance.value = '0';
        const badgeAvance = this.container.querySelector('#cal-avance-badge');
        if (badgeAvance) badgeAvance.textContent = '0%';

        // 4. Reset Novedades
        this.novedadesAgregadas = [];
        this._editingNovedadIdx = null;
        this._editingRowIdx = null;
        const listEl = this.container.querySelector('#cal-novedades-cards-list');
        if (listEl) listEl.innerHTML = '';

        // 5. Reset Dropzone de fotos
        if (this.dropzone) this.dropzone.clear();

        // 6. Reset Firma Digital (modal compartido)
        this.firmaSvg = null;
        this._pintarEstadoFirma();

        // 7. Reset GPS
        this.gpsData = { lat: null, lng: null, enabled: null };
        this._pintarEstadoGPS();
        // Limpiar iframe del mapa y ocultar sección
        const iframe = this.container.querySelector('#cal-gps-iframe');
        if (iframe) iframe.src = '';
        const section = this.container.querySelector('#cal-gps-section');
        if (section) section.style.display = 'none';

        // 9. Reset secciones y wrappers condicionales
        const wrapsToHide = [
            '#cal-proc-ant-section',
            '#btn-rechazar-proc-ant',
            '#cal-destino-section',
            '#cal-destino-proceso-wrap',
            '#cal-destino-otro-wrap',
            '#cal-destino-planta-wrap',
            '#cal-avance-section',
            '#cal-ronda-section',
            '#cal-contra-section',
            '#cal-novedades-section'
        ];
        wrapsToHide.forEach(sel => {
            const el = this.container.querySelector(sel);
            if (el) el.style.display = 'none';
        });

        // 10. Reevaluar visibilidad condicional
        this._actualizarVisibilidadCondicional();

        Toast.info('Formulario restablecido.');
    }

    /**
     * Devuelve el SVG vectorial de la firma capturada con el modal compartido.
     * El formato es `<svg ...>...</svg>` en texto plano (columna `firma`),
     * el mismo que genera el legacy `FirmaTaller.getSVG()`.
     * Devuelve null si aún no se ha firmado (no se debe guardar nada).
     */
    _generarFirmaSvg() {
        return this.firmaSvg || null;
    }

    /**
     * Payload de localización para el envío:
     *   - Si NO hay localización activa → null (no se guarda nada).
     *   - Si está activa con coords válidas → solo { lat, lng }.
     * Nunca envía { lat: null, lng: null, enabled: true }.
     */
    _getGpsPayload() {
        const g = this.gpsData || {};
        if (!g.enabled) return null;
        const lat = Number(g.lat);
        const lng = Number(g.lng);
        if (Number.isNaN(lat) || Number.isNaN(lng) || lat === 0 || lng === 0) return null;
        return { lat, lng };
    }

    async _handleSubmit() {
        if (!this.activeLote) {
            Toast.warning('Por favor busque y seleccione una OP / Lote en la parte superior antes de enviar.');
            return;
        }



        // Validar proceso anterior si la sección está visible/abierta
        const procAntSection = this.container.querySelector('#cal-proc-ant-section');
        if (procAntSection && procAntSection.style.display !== 'none') {
            const procAntProceso = this.container.querySelector('#cal-proc-ant-proceso')?.value || '';
            const procAntObs = this.container.querySelector('#cal-proc-ant-obs')?.value?.trim() || '';
            if (!procAntProceso) {
                Toast.warning('Seleccione el proceso anterior que se rechaza.');
                return;
            }
            if (!procAntObs) {
                Toast.warning('Ingrese las observaciones del rechazo del proceso anterior.');
                return;
            }
        }

        // Validación CONTRAMUESTRA: Instrucción de Paqueteo y Ubicación de
        // Etiqueta son OBLIGATORIAS (contenido real, no solo espacios).
        const tipoVisitaValidacion = this.container.querySelector('#cal-tipo-visita')?.value || '';
        if (tipoVisitaValidacion === 'CONTRAMUESTRA') {
            if (!(this.container.querySelector('#cal-contra-paqueteo')?.value?.trim())) {
                Toast.warning('La Instrucción de Paqueteo es obligatoria para la contramuestra.');
                return;
            }
            if (!(this.container.querySelector('#cal-contra-etiqueta')?.value?.trim())) {
                Toast.warning('La Ubicación de Etiqueta es obligatoria para la contramuestra.');
                return;
            }
        }

        // Validación RONDA: el porcentaje de avance es OBLIGATORIO en ronda
        // (en CONTRAMUESTRA es opcional).
        if (tipoVisitaValidacion === 'RONDA') {
            const avanceRonda = parseInt(this.container.querySelector('#cal-slider-avance')?.value || 0, 10);
            if (Number.isNaN(avanceRonda) || avanceRonda <= 0) {
                Toast.warning('Seleccione el porcentaje de avance para el reporte de Ronda.');
                return;
            }
        }

        const btn = this.container.querySelector('#btn-submit-calidad-final');
        if (btn) {
            btn.disabled = true;
            btn.classList.add('is-loading');
        }

        try {
            const firmaSvg = this._generarFirmaSvg();
            const tipoVisitaSel = this.container.querySelector('#cal-tipo-visita')?.value || '';
            // CONTRAMUESTRA: 13 text → textarea (f-textarea) + hidden de sheets.
            // Viajan en UNA sola llamada `instrucciones` (jsonb, SIN cita).
            const contraVal = (id) => this.container.querySelector(id)?.value?.trim() || null;
            const instruccionesContra = tipoVisitaSel === 'CONTRAMUESTRA' ? {
                paqueteo:         contraVal('#cal-contra-paqueteo'),
                etiqueta:         contraVal('#cal-contra-etiqueta'),
                marquilla:        contraVal('#cal-contra-marquilla'),
                placa:            contraVal('#cal-contra-placa'),
                sesgos:           contraVal('#cal-contra-sesgos'),
                costuras:         contraVal('#cal-contra-costuras'),
                costurasInternas: contraVal('#cal-contra-costuras-internas'),
                costurasExternas: contraVal('#cal-contra-costuras-externas'),
                medidas:          contraVal('#cal-contra-medidas'),
                medidasTiras:     contraVal('#cal-contra-medidas-tiras'),
                medidasElasticos: contraVal('#cal-contra-medidas-elasticos'),
                atraques:         contraVal('#cal-contra-atraques'),
                hilos:            contraVal('#cal-contra-hilos')
            } : null;
            const payload = {
                lote: this.activeLote.lote || this.activeLote.op,
                op: this.activeLote.op || this.activeLote.lote,
                planta: this.activeLote.planta,
                modulo: this.activeLote.modulo || this.activeLote.linea,
                linea: this.activeLote.linea,
                cuento: this.activeLote.cuento || this.activeLote.modulo || this.activeLote.linea,
                referencia: this.activeLote.referencia,
                tipoPrenda: this.activeLote.tipoPrenda,
                prenda: this.activeLote.tipoPrenda || this.activeLote.descripcion || this.activeLote.prenda,
                descripcion: this.activeLote.descripcion || this.activeLote.tipoPrenda,
                proceso: this.activeLote.proceso || this.activeLote.PROCESO || '',
                genero: this.activeLote.genero || '',
                tejido: this.activeLote.tejido || '',
                fechaSalida: this.activeLote.fechaSalida || this.activeLote.salida || this.activeLote.SALIDA || '',
                fechaEntrega: this.activeLote.fechaEntrega || this.activeLote.entrada || this.activeLote.ENTRADA || '',
                salida: this.activeLote.fechaSalida || this.activeLote.salida || this.activeLote.SALIDA || '',
                entrada: this.activeLote.fechaEntrega || this.activeLote.entrada || this.activeLote.ENTRADA || '',
                productora: this.activeLote.idProductora || this.activeLote.productora || this.activeLote.PRODUCTORA || '',
                idProductora: this.activeLote.idProductora || this.activeLote.productora || '',
                nombreProductora: (() => {
                    // Priorizar el nombre ya resuelto en el lote
                    const directo = this.activeLote.nombreProductora || this.activeLote.productora_nombre || '';
                    if (directo) return directo;
                    // Resolver nombre COMPLETO desde el catálogo (p.productora = nombre legal)
                    const idProd = String(this.activeLote.idProductora || this.activeLote.productora || '').trim();
                    if (idProd && this.loteSelector?.productoras?.length) {
                        const found = this.loteSelector.productoras.find(p => {
                            const id = p.id_productora ?? p.id ?? p.nit;
                            return id !== undefined && String(id) === idProd;
                        });
                        if (found?.productora) return String(found.productora).trim();
                    }
                    return '';
                })(),
                cantidadTotal: this.activeLote.cantidad,
                // El correo real viaja en el payload (columna 'email' en BD); la UI muestra el nombre del auditor
                email: this.currentUser?.email || this.currentUser?.correo || '',
                tipoVisita: this.container.querySelector('#cal-tipo-visita')?.value,
                conclusion: this.container.querySelector('#cal-conclusion')?.value,
                destinoTipo: this.container.querySelector('#cal-destino-tipo')?.value,
                destinoProceso: this.container.querySelector('#cal-destino-proceso')?.value,
                destinoOtro: this.container.querySelector('#cal-destino-otro-text')?.value,
                destinoPlanta: this.container.querySelector('#cal-destino-planta-input')?.value,
                avanceProduccion: parseInt(this.container.querySelector('#cal-slider-avance')?.value || 0, 10),
                // `tipo_base` es helper interno de la UI (agrupar tarjetas); NO se envía
                novedadesAsociadas: this.novedadesAgregadas.map(n => {
                    const { tipo_base, ...rest } = n;
                    return rest;
                }),
                observaciones: this.container.querySelector('#cal-observaciones-text')?.value,
                aql: this.aqlConfig,
                gps: this._getGpsPayload(),
                firma: firmaSvg,
                fotos: this.dropzone ? this.dropzone.getFiles() : [],
                auditor: this.currentUser?.displayName || this.currentUser?.nombre || 'Auditor',
                procesoAnterior: (() => {
                    const section = this.container.querySelector('#cal-proc-ant-section');
                    if (!section || section.style.display === 'none') return null;
                    const proceso = this.container.querySelector('#cal-proc-ant-proceso')?.value || '';
                    const obs = this.container.querySelector('#cal-proc-ant-obs')?.value?.trim() || '';
                    if (!proceso || !obs) return null;
                    return { estado: 'RECHAZADO', proceso, observaciones: obs };
                })(),
                // RONDA
                compromisoRonda: this.container.querySelector('#cal-ronda-compromiso')?.value || null,
                // CONTRAMUESTRA — una sola llamada `instrucciones` (jsonb, ya armada arriba).
                instrucciones: instruccionesContra,
                paqueteo:          instruccionesContra?.paqueteo ?? null,
                ubicacionEtiqueta: instruccionesContra?.etiqueta ?? null,
                marquilla:         instruccionesContra?.marquilla ?? null,
                placa:             instruccionesContra?.placa ?? null,
                sesgos:            instruccionesContra?.sesgos ?? null,
                costuras:          instruccionesContra?.costuras ?? null,
                costurasInternas:  instruccionesContra?.costurasInternas ?? null,
                costurasExternas:  instruccionesContra?.costurasExternas ?? null,
                medidas:           instruccionesContra?.medidas ?? null,
                medidasTiras:      instruccionesContra?.medidasTiras ?? null,
                medidasElasticos:  instruccionesContra?.medidasElasticos ?? null,
                atraques:          instruccionesContra?.atraques ?? null,
                hilos:             instruccionesContra?.hilos ?? null,
                // Cita: ya no se captura en calidad (módulo Citas). Se conserva el valor previo.
                cita:              this._citaOriginal ?? null,
                // Alias legacy: misma referencia que instrucciones (una sola llamada).
                // Se asigna DESPUÉS del payload porque instruccionesContra ya existe.
                contramuestraDetalle: instruccionesContra,
            };

            let res;
            if (this.isEdit) {
                const updatePayload = {
                    ...payload,
                    id_reporte: this.idReporte,
                    idReporte: this.idReporte
                };
                res = await this.submitUseCase.actualizar(updatePayload);
                Toast.success(res?.message || `Reporte ${this.idReporte} actualizado exitosamente.`);
            } else {
                res = await this.submitUseCase.execute(payload);
                Toast.success(res?.message || 'Auditoría de calidad registrada con éxito.');
            }

            if (!this.isEdit) {
                this._limpiarFormulario();
            }
            if (typeof this.onSuccess === 'function') {
                this.onSuccess(res);
            }
        } catch (err) {
            Toast.error(err.message || 'Ocurrió un error al guardar la auditoría.');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.classList.remove('is-loading');
            }
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  MODALES DE BANDERINES DE SECCIÓN
    // ─────────────────────────────────────────────────────────────

    /**
     * Marca el banderín en sólido (.active) mientras SU modal esté abierto.
     * Observa solo ese backdrop: lo pinta al insertarlo en el DOM y lo
     * despinta cuando ese backdrop se elimina (cierre real), con respaldo
     * por si el cierre solo quita `.visible` sin remover el nodo.
     */
    _trackBanderinModal(bnrId, backdropId) {
        const btn = this.container?.querySelector(`#${bnrId}`);
        if (!btn) return () => {};
        this.container.querySelectorAll('.cal-bnr.active').forEach(b => {
            if (b.id !== bnrId) b.classList.remove('active');
        });
        btn.classList.add('active');
        const clear = () => btn.classList.remove('active');
        const obs = new MutationObserver(() => {
            if (!document.getElementById(backdropId)) { clear(); obs.disconnect(); }
        });
        obs.observe(document.body, { childList: true, subtree: true });
        // Respaldo: si el modal se cierra con animación (quita .visible y
        // luego remueve), despintar cuando ya no quede visible.
        const fallbackTimer = setTimeout(() => {
            const bd = document.getElementById(backdropId);
            if (bd && !bd.classList.contains('visible')) clear();
        }, 600);
        return () => { clear(); obs.disconnect(); clearTimeout(fallbackTimer); };
    }

    /** Abre el modal de Datos del Lote con acordeones: Datos + Historial de Calidad */
    _openDatosModal() {
        const id = 'cal-sec-modal-datos';
        document.getElementById(id)?.remove();
        const _untrackDatos = this._trackBanderinModal('bnr-datos', id);

        const lote = this.activeLote;

        const backdrop = document.createElement('div');
        backdrop.id = id;
        backdrop.className = 'f-modal-backdrop';
        backdrop.innerHTML = `
            <div class="f-modal-sheet">
                <div class="f-sheet-header" style="margin-bottom:10px;">
                    <div class="f-sheet-pill"></div>
                    <div class="f-sheet-title-row">
                        <div class="f-sheet-title-icon">
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                <polyline points="14 2 14 8 20 8"/>
                                <line x1="16" y1="13" x2="8" y2="13"/>
                                <line x1="16" y1="17" x2="8" y2="17"/>
                                <line x1="10" y1="9" x2="8" y2="9"/>
                            </svg>
                        </div>
                        <div>
                            <h3 class="f-sheet-title">Datos del Lote</h3>
                            <p class="f-sheet-subtitle">${lote ? `OP ${lote.op || lote.lote} · ${lote.planta || lote.nombre_planta || ''}` : 'Sin OP seleccionada'}</p>
                        </div>
                    </div>
                </div>
                <div class="f-sheet-body" style="padding:0;">
                    ${lote ? `
                    <div class="nov-acc open" id="cal-acc-hist">
                        <button type="button" class="nov-acc-head" id="cal-acc-hist-head" aria-expanded="true">
                            <span class="nov-acc-title">
                                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <circle cx="12" cy="12" r="10"/>
                                    <polyline points="12 6 12 12 16 14"/>
                                </svg>
                                Historial de Calidad
                            </span>
                            <svg class="nov-acc-chev" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                        </button>
                        <div class="nov-acc-body">
                            <div id="cal-hist-body" class="nov-hist-container">
                                ${appLoaderHtml()}
                            </div>
                        </div>
                    </div>
                    <div class="nov-acc" id="cal-acc-datos">
                        <button type="button" class="nov-acc-head" id="cal-acc-datos-head" aria-expanded="false">
                            <span class="nov-acc-title">
                                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                    <polyline points="14 2 14 8 20 8"/>
                                </svg>
                                Datos del lote
                            </span>
                            <svg class="nov-acc-chev" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                        </button>
                        <div class="nov-acc-body">
                            <div class="cal-lote-chips-grid">
                                <div class="cal-lote-chip">
                                    <span class="cal-chip-lbl">REFERENCIA</span>
                                    <span class="cal-chip-val">${(lote.referencia || '—').toUpperCase()}</span>
                                </div>
                                <div class="cal-lote-chip">
                                    <span class="cal-chip-lbl">LÍNEA</span>
                                    <span class="cal-chip-val">${(lote.modulo || lote.linea || '—').toUpperCase()}</span>
                                </div>
                                <div class="cal-lote-chip">
                                    <span class="cal-chip-lbl">PROCESO</span>
                                    <span class="cal-chip-val">${(lote.proceso || '—').toUpperCase()}</span>
                                </div>
                                <div class="cal-lote-chip">
                                    <span class="cal-chip-lbl">PRENDA</span>
                                    <span class="cal-chip-val">${(lote.tipoPrenda || lote.prenda || '—').toUpperCase()}</span>
                                </div>
                                <div class="cal-lote-chip">
                                    <span class="cal-chip-lbl">GÉNERO</span>
                                    <span class="cal-chip-val">${(lote.genero || '—').toUpperCase()}</span>
                                </div>
                                <div class="cal-lote-chip">
                                    <span class="cal-chip-lbl">CANTIDAD</span>
                                    <span class="cal-chip-val">${(lote.cantidad ?? 0).toLocaleString()}</span>
                                </div>
                                <div class="cal-lote-chip">
                                    <span class="cal-chip-lbl">SALIDA</span>
                                    <span class="cal-chip-val">${lote.fechaSalida || lote.salida || '—'}</span>
                                </div>
                                <div class="cal-lote-chip">
                                    <span class="cal-chip-lbl">ENTREGA</span>
                                    <span class="cal-chip-val">${lote.fechaEntrega || lote.entrada || '—'}</span>
                                </div>
                                <div class="cal-lote-chip cal-lote-chip--full">
                                    <span class="cal-chip-lbl">PRODUCTORA</span>
                                    <span class="cal-chip-val">${(lote.productora || '—').toUpperCase()}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                    ` : `
                    <div class="cal-empty-modal-state">
                        <div class="cal-empty-icon">
                            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                <polyline points="14 2 14 8 20 8"/>
                                <line x1="16" y1="13" x2="8" y2="13"/>
                                <line x1="16" y1="17" x2="8" y2="17"/>
                                <line x1="10" y1="9" x2="8" y2="9"/>
                            </svg>
                        </div>
                        <p class="cal-empty-title">Debes seleccionar una OP</p>
                        <p class="cal-empty-desc">Selecciona una orden de producción para ver los datos del lote y sus especificaciones técnicas.</p>
                    </div>
                    `}
                </div>
                <div class="f-sheet-footer" style="margin-top:12px;">
                    <button type="button" class="f-btn-primary" id="cal-sec-datos-close">Cerrar</button>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);
        requestAnimationFrame(() => backdrop.classList.add('visible'));

        const close = () => {
            backdrop.classList.remove('visible');
            setTimeout(() => { backdrop.remove(); _untrackDatos(); }, 260);
        };
        backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
        backdrop.querySelector('.f-sheet-pill')?.addEventListener('click', close);
        backdrop.querySelector('#cal-sec-datos-close')?.addEventListener('click', close);

        // Acordeón datos — toggle simple
        const _toggleAcc = (headId, accId) => {
            const head = backdrop.querySelector(`#${headId}`);
            const acc  = backdrop.querySelector(`#${accId}`);
            head?.addEventListener('click', () => {
                const isOpen = acc?.classList.toggle('open');
                head.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            });
        };
        _toggleAcc('cal-acc-datos-head', 'cal-acc-datos');
        _toggleAcc('cal-acc-hist-head', 'cal-acc-hist');

        // Historial — carga inmediata apenas se abre el modal
        if (lote) {
            this._cargarHistorialEnModal(backdrop, lote);
        }
    }

    // ─── Historial de calidad — carga y render ────────────────────────────────

    async _cargarHistorialEnModal(backdrop, lote) {
        const body        = backdrop.querySelector('#cal-hist-body');
        if (!body) return;

        const op          = Number(lote?.op || lote?.lote || 0);
        const idProductora = String(lote?.idProductora || lote?.id_productora || '');
        const cacheKey    = `${op}_${idProductora}`;

        if (this._historialCache?.key === cacheKey) {
            this._renderHistorialItems(body, this._historialCache.data);
            return;
        }

        body.innerHTML = appLoaderHtml();

        try {
            if (!this.getCalidadHistorialUseCase) throw new Error('UseCase de historial no disponible');
            const reportes = await this.getCalidadHistorialUseCase.execute({ op, idProductora });
            this._historialCache = { key: cacheKey, data: reportes };
            this._renderHistorialItems(body, reportes);
        } catch (err) {
            console.error('[CalidadSubForm] Error cargando historial:', err);
            body.innerHTML = `
                <div class="nov-hist-error">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="10"/>
                        <line x1="12" y1="8" x2="12" y2="12"/>
                        <line x1="12" y1="16" x2="12.01" y2="16"/>
                    </svg>
                    <span>No se pudo cargar el historial</span>
                </div>`;
        }
    }

    _renderHistorialItems(body, reportes) {
        const TIPO_CFG = {
            'AUDITORIA':     { label: 'Auditoría',     bg: '#eff6ff', color: '#2563eb' },
            'RONDA':         { label: 'Ronda',         bg: '#f0fdf4', color: '#16a34a' },
            'CONTRAMUESTRA': { label: 'Contramuestra', bg: '#fefce8', color: '#ca8a04' },
            'CDI':           { label: 'CDI',           bg: '#fdf2f8', color: '#9333ea' },
            'REINSPECCION':  { label: 'Reinspección',  bg: '#fff7ed', color: '#ea580c' },
        };

        const _norm    = (t = '') => t.toUpperCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const _cfgTipo = (t = '') => TIPO_CFG[_norm(t)] || TIPO_CFG[t.toUpperCase().trim()] || { label: t || 'Visita', bg: '#f8fafc', color: '#475569' };

        const _fmtFecha = (raw = '') => {
            if (!raw) return '—';
            try {
                const d = new Date(raw);
                if (isNaN(d.getTime())) return raw;
                return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
            } catch (_) { return raw; }
        };

        const _estadoColor = (c = '') => {
            const u = c.toUpperCase().trim();
            if (u.includes('APROBADO') || u.includes('SATISFACTORIO') || u.includes('CUMPLE')) return '#10b981';
            if (u.includes('RECHAZADO') || u.includes('NO CUMPLE')) return '#f43f5e';
            if (u.includes('CONDICIONAL') || u.includes('OBSERVACION') || u.includes('OBSERVACIÓN')) return '#f59e0b';
            return '#64748b';
        };

        if (!Array.isArray(reportes) || !reportes.length) {
            body.innerHTML = `
                <div class="nov-acc-empty">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#cbd5e1" stroke-width="1.5" style="display:block;margin:0 auto 6px;">
                        <circle cx="12" cy="12" r="10"/>
                        <polyline points="12 6 12 12 16 14"/>
                    </svg>
                    Sin reportes de calidad para esta OP
                </div>`;
            return;
        }

        body.innerHTML = `
            <div class="nov-hist-list" id="cal-hist-list">${reportes.map((r, idx) => {
            const cfg        = _cfgTipo(r.tipo_visita);
            const fecha      = _fmtFecha(r.fecha);
            const concl      = r.conclusion || '—';
            const conclColor = _estadoColor(concl);
            const auditor    = r.auditor || '—';
            const u          = concl.toUpperCase();
            const iconEstado = u.includes('APROBADO') || u.includes('CUMPLE')
                ? `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="${conclColor}" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`
                : u.includes('RECHAZADO') || u.includes('NO CUMPLE')
                ? `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="${conclColor}" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`
                : `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="${conclColor}" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;

            return `
                <div class="nov-hist-item" data-idx="${idx}" data-id="${r.id_reporte || ''}">
                    <div class="nov-hist-item-top">
                        <span class="nov-hist-tipo-badge" style="background:${cfg.bg};color:${cfg.color};">${cfg.label}</span>
                        <span class="nov-hist-fecha">${fecha}</span>
                    </div>
                    <div class="nov-hist-item-row">
                        <span class="nov-hist-estado" style="color:${conclColor};">
                            ${iconEstado}
                            ${concl}
                        </span>
                    </div>
                    <div class="nov-hist-item-footer">
                        <span class="nov-hist-item-auditor">
                            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                            ${auditor}
                        </span>
                        <button class="nov-hist-btn-ver" data-id="${r.id_reporte || ''}" data-idx="${idx}" title="Ver reporte en PDF">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                                <circle cx="12" cy="12" r="3"/>
                            </svg>
                            Ver
                        </button>
                    </div>
                </div>`;
        }).join('')}</div>`;

        // Bind botones "Ver"
        body.querySelectorAll('.nov-hist-btn-ver').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const idReporte = btn.dataset.id;
                if (!idReporte) return;
                await this._abrirReporteHistorial(idReporte, btn);
            });
        });
    }

    async _abrirReporteHistorial(idReporte, btnEl) {
        const original = btnEl.innerHTML;
        btnEl.disabled = true;
        btnEl.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" style="animation:spin 0.7s linear infinite;"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`;

        try {
            if (!this.dataService) throw new Error('dataService no disponible');
            const res = await this.dataService.obtenerReporteHistorial(idReporte);
            const reporte = res?.data || res;
            if (!reporte) throw new Error('No se recibieron datos del reporte');

            localStorage.setItem('printReporteCalidad', JSON.stringify(reporte));

            const pathname = window.location.pathname.replace(/\/[^/]*\.html$/, '/').replace(/\/$/, '');
            const url = `${window.location.origin}${pathname}/reports/calidad.html`;
            window.open(url, '_blank');
        } catch (err) {
            console.error('[CalidadSubForm] Error abriendo reporte:', err);
            Toast.error('No se pudo abrir el reporte: ' + err.message);
        } finally {
            btnEl.disabled = false;
            btnEl.innerHTML = original;
        }
    }

    /** Abre el modal de Parámetros AQL */
    _openAqlModal() {
        const id = 'cal-sec-modal-aql';
        document.getElementById(id)?.remove();
        const _untrackAql = this._trackBanderinModal('bnr-aql', id);

        const lote = this.activeLote;
        const cfg = this.aqlConfig;

        const backdrop = document.createElement('div');
        backdrop.id = id;
        backdrop.className = 'f-modal-backdrop';

        if (!lote) {
            backdrop.innerHTML = `
                <div class="f-modal-sheet">
                    <div class="f-sheet-header">
                        <div class="f-sheet-pill"></div>
                        <div class="f-sheet-title-row">
                            <div class="f-sheet-title-icon">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
                                </svg>
                            </div>
                            <div>
                                <h3 class="f-sheet-title">Muestreo AQL</h3>
                                <p class="f-sheet-subtitle">Sin OP seleccionada</p>
                            </div>
                        </div>
                    </div>
                    <div class="f-sheet-body">
                        <div class="cal-empty-modal-state">
                            <div class="cal-empty-icon">
                                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
                                </svg>
                            </div>
                            <p class="cal-empty-title">Debes seleccionar una OP</p>
                            <p class="cal-empty-desc">El muestreo AQL requiere las cantidades del lote para calcular el tamaño de muestra y los límites de aceptación (Ac / Re).</p>
                        </div>
                    </div>
                    <div class="f-sheet-footer">
                        <button type="button" class="f-btn-primary" id="cal-aql-modal-cancel">Cerrar</button>
                    </div>
                </div>
            `;
            document.body.appendChild(backdrop);
            requestAnimationFrame(() => backdrop.classList.add('visible'));

            const close = () => {
                backdrop.classList.remove('visible');
                setTimeout(() => { backdrop.remove(); _untrackAql(); }, 260);
            };
            backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
            backdrop.querySelector('.f-sheet-pill')?.addEventListener('click', close);
            backdrop.querySelector('#cal-aql-modal-cancel')?.addEventListener('click', close);
            return;
        }

        backdrop.innerHTML = `
            <div class="f-modal-sheet">
                <div class="f-sheet-header">
                    <div class="f-sheet-pill"></div>
                    <div class="f-sheet-title-row">
                        <div class="f-sheet-title-icon">
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
                            </svg>
                        </div>
                        <div>
                            <h3 class="f-sheet-title">Muestreo AQL</h3>
                            <p class="f-sheet-subtitle">Nivel ${cfg.nivel} · AQL ${cfg.aqlNivel} · Muestra ${cfg.muestra ?? 0} uds</p>
                        </div>
                    </div>
                </div>
                <div class="f-sheet-body">
                    <div class="f-aql-config-grid">
                        <div class="f-aql-config-item">
                            <span class="f-aql-config-lbl">Nivel Inspección</span>
                            <select class="f-aql-config-select" id="cal-aql-modal-nivel">
                                ${['I','II','III'].map(n => `<option value="${n}" ${cfg.nivel === n ? 'selected' : ''}>${n}</option>`).join('')}
                            </select>
                        </div>
                        <div class="f-aql-config-item">
                            <span class="f-aql-config-lbl">Nivel AQL</span>
                            <select class="f-aql-config-select" id="cal-aql-modal-aqln">
                                ${['1.0','1.5','2.5','4.0','6.5'].map(n => `<option value="${n}" ${cfg.aqlNivel === n ? 'selected' : ''}>${n}</option>`).join('')}
                            </select>
                        </div>
                    </div>
                    <div class="f-aql-stats-row" style="margin-top:16px;">
                        <div class="f-aql-stat-box">
                            <span class="lbl">Muestra</span>
                            <span class="num" id="cal-aql-modal-n">${cfg.muestra ?? 0}</span>
                            <span class="sub">unidades</span>
                        </div>
                        <div class="f-aql-stat-box accept">
                            <span class="lbl">AC</span>
                            <span class="num" id="cal-aql-modal-ac">${cfg.ac ?? 0}</span>
                            <span class="sub">aceptar</span>
                        </div>
                        <div class="f-aql-stat-box reject">
                            <span class="lbl">RE</span>
                            <span class="num" id="cal-aql-modal-re">${cfg.re ?? 1}</span>
                            <span class="sub">rechazar</span>
                        </div>
                    </div>
                    <p style="font-size:11px; color:#94a3b8; text-align:center; margin-top:10px;">
                        Letra: <strong id="cal-aql-modal-letra">${cfg.letra || '—'}</strong>
                    </p>
                </div>
                <div class="f-sheet-footer">
                    <button type="button" class="f-btn-secondary" id="cal-aql-modal-cancel">Cancelar</button>
                    <button type="button" class="f-btn-primary" id="cal-aql-modal-save">Aplicar</button>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);
        requestAnimationFrame(() => backdrop.classList.add('visible'));

        const close = () => {
            backdrop.classList.remove('visible');
            setTimeout(() => { backdrop.remove(); _untrackAql(); }, 260);
        };

        const recalcModal = () => {
            const nivel    = backdrop.querySelector('#cal-aql-modal-nivel')?.value || cfg.nivel;
            const aqlNivel = backdrop.querySelector('#cal-aql-modal-aqln')?.value || cfg.aqlNivel;
            const cantidad = this.activeLote?.cantidad || 0;
            const result   = AqlModal.calculate({ cantidad, nivel, aqlNivel });
            backdrop.querySelector('#cal-aql-modal-letra').textContent  = result.letra || '—';
            backdrop.querySelector('#cal-aql-modal-n').textContent      = result.muestra ?? 0;
            backdrop.querySelector('#cal-aql-modal-ac').textContent     = result.ac ?? 0;
            backdrop.querySelector('#cal-aql-modal-re').textContent     = result.re ?? 1;
        };

        backdrop.querySelector('#cal-aql-modal-nivel')?.addEventListener('change', recalcModal);
        backdrop.querySelector('#cal-aql-modal-aqln')?.addEventListener('change', recalcModal);
        backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
        backdrop.querySelector('.f-sheet-pill')?.addEventListener('click', close);
        backdrop.querySelector('#cal-aql-modal-cancel')?.addEventListener('click', close);
        backdrop.querySelector('#cal-aql-modal-save')?.addEventListener('click', () => {
            const nivel    = backdrop.querySelector('#cal-aql-modal-nivel')?.value || cfg.nivel;
            const aqlNivel = backdrop.querySelector('#cal-aql-modal-aqln')?.value || cfg.aqlNivel;
            this.aqlConfig.nivel    = nivel;
            this.aqlConfig.aqlNivel = aqlNivel;
            this.loteSelector?.setAqlConfig?.({ nivel, aqlNivel });
            this._recalcAQL();
            close();
        });
    }

    /** Abre el modal de Localización GPS */
    _openLocModal() {
        const id = 'cal-sec-modal-loc';
        document.getElementById(id)?.remove();

        const lote = this.activeLote;
        if (!lote) {
            const backdrop = document.createElement('div');
            backdrop.id = id;
            backdrop.className = 'f-modal-backdrop';
            backdrop.innerHTML = `
                <div class="f-modal-sheet" style="max-width:480px;">
                    <div class="f-sheet-header">
                        <div class="f-sheet-pill"></div>
                        <div class="f-sheet-title-row">
                            <div class="f-sheet-title-icon">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/>
                                    <circle cx="12" cy="10" r="3"/>
                                </svg>
                            </div>
                            <div>
                                <h3 class="f-sheet-title">Localización</h3>
                                <p class="f-sheet-subtitle">Sin OP seleccionada</p>
                            </div>
                        </div>
                    </div>
                    <div class="f-sheet-body">
                        <div class="cal-empty-modal-state">
                            <div class="cal-empty-icon">
                                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/>
                                    <circle cx="12" cy="10" r="3"/>
                                </svg>
                            </div>
                            <p class="cal-empty-title">Debes seleccionar una OP</p>
                            <p class="cal-empty-desc">Debes seleccionar una orden de producción antes de consultar o registrar la localización GPS.</p>
                        </div>
                    </div>
                    <div class="f-sheet-footer">
                        <button type="button" class="f-btn-primary" id="cal-loc-modal-close" style="flex:1;">Cerrar</button>
                    </div>
                </div>
            `;
            document.body.appendChild(backdrop);
            requestAnimationFrame(() => backdrop.classList.add('visible'));

            const close = () => {
                backdrop.classList.remove('visible');
                setTimeout(() => backdrop.remove(), 260);
            };
            backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
            backdrop.querySelector('.f-sheet-pill')?.addEventListener('click', close);
            backdrop.querySelector('#cal-loc-modal-close')?.addEventListener('click', close);
            return;
        }

        const gps = this.gpsData;
        const hasCoords = gps.lat != null && gps.lng != null;

        // Solo activar el banderín en sólido si hay coordenadas registradas
        const _untrackLoc = hasCoords ? this._trackBanderinModal('bnr-loc', id) : () => {};

        // SIEMPRE iniciar captura GPS fresca al abrir el modal (si está habilitado)
        // Limpiar coordenadas anteriores del formulario para asegurar que siempre sean frescas
        if (gps.enabled !== false) {
            this.gpsData = { lat: null, lng: null, enabled: null };
            this._pintarEstadoGPS(); // Ocultar sección del formulario
            this._initGPS();
        }

        const mapSrc = ''; // No mostrar mapa hasta tener coordenadas frescas

        const backdrop = document.createElement('div');
        backdrop.id = id;
        backdrop.className = 'f-modal-backdrop';
        backdrop.innerHTML = `
            <div class="f-modal-sheet">
                <div class="f-sheet-header">
                    <div class="f-sheet-pill"></div>
                    <div class="f-sheet-title-row">
                        <div class="f-sheet-title-icon">
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/>
                                <circle cx="12" cy="10" r="3"/>
                            </svg>
                        </div>
                        <div>
                            <h3 class="f-sheet-title">Localización</h3>
                            <p class="f-sheet-subtitle">${lote.planta || 'Sin planta'} · Obteniendo ubicación GPS fresca...</p>
                        </div>
                    </div>
                </div>
                <div class="f-sheet-body">
                    ${gps.enabled === false ? `
                    <div class="cal-empty-modal-state">
                        <div class="cal-empty-icon">
                            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <line x1="2" y1="2" x2="22" y2="22"/>
                                <path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12a32.5 32.5 0 0 0 3.32-3.88"/>
                                <path d="M19.12 13.48A25.4 25.4 0 0 0 20 10a8 8 0 0 0-6.88-7.93"/>
                                <circle cx="12" cy="10" r="3"/>
                            </svg>
                        </div>
                        <p class="cal-empty-title">Geolocalización no disponible</p>
                        <p class="cal-empty-desc">La captura de coordenadas GPS y posicionamiento en planta se encuentra inhabilitada según políticas de privacidad o por configuración del administrador.</p>
                    </div>
                    ` : `
                    <div class="cal-lote-chips-grid" style="margin-bottom:12px;">
                        <div class="cal-lote-chip">
                            <span class="cal-chip-lbl">Latitud</span>
                            <span class="cal-chip-val" id="cal-loc-modal-lat">${hasCoords ? gps.lat.toFixed(6) : '—'}</span>
                        </div>
                        <div class="cal-lote-chip">
                            <span class="cal-chip-lbl">Longitud</span>
                            <span class="cal-chip-val" id="cal-loc-modal-lng">${hasCoords ? gps.lng.toFixed(6) : '—'}</span>
                        </div>
                    </div>
                    <div class="f-map-wrap" style="height:240px; border-radius:10px;">
                        ${hasCoords
                            ? `<iframe class="f-map-iframe" src="${mapSrc}" allowfullscreen loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`
                            : `<div class="f-map-loading">
                                   <span style="font-size:13px; color:#94a3b8;">Obteniendo ubicación GPS...</span>
                               </div>`
                        }
                    </div>
                    `}
                </div>
                <div class="f-sheet-footer">
                    ${gps.enabled !== false ? `
                    <button type="button" class="f-btn-secondary" id="cal-loc-modal-refresh">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" style="margin-right:5px;">
                            <polyline points="23 4 23 10 17 10"/>
                            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
                        </svg>
                        Actualizar GPS
                    </button>
                    ` : ''}
                    <button type="button" class="f-btn-primary" id="cal-loc-modal-close" style="flex:1;">Cerrar</button>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);
        requestAnimationFrame(() => backdrop.classList.add('visible'));

        const close = () => {
            backdrop.classList.remove('visible');
            setTimeout(() => backdrop.remove(), 260);
        };
        backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
        backdrop.querySelector('.f-sheet-pill')?.addEventListener('click', close);
        backdrop.querySelector('#cal-loc-modal-close')?.addEventListener('click', close);
        backdrop.querySelector('#cal-loc-modal-refresh')?.addEventListener('click', () => {
            const mapWrap = backdrop.querySelector('.f-map-wrap');
            if (mapWrap) {
                mapWrap.innerHTML = `
                    <div class="f-map-loading">
                        <span class="f-spinner" style="margin-right:6px;"></span>
                        <span style="font-size:13px; color:#94a3b8;">Obteniendo ubicación GPS...</span>
                    </div>
                `;
            }
            const latVal = backdrop.querySelector('#cal-loc-modal-lat');
            const lngVal = backdrop.querySelector('#cal-loc-modal-lng');
            if (latVal) latVal.textContent = '—';
            if (lngVal) lngVal.textContent = '—';
            this._initGPS();
        });

        // Actualizar estado del GPS cuando se cierra el modal
        backdrop.querySelector('#cal-loc-modal-close')?.addEventListener('click', () => {
            this._pintarEstadoGPS();
            close();
        });
    }

    /** Abre el modal de Curva de Producción */
    async _openCurvaModal() {
        document.getElementById('cal-curva-modal-backdrop')?.remove();

        const lote = this.activeLote;
        const backdrop = document.createElement('div');
        backdrop.id = 'cal-curva-modal-backdrop';
        backdrop.className = 'f-modal-backdrop';

        if (!lote) {
            backdrop.innerHTML = `
                <div class="f-modal-sheet" style="max-width:480px;">
                    <div class="f-sheet-header">
                        <div class="f-sheet-pill"></div>
                        <div class="f-sheet-title-row">
                            <div class="f-sheet-title-icon">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <rect x="3" y="3" width="7" height="7" rx="1.5"/>
                                    <rect x="14" y="3" width="7" height="7" rx="1.5"/>
                                    <rect x="3" y="14" width="7" height="7" rx="1.5"/>
                                    <rect x="14" y="14" width="7" height="7" rx="1.5"/>
                                </svg>
                            </div>
                            <div>
                                <h3 class="f-sheet-title">Curva de Producción</h3>
                                <p class="f-sheet-subtitle">Sin OP seleccionada</p>
                            </div>
                        </div>
                    </div>
                    <div class="f-sheet-body">
                        <div class="cal-empty-modal-state">
                            <div class="cal-empty-icon">
                                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <rect x="3" y="3" width="7" height="7" rx="1.5"/>
                                    <rect x="14" y="3" width="7" height="7" rx="1.5"/>
                                    <rect x="3" y="14" width="7" height="7" rx="1.5"/>
                                    <rect x="14" y="14" width="7" height="7" rx="1.5"/>
                                </svg>
                            </div>
                            <p class="cal-empty-title">Debes seleccionar una OP</p>
                            <p class="cal-empty-desc">Selecciona una orden de producción para ver el desglose de curva por tallas y colores.</p>
                        </div>
                    </div>
                    <div class="f-sheet-footer">
                        <button type="button" class="f-btn-primary" id="cal-curva-btn-close" style="flex:1;">Cerrar</button>
                    </div>
                </div>
            `;
            document.body.appendChild(backdrop);
            requestAnimationFrame(() => backdrop.classList.add('visible'));
            const cerrar = () => { backdrop.classList.remove('visible'); setTimeout(() => backdrop.remove(), 260); };
            backdrop.addEventListener('click', e => { if (e.target === backdrop) cerrar(); });
            backdrop.querySelector('.f-sheet-pill')?.addEventListener('click', cerrar);
            backdrop.querySelector('#cal-curva-btn-close')?.addEventListener('click', cerrar);
            return;
        }

        // ── Extensiones ──────────────────────────────────────────────
        const resolveExts = () => (
            (Array.isArray(this.activeLote?.extensiones) && this.activeLote.extensiones.length > 0)
                ? this.activeLote.extensiones
                : ((Array.isArray(this.loteSelector?.activeLote?.extensiones) && this.loteSelector.activeLote.extensiones.length > 0)
                    ? this.loteSelector.activeLote.extensiones : null)
        );
        let exts = resolveExts();
        if (!Array.isArray(exts) || !exts.length) {
            try { await this.loteSelector?._loadExtensiones(); } catch (_) {}
            exts = resolveExts();
        }

        const op  = this.activeLote?.op || this.activeLote?.lote || '—';
        const ref = this.activeLote?.referencia || this.activeLote?.ref || '—';

        // ── Reportes históricos de la OP ──────────────────────────────
        let reportesOP = [];
        const opNum = Number(this.activeLote?.op || this.activeLote?.lote) || 0;
        let idProd = String(this.activeLote?.id_productora ?? this.activeLote?.productora ?? this.selectedProductora ?? '').trim();
        if (isNaN(Number(idProd)) && Array.isArray(this.productoras)) {
            const m = this.productoras.find(p => String(p.productora || '').toUpperCase() === idProd.toUpperCase());
            if (m) idProd = String(m.id_productora ?? m.id ?? idProd);
        }
        if (opNum && this.dataService?.getReportesPorOP) {
            try { reportesOP = await this.dataService.getReportesPorOP({ op: opNum, idProductora: idProd }); }
            catch (_) { reportesOP = []; }
        }

        // ── Construir snapshots ───────────────────────────────────────
        // snapshot 0   = estado más reciente (descuentos acumulados de TODOS los reportes)
        // snapshot 1…n = estado al momento de cada reporte anterior (quitando su descuento)
        // snapshot last= Original (sin descuento alguno)
        //
        // Los reportes ya vienen ordenados fecha desc (más reciente primero).
        // Para calcular el snapshot i: acumular descuentos de reportes[i..N-1].

        const buildTabla = (extsData) => this.loteSelector?._buildExtensionesTable(extsData) || '';

        const applyDesc = (extsData, descMap) => extsData.map(e => {
            const k = `${String(e.color || '').toUpperCase().trim()}||${String(e.talla || '').toUpperCase().trim()}`;
            return { ...e, cantidad: Math.max(0, (Number(e.cantidad) || 0) - (descMap[k] || 0)) };
        });

        const sumExts = (extsData) => extsData.reduce((s, e) => s + (Number(e.cantidad) || 0), 0);

        // Construir el mapa de descuentos de un reporte individual
        const descDeReporte = (rep) => {
            const m = {};
            for (const item of (rep.sin_confeccionar || [])) {
                for (const c of (item.codigos || [])) {
                    const k = `${(c.color || '').toUpperCase().trim()}||${(c.talla || '').toUpperCase().trim()}`;
                    m[k] = (m[k] || 0) + (Number(c.cantidad) || 0);
                }
            }
            return m;
        };

        // Merge de N mapas de descuento
        const mergeDescs = (maps) => {
            const out = {};
            for (const m of maps) for (const [k, v] of Object.entries(m)) out[k] = (out[k] || 0) + v;
            return out;
        };

        // Snapshots: índice 0 = más reciente, último = Original
        const snapshots = [];
        if (Array.isArray(exts) && exts.length) {
            if (reportesOP.length > 0) {
                // Un snapshot por cada reporte (acumulando desde el más reciente)
                for (let i = 0; i < reportesOP.length; i++) {
                    const descAcum = mergeDescs(reportesOP.slice(i).map(descDeReporte));
                    const extsSnap = applyDesc(exts, descAcum);
                    const scTotal  = Object.values(descAcum).reduce((s, v) => s + v, 0);
                    const r = reportesOP[i];
                    const fechaStr = r.fecha
                        ? new Date(r.fecha).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: '2-digit' })
                        : '—';
                    let fechaFull = '—';
                    try {
                        fechaFull = r.fecha
                            ? new Date(r.fecha).toLocaleString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
                            : '—';
                    } catch (_) { fechaFull = String(r.fecha || '—'); }
                    snapshots.push({
                        label: i === 0 ? 'Actual' : 'Anterior',
                        isActual: i === 0,
                        conclusion: (r.conclusion || '').toLowerCase(),
                        conclusionRaw: r.conclusion || '',
                        auditor: r.auditor || '',
                        fechaFull,
                        scTotal,
                        tablaHtml: buildTabla(extsSnap),
                        total: sumExts(extsSnap)
                    });
                }
            }
            // Siempre agregar la Original al final
            snapshots.push({
                label: 'Original',
                isOriginal: true,
                conclusion: '',
                auditor: '',
                scTotal: 0,
                tablaHtml: buildTabla(exts),
                total: sumExts(exts)
            });
        }

        const hasPager = snapshots.length > 1;

        // ── HTML del modal ────────────────────────────────────────────
        backdrop.innerHTML = `
            <div class="f-modal-sheet" style="max-width:480px;">
                <div class="f-sheet-header">
                    <div class="f-sheet-pill"></div>
                    <div class="f-sheet-title-row">
                        <div class="f-sheet-title-icon">
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <rect x="3" y="3" width="7" height="7" rx="1.5"/>
                                <rect x="14" y="3" width="7" height="7" rx="1.5"/>
                                <rect x="3" y="14" width="7" height="7" rx="1.5"/>
                                <rect x="14" y="14" width="7" height="7" rx="1.5"/>
                            </svg>
                        </div>
                        <div>
                            <h3 class="f-sheet-title">Curva de Producción</h3>
                            <p class="f-sheet-subtitle">OP ${op} · Ref. ${ref} · <span id="cal-curva-total-lbl">${snapshots[0]?.total?.toLocaleString() ?? '0'}</span> uds</p>
                        </div>
                    </div>
                </div>
                <div class="f-sheet-body" style="padding:0 0 8px;">
                    ${hasPager ? `
                    <div class="curva-pager" id="cal-curva-pager">
                        <button type="button" class="curva-pager-btn" id="cal-pager-prev" aria-label="Anterior">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                        </button>
                        <div class="curva-pager-center">
                            <span class="curva-pager-label" id="cal-pager-label"></span>
                            <div class="curva-pager-meta" id="cal-pager-meta"></div>
                            <div class="curva-pager-dots" id="cal-pager-dots"></div>
                        </div>
                        <button type="button" class="curva-pager-btn" id="cal-pager-next" aria-label="Siguiente">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                        </button>
                    </div>
                    ` : ''}
                    ${snapshots.length > 0 ? `
                        <div class="cal-curva-table-wrap" id="cal-curva-tabla-wrap">
                            ${snapshots[0]?.tablaHtml ?? ''}
                        </div>
                    ` : `
                        <div class="cal-empty-modal-state">
                            <p class="cal-empty-desc">No se encontraron datos de curva para esta OP.</p>
                        </div>
                    `}
                </div>
                <div class="f-sheet-footer">
                    <button type="button" class="f-btn-primary" id="cal-curva-btn-close" style="flex:1;">Cerrar</button>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);
        requestAnimationFrame(() => backdrop.classList.add('visible'));

        const cerrar = () => { backdrop.classList.remove('visible'); setTimeout(() => backdrop.remove(), 260); };
        backdrop.addEventListener('click', e => { if (e.target === backdrop) cerrar(); });
        backdrop.querySelector('.f-sheet-pill')?.addEventListener('click', cerrar);
        backdrop.querySelector('#cal-curva-btn-close')?.addEventListener('click', cerrar);
        document.addEventListener('keydown', function onEsc(e) {
            if (e.key === 'Escape') { cerrar(); document.removeEventListener('keydown', onEsc); }
        });

        // ── Pager ──────────────────────────────────────────────────────
        if (hasPager) {
            let idx = 0;
            const wrap      = backdrop.querySelector('#cal-curva-tabla-wrap');
            const totalLbl  = backdrop.querySelector('#cal-curva-total-lbl');
            const labelEl   = backdrop.querySelector('#cal-pager-label');
            const metaEl    = backdrop.querySelector('#cal-pager-meta');
            const dotsEl    = backdrop.querySelector('#cal-pager-dots');
            const btnPrev   = backdrop.querySelector('#cal-pager-prev');
            const btnNext   = backdrop.querySelector('#cal-pager-next');

            // Renderiza los dots
            const renderDots = () => {
                dotsEl.innerHTML = snapshots.map((_, i) =>
                    `<span class="curva-pager-dot${i === idx ? ' active' : ''}"></span>`
                ).join('');
            };

            const render = () => {
                const snap = snapshots[idx];
                wrap.innerHTML = snap.tablaHtml;
                if (totalLbl) totalLbl.textContent = snap.total.toLocaleString();

                // Label
                labelEl.textContent = snap.label;
                labelEl.className = `curva-pager-label${snap.isOriginal ? ' is-original' : ''}`;

                // Sub: solo la fecha y hora del snapshot (mismo texto, sin estado ni auditor)
                let metaHtml = '';
                if (!snap.isOriginal && snap.fechaFull && snap.fechaFull !== '—') {
                    metaHtml += `<span class="curva-pager-sub">${snap.fechaFull}</span>`;
                }
                metaEl.innerHTML = metaHtml;

                renderDots();
                btnPrev.disabled = idx === 0;
                btnNext.disabled = idx === snapshots.length - 1;
            };

            btnPrev.addEventListener('click', () => { if (idx > 0) { idx--; render(); } });
            btnNext.addEventListener('click', () => { if (idx < snapshots.length - 1) { idx++; render(); } });
            render();
        }
    }


    /** Abre el modal de Firma o la captura de firma */
    _openFirmaModal() {
        const id = 'cal-sec-modal-firma';
        document.getElementById(id)?.remove();

        const lote = this.activeLote;
        if (!lote) {
            const backdrop = document.createElement('div');
            backdrop.id = id;
            backdrop.className = 'f-modal-backdrop';
            backdrop.innerHTML = `
                <div class="f-modal-sheet" style="max-width:480px;">
                    <div class="f-sheet-header">
                        <div class="f-sheet-pill"></div>
                        <div class="f-sheet-title-row">
                            <div class="f-sheet-title-icon">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M12 19l7-7 3 3-7 7-3-3z"/>
                                    <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/>
                                    <path d="M2 2l7.586 7.586"/>
                                    <circle cx="11" cy="11" r="2"/>
                                </svg>
                            </div>
                            <div>
                                <h3 class="f-sheet-title">Firma del Auditor</h3>
                                <p class="f-sheet-subtitle">Sin OP seleccionada</p>
                            </div>
                        </div>
                    </div>
                    <div class="f-sheet-body">
                        <div class="cal-empty-modal-state">
                            <div class="cal-empty-icon">
                                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M12 19l7-7 3 3-7 7-3-3z"/>
                                    <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/>
                                    <path d="M2 2l7.586 7.586"/>
                                    <circle cx="11" cy="11" r="2"/>
                                </svg>
                            </div>
                            <p class="cal-empty-title">Debes seleccionar una OP</p>
                            <p class="cal-empty-desc">Debes seleccionar una orden de producción antes de registrar la firma de la auditoría.</p>
                        </div>
                    </div>
                    <div class="f-sheet-footer">
                        <button type="button" class="f-btn-primary" id="cal-firma-modal-close" style="flex:1;">Cerrar</button>
                    </div>
                </div>
            `;
            document.body.appendChild(backdrop);
            requestAnimationFrame(() => backdrop.classList.add('visible'));

            const close = () => {
                backdrop.classList.remove('visible');
                setTimeout(() => backdrop.remove(), 260);
            };
            backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
            backdrop.querySelector('.f-sheet-pill')?.addEventListener('click', close);
            backdrop.querySelector('#cal-firma-modal-close')?.addEventListener('click', close);
            return;
        }

        // Si la firma estuviera inhabilitada por configuración del sistema/admin
        if (this.firmaEnabled === false) {
            const backdrop = document.createElement('div');
            backdrop.id = id;
            backdrop.className = 'f-modal-backdrop';
            backdrop.innerHTML = `
                <div class="f-modal-sheet" style="max-width:480px;">
                    <div class="f-sheet-header">
                        <div class="f-sheet-pill"></div>
                        <div class="f-sheet-title-row">
                            <div class="f-sheet-title-icon">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M12 19l7-7 3 3-7 7-3-3z"/>
                                    <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/>
                                    <path d="M2 2l7.586 7.586"/>
                                    <circle cx="11" cy="11" r="2"/>
                                </svg>
                            </div>
                            <div>
                                <h3 class="f-sheet-title">Validación de Firma</h3>
                                <p class="f-sheet-subtitle">Función inactiva</p>
                            </div>
                        </div>
                    </div>
                    <div class="f-sheet-body">
                        <div class="cal-empty-modal-state">
                            <div class="cal-empty-icon">
                                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M12 19l7-7 3 3-7 7-3-3z"/>
                                    <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/>
                                    <path d="M2 2l7.586 7.586"/>
                                    <circle cx="11" cy="11" r="2"/>
                                </svg>
                            </div>
                            <p class="cal-empty-title">Validación de firma inactiva</p>
                            <p class="cal-empty-desc">La captura de firma digital para este tipo de auditoría ha sido inhabilitada por la administración del sistema o las políticas vigentes del proceso.</p>
                        </div>
                    </div>
                    <div class="f-sheet-footer">
                        <button type="button" class="f-btn-primary" id="cal-firma-modal-close" style="flex:1;">Cerrar</button>
                    </div>
                </div>
            `;
            document.body.appendChild(backdrop);
            requestAnimationFrame(() => backdrop.classList.add('visible'));

            const close = () => {
                backdrop.classList.remove('visible');
                setTimeout(() => backdrop.remove(), 260);
            };
            backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
            backdrop.querySelector('.f-sheet-pill')?.addEventListener('click', close);
            backdrop.querySelector('#cal-firma-modal-close')?.addEventListener('click', close);
            return;
        }

        // Limpiar firma existente del formulario antes de abrir el modal
        if (this.firmaSvg) {
            this.firmaSvg = null;
            this._pintarEstadoFirma(); // Ocultar sección del formulario
        }

        SignaturePadModal.open({
            title: 'Firma de Validación',
            subtitle: `Firma del auditor · OP ${lote.op || lote.lote}`,
            format: 'svg',
            onSave: (svg) => {
                this.firmaSvg = svg;
                this._pintarEstadoFirma();
                Toast.success('Firma capturada correctamente.');
            }
        });
    }

    _openConfigModal() {
        const modal = this.container.querySelector('#cal-modal-config-dialog');
        if (!modal) return;

        // Cargar configuración actual si existe
        this._loadConfigToModal();

        modal.style.display = '';
        document.body.appendChild(modal);
        requestAnimationFrame(() => modal.classList.add('visible'));
    }

    _closeConfigModal() {
        const modal = document.getElementById('cal-modal-config-dialog');
        if (!modal) return;

        modal.classList.remove('visible');
        setTimeout(() => {
            modal.style.display = 'none';
            this.container.appendChild(modal);
        }, 250);
    }

    _loadConfigToModal() {
        // Configuración por defecto
        const defaultConfig = {
            searchFields: {
                op: true,
                referencia: true,
                planta: true
            },
            filters: {},
            tabs: {
                aql: true,
                curva: true,
                gps: true
            }
        };

        // Cargar configuración guardada o usar default
        const savedConfig = this.searchConfig || defaultConfig;

        // Buscar el modal en document.body (donde se movió al abrir)
        const modal = document.getElementById('cal-modal-config-dialog');
        if (!modal) return;

        // Actualizar checkboxes de campos de búsqueda
        const opCheck = modal.querySelector('#config-search-op');
        const refCheck = modal.querySelector('#config-search-referencia');
        const plantaCheck = modal.querySelector('#config-search-planta');

        if (opCheck) opCheck.checked = savedConfig.searchFields.op;
        if (refCheck) refCheck.checked = savedConfig.searchFields.referencia;
        if (plantaCheck) plantaCheck.checked = savedConfig.searchFields.planta;
    }

    async _saveConfig() {
        // Buscar el modal en document.body (donde se movió al abrir)
        const modal = document.getElementById('cal-modal-config-dialog');
        if (!modal) {
            Toast.error('Modal de configuración no encontrado');
            return;
        }

        // Validar que al menos 1 campo de búsqueda esté seleccionado
        const searchFields = {
            op: modal.querySelector('#config-search-op')?.checked || false,
            referencia: modal.querySelector('#config-search-referencia')?.checked || false,
            planta: modal.querySelector('#config-search-planta')?.checked || false
        };

        const selectedSearchFields = Object.values(searchFields).filter(v => v).length;
        if (selectedSearchFields === 0) {
            Toast.error('Debes seleccionar al menos 1 campo de búsqueda');
            return;
        }

        // Guardar configuración
        this.searchConfig = {
            searchFields,
            filters: {},
            tabs: this.searchConfig?.tabs || { aql: false, gps: false }
        };

        // Guardar en perfil de usuario (JSONB)
        await this._saveConfigToUserProfile();

        // Aplicar configuración al LoteSelectorCard (maneja visibilidad internamente)
        if (this.loteSelector) {
            this.loteSelector.updateConfig(this.searchConfig);
        }

        Toast.success('Configuración guardada correctamente');
        this._closeConfigModal();
    }

    async _saveConfigToUserProfile() {
        try {
            // Obtener token de localStorage (forma más simple)
            let accessToken = null;
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (!k || !k.includes('-auth-token')) continue;
                const s = JSON.parse(localStorage.getItem(k) || 'null');
                if (s?.access_token) {
                    accessToken = s.access_token;
                    break;
                }
            }

            if (!accessToken) {
                throw new Error('No hay sesión de usuario activa');
            }

            // Llamar a edge function /perfiles con acción ACTUALIZAR_CONFIG_BUSQUEDA
            const resp = await fetch(`${ENV.FUNCTIONS_URL}/perfiles`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${accessToken}`,
                    'apikey': ENV.SUPABASE_KEY
                },
                body: JSON.stringify({
                    accion: 'ACTUALIZAR_CONFIG_BUSQUEDA',
                    config_busqueda: this.searchConfig
                })
            });

            const result = await resp.json();
            if (!resp.ok || !result.success) {
                throw new Error(result.message || 'Error al guardar configuración');
            }
        } catch (err) {
            console.error('[Config] Error guardando configuración:', err);
            Toast.error('Error al guardar configuración: ' + err.message);
        }
    }

    async _loadConfigFromUserProfile() {
        try {
            // Obtener token de localStorage (forma más simple)
            let accessToken = null;
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (!k || !k.includes('-auth-token')) continue;
                const s = JSON.parse(localStorage.getItem(k) || 'null');
                if (s?.access_token) {
                    accessToken = s.access_token;
                    break;
                }
            }

            if (!accessToken) {
                return;
            }

            // Llamar a edge function /perfiles con acción OBTENER_PERFIL
            const resp = await fetch(`${ENV.FUNCTIONS_URL}/perfiles`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${accessToken}`,
                    'apikey': ENV.SUPABASE_KEY
                },
                body: JSON.stringify({ accion: 'OBTENER_PERFIL' })
            });

            const result = await resp.json();
            if (resp.ok && result.success && result.data?.config_busqueda) {
                this.searchConfig = result.data.config_busqueda;

                // Aplicar configuración al LoteSelectorCard si ya existe
                if (this.loteSelector) {
                    this.loteSelector.updateConfig(this.searchConfig);
                }
            }
        } catch (err) {
            // Usar configuración por defecto en caso de error
        }
    }

    /** Limpieza al salir del módulo */
    // ─────────────────────────────────────────────────────────────
    //  MODO EDICIÓN — Precarga de datos existentes
    // ─────────────────────────────────────────────────────────────

    /**
     * Rellena todos los campos del formulario con los datos de un reporte existente.
     * Sigue exactamente el mismo patrón que AprobacionesSubForm.populateData().
     * @param {Object} data  Objeto del reporte tal como viene de la Edge Function
     */
    populateData(data) {
        if (!data) return;
        this.initialData = data;
        this.idReporte = data.id_reporte || data.ID || data.id || this.idReporte;
        // Cita histórica (campo eliminado del formulario; la gestiona el módulo Citas)
        this._citaOriginal = data.cita ?? data.CITA ?? null;

        const val = (sel, v) => {
            const el = this.container.querySelector(sel);
            if (el && v !== undefined && v !== null) el.value = v;
        };

        // Normalizadores de alias snake_case ↔ camelCase (la EF devuelve snake_case)
        const tipoVisita    = data.tipoVisita    || data.tipo_visita    || data.TIPO_VISITA    || '';
        const conclusion    = data.conclusion    || data.CONCLUSION     || '';
        // destino_tipo NO se guarda en BD — se infiere: si hay destino_proceso/planta → PROCESO, si hay cita → CDI
        const destinoProceso= data.destinoProceso|| data.destino_proceso|| data.DESTINO_PROCESO|| '';
        const destinoOtro   = data.destinoOtro   || data.destino_otro   || data.DESTINO_OTRO   || '';
        const destinoPlanta = data.destinoPlanta || data.destino_planta || data.DESTINO_PLANTA || '';
        const destinoTipo   = data.destinoTipo   || data.destino_tipo   || data.DESTINO_TIPO
                              || (destinoProceso || destinoPlanta ? 'PROCESO' : (data.cita ? 'CDI' : ''));
        const avance        = parseInt(data.avanceProduccion ?? data.avance ?? data.AVANCE ?? 0, 10);
        const observaciones = data.observaciones || data.OBSERVACIONES  || '';
        const procAnt       = data.procesoAnterior || data.proceso_anterior || data.PROCESO_ANTERIOR || null;
        const compromiso    = data.compromisoRonda || data.compromiso   || data.COMPROMISO     || '';
        const firma         = data.firma || data.firma_svg || data.firmaSvg || '';
        const novedades     = data.novedadesAsociadas || data.novedades_auditoria || data.NOVEDADES_AUDITORIA || [];
        const instrRaw      = data.instrucciones || data.contramuestraDetalle || data.contramuestra_detalle || null;

        // ── 1. Reconstruir lote activo desde los campos planos del registro ──
        // curva_extensiones viene directamente de OBTENER_REPORTE (EF /archivo)
        const extensionesGuardadas = (() => {
            let e = data.curva_extensiones || data.extensiones;
            if (!e) return null;
            if (typeof e === 'string') { try { e = JSON.parse(e); } catch (_) { return null; } }
            return Array.isArray(e) && e.length > 0 ? e : null;
        })();

        const loteReconstruido = {
            lote:            data.lote || data.LOTE || '',
            op:              data.op   || data.OP   || data.lote || '',
            planta:          data.planta || data.PLANTA || '',
            modulo:          data.modulo || data.MODULO || data.linea || '',
            linea:           data.linea  || data.LINEA  || data.modulo || '',
            cuento:          data.cuento || data.CUENTO || data.modulo || data.linea || '',
            referencia:      data.referencia  || data.REFERENCIA  || '',
            tipoPrenda:      data.tipoPrenda  || data.TIPO_PRENDA || data.prenda || data.descripcion || '',
            prenda:          data.prenda      || data.tipoPrenda  || data.descripcion || '',
            descripcion:     data.descripcion || data.tipoPrenda  || '',
            proceso:         data.proceso     || data.PROCESO     || '',
            genero:          data.genero      || data.GENERO      || '',
            tejido:          data.tejido      || data.TEJIDO      || '',
            fechaSalida:     data.fechaSalida || data.fecha_salida || data.salida || data.SALIDA || '',
            fechaEntrega:    data.fechaEntrega|| data.fecha_entrega|| data.entrada|| data.ENTRADA|| '',
            salida:          data.fechaSalida || data.salida  || data.SALIDA  || '',
            entrada:         data.fechaEntrega|| data.entrada || data.ENTRADA || '',
            idProductora:    data.idProductora   || data.id_productora   || '',
            id_productora:   data.id_productora  || data.idProductora   || '',  // _loadExtensiones usa snake_case
            nombreProductora: (() => {
                // Preferir fuentes limpias; si solo hay data.productora, limpiar
                // el formato corrupto "N — NOMBRE" que quedó de saves anteriores.
                const raw = data.nombreProductora || data.productora_nombre || data.productora || '';
                // Quitar prefijo "dígitos — " si existe
                return String(raw).replace(/^\d+\s*[—\-]+\s*/, '').trim();
            })(),
            productora:      data.productora     || data.idProductora     || '',
            cantidad:        data.cantidadTotal  || data.cantidad         || 0,
            // Inyectar extensiones ya cargadas → _loadExtensiones las detecta y
            // notifica onExtensionesLoaded sin hacer fetch adicional
            ...(extensionesGuardadas ? { extensiones: extensionesGuardadas } : {})
        };
        // Establecer el lote activo (muestra el formulario y sincroniza AQL)
        this.setLote(loteReconstruido);

        // Si hay LoteSelectorCard, mostrar el lote seleccionado en la UI
        if (this.loteSelector && typeof this.loteSelector.setActiveLote === 'function') {
            this.loteSelector.setActiveLote(loteReconstruido);
        }

        // ── 2. Campos del formulario principal ──
        // Conclusión primero (antes del dispatch de tipoVisita para que
        // _actualizarVisibilidadCondicional lea el valor correcto)
        val('#cal-conclusion', conclusion);

        // Destino (poblar ANTES del dispatch para que los wraps queden visibles)
        val('#cal-destino-tipo',          destinoTipo);
        val('#cal-destino-proceso',       destinoProceso);
        val('#cal-destino-otro-text',     destinoOtro);
        val('#cal-destino-planta-input',  destinoPlanta);

        // Nota: la cita ya no tiene input en este formulario (módulo Citas).

        // Tipo de visita al último (dispara _actualizarVisibilidadCondicional
        // con conclusión y destino ya cargados → secciones correctas visibles)
        // NOTA: el dispatch también llama _actualizarPlantillaObservaciones(true)
        // que sobreescribiría las observaciones → bloqueamos temporalmente con sentinel
        const tipoVisitaEl = this.container.querySelector('#cal-tipo-visita');
        const obsElPre = this.container.querySelector('#cal-observaciones-text');
        if (obsElPre && observaciones) {
            // Poner el valor real ya: si _actualizarPlantillaObservaciones detecta
            // que el valor actual != plantilla generada, no lo toca.
            obsElPre.value = observaciones;
            obsElPre.setAttribute('data-auto-generated', '');
        }
        if (tipoVisitaEl && tipoVisita) {
            tipoVisitaEl.value = tipoVisita;
            tipoVisitaEl.dispatchEvent(new Event('change'));
        }

        // Forzar visibilidad del select destino-tipo y sus sub-wrappers
        // (el change de tipo-visita ya mostró cal-destino-section;
        // ahora el change de destino-tipo muestra proceso/otro/planta)
        const destinoTipoEl = this.container.querySelector('#cal-destino-tipo');
        if (destinoTipoEl && destinoTipo) {
            destinoTipoEl.dispatchEvent(new Event('change'));
        }
        // Si el proceso es "OTROS", mostrar el wrap del texto libre
        if (destinoProceso === 'OTROS') {
            const destinoProcesoEl = this.container.querySelector('#cal-destino-proceso');
            if (destinoProcesoEl) {
                destinoProcesoEl.dispatchEvent(new Event('change'));
            }
        }

        // ── 3. Avance de producción ──
        const sliderAvance = this.container.querySelector('#cal-slider-avance');
        if (sliderAvance && !isNaN(avance)) {
            sliderAvance.value = avance;
            // Actualizar badge visual manualmente (el listener es 'input', no 'change')
            const badge = this.container.querySelector('#cal-avance-badge');
            if (badge) badge.textContent = `${avance}%`;
            sliderAvance.dispatchEvent(new Event('input'));
        }

        // ── 4. Observaciones — ya cargadas antes del dispatch para evitar
        //       que _actualizarPlantillaObservaciones las sobreescriba.
        //       Re-aplicar por si el dispatch las tocó de todas formas. ──
        if (observaciones) {
            const obsEl = this.container.querySelector('#cal-observaciones-text');
            if (obsEl) {
                obsEl.value = observaciones;
                obsEl.setAttribute('data-auto-generated', '');
            }
        }

        // ── 5. Proceso anterior rechazado ──
        if (procAnt && (procAnt.proceso || (typeof procAnt === 'object'))) {
            const proceso = procAnt.proceso || procAnt.PROCESO || '';
            const obs     = procAnt.observaciones || procAnt.OBSERVACIONES || '';
            if (proceso) {
                const sectionProcAnt = this.container.querySelector('#cal-proc-ant-section');
                const btnRechazar    = this.container.querySelector('#btn-rechazar-proc-ant');
                if (sectionProcAnt) sectionProcAnt.style.display = '';
                if (btnRechazar)    btnRechazar.style.display     = '';
                val('#cal-proc-ant-proceso', proceso);
                val('#cal-proc-ant-obs',     obs);
            }
        }

        // ── 6. RONDA — fecha de compromiso ──
        if (compromiso) {
            val('#cal-ronda-compromiso', compromiso);
        }

        // ── 7. CONTRAMUESTRA — 13 campos desde instrucciones JSONB (fuente única) ──
        const ins = (() => {
            let raw = instrRaw;
            if (!raw) return null;
            if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch (_) { return null; } }
            return (typeof raw === 'object' && !Array.isArray(raw)) ? raw : null;
        })();
        if (ins) {
            val('#cal-contra-paqueteo',          ins.paqueteo          ?? '');
            val('#cal-contra-etiqueta',           ins.etiqueta          ?? '');
            val('#cal-contra-marquilla',          ins.marquilla         ?? '');
            val('#cal-contra-placa',              ins.placa             ?? '');
            val('#cal-contra-sesgos',             ins.sesgos            ?? '');
            val('#cal-contra-costuras',           ins.costuras          ?? '');
            val('#cal-contra-costuras-internas',  ins.costurasInternas  ?? ins.costuras_internas  ?? '');
            val('#cal-contra-costuras-externas',  ins.costurasExternas  ?? ins.costuras_externas  ?? '');
            val('#cal-contra-medidas',            ins.medidas           ?? '');
            val('#cal-contra-medidas-tiras',      ins.medidasTiras      ?? ins.medidas_tiras      ?? '');
            val('#cal-contra-medidas-elasticos',  ins.medidasElasticos  ?? ins.medidas_elasticos  ?? '');
            val('#cal-contra-atraques',           ins.atraques          ?? '');
            val('#cal-contra-hilos',              ins.hilos             ?? '');
        }

        // ── 8. AQL ──
        const aqlRaw = (() => {
            let a = data.aql;
            if (typeof a === 'string') { try { a = JSON.parse(a); } catch (_) { a = null; } }
            return (a && typeof a === 'object') ? a : null;
        })();
        if (aqlRaw) {
            this.aqlConfig = {
                nivel:    aqlRaw.nivel    || 'II',
                aqlNivel: aqlRaw.aqlNivel || '4.0',
                muestra:  parseInt(aqlRaw.muestra || aqlRaw.tamano || 0, 10),
                ac:       parseInt(aqlRaw.ac      || aqlRaw.acLimite || 0, 10),
                re:       parseInt(aqlRaw.re      || aqlRaw.reLimite || 1, 10),
                letra:    aqlRaw.letra    || 'A'
            };
        }

        // ── 9. GPS ──
        const gpsRaw = (() => {
            let g = data.gps || data.localizacion;
            if (typeof g === 'string') { try { g = JSON.parse(g); } catch (_) { return null; } }
            return (g && typeof g === 'object' && (g.lat || g.latitude)) ? g : null;
        })();
        if (gpsRaw) {
            this.gpsData = {
                lat:     parseFloat(gpsRaw.lat  || gpsRaw.latitude)  || null,
                lng:     parseFloat(gpsRaw.lng  || gpsRaw.lon || gpsRaw.longitude) || null,
                enabled: true
            };
            const coordsEl = this.container.querySelector('#cal-gps-coords');
            if (coordsEl && this.gpsData.lat) {
                coordsEl.textContent = `${this.gpsData.lat.toFixed(4)}, ${this.gpsData.lng.toFixed(4)}`;
            }
        }

        // ── 10. Novedades asociadas ──
        const novedadesArr = (() => {
            let n = novedades;
            if (typeof n === 'string') { try { n = JSON.parse(n); } catch (_) { return []; } }
            return Array.isArray(n) ? n : [];
        })();
        if (novedadesArr.length > 0) {
            this.novedadesAgregadas = novedadesArr.map(nov => ({
                tipo:        nov.tipo        || nov.TIPO        || '',
                tipo_base:   nov.tipo_base   || nov.tipo        || '',
                defecto:     nov.defecto     || nov.DEFECTO     || '',
                cantidad:    nov.cantidad    || nov.CANTIDAD    || 1,
                descripcion: nov.descripcion || nov.DESCRIPCION || '',
                observacion: nov.observacion || nov.OBSERVACION || '',
                critico:     nov.critico     ?? false,
                ...nov
            }));
            if (typeof this._renderNovedadesCalidadList === 'function') {
                this._renderNovedadesCalidadList();
            }
        }

        // ── 11. Firma ──
        if (firma) {
            this.firmaSvg = firma;
            const estadoFirma = this.container.querySelector('#cal-firma-estado');
            if (estadoFirma) {
                estadoFirma.textContent = 'Firma registrada ✓';
                estadoFirma.style.color = '#10b981';
            }
            const btnFirma = this.container.querySelector('#btn-cal-firmar');
            if (btnFirma) btnFirma.textContent = 'Cambiar Firma';
        }

        // ── 12. Soporte / Evidencias ──
        if (this.dropzone) {
            const soporte = data.soporte || data.imagenes;
            const fotos   = data.fotos;
            if (soporte && typeof soporte === 'string' && soporte.trim()) {
                const urls = soporte.split(',').map(s => s.trim()).filter(Boolean);
                if (urls.length) this.dropzone.loadExisting(urls);
            } else if (Array.isArray(fotos) && fotos.length) {
                this.dropzone.loadExisting(fotos.map(x => x?.url || x?.base64 || x).filter(Boolean));
            } else if (Array.isArray(soporte)) {
                this.dropzone.loadExisting(soporte.map(x => x?.url || x?.base64 || x).filter(Boolean));
            }
        }
    }

    destroy() {
        // Limpiar sheets de plantillas del body
        ['cal-sheet-paqueteo', 'cal-sheet-etiqueta', 'cal-plantillas-backdrop', 'cal-plantillas-sheet'].forEach(id => {
            document.getElementById(id)?.remove();
        });
        // Limpiar modales de banderines de sección
        ['cal-sec-modal-datos', 'cal-sec-modal-aql', 'cal-sec-modal-loc', 'cal-curva-modal-backdrop', 'cal-sec-modal-firma'].forEach(id => {
            document.getElementById(id)?.remove();
        });
        // Liberar caché de plantillas precargadas
        this._plantillasCache = null;
        this._plantillasLoading = null;
    }
}
