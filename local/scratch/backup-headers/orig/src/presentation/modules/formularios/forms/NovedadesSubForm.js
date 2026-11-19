import { Toast } from '../../../components/Toast.js';
import { MediaDropzone } from '../components/MediaDropzone.js';
import { LoteSelectorCard } from '../components/LoteSelectorCard.js';
import { ENV } from '../../../../infrastructure/config/env.js';

const INSUMOS_LIST = [
    'ETIQUETA', 'PLACA', 'PLASTIFLECHA', 'TRAZABILIDAD', 'ELASTICO',
    'ARGOLLA', 'TENSOR', 'FRAMILON', 'TRANSFER', 'MARQUILLA',
    'CIERRE', 'CORDON', 'HILADILLA', 'HERRAJE', 'HEBILLA', 'ABROCHADURA',
    'APLIQUE', 'BOTON', 'GANCHO', 'PUNTERAS', 'COPA', 'ENCAJE', 'VARILLA',
    'ENTRETELA', 'VELCRO', 'OJALES', 'REMACHES', 'OTROS'
];

const CORTE_LIST = ['PIEZAS', 'SESGO', 'ENTRETELA'];

const TELAS_LIST = [
    'ROTOS', 'MANCHAS', 'HIDOS', 'MAREADA', 'TONO',
    'SE DESTIÑE', 'SE ROMPE', 'OTROS'
];

const CODIGOS_TALLAS_LIST = [
    'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL',
    '2', '4', '6', '8', '10', '12', '14', '16', '18',
    '28', '30', '32', '34', '36', '38', '40', '42',
    'UNICA', '0-3M', '3-6M', '6-9M', '9-12M', '12-18M', '18-24M'
];

const CODIGOS_COLORES_LIST = [
    'AGUA', 'AGUA MARINA', 'ALMENDRA', 'AMARILLO', 'AMARILLO CIELO', 'AMARILLO CLARO', 'AMARILLO MEDIO', 'AMARILLO NEON',
    'ARENA', 'AVENA', 'AZUL', 'AZUL AGUAMARINA', 'AZUL CELESTE', 'AZUL CIELO', 'AZUL CLARO',
    'AZUL DENIM', 'AZUL ELECTRICO', 'AZUL HORTENSIA', 'AZUL INDIGO', 'AZUL MEDIO', 'AZUL OSCURO', 'AZUL PETROLEO', 'AZUL REY',
    'AZULTURQUI', 'BABY BLUE', 'BEIGE', 'BERENJENA', 'BLANCO', 'BLANCO/AZUL', 'BLANCO/DORADO', 'BLANCO/NAVY', 'BLANCO/NEGRO',
    'BLANCO/PLATEADO', 'BLANCO/ROJO', 'BLANCO/ROSADO', 'BLANCO-FUCSIA', 'CAFÉ', 'CAFÉ CLARO', 'CAFÉ OSCURO', 'CAMEL',
    'CARAMELO', 'COBRE', 'COCOA', 'CORAL', 'CORAL NEON', 'CREMA', 'CRUDO', 'CRUDO/NEGRO', 'CURUBA', 'DORADO', 'DORADO PERLA',
    'DORADO/NEGRO', 'ESMERALDA', 'FUCSIA', 'FUCSIA BRILLANT', 'FUCSIA NEON', 'GRIS', 'GRIS / MILITAR', 'GRIS CLARO',
    'GRIS CLARO JASP', 'GRIS CROSS', 'GRIS FUSIL', 'GRIS JASPE', 'GRIS JASPE CLARO', 'GRIS JASPE MEDIO', 'GRIS JASPE OSC',
    'GRIS MEDIO', 'GRIS MELANGE CL', 'GRIS MELANGE OS', 'GRIS OSC JASPE', 'GRISOSCURO', 'HABANO', 'IVORY', 'JADE', 'JADE JASPE',
    'KAKY', 'KAKY CLARO', 'KAKY OSCURO', 'LILA', 'LILA CLARO', 'LILA OSCURO', 'MAGENTA', 'MANDARINA', 'MANDARINA NEON',
    'MARFIL', 'MARRON', 'MORA LECHE', 'MORADO', 'MORADO CLARO', 'MORADO OSCURO', 'MOSTAZA', 'NARANJA', 'NARANJA NEON',
    'NAVY', 'NEGRO', 'NEGRO CROSS', 'NEGRO JASPE', 'NEGRO/AMARILLO', 'NEGRO/AZUL', 'NEGRO/BLANCO', 'NEGRO/DORADO',
    'NEGRO/PLATEADO', 'NEGRO-ROJO', 'NEW BLU', 'NIQUEL', 'NUDE', 'OCRE', 'OFFWHITE', 'ORO ROSA', 'PACIFICO', 'PALO DE ROSA',
    'PALO ROSA JASPE', 'PAVON', 'PAVONADO', 'PETROLEO', 'PLATA/DORADO', 'PLATA/NEGRO', 'PLATEADO', 'PLOMO', 'PPT', 'PROMOCION',
    'ROJO', 'ROJO ESCARLATA', 'ROJO FIESTA', 'ROJO VERDE', 'ROJO/NEGRO', 'ROJO-AZUL', 'ROSA', 'ROSA CLARO', 'ROSA LILA',
    'ROSADO', 'ROSADO CLARO', 'ROSADO NEON', 'ROSADO/NEGRO', 'ROSAMORA', 'ROSANEON', 'ROSEQUARZ', 'RUBOR', 'SALMON', 'TAUPE',
    'TERRACOTA', 'TORNASOL', 'TRANSPARENTE', 'TRICOLOR', 'TURQUEZA', 'TURQUI', 'VAINILLA', 'VERDE', 'VERDE AGUA', 'VERDE BOTELLA',
    'VERDE CALI', 'VERDE CLARO', 'VERDE ESMERALDA', 'VERDE FOLLAGE', 'VERDE JADE', 'VERDE JASPE', 'VERDE LIMON', 'VERDE MANZANA',
    'VERDE MENTA', 'VERDE MILITAR', 'VERDE NEON', 'VERDE OLIVA', 'VERDE PINO', 'VERDE SALVIA', 'VERDE SELVA', 'VINO TINTO',
    'WHITE', 'ZAPOTE'
];

