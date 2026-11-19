/**
 * Entidad de Dominio: Aprobación de Establecimiento (Planta / Taller Anexo)
 *
 * Fila de la tabla `aprobaciones` de Supabase:
 *   id_aprobacion: 'APR{YYYYMMDD}-{N}' lo genera la Edge Function /formularios
 *   cc_nit · nombre_planta · tipo_visita · correo_planta · correo_auditor
 *   telefono · id_productora · productora (nombre) · auditor · operarios
 *   maquinaria (jsonb) · horarios (jsonb) · direccion · departamento · ciudad
 *   tejido · fuerte · localizacion · comuna · barrio · estado · fecha_hora
 *   comentarios · firma_svg · soporte
 *
 * Se aceptan alias legacy (idPlantaAnexo, plantaAnexo, correo, emailUsuario)
 * para no romper llamadas previas.
 *
 * JS puro: sin DOM, sin Supabase.
 */
export class Aprobacion {
    /** Nombres de los días según el número usado por el legacy (1=Lunes ... 7=Domingo). */
    static DIAS_SEMANA = Object.freeze({
        1: 'Lunes',
        2: 'Martes',
        3: 'Miércoles',
        4: 'Jueves',
        5: 'Viernes',
        6: 'Sábado',
        7: 'Domingo'
    });

    /** Estados válidos de la aprobación. */
    static ESTADOS = Object.freeze(['APROBADO', 'RECHAZADO']);

    /** Tipo de visita que identifica a este formulario en la tabla `aprobaciones`. */
    static TIPO_VISITA = 'APROBACION';

    /**
     * @param {Object} [data]
     * @param {number|string} [data.idPlantaAnexo]  NIT o cédula del establecimiento
     * @param {string} [data.plantaAnexo]           Nombre de la planta / taller
     * @param {string} [data.tipoVisita]            Por defecto 'APROBACION'
     * @param {string} [data.correo]                Correo de contacto
     * @param {string} [data.emailUsuario]          Correo del usuario que aprueba
     * @param {number|string} [data.telefono]       Celular (10 dígitos, inicia en 3)
     * @param {number|string} [data.idProductora] Valor numérico (columna id_productora)
 * @param {string} [data.productora] Nombre de la productora (columna productora)
 * @param {string} [data.auditor] Nombre del auditor (columna auditor)
     * @param {number|string} [data.operarios]      Número de operarios
     * @param {Array<{tipo:string,cantidad:number}>} [data.maquinaria]
     * @param {Object} [data.horarios]              { inicio, fin, dias:number[], desayuno, almuerzo }
     * @param {string} [data.direccion]
     * @param {string} [data.departamento]
     * @param {string} [data.ciudad]
     * @param {number|string} [data.comuna]
     * @param {string} [data.barrio]
     * @param {Array<string>} [data.tejido]         ['PLANO','PUNTO','INDIGO']
     * @param {Array<string>} [data.fuerte]         Tipos de prenda
     * @param {string} [data.localizacion]          "lat,lng"
     * @param {string} [data.estado]                APROBADO | RECHAZADO
     * @param {string} [data.fechaHora]             datetime-local del navegador
     * @param {string} [data.comentarios]
     * @param {string} [data.firmaSvg]             SVG de la firma (texto `<svg>...`)
     * @param {string} [data.soporte]               URL/ruta de evidencia ya subida
     * @param {Array<Object>} [data.fotos]          Evidencias { base64, mimeType, fileName }
     */
    constructor(data = {}) {
        // cc_nit: NIT o cédula del establecimiento (antes id_planta_anexo; se
        // acepta el alias legacy y string con separadores por compatibilidad).
        this.ccNit = Aprobacion._toInt(String(data.ccNit ?? data.idPlantaAnexo ?? '').replace(/\./g, ''));
        this.nombrePlanta = Aprobacion._toText(data.nombrePlanta ?? data.plantaAnexo);
        this.tipoVisita = Aprobacion._toText(data.tipoVisita) || Aprobacion.TIPO_VISITA;
        this.correoPlanta = Aprobacion._toText(data.correoPlanta ?? data.correo) || null;
        this.correoAuditor = Aprobacion._toText(data.correoAuditor ?? data.emailUsuario) || null;
        this.telefono = Aprobacion._toInt(data.telefono);
        // productora guarda el NOMBRE (texto) y id_productora el valor numérico
        this.idProductora = Aprobacion._toInt(data.idProductora);
        this.productora = Aprobacion._toText(data.productora) || null;
        this.auditor = Aprobacion._toText(data.auditor) || null;
        this.operarios = Aprobacion._toIntOpcional(data.operarios);

        this.maquinaria = Array.isArray(data.maquinaria) ? data.maquinaria.filter(Boolean) : [];
        this.fuerte = Array.isArray(data.fuerte) ? data.fuerte.filter(Boolean) : [];
        this.tejido = Array.isArray(data.tejido) ? data.tejido.filter(Boolean) : [];
        this.horarios = Aprobacion._normalizarHorarios(data.horarios);

        this.direccion = Aprobacion._toText(data.direccion) || null;
        this.departamento = Aprobacion._toText(data.departamento) || null;
        this.ciudad = Aprobacion._toText(data.ciudad) || null;
        this.comuna = Aprobacion._toIntOpcional(data.comuna);
        this.barrio = Aprobacion._toText(data.barrio) || null;
        this.localizacion = Aprobacion._toText(data.localizacion) || null;

        this.estado = (Aprobacion._toText(data.estado) || '').toUpperCase();
        this.fechaHora = Aprobacion._toText(data.fechaHora) || null;
        this.comentarios = Aprobacion._toText(data.comentarios) || null;
        this.firmaSvg = Aprobacion._toText(data.firmaSvg) || null;
        this.soporte = Aprobacion._toText(data.soporte) || '';
        this.fotos = Array.isArray(data.fotos) ? data.fotos : [];
    }

