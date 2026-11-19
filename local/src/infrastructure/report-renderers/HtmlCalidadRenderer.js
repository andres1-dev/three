import { IReportRenderer } from '/src/core/report-entities/ports/IReportRenderer.js';
import { HeaderComponent } from '/src/presentation/report-components/calidad/HeaderComponent.js';
import { DecisionComponent } from '/src/presentation/report-components/calidad/DecisionComponent.js';
import { OperacionGridComponent } from '/src/presentation/report-components/calidad/OperacionGridComponent.js';
import { CurvaMatrizComponent } from '/src/presentation/report-components/calidad/CurvaMatrizComponent.js';
import { EvidenciaComponent } from '/src/presentation/report-components/calidad/EvidenciaComponent.js';
import { HallazgosTableComponent } from '/src/presentation/report-components/calidad/HallazgosTableComponent.js';
import { ObservacionesComponent } from '/src/presentation/report-components/calidad/ObservacionesComponent.js';
import { FirmasComponent } from '/src/presentation/report-components/calidad/FirmasComponent.js';
import { inyectarIconosInline } from '/src/presentation/report-components/shared/reportIcons.js';

/**
 * Adaptador de Infraestructura: HtmlCalidadRenderer
 * Implementa IReportRenderer orquestando los componentes de presentación y los datos del dominio.
 */
export class HtmlCalidadRenderer extends IReportRenderer {
  /**
   * @param {import('../../core/report-entities/calidad/ReporteCalidadEntity.js').ReporteCalidadEntity} reporte
   * @returns {string} Fragmento HTML completo de la hoja de reporte
   */
  render(reporte) {
    if (!reporte) {
      return '<div class="sheet"><p style="color:#ef4444; text-align:center;">No se proporcionó información de reporte.</p></div>';
    }

    const html = `
      <div class="sheet" id="reporteSheet">
        ${HeaderComponent(reporte)}
        ${DecisionComponent(reporte)}
        ${OperacionGridComponent(reporte)}
        ${CurvaMatrizComponent(reporte)}
        ${EvidenciaComponent(reporte)}
        ${HallazgosTableComponent(reporte)}
        ${ObservacionesComponent(reporte)}
        ${FirmasComponent(reporte)}
      </div>
    `;

    return inyectarIconosInline(html);
  }
}
