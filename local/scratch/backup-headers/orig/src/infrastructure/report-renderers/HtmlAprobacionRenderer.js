import { IReportRenderer } from '/src/core/report-entities/ports/IReportRenderer.js';
import { HeaderAprobacionComponent } from '/src/presentation/report-components/aprobacion/HeaderAprobacionComponent.js';
import { EstadoAprobacionComponent } from '/src/presentation/report-components/aprobacion/EstadoAprobacionComponent.js';
import { InfoEstablecimientoComponent } from '/src/presentation/report-components/aprobacion/InfoEstablecimientoComponent.js';
import { UbicacionComponent } from '/src/presentation/report-components/aprobacion/UbicacionComponent.js';
import { MaquinariaComponent } from '/src/presentation/report-components/aprobacion/MaquinariaComponent.js';
import { HorariosComponent } from '/src/presentation/report-components/aprobacion/HorariosComponent.js';
import { EspecializacionComponent } from '/src/presentation/report-components/aprobacion/EspecializacionComponent.js';
import { EvidenciaAprobacionComponent } from '/src/presentation/report-components/aprobacion/EvidenciaAprobacionComponent.js';
import { FirmaAprobacionComponent } from '/src/presentation/report-components/aprobacion/FirmaAprobacionComponent.js';
import { inyectarIconosInline } from '/src/presentation/report-components/shared/reportIcons.js';

/**
 * Adaptador de Infraestructura: HtmlAprobacionRenderer
 * Implementa IReportRenderer orquestando los componentes de la plantilla de Aprobación.
 */
export class HtmlAprobacionRenderer extends IReportRenderer {
  /**
   * @param {import('../../core/report-entities/aprobacion/AprobacionEntity.js').AprobacionEntity} aprobacion
   * @returns {string} HTML completo de la hoja de aprobación
   */
  render(aprobacion) {
    if (!aprobacion) {
      return '<div class="sheet"><p style="color:#ef4444; text-align:center;">No se proporcionó información de aprobación.</p></div>';
    }

    const html = `
      <div class="sheet" id="aprobacionSheet">
        ${HeaderAprobacionComponent(aprobacion)}
        ${EstadoAprobacionComponent(aprobacion)}
        ${InfoEstablecimientoComponent(aprobacion)}
        ${UbicacionComponent(aprobacion)}
        ${MaquinariaComponent(aprobacion)}
        ${HorariosComponent(aprobacion)}
        ${EspecializacionComponent(aprobacion)}
        ${EvidenciaAprobacionComponent(aprobacion)}
        ${FirmaAprobacionComponent(aprobacion)}
      </div>
    `;

    return inyectarIconosInline(html);
  }
}
