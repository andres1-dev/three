/**
 * CAPA DE PUERTOS · Puerto secundario (driven port) "Reloj".
 *
 * ¿Por qué existe? Porque la aplicación necesita saber "qué día es hoy" para
 * fechar la cuenta de cobro, pero si llamara directamente a `new Date()` la
 * lógica quedaría atada al reloj real y dejaría de ser determinista ni
 * verificable con pruebas.
 *
 * JavaScript no tiene interfaces, así que el contrato se expresa como una clase
 * que falla de forma explícita cuando nadie la ha implementado. Los adaptadores
 * viven en `src/infraestructura` y extienden esta clase.
 */
export class Reloj {
  /**
   * @returns {Date} El instante actual.
   */
  ahora() {
    throw new Error('El puerto Reloj.ahora() debe ser implementado por un adaptador de infraestructura.');
  }
}
