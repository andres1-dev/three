/* ============================================================
   form.js — Lógica del Formulario de Novedad Pública
   Estructura e implementación 100% idéntica a la Legacy
   ============================================================ */

const INSUMOS_OPCIONES = ['ETIQUETA','PLACA','PLASTIFLECHA','TRAZABILIDAD','ELASTICO','ARGOLLA','TENSOR','FRAMILON','TRANSFER','MARQUILLA','CIERRE','CORDON','HILADILLA','HERRAJE','HEBILLA','ABROCHADURA','APLIQUE','BOTON','GANCHO','PUNTERAS','COPA','ENCAJE','VARILLA','ENTRETELA','VELCRO','OJALES','REMACHES','OTROS'];
const CORTE_OPCIONES = ['PIEZAS', 'SESGO', 'ENTRETELA'];
const TELAS_OPCIONES = ['ROTOS', 'MANCHAS', 'HILOS', 'HIDOS', 'MAREADA', 'TONO', 'SE DESTIÑE', 'SE ROMPE', 'OTROS'];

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

const FormState = {
    currentStep: 1,
    opData: null,
    curva: [],          // Extensiones reales de la OP (talla × color × cantidad)
    curvaLoading: false,
    isMultiple: false,
    selectedFile: null,
    isSubmitting: false,
    isSearching: false,
    notifyEmail: false
};

const ValidationRules = {
    op: { pattern: /^[0-9]+$/, message: 'El número de OP solo debe contener números' },
    descripcion: { minLength: 10, maxLength: 1000, message: 'La descripción debe tener entre 10 y 1000 caracteres' },
    imagen: { maxSize: 5 * 1024 * 1024, allowedTypes: ['image/jpeg', 'image/png', 'image/gif'], message: 'El archivo debe ser una imagen JPG, PNG o GIF menor a 5MB' }
};

document.addEventListener('DOMContentLoaded', () => {
    initializeForm();
    attachEventListeners();
});

function initializeForm() {
    updateStepIndicator(1);
    const opSearchInput = document.getElementById('opSearchInput');
    if (opSearchInput) {
        opSearchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                document.getElementById('btnBuscarOP').click();
            }
        });
    }
}

function updateStepIndicator(stepNumber) {
    FormState.currentStep = stepNumber;
    for (let i = 1; i <= 5; i++) {
        const step = document.getElementById(`step${i}`);
        if (!step) continue;
        step.classList.remove('active', 'completed');
        if (i < stepNumber) {
            step.classList.add('completed');
        } else if (i === stepNumber) {
            step.classList.add('active');
        }
    }
}

function aplicarValidacionInputsNumericos() {
    const numberInputs = document.querySelectorAll('input[type="number"]');
    numberInputs.forEach(input => {
        input.removeEventListener('keydown', prevenirLetraEPuntos);
        input.removeEventListener('input', limpiarLetraEPuntos);
        input.addEventListener('keydown', prevenirLetraEPuntos);
        input.addEventListener('input', limpiarLetraEPuntos);
    });
}

function prevenirLetraEPuntos(e) {
    if (['e', 'E', '+', '-', '.', ','].includes(e.key)) {
        e.preventDefault();
    }
}

function limpiarLetraEPuntos(e) {
    const value = e.target.value;
    const cleanedValue = value.replace(/[eE+\.,]/g, '');
    if (value !== cleanedValue) {
        e.target.value = cleanedValue;
    }
}

function showError(input, errorElement, message) {
    if (!input || !errorElement) return;
    input.classList.add('error');
    errorElement.textContent = message;
    errorElement.classList.add('show');
}

function hideError(input, errorElement) {
    if (!input || !errorElement) return;
    input.classList.remove('error');
    errorElement.classList.remove('show');
}

function formatFechaLarga(fechaStr) {
    try {
        const fecha = fechaStr.includes('-')
            ? new Date(fechaStr + 'T00:00:00')
            : (() => { const p = fechaStr.split('/'); return new Date(p[2], p[1]-1, p[0]); })();
        const dias = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
        const meses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
        const hoy = new Date(); hoy.setHours(0,0,0,0);
        const d2 = new Date(fecha); d2.setHours(0,0,0,0);
        const diff = Math.round((hoy - d2) / 86400000);
        let chip = '', cls = '';
        if (diff === 0)       { chip = 'hoy';                cls = 'fecha-verde'; }
        else if (diff === 1)  { chip = 'hace 1 día';         cls = 'fecha-verde'; }
        else if (diff > 0)    { chip = `hace ${diff} días`;  cls = diff > 2 ? 'fecha-rojo' : 'fecha-verde'; }
        else                  { chip = `en ${Math.abs(diff)} días`; cls = 'fecha-verde'; }
        return `${fecha.getDate()} de ${meses[fecha.getMonth()]} ${fecha.getFullYear()}`;
    } catch (_) { return fechaStr; }
}

