import { escaparHtml, plantillaCuentaDeCobro } from './PlantillaCuentaDeCobro.js';

/**
 * CAPA DE INFRAESTRUCTURA · Adaptador de entrada (driving adapter).
 *
 * Es la frontera con el mundo exterior: recibe el agregado ya construido por el
 * caso de uso, lo dibuja en la página y conecta los eventos de la interfaz con
 * los casos de uso. Es el único lugar del proyecto que conoce el DOM.
 *
 * Dos acciones distintas, cada una con su caso de uso:
 *
 *   Imprimir     → ImprimirCuentaDeCobro (diálogo de impresión del sistema)
 *   Guardar PDF  → GuardarCuentaDeCobroComoPdf (fabrica y descarga el archivo)
 *
 * Además se encarga de que el documento quepa siempre en UNA sola hoja carta:
 * la hoja mide 8.5 x 11 pulgadas y, si el contenido crece (un concepto largo,
 * más requerimientos), encoge el contenido lo justo para no pasar de página.
 */

/** Ancho de una hoja carta en píxeles CSS: 8,5 in x 96 ppp. */
export const ANCHO_CARTA_EN_PX = 816;

/** Espacio libre que se deja a los lados de la hoja en pantallas pequeñas. */
const MARGEN_LATERAL_EN_PX = 32;

/** Etiquetas del botón de PDF: en reposo y mientras se está fabricando. */
const ETIQUETA_PDF = { icono: 'fa-solid fa-file-pdf', texto: 'Guardar PDF' };
const ETIQUETA_PDF_TRABAJANDO = { icono: 'fa-solid fa-circle-notch fa-spin', texto: 'Generando PDF' };

/**
 * Cuánto hay que encoger el contenido para que quepa en el alto disponible.
 * Función pura: se comprueba sin navegador.
 *
 * @param {number} altoDisponible Alto útil de la hoja, en píxeles.
 * @param {number} altoDelContenido Alto real del contenido, en píxeles.
 * @returns {number} 1 si ya cabe; si no, la proporción a la que hay que escalar.
 */
export function escalaQueCabe(altoDisponible, altoDelContenido) {
  if (!esMedidaValida(altoDisponible) || !esMedidaValida(altoDelContenido)) {
    return 1;
  }

  return altoDelContenido <= altoDisponible ? 1 : altoDisponible / altoDelContenido;
}

/**
 * Cuánto hay que encoger la hoja para que quepa en la pantalla. Nunca agranda.
 * Función pura: se comprueba sin navegador.
 *
 * @param {number} anchoDisponible Ancho de la ventana menos los márgenes.
 * @param {number} [anchoDeLaHoja] Ancho real de la hoja, en píxeles.
 * @returns {number} Escala entre 0 y 1.
 */
export function escalaDePantalla(anchoDisponible, anchoDeLaHoja = ANCHO_CARTA_EN_PX) {
  if (!esMedidaValida(anchoDisponible) || !esMedidaValida(anchoDeLaHoja)) {
    return 1;
  }

  return Math.min(1, anchoDisponible / anchoDeLaHoja);
}

/**
 * @param {number} valor
 * @returns {boolean}
 */
function esMedidaValida(valor) {
  return Number.isFinite(valor) && valor > 0;
}

export class CuentaDeCobroVista {
  #raiz;
  #imprimirCuentaDeCobro;
  #guardarCuentaDeCobroComoPdf;
  #cuenta = null;
  #escuchaDeTamanoPuesta = false;

  /**
   * @param {{
   *   raiz: HTMLElement,
   *   imprimirCuentaDeCobro: import('../../aplicacion/ImprimirCuentaDeCobro.js').ImprimirCuentaDeCobro,
   *   guardarCuentaDeCobroComoPdf: import('../../aplicacion/GuardarCuentaDeCobroComoPdf.js').GuardarCuentaDeCobroComoPdf,
   * }} dependencias
   */
  constructor({ raiz, imprimirCuentaDeCobro, guardarCuentaDeCobroComoPdf } = {}) {
    if (!raiz) {
      throw new Error('La vista necesita un elemento raíz donde montar el documento.');
    }
    if (!imprimirCuentaDeCobro) {
      throw new Error('La vista necesita el caso de uso ImprimirCuentaDeCobro.');
    }
    if (!guardarCuentaDeCobroComoPdf) {
      throw new Error('La vista necesita el caso de uso GuardarCuentaDeCobroComoPdf.');
    }

    this.#raiz = raiz;
    this.#imprimirCuentaDeCobro = imprimirCuentaDeCobro;
    this.#guardarCuentaDeCobroComoPdf = guardarCuentaDeCobroComoPdf;
  }

  /**
   * Dibuja la cuenta de cobro, conecta los dos botones y ajusta la hoja.
   * @param {import('../../dominio/CuentaDeCobro.js').CuentaDeCobro} cuenta
   * @returns {void}
   */
  mostrar(cuenta) {
    this.#cuenta = cuenta;
    this.#raiz.innerHTML = plantillaCuentaDeCobro(cuenta);

    this.#conectarAcciones();
    this.#ajustarAlTamanoDeLaHoja();
    this.#escucharCambiosDeTamano();
    this.#ajustarCuandoCarguenLasFuentes();
  }

