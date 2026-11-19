import { IReportRenderer } from '/src/core/report-entities/ports/IReportRenderer.js';
import { HeaderLiquidacionComponent } from '/src/presentation/report-components/liquidacion/HeaderLiquidacionComponent.js';
import { TablaLineaComponent } from '/src/presentation/report-components/liquidacion/TablaLineaComponent.js';
import { ResumenLiquidacionComponent } from '/src/presentation/report-components/liquidacion/ResumenLiquidacionComponent.js';

/**
 * Adaptador de Infraestructura: HtmlLiquidacionRenderer
 * Implementa IReportRenderer orquestando los componentes de la plantilla de
 * Liquidación de Rodamiento.
 */
export class HtmlLiquidacionRenderer extends IReportRenderer {
  /**
   * @param {import('../../core/report-entities/liquidacion/LiquidacionRodamientoEntity.js').LiquidacionRodamientoEntity} entity
   * @returns {string} HTML del documento (hoja .sheet)
   */
  render(entity) {
    if (!entity || !entity.lineas || !entity.getLineas().length) {
      return `
        <div class="sheet">
          <p style="color:#64748b; text-align:center; padding:24px;">
            No hay visitas registradas para esta productora en el periodo seleccionado.
          </p>
        </div>
      `;
    }

    return `
      <div class="sheet landscape" id="liquidacionSheet">
        ${HeaderLiquidacionComponent(entity)}
        ${entity.getLineas().map(linea => TablaLineaComponent(entity, linea)).join('')}
        ${ResumenLiquidacionComponent(entity)}
      </div>
    `;
  }
}
