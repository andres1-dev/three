/**
 * Componente: ResumenLiquidacionComponent
 * Pie del documento:
 * - Borde azul institucional (#1e40af) idéntico al del header para enmarcar el cierre.
 * - Estructura de tabla alineada al milímetro.
 * - TOTAL en azul (#1e40af) destacado.
 */
export function ResumenLiquidacionComponent(entity) {
  const periodoTexto = entity.getPeriodoTexto ? entity.getPeriodoTexto() : (entity.periodo || '—');
  const hasDescuentos = Array.isArray(entity.diasDescontados) && entity.diasDescontados.length > 0;
  const descuentosTexto = hasDescuentos && entity.getDescuentosTexto ? entity.getDescuentosTexto() : '';
  const totalVisitas = entity.totales?.visitas ?? 0;
  const totalPagar = entity.formatValor ? entity.formatValor(entity.totales?.valor) : `$${Number(entity.totales?.valor || 0).toLocaleString('es-CO')}`;

  return `
    <style>
      .liqdoc-resumen-section {
        font-family: 'Inter', sans-serif;
        margin-top: 8px;
        page-break-inside: avoid;
        width: 100%;
      }
      .liqdoc-resumen-wrap {
        width: 100%;
        border: 1.5px solid #1e40af;
        border-radius: 8px;
        overflow: hidden;
        background: #FFFFFF;
        box-sizing: border-box;
      }
      .liqdoc-resumen-table {
        font-family: 'Inter', sans-serif;
        width: 100%;
        border-collapse: separate;
        border-spacing: 0;
      }
      .liqdoc-resumen-table td {
        border: none;
        border-bottom: 1px solid #CBD5E1;
        padding: 3px 6px;
        font-size: 8px;
        vertical-align: middle;
        line-height: 1.25;
      }
      .liqdoc-resumen-table tr:last-child td {
        border-bottom: none;
      }
      .liqdoc-resumen-table td.resumen-label {
        font-weight: 700;
        color: #334155;
        text-transform: uppercase;
        letter-spacing: 0.3px;
        text-align: left;
        width: 110px;
        min-width: 110px;
        background: #f8fafc;
        border-right: 1px solid #CBD5E1;
      }
      .liqdoc-resumen-table td.resumen-val {
        text-align: left;
        font-weight: 400;
        color: #475569;
        padding-left: 8px;
      }
      .liqdoc-resumen-table tr.resumen-total-row td.total-blue {
        color: #1e40af;
        font-size: 13px;
        font-weight: 700;
      }
      .liqdoc-doc-note {
        margin-top: 6px;
        padding-bottom: 8px;
        font-size: 7.5px;
        font-weight: 500;
        color: #64748b;
        text-align: left;
        line-height: 1.4;
      }
    </style>

    <section class="liqdoc-resumen-section">
      <div class="liqdoc-resumen-wrap">
        <table class="liqdoc-resumen-table">
          <tbody>
            <tr>
              <td class="resumen-label">PERIODO</td>
              <td class="resumen-val">${periodoTexto}</td>
            </tr>
            ${hasDescuentos ? `
              <tr>
                <td class="resumen-label">DESCUENTOS</td>
                <td class="resumen-val">${descuentosTexto}</td>
              </tr>
            ` : ''}
            <tr>
              <td class="resumen-label">VISITAS</td>
              <td class="resumen-val">${totalVisitas}</td>
            </tr>
            <tr class="resumen-total-row">
              <td class="resumen-label total-blue">TOTAL</td>
              <td class="resumen-val total-blue">${totalPagar}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="liqdoc-doc-note">
        Liquidación generada el ${entity.fechaGeneracion} · Grupo TDM
      </div>
    </section>
  `;
}
