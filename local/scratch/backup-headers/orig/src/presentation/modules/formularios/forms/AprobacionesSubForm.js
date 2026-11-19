import { Toast } from '../../../components/Toast.js';
import { MediaDropzone } from '../components/MediaDropzone.js';
import { SignaturePadModal } from '../components/SignaturePadModal.js';
import { Aprobacion } from '../../../../core/domain/Aprobacion.js';
import {
    DEPARTAMENTOS_COLOMBIA,
    getCiudadesPorDepartamento,
    getBarriosPorCiudad,
    getComunasLocalidadesPorCiudad,
    ciudadTieneComunas,
    getNombreCampoComuna,
    getComunaPorBarrio
} from '../utils/ubicacionesColombia.js';

/** Catálogo de maquinaria (portado del legacy `forms/aprobacion.js`). */
const MAQUINARIA_LIST = [
    'Fileteadora F3 (Sencilla)',
    'Fileteadora F4 (Refuerzo)',
    'Fileteadora F5 (Seguridad)',
    'Maquina Plana Convencional',
    'Maquina Plana Dos Aguja (Sencilla)',
    'Maquina Collarin',
    'Maquina Encintadora',
    'Maquina Ojaladora',
    'Maquina Botonadora',
    'Maquina Presilladora',
    'Maquina De Coser 20U',
    'Maquina Resortadora',
    'Maquina Multiagujas',
    'Maquina Plana Dos Aguja',
    'Maquina Plana',
    'Pulpos',
    'Banda (Termofijado)',
    'Zancudo (Transfer)',
    'Reveladora al Vacio',
    'Maquina Bordadora',
    'Cerradora de Codo',
    'Troqueladora',
    'Maquina Remachadora',
    'Plancha Industrial',
    'Mesa de Estampado',
    'Sublimadora',
    'Termofijadora',
    'Maquina Flatseamer',
    'Maquina Plana Familiar'
];

/** Máquinas más frecuentes para acceso rápido con un toque. */
const MAQUINARIA_POPULARES = [
    'Maquina Plana',
    'Fileteadora F4 (Refuerzo)',
    'Fileteadora F5 (Seguridad)',
    'Maquina Collarin',
    'Maquina Presilladora',
    'Maquina Ojaladora',
    'Maquina Botonadora',
    'Plancha Industrial',
    'Cerradora de Codo',
    'Maquina Flatseamer'
];

/** Tipos de prenda del "Fuerte" (portado del legacy). */
const TIPOS_PRENDA = [
    'Camisetas',
    'Polos',
    'Camisas',
    'Blusas',
    'Pantalones',
    'Jeans',
    'Shorts',
    'Faldas',
    'Vestidos',
    'Chaquetas',
    'Sudaderas',
    'Chalecos',
    'Ropa Interior',
    'Ropa Deportiva',
    'Ropa de Trabajo',
    'Uniformes',
    'Bebés',
    'Niños',
    'Otros'
];

/** Días de operación seleccionables (mismo mapeo numérico del legacy). */
const DIAS_OPERACION = [
    { key: 'lun-vie', id: 'apr-dia-lv',     label: 'Lunes a Viernes', dias: [1, 2, 3, 4, 5] },
    { key: 'sabado',  id: 'apr-dia-sabado', label: 'Sábado',          dias: [6] },
    { key: 'domingo', id: 'apr-dia-domingo', label: 'Domingo',        dias: [7] }
];

const PRODUCTORAS_FALLBACK = [
    { id_productora: 1, productora: 'TEXTILES Y CREACIONES EL UNIVERSO S.A.S.', nombre_corto: 'EL UNIVERSO' },
    { id_productora: 2, productora: 'TEXTILES Y CREACIONES LOS ANGELES S.A.S.', nombre_corto: 'LOS ANGELES' },
    { id_productora: 3, productora: 'HACEMOS MODA S.A.S.', nombre_corto: 'HACEMOS MODA' },
    { id_productora: 4, productora: 'INVERSIONES URBANA S.A.S.', nombre_corto: 'URBANA' }
];

/**
 * Subformulario: Aprobaciones
 * Alta de un establecimiento (planta / taller anexo) con su información
 * básica, ubicación, maquinaria, horarios, tipos de prenda, estado, soporte
 * fotográfico y firma. Puerto del legacy `aprobacion.html` + `forms/aprobacion.js`.
 */