function attachEventListeners() {
    aplicarValidacionInputsNumericos();

    document.getElementById('btnBuscarOP')?.addEventListener('click', buscarOP);
    document.getElementById('btnVolverIdentificacion')?.addEventListener('click', volverIdentificacion);
    document.getElementById('btnVolverBusqueda')?.addEventListener('click', volverBusqueda);
    document.getElementById('btnConfirmarProducto')?.addEventListener('click', confirmarProducto);
    document.getElementById('btnVolverConfirmacion')?.addEventListener('click', volverConfirmacion);
    document.getElementById('btnContinuar')?.addEventListener('click', continuarAdicional);
    document.getElementById('btnVolverDetalles')?.addEventListener('click', volverDetalles);
    document.getElementById('btnNuevoReporte')?.addEventListener('click', resetFormulario);

    document.getElementById('btnVerSeguimientoCreado')?.addEventListener('click', () => {
        const id = document.getElementById('novedadIdDisplay')?.textContent?.trim();
        if (id && window.npApp) {
            window.npApp.switchTab('seguimiento', id);
        }
    });

    document.getElementById('area')?.addEventListener('change', handleAreaChange);
    document.getElementById('tipoNovedad')?.addEventListener('change', handleTipoNovedadChange);
    document.getElementById('codigosTipoSolicitud')?.addEventListener('change', handleCodigosTipoChange);
    document.getElementById('descripcion')?.addEventListener('input', validateDescripcion);
    document.getElementById('imagen')?.addEventListener('change', handleFileSelect);

    // Botones dinámicos
    document.getElementById('btnAddInsumo')?.addEventListener('click', agregarFilaInsumo);
    document.getElementById('btnAddCorte')?.addEventListener('click', agregarFilaCorte);
    document.getElementById('btnAddTela')?.addEventListener('click', agregarFilaTela);
    document.getElementById('btnAddCodigo')?.addEventListener('click', agregarFilaCodigo);

    // Drag & Drop
    const fileLabel = document.querySelector('.file-upload-label');
    if (fileLabel) {
        fileLabel.addEventListener('dragover', (e) => { e.preventDefault(); fileLabel.classList.add('dragover'); });
        fileLabel.addEventListener('dragleave', () => fileLabel.classList.remove('dragover'));
        fileLabel.addEventListener('drop', handleFileDrop);
    }

    // Toggle de Notificaciones por Correo
    const notifToggle = document.getElementById('notifToggle');
    const notifToggleCard = document.getElementById('notifToggleCard');
    const notifEmailWrap = document.getElementById('notifEmailWrap');
    const correoNotificacionInput = document.getElementById('correoNotificacionInput');

    if (notifToggle) {
        notifToggle.addEventListener('change', (e) => {
            FormState.notifyEmail = e.target.checked;
            const registeredWrap = document.getElementById('notifRegisteredWrap');
            if (e.target.checked) {
                notifToggleCard?.classList.add('active');
                // Si ya tiene correo registrado: mostrar confirmación, no el input
                if (FormState.correoRegistrado) {
                    registeredWrap?.classList.remove('hidden');
                    notifEmailWrap?.classList.add('hidden');
                } else {
                    notifEmailWrap?.classList.remove('hidden');
                    registeredWrap?.classList.add('hidden');
                    correoNotificacionInput?.focus();
                }
            } else {
                notifToggleCard?.classList.remove('active');
                notifEmailWrap?.classList.add('hidden');
                registeredWrap?.classList.add('hidden');
                hideError(correoNotificacionInput, document.getElementById('correoNotifError'));
            }
        });
    }

    document.getElementById('novedadForm')?.addEventListener('submit', handleSubmit);

    const abrirModalEliminarDatos = () => {
        Swal.fire({
            title: '<span style="font-size:1.1rem; font-weight:700; color:#0f172a;"><i class="fas fa-user-shield" style="color:#2563eb; margin-right:6px;"></i> Solicitud de Eliminación de Datos</span>',
            html: `
                <div class="modal-legal-body">
                    <p>De conformidad con la <strong>Ley 1581 de 2012 (Habeas Data)</strong> de Colombia, usted tiene el derecho legal de solicitar la <strong>supresión y eliminación definitiva</strong> de sus datos personales de nuestros registros.</p>
                    
                    <div class="modal-legal-box">
                        <div style="font-weight:600; font-size:0.8rem; color:#0f172a; margin-bottom:4px;">
                            <i class="fas fa-toggle-off" style="color:#2563eb;"></i> 1. Desactivación Inmediata
                        </div>
                        <p style="font-size:0.77rem; color:#475569; margin:0;">
                            Puede apagar el interruptor de notificaciones en este formulario para dejar de recibir alertas de novedades de inmediato.
                        </p>
                    </div>

                    <div class="modal-legal-box">
                        <div style="font-weight:600; font-size:0.8rem; color:#0f172a; margin-bottom:4px;">
                            <i class="fas fa-envelope-open-text" style="color:#2563eb;"></i> 2. Solicitud Formal de Supresión (Habeas Data)
                        </div>
                        <p style="font-size:0.77rem; color:#475569; margin-bottom:6px;">
                            Para la purga completa de sus datos o historial, remita su solicitud a nuestro canal institucional:
                        </p>
                        <div style="margin:8px 0; padding:8px 12px; background:#ffffff; border:1px solid #cbd5e1; border-radius:6px; font-family:monospace; font-size:0.85rem; color:#0f172a; display:flex; justify-content:space-between; align-items:center;">
                            <span>soportegrupotdm@gmail.com</span>
                            <a href="mailto:soportegrupotdm@gmail.com?subject=Solicitud%20de%20Supresion%20de%20Datos%20Personales" style="color:#2563eb; font-weight:600; text-decoration:none; font-size:0.75rem;"><i class="fas fa-paper-plane"></i> Enviar Correo</a>
                        </div>
                        <p style="font-size:0.73rem; color:#64748b; margin-top:6px; margin-bottom:2px;">
                            <strong>Responsable:</strong> TEXTILES Y CREACIONES EL UNIVERSO S.A.S.<br>
                            <strong>Área:</strong> Producción, Calidad y Logística &bull; <strong>Tel:</strong> +57 (322) 265-7326<br>
                            <strong>Dirección:</strong> Calle 26 # 7-21, Barrio Jorge Isaac, Cali
                        </p>
                    </div>

                    <div style="margin-top:10px; font-size:0.75rem; color:#64748b; display:flex; justify-content:space-between; align-items:center;">
                        <span><i class="fas fa-clock"></i> Término legal: Máximo <strong>15 días hábiles</strong>.</span>
                        <button type="button" id="btnLinkVerPoliticaDesdeEliminar" style="background:none; border:none; color:#2563eb; font-size:0.75rem; text-decoration:underline; cursor:pointer;">Ver Política Completa &rarr;</button>
                    </div>
                </div>`,
            confirmButtonText: 'Entendido',
            confirmButtonColor: '#2563eb',
            width: '580px',
            didOpen: () => {
                document.getElementById('btnLinkVerPoliticaDesdeEliminar')?.addEventListener('click', () => {
                    Swal.close();
                    setTimeout(abrirModalPolitica, 150);
                });
            }
        });
    };

    const abrirModalPolitica = () => {
        Swal.fire({
            customClass: {
                container: 'legal-swal-fullscreen-container',
                popup: 'legal-fullscreen-popup',
                htmlContainer: 'legal-fullscreen-html-container',
                actions: 'legal-hidden-default-actions'
            },
            showConfirmButton: false,
            showCancelButton: false,
            showCloseButton: false,
            allowOutsideClick: true,
            padding: '0',
            margin: '0',
            width: '100vw',
            html: `
                <div class="legal-modal-app-container">
                    <!-- App TopNav -->
                    <header class="legal-apptopnav">
                        <div class="legal-apptopnav-left">
                            <i class="fas fa-file-lines legal-apptopnav-icon"></i>
                            <span class="legal-apptopnav-title">Política de Tratamiento de Datos Personales</span>
                        </div>
                        <div class="legal-apptopnav-actions">
                            <div class="legal-search-box">
                                <i class="fas fa-search legal-search-icon"></i>
                                <input type="text" id="legalSearchInput" placeholder="Buscar artículo..." autocomplete="off">
                            </div>
                            <button type="button" id="btnToggleAllChapters" class="legal-icon-btn" title="Expandir o colapsar capítulos" aria-label="Expandir o colapsar capítulos">
                                <i class="fas fa-expand-alt"></i>
                            </button>
                            <button type="button" id="btnCerrarTopLegal" class="legal-icon-btn legal-close-btn" title="Cerrar documento" aria-label="Cerrar modal">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>
                    </header>

                    <!-- Document Scroll Viewport -->
                    <main class="legal-viewport" id="legalPolicyContainer">
                        <div class="legal-document-paper">
                            <!-- Document Header Lead -->
                            <div class="legal-doc-lead-box">
                                <p class="legal-doc-lead">
                                    Documento normativo institucional de <strong>TEXTILES Y CREACIONES EL UNIVERSO S.A.S. (NIT 900616124-4)</strong> en cumplimiento del régimen general de Hábeas Data en Colombia (Ley Estatutaria 1581 de 2012, Decreto 1377 de 2013 y directrices aplicables de la Superintendencia de Industria y Comercio).
                                </p>
                            </div>

                            <!-- CAPÍTULO I: DISPOSICIONES GENERALES Y PRINCIPIOS (Arts. 1 - 6) -->
                            <details class="legal-chapter" id="cap-1" open>
                                <summary>Capítulo I: Disposiciones Generales, Marco Legal y Principios (Arts. 1 - 6)</summary>
                                <div class="legal-chapter-content">
                                    <div class="legal-article">
                                        <span class="legal-article-title">1. Objeto</span>
                                        <p>La presente Política de Tratamiento de Datos Personales tiene por objeto establecer los criterios, procedimientos, medidas y condiciones bajo los cuales TEXTILES Y CREACIONES EL UNIVERSO S.A.S., identificada con NIT 900616124-4, en adelante “la Compañía” o “el Responsable”, realiza el tratamiento de datos personales en desarrollo de sus actividades comerciales, administrativas, productivas, logísticas, de calidad y tecnológicas.</p>
                                        <p>Esta Política aplica al tratamiento de datos personales realizado por la Compañía mediante medios físicos, electrónicos, digitales o tecnológicos, incluyendo: Aplicaciones web, plataformas internas, formularios electrónicos, sistemas de autenticación, bases de datos, almacenamiento cloud, APIs, mensajería, correo, analítica, sistemas automatizados y herramientas de Inteligencia Artificial.</p>
                                        <p>Se establece de conformidad con el artículo 15 de la Constitución Política, la Ley Estatutaria 1581 de 2012, el Decreto 1377 de 2013 (Decreto 1074 de 2015), la Circular Única de la SIC y demás normas aplicables.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">2. Identificación del Responsable del Tratamiento</span>
                                        <p><strong>Razón social:</strong> TEXTILES Y CREACIONES EL UNIVERSO S.A.S. (NIT: 900616124-4)<br>
                                        <strong>Domicilio:</strong> Cali, Valle del Cauca, Colombia<br>
                                        <strong>Dirección:</strong> Calle 26 # 7-21, Barrio Jorge Isaac &bull; <strong>Teléfono:</strong> +57 (322) 265-7326<br>
                                        <strong>Área responsable:</strong> Producción, Calidad y Logística<br>
                                        <strong>Correo electrónico:</strong> <a href="mailto:soportegrupotdm@gmail.com">soportegrupotdm@gmail.com</a></p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">3. Ámbito de Aplicación</span>
                                        <p>Aplica a los datos personales tratados respecto de: Trabajadores y colaboradores, Contratistas, Proveedores, Clientes, Usuarios autorizados de plataformas, Personal vinculado a plantas, talleres y procesos productivos, Personas que interactúen con los sistemas tecnológicos de la Compañía, Registros operativos y Titulares que ejerzan derechos de hábeas data.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">4. Marco Normativo</span>
                                        <p>Fundamentada en: Constitución Política de Colombia (Art. 15); Ley 1581 de 2012; Decreto 1377 de 2013; Decreto 1074 de 2015; Ley 1266 de 2008; Ley 1273 de 2009; Circular Única de la SIC; Circular Externa No. 002 de 2024 de la SIC (Tratamiento en sistemas de Inteligencia Artificial); Circular Externa No. 003 de 2024 de la SIC (Instrucciones para administradores societarios); Circular Externa No. 002 de 2025 de la SIC (Transferencia de tecnología que involucre datos); y Circular Externa No. 003 de 2025 de la SIC (Transferencia y transmisión internacional de datos personales).</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">5. Definiciones</span>
                                        <p><strong>5.1. Dato personal:</strong> Información vinculada o que pueda asociarse a una o varias personas naturales determinadas o determinables.<br>
                                        <strong>5.2. Titular:</strong> Persona natural cuyos datos personales sean objeto de tratamiento.<br>
                                        <strong>5.3. Responsable del Tratamiento:</strong> Quien decide sobre la base de datos y/o el tratamiento.<br>
                                        <strong>5.4. Encargado del Tratamiento:</strong> Quien realiza el tratamiento por cuenta del Responsable.<br>
                                        <strong>5.5. Tratamiento:</strong> Recolección, almacenamiento, uso, circulación, consulta, actualización, transmisión, transferencia, supresión o eliminación.<br>
                                        <strong>5.6. Autorización:</strong> Consentimiento previo, expreso e informado del Titular.<br>
                                        <strong>5.7. Dato sensible:</strong> Afecta la intimidad del Titular o su uso indebido puede generar discriminación.<br>
                                        <strong>5.8. Transferencia:</strong> Envío a un receptor que es Responsable del Tratamiento (dentro o fuera de Colombia).<br>
                                        <strong>5.9. Transmisión:</strong> Comunicación dentro o fuera de Colombia cuando el receptor actúa como Encargado.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">6. Principios del Tratamiento</span>
                                        <p>Se aplicarán estrictamente los principios de: <strong>6.1. Legalidad</strong>, <strong>6.2. Finalidad</strong>, <strong>6.3. Libertad</strong>, <strong>6.4. Veracidad o calidad</strong>, <strong>6.5. Transparencia</strong>, <strong>6.6. Acceso y circulación restringida</strong>, <strong>6.7. Seguridad</strong>, <strong>6.8. Confidencialidad</strong> y <strong>6.9. Responsabilidad demostrada</strong>.</p>
                                    </div>
                                </div>
                            </details>

                            <!-- CAPÍTULO II: CATEGORÍAS DE DATOS, DATOS SENSIBLES Y MENORES (Arts. 7 - 10) -->
                            <details class="legal-chapter" id="cap-2">
                                <summary>Capítulo II: Categorías de Datos, Datos Sensibles y Menores (Arts. 7 - 10)</summary>
                                <div class="legal-chapter-content">
                                    <div class="legal-article">
                                        <span class="legal-article-title">7. Categorías de Datos Personales que Pueden ser Tratados</span>
                                        <p>7.1. Datos de identificación y cuenta (Nombre, Identificación, Correo, Identificador interno, Rol).<br>
                                        7.2. Datos de contacto (Correo electrónico, Teléfono empresarial).<br>
                                        7.3. Información operativa y productiva (Orden de Producción - OP, Lote, Planta, Taller, Referencia, Registros de calidad, Novedades, Defectos, Seguimiento y Trazabilidad).<br>
                                        7.4. Fotografías e imágenes (Defectos, Novedades, Prendas, Productos, Procesos, Instalaciones, Evidencias de calidad).<br>
                                        7.5. Comunicaciones internas (Mensajes de chat, Comentarios, Observaciones, Fecha y hora, Emisor).<br>
                                        7.6. Información técnica (Fecha/hora de acceso, Registros de actividad, IP, Sesión, Logs de seguridad).<br>
                                        7.7. Información de ubicación (Exclusivamente cuando una función operativa lo requiera).</p>

                                        <div class="legal-data-comparison">
                                            <div class="legal-data-card">
                                                <div class="legal-data-card-header">
                                                    <i class="fas fa-check-circle"></i>
                                                    <span>Datos que SÍ se recopilan</span>
                                                </div>
                                                <ul class="legal-data-list">
                                                    <li><i class="fas fa-check"></i><span>OP, Lote, Planta, Taller y Referencia</span></li>
                                                    <li><i class="fas fa-check"></i><span>Fotos del defecto y descripción técnica</span></li>
                                                    <li><i class="fas fa-check"></i><span>Mensajes del chat de la novedad</span></li>
                                                    <li><i class="fas fa-check"></i><span>Correo para alertas (voluntario)</span></li>
                                                    <li><i class="fas fa-check"></i><span>IP y registros técnicos de auditoría</span></li>
                                                </ul>
                                            </div>
                                            <div class="legal-data-card">
                                                <div class="legal-data-card-header">
                                                    <i class="fas fa-minus-circle"></i>
                                                    <span>Datos Excluidos / NO Solicitados</span>
                                                </div>
                                                <ul class="legal-data-list">
                                                    <li><i class="fas fa-times"></i><span>Datos bancarios o tarjetas de crédito/débito</span></li>
                                                    <li><i class="fas fa-times"></i><span>Datos biométricos o de salud</span></li>
                                                    <li><i class="fas fa-times"></i><span>Datos políticos, religiosos o raciales</span></li>
                                                    <li><i class="fas fa-times"></i><span>Datos deliberados de menores de edad</span></li>
                                                    <li><i class="fas fa-times"></i><span>Cookies de rastreo publicitario</span></li>
                                                </ul>
                                            </div>
                                        </div>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">8. Datos Sensibles</span>
                                        <p>La Compañía no tiene como finalidad general recopilar datos sensibles (orientación sexual, religión, afiliación política, origen racial/étnico, salud, biometría). Si incidentalmente una imagen o documento incorporado contuviera datos sensibles, se aplicarán las reglas especiales de protección y seguridad correspondientes.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">9. Datos de Niños, Niñas y Adolescentes</span>
                                        <p>Las plataformas no están diseñadas para recopilar deliberadamente información personal de menores de edad. En caso de requerirse excepcionalmente, se garantizará el interés superior del menor y sus derechos fundamentales conforme a la ley.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">10. Información que no Constituye una Finalidad del Sistema</span>
                                        <p>La plataforma NO tiene como finalidad: Comercializar bases de datos, Vender perfiles personales, Crear perfiles publicitarios, Publicidad comportamental, Recopilar datos bancarios o tarjetas de crédito/débito, ni utilizar información personal para entrenamiento público de modelos de Inteligencia Artificial.</p>
                                    </div>
                                </div>
                            </details>

                            <!-- CAPÍTULO III: FINALIDADES, AUTORIZACIÓN Y PRIVACIDAD POR DISEÑO (Arts. 11 - 13) -->
                            <details class="legal-chapter" id="cap-3">
                                <summary>Capítulo III: Finalidades, Autorización y Privacidad por Diseño (Arts. 11 - 13)</summary>
                                <div class="legal-chapter-content">
                                    <div class="legal-article">
                                        <span class="legal-article-title">11. Finalidades del Tratamiento</span>
                                        <p>Los datos se tratarán para: Gestionar usuarios, acceso y autenticación; Administrar perfiles; Gestionar producción, OPs, lotes, plantas, talleres y referencias; Registrar y dar seguimiento a novedades; Gestionar calidad y defectos; Almacenar evidencia fotográfica; Mantener trazabilidad; Facilitar comunicaciones operativas; Generar alertas/notificaciones; Elaborar estadísticas y análisis de calidad; Detectar fallas técnicas y prevenir accesos no autorizados; Mantener auditoría; Cumplir obligaciones legales/contractuales; Atender consultas y reclamos de Titulares; Ejecutar procesos asistidos mediante Inteligencia Artificial para clasificar novedades/defectos y optimizar procesos; y Garantizar la continuidad del servicio.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">12. Autorización del Titular</span>
                                        <p>Se solicitará autorización previa, expresa e informada mediante casillas de aceptación, formularios electrónicos, registros o mecanismos equivalentes. Se conservará prueba de la autorización. El silencio no constituye autorización.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">13. Privacidad desde el Diseño y por Defecto</span>
                                        <p>Se procura recopilar únicamente datos necesarios, limitar permisos de acceso, aplicar separación de roles, evitar exposición innecesaria, proteger credenciales, mantener trazabilidad, reducir retención innecesaria y aplicar medidas proporcionales al riesgo.</p>
                                    </div>
                                </div>
                            </details>

                            <!-- CAPÍTULO IV: SEGURIDAD, INFRAESTRUCTURA CLOUD, APIS E IA (Arts. 14 - 21) -->
                            <details class="legal-chapter" id="cap-4">
                                <summary>Capítulo IV: Seguridad, Infraestructura Cloud, Terceros e IA (Arts. 14 - 21)</summary>
                                <div class="legal-chapter-content">
                                    <div class="legal-article">
                                        <span class="legal-article-title">14. Seguridad de la Información</span>
                                        <p>Medidas implementadas: HTTPS, cifrado de comunicaciones, gestión de autenticación, control de acceso basado en roles, políticas de seguridad en bases de datos (RLS), registro de actividad, copias de seguridad, protección perimetral y gestión de incidentes.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">15. Infraestructura Cloud y Proveedores Tecnológicos</span>
                                        <p><strong>15.1. Supabase:</strong> Base de datos PostgreSQL, Serverless Functions, Autenticación y Storage de imágenes.<br>
                                        <strong>15.2. Cloudflare:</strong> CDN, servicios de red, WAF, mitigación de ataques y Workers.<br>
                                        <strong>15.3. Almacenamiento de archivos:</strong> Servicios cloud para fotografías y evidencias de calidad.<br>
                                        <strong>15.4. Correo electrónico:</strong> Proveedores especializados para alertas transaccionales.<br>
                                        <strong>15.5. Inteligencia Artificial:</strong> Proveedores especializados para análisis y optimización técnica.</p>

                                        <div class="modal-legal-table-responsive">
                                            <table class="modal-legal-table">
                                                <thead>
                                                    <tr>
                                                        <th>Proveedor / API</th>
                                                        <th>Función en el Sistema</th>
                                                        <th>Seguridad y Protección</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    <tr>
                                                        <td><strong>Supabase Inc.</strong><br><small>Cloud DB</small></td>
                                                        <td>PostgreSQL, Edge Functions y Storage de fotos.</td>
                                                        <td>TLS 1.3, AES-256 en reposo, políticas Row Level Security (RLS).</td>
                                                    </tr>
                                                    <tr>
                                                        <td><strong>Cloudflare Inc.</strong><br><small>Red & WAF</small></td>
                                                        <td>CDN, Workers, firewall WAF y mitigación DDoS.</td>
                                                        <td>Conexiones seguras HTTPS e IP en tránsito para disponibilidad.</td>
                                                    </tr>
                                                    <tr>
                                                        <td><strong>Sistemas de IA</strong><br><small>Machine Learning</small></td>
                                                        <td>Clasificación técnica de novedades y análisis de calidad.</td>
                                                        <td>Conforme Circular 002/2024 SIC. Sin cesión para entrenamiento público.</td>
                                                    </tr>
                                                    <tr>
                                                        <td><strong>Servicios SMTP</strong><br><small>Mailers</small></td>
                                                        <td>Envío automatizado de avisos de seguimiento.</td>
                                                        <td>Uso transaccional limitado al correo del titular.</td>
                                                    </tr>
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">16. Encargados del Tratamiento</span>
                                        <p>Los proveedores que procesen información por cuenta de la Compañía actúan como Encargados bajo contratos que establecen confidencialidad, seguridad, restricciones de uso, eliminación y cumplimiento de las instrucciones de la SIC.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">17. Transmisiones y Transferencias Internacionales</span>
                                        <p>La infraestructura cloud global puede procesar datos fuera de Colombia, sujetándose al Art. 26 de la Ley 1581 de 2012 y a la Circular Externa No. 003 de 2025 de la SIC sobre cláusulas contractuales modelo.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">18. Inteligencia Artificial</span>
                                        <p>Uso como herramienta de apoyo (clasificación de novedades/defectos, análisis de imágenes, asistencia técnica). Criterios aplicados: <strong>18.1. Necesidad</strong>, <strong>18.2. Proporcionalidad</strong>, <strong>18.3. Transparencia</strong>, <strong>18.4. Seguridad</strong>, <strong>18.5. Supervisión humana</strong> y <strong>18.6. No entrenamiento público no autorizado</strong> (bajo Circular Externa No. 002 de 2024 de la SIC).</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">19. Tratamiento de Fotografías</span>
                                        <p>Imágenes tratadas exclusivamente para evidenciar defectos, documentar novedades, sustentar auditorías, calidad y trazabilidad. Prohibido su uso publicitario no autorizado.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">20. Mensajería y Chat</span>
                                        <p>Mensajes almacenados para trazabilidad operativa, documentación, auditoría y resolución de controversias entre usuarios autorizados.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">21. Cookies y Tecnologías Similares</span>
                                        <p>Uso exclusivo para autenticación, gestión de sesión, preferencias técnicas y seguridad operativa. No se usan cookies para perfiles publicitarios comportamentales.</p>
                                    </div>
                                </div>
                            </details>

                            <!-- CAPÍTULO V: CONSERVACIÓN, DERECHOS, CONSULTAS, RECLAMOS Y SUPRESIÓN (Arts. 22 - 29) -->
                            <details class="legal-chapter" id="cap-5">
                                <summary>Capítulo V: Derechos del Titular, Consultas, Reclamos y Supresión (Arts. 22 - 29)</summary>
                                <div class="legal-chapter-content">
                                    <div class="legal-article">
                                        <span class="legal-article-title">22. Conservación y Retención de la Información</span>
                                        <p>Los datos se conservan durante el tiempo necesario para las finalidades informadas, obligaciones contractuales/legales y trazabilidad. Agotado el período, se eliminan, anonimizan o archivan según la ley.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">23. Derechos de los Titulares</span>
                                        <p>El Titular tiene derecho a: Conocer, Actualizar, Rectificar, Solicitar prueba de autorización, Ser informado sobre el uso, Presentar consultas y reclamos, Solicitar supresión, Revocar autorización y acudir a la SIC (Art. 8, Ley 1581 de 2012).</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">24. Consultas</span>
                                        <p>Las consultas se atenderán en un término máximo de <strong>diez (10) días hábiles</strong> contados a partir de su recepción (prorrogables excepcionalmente por máximo 5 días hábiles más - Art. 14, Ley 1581 de 2012).</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">25. Reclamos</span>
                                        <p>Los reclamos (corrección, actualización, supresión o revocatoria) serán atendidos en un término máximo de <strong>quince (15) días hábiles</strong> contados a partir del día siguiente a su recepción (prorrogables por máximo 8 días hábiles más - Art. 15, Ley 1581 de 2012).</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">26. Procedimiento para Ejercer los Derechos</span>
                                        <p>Dirigir comunicación a <strong>TEXTILES Y CREACIONES EL UNIVERSO S.A.S.</strong> (Área de Producción, Calidad y Logística), correo: <a href="mailto:soportegrupotdm@gmail.com">soportegrupotdm@gmail.com</a> o Calle 26 # 7-21, Barrio Jorge Isaac, Cali &bull; Tel: +57 (322) 265-7326. Incluir: Nombre, identificación, descripción clara de la solicitud y datos de contacto.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">27. Supresión de Datos Personales</span>
                                        <p>El Titular podrá solicitar la eliminación de sus datos en sistemas activos cuando proceda legalmente. Podrán conservarse registros indispensables por deber legal, contractual o defensa de derechos.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">28. Revocatoria de la Autorización</span>
                                        <p>El Titular puede revocar el consentimiento cuando no exista obligación legal o contractual que imponga el tratamiento.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">29. Desactivación de Notificaciones</span>
                                        <p>El usuario puede apagar el interruptor de notificaciones en cualquier momento desde esta interfaz para modificar sus preferencias de comunicación inmediata sin afectar el uso de la plataforma.</p>
                                    </div>
                                </div>
                            </details>

                            <!-- CAPÍTULO VI: GOBIERNO, INCIDENTES Y PROVEEDORES (Arts. 30 - 41) -->
                            <details class="legal-chapter" id="cap-6">
                                <summary>Capítulo VI: Seguridad, Gobierno de Datos y Terceros (Arts. 30 - 41)</summary>
                                <div class="legal-chapter-content">
                                    <div class="legal-article">
                                        <span class="legal-article-title">30. Seguridad y Gestión de Incidentes</span>
                                        <p>Protocolos de contención, investigación, recuperación, restablecimiento, cambio de credenciales, comunicación a partes y reporte ante autoridades según proceda.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">31. Responsabilidad Demostrada (Accountability)</span>
                                        <p>Implementación de políticas internas, contratos con Encargados, control de accesos, capacitación, gestión de riesgos, auditorías y evidencia documental.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">32. Gestión de Proveedores y 33. Subencargados</span>
                                        <p>Evaluación previa de seguridad, ubicación de infraestructura, cláusulas de privacidad y control estricto de subencargados.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">34. Transferencia de Tecnología</span>
                                        <p>Evaluación de riesgos y cumplimiento de las instrucciones de la SIC de 2025 al integrar nuevas tecnologías o licencias que involucren bases de datos.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">35. Prohibición de Comercialización de Datos</span>
                                        <p>TEXTILES Y CREACIONES EL UNIVERSO S.A.S. <strong>NO comercializa ni vende</strong> bases de datos personales a terceros.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">36. Uso para Investigación, Estadística y Optimización</span>
                                        <p>Uso preferente de datos agregados o anonimizados para análisis estadísticos de calidad y mejora de procesos.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">37. Decisiones Automatizadas</span>
                                        <p>Procesos automatizados asistidos sin efectos perjudiciales automatizados sobre personas naturales, manteniendo supervisión humana.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">38. Principio de Minimización y 39. Control de Acceso</span>
                                        <p>Recopilación estricta de lo necesario, principio de menor privilegio, autenticación y roles protegidos.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">40. Trazabilidad y Auditoría</span>
                                        <p>Registros técnicos de operaciones (quién, cuándo y qué acción) para seguridad y cumplimiento legal.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">41. Derechos Frente a los Proveedores Tecnológicos</span>
                                        <p>El Titular debe canalizar sus solicitudes directamente ante TEXTILES Y CREACIONES EL UNIVERSO S.A.S., quien coordinará con los Encargados correspondientes (Supabase, Cloudflare, IA, etc.).</p>
                                    </div>
                                </div>
                            </details>

                            <!-- CAPÍTULO VII: AUTORIDAD, VIGENCIA Y DECLARACIÓN FINAL (Arts. 42 - 47) -->
                            <details class="legal-chapter" id="cap-7">
                                <summary>Capítulo VII: Autoridad de Control, Vigencia y Declaración Final (Arts. 42 - 47)</summary>
                                <div class="legal-chapter-content">
                                    <div class="legal-article">
                                        <span class="legal-article-title">42. Autoridad de Protección de Datos</span>
                                        <p>La autoridad de vigilancia en Colombia es la <strong>Superintendencia de Industria y Comercio (SIC)</strong> (<a href="https://www.sic.gov.co" target="_blank">www.sic.gov.co</a>).</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">43. Vigencia de las Bases de Datos</span>
                                        <p>Permanecerán vigentes durante el tiempo necesario para las finalidades autorizadas o mientras exista obligación legal/contractual.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">44. Actualización de la Política</span>
                                        <p>Modificaciones identificadas con nuevo número de versión y publicadas en las plataformas.</p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">45. Fecha de Entrada en Vigencia</span>
                                        <p><strong>Versión 1.0 &bull; 8 de octubre de 2026.</strong></p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">46. Canales Oficiales para Protección de Datos Personales</span>
                                        <p><strong>TEXTILES Y CREACIONES EL UNIVERSO S.A.S. (NIT: 900616124-4)</strong><br>
                                        <strong>Domicilio:</strong> Cali, Valle del Cauca, Colombia &bull; <strong>Dirección:</strong> Calle 26 # 7-21, Barrio Jorge Isaac<br>
                                        <strong>Área:</strong> Producción, Calidad y Logística<br>
                                        <strong>Teléfono:</strong> +57 (322) 265-7326 &bull; <strong>Correo:</strong> <a href="mailto:soportegrupotdm@gmail.com">soportegrupotdm@gmail.com</a></p>
                                    </div>

                                    <div class="legal-article">
                                        <span class="legal-article-title">47. Declaración Final</span>
                                        <p>TEXTILES Y CREACIONES EL UNIVERSO S.A.S. reconoce la protección de datos personales como un pilar fundamental. La incorporación de tecnologías como computación en la nube, APIs, automatización e Inteligencia Artificial se realiza bajo rigurosos criterios de legalidad, finalidad, necesidad, proporcionalidad, seguridad, privacidad desde el diseño y responsabilidad demostrada.</p>
                                    </div>
                                </div>
                            </details>
                        </div>
                    </main>

                    <!-- App BottomNav -->
                    <footer class="legal-appbottomnav">
                        <div class="legal-bottomnav-info">
                            <span>Documento oficial de cumplimiento normativo &bull; Ley 1581 de 2012</span>
                        </div>
                        <div class="legal-bottomnav-actions">
                            <button type="button" id="btnCerrarBottomLegal" class="btn-legal-secondary">
                                Cerrar
                            </button>
                            <button type="button" id="btnAceptarBottomLegal" class="btn-legal-primary">
                                Entendido y Aceptar
                            </button>
                        </div>
                    </footer>
                </div>
            `,
            didOpen: () => {
                const searchInput = document.getElementById('legalSearchInput');
                const toggleBtn = document.getElementById('btnToggleAllChapters');
                const chapters = document.querySelectorAll('details.legal-chapter');
                const btnCerrarTop = document.getElementById('btnCerrarTopLegal');
                const btnCerrarBottom = document.getElementById('btnCerrarBottomLegal');
                const btnAceptarBottom = document.getElementById('btnAceptarBottomLegal');

                btnCerrarTop?.addEventListener('click', () => Swal.close());
                btnCerrarBottom?.addEventListener('click', () => Swal.close());
                btnAceptarBottom?.addEventListener('click', () => Swal.close());

                if (toggleBtn) {
                    let allOpen = false;
                    toggleBtn.addEventListener('click', () => {
                        allOpen = !allOpen;
                        chapters.forEach(ch => ch.open = allOpen);
                        toggleBtn.innerHTML = allOpen 
                            ? '<i class="fas fa-compress-alt"></i>' 
                            : '<i class="fas fa-expand-alt"></i>';
                        toggleBtn.setAttribute('title', allOpen ? 'Colapsar capítulos' : 'Expandir capítulos');
                    });
                }

                if (searchInput) {
                    searchInput.addEventListener('input', (e) => {
                        const q = e.target.value.toLowerCase().trim();
                        chapters.forEach(ch => {
                            const text = ch.textContent.toLowerCase();
                            if (!q) {
                                ch.style.display = '';
                            } else if (text.includes(q)) {
                                ch.style.display = '';
                                ch.open = true;
                            } else {
                                ch.style.display = 'none';
                            }
                        });
                    });
                }
            }
        });
    };

    document.getElementById('btnEliminarDatos')?.addEventListener('click', abrirModalEliminarDatos);
    document.getElementById('btnPoliticaDatos')?.addEventListener('click', abrirModalPolitica);
    document.getElementById('btnFooterPolitica')?.addEventListener('click', abrirModalPolitica);
}

