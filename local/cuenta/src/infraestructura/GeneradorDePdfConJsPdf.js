import { GeneradorDePdf } from '../puertos/GeneradorDePdf.js';

/**
 * CAPA DE INFRAESTRUCTURA · Adaptador del puerto `GeneradorDePdf`.
 *
 * Fabrica el archivo con jsPDF (arma la página) y html2canvas (dibuja la hoja
 * tal como se ve en pantalla). Las dos librerías están guardadas en
 * `src/infraestructura/vendor/pdf/` y se cargan sólo cuando el usuario pide el
 * PDF, para que abrir la aplicación no dependa de internet.
 *
 * La página del PDF es una hoja carta completa y la hoja del documento ya trae
 * su propio margen interno, así que la captura se coloca en (0,0) y mide
 * exactamente lo mismo que la página: una sola hoja, sin recortes.
 */

/** Medidas de la hoja carta, en pulgadas (unidad de jsPDF). */
export const HOJA_CARTA_EN_PULGADAS = { ancho: 8.5, alto: 11 };

/** Las mismas medidas en píxeles CSS (96 ppp), que es como mide el navegador. */
export const HOJA_CARTA_EN_PX = { ancho: 816, alto: 1056 };

/** Veces que se multiplica la captura: 3 x 96 ppp = 288 ppp reales al imprimir. */
export const RESOLUCION_DE_CAPTURA = 3;

const RUTA_HTML2CANVAS = new URL('../vendor/pdf/html2canvas.min.js', import.meta.url).href;
const RUTA_JSPDF = new URL('../vendor/pdf/jspdf.umd.min.js', import.meta.url).href;

export class GeneradorDePdfConJsPdf extends GeneradorDePdf {
  #obtenerDocumento;
  #cargarScript;
  #librerias = null;

  /**
   * @param {{
   *   obtenerDocumento: () => HTMLElement | null,
   *   cargarScript?: (url: string) => Promise<void>,
   * }} dependencias
   *   `obtenerDocumento` se recibe como función porque la vista monta la hoja
   *   después de crear este adaptador (y la vuelve a montar si el documento
   *   cambia). `cargarScript` se puede reemplazar en las pruebas.
   */
  constructor({ obtenerDocumento, cargarScript = cargarScriptDelDocumento } = {}) {
    super();

    if (typeof obtenerDocumento !== 'function') {
      throw new Error('El generador de PDF necesita una función que devuelva la hoja del documento.');
    }

    this.#obtenerDocumento = obtenerDocumento;
    this.#cargarScript = cargarScript;
  }

  /**
   * @param {import('../dominio/CuentaDeCobro.js').CuentaDeCobro} cuenta
   * @param {{ nombreArchivo: string }} opciones
   * @returns {Promise<void>}
   */
  async generar(cuenta, { nombreArchivo } = {}) {
    const documento = this.#obtenerDocumento();
    if (!documento) {
      throw new Error('Todavía no hay documento que convertir en PDF.');
    }

    const { jsPDF, html2canvas } = await this.#cargarLibrerias();
    const raizDelDocumento = documento.ownerDocument?.documentElement;

    raizDelDocumento?.classList.add('capturando-pdf');
    try {
      const captura = await html2canvas(documento, {
        scale: RESOLUCION_DE_CAPTURA,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
        windowWidth: HOJA_CARTA_EN_PX.ancho,
        windowHeight: HOJA_CARTA_EN_PX.alto,
      });

      const pdf = new jsPDF({
        unit: 'in',
        format: 'letter',
        orientation: 'portrait',
        compress: true,
      });

      pdf.addImage(
        captura.toDataURL('image/png'),
        'PNG',
        0,
        0,
        HOJA_CARTA_EN_PULGADAS.ancho,
        HOJA_CARTA_EN_PULGADAS.alto,
      );

      pdf.save(nombreArchivo);
    } finally {
      raizDelDocumento?.classList.remove('capturando-pdf');
    }
  }

  /**
   * Carga las librerías una sola vez y recuerda el resultado. Si falla, se
   * olvida el intento para que el usuario pueda volver a probar.
   * @returns {Promise<{ jsPDF: Function, html2canvas: Function }>}
   */
  async #cargarLibrerias() {
    if (!this.#librerias) {
      this.#librerias = (async () => {
        await Promise.all([this.#cargarScript(RUTA_HTML2CANVAS), this.#cargarScript(RUTA_JSPDF)]);

        const html2canvas = globalThis.html2canvas;
        const jsPDF = globalThis.jspdf?.jsPDF;

        if (typeof html2canvas !== 'function' || typeof jsPDF !== 'function') {
          throw new Error('Las librerías que fabrican el PDF no se cargaron correctamente.');
        }

        return { jsPDF, html2canvas };
      })().catch((error) => {
        this.#librerias = null;
        throw error;
      });
    }

    return this.#librerias;
  }
}

/**
 * Carga un script clásico desde el servidor local y espera a que el navegador
 * lo tenga listo. Si ya estaba cargado, no se duplica.
 * @param {string} url
 * @returns {Promise<void>}
 */
export function cargarScriptDelDocumento(url) {
  return new Promise((resolver, rechazar) => {
    const documentoActual = globalThis.document;
    if (!documentoActual?.createElement) {
      rechazar(new Error(`Este entorno no puede cargar ${url}.`));
      return;
    }

    if (documentoActual.querySelector(`script[src="${url}"]`)) {
      resolver();
      return;
    }

    const script = documentoActual.createElement('script');
    script.src = url;
    script.async = true;
    script.addEventListener('load', () => resolver());
    script.addEventListener('error', () =>
      rechazar(new Error(`No se pudo cargar ${url}. Revise que el servidor local esté activo.`)),
    );

    documentoActual.head.appendChild(script);
  });
}