export class NovedadesSubForm {
    /**
     * @param {Object} options
     * @param {HTMLElement} options.container
     * @param {Object} options.activeLote
     * @param {Array} options.lotes
     * @param {Array} options.productoras
     * @param {string} options.selectedProductora
     * @param {Function} options.onSearchLotes
     * @param {Function} options.onProductoraChange
     * @param {Object} options.submitUseCase
     * @param {Object} options.currentUser
     * @param {Function} options.onBack
     * @param {Function} options.onSuccess
     * @param {Object} [options.initialData]   — datos de novedad existente para edición
     * @param {boolean} [options.isEdit]
     */
    constructor({
        container,
        activeLote = null,
        lotes = [],
        productoras = [],
        selectedProductora = '',
        onSearchLotes = null,
        onProductoraChange = null,
        onFetchExtensiones = null,
        submitUseCase,
        currentUser = null,
        onBack = null,
        onSuccess = null,
        initialData = null,
        isEdit = false
    }) {
        this.container = container;
        this.activeLote = activeLote;
        this.lotes = lotes;
        this.productoras = productoras;
        this.selectedProductora = selectedProductora;
        this.onSearchLotes = onSearchLotes;
        this.onProductoraChange = onProductoraChange;
        this.onFetchExtensiones = onFetchExtensiones;
        this.submitUseCase = submitUseCase;
        this.currentUser = currentUser;
        this.onBack = onBack;
        this.onSuccess = onSuccess;
        this.initialData = initialData;
        this.isEdit = isEdit || !!initialData;
        this.idNovedad = initialData?.idNovedad || initialData?.id_novedad || '';

        this.dropzone = null;
        this.loteSelector = null;
        this.searchConfig = {
            searchFields: { op: true, referencia: true, planta: true }
        };
        this._render();

        if (this.initialData) {
            this.populateData(this.initialData);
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
        if (this.loteSelector && typeof this.loteSelector.setProductoras === 'function') {
            this.loteSelector.setProductoras(this.productoras);
        }
    }

    setLote(lote) {
        this.activeLote = lote;
        if (this.loteSelector && typeof this.loteSelector.setActiveLote === 'function') {
            this.loteSelector.setActiveLote(lote);
        }
        this._syncLoteDataIntoForm();
        this._updateSteps();
    }

    /**
     * Flujo progresivo por pasos:
     * 1) Clasificación (Área + Tipo)               → visible al seleccionar lote
     * 2) Detalle de la selección del tipo           → visible cuando Área y Tipo están completos
     * 3) Descripción y Soporte Fotográfico (juntos) → visible cuando el detalle está listo (ambos opcionales)
     */
    _updateSteps() {
        const form = this.container.querySelector('#form-novedades');
        const step1 = this.container.querySelector('#nov-step-1');
        const step2 = this.container.querySelector('#nov-step-2');
        const step3 = this.container.querySelector('#nov-step-3');

        if (!this.activeLote) {
            if (form) form.style.display = 'none';
            return;
        }

        // Form visible cuando hay lote seleccionado
        if (form) form.style.display = 'flex';

        // Paso 1: Área + Tipo
        const area = this.container.querySelector('#nov-area')?.value || '';
        const tipo = this.container.querySelector('#nov-tipo')?.value || '';
        const paso1Completo = area !== '' && (area === 'DISEÑO' || area === 'TELAS' || tipo !== '');

        if (step1) step1.style.display = 'block';

        // Paso 2: Detalle de la selección del tipo
        if (step2) step2.style.display = paso1Completo ? 'block' : 'none';

        // Paso 3: Descripción detallada y Soporte Fotográfico juntos (ambos visibles inmediatamente)
        const detalleOk = this._detalleListo();
        if (step3) step3.style.display = (paso1Completo && detalleOk) ? 'block' : 'none';
    }

    _detalleListo() {
        const area = this.container.querySelector('#nov-area')?.value || '';

        // Áreas sin desglose dinámico: se considera el detalle listo automáticamente
        if (area === 'DISEÑO' || area === 'OTROS' || area === '') return true;

        // CÓDIGOS: requiere tipo de solicitud definido
        if (area === 'CODIGOS') {
            const tipoSol = this.container.querySelector('#codigos-tipo-solicitud')?.value || '';
            if (tipoSol === 'LOTE_COMPLETO') return true;
            if (tipoSol === 'UNIDADES') {
                const rows = this.container.querySelectorAll('#codigos-list-container .f-dynamic-row');
                return rows.length > 0 && [...rows].some(r => r.querySelector('.item-talla')?.value?.trim());
            }
            return false;
        }

        // INSUMOS / CORTE / TELAS: requiere al menos una fila con tipo y cantidad
        const selector = area === 'INSUMOS' ? '#insumos-list-container'
            : area === 'CORTE' ? '#corte-list-container'
            : '#telas-list-container';
        const rows = this.container.querySelectorAll(`${selector} .f-dynamic-row`);
        return rows.length > 0 && [...rows].some(r => r.querySelector('.item-type')?.value?.trim());
    }

    _render() {
        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="btn-back-to-hub" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">${this.isEdit ? 'Editar Novedad' : 'Novedades'}</h1>
                <button type="submit" class="icon-btn" id="btn-submit-novedad" form="form-novedades" aria-label="${this.isEdit ? 'Actualizar novedad' : 'Guardar novedad'}" title="${this.isEdit ? 'Actualizar novedad' : 'Guardar novedad'}">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                        <polyline points="17 21 17 13 7 13 7 21"></polyline>
                        <polyline points="7 3 7 8 15 8"></polyline>
                    </svg>
                </button>
            </div>

            <!-- ── Banderines de sección ── -->
            <div class="cal-banner-tabs" id="nov-banner-tabs">
                <button type="button" class="cal-bnr cal-bnr-datos"  id="nov-bnr-datos"  aria-label="Datos del lote">Datos</button>
                <button type="button" class="cal-bnr cal-bnr-curva"  id="nov-bnr-curva"  aria-label="Curva de producción">Curva</button>
            </div>

            <!-- Selector de Lote Integrado On-Demand -->
            <div id="nov-lote-mount" class="f-mount-section"></div>

            <form id="form-novedades" class="f-subform-body" style="display:none;">
                <!-- ── PASO 1: CLASIFICACIÓN DE LA NOVEDAD ── -->
                <div class="f-nov-step" id="nov-step-1" style="display:none;">
                <div class="f-section-title">
                    <span class="pill-num">1</span>
                    <span>Clasificación de la Novedad</span>
                </div>

                <div class="f-form-grid">
                    <!-- Área de Servicios Principal (Conduce las opciones dinámicas) -->
                    <div class="f-form-group">
                        <label class="f-label">Área de Servicios <span class="req">*</span></label>
                        <select id="nov-area" class="f-select" required>
                            <option value="">Seleccionar...</option>
                            <option value="INSUMOS">INSUMOS</option>
                            <option value="CORTE">CORTE</option>
                            <option value="CODIGOS">CÓDIGOS</option>
                            <option value="DISEÑO">DISEÑO</option>
                            <option value="TELAS">TELAS</option>
                            <option value="OTROS">OTROS</option>
                        </select>
                    </div>

                    <!-- Tipo de Novedad (condicional / reactivo al área) -->
                    <div class="f-form-group" id="grp-nov-tipo">
                        <label class="f-label">Tipo de Novedad <span class="req">*</span></label>
                        <select id="nov-tipo" class="f-select" required>
                            <option value="">Seleccionar...</option>
                            <option value="FALTANTE">FALTANTE</option>
                            <option value="IMPERFECTO">IMPERFECTO</option>
                            <option value="PERDIDA">PERDIDA</option>
                            <option value="CAMBIO">CAMBIO</option>
                        </select>
                    </div>

                    <!-- Cantidad Solicitada para DISEÑO (no editable, auto-cargada del lote) -->
                    <div class="f-form-group" id="grp-cant-diseno" style="display:none;">
                        <label class="f-label">Cantidad Total Solicitada <span class="req">*</span></label>
                        <input type="number" id="nov-cant-diseno" class="f-input" readonly placeholder="Cantidad total del lote" />
                    </div>

                    <!-- Cantidad Normal para OTROS -->
                    <div class="f-form-group" id="grp-cant-normal" style="display:none;">
                        <label class="f-label">Cantidad Solicitada <span class="req">*</span></label>
                        <input type="number" id="nov-cant-normal" class="f-input" min="1" placeholder="Ingrese cantidad..." />
                    </div>
                </div>
                </div><!-- /nov-step-1 -->

                <!-- ── PASO 2: DETALLE DE LA SELECCIÓN DEL TIPO ── -->
                <div class="f-nov-step" id="nov-step-2" style="display:none;">
                <!-- ── SECCIÓN DINÁMICA: INSUMOS ── -->
                <div class="f-dynamic-block" id="sec-dyn-insumos" style="display:none;">
                    <div class="f-dynamic-header">
                        <div class="f-dynamic-title">
                            <span>Detalle de Insumos Afectados</span>
                        </div>
                        <button type="button" class="f-btn-add-item" id="btn-add-insumo">+ Agregar Insumo</button>
                    </div>
                    <div id="insumos-list-container" class="f-dynamic-list"></div>
                </div>

                <!-- ── SECCIÓN DINÁMICA: CORTE ── -->
                <div class="f-dynamic-block" id="sec-dyn-corte" style="display:none;">
                    <div class="f-dynamic-header">
                        <div class="f-dynamic-title">
                            <span>Detalle de Defectos en Corte / Moldería</span>
                        </div>
                        <button type="button" class="f-btn-add-item" id="btn-add-corte">+ Agregar Corte</button>
                    </div>
                    <div id="corte-list-container" class="f-dynamic-list"></div>
                </div>

                <!-- ── SECCIÓN DINÁMICA: TELAS ── -->
                <div class="f-dynamic-block" id="sec-dyn-telas" style="display:none;">
                    <div class="f-dynamic-header">
                        <div class="f-dynamic-title">
                            <span>Detalle de Imperfecciones en Tela</span>
                        </div>
                        <button type="button" class="f-btn-add-item" id="btn-add-tela">+ Agregar Defecto</button>
                    </div>
                    <div id="telas-list-container" class="f-dynamic-list"></div>
                </div>

                <!-- ── SECCIÓN DINÁMICA: CÓDIGOS ── -->
                <div class="f-dynamic-block" id="sec-dyn-codigos" style="display:none;">
                    <div class="f-dynamic-header">
                        <div class="f-dynamic-title">
                            <span>Solicitud de Códigos</span>
                        </div>
                    </div>

                    <div class="f-form-grid" style="margin-bottom:10px;">
                        <div class="f-form-group">
                            <label class="f-label">Tipo de Solicitud <span class="req">*</span></label>
                            <select id="codigos-tipo-solicitud" class="f-select">
                                <option value="">Seleccionar...</option>
                                <option value="LOTE_COMPLETO">COMPLETA</option>
                                <option value="UNIDADES">UNIDADES</option>
                            </select>
                        </div>

                        <div class="f-form-group" id="grp-codigos-lote-completo" style="display:none;">
                            <label class="f-label">Cantidad Total del Lote</label>
                            <input type="number" id="codigos-cantidad-total" class="f-input" readonly disabled placeholder="Total del lote" />
                        </div>
                    </div>

                    <div id="grp-codigos-unidades" style="display:none;">
                        <div class="f-dynamic-header" style="margin-top:6px;">
                            <span class="f-label">Desglose por Talla, Color y Cantidad</span>
                            <button type="button" class="f-btn-add-item" id="btn-add-codigo">+ Agregar Código</button>
                        </div>
                        <div id="codigos-list-container" class="f-dynamic-list"></div>
                    </div>
                </div>

                <!-- Datalists globales para Códigos -->
                <datalist id="datalist-colores-novedad">
                    ${CODIGOS_COLORES_LIST.map(c => `<option value="${c}"></option>`).join('')}
                </datalist>
                <datalist id="datalist-tallas-novedad">
                    ${CODIGOS_TALLAS_LIST.map(t => `<option value="${t}"></option>`).join('')}
                </datalist>
                </div><!-- /nov-step-2 -->

                <!-- ── PASO 3: DESCRIPCIÓN Y SOPORTE FOTOGRÁFICO ── -->
                <div class="f-nov-step" id="nov-step-3" style="display:none;">
                <div class="f-section-title">
                    <span class="pill-num">3</span>
                    <span>Descripción y Soporte Fotográfico</span>
                </div>

                <!-- Observaciones y Descripción Detallada -->
                <div class="f-form-group full" style="margin-top: 14px;">
                    <label class="f-label">Descripción Detallada y Contexto</label>
                    <textarea id="nov-observaciones" class="f-textarea" rows="3" placeholder="Escriba aquí los detalles y justificación de la novedad..."></textarea>
                </div>

                <!-- Dropzone de Imágenes: Galería (izquierda) y Cámara (derecha) -->
                <div class="f-form-group" style="margin-top: 20px;">
                    <label class="f-label">Soporte Fotográfico</label>
                    <div id="nov-dropzone-mount"></div>
                </div>
                </div><!-- /nov-step-3 -->

            </form>

            <!-- Modal de Configuración de Búsqueda -->
            <div id="nov-modal-config-dialog" class="f-modal-backdrop" style="display:none;">
                <div class="f-modal-sheet" style="max-width: 480px;">
                    <div class="f-sheet-header">
                        <div class="f-sheet-pill"></div>
                        <div class="f-sheet-title-row">
                            <div class="f-sheet-title-icon">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                                    <circle cx="12" cy="12" r="3"/>
                                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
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
                                    <input type="checkbox" id="nov-config-search-op" checked />
                                    <span>OP (Orden de Producción)</span>
                                </label>
                            </div>
                            <div class="f-checkbox-row">
                                <label class="f-checkbox-lbl">
                                    <input type="checkbox" id="nov-config-search-referencia" checked />
                                    <span>Referencia</span>
                                </label>
                            </div>
                            <div class="f-checkbox-row">
                                <label class="f-checkbox-lbl">
                                    <input type="checkbox" id="nov-config-search-planta" checked />
                                    <span>Planta</span>
                                </label>
                            </div>
                        </div>
                    </div>
                    <div class="f-sheet-footer">
                        <button type="button" class="f-btn-secondary" id="nov-btn-close-config-modal">Cancelar</button>
                        <button type="button" class="f-btn-primary" id="nov-btn-save-config-modal">Guardar Configuración</button>
                    </div>
                </div>
            </div>
        `;

        // Instanciar Selector de Lote On-Demand
        const loteMount = this.container.querySelector('#nov-lote-mount');
        this.loteSelector = new LoteSelectorCard({
            container: loteMount,
            productoras: this.productoras,
            selectedProductora: this.selectedProductora,
            showProductoraFilter: false,
            searchConfig: this.searchConfig,
            onSearchLotes: this.onSearchLotes,
            onProductoraChange: this.onProductoraChange,
            onFetchExtensiones: this.onFetchExtensiones,
            onExtensionesLoaded: (lote) => this._applyExtensiones(lote),
            onSelectLote: (lote) => this.setLote(lote)
        });

        if (this.activeLote) {
            this.loteSelector.setActiveLote(this.activeLote);
            this._syncLoteDataIntoForm();
        }

        // Instanciar Dropzone
        const dropzoneMount = this.container.querySelector('#nov-dropzone-mount');
        this.dropzone = new MediaDropzone({
            container: dropzoneMount,
            maxFiles: 5
        });

        this._bindEvents();
        this._updateSteps();
        this._loadConfigFromUserProfile();
    }

    _syncLoteDataIntoForm() {
        if (!this.activeLote) return;
        const cant = this.activeLote.cantidad || 0;

        const cantDiseno = this.container.querySelector('#nov-cant-diseno');
        if (cantDiseno) cantDiseno.value = cant;

        const cantCodigos = this.container.querySelector('#codigos-cantidad-total');
        if (cantCodigos) cantCodigos.value = cant;

        this._updateFilteredSizes();
        this._updateFilteredColores();
    }

    /**
     * Aplica las extensiones REALES de la OP (cargadas por el LoteSelectorCard)
     * a los datalists de Talla y Color de la solicitud de códigos.
     */
    _applyExtensiones(lote) {
        if (lote) this.activeLote = lote;
        this._updateFilteredSizes();
        this._updateFilteredColores();
    }

    _updateFilteredSizes() {
        const datalistTallas = this.container.querySelector('#datalist-tallas-novedad');
        if (!datalistTallas) return;

        // PRIORIDAD: extensiones REALES de la OP (clave id_productora + op).
        const exts = Array.isArray(this.activeLote?.extensiones) ? this.activeLote.extensiones : [];
        if (exts.length) {
            const tallasReales = [...new Set(exts
                .map(e => String(e.talla || '').toUpperCase().trim())
                .filter(Boolean))];
            if (tallasReales.length) {
                datalistTallas.innerHTML = tallasReales.map(s => `<option value="${s}"></option>`).join('');
                return;
            }
        }

        let sizes = [...CODIGOS_TALLAS_LIST];
        if (this.activeLote) {
            const genero = (this.activeLote.genero || '').toUpperCase();
            const prenda = (this.activeLote.tipoPrenda || this.activeLote.prenda || '').toUpperCase();

            if (genero.includes('BEBE')) {
                sizes = sizes.filter(s => s.includes('M') || s === 'UNICA');
            } else if (genero.includes('NIÑ')) {
                sizes = sizes.filter(s => {
                    const n = parseInt(s, 10);
                    return (!isNaN(n) && n <= 18) || s === 'UNICA';
                });
            } else if (genero.includes('HOMBRE') || genero.includes('MUJER')) {
                sizes = sizes.filter(s => {
                    const n = parseInt(s, 10);
                    return isNaN(n) || n >= 28;
                });
            }

            if (prenda.includes('JEAN') || prenda.includes('PANTALON')) {
                sizes = sizes.filter(s => !isNaN(parseInt(s, 10)));
            } else if (prenda.includes('CAMISA') || prenda.includes('CAMISETA') || prenda.includes('POLO')) {
                sizes = sizes.filter(s => isNaN(parseInt(s, 10)) || s === 'UNICA');
            }
        }

        datalistTallas.innerHTML = sizes.map(s => `<option value="${s}"></option>`).join('');
    }

    _updateFilteredColores() {
        const datalistColores = this.container.querySelector('#datalist-colores-novedad');
        if (!datalistColores) return;

        // PRIORIDAD: colores REALES de las extensiones de la OP.
        const exts = Array.isArray(this.activeLote?.extensiones) ? this.activeLote.extensiones : [];
        if (exts.length) {
            const coloresReales = [...new Set(exts
                .map(e => String(e.color || '').toUpperCase().trim())
                .filter(Boolean))];
            if (coloresReales.length) {
                datalistColores.innerHTML = coloresReales.map(c => `<option value="${c}"></option>`).join('');
                return;
            }
        }
        datalistColores.innerHTML = CODIGOS_COLORES_LIST.map(c => `<option value="${c}"></option>`).join('');
    }

    _bindEvents() {
        this.container.querySelector('#btn-back-to-hub')?.addEventListener('click', () => {
            if (typeof this.onBack === 'function') this.onBack();
        });

        // Botón de configuración de búsqueda (engranaje dentro del input)
        this.container.addEventListener('click', (e) => {
            if (e.target.closest('#btn-open-config')) this._openConfigModal();
        });

        // Botones del modal de configuración
        this.container.querySelector('#nov-btn-close-config-modal')?.addEventListener('click', () => {
            this._closeConfigModal();
        });
        this.container.querySelector('#nov-btn-save-config-modal')?.addEventListener('click', async () => {
            await this._saveConfig();
        });
        const configModal = this.container.querySelector('#nov-modal-config-dialog');
        configModal?.addEventListener('click', (e) => {
            if (e.target === configModal) this._closeConfigModal();
        });

        // Banderines Datos y Curva
        this.container.querySelector('#nov-bnr-datos')?.addEventListener('click', () => this._openDatosModal());
        this.container.querySelector('#nov-bnr-curva')?.addEventListener('click', () => this._openCurvaModal());

        // Cambio reactivo de Área de Servicios
        const selectArea = this.container.querySelector('#nov-area');
        selectArea?.addEventListener('change', () => {
            this._handleAreaChange(selectArea.value);
        });

        // Cambio reactivo de Tipo de Solicitud en Códigos
        const selectCodigosTipo = this.container.querySelector('#codigos-tipo-solicitud');
        selectCodigosTipo?.addEventListener('change', () => {
            this._handleCodigosTipoChange(selectCodigosTipo.value);
        });

        // Botones agregar filas dinámicas
        this.container.querySelector('#btn-add-insumo')?.addEventListener('click', () => {
            this._addDynamicRow('#insumos-list-container', INSUMOS_LIST, 'Insumo');
        });

        this.container.querySelector('#btn-add-corte')?.addEventListener('click', () => {
            this._addDynamicRow('#corte-list-container', CORTE_LIST, 'Tipo de Corte');
        });

        this.container.querySelector('#btn-add-tela')?.addEventListener('click', () => {
            this._addDynamicRow('#telas-list-container', TELAS_LIST, 'Tipo de Imperfección');
        });

        this.container.querySelector('#btn-add-codigo')?.addEventListener('click', () => {
            this._addCodigoRow();
        });

        // Submit form
        const form = this.container.querySelector('#form-novedades');
        form?.addEventListener('submit', async (e) => {
            e.preventDefault();
            await this._handleSubmit();
        });

        // Delegación: cualquier cambio/interacción en el form re-evalúa la visibilidad de pasos
        this.container.querySelector('#form-novedades')?.addEventListener('input', (e) => {
            if (e.target && (
                e.target.id === 'nov-observaciones' ||
                e.target.id === 'nov-cant-normal' ||
                e.target.id === 'nov-tipo' ||
                e.target.classList.contains('item-type') ||
                e.target.classList.contains('item-qty') ||
                e.target.classList.contains('item-talla') ||
                e.target.classList.contains('item-color')
            )) {
                this._updateSteps();
            }
        });

        this.container.querySelector('#form-novedades')?.addEventListener('change', (e) => {
            if (e.target && (
                e.target.id === 'nov-area' ||
                e.target.id === 'nov-tipo' ||
                e.target.id === 'nov-cant-normal' ||
                e.target.id === 'codigos-tipo-solicitud' ||
                e.target.classList.contains('item-type')
            )) {
                this._updateSteps();
            }
        });
    }

    _handleAreaChange(area) {
        const grpTipo = this.container.querySelector('#grp-nov-tipo');
        const selectTipo = this.container.querySelector('#nov-tipo');
        const grpCantDiseno = this.container.querySelector('#grp-cant-diseno');
        const grpCantNormal = this.container.querySelector('#grp-cant-normal');
        const inputCantNormal = this.container.querySelector('#nov-cant-normal');

        const secInsumos = this.container.querySelector('#sec-dyn-insumos');
        const secCorte = this.container.querySelector('#sec-dyn-corte');
        const secTelas = this.container.querySelector('#sec-dyn-telas');
        const secCodigos = this.container.querySelector('#sec-dyn-codigos');

        // Ocultar todo y resetear required
        secInsumos.style.display = 'none';
        secCorte.style.display = 'none';
        secTelas.style.display = 'none';
        secCodigos.style.display = 'none';
        grpCantDiseno.style.display = 'none';
        grpCantNormal.style.display = 'none';
        inputCantNormal.required = false;

        grpTipo.style.display = 'flex';
        selectTipo.required = true;
        selectTipo.disabled = false;

        if (area === 'DISEÑO') {
            // DISEÑO: No pide tipo de novedad, fija cantidad total del lote no editable
            grpTipo.style.display = 'none';
            selectTipo.required = false;
            grpCantDiseno.style.display = 'flex';
            this._syncLoteDataIntoForm();

        } else if (area === 'TELAS') {
            // TELAS: Tipo fijo en IMPERFECTO, muestra sección telas
            selectTipo.value = 'IMPERFECTO';
            selectTipo.disabled = true;
            secTelas.style.display = 'block';
            const list = this.container.querySelector('#telas-list-container');
            if (list && list.children.length === 0) {
                this._addDynamicRow('#telas-list-container', TELAS_LIST, 'Tipo de Imperfección');
            }

        } else if (area === 'INSUMOS') {
            secInsumos.style.display = 'block';
            const list = this.container.querySelector('#insumos-list-container');
            if (list && list.children.length === 0) {
                this._addDynamicRow('#insumos-list-container', INSUMOS_LIST, 'Insumo');
            }

        } else if (area === 'CORTE') {
            secCorte.style.display = 'block';
            const list = this.container.querySelector('#corte-list-container');
            if (list && list.children.length === 0) {
                this._addDynamicRow('#corte-list-container', CORTE_LIST, 'Tipo de Corte');
            }

        } else if (area === 'CODIGOS') {
            secCodigos.style.display = 'block';
            this._syncLoteDataIntoForm();

        } else if (area === 'OTROS') {
            grpCantNormal.style.display = 'flex';
            inputCantNormal.required = true;
        }

        this._updateSteps();
    }

    _handleCodigosTipoChange(tipo) {
        const grpLoteComp = this.container.querySelector('#grp-codigos-lote-completo');
        const grpUnidades = this.container.querySelector('#grp-codigos-unidades');

        if (tipo === 'LOTE_COMPLETO') {
            grpLoteComp.style.display = 'flex';
            grpUnidades.style.display = 'none';
            this._syncLoteDataIntoForm();
        } else if (tipo === 'UNIDADES') {
            grpLoteComp.style.display = 'none';
            grpUnidades.style.display = 'block';
            const list = this.container.querySelector('#codigos-list-container');
            if (list && list.children.length === 0) {
                this._addCodigoRow();
            }
        } else {
            grpLoteComp.style.display = 'none';
            grpUnidades.style.display = 'none';
        }

        this._updateSteps();
    }

    /**
     * Íconos descriptivos (SVG) que se renderizan DENTRO de los inputs
     * del desglose dinámico, alineados con el estilo minimalista del módulo.
     */
    _getRowIcon(key) {
        const icons = {
            insumos: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>`,
            corte: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>`,
            telas: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
            talla: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></svg>`,
            color: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>`,
            cant: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/></svg>`
        };
        return icons[key] || '';
    }