    /** true cuando la aprobación cumple TODAS las reglas del formulario legacy. */
    get esValida() {
        return this.validar().length === 0;
    }

    /**
     * Reglas de validación portadas del legacy (cada Swal.fire de `aprobacion.js`).
     * @returns {string[]} Lista de mensajes de error (vacía si es válida)
     */
    validar() {
        const errores = [];

        if (!this.ccNit) {
            errores.push('Debe ingresar el NIT o cédula del establecimiento.');
        }
        if (!this.nombrePlanta) {
            errores.push('Debe ingresar el nombre de la planta o taller.');
        }
        if (!this.idProductora) {
            errores.push('Debe seleccionar la productora.');
        }
        if (!this.productora) {
            errores.push('Se requiere el nombre de la productora.');
        }
        if (!this.auditor) {
            errores.push('Se requiere el nombre del auditor.');
        }
        if (!this.telefono) {
            errores.push('Debe ingresar el teléfono.');
        } else if (String(this.telefono).length !== 10) {
            errores.push('El teléfono debe tener exactamente 10 dígitos.');
        } else if (!String(this.telefono).startsWith('3')) {
            errores.push('El teléfono debe iniciar con el número 3.');
        }
        if (!this.direccion) {
            errores.push('Debe ingresar la dirección.');
        }
        if (!this.estado) {
            errores.push('Debe seleccionar el estado de la aprobación.');
        } else if (!Aprobacion.ESTADOS.includes(this.estado)) {
            errores.push(`El estado debe ser ${Aprobacion.ESTADOS.join(' o ')}.`);
        }
        if (!this.fechaHora) {
            errores.push('Debe registrar la fecha y hora de la aprobación.');
        }
        if (!this.firmaSvg) {
            errores.push('Debe firmar el formulario.');
        } else if (!Aprobacion.esFirmaSvgValida(this.firmaSvg)) {
            errores.push('La firma debe estar en formato SVG.');
        }

        return errores;
    }

    /**
     * Días seleccionados (números) desde el objeto de horarios.
     * En la BD `horarios.dias` guarda el CONTEO (5, 6, 7) por compatibilidad con
     * el legacy; el arreglo vive en `horarios.dias_numeros`.
     * @returns {number[]}
     */
    get diasSeleccionados() {
        const dias = this.horarios?.dias_numeros;
        if (!Array.isArray(dias)) return [];
        return dias.map(d => parseInt(d, 10)).filter(d => !isNaN(d));
    }

    /**
     * Días seleccionados en texto ('Lunes, Martes...'), para mostrar en la UI.
     * @returns {string}
     */
    get diasNombres() {
        return this.diasSeleccionados
            .map(d => Aprobacion.DIAS_SEMANA[d])
            .filter(Boolean)
            .join(', ');
    }

