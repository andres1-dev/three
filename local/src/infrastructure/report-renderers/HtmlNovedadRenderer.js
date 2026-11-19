import { IReportRenderer } from '/src/core/report-entities/ports/IReportRenderer.js';
import { HeaderNovedadComponent } from '/src/presentation/report-components/novedad/HeaderNovedadComponent.js';
import { DatosProduccionComponent } from '/src/presentation/report-components/novedad/DatosProduccionComponent.js';
import { InfoTallerComponent } from '/src/presentation/report-components/novedad/InfoTallerComponent.js';
import { DetalleNovedadComponent } from '/src/presentation/report-components/novedad/DetalleNovedadComponent.js';
import { CobroEntregaComponent } from '/src/presentation/report-components/novedad/CobroEntregaComponent.js';
import { FirmasNovedadComponent } from '/src/presentation/report-components/novedad/FirmasNovedadComponent.js';
import { inyectarIconosInline } from '/src/presentation/report-components/shared/reportIcons.js';

/**
 * Adaptador de Infraestructura: HtmlNovedadRenderer
 * Implementa IReportRenderer orquestando los componentes de la plantilla de Novedad.
 */
export class HtmlNovedadRenderer extends IReportRenderer {
  /**
   * @param {import('../../core/report-entities/novedad/NovedadEntity.js').NovedadEntity} novedad
   * @returns {string} HTML completo de la hoja de novedad con íconos vectoriales inline
   */
  render(novedad) {
    if (!novedad) {
      return '<div class="sheet"><p style="color:#ef4444; text-align:center;">No se proporcionó información de novedad.</p></div>';
    }

    const comentariosHtml = novedad.comentarios
      ? `
        <div class="nov-section-dashed" style="border: 1.5px dashed #3F51B5; padding: 8px 10px; border-radius: 6px; background: #fff; margin-top: 8px; margin-bottom: 8px;">
          <h3 style="margin: 0 0 6px 0; font-size: 11px; text-transform: uppercase; color: #3F51B5; border-bottom: 1px solid #eee; padding-bottom: 3px; font-weight: 800;">COMENTARIOS</h3>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px;">
            <div style="display: flex; align-items: center; gap: 10px;">
              <div style="width: 26px; height: 26px; min-width: 26px; background: #eef2ff; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #3F51B5; font-size: 11px;">
                <i class="fas fa-comment-dots"></i>
              </div>
              <div style="flex: 1;">
                <p style="font-size: 11px; line-height: 1.6; color: #1e293b; margin: 0; font-weight: 500;">
                  ${novedad.comentarios}
                </p>
              </div>
            </div>
          </div>
        </div>
      `
      : '';

    const html = `
      <div class="sheet" id="novedadSheet" style="max-width: 800px; margin: 0 auto; min-height: 96vh; display: flex; flex-direction: column; justify-content: space-between; box-sizing: border-box; background: #fff;">
        <div style="flex: 1;">
          ${HeaderNovedadComponent(novedad)}

          <!-- Datos de Producción e Información del Taller -->
          <div style="display: flex; gap: 10px; margin-bottom: 8px;">
            ${DatosProduccionComponent(novedad)}
            ${InfoTallerComponent(novedad)}
          </div>

          ${DetalleNovedadComponent(novedad)}
          ${CobroEntregaComponent(novedad)}
          ${comentariosHtml}
        </div>

        ${FirmasNovedadComponent(novedad)}
      </div>
    `;

    return inyectarIconosInline(html);
  }
}