    _addDynamicRow(containerSelector, optionsList, label) {
        const container = this.container.querySelector(containerSelector);
        if (!container) return;

        // Ícono descriptivo según la sección (visible DENTRO del input)
        const iconKey = containerSelector.includes('insumos') ? 'insumos'
            : containerSelector.includes('corte') ? 'corte' : 'telas';
        const ico = this._getRowIcon(iconKey);

        const row = document.createElement('div');
        row.className = 'f-dynamic-row';
        row.innerHTML = `
            <div class="f-dyn-col-type">
                <div class="f-input-ico">
                    ${ico}
                    <select class="f-select-sm item-type" required>
                        <option value="">Seleccionar...</option>
                        ${optionsList.map(o => `<option value="${o}">${o}</option>`).join('')}
                    </select>
                </div>
            </div>
            <div class="f-dyn-col-qty">
                <div class="f-input-ico">
                    ${this._getRowIcon('cant')}
                    <input type="number" class="f-input-sm item-qty" min="1" placeholder="Cant." value="1" required />
                </div>
            </div>
            <button type="button" class="f-btn-del-row" title="Eliminar">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
            </button>
        `;

        row.querySelector('.f-btn-del-row')?.addEventListener('click', () => {
            if (container.children.length > 1) {
                row.remove();
            } else {
                row.querySelector('.item-type').value = '';
                row.querySelector('.item-qty').value = '1';
            }
            this._updateSteps();
        });

        container.appendChild(row);
        this._updateSteps();
    }