    /**
     * Calcula los minutos netos diarios y semanales del horario, replicando
     * exactamente la aritmética del legacy (`calcularHorarioBtn`).
     * @param {Object} [horario] { inicio, fin, dias:number[]|number, desayuno, almuerzo }
     * @returns {{ valido: boolean, error: string|null, duracionMin: number, minutosDia: number, minutosSemanales: number }}
     */
    static calcularMinutos(horario = {}) {
        const inicio = String(horario.inicio || '');
        const fin = String(horario.fin || '');
        const desayuno = parseInt(horario.desayuno, 10) || 0;
        const almuerzo = parseInt(horario.almuerzo, 10) || 0;
        const dias = Array.isArray(horario.dias)
            ? horario.dias.length
            : (parseInt(horario.dias, 10) || 0);

        if (!inicio || !fin) {
            return { valido: false, error: 'Debe seleccionar hora de inicio y fin.', duracionMin: 0, minutosDia: 0, minutosSemanales: 0 };
        }

        const [hIni, mIni] = inicio.split(':').map(n => parseInt(n, 10) || 0);
        const [hFin, mFin] = fin.split(':').map(n => parseInt(n, 10) || 0);
        const inicioMin = hIni * 60 + mIni;
        const finMin = hFin * 60 + mFin;

        if (finMin <= inicioMin) {
            return { valido: false, error: 'La hora fin debe ser mayor a la hora inicio.', duracionMin: 0, minutosDia: 0, minutosSemanales: 0 };
        }

        const duracionMin = finMin - inicioMin;
        const minutosDia = duracionMin - desayuno - almuerzo;

        if (minutosDia < 0) {
            return {
                valido: false,
                error: 'El tiempo de desayuno y almuerzo no puede ser mayor que la duración del horario.',
                duracionMin,
                minutosDia: 0,
                minutosSemanales: 0
            };
        }

        return {
            valido: true,
            error: null,
            duracionMin,
            minutosDia,
            minutosSemanales: minutosDia * dias
        };
    }

    /**
     * Construye la fila exacta de la tabla `aprobaciones`.
     * Columnas: id_aprobacion lo genera la Edge Function (APR{YYYYMMDD}-{COUNT}).
     * @returns {Object}
     */
    toPayload() {
        return {
            cc_nit: this.ccNit,
            nombre_planta: this.nombrePlanta,
            tipo_visita: this.tipoVisita,
            correo_planta: this.correoPlanta,
            correo_auditor: this.correoAuditor,
            telefono: this.telefono,
            id_productora: this.idProductora,
            productora: this.productora,
            auditor: this.auditor,
            operarios: this.operarios,
            maquinaria: this.maquinaria.length > 0 ? { items: this.maquinaria } : null,
            horarios: this.horarios,
            direccion: this.direccion,
            departamento: this.departamento,
            ciudad: this.ciudad,
            tejido: this.tejido.length > 0 ? this.tejido : null,
            fuerte: this.fuerte.length > 0 ? this.fuerte : null,
            localizacion: this.localizacion,
            comuna: this.comuna,
            barrio: this.barrio,
            estado: this.estado,
            fecha_hora: this.fechaHora,
            comentarios: this.comentarios,
            firma_svg: this.firmaSvg,
            soporte: this.soporte,
            fotos: this.fotos
        };
    }

    /**
     * Normaliza el objeto de horarios al contrato que consume la BD:
     * `dias` = CONTEO (5, 6, 7 — así lo lee el legacy `mis-reportes.js`) y
     * `dias_numeros` = días seleccionados (1=Lunes ... 7=Domingo).
     * @returns {Object|null}
     */
    static _normalizarHorarios(horario) {
        if (!horario || typeof horario !== 'object') return null;

        const crudos = Array.isArray(horario.dias_numeros)
            ? horario.dias_numeros
            : (Array.isArray(horario.dias) ? horario.dias : []);
        const diasNumeros = crudos.map(d => parseInt(d, 10)).filter(d => !isNaN(d));
        const calc = Aprobacion.calcularMinutos({ ...horario, dias: diasNumeros });

        return {
            inicio: Aprobacion._toText(horario.inicio) || null,
            fin: Aprobacion._toText(horario.fin) || null,
            dias: diasNumeros.length,
            dias_numeros: diasNumeros,
            desayuno: parseInt(horario.desayuno, 10) || 0,
            almuerzo: parseInt(horario.almuerzo, 10) || 0,
            minutos_dia: calc.minutosDia,
            minutos_semanales: calc.minutosSemanales
        };
    }

    /**
     * Verifica que la firma sea un SVG válido (texto `<svg ...>...</svg>`),
     * el mismo formato que exporta el legacy `FirmaTaller.getSVG` y que el
     * componente `SignaturePadModal.strokesToSVG`.
     * @param {string} firma
     * @returns {boolean}
     */
    static esFirmaSvgValida(firma) {
        const texto = Aprobacion._toText(firma);
        return texto.startsWith('<svg') && texto.includes('</svg>');
    }

    /** Entero o null (descarta vacíos y caracteres no numéricos). @returns {number|null} */
    static _toInt(value) {
        if (value === null || value === undefined || value === '') return null;
        const n = parseInt(String(value).replace(/[^0-9-]/g, ''), 10);
        return isNaN(n) ? null : n;
    }

    /** Entero para campos opcionales: '' → null. @returns {number|null} */
    static _toIntOpcional(value) {
        if (value === null || value === undefined || value === '') return null;
        return Aprobacion._toInt(value);
    }

    /** Texto recortado ('' si viene nulo). @returns {string} */
    static _toText(value) {
        if (value === null || value === undefined) return '';
        return String(value).trim();
    }
}