  /**
   * Muestra un aviso legible cuando algo falla al construir el documento.
   * @param {string} mensaje
   * @returns {void}
   */
  mostrarError(mensaje) {
    this.#raiz.innerHTML = `<div class="aviso aviso-error">
      <strong>No se pudo generar la cuenta de cobro.</strong>
      <p>${escaparHtml(mensaje)}</p>
    </div>`;
  }

  /** @returns {void} */
  #conectarAcciones() {
    const botonImprimir = this.#raiz.querySelector('[data-accion="imprimir"]');
    botonImprimir?.addEventListener('click', () => this.#imprimirCuentaDeCobro.ejecutar());

    const botonPdf = this.#raiz.querySelector('[data-accion="guardar-pdf"]');
    botonPdf?.addEventListener('click', () => {
      void this.#guardarPdf();
    });
  }

  /**
   * Guarda el PDF con el caso de uso y avisa del resultado. Ocupa el botón
   * mientras trabaja, para que no se pidan dos archivos a la vez.
   * @returns {Promise<void>}
   */
  async #guardarPdf() {
    const botonPdf = this.#raiz.querySelector('[data-accion="guardar-pdf"]');

    this.#limpiarAviso();
    this.#ocuparBoton(botonPdf);

    try {
      await this.#guardarCuentaDeCobroComoPdf.ejecutar(this.#cuenta);
      this.#mostrarAviso(
        'PDF generado',
        'El archivo se guardó con una sola página tamaño carta, igual que el documento en pantalla.',
        'exito',
      );
    } catch (error) {
      console.error('[cuenta de cobro] No se pudo generar el PDF:', error);
      this.#mostrarAviso(
        'No se pudo generar el PDF',
        `${error instanceof Error ? error.message : String(error)} También puede pulsar "Imprimir" y elegir "Guardar como PDF" en el diálogo.`,
        'error',
      );
    } finally {
      this.#liberarBoton(botonPdf);
    }
  }

  /**
   * Deja el documento siempre en una sola hoja: escala la hoja para que quepa
   * en la pantalla y encoge el contenido si no cupiera en el alto de la página.
   * @returns {void}
   */
  #ajustarAlTamanoDeLaHoja() {
    const lienzo = this.#raiz.querySelector('[data-lienzo]');
    const hoja = this.#raiz.querySelector('[data-hoja]');
    const documento = this.#raiz.querySelector('[data-documento]');

    if (!lienzo || !hoja || !documento) {
      return;
    }

    lienzo.style?.setProperty(
      '--escala-pantalla',
      String(escalaDePantalla(this.#anchoDisponibleEnPantalla(), hoja.offsetWidth)),
    );

    documento.style?.setProperty(
      '--escala-ajuste',
      String(escalaQueCabe(documento.clientHeight, documento.scrollHeight)),
    );
  }

  /** @returns {number} Ancho de la ventana menos los márgenes de la hoja. */
  #anchoDisponibleEnPantalla() {
    const anchoDeLaVentana =
      globalThis.document?.documentElement?.clientWidth ?? globalThis.innerWidth ?? 0;

    return anchoDeLaVentana - MARGEN_LATERAL_EN_PX;
  }

  /** @returns {void} */
  #escucharCambiosDeTamano() {
    if (this.#escuchaDeTamanoPuesta || typeof globalThis.addEventListener !== 'function') {
      return;
    }

    this.#escuchaDeTamanoPuesta = true;
    globalThis.addEventListener('resize', () => this.#ajustarAlTamanoDeLaHoja());
  }

  /**
   * Las tipografías cambian el alto del texto al terminar de cargar, así que se
   * vuelve a medir.
   * @returns {void}
   */
  #ajustarCuandoCarguenLasFuentes() {
    const fuentes = globalThis.document?.fonts;
    if (typeof fuentes?.ready?.then !== 'function') {
      return;
    }

    fuentes.ready
      .then(() => this.#ajustarAlTamanoDeLaHoja())
      .catch(() => {
        /* Si no se puede medir, se conserva el ajuste ya calculado. */
      });
  }

  /**
   * @param {HTMLElement | null} boton
   * @returns {void}
   */
  #ocuparBoton(boton) {
    if (!boton) {
      return;
    }

    boton.disabled = true;
    this.#cambiarEtiquetaDelBoton(boton, ETIQUETA_PDF_TRABAJANDO);
  }

  /**
   * @param {HTMLElement | null} boton
   * @returns {void}
   */
  #liberarBoton(boton) {
    if (!boton) {
      return;
    }

    boton.disabled = false;
    this.#cambiarEtiquetaDelBoton(boton, ETIQUETA_PDF);
  }

  /**
   * @param {HTMLElement} boton
   * @param {{ icono: string, texto: string }} etiqueta
   * @returns {void}
   */
  #cambiarEtiquetaDelBoton(boton, etiqueta) {
    const icono = boton.querySelector?.('i');
    const texto = boton.querySelector?.('span');

    if (icono) {
      icono.className = etiqueta.icono;
    }
    if (texto) {
      texto.textContent = etiqueta.texto;
    }
  }

  /**
   * @param {string} titulo
   * @param {string} mensaje
   * @param {'error' | 'exito'} tipo
   * @returns {void}
   */
  #mostrarAviso(titulo, mensaje, tipo) {
    const contenedor = this.#raiz.querySelector('[data-avisos]');
    if (!contenedor) {
      return;
    }

    contenedor.className = `aviso aviso-${tipo}`;
    contenedor.innerHTML = `<strong>${escaparHtml(titulo)}</strong><p>${escaparHtml(mensaje)}</p>`;
    contenedor.hidden = false;
  }

  /** @returns {void} */
  #limpiarAviso() {
    const contenedor = this.#raiz.querySelector('[data-avisos]');
    if (!contenedor) {
      return;
    }

    contenedor.hidden = true;
    contenedor.innerHTML = '';
  }
}