    _addCodigoRow() {
        const container = this.container.querySelector('#codigos-list-container');
        if (!container) return;

        const row = document.createElement('div');
        row.className = 'f-dynamic-row f-dyn-row-3cols';
        row.innerHTML = `
            <div class="f-input-ico">
                ${this._getRowIcon('talla')}
                <input type="text" class="f-input-sm item-talla" placeholder="Talla..." list="datalist-tallas-novedad" required autocomplete="off" />
            </div>
            <div class="f-input-ico">
                ${this._getRowIcon('color')}
                <input type="text" class="f-input-sm item-color" placeholder="Color..." list="datalist-colores-novedad" required autocomplete="off" />
            </div>
            <div class="f-input-ico">
                ${this._getRowIcon('cant')}
                <input type="number" class="f-input-sm item-qty" min="1" placeholder="Cant." value="1" required />
            </div>
            <button type="button" class="f-btn-del-row" title="Eliminar">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
            </button>
        `;

        row.querySelector('.f-btn-del-row')?.addEventListener('click', () => {
            if (container.children.length > 1) {
                row.remove();
            } else {
                row.querySelector('.item-talla').value = '';
                row.querySelector('.item-color').value = '';
                row.querySelector('.item-qty').value = '1';
            }
            this._updateSteps();
        });

        container.appendChild(row);
        this._updateSteps();
    }

