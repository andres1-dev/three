import { CrearCuentaDeCobro } from './aplicacion/CrearCuentaDeCobro.js';
import { GuardarCuentaDeCobroComoPdf } from './aplicacion/GuardarCuentaDeCobroComoPdf.js';
import { ImprimirCuentaDeCobro } from './aplicacion/ImprimirCuentaDeCobro.js';
import { GeneradorDeIdUuid } from './infraestructura/GeneradorDeIdUuid.js';
import { GeneradorDePdfConJsPdf } from './infraestructura/GeneradorDePdfConJsPdf.js';
import { ImpresorDelNavegador } from './infraestructura/ImpresorDelNavegador.js';
import { RelojDelSistema } from './infraestructura/RelojDelSistema.js';
import { RepositorioCuentasEnMemoria } from './infraestructura/RepositorioCuentasEnMemoria.js';
import { SOLICITUD_CUENTA_DE_COBRO } from './infraestructura/datos/cuentaDeCobroInicial.js';
import { CuentaDeCobroVista } from './infraestructura/vista/CuentaDeCobroVista.js';

/**
 * COMPOSITION ROOT · Punto de entrada de la aplicación.
 *
 * Es el único archivo que conoce a la vez los puertos y sus adaptadores: aquí
 * se elige qué implementación concreta recibe cada caso de uso (inyección de
 * dependencias). Cambiar de infraestructura (por ejemplo, guardar en
 * `localStorage` en vez de en memoria, o usar otra librería para fabricar el
 * PDF) supone cambiar una línea aquí y nada más.
 *
 * Sentido de las dependencias en todo el proyecto:
 *   infraestructura ──► aplicacion ──► dominio
 *                     └──► puertos ──► (implementados por la infraestructura)
 */

// Marca para el aviso de `index.html`: confirma que los módulos ES cargaron.
globalThis.__APLICACION_MONTADA__ = true;

// --- Adaptadores (infraestructura) -----------------------------------------
const reloj = new RelojDelSistema();
const generadorDeId = new GeneradorDeIdUuid();
const repositorioCuentas = new RepositorioCuentasEnMemoria();
const impresor = new ImpresorDelNavegador();

// La hoja del documento la crea la vista al montar, así que el adaptador la
// busca en el momento de generar el PDF y no al arrancar.
const generadorDePdf = new GeneradorDePdfConJsPdf({
  obtenerDocumento: () => document.querySelector('[data-hoja]'),
});

// --- Casos de uso (aplicación) ---------------------------------------------
const crearCuentaDeCobro = new CrearCuentaDeCobro({ reloj, generadorDeId, repositorioCuentas });
const imprimirCuentaDeCobro = new ImprimirCuentaDeCobro({ impresor });
const guardarCuentaDeCobroComoPdf = new GuardarCuentaDeCobroComoPdf({ generadorDePdf });

// --- Adaptador de entrada (vista) ------------------------------------------
const vista = new CuentaDeCobroVista({
  raiz: document.getElementById('app'),
  imprimirCuentaDeCobro,
  guardarCuentaDeCobroComoPdf,
});


try {
  const cuentaDeCobro = crearCuentaDeCobro.ejecutar(SOLICITUD_CUENTA_DE_COBRO);
  vista.mostrar(cuentaDeCobro);
} catch (error) {
  console.error('[cuenta de cobro] No se pudo generar el documento:', error);
  vista.mostrarError(error instanceof Error ? error.message : String(error));
}