export class AprobacionesSubForm {
    /** Obtiene el catálogo de productoras disponible síncronamente (0ms) desde memoria, caché o fallback. */
    static _obtenerProductorasIniciales(productorasParam) {
        if (Array.isArray(productorasParam) && productorasParam.length > 0) {
            return productorasParam;
        }
        try {
            const cached1 = localStorage.getItem('cache_productoras_catalogo');
            if (cached1) {
                const parsed = JSON.parse(cached1);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
            const cached2 = localStorage.getItem('busint_productoras_cache');
            if (cached2) {
                const parsed = JSON.parse(cached2);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch (_) {}
        return PRODUCTORAS_FALLBACK;
    }

    /**
     * @param {Object} options
     * @param {HTMLElement} options.container
     * @param {Array} options.productoras
     * @param {Object} options.dataService
     * @param {Object} options.submitUseCase  SubmitAprobacionUseCase
     * @param {Object} [options.currentUser]
     * @param {Function} [options.onBack]
     * @param {Function} [options.onSuccess]
     */
    constructor({
        container,
        productoras = [],
        dataService,
        submitUseCase = null,
        currentUser = null,
        onBack = null,
        onSuccess = null,
        initialData = null,
        isEdit = false
    }) {
        this.container = container;
        this.productoras = AprobacionesSubForm._obtenerProductorasIniciales(productoras);
        this.dataService = dataService;
        this.submitUseCase = submitUseCase;
        this.currentUser = currentUser;
        this.onBack = onBack;
        this.onSuccess = onSuccess;
        this.initialData = initialData;
        this.isEdit = isEdit || !!initialData;
        this.idAprobacion = initialData?.id_aprobacion || initialData?.id || '';

        this.maquinaria = [];
        this.fuerte = [];
        this.diasSeleccionados = [];
        this.localizacion = '';
        this.firmaSvg = null;
        this.dropzone = null;
        this.gpsData = { lat: null, lng: null, accuracy: null, enabled: null };

        this._render();

        if (this.initialData) {
            this.populateData(this.initialData);
        }
    }

    /** El módulo carga el catálogo de productoras en segundo plano y actualiza la lista. */
    setProductoras(productoras) {
        if (Array.isArray(productoras) && productoras.length > 0) {
            this.productoras = productoras;
            try {
                localStorage.setItem('cache_productoras_catalogo', JSON.stringify(productoras));
            } catch (_) {}
            this._pintarProductoras();
            this._seleccionarProductoraInicial();
        }
    }

    _render() {
        this.container.innerHTML = this._html();
        this._bindEvents();
        this._initUbicacion();
        this._initMaquinaria();
        this._initFuerte();
        this._initHorarios();
        this._initGeolocalizacion();
        this._initFirma();
        this._initDropzone();
        this._autofillFecha();
        this._pintarProductoras();
    }

    /** Ensambla el formulario completo (un bloque por sección). */
    _html() {
        return [
            this._htmlHeader(),
            '<form id="form-aprobaciones" class="f-subform-body">',
            this._htmlInfoBasica(),
            this._htmlUbicacion(),
            this._htmlMaquinaria(),
            this._htmlHorarios(),
            this._htmlFuerte(),
            this._htmlEstado(),
            this._htmlFirma(),
            this._htmlFooter()
        ].join('');
    }

    _htmlHeader() {
        return `
            <div class="page-header">
                <button class="icon-btn back-btn" id="btn-back-to-hub" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Aprobaciones</h1>
                <button type="submit" class="icon-btn" id="btn-submit-aprobacion" form="form-aprobaciones" aria-label="Guardar aprobación" title="Guardar aprobación">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                        <polyline points="17 21 17 13 7 13 7 21"></polyline>
                        <polyline points="7 3 7 8 15 8"></polyline>
                    </svg>
                </button>
            </div>
            <!-- ── Banderines de sección ── -->
            <div class="cal-banner-tabs" id="apr-banner-tabs">
                <button type="button" class="cal-bnr cal-bnr-loc"   id="apr-bnr-loc"   aria-label="Localización GPS">GPS</button>
                <button type="button" class="cal-bnr cal-bnr-firma" id="apr-bnr-firma" aria-label="Firma de aprobación">Firma</button>
            </div>
        `;
    }

    /** 1. Información básica del establecimiento. */
    _htmlInfoBasica() {
        const plantaActual = this.currentUser?.planta || '';

        return `
            <div class="f-config-section">
                <div class="f-form-grid">
                    <div class="f-form-group">
                        <label class="f-label">Nit o Cédula <span class="req">*</span></label>
                        <input type="number" id="apr-nit" class="f-input" placeholder="Ingrese NIT o cédula" required />
                    </div>

                    <div class="f-form-group">
                        <label class="f-label">Nombre de Planta <span class="req">*</span></label>
                        <input type="text" id="apr-planta" class="f-input" value="${plantaActual}" placeholder="Ingrese nombre de la planta" required />
                    </div>

                    <div class="f-form-group">
                        <label class="f-label">Productora <span class="req">*</span></label>
                        <select id="apr-productora" class="f-select" required>
                            <option value="">Seleccionar...</option>
                        </select>
                    </div>

                    <div class="f-form-group">
                        <label class="f-label">Correo Electrónico</label>
                        <input type="email" id="apr-correo" class="f-input" placeholder="ejemplo@correo.com" />
                    </div>

                    <div class="f-form-group">
                        <label class="f-label">Teléfono <span class="req">*</span></label>
                        <input type="tel" id="apr-telefono" class="f-input" placeholder="3XXXXXXXXX"
                               maxlength="10" inputmode="numeric" required />
                        <span class="f-input-hint">10 dígitos, debe iniciar con 3.</span>
                    </div>

                    <div class="f-form-group">
                        <label class="f-label">Número de Operarios</label>
                        <input type="number" id="apr-operarios" class="f-input" min="0" placeholder="0" />
                    </div>

                    <div class="f-form-group">
                        <label class="f-label">Tipo de Visita</label>
                        <input type="text" id="apr-tipo-visita" class="f-input" value="${Aprobacion.TIPO_VISITA}" disabled readonly />
                    </div>
                </div>
            </div>
        `;
    }

    /** 2. Ubicación, localización GPS y tejidos. */
    _htmlUbicacion() {
        const deptosHtml = DEPARTAMENTOS_COLOMBIA
            .map(d => `<option value="${d}">${d}</option>`)
            .join('');

        return `
            <div class="f-config-section" style="margin-top: 20px;">
                <div class="f-form-grid">
                    <div class="f-form-group">
                        <label class="f-label">Departamento</label>
                        <select id="apr-departamento" class="f-select">
                            <option value="" selected>Seleccionar...</option>
                            ${deptosHtml}
                        </select>
                    </div>

                    <div class="f-form-group" id="apr-ciudad-wrap" style="display: none;">
                        <label class="f-label">Ciudad</label>
                        <select id="apr-ciudad" class="f-select">
                            <option value="" selected>Seleccionar...</option>
                        </select>
                    </div>

                    <div class="f-form-group" id="apr-comuna-wrap" style="display: none;">
                        <label class="f-label" id="apr-comuna-label">Comuna</label>
                        <select id="apr-comuna" class="f-select">
                            <option value="" selected>Seleccionar...</option>
                        </select>
                    </div>

                    <div class="f-form-group" id="apr-barrio-wrap" style="display: none;">
                        <label class="f-label">Barrio</label>
                        <input type="text" id="apr-barrio" class="f-input" list="apr-barrio-options" placeholder="Ingrese o seleccione el barrio" />
                        <datalist id="apr-barrio-options"></datalist>
                        <span class="f-input-hint">Sugerencias según la ciudad seleccionada.</span>
                    </div>

                    <!-- GPS: mini-preview (solo visible cuando hay coordenadas; el banderín abre el modal completo) -->
                    <div id="apr-gps-section" class="f-form-group" style="display: none;">
                        <label class="f-label">Localización GPS</label>
                        <div id="apr-gps-container" class="f-gps-preview-container" style="position: relative; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0; min-height: 120px; background: white;">
                            <div id="apr-gps-map" style="position: relative; height: 120px;">
                                <iframe id="apr-gps-iframe" style="width: 100%; height: 100%; border: none; pointer-events: none;"></iframe>
                                <div style="position: absolute; bottom: 8px; left: 8px; background: rgba(255,255,255,0.95); padding: 4px 8px; border-radius: 4px; font-size: 11px; color: #64748b; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
                                    <span id="apr-gps-coords"></span>
                                </div>
                            </div>
                        </div>
                    </div>
                    <!-- Campo oculto que transporta la coordenada al leerFormulario -->
                    <input type="hidden" id="apr-gps" />

                    <div class="f-form-group">
                        <label class="f-label">Dirección Completa <span class="req">*</span></label>
                        <input type="text" id="apr-direccion" class="f-input" placeholder="Ingrese dirección completa" required />
                    </div>

                    <div class="f-form-group" style="grid-column: 1 / -1; margin-top: 4px;">
                        <label class="f-label">Tipos de Tejido</label>
                        <div style="display: grid; grid-template-columns: repeat(3, 1fr); border: 1.5px solid #cbd5e1; border-radius: 12px; background: #ffffff; overflow: hidden; box-shadow: 0 1px 2px rgba(0,0,0,0.02);">
                            <label class="f-checkbox-card" for="apr-tejido-plano" style="display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px 6px; cursor: pointer; text-align: center; font-size: 0.85rem; font-weight: 600; border-right: 1px solid #e2e8f0; user-select: none; margin: 0; background: #ffffff;">
                                <input type="checkbox" id="apr-tejido-plano" value="PLANO" />
                                <span>Plano</span>
                            </label>
                            <label class="f-checkbox-card" for="apr-tejido-punto" style="display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px 6px; cursor: pointer; text-align: center; font-size: 0.85rem; font-weight: 600; border-right: 1px solid #e2e8f0; user-select: none; margin: 0; background: #ffffff;">
                                <input type="checkbox" id="apr-tejido-punto" value="PUNTO" />
                                <span>Punto</span>
                            </label>
                            <label class="f-checkbox-card" for="apr-tejido-indigo" style="display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px 6px; cursor: pointer; text-align: center; font-size: 0.85rem; font-weight: 600; user-select: none; margin: 0; background: #ffffff;">
                                <input type="checkbox" id="apr-tejido-indigo" value="INDIGO" />
                                <span>Índigo</span>
                            </label>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    /** 3. Maquinaria instalada. */
    _htmlMaquinaria() {
        const maquinariaHtml = MAQUINARIA_LIST
            .map(m => `<option value="${m}">${m}</option>`)
            .join('');

        return `
            <div class="f-config-section" style="margin-top: 20px;">
                <div style="display: flex; justify-content: flex-end; margin-bottom: 6px;">
                    <span id="apr-maquinaria-total-badge" style="background: #e0e7ff; color: #3730a3; font-size: 0.72rem; font-weight: 700; padding: 3px 10px; border-radius: 999px;">0 máquinas</span>
                </div>

                <div style="margin-top: 10px;">
                    <div style="display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: flex-end;">
                        <div class="f-form-group" style="margin: 0; min-width: 0;">
                            <label class="f-label">Tipo de Maquinaria</label>
                            <select id="apr-maquinaria-tipo" class="f-select" style="height: 42px; min-height: 42px; box-sizing: border-box; margin: 0; width: 100%;">
                                <option value="" selected>Seleccionar...</option>
                                ${maquinariaHtml}
                                <option value="OTRO">Otro (especificar nombre)</option>
                            </select>
                        </div>
                        <button type="button" id="btn-apr-agregar-maquinaria" style="height: 42px; min-height: 42px; padding: 0 18px; background: #2563eb; color: #ffffff; font-weight: 600; border-radius: 8px; font-size: 0.88rem; border: none; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; box-shadow: 0 1px 2px rgba(37,99,235,0.2);" title="Agregar maquinaria">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5">
                                <line x1="12" y1="5" x2="12" y2="19"></line>
                                <line x1="5" y1="12" x2="19" y2="12"></line>
                            </svg>
                            <span>Agregar</span>
                        </button>
                    </div>

                    <div class="f-form-group" id="apr-maquinaria-custom-wrap" style="display: none; margin-top: 8px;">
                        <label class="f-label">Nombre de Maquinaria Personalizada</label>
                        <input type="text" id="apr-maquinaria-custom" class="f-input" placeholder="Ingrese nombre de la máquina" style="height: 42px; min-height: 42px; box-sizing: border-box;" />
                    </div>
                </div>

                <!-- Lista de máquinas agregadas: UNA SOLA TARJETA con un solo borde -->
                <div id="apr-maquinaria-lista" style="margin-top: 14px;"></div>
            </div>
        `;
    }

    /** 4. Horarios de operación. */
    _htmlHorarios() {
        const diasHtml = DIAS_OPERACION.map(d => `
            <label class="f-checkbox-card" for="${d.id}" style="display: flex; align-items: center; justify-content: center; gap: 6px; padding: 12px 4px; cursor: pointer; text-align: center; font-size: 0.78rem; font-weight: 600; border-right: 1px solid #e2e8f0; user-select: none; margin: 0; background: #ffffff;">
                <input type="checkbox" id="${d.id}" data-dias="${d.dias.join(',')}" />
                <span>${d.label}</span>
            </label>
        `).join('');

        return `
            <div class="f-config-section" style="margin-top: 20px;">
                <div class="f-form-group" style="margin-top: 8px;">
                    <label class="f-label">Días de Operación</label>
                    <div style="display: grid; grid-template-columns: repeat(3, 1fr); border: 1.5px solid #cbd5e1; border-radius: 12px; background: #ffffff; overflow: hidden; box-shadow: 0 1px 2px rgba(0,0,0,0.02);">
                        ${diasHtml}
                    </div>
                </div>

                <!-- Cuadrícula 2x2 perfectamente alineada -->
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 14px;">
                    <div class="f-form-group" style="margin: 0;">
                        <label class="f-label">Hora Inicio</label>
                        <input type="time" id="apr-hora-inicio" class="f-input" style="height: 42px; min-height: 42px; line-height: 42px; box-sizing: border-box; margin: 0; padding: 0 12px;" />
                    </div>
                    <div class="f-form-group" style="margin: 0;">
                        <label class="f-label">Hora Fin</label>
                        <input type="time" id="apr-hora-fin" class="f-input" style="height: 42px; min-height: 42px; line-height: 42px; box-sizing: border-box; margin: 0; padding: 0 12px;" />
                    </div>
                    <div class="f-form-group" style="margin: 0;">
                        <label class="f-label">Desayuno (min)</label>
                        <input type="number" id="apr-desayuno" class="f-input" min="0" placeholder="0" style="height: 42px; min-height: 42px; line-height: 42px; box-sizing: border-box; margin: 0; padding: 0 12px;" />
                    </div>
                    <div class="f-form-group" style="margin: 0;">
                        <label class="f-label">Almuerzo (min)</label>
                        <input type="number" id="apr-almuerzo" class="f-input" min="0" placeholder="0" style="height: 42px; min-height: 42px; line-height: 42px; box-sizing: border-box; margin: 0; padding: 0 12px;" />
                    </div>
                </div>

                <div id="apr-horario-resultado" style="margin-top: 10px;"></div>
            </div>
        `;
    }

    /** 5. Tipos de prenda (Fuerte). */
    _htmlFuerte() {
        const prendasHtml = TIPOS_PRENDA
            .map(p => `<option value="${p}">${p}</option>`)
            .join('');

        return `
            <div class="f-config-section" style="margin-top: 20px;">
                <div style="display: flex; justify-content: flex-end; margin-bottom: 6px;">
                    <span id="apr-fuerte-total-badge" style="background: #e0e7ff; color: #3730a3; font-size: 0.72rem; font-weight: 700; padding: 3px 10px; border-radius: 999px;">0 prendas</span>
                </div>

                <div style="margin-top: 10px;">
                    <div style="display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: flex-end;">
                        <div class="f-form-group" style="margin: 0; min-width: 0;">
                            <label class="f-label">Tipo de Prenda</label>
                            <select id="apr-fuerte-tipo" class="f-select" style="height: 42px; min-height: 42px; box-sizing: border-box; margin: 0; width: 100%;">
                                <option value="" selected>Seleccionar...</option>
                                ${prendasHtml}
                                <option value="OTRO">Otro (especificar nombre)</option>
                            </select>
                        </div>
                        <button type="button" id="btn-apr-agregar-fuerte" style="height: 42px; min-height: 42px; padding: 0 18px; background: #2563eb; color: #ffffff; font-weight: 600; border-radius: 8px; font-size: 0.88rem; border: none; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; box-shadow: 0 1px 2px rgba(37,99,235,0.2);" title="Agregar tipo de prenda">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5">
                                <line x1="12" y1="5" x2="12" y2="19"></line>
                                <line x1="5" y1="12" x2="19" y2="12"></line>
                            </svg>
                            <span>Agregar</span>
                        </button>
                    </div>

                    <div class="f-form-group" id="apr-fuerte-custom-wrap" style="display: none; margin-top: 8px;">
                        <label class="f-label">Nombre de Prenda Personalizada</label>
                        <input type="text" id="apr-fuerte-custom" class="f-input" placeholder="Ingrese tipo de prenda" style="height: 42px; min-height: 42px; box-sizing: border-box;" />
                    </div>
                </div>

                <!-- Lista de prendas agregadas: UNA SOLA TARJETA con un solo borde -->
                <div id="apr-fuerte-lista" style="margin-top: 14px;"></div>
            </div>
        `;
    }

    /** 6. Estado de la aprobación, comentarios y soporte fotográfico. */
    _htmlEstado() {
        return `
            <div class="f-config-section" style="margin-top: 20px;">
                <div class="f-form-grid">
                    <div class="f-form-group">
                        <label class="f-label">Estado <span class="req">*</span></label>
                        <select id="apr-estado" class="f-select" required>
                            <option value="" selected>Seleccionar...</option>
                            <option value="APROBADO">APROBADO</option>
                            <option value="RECHAZADO">RECHAZADO</option>
                        </select>
                    </div>

                    <div class="f-form-group">
                        <label class="f-label">Fecha y Hora <span class="req">*</span></label>
                        <input type="datetime-local" id="apr-fecha" class="f-input" readonly required />
                        <span class="f-input-hint">Se registra automáticamente al guardar.</span>
                    </div>

                    <div class="f-form-group">
                        <label class="f-label">Comentarios</label>
                        <textarea id="apr-comentarios" class="f-textarea" rows="3"
                                  placeholder="Ingrese comentarios sobre la aprobación o rechazo"></textarea>
                    </div>

                    <div class="f-form-group">
                        <label class="f-label">Soporte Fotográfico</label>
                        <div id="apr-soporte-container"></div>
                    </div>
                </div>
            </div>
        `;
    }

    /** 7. Firma digital — se registra desde el banderín #apr-bnr-firma. */
    _htmlFirma() {
        return `
            <!-- Preview firma: solo visible cuando hay firma capturada -->
            <div id="apr-firma-section" class="f-config-section" style="display: none; margin-top: 20px;">
                <div class="f-form-group">
                    <label class="f-label">Firma</label>
                    <div id="apr-firma-preview" style="width: 100%; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; background: #fff; padding: 4px;"></div>
                </div>
            </div>
        `;
    }

    /** 8. Cierre del formulario. */
    _htmlFooter() {
        return `
            </form>
        `;
    }

    _bindEvents() {
        this.container.querySelector('#btn-back-to-hub')?.addEventListener('click', () => {
            if (typeof this.onBack === 'function') this.onBack();
        });

        this.container.querySelector('#form-aprobaciones')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            await this._handleSubmit();
        });

        // Teléfono: solo dígitos (mismo filtro del legacy)
        this.container.querySelector('#apr-telefono')?.addEventListener('input', (e) => {
            e.target.value = e.target.value.replace(/[^0-9]/g, '');
        });

        // NIT y operarios: sin notación científica ni decimales
        ['#apr-nit', '#apr-operarios'].forEach(sel => {
            this.container.querySelector(sel)?.addEventListener('input', (e) => {
                e.target.value = e.target.value.replace(/[eE.]/g, '');
            });
        });
    }

    /** Pinta el catálogo de productoras con su NOMBRE COMPLETO (no el nombre corto). */
    _pintarProductoras() {
        const select = this.container?.querySelector('#apr-productora');
        if (!select) return;

        const valorPrevio = select.value;
        const opciones = (this.productoras || []).map(p => {
            const id = p.id_productora ?? p.id ?? p.nit ?? p.productora;
            // SIEMPRE priorizar el nombre completo de la productora (no el nombre corto)
            const nombre = String(p.productora || p.nombre || p.razon_social || p.nombre_completo || p.nombre_corto || id).toUpperCase();
            return `<option value="${id}">${nombre}</option>`;
        }).join('');

        select.innerHTML = `<option value="">Seleccionar...</option>${opciones}`;
        if (valorPrevio) {
            select.value = valorPrevio;
        }
    }

    /** Selecciona de forma robusta e inmediata la productora de los datos iniciales. */
    _seleccionarProductoraInicial() {
        const select = this.container?.querySelector('#apr-productora');
        if (!select || !this.initialData) return;

        const targetId = String(this.initialData.id_productora ?? this.initialData.idProductora ?? '').trim();
        const rawTargetName = String(this.initialData.productora ?? this.initialData.REFERENCIA ?? '').trim();
        const targetName = rawTargetName.replace(/^\d+\s*[-—–]\s*/, '').toLowerCase().trim();

        if (!targetId && !targetName) return;

        // 1. Intentar coincidir por ID directo en los options
        if (targetId) {
            for (const opt of select.options) {
                if (String(opt.value).trim() === targetId) {
                    opt.selected = true;
                    return;
                }
            }
        }

        // 2. Buscar en la lista de productoras por ID, nombre completo o nombre corto
        if (this.productoras && this.productoras.length > 0) {
            const encontrada = this.productoras.find(p => {
                const pid = String(p.id_productora ?? p.id ?? p.nit ?? p.productora).trim();
                const pNom = String(p.productora || p.nombre || p.razon_social || '').toLowerCase().trim();
                const pCorto = String(p.nombre_corto || '').toLowerCase().trim();
                return (
                    (targetId && pid === targetId) ||
                    (targetName && (
                        pNom === targetName ||
                        pCorto === targetName ||
                        (pNom && (pNom.includes(targetName) || targetName.includes(pNom))) ||
                        (pCorto && (pCorto.includes(targetName) || targetName.includes(pCorto)))
                    ))
                );
            });

            if (encontrada) {
                const idEncontrado = String(encontrada.id_productora ?? encontrada.id ?? encontrada.nit ?? encontrada.productora).trim();
                select.value = idEncontrado;
                if (select.value === idEncontrado) return;
            }
        }

        // 3. Coincidencia por texto en las opciones del select
        if (targetName) {
            for (const opt of select.options) {
                const optText = opt.textContent.toLowerCase().trim();
                if (optText === targetName || (optText && (optText.includes(targetName) || targetName.includes(optText)))) {
                    opt.selected = true;
                    return;
                }
            }
        }
    }

    /** 2. Filtros encadenados Departamento → Ciudad → Comuna / Barrio. */
    _initUbicacion() {
        const deptSel = this.container.querySelector('#apr-departamento');
        const ciudadWrap = this.container.querySelector('#apr-ciudad-wrap');
        const ciudadSel = this.container.querySelector('#apr-ciudad');
        const comunaWrap = this.container.querySelector('#apr-comuna-wrap');
        const comunaLabel = this.container.querySelector('#apr-comuna-label');
        const comunaSel = this.container.querySelector('#apr-comuna');
        const barrioWrap = this.container.querySelector('#apr-barrio-wrap');
        const barrioInput = this.container.querySelector('#apr-barrio');
        const barrioList = this.container.querySelector('#apr-barrio-options');

        if (!deptSel || !ciudadSel) return;

        deptSel.addEventListener('change', () => {
            const departamento = deptSel.value;

            ciudadSel.innerHTML = '<option value="" selected>Seleccionar...</option>';
            if (comunaSel) comunaSel.innerHTML = '<option value="" selected>Seleccionar...</option>';
            if (barrioList) barrioList.innerHTML = '';
            if (barrioInput) barrioInput.value = '';

            if (!departamento) {
                if (ciudadWrap) ciudadWrap.style.display = 'none';
                if (comunaWrap) comunaWrap.style.display = 'none';
                if (barrioWrap) barrioWrap.style.display = 'none';
                return;
            }

            getCiudadesPorDepartamento(departamento).forEach(ciudad => {
                ciudadSel.insertAdjacentHTML('beforeend', `<option value="${ciudad}">${ciudad}</option>`);
            });
            if (ciudadWrap) ciudadWrap.style.display = '';
        });

        ciudadSel.addEventListener('change', () => {
            const ciudad = ciudadSel.value;

            if (comunaSel) comunaSel.innerHTML = '<option value="" selected>Seleccionar...</option>';
            if (barrioList) barrioList.innerHTML = '';
            if (barrioInput) barrioInput.value = '';

            if (!ciudad) {
                if (comunaWrap) comunaWrap.style.display = 'none';
                if (barrioWrap) barrioWrap.style.display = 'none';
                return;
            }

            // Comuna / Localidad solo en ciudades que la manejan (Cali en el dataset)
            const tieneComunas = ciudadTieneComunas(ciudad);
            if (comunaWrap) comunaWrap.style.display = tieneComunas ? '' : 'none';
            if (tieneComunas) {
                if (comunaLabel) comunaLabel.textContent = getNombreCampoComuna(ciudad);
                getComunasLocalidadesPorCiudad(ciudad).forEach(c => {
                    comunaSel?.insertAdjacentHTML('beforeend', `<option value="${c.numero}">${c.nombre}</option>`);
                });
            }

            // Barrio con autocompletado según la ciudad
            if (barrioWrap) barrioWrap.style.display = '';
            getBarriosPorCiudad(ciudad).forEach(b => {
                barrioList?.insertAdjacentHTML('beforeend', `<option value="${b}"></option>`);
            });
        });

        // En Cali el barrio define la comuna
        barrioInput?.addEventListener('change', () => {
            const ciudad = ciudadSel.value;
            if (!ciudad || !ciudadTieneComunas(ciudad) || !comunaSel) return;
            const comuna = getComunaPorBarrio(barrioInput.value.trim());
            if (comuna) comunaSel.value = String(comuna);
        });
    }

    /** 3. Maquinaria: agregar / eliminar ítems del censo y ajustar cantidades con Stepper táctil. */
    _initMaquinaria() {
        const select = this.container.querySelector('#apr-maquinaria-tipo');
        const customWrap = this.container.querySelector('#apr-maquinaria-custom-wrap');
        const customInput = this.container.querySelector('#apr-maquinaria-custom');

        select?.addEventListener('change', () => {
            const esOtro = select.value === 'OTRO';
            if (customWrap) customWrap.style.display = esOtro ? '' : 'none';
            if (customInput && !esOtro) customInput.value = '';
            if (esOtro && customInput) customInput.focus();
        });

        const agregarTipo = (tipo, cant = 1) => {
            const t = (tipo || '').trim();
            if (!t) return;
            const existing = this.maquinaria.find(m => m.tipo.toLowerCase() === t.toLowerCase());
            if (existing) {
                existing.cantidad = (parseInt(existing.cantidad, 10) || 0) + cant;
            } else {
                this.maquinaria.push({ tipo: t, cantidad: cant });
            }
            this._renderMaquinaria();
        };

        // Botón agregar manual del dropdown o personalizado
        this.container.querySelector('#btn-apr-agregar-maquinaria')?.addEventListener('click', () => {
            const tipo = select?.value === 'OTRO' ? (customInput?.value || '').trim() : (select?.value || '').trim();

            if (!tipo) {
                Toast.warning('Debe seleccionar o ingresar un tipo de maquinaria.');
                return;
            }
            agregarTipo(tipo, 1);
            if (select) select.value = '';
            if (customInput) customInput.value = '';
            if (customWrap) customWrap.style.display = 'none';
        });

        // Delegación de eventos para Stepper (+) / (-) y Eliminar
        const lista = this.container.querySelector('#apr-maquinaria-lista');
        lista?.addEventListener('click', (e) => {
            const btnInc = e.target.closest('.apr-btn-step-inc');
            const btnDec = e.target.closest('.apr-btn-step-dec');
            const btnDel = e.target.closest('.apr-btn-del-maq');

            if (btnInc) {
                const idx = parseInt(btnInc.dataset.index, 10);
                if (!isNaN(idx) && this.maquinaria[idx]) {
                    this.maquinaria[idx].cantidad = (parseInt(this.maquinaria[idx].cantidad, 10) || 0) + 1;
                    this._renderMaquinaria();
                }
            } else if (btnDec) {
                const idx = parseInt(btnDec.dataset.index, 10);
                if (!isNaN(idx) && this.maquinaria[idx]) {
                    const actual = parseInt(this.maquinaria[idx].cantidad, 10) || 0;
                    if (actual > 1) {
                        this.maquinaria[idx].cantidad = actual - 1;
                    } else {
                        this.maquinaria.splice(idx, 1);
                    }
                    this._renderMaquinaria();
                }
            } else if (btnDel) {
                const idx = parseInt(btnDel.dataset.index, 10);
                if (!isNaN(idx)) {
                    this.maquinaria.splice(idx, 1);
                    this._renderMaquinaria();
                }
            }
        });
    }

    _renderMaquinaria() {
        const lista = this.container?.querySelector('#apr-maquinaria-lista');
        const badgeTotal = this.container?.querySelector('#apr-maquinaria-total-badge');

        const total = this.maquinaria.reduce((sum, item) => sum + (parseInt(item.cantidad, 10) || 0), 0);
        if (badgeTotal) {
            badgeTotal.textContent = `${total} ${total === 1 ? 'máquina' : 'máquinas'}`;
        }

        if (!lista) return;

        if (!this.maquinaria || this.maquinaria.length === 0) {
            lista.innerHTML = `
                <div style="border: 1.5px solid #cbd5e1; border-radius: 12px; background: #ffffff; padding: 16px; text-align: center; color: #94a3b8; font-size: 0.82rem; box-shadow: 0 1px 2px rgba(0,0,0,0.02);">
                    Sin maquinaria registrada aún. Seleccione una arriba y pulse "Agregar".
                </div>
            `;
            return;
        }

        const rowsHtml = this.maquinaria.map((item, idx) => `
            <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; ${idx < this.maquinaria.length - 1 ? 'border-bottom: 1px solid #e2e8f0;' : ''} background: #ffffff;">
                <div style="flex: 1; min-width: 0; padding-right: 10px;">
                    <div style="font-size: 0.88rem; font-weight: 600; color: #1e293b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                        ${item.tipo}
                    </div>
                </div>

                <div style="display: flex; align-items: center; gap: 8px;">
                    <!-- Stepper táctil: [-] Qty [+] -->
                    <div style="display: flex; align-items: center; gap: 2px; background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 8px; padding: 2px;">
                        <button type="button" class="apr-btn-step-dec" data-index="${idx}" style="width: 28px; height: 28px; border: none; background: #ffffff; border-radius: 6px; font-weight: 700; font-size: 1rem; color: #475569; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 2px rgba(0,0,0,0.04);" title="Disminuir">-</button>
                        <span style="min-width: 30px; text-align: center; font-size: 0.88rem; font-weight: 700; color: #0f172a;">${item.cantidad}</span>
                        <button type="button" class="apr-btn-step-inc" data-index="${idx}" style="width: 28px; height: 28px; border: none; background: #ffffff; border-radius: 6px; font-weight: 700; font-size: 1rem; color: #2563eb; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 2px rgba(0,0,0,0.04);" title="Aumentar">+</button>
                    </div>

                    <!-- Botón eliminar -->
                    <button type="button" class="apr-btn-del-maq" data-index="${idx}" style="background: #fee2e2; border: none; width: 30px; height: 30px; color: #ef4444; cursor: pointer; border-radius: 6px; display: flex; align-items: center; justify-content: center;" title="Eliminar máquina">
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2">
                            <line x1="18" y1="6" x2="6" y2="18"></line>
                            <line x1="6" y1="6" x2="18" y2="18"></line>
                        </svg>
                    </button>
                </div>
            </div>
        `).join('');

        lista.innerHTML = `
            <div style="border: 1.5px solid #cbd5e1; border-radius: 12px; background: #ffffff; overflow: hidden; box-shadow: 0 1px 2px rgba(0,0,0,0.02);">
                ${rowsHtml}
            </div>
        `;
    }

    /** 5. Fuerte: tipos de prenda que confecciona el establecimiento. */
    _initFuerte() {
        const select = this.container.querySelector('#apr-fuerte-tipo');
        const customWrap = this.container.querySelector('#apr-fuerte-custom-wrap');
        const customInput = this.container.querySelector('#apr-fuerte-custom');

        select?.addEventListener('change', () => {
            const esOtro = select.value === 'OTRO' || select.value === 'Otros';
            if (customWrap) customWrap.style.display = esOtro ? '' : 'none';
            if (customInput && !esOtro) customInput.value = '';
            if (esOtro && customInput) customInput.focus();
        });

        this.container.querySelector('#btn-apr-agregar-fuerte')?.addEventListener('click', () => {
            const esOtro = select?.value === 'OTRO' || select?.value === 'Otros';
            const tipo = esOtro ? (customInput?.value || '').trim() : (select?.value || '').trim();

            if (!tipo) {
                Toast.warning('Debe seleccionar o ingresar un tipo de prenda.');
                return;
            }
            if (this.fuerte.some(f => f.toLowerCase() === tipo.toLowerCase())) {
                Toast.info('Este tipo de prenda ya está agregado.');
                return;
            }

            this.fuerte.push(tipo);
            this._renderFuerte();
            if (select) select.value = '';
            if (customInput) customInput.value = '';
            if (customWrap) customWrap.style.display = 'none';
        });

        const lista = this.container.querySelector('#apr-fuerte-lista');
        lista?.addEventListener('click', (e) => {
            const btn = e.target.closest('.apr-btn-del-fuerte');
            if (!btn) return;
            const idx = parseInt(btn.dataset.index, 10);
            if (isNaN(idx)) return;
            this.fuerte.splice(idx, 1);
            this._renderFuerte();
        });
    }

    _renderFuerte() {
        const lista = this.container?.querySelector('#apr-fuerte-lista');
        const badgeTotal = this.container?.querySelector('#apr-fuerte-total-badge');

        const total = this.fuerte?.length || 0;
        if (badgeTotal) {
            badgeTotal.textContent = `${total} ${total === 1 ? 'prenda' : 'prendas'}`;
        }

        if (!lista) return;

        if (!this.fuerte || this.fuerte.length === 0) {
            lista.innerHTML = `
                <div style="border: 1.5px solid #cbd5e1; border-radius: 12px; background: #ffffff; padding: 16px; text-align: center; color: #94a3b8; font-size: 0.82rem; box-shadow: 0 1px 2px rgba(0,0,0,0.02);">
                    Sin tipos de prenda registrados aún. Seleccione uno arriba y pulse "Agregar".
                </div>
            `;
            return;
        }

        const rowsHtml = this.fuerte.map((tipo, idx) => `
            <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; ${idx < this.fuerte.length - 1 ? 'border-bottom: 1px solid #e2e8f0;' : ''} background: #ffffff;">
                <div style="flex: 1; min-width: 0; padding-right: 10px;">
                    <div style="font-size: 0.88rem; font-weight: 600; color: #1e293b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                        ${tipo}
                    </div>
                </div>

                <!-- Botón eliminar -->
                <button type="button" class="apr-btn-del-fuerte" data-index="${idx}" style="background: #fee2e2; border: none; width: 30px; height: 30px; color: #ef4444; cursor: pointer; border-radius: 6px; display: flex; align-items: center; justify-content: center;" title="Eliminar tipo de prenda">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2">
                        <line x1="18" y1="6" x2="6" y2="18"></line>
                        <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                </button>
            </div>
        `).join('');

        lista.innerHTML = `
            <div style="border: 1.5px solid #cbd5e1; border-radius: 12px; background: #ffffff; overflow: hidden; box-shadow: 0 1px 2px rgba(0,0,0,0.02);">
                ${rowsHtml}
            </div>
        `;
    }

    /** 4. Horarios: días de operación y cálculo automático de minutos netos en tiempo real. */
    _initHorarios() {
        const autoCalcular = () => {
            this._syncDias();
            this._renderHorarioResultado();
        };

        // Listeners en días de operación
        DIAS_OPERACION.forEach(dia => {
            this.container.querySelector(`#${dia.id}`)?.addEventListener('change', autoCalcular);
        });

        // Listeners en horas y descansos
        ['#apr-hora-inicio', '#apr-hora-fin', '#apr-desayuno', '#apr-almuerzo'].forEach(sel => {
            const el = this.container.querySelector(sel);
            el?.addEventListener('input', autoCalcular);
            el?.addEventListener('change', autoCalcular);
        });
    }

    /** Recalcula el arreglo de días seleccionados a partir de los checkboxes. */
    _syncDias() {
        const dias = [];
        DIAS_OPERACION.forEach(op => {
            const chk = this.container?.querySelector(`#${op.id}`);
            if (chk?.checked) dias.push(...op.dias);
        });
        this.diasSeleccionados = [...new Set(dias)].sort((a, b) => a - b);
    }

    /** Lee los campos del bloque de horarios. */
    _leerHorario() {
        this._syncDias();
        return {
            inicio: this.container.querySelector('#apr-hora-inicio')?.value || '',
            fin: this.container.querySelector('#apr-hora-fin')?.value || '',
            dias: [...this.diasSeleccionados],
            desayuno: parseInt(this.container.querySelector('#apr-desayuno')?.value, 10) || 0,
            almuerzo: parseInt(this.container.querySelector('#apr-almuerzo')?.value, 10) || 0
        };
    }

    /** Muestra el resumen del horario calculado automáticamente en tiempo real. */
    _renderHorarioResultado() {
        const cont = this.container?.querySelector('#apr-horario-resultado');
        if (!cont) return;

        const horario = this._leerHorario();
        if (!horario.dias || horario.dias.length === 0 || !horario.inicio || !horario.fin) {
            cont.innerHTML = '';
            return;
        }

        const calc = Aprobacion.calcularMinutos(horario);
        if (!calc.valido) {
            cont.innerHTML = `<div style="font-size: 0.75rem; color: #f43f5e; padding: 6px 10px; background: #fff1f2; border-radius: 8px; margin-top: 6px;">${calc.error || 'Horario inválido'}</div>`;
            return;
        }

        const diasNombres = horario.dias
            .map(d => Aprobacion.DIAS_SEMANA[d])
            .filter(Boolean)
            .join(', ');

        cont.innerHTML = `
            <div class="f-details-grid" style="background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 14px; margin-top: 8px; padding: 12px 14px;">
                <div class="f-detail-item full">
                    <span class="lbl">Días seleccionados</span>
                    <span class="val" style="color: #3b82f6; font-weight: 700;">${diasNombres}</span>
                </div>
                <div class="f-detail-item">
                    <span class="lbl">Jornada</span>
                    <span class="val">${horario.inicio} – ${horario.fin}</span>
                </div>
                <div class="f-detail-item">
                    <span class="lbl">Duración</span>
                    <span class="val">${calc.duracionMin} min</span>
                </div>
                <div class="f-detail-item">
                    <span class="lbl">Desayuno / Almuerzo</span>
                    <span class="val">${horario.desayuno} / ${horario.almuerzo} min</span>
                </div>
                <div class="f-detail-item">
                    <span class="lbl">Neto diario</span>
                    <span class="val" style="color: #059669; font-weight: 700;">${calc.minutosDia} min (${(calc.minutosDia / 60).toFixed(1)} h)</span>
                </div>
                <div class="f-detail-item">
                    <span class="lbl">Neto semanal</span>
                    <span class="val" style="color: #059669; font-weight: 700;">${calc.minutosSemanales} min (${(calc.minutosSemanales / 60).toFixed(1)} h)</span>
                </div>
            </div>
        `;
    }

    /** Localización GPS: captura automática al cargar + botón de refresco. */
    _initGeolocalizacion() {
        // GPS se captura solo cuando el usuario abre el modal del banderín
        const bannerBtn = this.container.querySelector('#apr-bnr-loc');
        if (!bannerBtn) return;
        bannerBtn.addEventListener('click', () => this._openLocModal());
    }

    _initGPS() {
        if (!navigator.geolocation) {
            this.gpsData = { lat: null, lng: null, enabled: false };
            this._pintarEstadoGPS();
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                this.gpsData = {
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    accuracy: pos.coords.accuracy,
                    enabled: true
                };
                this.localizacion = `${this.gpsData.lat.toFixed(6)},${this.gpsData.lng.toFixed(6)}`;
                const hidden = this.container?.querySelector('#apr-gps');
                if (hidden) hidden.value = this.localizacion;
                this._pintarEstadoGPS();
                this._updateLocModalUI();
            },
            (err) => {
                this.gpsData = { lat: null, lng: null, enabled: false };
                this._pintarEstadoGPS();
                this._updateLocModalUI();
            },
            { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
        );
    }

    _pintarEstadoGPS() {
        const hasCoords = this.gpsData.lat != null && this.gpsData.lng != null;
        const section = this.container.querySelector('#apr-gps-section');
        const iframe = this.container.querySelector('#apr-gps-iframe');
        const coords = this.container.querySelector('#apr-gps-coords');
        const bannerBtn = this.container.querySelector('#apr-bnr-loc');

        if (section) section.style.display = hasCoords ? '' : 'none';

        if (hasCoords && iframe && coords) {
            iframe.src = `https://maps.google.com/maps?q=${this.gpsData.lat},${this.gpsData.lng}&z=17&output=embed`;
            coords.textContent = `${this.gpsData.lat.toFixed(4)}, ${this.gpsData.lng.toFixed(4)}`;
        }

        if (bannerBtn) {
            bannerBtn.classList.toggle('active', hasCoords);
        }
    }

    _updateLocModalUI() {
        const modal = document.getElementById('apr-sec-modal-loc');
        if (!modal) return;

        const gps = this.gpsData;
        const hasCoords = gps.lat != null && gps.lng != null;

        const subtitle = modal.querySelector('.f-sheet-subtitle');
        if (subtitle) {
            subtitle.textContent = hasCoords
                ? `${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)}`
                : (gps.enabled === false ? 'Función inactiva' : 'Obteniendo GPS...');
        }

        const latVal = modal.querySelector('#apr-loc-modal-lat');
        const lngVal = modal.querySelector('#apr-loc-modal-lng');
        const mapWrap = modal.querySelector('.f-map-wrap');

        if (gps.enabled === false) {
            const body = modal.querySelector('.f-sheet-body');
            if (body) body.innerHTML = `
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
                    <p class="cal-empty-desc">La captura de coordenadas GPS requiere permisos de ubicación o no está soportada por el dispositivo.</p>
                </div>
            `;
            return;
        }

        if (hasCoords && latVal && lngVal && mapWrap) {
            latVal.textContent = gps.lat.toFixed(6);
            lngVal.textContent = gps.lng.toFixed(6);
            mapWrap.innerHTML = `<iframe class="f-map-iframe" src="https://maps.google.com/maps?q=${gps.lat},${gps.lng}&z=17&output=embed" allowfullscreen loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`;
        }
    }

    /** Fecha y hora actual en horario America/Bogota (formato datetime-local). */
    _autofillFecha() {
        const input = this.container.querySelector('#apr-fecha');
        if (!input) return;
        input.value = AprobacionesSubForm._fechaLocalBogota();
    }

    static _fechaLocalBogota() {
        const partes = new Intl.DateTimeFormat('es-CO', {
            timeZone: 'America/Bogota',
            year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', hour12: false
        }).formatToParts(new Date());

        const get = tipo => partes.find(p => p.type === tipo)?.value || '00';
        return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
    }

    // ─── Helpers de banderines ────────────────────────────────────────────────

    /** Activa el banderín mientras el modal está abierto y lo desactiva al cerrarse. */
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

    /** Abre el modal de Datos de la Planta (banderín Datos). */
    _openDatosModal() {
        const id = 'apr-sec-modal-datos';
        document.getElementById(id)?.remove();
        const _untrack = this._trackBanderinModal('apr-bnr-datos', id);

        const nit    = this.container.querySelector('#apr-nit')?.value || '—';
        const planta = this.container.querySelector('#apr-planta')?.value || '—';
        const prod   = this.container.querySelector('#apr-productora')?.selectedOptions[0]?.text || '—';
        const tel    = this.container.querySelector('#apr-telefono')?.value || '—';
        const dir    = this.container.querySelector('#apr-direccion')?.value || '—';
        const dept   = this.container.querySelector('#apr-departamento')?.value || '—';
        const ciudad = this.container.querySelector('#apr-ciudad')?.value || '—';
        const auditorName = this.currentUser?.displayName || this.currentUser?.nombre || this.currentUser?.email || '—';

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
                                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                                <polyline points="9 22 9 12 15 12 15 22"/>
                            </svg>
                        </div>
                        <div>
                            <h3 class="f-sheet-title">Datos de la Planta</h3>
                            <p class="f-sheet-subtitle">${planta !== '—' ? planta.toUpperCase() : 'Sin datos aún'}</p>
                        </div>
                    </div>
                </div>
                <div class="f-sheet-body">
                    <div class="cal-lote-chips-grid">
                        <div class="cal-lote-chip">
                            <span class="cal-chip-lbl">NIT / CÉDULA</span>
                            <span class="cal-chip-val">${nit}</span>
                        </div>
                        <div class="cal-lote-chip">
                            <span class="cal-chip-lbl">TELÉFONO</span>
                            <span class="cal-chip-val">${tel}</span>
                        </div>
                        <div class="cal-lote-chip">
                            <span class="cal-chip-lbl">DEPARTAMENTO</span>
                            <span class="cal-chip-val">${dept.toUpperCase()}</span>
                        </div>
                        <div class="cal-lote-chip">
                            <span class="cal-chip-lbl">CIUDAD</span>
                            <span class="cal-chip-val">${ciudad.toUpperCase()}</span>
                        </div>
                        <div class="cal-lote-chip cal-lote-chip--full">
                            <span class="cal-chip-lbl">PRODUCTORA</span>
                            <span class="cal-chip-val">${prod.toUpperCase()}</span>
                        </div>
                        <div class="cal-lote-chip cal-lote-chip--full">
                            <span class="cal-chip-lbl">DIRECCIÓN</span>
                            <span class="cal-chip-val">${dir.toUpperCase()}</span>
                        </div>
                        <div class="cal-lote-chip cal-lote-chip--full">
                            <span class="cal-chip-lbl">AUDITOR</span>
                            <span class="cal-chip-val">${auditorName.toUpperCase()}</span>
                        </div>
                    </div>
                </div>
                <div class="f-sheet-footer">
                    <button type="button" class="f-btn-primary" id="apr-datos-modal-close">Cerrar</button>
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
        backdrop.querySelector('#apr-datos-modal-close')?.addEventListener('click', close);
    }

    /** Abre el modal de GPS (banderín GPS). */
    _openLocModal() {
        const id = 'apr-sec-modal-loc';
        document.getElementById(id)?.remove();
        const _untrack = this._trackBanderinModal('apr-bnr-loc', id);

        // Solicitar GPS la primera vez que el usuario abre el modal
        if (this.gpsData.enabled === null) {
            this._initGPS();
        }

        const gps = this.gpsData;
        const hasCoords = gps.lat != null && gps.lng != null;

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
                                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                                <circle cx="12" cy="10" r="3"/>
                            </svg>
                        </div>
                        <div>
                            <h3 class="f-sheet-title">Localización GPS</h3>
                            <p class="f-sheet-subtitle">${hasCoords ? `${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)}` : (gps.enabled === false ? 'Función inactiva' : 'Obteniendo GPS...')}</p>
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
                        <p class="cal-empty-desc">La captura de coordenadas GPS requiere permisos de ubicación o no está soportada por el dispositivo.</p>
                    </div>
                    ` : `
                    <div class="f-gps-modal-coords" style="display: flex; gap: 12px; margin-bottom: 12px; padding: 0 4px;">
                        <div class="cal-lote-chip" style="flex:1;">
                            <span class="cal-chip-lbl">LATITUD</span>
                            <span class="cal-chip-val" id="apr-loc-modal-lat">${hasCoords ? gps.lat.toFixed(6) : '—'}</span>
                        </div>
                        <div class="cal-lote-chip" style="flex:1;">
                            <span class="cal-chip-lbl">LONGITUD</span>
                            <span class="cal-chip-val" id="apr-loc-modal-lng">${hasCoords ? gps.lng.toFixed(6) : '—'}</span>
                        </div>
                    </div>
                    <div class="f-map-wrap" style="height: 220px; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0;">
                        ${hasCoords
                            ? `<iframe class="f-map-iframe" src="https://maps.google.com/maps?q=${gps.lat},${gps.lng}&z=17&output=embed" allowfullscreen loading="lazy" referrerpolicy="no-referrer-when-downgrade" style="width:100%;height:100%;border:none;"></iframe>`
                            : `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#94a3b8;font-size:13px;gap:8px;"><span class="f-spinner"></span><span>Obteniendo señal GPS...</span></div>`
                        }
                    </div>
                    `}
                </div>
                <div class="f-sheet-footer" style="display:flex;gap:8px;">
                    <button type="button" class="f-btn-secondary" id="apr-loc-modal-refresh" style="flex:0 0 auto;">
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2">
                            <polyline points="23 4 23 10 17 10"/>
                            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
                        </svg>
                    </button>
                    <button type="button" class="f-btn-primary" id="apr-loc-modal-close" style="flex:1;">Cerrar</button>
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
        backdrop.querySelector('#apr-loc-modal-close')?.addEventListener('click', close);
        backdrop.querySelector('#apr-loc-modal-refresh')?.addEventListener('click', () => {
            this._initGPS();
            Toast.info('Actualizando señal GPS...');
        });
    }

    /** 7. Firma digital con el modal compartido, activada desde el banderín. */
    _initFirma() {
        const bannerBtn = this.container.querySelector('#apr-bnr-firma');
        if (!bannerBtn) return;
        bannerBtn.addEventListener('click', () => this._openFirmaModal());
    }

    _pintarEstadoFirma() {
        const activa = !!this.firmaSvg;
        const section = this.container.querySelector('#apr-firma-section');
        const preview = this.container.querySelector('#apr-firma-preview');
        const bannerBtn = this.container.querySelector('#apr-bnr-firma');

        if (section) section.style.display = activa ? '' : 'none';
        if (preview) {
            preview.innerHTML = activa ? this.firmaSvg : '';
            preview.style.display = activa ? '' : 'none';
        }
        if (bannerBtn) bannerBtn.classList.toggle('active', activa);
    }

    _openFirmaModal() {
        const id = 'apr-sec-modal-firma';
        document.getElementById(id)?.remove();
        const _untrack = this._trackBanderinModal('apr-bnr-firma', id);

        if (this.firmaSvg) {
            this.firmaSvg = null;
            this._pintarEstadoFirma();
        }

        SignaturePadModal.open({
            title: 'Firma de Aprobación',
            subtitle: 'Firma de conformidad con los datos registrados',
            format: 'svg',
            onSave: (svg) => {
                this.firmaSvg = svg;
                this._pintarEstadoFirma();
                Toast.success('Firma capturada correctamente.');
            }
        });
    }

    /** 6. Evidencias fotográficas (compresión en el cliente vía MediaDropzone). */
    _initDropzone() {
        const cont = this.container.querySelector('#apr-soporte-container');
        if (!cont) return;
        this.dropzone = new MediaDropzone({ container: cont, maxFiles: 6 });
    }

    /** Resuelve { id, nombre } de la productora seleccionada con su NOMBRE COMPLETO. */
    _resolverProductora(idSeleccionado) {
        const id = String(idSeleccionado || this.initialData?.id_productora || this.initialData?.idProductora || '').trim();
        if (!id) return { id: '', nombre: '' };

        const encontrada = (this.productoras || []).find(p => {
            const pid = String(p.id_productora ?? p.id ?? p.nit ?? p.productora);
            return pid === id;
        });

        // SIEMPRE priorizar el nombre completo (productora / nombre / razon_social / nombre_completo)
        const nombre = String(
            encontrada?.productora || encontrada?.nombre || encontrada?.razon_social || encontrada?.nombre_completo || encontrada?.nombre_corto || this.initialData?.productora || this.initialData?.REFERENCIA || ''
        ).trim();

        return { id, nombre: nombre || id };
    }

    /** Recoge todos los campos del formulario en un objeto plano. */
    _leerFormulario() {
        const valor = sel => this.container.querySelector(sel)?.value ?? '';
        const tejidos = [
            { sel: '#apr-tejido-plano', valor: 'PLANO' },
            { sel: '#apr-tejido-punto', valor: 'PUNTO' },
            { sel: '#apr-tejido-indigo', valor: 'INDIGO' }
        ].filter(t => this.container.querySelector(t.sel)?.checked).map(t => t.valor);

        const productora = this._resolverProductora(valor('#apr-productora'));
        const auditor = String(
            this.currentUser?.displayName || this.currentUser?.nombre || this.currentUser?.email || this.initialData?.auditor || this.initialData?.AUDITOR || ''
        ).trim();

        return {
            // Tabla `aprobaciones`: id_aprobacion (APR{YYYYMMDD}-{N}) lo genera la EF
            ccNit: valor('#apr-nit') || this.initialData?.cc_nit || this.initialData?.ccNit,
            nombrePlanta: valor('#apr-planta') || this.initialData?.nombre_planta || this.initialData?.PLANTA,
            tipoVisita: Aprobacion.TIPO_VISITA,
            correoPlanta: valor('#apr-correo') || this.initialData?.correo_planta,
            correoAuditor: this.currentUser?.email || this.currentUser?.correo || this.initialData?.correo_auditor || '',
            telefono: valor('#apr-telefono') || this.initialData?.telefono,
            idProductora: productora.id || this.initialData?.id_productora,
            productora: productora.nombre || this.initialData?.productora,
            auditor,
            operarios: valor('#apr-operarios') || this.initialData?.operarios,
            maquinaria: [...this.maquinaria],
            fuerte: [...this.fuerte],
            tejido: tejidos,
            horarios: this._leerHorario(),
            direccion: valor('#apr-direccion') || this.initialData?.direccion,
            departamento: valor('#apr-departamento') || this.initialData?.departamento,
            ciudad: valor('#apr-ciudad') || this.initialData?.ciudad,
            comuna: valor('#apr-comuna') || this.initialData?.comuna,
            barrio: valor('#apr-barrio') || this.initialData?.barrio,
            // Solo se usa la coordenada capturada (el input es readonly y puede
            // mostrar un mensaje de error de GPS, que NO debe viajar como dato).
            localizacion: this.localizacion || this.initialData?.localizacion || valor('#apr-gps') || '',
            estado: valor('#apr-estado') || this.initialData?.estado || 'APROBADO',
            fechaHora: valor('#apr-fecha') || this.initialData?.fecha_hora || this.initialData?.FECHA,
            comentarios: valor('#apr-comentarios') || this.initialData?.comentarios || '',
            firmaSvg: this.firmaSvg || this.initialData?.firma_svg || this.initialData?.FIRMA_SVG || '',
            fotos: this.dropzone ? this.dropzone.getFiles() : []
        };
    }

    /**
     * Puebla los campos del formulario con datos existentes para edición.
     * @param {Object} data Fila de la tabla `aprobaciones` o payload de Aprobación
     */
    populateData(data) {
        if (!data) return;
        this.initialData = data;
        this.idAprobacion = data.id_aprobacion || data.ID || data.id || this.idAprobacion;

        const val = (sel, v) => {
            const el = this.container.querySelector(sel);
            if (el && v !== undefined && v !== null) el.value = v;
        };

        // 1. Información Básica
        val('#apr-nit', data.ccNit ?? data.cc_nit ?? data.id_planta_anexo ?? data.nit ?? '');
        val('#apr-planta', data.nombrePlanta ?? data.nombre_planta ?? data.planta ?? '');
        val('#apr-correo', data.correoPlanta ?? data.correo_planta ?? data.correo ?? '');
        val('#apr-telefono', data.telefono ?? '');
        val('#apr-operarios', data.operarios ?? '');

        // Productora: selección inmediata y robusta
        this._seleccionarProductoraInicial();

        // 2. Ubicación
        const dept = data.departamento ?? '';
        const deptSel = this.container.querySelector('#apr-departamento');
        if (deptSel && dept) {
            deptSel.value = dept;
            deptSel.dispatchEvent(new Event('change'));
        }

        const ciudad = data.ciudad ?? '';
        const ciudadSel = this.container.querySelector('#apr-ciudad');
        if (ciudadSel && ciudad) {
            ciudadSel.value = ciudad;
            ciudadSel.dispatchEvent(new Event('change'));
        }

        const comuna = data.comuna ?? '';
        const comunaSel = this.container.querySelector('#apr-comuna');
        if (comunaSel && comuna) {
            comunaSel.value = String(comuna);
        }

        const barrio = data.barrio ?? '';
        const barrioInput = this.container.querySelector('#apr-barrio');
        if (barrioInput && barrio) {
            barrioInput.value = barrio;
        }

        val('#apr-direccion', data.direccion ?? '');

        if (data.localizacion) {
            this.localizacion = String(data.localizacion);
            const hidden = this.container?.querySelector('#apr-gps');
            if (hidden) hidden.value = this.localizacion;
            const parts = this.localizacion.split(',');
            if (parts.length === 2) {
                const lat = parseFloat(parts[0]);
                const lng = parseFloat(parts[1]);
                if (!isNaN(lat) && !isNaN(lng)) {
                    this.gpsData = { lat, lng, accuracy: null, enabled: true };
                    this._pintarEstadoGPS();
                }
            }
        }

        // 3. Tejidos
        let tejidos = data.tejido;
        if (typeof tejidos === 'string') {
            try {
                if (tejidos.startsWith('[')) tejidos = JSON.parse(tejidos);
                else tejidos = tejidos.split(',').map(s => s.trim());
            } catch (_) {
                tejidos = tejidos.split(',').map(s => s.trim());
            }
        }
        if (Array.isArray(tejidos)) {
            const upper = tejidos.map(t => String(t).toUpperCase().trim());
            const p = this.container.querySelector('#apr-tejido-plano');
            const pu = this.container.querySelector('#apr-tejido-punto');
            const ind = this.container.querySelector('#apr-tejido-indigo');
            if (p) p.checked = upper.includes('PLANO');
            if (pu) pu.checked = upper.includes('PUNTO');
            if (ind) ind.checked = upper.includes('INDIGO');
        }

        // 4. Maquinaria
        let maqs = data.maquinaria;
        if (typeof maqs === 'string') {
            try {
                maqs = JSON.parse(maqs);
            } catch (_) {
                maqs = [];
            }
        }
        if (maqs && Array.isArray(maqs.items)) {
            this.maquinaria = [...maqs.items];
        } else if (Array.isArray(maqs)) {
            this.maquinaria = [...maqs];
        } else {
            this.maquinaria = [];
        }
        this._renderMaquinaria();

        // 5. Tipos de Prenda (Fuerte)
        let f = data.fuerte;
        if (typeof f === 'string') {
            try {
                if (f.startsWith('[')) f = JSON.parse(f);
                else f = f.split(',').map(s => s.trim());
            } catch (_) {
                f = f.split(',').map(s => s.trim());
            }
        }
        if (Array.isArray(f)) {
            this.fuerte = [...f.filter(Boolean)];
        } else {
            this.fuerte = [];
        }
        this._renderFuerte();

        // 6. Horarios
        let hor = data.horarios;
        if (typeof hor === 'string') {
            try {
                hor = JSON.parse(hor);
            } catch (_) {
                hor = null;
            }
        }
        if (hor && typeof hor === 'object') {
            val('#apr-hora-inicio', hor.inicio ?? '');
            val('#apr-hora-fin', hor.fin ?? '');
            val('#apr-desayuno', hor.desayuno ?? 0);
            val('#apr-almuerzo', hor.almuerzo ?? 0);

            const diasNums = Array.isArray(hor.dias_numeros)
                ? hor.dias_numeros.map(Number)
                : (Array.isArray(hor.dias) ? hor.dias.map(Number) : []);

            DIAS_OPERACION.forEach(op => {
                const chk = this.container.querySelector(`#${op.id}`);
                if (chk) {
                    chk.checked = op.dias.some(d => diasNums.includes(d));
                }
            });
            this._syncDias();
            if (hor.inicio && hor.fin) {
                this._renderHorarioResultado();
            }
        }

        // 7. Estado, Fecha y Comentarios
        const est = (data.estado || '').toUpperCase();
        val('#apr-estado', est || 'APROBADO');

        const rawDate = data.fechaHora || data.fecha_hora;
        if (rawDate) {
            try {
                const d = new Date(rawDate);
                if (!isNaN(d.getTime())) {
                    const pad = n => String(n).padStart(2, '0');
                    val('#apr-fecha', `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
                } else {
                    val('#apr-fecha', rawDate);
                }
            } catch (_) {
                val('#apr-fecha', rawDate);
            }
        }

        val('#apr-comentarios', data.comentarios ?? '');

        // 8. Firma
        const firma = data.firma_svg || data.firmaSvg;
        if (firma) {
            this.firmaSvg = firma;
            this._pintarEstadoFirma();
        }

        // 9. Soporte / Evidencias
        if (this.dropzone && (data.soporte || data.fotos)) {
            if (data.soporte) {
                this.dropzone.loadExisting(data.soporte);
            } else if (Array.isArray(data.fotos)) {
                this.dropzone.loadExisting(data.fotos.map(x => x.url || x.base64 || x));
            }
        }
    }

    async _handleSubmit() {
        const btn = this.container.querySelector('#btn-submit-aprobacion');
        if (btn) {
            btn.disabled = true;
            btn.classList.add('is-loading');
        }

        try {
            if (!this.isEdit) {
                // Se refresca la marca de tiempo solo al crear nuevo
                this._autofillFecha();
            }

            const data = this._leerFormulario();
            const errores = new Aprobacion(data).validar();
            if (errores.length > 0) {
                Toast.warning(errores[0]);
                return;
            }

            if (!this.submitUseCase) {
                throw new Error('El formulario de Aprobaciones no tiene configurado el caso de uso de envío.');
            }

            let res;
            if (this.isEdit) {
                const updatePayload = {
                    ...data,
                    id_aprobacion: this.idAprobacion,
                    idAprobacion: this.idAprobacion
                };
                res = await this.submitUseCase.actualizar(updatePayload);
                Toast.success(res?.message || `Aprobación ${this.idAprobacion} actualizada exitosamente.`);
            } else {
                res = await this.submitUseCase.execute(data);
                Toast.success(res?.message || 'Aprobación registrada exitosamente.');
            }

            // Guardar o actualizar en caché local para disponibilidad inmediata en Mis Reportes
            try {
                const idAprob = res?.id_aprobacion || this.idAprobacion || `APR-${Date.now()}`;
                const cacheItem = {
                    ...data,
                    id_aprobacion: idAprob,
                    tipo_visita: 'APROBACION',
                    fecha_hora: data.fechaHora || new Date().toISOString(),
                    soporte: Array.isArray(data.fotos)
                        ? data.fotos.map(f => f.url || (f.base64 ? `data:${f.mimeType || 'image/jpeg'};base64,${f.base64}` : '')).filter(Boolean).join(',')
                        : (data.soporte || '')
                };
                const prev = JSON.parse(localStorage.getItem('local_aprobaciones_cache') || '[]');
                const updated = [cacheItem, ...prev.filter(x => (x.id_aprobacion || x.ID) !== idAprob)].slice(0, 50);
                localStorage.setItem('local_aprobaciones_cache', JSON.stringify(updated));
            } catch (_) {}

            if (typeof this.onSuccess === 'function') {
                this.onSuccess(res);
            }
        } catch (err) {
            Toast.error(err.message || 'Error al guardar la aprobación.');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.classList.remove('is-loading');
            }
        }
    }

    /** Restablece el formulario a su estado inicial. */
    _limpiar() {
        this.container.querySelector('#form-aprobaciones')?.reset();

        this.maquinaria = [];
        this.fuerte = [];
        this.diasSeleccionados = [];
        this.firmaSvg = null;
        this.localizacion = '';
        this.gpsData = { lat: null, lng: null, accuracy: null, enabled: null };

        this._renderMaquinaria();
        this._renderFuerte();

        // Resetear estado de firma y GPS en los banderines
        this._pintarEstadoFirma();
        this._pintarEstadoGPS();

        this.dropzone?.clear();

        const resultado = this.container.querySelector('#apr-horario-resultado');
        if (resultado) resultado.innerHTML = '';

        // Ocultar los campos dependientes de la ubicación
        ['#apr-ciudad-wrap', '#apr-comuna-wrap', '#apr-barrio-wrap'].forEach(sel => {
            const el = this.container.querySelector(sel);
            if (el) el.style.display = 'none';
        });

        const ciudadSel = this.container.querySelector('#apr-ciudad');
        if (ciudadSel) ciudadSel.innerHTML = '<option value="" selected>Seleccionar...</option>';

        const comunaSel = this.container.querySelector('#apr-comuna');
        if (comunaSel) comunaSel.innerHTML = '<option value="" selected>Seleccionar...</option>';

        const barrioList = this.container.querySelector('#apr-barrio-options');
        if (barrioList) barrioList.innerHTML = '';

        this._autofillFecha();
        this._initGPS();
    }

    unmount() {
        if (this._gpsTimer) clearTimeout(this._gpsTimer);
        this._gpsTimer = null;
        this.dropzone = null;
        this.container = null;
    }
}