    async _handleSubmit() {
        if (!this.activeLote) {
            Toast.warning('Debe buscar y seleccionar una OP / Lote obligatorio antes de enviar.');
            const searchInput = this.container.querySelector('#input-search-lote');
            if (searchInput) {
                searchInput.focus();
                searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            return;
        }

        const area = this.container.querySelector('#nov-area')?.value;
        if (!area) {
            Toast.warning('Debe seleccionar el Área de Servicios afectada.');
            return;
        }

        const btn = this.container.querySelector('#btn-submit-novedad');
        if (btn) {
            btn.disabled = true;
            btn.classList.add('is-loading');
        }

        try {
            // Recolectar desgloses según el área seleccionada
            const insumos = [];
            if (area === 'INSUMOS') {
                this.container.querySelectorAll('#insumos-list-container .f-dynamic-row').forEach(row => {
                    const tipo = row.querySelector('.item-type')?.value;
                    const cantidad = parseInt(row.querySelector('.item-qty')?.value, 10) || 1;
                    if (tipo) insumos.push({ tipo, cantidad });
                });
                if (!insumos.length) throw new Error('Debe agregar al menos un insumo con su cantidad.');
            }

            const cortes = [];
            if (area === 'CORTE') {
                this.container.querySelectorAll('#corte-list-container .f-dynamic-row').forEach(row => {
                    const tipo = row.querySelector('.item-type')?.value;
                    const cantidad = parseInt(row.querySelector('.item-qty')?.value, 10) || 1;
                    if (tipo) cortes.push({ tipo, cantidad });
                });
                if (!cortes.length) throw new Error('Debe agregar al menos un ítem de corte con su cantidad.');
            }

            const telas = [];
            if (area === 'TELAS') {
                this.container.querySelectorAll('#telas-list-container .f-dynamic-row').forEach(row => {
                    const tipo = row.querySelector('.item-type')?.value;
                    const cantidad = parseInt(row.querySelector('.item-qty')?.value, 10) || 1;
                    if (tipo) telas.push({ tipo, cantidad });
                });
                if (!telas.length) throw new Error('Debe agregar al menos una imperfección de tela.');
            }

            const codigos = [];
            let codigosTipoSolicitud = '';
            if (area === 'CODIGOS') {
                codigosTipoSolicitud = this.container.querySelector('#codigos-tipo-solicitud')?.value;
                if (!codigosTipoSolicitud) throw new Error('Debe seleccionar el tipo de solicitud de códigos.');

                if (codigosTipoSolicitud === 'UNIDADES') {
                    this.container.querySelectorAll('#codigos-list-container .f-dynamic-row').forEach(row => {
                        const talla = row.querySelector('.item-talla')?.value?.trim();
                        const color = row.querySelector('.item-color')?.value?.trim();
                        const cantidad = parseInt(row.querySelector('.item-qty')?.value, 10) || 1;
                        if (talla && color) codigos.push({ talla, color, cantidad });
                    });
                    if (!codigos.length) throw new Error('Debe especificar al menos una talla y color con su cantidad.');
                }
            }

            // Calcular cantidad solicitada sumando insumos/cortes/telas/codigos si aplica
            let cantidadSolicitada = 0;
            if (area === 'INSUMOS') {
                cantidadSolicitada = insumos.reduce((acc, i) => acc + (Number(i.cantidad) || 0), 0);
            } else if (area === 'CORTE') {
                cantidadSolicitada = cortes.reduce((acc, c) => acc + (Number(c.cantidad) || 0), 0);
            } else if (area === 'TELAS') {
                cantidadSolicitada = telas.reduce((acc, t) => acc + (Number(t.cantidad) || 0), 0);
            } else if (area === 'CODIGOS') {
                if (codigosTipoSolicitud === 'LOTE_COMPLETO') {
                    cantidadSolicitada = Number(this.activeLote.cantidad || 0);
                } else {
                    cantidadSolicitada = codigos.reduce((acc, c) => acc + (Number(c.cantidad) || 0), 0);
                }
            } else if (area === 'DISEÑO') {
                cantidadSolicitada = Number(this.activeLote.cantidad || 0);
            } else if (area === 'OTROS') {
                cantidadSolicitada = parseInt(this.container.querySelector('#nov-cant-normal')?.value, 10) || 0;
            }

            const tipoNovedad = area === 'DISEÑO' 
                ? 'SOLICITUD_DISEÑO' 
                : (area === 'TELAS' ? 'IMPERFECTO' : this.container.querySelector('#nov-tipo')?.value);

            const payload = {
                lote: this.activeLote.id_master || this.activeLote.lote || this.activeLote.op || this.activeLote.id,
                op: this.activeLote.id_master || this.activeLote.op || this.activeLote.lote || this.activeLote.id,
                planta: this.activeLote.nombre_planta || this.activeLote.planta || '',
                modulo: this.activeLote.cuento || this.activeLote.modulo || this.activeLote.linea || '',
                cuento: this.activeLote.cuento || this.activeLote.modulo || this.activeLote.linea || null,
                linea: this.activeLote.cuento || this.activeLote.linea || '',
                referencia: this.activeLote.referencia || '',
                cantidadTotal: Number(this.activeLote.cantidad || 0),
                cantidad: Number(this.activeLote.cantidad || 0),
                cantidadSolicitada: cantidadSolicitada,
                proceso: (this.activeLote.proceso || 'CONFECCION').toUpperCase(),
                prenda: this.activeLote.prenda || this.activeLote.tipoPrenda || this.activeLote.tipo_prenda || '',
                tipoPrenda: this.activeLote.prenda || this.activeLote.tipoPrenda || this.activeLote.tipo_prenda || '',
                genero: this.activeLote.genero || '',
                tejido: this.activeLote.tejido || null,
                salida: this.activeLote.fecha_salida || this.activeLote.salida || null,
                productora: this.activeLote.productora || this.selectedProductora || 1,
                nombreProductora: (this.productoras || []).find(p => String(p.id_productora) === String(this.activeLote.productora || this.activeLote.id_productora || this.selectedProductora))?.productora || '',
                area,
                tipoNovedad,
                insumos,
                cortes,
                telas,
                codigos,
                codigosTipoSolicitud,
                observaciones: this.container.querySelector('#nov-observaciones')?.value || '',
                descripcion: this.container.querySelector('#nov-observaciones')?.value || '',
                fotos: this.dropzone ? this.dropzone.getFiles() : [],
                auditor: this.currentUser ? (this.currentUser.displayName || this.currentUser.nombre) : 'Auditor'
            };

            let res;
            if (this.isEdit) {
                const updatePayload = {
                    ...payload,
                    id_novedad: this.idNovedad,
                    idNovedad: this.idNovedad
                };
                if (typeof this.submitUseCase?.actualizar === 'function') {
                    res = await this.submitUseCase.actualizar(updatePayload);
                } else {
                    res = await this.submitUseCase.execute(updatePayload);
                }
                Toast.success(res?.message || `Novedad ${this.idNovedad} actualizada exitosamente.`);
            } else {
                res = await this.submitUseCase.execute(payload);
                Toast.success(res?.message || 'Novedad registrada exitosamente.');

                // Resetear formulario solo en creación
                this.container.querySelector('#form-novedades')?.reset();
                this._handleAreaChange('');
                if (this.dropzone) this.dropzone.clear();
            }

            if (typeof this.onSuccess === 'function') {
                this.onSuccess(res);
            }
        } catch (err) {
            console.error('[NovedadesSubForm] Error:', err);
            Toast.error(err.message || 'Error al procesar el reporte de novedad.');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.classList.remove('is-loading');
            }
        }
    }