// ── Paso 1: Buscar OP ─────────────────────────────────────────────────────────
async function buscarOP() {
    if (FormState.isSearching) return;

    const opSearchInput = document.getElementById('opSearchInput');
    const op = opSearchInput.value.trim();
    const btn = document.getElementById('btnBuscarOP');

    if (!op) {
        showError(opSearchInput, document.getElementById('opError'), 'El número de OP es obligatorio');
        opSearchInput.focus();
        return;
    }

    FormState.isSearching = true;
    btn.disabled = true;
    btn.innerHTML = '<div class="spinner"></div><span>Buscando...</span>';

    try {
        const result = await window.npApi.buscarOP(op);

        if (result.success) {
            hideError(opSearchInput, document.getElementById('opError'));

            if (result.multiple) {
                FormState.isMultiple = true;
                document.getElementById('opDisplay').textContent = op;
                renderizarTarjetasOP(result.ops, op);

                document.getElementById('seccionBusqueda').classList.add('hidden');
                document.getElementById('seccionSeleccionOP').classList.remove('hidden');
            } else {
                FormState.isMultiple = false;
                seleccionarOP(result);
            }
        }
    } catch (error) {
        console.error('[buscarOP] ERROR:', error);
        Swal.fire({
            icon: 'error',
            title: 'OP No Encontrada',
            text: error.message || 'No se encontró información para esa OP.',
            confirmButtonColor: '#667eea'
        });
    } finally {
        FormState.isSearching = false;
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-search"></i><span>Buscar</span>';
    }
}