    /**
     * Puebla los datos de una novedad existente para edición
     */
    populateData(data) {
        if (!data) return;
        this.initialData = data;
        this.isEdit = true;
        this.idNovedad = data.idNovedad || data.id_novedad || data.id || this.idNovedad;

        // Prenda real de la novedad o del lote master
        const prendaVal = String(data.prenda || data.tipoPrenda || data.tipo_prenda || '').trim();

        // 1. Reconstruir Lote / OP activo
        const loteObj = {
            lote: data.lote || data.op || data.id_master || '',
            op: data.op || data.lote || data.id_master || '',
            planta: data.planta || data.nombre_planta || '',
            nombre_planta: data.planta || data.nombre_planta || '',
            referencia: data.referencia || '',
            modulo: data.modulo || data.cuento || data.linea || '',
            linea: data.linea || data.modulo || data.cuento || '',
            cuento: data.cuento || data.modulo || data.linea || '',
            proceso: data.proceso || 'CONFECCION',
            prenda: prendaVal,
            tipoPrenda: prendaVal,
            descripcion: prendaVal,
            genero: data.genero || '',
            tejido: data.tejido || '',
            salida: data.salida || data.fecha_salida || '',
            fecha_salida: data.salida || data.fecha_salida || '',
            cantidad: Number(data.cantidad || data.cantidadTotal || data.cantidad_total || 0),
            cantidadTotal: Number(data.cantidadTotal || data.cantidad_total || data.cantidad || 0),
            productora: data.productora || data.id_productora || 1,
            id_productora: data.productora || data.id_productora || 1,
            nombreProductora: data.nombreProductora || data.productoraNombre || ''
        };

        this.setLote(loteObj);

        // 2. Área de servicios
        const rawArea = String(data.area || data.AREA || '').toUpperCase().trim();
        const selectArea = this.container.querySelector('#nov-area');
        if (selectArea && rawArea) {
            selectArea.value = rawArea;
            this._handleAreaChange(rawArea);
        }

        // 3. Tipo de Novedad
        const rawTipo = String(data.tipoNovedad || data.tipo_novedad || data.TIPO_NOVEDAD || '').toUpperCase().trim();
        const selectTipo = this.container.querySelector('#nov-tipo');
        if (selectTipo && rawTipo) {
            selectTipo.value = rawTipo;
        }

        // 4. Detalle dinámico
        let detalle = data.tipoDetalle || data.tipo_detalle || data.TIPO_DETALLE || data.detalle;
        if (typeof detalle === 'string') {
            try { detalle = JSON.parse(detalle); } catch (_) {}
        }

        if (rawArea === 'INSUMOS') {
            const listContainer = this.container.querySelector('#insumos-list-container');
            if (listContainer) listContainer.innerHTML = '';
            const items = Array.isArray(detalle) ? detalle : (Array.isArray(data.insumos) ? data.insumos : (Array.isArray(detalle?.items) ? detalle.items : []));
            if (items.length > 0) {
                items.forEach(it => {
                    this._addDynamicRow('#insumos-list-container', INSUMOS_LIST, 'Insumo');
                    const lastRow = listContainer.lastElementChild;
                    if (lastRow) {
                        const sel = lastRow.querySelector('.item-type');
                        const qty = lastRow.querySelector('.item-qty');
                        if (sel) sel.value = (it.tipo || it.insumo || it.name || '').toUpperCase();
                        if (qty) qty.value = it.cantidad || 1;
                    }
                });
            } else {
                this._addDynamicRow('#insumos-list-container', INSUMOS_LIST, 'Insumo');
            }

        } else if (rawArea === 'CORTE') {
            const listContainer = this.container.querySelector('#corte-list-container');
            if (listContainer) listContainer.innerHTML = '';
            const items = Array.isArray(detalle) ? detalle : (Array.isArray(data.cortes) ? data.cortes : (Array.isArray(detalle?.items) ? detalle.items : []));
            if (items.length > 0) {
                items.forEach(it => {
                    this._addDynamicRow('#corte-list-container', CORTE_LIST, 'Tipo de Corte');
                    const lastRow = listContainer.lastElementChild;
                    if (lastRow) {
                        const sel = lastRow.querySelector('.item-type');
                        const qty = lastRow.querySelector('.item-qty');
                        if (sel) sel.value = (it.tipo || it.corte || '').toUpperCase();
                        if (qty) qty.value = it.cantidad || 1;
                    }
                });
            } else {
                this._addDynamicRow('#corte-list-container', CORTE_LIST, 'Tipo de Corte');
            }

        } else if (rawArea === 'TELAS') {
            const listContainer = this.container.querySelector('#telas-list-container');
            if (listContainer) listContainer.innerHTML = '';
            const items = Array.isArray(detalle) ? detalle : (Array.isArray(data.telas) ? data.telas : (Array.isArray(detalle?.items) ? detalle.items : []));
            if (items.length > 0) {
                items.forEach(it => {
                    this._addDynamicRow('#telas-list-container', TELAS_LIST, 'Tipo de Imperfección');
                    const lastRow = listContainer.lastElementChild;
                    if (lastRow) {
                        const sel = lastRow.querySelector('.item-type');
                        const qty = lastRow.querySelector('.item-qty');
                        if (sel) sel.value = (it.tipo || it.tela || '').toUpperCase();
                        if (qty) qty.value = it.cantidad || 1;
                    }
                });
            } else {
                this._addDynamicRow('#telas-list-container', TELAS_LIST, 'Tipo de Imperfección');
            }

        } else if (rawArea === 'CODIGOS') {
            const tipoSol = data.codigosTipoSolicitud || (detalle && typeof detalle === 'object' && detalle.tipo_solicitud) || (Array.isArray(detalle) ? 'UNIDADES' : (Array.isArray(data.codigos) && data.codigos.length ? 'UNIDADES' : 'LOTE_COMPLETO'));
            const selectSol = this.container.querySelector('#codigos-tipo-solicitud');
            if (selectSol) {
                selectSol.value = tipoSol;
                this._handleCodigosTipoChange(tipoSol);
            }

            if (tipoSol === 'UNIDADES') {
                const listContainer = this.container.querySelector('#codigos-list-container');
                if (listContainer) listContainer.innerHTML = '';
                const items = Array.isArray(detalle) ? detalle : (Array.isArray(data.codigos) ? data.codigos : (Array.isArray(detalle?.items) ? detalle.items : []));
                if (items.length > 0) {
                    items.forEach(it => {
                        this._addCodigoRow();
                        const lastRow = listContainer.lastElementChild;
                        if (lastRow) {
                            const inpTalla = lastRow.querySelector('.item-talla');
                            const inpColor = lastRow.querySelector('.item-color');
                            const inpQty   = lastRow.querySelector('.item-qty');
                            if (inpTalla) inpTalla.value = (it.talla || '').toUpperCase();
                            if (inpColor) inpColor.value = (it.color || '').toUpperCase();
                            if (inpQty)   inpQty.value = it.cantidad || 1;
                        }
                    });
                } else {
                    this._addCodigoRow();
                }
            }

        } else if (rawArea === 'OTROS') {
            const inputCant = this.container.querySelector('#nov-cant-normal');
            if (inputCant) {
                inputCant.value = data.cantidadSolicitada || data.cantidad_solicitada || data.cantidad || '';
            }

        } else if (rawArea === 'DISEÑO') {
            const inputCant = this.container.querySelector('#nov-cant-diseno');
            if (inputCant) {
                inputCant.value = loteObj.cantidad || '';
            }
        }

        // 5. Observaciones / descripción
        const obsEl = this.container.querySelector('#nov-observaciones');
        if (obsEl) {
            obsEl.value = data.observaciones || data.descripcion || '';
        }

        // 6. Evidencias fotográficas existentes
        if (this.dropzone) {
            this.dropzone.clear();
            const imgs = data.imagenes || data.fotos || data.soporte || data.imagen || [];
            if (Array.isArray(imgs) && imgs.length > 0) {
                this.dropzone.loadExisting(imgs);
            } else if (typeof imgs === 'string' && imgs.trim().length > 0) {
                this.dropzone.loadExisting(imgs);
            }
        }

        // 7. Actualizar visibilidad de pasos
        this._updateSteps();
    }

    // ─── Configuración de búsqueda ───────────────────────────────────────────

    _openConfigModal() {
        const modal = this.container.querySelector('#nov-modal-config-dialog');
        if (!modal) return;
        this._loadConfigToModal();
        modal.style.display = '';
        document.body.appendChild(modal);
        requestAnimationFrame(() => modal.classList.add('visible'));
    }

    _closeConfigModal() {
        const modal = document.getElementById('nov-modal-config-dialog');
        if (!modal) return;
        modal.classList.remove('visible');
        setTimeout(() => {
            modal.style.display = 'none';
            this.container.appendChild(modal);
        }, 250);
    }

    _loadConfigToModal() {
        const modal = document.getElementById('nov-modal-config-dialog') || this.container.querySelector('#nov-modal-config-dialog');
        if (!modal) return;
        const cfg = this.searchConfig?.searchFields || { op: true, referencia: true, planta: true };
        const opCheck  = modal.querySelector('#nov-config-search-op');
        const refCheck = modal.querySelector('#nov-config-search-referencia');
        const pltCheck = modal.querySelector('#nov-config-search-planta');
        if (opCheck)  opCheck.checked  = cfg.op  !== false;
        if (refCheck) refCheck.checked = cfg.referencia !== false;
        if (pltCheck) pltCheck.checked = cfg.planta !== false;
    }

    async _saveConfig() {
        const modal = document.getElementById('nov-modal-config-dialog');
        if (!modal) return;

        const searchFields = {
            op:         modal.querySelector('#nov-config-search-op')?.checked         || false,
            referencia: modal.querySelector('#nov-config-search-referencia')?.checked || false,
            planta:     modal.querySelector('#nov-config-search-planta')?.checked     || false
        };

        if (!Object.values(searchFields).some(v => v)) {
            Toast.error('Debes seleccionar al menos 1 campo de búsqueda');
            return;
        }

        this.searchConfig = { searchFields, filters: {} };

        if (this.loteSelector) {
            this.loteSelector.updateConfig(this.searchConfig);
        }

        Toast.success('Configuración guardada correctamente');
        this._closeConfigModal();
        this._saveConfigToUserProfile();
    }