function renderizarTarjetasOP(ops, opNumber) {
    const container = document.getElementById('opCardsContainer');
    container.innerHTML = '';

    if (!ops || ops.length === 0) {
        container.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 60px 20px; color: #5f6368; background: #f8f9fa; border-radius: 24px; border: 2px dashed #dadce0;">
                <i class="fas fa-search" style="font-size: 2.5rem; color: #dadce0; margin-bottom: 12px; display: block;"></i>
                <p style="font-size: 1rem; font-weight: 500; margin-bottom: 4px;">No se encontraron plantas</p>
                <p style="font-size: 0.85rem; color: #9aa0a6;">No hay información disponible para la búsqueda #${opNumber}</p>
            </div>
        `;
        return;
    }

    ops.forEach((op, index) => {
        const card = document.createElement('div');
        card.className = 'op-card';
        card.style.animationDelay = `${index * 0.05}s`;

        const d = op.data;
        card.innerHTML = `
            <div class="op-card-header">
                ${d.nombre_productora ? `<div class="op-card-productora-nombre">${d.nombre_productora}</div>` : ''}
            </div>
            <div class="op-card-info">
                <div class="op-card-info-item">
                    <i class="fas fa-cog"></i>
                    <span>${d.proceso || 'PROCESO'}</span>
                </div>
                <div class="op-card-info-item">
                    <i class="fas fa-tag"></i>
                    <span>${d.referencia || 'SIN REF'}</span>
                </div>
                <div class="op-card-info-item" title="${d.prenda || ''}">
                    <i class="fas fa-tshirt"></i>
                    <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${d.prenda || 'Sin especificar'}</span>
                </div>
                <div class="op-card-info-item">
                    <i class="fas fa-calculator"></i>
                    <span>${Number(d.cantidad || 0).toLocaleString()} UND</span>
                </div>
            </div>
            <div class="op-card-footer">
                <span class="op-card-planta" title="${d.planta || ''}">${d.planta || 'SIN PLANTA'}</span>
                <i class="fas fa-chevron-right op-card-arrow"></i>
            </div>
        `;

        card.addEventListener('click', () => {
            FormState.isMultiple = true;
            seleccionarOP(op);
        });

        container.appendChild(card);
    });
}

function seleccionarOP(opResult) {
    FormState.opData = opResult.data || opResult;
    FormState.curva = [];
    FormState.bdError = false; // reset
    const d = FormState.opData;

    const setTxt = (id, val) => {
        const el = document.getElementById(id);
        if (!el) return;
        if (val) {
            el.textContent = val;
            el.classList.remove('info-value--pendiente');
        } else {
            el.innerHTML = '<span class="info-pendiente-badge">Pendiente de actualización</span>';
            el.classList.add('info-value--pendiente');
        }
    };

    setTxt('infoPlanta',     d.nombre_planta || d.planta);
    setTxt('infoReferencia', d.referencia);
    setTxt('infoOP',         d.id_master || d.OP || d.lote || d.op);

    const cantEl = document.getElementById('infoCantidadVal') || document.getElementById('infoCantidad');
    if (cantEl) {
        if (d.cantidad) {
            cantEl.textContent = `${Number(d.cantidad).toLocaleString()}`;
            cantEl.classList.remove('info-value--pendiente');
        } else {
            cantEl.innerHTML = '<span class="info-pendiente-badge">Pendiente de actualización</span>';
            cantEl.classList.add('info-value--pendiente');
        }
    }

    // ── Validación de campos obligatorios de BD ──────────────────────────────
    const camposBD = [
        { val: d.nombre_planta || d.planta,              label: 'Planta' },
        { val: d.id_master || d.OP || d.lote || d.op,   label: 'Orden de Producción' },
    ];
    const faltantes = camposBD.filter(c => !c.val).map(c => c.label);

    const btnConfirmar = document.getElementById('btnConfirmarProducto');

    if (faltantes.length > 0) {
        FormState.bdError = true;
        if (btnConfirmar) btnConfirmar.style.display = 'none';
        Swal.fire({
            icon: 'info',
            title: 'Registro pendiente de actualización',
            html: `Este registro presenta información incompleta en el sistema.<br><br>
                   Por favor contacte a su <strong>gestor de producción</strong> para que actualice los datos antes de continuar.`,
            confirmButtonText: 'Entendido',
            confirmButtonColor: '#3b82f6',
            allowOutsideClick: false,
        });
    } else {
        FormState.bdError = false;
        if (btnConfirmar) {
            btnConfirmar.style.display = '';
            btnConfirmar.disabled = false;
            btnConfirmar.classList.remove('btn-disabled-bd');
        }
    }
    // ────────────────────────────────────────────────────────────────────────

    const rows = [
        { el: 'infoProceso', row: 'infoProcesoRow', val: d.proceso },
        { el: 'infoPrenda',  row: 'infoPrendaRow',  val: d.descripcion || d.prenda || d.tipoPrenda },
        { el: 'infoGenero',  row: 'infoGeneroRow',  val: d.genero },
        { el: 'infoCuento',  row: 'infoCuentoRow',  val: d.cuento || d.linea },
        { el: 'infoSalida',  row: 'infoSalidaRow',  val: d.fecha_salida || d.salida, isFecha: true }
    ];

    rows.forEach(r => {
        const el    = document.getElementById(r.el);
        const rowEl = document.getElementById(r.row);
        if (!el || !rowEl) return;
        rowEl.style.display = 'flex';
        if (r.val) {
            el.innerHTML = r.isFecha ? formatFechaLarga(r.val) : r.val;
            el.classList.remove('info-value--pendiente');
        } else {
            el.innerHTML = '<span class="info-pendiente-badge">Pendiente de actualización</span>';
            el.classList.add('info-value--pendiente');
        }
    });

    // Chip encima del info-card
    const chipRow = document.getElementById('infoSalidaChipRow');
    const chipEl  = document.getElementById('infoSalidaChip');
    const fechaVal = d.fecha_salida || d.salida;
    if (chipEl && fechaVal) {
        try {
            const fecha = fechaVal.includes('-')
                ? new Date(fechaVal + 'T00:00:00')
                : (() => { const p = fechaVal.split('/'); return new Date(p[2], p[1]-1, p[0]); })();
            const hoy = new Date(); hoy.setHours(0,0,0,0);
            const d2  = new Date(fecha); d2.setHours(0,0,0,0);
            const diff = Math.round((hoy - d2) / 86400000);
            let chip = '', cls = '';
            if (diff === 0)      { chip = 'hoy';                cls = 'fecha-verde'; }
            else if (diff === 1) { chip = 'hace 1 día';         cls = 'fecha-verde'; }
            else if (diff > 0)   { chip = `hace ${diff} días`;  cls = diff > 2 ? 'fecha-rojo' : 'fecha-verde'; }
            else                 { chip = `en ${Math.abs(diff)} días`; cls = 'fecha-verde'; }
            chipEl.innerHTML = `<span class="fecha-chip ${cls}">${chip}</span>`;
            if (chipRow) chipRow.style.display = 'block';
        } catch (_) {
            if (chipRow) chipRow.style.display = 'none';
        }
    } else if (chipRow) {
        chipRow.style.display = 'none';
    }

    // Preconfigurar notificaciones — si ya hay correo registrado NO se muestra, solo el toggle
    const notifToggle       = document.getElementById('notifToggle');
    const notifToggleCard   = document.getElementById('notifToggleCard');
    const notifEmailWrap    = document.getElementById('notifEmailWrap');
    const notifRegistered   = document.getElementById('notifRegisteredWrap');
    const correoInp         = document.getElementById('correoNotificacionInput');

    if (d.planta_correo) {
        // Correo ya existe en BD: guardarlo internamente pero NUNCA mostrarlo
        FormState.correoRegistrado = d.planta_correo;
        if (correoInp) correoInp.value = '';          // limpiar por seguridad
        const estaActivo = d.planta_notificacion === true || d.planta_notificacion === 'true' || d.planta_notificacion === 1;
        FormState.notifyEmail = estaActivo;
        if (notifToggle) notifToggle.checked = estaActivo;
        // Mostrar mensaje de "ya registrado", ocultar input
        notifEmailWrap?.classList.add('hidden');
        if (estaActivo) {
            notifToggleCard?.classList.add('active');
            notifRegistered?.classList.remove('hidden');
        } else {
            notifToggleCard?.classList.remove('active');
            notifRegistered?.classList.add('hidden');
        }
    } else {
        FormState.correoRegistrado = null;
        if (correoInp) correoInp.value = '';
        FormState.notifyEmail = false;
        if (notifToggle) notifToggle.checked = false;
        notifToggleCard?.classList.remove('active');
        notifRegistered?.classList.add('hidden');
        notifEmailWrap?.classList.add('hidden');
    }

    document.getElementById('seccionBusqueda').classList.add('hidden');
    document.getElementById('seccionSeleccionOP').classList.add('hidden');
    document.getElementById('seccionDetalles').classList.remove('hidden');
    updateStepIndicator(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Cargar curva en segundo plano
    _cargarCurvaOP(d);
}

/**
 * Carga la curva de producción (extensiones talla×color×cantidad) de la OP
 * en segundo plano. Al resolverse, actualiza los datalists de las filas de
 * códigos que ya existan en el DOM y cualquier fila nueva usará los datos reales.
 */
async function _cargarCurvaOP(opData) {
    if (!opData) return;
    const op = Number(opData.OP || opData.lote || opData.op) || 0;
    // Priorizar id_productora numérico (lo que la tabla extensiones usa como clave).
    // opData.productora es el NOMBRE (texto). opData.id_productora es el número.
    const idProductora = String(opData.id_productora || '').trim();

    if (!op) return;

    FormState.curvaLoading = true;
    try {
        const exts = await window.npApi.getCurvaOP(op, idProductora);
        FormState.curva = Array.isArray(exts) ? exts : [];
        console.log(`[Curva] OP ${op}: ${FormState.curva.length} extensiones`);
        // Actualizar datalists de filas ya creadas
        _actualizarDatalistsExistentes();
    } catch (err) {
        console.warn('[Curva] Error al cargar curva:', err);
        FormState.curva = [];
    } finally {
        FormState.curvaLoading = false;
    }
}

/**
 * Actualiza los datalists talla/color de filas que ya estén en el DOM
 * cuando la curva llega de forma asíncrona.
 */
function _actualizarDatalistsExistentes() {
    const tallas = getFilteredSizes();
    const colores = getFilteredColores();
    document.querySelectorAll('#codigosList .dynamic-item').forEach(fila => {
        const dlTalla = fila.querySelector('datalist[id^="tallas-"]');
        const dlColor = fila.querySelector('datalist[id^="colores-"]');
        if (dlTalla) dlTalla.innerHTML = tallas.map(t => `<option value="${t}">`).join('');
        if (dlColor) dlColor.innerHTML = colores.map(c => `<option value="${c}">`).join('');
        // Actualizar max de cantidad si hay curva y ya hay talla/color elegidos
        const inputTalla = fila.querySelector('.codigo-talla');
        const inputColor = fila.querySelector('.codigo-color');
        const inputCant = fila.querySelector('.codigo-cantidad');
        if (inputTalla && inputColor && inputCant) {
            _sincronizarMaxCantidad(inputTalla.value, inputColor.value, inputCant);
        }
    });
}

function volverIdentificacion() {
    document.getElementById('seccionSeleccionOP').classList.add('hidden');
    document.getElementById('seccionBusqueda').classList.remove('hidden');
    updateStepIndicator(1);
}

function volverBusqueda() {
    document.getElementById('seccionDetalles').classList.add('hidden');
    if (FormState.isMultiple) {
        document.getElementById('seccionSeleccionOP').classList.remove('hidden');
    } else {
        document.getElementById('seccionBusqueda').classList.remove('hidden');
    }
    updateStepIndicator(1);
}

// ── Paso 2: Confirmar Producto ───────────────────────────────────────────────
function confirmarProducto() {
    if (FormState.bdError) return; // bloqueo server-side también
    document.getElementById('seccionDetalles').classList.add('hidden');
    document.getElementById('seccionNovedadDetalles').classList.remove('hidden');
    updateStepIndicator(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function volverConfirmacion() {
    document.getElementById('seccionNovedadDetalles').classList.add('hidden');
    document.getElementById('seccionDetalles').classList.remove('hidden');
    updateStepIndicator(2);
}

// ── Paso 3: Detalles de la Novedad ──────────────────────────────────────────
function handleAreaChange(e) {
    const area = e.target.value;
    const tipoGroup = document.getElementById('tipoNovedadGroup');
    const cantidadGroup = document.getElementById('cantidadNormalGroup');
    const cantidadInput = document.getElementById('cantidadNormal');

    const descBadge = document.getElementById('descripcionBadge');
    if (descBadge) {
        if (area === 'DISEÑO' || area === 'OTROS') {
            descBadge.outerHTML = '<span id="descripcionBadge" class="required-badge" style="background:#fce8e6; color:#d93025; padding: 2px 8px; border-radius: 12px; font-size:0.65rem; font-weight:600; text-transform:uppercase; margin-left: 8px;">Obligatorio</span>';
        } else {
            descBadge.outerHTML = '<span id="descripcionBadge" class="optional-badge">Opcional</span>';
        }
    }

    if (cantidadInput) {
        cantidadInput.readOnly = false;
        cantidadInput.value = '';
    }

    ['tipoInsumoGroup', 'tipoCorteGroup', 'tipoTelasGroup', 'tipoCodigosGroup', 'cantidadNormalGroup'].forEach(id => {
        document.getElementById(id).classList.add('hidden');
    });

    if (!area) {
        tipoGroup.classList.add('hidden');
        return;
    }

    hideError(e.target, document.getElementById('areaError'));

    if (area === 'OTROS' || area === 'DISEÑO') {
        tipoGroup.classList.add('hidden');
        if (area === 'OTROS') {
            cantidadGroup.classList.remove('hidden', 'field-locked');
        } else if (area === 'DISEÑO') {
            cantidadGroup.classList.remove('hidden', 'field-locked');
            if (cantidadInput) {
                cantidadInput.value = FormState.opData ? FormState.opData.cantidad : 0;
                cantidadInput.readOnly = true;
            }
        }
    } else {
        tipoGroup.classList.remove('hidden', 'field-locked');
    }

    const specificGroups = {
        'INSUMOS': 'tipoInsumoGroup',
        'CORTE': 'tipoCorteGroup',
        'TELAS': 'tipoTelasGroup',
        'CODIGOS': 'tipoCodigosGroup'
    };

    if (specificGroups[area]) {
        const group = document.getElementById(specificGroups[area]);
        group.classList.remove('hidden', 'field-locked');

        const listId = area.toLowerCase() + 'List';
        if (document.getElementById(listId).children.length === 0) {
            if (area === 'INSUMOS') agregarFilaInsumo();
            else if (area === 'CORTE') agregarFilaCorte();
            else if (area === 'TELAS') agregarFilaTela();
            else if (area === 'CODIGOS') handleCodigosTipoChange();
        }
    }
}

function handleTipoNovedadChange(e) {
    if (e.target.value) {
        hideError(e.target, document.getElementById('tipoError'));
    }
}

// ── Filas Dinámicas ────────────────────────────────────────────────────────────
function agregarFilaInsumo() {
    _crearFilaDinamica(INSUMOS_OPCIONES, 'insumosList', '_eliminarFilaInsumo');
}
window._eliminarFilaInsumo = function(btn) {
    _eliminarFilaDinamica(btn, 'insumosList');
};

function agregarFilaCorte() {
    _crearFilaDinamica(CORTE_OPCIONES, 'corteList', '_eliminarFilaCorte');
}
window._eliminarFilaCorte = function(btn) {
    _eliminarFilaDinamica(btn, 'corteList');
};

function agregarFilaTela() {
    _crearFilaDinamica(TELAS_OPCIONES, 'telasList', '_eliminarFilaTela');
}
window._eliminarFilaTela = function(btn) {
    _eliminarFilaDinamica(btn, 'telasList');
};

function _crearFilaDinamica(opciones, listId, removeFn) {
    const lista = document.getElementById(listId);
    const fila = document.createElement('div');
    fila.className = 'dynamic-item';

    const id = Date.now() + Math.random().toString(36).substr(2, 4);
    fila.innerHTML = `
        <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Tipo <span class="required">*</span></label>
            <div class="input-wrapper custom-dropdown-wrapper">
                <i class="fas fa-tag input-icon"></i>
                <input type="text" class="form-control item-tipo" placeholder="Seleccione..." list="list-${id}">
                <datalist id="list-${id}">
                    ${opciones.map(opt => `<option value="${opt}">`).join('')}
                </datalist>
            </div>
        </div>
        <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Cantidad <span class="required">*</span></label>
            <div class="dynamic-item-cantidad-row">
                <div class="input-wrapper" style="flex:1;">
                    <i class="fas fa-hashtag input-icon"></i>
                    <input type="number" class="form-control item-cantidad" min="1" placeholder="0">
                </div>
                <button type="button" class="btn-remove-item" onclick="${removeFn}(this)">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        </div>
    `;
    lista.appendChild(fila);
    aplicarValidacionInputsNumericos();
}

function _eliminarFilaDinamica(btn, listId) {
    const lista = document.getElementById(listId);
    if (lista.children.length > 1) {
        btn.closest('.dynamic-item').remove();
    } else {
        Swal.fire({
            icon: 'warning',
            title: 'Atención',
            text: 'Debes incluir al menos un elemento en el reporte.',
            confirmButtonColor: '#667eea'
        });
    }
}
window._eliminarFilaDinamica = _eliminarFilaDinamica;

function handleCodigosTipoChange() {
    const tipo = document.getElementById('codigosTipoSolicitud').value;
    const loteGroup = document.getElementById('codigosLoteCompletoGroup');
    const unidadesGroup = document.getElementById('codigosUnidadesGroup');

    if (tipo === 'LOTE_COMPLETO') {
        loteGroup.classList.remove('hidden');
        unidadesGroup.classList.add('hidden');
        document.getElementById('codigosCantidadTotal').value = FormState.opData ? FormState.opData.cantidad : 0;
    } else if (tipo === 'UNIDADES') {
        loteGroup.classList.add('hidden');
        unidadesGroup.classList.remove('hidden');
        if (document.getElementById('codigosList').children.length === 0) {
            agregarFilaCodigo();
        }
    }
}

/**
 * Devuelve las tallas disponibles.
 * PRIORIDAD: tallas reales de la curva de la OP → filtrado por género/prenda → lista genérica.
 * Idéntico al comportamiento de NovedadesSubForm._updateFilteredSizes() en la app principal.
 */
function getFilteredSizes() {
    // PRIORIDAD 1: curva real de la OP
    if (Array.isArray(FormState.curva) && FormState.curva.length > 0) {
        const tallasReales = [...new Set(
            FormState.curva.map(e => String(e.talla || '').toUpperCase().trim()).filter(Boolean)
        )];
        if (tallasReales.length > 0) return tallasReales;
    }

    // PRIORIDAD 2: filtrado por género/prenda del lote
    if (!FormState.opData) return CODIGOS_TALLAS_LIST;
    const prenda = (FormState.opData.prenda || '').toUpperCase();
    const genero = (FormState.opData.genero || '').toUpperCase();
    let sizes = [...CODIGOS_TALLAS_LIST];

    if (genero.includes('BEBE')) {
        sizes = sizes.filter(s => s.includes('M') || s === 'UNICA');
    } else if (genero.includes('NIÑ')) {
        sizes = sizes.filter(s => {
            const n = parseInt(s);
            return (!isNaN(n) && n <= 18) || s === 'UNICA';
        });
    } else if (genero.includes('HOMBRE') || genero.includes('MUJER')) {
        sizes = sizes.filter(s => {
            const n = parseInt(s);
            return isNaN(n) || n >= 28;
        });
    }

    if (prenda.includes('CALZADO')) {
        sizes = sizes.filter(s => !isNaN(parseInt(s)) && parseInt(s) >= 20);
    } else if (prenda.includes('JEAN') || prenda.includes('PANTALON')) {
        sizes = sizes.filter(s => !isNaN(parseInt(s)));
    } else if (prenda.includes('CAMISA') || prenda.includes('CAMISETA') || prenda.includes('POLO')) {
        sizes = sizes.filter(s => isNaN(parseInt(s)) || s === 'UNICA');
    }

    return sizes.length > 0 ? sizes : CODIGOS_TALLAS_LIST;
}

/**
 * Devuelve los colores disponibles.
 * PRIORIDAD: colores reales de la curva → lista genérica completa.
 * Idéntico a NovedadesSubForm._updateFilteredColores() en la app principal.
 */
function getFilteredColores() {
    if (Array.isArray(FormState.curva) && FormState.curva.length > 0) {
        const coloresReales = [...new Set(
            FormState.curva.map(e => String(e.color || '').toUpperCase().trim()).filter(Boolean)
        )];
        if (coloresReales.length > 0) return coloresReales;
    }
    return CODIGOS_COLORES_LIST;
}

/**
 * Ajusta el max y placeholder del input de cantidad según la curva.
 * Si hay curva, busca la extensión talla+color y usa esa cantidad como límite.
 * @param {string} talla
 * @param {string} color
 * @param {HTMLInputElement} inputCant
 */
function _sincronizarMaxCantidad(talla, color, inputCant) {
    if (!inputCant) return;
    const tallaUp = String(talla || '').toUpperCase().trim();
    const colorUp = String(color || '').toUpperCase().trim();
    if (tallaUp && colorUp && Array.isArray(FormState.curva) && FormState.curva.length > 0) {
        const ext = FormState.curva.find(e =>
            String(e.talla || '').toUpperCase().trim() === tallaUp &&
            String(e.color || '').toUpperCase().trim() === colorUp
        );
        if (ext && Number(ext.cantidad) > 0) {
            inputCant.max = Number(ext.cantidad);
            inputCant.placeholder = `Máx: ${Number(ext.cantidad).toLocaleString()}`;
            return;
        }
    }
    // Sin curva: usar cantidad total del lote como límite
    const maximo = FormState.opData ? (Number(FormState.opData.cantidad) || 0) : 0;
    if (maximo > 0) {
        inputCant.max = maximo;
        inputCant.placeholder = `Máx: ${maximo.toLocaleString()}`;
    } else {
        inputCant.removeAttribute('max');
        inputCant.placeholder = '0';
    }
}

function agregarFilaCodigo() {
    const lista = document.getElementById('codigosList');
    const fila = document.createElement('div');
    fila.className = 'dynamic-item three-cols';

    const id = Date.now() + Math.random().toString(36).substr(2, 5);
    const tallas = getFilteredSizes();
    const colores = getFilteredColores();

    fila.innerHTML = `
        <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Talla <span class="required">*</span></label>
            <div class="input-wrapper custom-dropdown-wrapper">
                <i class="fas fa-ruler input-icon"></i>
                <input type="text" class="form-control codigo-talla" placeholder="Talla..." list="tallas-${id}" required autocomplete="off">
                <datalist id="tallas-${id}">
                    ${tallas.map(t => `<option value="${t}">`).join('')}
                </datalist>
            </div>
        </div>
        <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Color <span class="required">*</span></label>
            <div class="input-wrapper custom-dropdown-wrapper">
                <i class="fas fa-palette input-icon"></i>
                <input type="text" class="form-control codigo-color" placeholder="Color..." list="colores-${id}" required autocomplete="off">
                <datalist id="colores-${id}">
                    ${colores.map(c => `<option value="${c}">`).join('')}
                </datalist>
            </div>
        </div>
        <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Cantidad <span class="required">*</span></label>
            <div class="dynamic-item-cantidad-row">
                <div class="input-wrapper" style="flex:1;">
                    <i class="fas fa-hashtag input-icon"></i>
                    <input type="number" class="form-control codigo-cantidad" min="1" placeholder="0" required>
                </div>
                <button type="button" class="btn-remove-item" onclick="_eliminarFilaDinamica(this, 'codigosList')">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        </div>
    `;
    lista.appendChild(fila);

    const inputTalla = fila.querySelector('.codigo-talla');
    const inputColor = fila.querySelector('.codigo-color');
    const inputCantidad = fila.querySelector('.codigo-cantidad');

    // Cantidad inicial: usar total del lote como límite máximo
    _sincronizarMaxCantidad('', '', inputCantidad);

    // Cuando el usuario elige talla o color, ajustar el máximo según la curva
    const onTallaColorChange = () => {
        _sincronizarMaxCantidad(inputTalla.value, inputColor.value, inputCantidad);
    };
    inputTalla.addEventListener('change', onTallaColorChange);
    inputTalla.addEventListener('input', onTallaColorChange);
    inputColor.addEventListener('change', onTallaColorChange);
    inputColor.addEventListener('input', onTallaColorChange);

    aplicarValidacionInputsNumericos();
}

// ── Paso 4: Imagen, Descripción y Notificaciones ──────────────────────────────
function validateDescripcion(required = false) {
    const desc = document.getElementById('descripcion');
    const err  = document.getElementById('descripcionError');
    const val  = desc.value.trim();
    if (required && val.length === 0) {
        showError(desc, err, 'La descripción es obligatoria para esta área');
        return false;
    }
    if (val.length > 0 && val.length < 10) {
        showError(desc, err, 'La descripción debe tener al menos 10 caracteres');
        return false;
    }
    hideError(desc, err);
    return true;
}

function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) procesarArchivo(file);
}

function handleFileDrop(e) {
    e.preventDefault();
    document.querySelector('.file-upload-label')?.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file) procesarArchivo(file);
}

function procesarArchivo(file) {
    const err = document.getElementById('imagenError');
    const preview = document.getElementById('filePreview');
    const validTypes = ['image/jpeg', 'image/png', 'image/gif'];

    if (!validTypes.includes(file.type)) {
        showError(document.getElementById('imagen'), err, 'Solo se permiten imágenes JPG, PNG o GIF');
        return;
    }
    if (file.size > 5 * 1024 * 1024) {
        showError(document.getElementById('imagen'), err, 'La imagen no debe superar los 5MB');
        return;
    }

    hideError(document.getElementById('imagen'), err);
    FormState.selectedFile = file;

    const reader = new FileReader();
    reader.onload = (e) => {
        preview.innerHTML = `
            <div class="file-preview-item">
                <img src="${e.target.result}" alt="Preview">
                <button type="button" class="btn-remove-preview" onclick="removerImagen()">&times;</button>
            </div>
        `;
        preview.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
}

window.removerImagen = function() {
    FormState.selectedFile = null;
    document.getElementById('imagen').value = '';
    document.getElementById('filePreview').innerHTML = '';
    document.getElementById('filePreview').classList.add('hidden');
};

function compressImage(file) {
    return new Promise((resolve) => {
        const fallbackReader = () => {
            const r = new FileReader();
            r.onload = () => resolve(r.result);
            r.onerror = () => resolve(null);
            r.readAsDataURL(file);
        };

        try {
            const img = new Image();
            const url = URL.createObjectURL(file);
            img.onload = () => {
                URL.revokeObjectURL(url);
                const MAX = 1200;
                let w = img.width, h = img.height;
                if (w > MAX || h > MAX) {
                    if (w > h) {
                        h = Math.round(h * MAX / w);
                        w = MAX;
                    } else {
                        w = Math.round(w * MAX / h);
                        h = MAX;
                    }
                }
                const c = document.createElement('canvas');
                c.width = w; c.height = h;
                const ctx = c.getContext('2d');
                ctx.fillStyle = '#fff'; ctx.fillRect(0,0,w,h);
                ctx.drawImage(img, 0, 0, w, h);
                c.toBlob(blob => {
                    if (!blob) return fallbackReader();
                    const r = new FileReader();
                    r.onload = () => resolve(r.result);
                    r.onerror = fallbackReader;
                    r.readAsDataURL(blob);
                }, 'image/jpeg', 0.75);
            };
            img.onerror = fallbackReader;
            img.src = url;
        } catch (_) {
            fallbackReader();
        }
    });
}

function continuarAdicional() {
    const area     = document.getElementById('area').value;
    const tipo     = document.getElementById('tipoNovedad').value;
    let   hayError = false;

    // ── 1. Área ──────────────────────────────────────────────────────────────
    if (!area) {
        showError(document.getElementById('area'), document.getElementById('areaError'), 'Selecciona un área');
        hayError = true;
    }

    // ── 2. Tipo de novedad (cuando aplica) ───────────────────────────────────
    if (!hayError && area !== 'OTROS' && area !== 'DISEÑO' && !tipo) {
        showError(document.getElementById('tipoNovedad'), document.getElementById('tipoError'), 'Selecciona un tipo de novedad');
        hayError = true;
    }

    // ── 3. Campos dinámicos (INSUMOS / CORTE / TELAS) ───────────────────────
    const listasSimples = {
        INSUMOS: 'insumosList',
        CORTE:   'corteList',
        TELAS:   'telasList',
    };

    if (!hayError && listasSimples[area]) {
        const filas = document.querySelectorAll(`#${listasSimples[area]} .dynamic-item`);
        filas.forEach((fila, idx) => {
            const inputTipo = fila.querySelector('.item-tipo');
            const inputCant = fila.querySelector('.item-cantidad');

            if (!inputTipo.value.trim()) {
                _marcarDynError(inputTipo, `Fila ${idx + 1}: selecciona un tipo`);
                hayError = true;
            } else {
                _limpiarDynError(inputTipo);
            }

            if (!inputCant.value.trim() || Number(inputCant.value) < 1) {
                _marcarDynError(inputCant, `Fila ${idx + 1}: ingresa una cantidad válida`);
                hayError = true;
            } else {
                _limpiarDynError(inputCant);
            }
        });
    }

    // ── 4. Códigos ───────────────────────────────────────────────────────────
    if (!hayError && area === 'CODIGOS') {
        const tipoSolicitud = document.getElementById('codigosTipoSolicitud').value;
        if (!tipoSolicitud) {
            showError(
                document.getElementById('codigosTipoSolicitud'),
                document.createElement('span'), // fallback silencioso
                'Selecciona el tipo de solicitud'
            );
            Swal.fire({ icon: 'warning', title: 'Atención', text: 'Selecciona el tipo de solicitud de códigos.', confirmButtonColor: '#667eea' });
            hayError = true;
        } else if (tipoSolicitud === 'UNIDADES') {
            const filas = document.querySelectorAll('#codigosList .dynamic-item');
            filas.forEach((fila, idx) => {
                const inputTalla = fila.querySelector('.codigo-talla');
                const inputColor = fila.querySelector('.codigo-color');
                const inputCant  = fila.querySelector('.codigo-cantidad');

                if (!inputTalla.value.trim()) {
                    _marcarDynError(inputTalla, `Fila ${idx + 1}: ingresa la talla`);
                    hayError = true;
                } else { _limpiarDynError(inputTalla); }

                if (!inputColor.value.trim()) {
                    _marcarDynError(inputColor, `Fila ${idx + 1}: ingresa el color`);
                    hayError = true;
                } else { _limpiarDynError(inputColor); }

                if (!inputCant.value.trim() || Number(inputCant.value) < 1) {
                    _marcarDynError(inputCant, `Fila ${idx + 1}: ingresa una cantidad válida`);
                    hayError = true;
                } else { _limpiarDynError(inputCant); }
            });
        }
    }

    // ── 5. Cantidad normal (OTROS / DISEÑO) ──────────────────────────────────
    if (!hayError && (area === 'OTROS')) {
        const cantInput = document.getElementById('cantidadNormal');
        const cantErr   = document.getElementById('cantidadError');
        if (!cantInput.value.trim() || Number(cantInput.value) < 1) {
            showError(cantInput, cantErr, 'Ingresa una cantidad válida');
            hayError = true;
        }
    }

    if (hayError) {
        // Scroll al primer error visible
        const primerError = document.querySelector(
            '.form-control.error, .dynamic-item .dyn-error-msg'
        );
        if (primerError) primerError.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }

    document.getElementById('seccionNovedadDetalles').classList.add('hidden');
    document.getElementById('seccionAdicional').classList.remove('hidden');
    updateStepIndicator(4);
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ── Helpers de error para campos dinámicos ────────────────────────────────────
function _marcarDynError(input, msg) {
    input.classList.add('error');
    // El mensaje va en el form-group (padre del input-wrapper), NO dentro del input-wrapper
    const formGroup = input.closest('.form-group') || input.parentElement;
    let errEl = formGroup.querySelector('.dyn-error-msg');
    if (!errEl) {
        errEl = document.createElement('span');
        errEl.className = 'dyn-error-msg';
        formGroup.appendChild(errEl);
    }
    errEl.textContent = msg;
    errEl.style.display = 'block';
    // Agitar visualmente la fila y auto-limpiar la clase al terminar
    const fila = input.closest('.dynamic-item');
    if (fila) {
        fila.classList.remove('dyn-shake');
        void fila.offsetWidth; // reflow para reiniciar animación
        fila.classList.add('dyn-shake');
        fila.addEventListener('animationend', () => fila.classList.remove('dyn-shake'), { once: true });
    }
}

function _limpiarDynError(input) {
    input.classList.remove('error');
    const formGroup = input.closest('.form-group') || input.parentElement;
    const errEl = formGroup.querySelector('.dyn-error-msg');
    if (errEl) errEl.style.display = 'none';
}

// Limpiar errores dinámicos al escribir
document.addEventListener('input', e => {
    if (e.target.matches('.item-tipo, .item-cantidad, .codigo-talla, .codigo-color, .codigo-cantidad')) {
        _limpiarDynError(e.target);
    }
});

function volverDetalles() {
    document.getElementById('seccionAdicional').classList.add('hidden');
    document.getElementById('seccionNovedadDetalles').classList.remove('hidden');
    updateStepIndicator(3);
}

// ── Submit Formulario ─────────────────────────────────────────────────────────
async function handleSubmit(e) {
    e.preventDefault();
    if (FormState.isSubmitting) return;

    const area = document.getElementById('area').value;
    const esObligatoriaDesc = (area === 'OTROS');
    if (!validateDescripcion(esObligatoriaDesc)) return;

    let correoNotif = null;
    if (FormState.notifyEmail) {
        if (FormState.correoRegistrado) {
            // Correo ya registrado en BD — usarlo internamente sin re-validar ni re-mostrar
            correoNotif = FormState.correoRegistrado;
        } else {
            const emailInp = document.getElementById('correoNotificacionInput');
            const emailVal = emailInp?.value.trim();
            const emailErr = document.getElementById('correoNotifError');
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailVal || !emailRegex.test(emailVal)) {
                showError(emailInp, emailErr, 'Ingresa un correo electrónico válido');
                emailInp?.focus();
                return;
            }
            hideError(emailInp, emailErr);
            correoNotif = emailVal;
        }
    }

    const btnSubmit = document.getElementById('btnSubmit');
    FormState.isSubmitting = true;
    btnSubmit.disabled = true;
    btnSubmit.innerHTML = '<div class="spinner"></div><span>Enviando reporte...</span>';

    try {
        let imagenBase64 = null;
        if (FormState.selectedFile) {
            imagenBase64 = await compressImage(FormState.selectedFile);
        }

        const area = document.getElementById('area').value;
        const tipoNovedad = document.getElementById('tipoNovedad').value || 'FALTANTE';
        const d = FormState.opData || {};

        let items = [];
        let cantidadTotal = 0;

        if (area === 'INSUMOS') {
            document.querySelectorAll('#insumosList .dynamic-item').forEach(r => {
                const tipo = r.querySelector('.item-tipo').value.trim();
                const cant = Number(r.querySelector('.item-cantidad').value.trim()) || 0;
                items.push({ tipo, cantidad: cant });
                cantidadTotal += cant;
            });
        } else if (area === 'CORTE') {
            document.querySelectorAll('#corteList .dynamic-item').forEach(r => {
                const tipo = r.querySelector('.item-tipo').value.trim();
                const cant = Number(r.querySelector('.item-cantidad').value.trim()) || 0;
                items.push({ tipo, cantidad: cant });
                cantidadTotal += cant;
            });
        } else if (area === 'TELAS') {
            document.querySelectorAll('#telasList .dynamic-item').forEach(r => {
                const tipo = r.querySelector('.item-tipo').value.trim();
                const cant = Number(r.querySelector('.item-cantidad').value.trim()) || 0;
                items.push({ tipo, cantidad: cant });
                cantidadTotal += cant;
            });
        } else if (area === 'CODIGOS') {
            const reqType = document.getElementById('codigosTipoSolicitud').value;
            if (reqType === 'LOTE_COMPLETO') {
                cantidadTotal = Number(d.cantidad) || 0;
                items.push({ tipo: 'LOTE COMPLETO', cantidad: cantidadTotal });
            } else {
                document.querySelectorAll('#codigosList .dynamic-item').forEach(r => {
                    const talla = r.querySelector('.codigo-talla').value.trim();
                    const color = r.querySelector('.codigo-color').value.trim();
                    const cant = Number(r.querySelector('.codigo-cantidad').value.trim()) || 0;
                    items.push({ talla, color, cantidad: cant });
                    cantidadTotal += cant;
                });
            }
        } else {
            cantidadTotal = Number(document.getElementById('cantidadNormal').value.trim()) || 1;
        }

        const payload = {
            op: d.id_master || d.OP || d.lote || d.op,
            planta: d.nombre_planta || d.planta,
            referencia: d.referencia,
            proceso: d.proceso,
            prenda: d.descripcion || d.prenda,
            genero: d.genero,
            cuento: d.cuento || d.linea,
            salida: d.fecha_salida || d.salida,
            productora: d.productora,
            nombre_productora: d.nombre_productora,
            id_productora: d.id_productora,
            cantidad_total: d.cantidad || 0,
            area,
            tipo_novedad: tipoNovedad,
            cantidad: cantidadTotal,
            items,
            descripcion: document.getElementById('descripcion').value.trim(),
            imagen: imagenBase64,
            notificacion: FormState.notifyEmail,
            correo_notificacion: correoNotif
        };

        const result = await window.npApi.submitNovedad(payload);

        if (result.success) {
            document.getElementById('seccionAdicional').classList.add('hidden');
            document.getElementById('seccionExito').classList.remove('hidden');
            document.getElementById('novedadIdDisplay').textContent = result.id_novedad || 'NOV-REGISTRADA';
            updateStepIndicator(5);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            throw new Error(result.error || 'No se pudo guardar la novedad');
        }
    } catch (err) {
        console.error('Error al enviar:', err);
        Swal.fire({
            icon: 'error',
            title: 'Error al Enviar',
            text: err.message || 'Ocurrió un problema al registrar la novedad. Por favor intenta de nuevo.',
            confirmButtonColor: '#667eea'
        });
    } finally {
        FormState.isSubmitting = false;
        btnSubmit.disabled = false;
        btnSubmit.innerHTML = '<i class="fas fa-paper-plane"></i> <span>Enviar Reporte</span>';
    }
}

function resetFormulario() {
    FormState.currentStep = 1;
    FormState.opData = null;
    FormState.isMultiple = false;
    FormState.selectedFile = null;
    FormState.isSubmitting = false;
    FormState.isSearching = false;
    FormState.notifyEmail = false;

    document.getElementById('novedadForm').reset();
    removerImagen();

    const notifToggle = document.getElementById('notifToggle');
    if (notifToggle) notifToggle.checked = false;
    document.getElementById('notifToggleCard')?.classList.remove('active');
    document.getElementById('notifEmailWrap')?.classList.add('hidden');

    document.getElementById('insumosList').innerHTML = '';
    document.getElementById('corteList').innerHTML = '';
    document.getElementById('telasList').innerHTML = '';
    document.getElementById('codigosList').innerHTML = '';

    document.getElementById('seccionExito').classList.add('hidden');
    document.getElementById('seccionAdicional').classList.add('hidden');
    document.getElementById('seccionNovedadDetalles').classList.add('hidden');
    document.getElementById('seccionDetalles').classList.add('hidden');
    document.getElementById('seccionSeleccionOP').classList.add('hidden');
    document.getElementById('seccionBusqueda').classList.remove('hidden');

    updateStepIndicator(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
}