    async _saveConfigToUserProfile() {
        try {
            let accessToken = null;
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (!k || !k.includes('-auth-token')) continue;
                const s = JSON.parse(localStorage.getItem(k) || 'null');
                if (s?.access_token) { accessToken = s.access_token; break; }
            }
            if (!accessToken) return;
            await fetch(`${ENV.FUNCTIONS_URL}/perfiles`, {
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
        } catch (_) {}
    }

    async _loadConfigFromUserProfile() {
        try {
            let accessToken = null;
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (!k || !k.includes('-auth-token')) continue;
                const s = JSON.parse(localStorage.getItem(k) || 'null');
                if (s?.access_token) { accessToken = s.access_token; break; }
            }
            if (!accessToken) return;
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
                if (this.loteSelector) this.loteSelector.updateConfig(this.searchConfig);
            }
        } catch (_) {}
    }

    // ─── Banderines ──────────────────────────────────────────────────────────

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
        const fallbackTimer = setTimeout(() => {
            const bd = document.getElementById(backdropId);
            if (bd && !bd.classList.contains('visible')) clear();
        }, 600);
        return () => { clear(); obs.disconnect(); clearTimeout(fallbackTimer); };
    }

    // ─── GPS ──────────────────────────────────────────────────────────────────

    _openDatosModal() {
        const id = 'nov-sec-modal-datos';
        document.getElementById(id)?.remove();
        const _untrack = this._trackBanderinModal('nov-bnr-datos', id);

        const lote = this.activeLote;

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
                <div class="f-sheet-body">
                    ${lote ? `
                    <div class="cal-lote-chips-grid">
                        <div class="cal-lote-chip">
                            <span class="cal-chip-lbl">Referencia</span>
                            <span class="cal-chip-val">${(lote.referencia || '—').toUpperCase()}</span>
                        </div>
                        <div class="cal-lote-chip">
                            <span class="cal-chip-lbl">Línea</span>
                            <span class="cal-chip-val">${(lote.cuento || lote.modulo || lote.linea || '—').toUpperCase()}</span>
                        </div>
                        <div class="cal-lote-chip">
                            <span class="cal-chip-lbl">Proceso</span>
                            <span class="cal-chip-val">${(lote.proceso || '—').toUpperCase()}</span>
                        </div>
                        <div class="cal-lote-chip">
                            <span class="cal-chip-lbl">Prenda</span>
                            <span class="cal-chip-val">${(lote.descripcion || lote.tipoPrenda || lote.prenda || lote.tipo_prenda || '—').toUpperCase()}</span>
                        </div>
                        <div class="cal-lote-chip">
                            <span class="cal-chip-lbl">Género</span>
                            <span class="cal-chip-val">${(lote.genero || '—').toUpperCase()}</span>
                        </div>
                        <div class="cal-lote-chip">
                            <span class="cal-chip-lbl">Cantidad</span>
                            <span class="cal-chip-val">${(lote.cantidad ?? 0).toLocaleString()}</span>
                        </div>
                        <div class="cal-lote-chip">
                            <span class="cal-chip-lbl">Salida</span>
                            <span class="cal-chip-val">${lote.fecha_salida || lote.salida || '—'}</span>
                        </div>
                        <div class="cal-lote-chip cal-lote-chip--full">
                            <span class="cal-chip-lbl">Productora</span>
                            <span class="cal-chip-val">${(lote.productora || lote.nombreProductora || '—').toUpperCase()}</span>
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
                        <p class="cal-empty-desc">Selecciona una orden de producción para ver los datos del lote y sus especificaciones.</p>
                    </div>
                    `}
                </div>
                <div class="f-sheet-footer">
                    <button type="button" class="f-btn-primary" id="nov-datos-modal-close">Cerrar</button>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);
        requestAnimationFrame(() => backdrop.classList.add('visible'));

        const close = () => {
            backdrop.classList.remove('visible');
            setTimeout(() => { backdrop.remove(); _untrack(); }, 260);
        };
        backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
        backdrop.querySelector('.f-sheet-pill')?.addEventListener('click', close);
        backdrop.querySelector('#nov-datos-modal-close')?.addEventListener('click', close);
    }

    // ─── Curva de producción ──────────────────────────────────────────────────

    async _openCurvaModal() {
        const id = 'nov-curva-modal-backdrop';
        document.getElementById(id)?.remove();
        const _untrack = this._trackBanderinModal('nov-bnr-curva', id);

        const lote = this.activeLote;
        const backdrop = document.createElement('div');
        backdrop.id = id;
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
                        <button type="button" class="f-btn-primary" id="nov-curva-btn-close" style="flex:1;">Cerrar</button>
                    </div>
                </div>
            `;
            document.body.appendChild(backdrop);
            requestAnimationFrame(() => backdrop.classList.add('visible'));
            const cerrar0 = () => { backdrop.classList.remove('visible'); setTimeout(() => { backdrop.remove(); _untrack(); }, 260); };
            backdrop.addEventListener('click', e => { if (e.target === backdrop) cerrar0(); });
            backdrop.querySelector('.f-sheet-pill')?.addEventListener('click', cerrar0);
            backdrop.querySelector('#nov-curva-btn-close')?.addEventListener('click', cerrar0);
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

        const op  = lote.op || lote.lote || '—';
        const ref = lote.referencia || lote.ref || '—';

        // ── Reportes históricos de la OP ──────────────────────────────
        let reportesOP = [];
        const opNum = Number(lote.op || lote.lote) || 0;
        let idProd = String(lote.id_productora ?? lote.productora ?? this.selectedProductora ?? '').trim();
        if (isNaN(Number(idProd)) && Array.isArray(this.productoras)) {
            const m = this.productoras.find(p => String(p.productora || '').toUpperCase() === idProd.toUpperCase());
            if (m) idProd = String(m.id_productora ?? m.id ?? idProd);
        }
        if (opNum && this.dataService?.getReportesPorOP) {
            try { reportesOP = await this.dataService.getReportesPorOP({ op: opNum, idProductora: idProd }); }
            catch (_) { reportesOP = []; }
        }

        // ── Construir snapshots ───────────────────────────────────────
        const buildTabla = (extsData) => this.loteSelector?._buildExtensionesTable(extsData) || '';

        const applyDesc = (extsData, descMap) => extsData.map(e => {
            const k = `${String(e.color || '').toUpperCase().trim()}||${String(e.talla || '').toUpperCase().trim()}`;
            return { ...e, cantidad: Math.max(0, (Number(e.cantidad) || 0) - (descMap[k] || 0)) };
        });

        const sumExts = (extsData) => extsData.reduce((s, e) => s + (Number(e.cantidad) || 0), 0);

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

        const mergeDescs = (maps) => {
            const out = {};
            for (const mp of maps) for (const [k, v] of Object.entries(mp)) out[k] = (out[k] || 0) + v;
            return out;
        };

        const snapshots = [];
        if (Array.isArray(exts) && exts.length) {
            if (reportesOP.length > 0) {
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
                            <p class="f-sheet-subtitle">OP ${op} · Ref. ${ref} · <span id="nov-curva-total-lbl">${snapshots[0]?.total?.toLocaleString() ?? '0'}</span> uds</p>
                        </div>
                    </div>
                </div>
                <div class="f-sheet-body" style="padding:0 0 8px;">
                    ${hasPager ? `
                    <div class="curva-pager" id="nov-curva-pager">
                        <button type="button" class="curva-pager-btn" id="nov-pager-prev" aria-label="Anterior">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                        </button>
                        <div class="curva-pager-center">
                            <span class="curva-pager-label" id="nov-pager-label"></span>
                            <div class="curva-pager-meta" id="nov-pager-meta"></div>
                            <div class="curva-pager-dots" id="nov-pager-dots"></div>
                        </div>
                        <button type="button" class="curva-pager-btn" id="nov-pager-next" aria-label="Siguiente">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                        </button>
                    </div>
                    ` : ''}
                    ${snapshots.length > 0 ? `
                        <div class="cal-curva-table-wrap" id="nov-curva-tabla-wrap">
                            ${snapshots[0]?.tablaHtml ?? ''}
                        </div>
                    ` : `
                        <div class="cal-empty-modal-state">
                            <p class="cal-empty-desc">No se encontraron datos de curva para esta OP.</p>
                        </div>
                    `}
                </div>
                <div class="f-sheet-footer">
                    <button type="button" class="f-btn-primary" id="nov-curva-btn-close" style="flex:1;">Cerrar</button>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);
        requestAnimationFrame(() => backdrop.classList.add('visible'));

        const cerrar = () => { backdrop.classList.remove('visible'); setTimeout(() => { backdrop.remove(); _untrack(); }, 260); };
        backdrop.addEventListener('click', e => { if (e.target === backdrop) cerrar(); });
        backdrop.querySelector('.f-sheet-pill')?.addEventListener('click', cerrar);
        backdrop.querySelector('#nov-curva-btn-close')?.addEventListener('click', cerrar);
        document.addEventListener('keydown', function onEsc(e) {
            if (e.key === 'Escape') { cerrar(); document.removeEventListener('keydown', onEsc); }
        });

        // ── Pager ──────────────────────────────────────────────────────
        if (hasPager) {
            let idx = 0;
            const wrap     = backdrop.querySelector('#nov-curva-tabla-wrap');
            const totalLbl = backdrop.querySelector('#nov-curva-total-lbl');
            const labelEl  = backdrop.querySelector('#nov-pager-label');
            const metaEl   = backdrop.querySelector('#nov-pager-meta');
            const dotsEl   = backdrop.querySelector('#nov-pager-dots');
            const btnPrev  = backdrop.querySelector('#nov-pager-prev');
            const btnNext  = backdrop.querySelector('#nov-pager-next');

            const renderDots = () => {
                dotsEl.innerHTML = snapshots.map((_, i) =>
                    `<span class="curva-pager-dot${i === idx ? ' active' : ''}"></span>`
                ).join('');
            };

            const render = () => {
                const snap = snapshots[idx];
                wrap.innerHTML = snap.tablaHtml;
                if (totalLbl) totalLbl.textContent = snap.total.toLocaleString();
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

    unmount() {
        document.querySelectorAll('#nov-sec-modal-datos, #nov-curva-modal-backdrop, #nov-modal-config-dialog').forEach(el => el.remove());
        if (this.dropzone?.clear) {
            try { this.dropzone.clear(); } catch (_) {}
        }
    }
}

