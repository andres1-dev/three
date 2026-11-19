/**
 * Componente: DetalleNovedadComponent
 * Renderiza el cuerpo central de la novedad:
 * descripción, métricas rápidas (cantidad, área, tipo) y detalle específico por área.
 */
export function DetalleNovedadComponent(novedad) {
  // Descripción
  const descripcionHtml = novedad.descripcion
    ? `
      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px; margin-bottom: 8px;">
        <div style="display: flex; align-items: flex-start; gap: 10px;">
          <div style="width: 26px; height: 26px; min-width: 26px; background: #eef2ff; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #3F51B5; font-size: 11px;">
            <i class="fas fa-comment-dots"></i>
          </div>
          <div style="flex: 1;">
            <p style="text-transform: uppercase; font-size: 8px; font-weight: 800; color: #3F51B5; margin: 0 0 2px 0; letter-spacing: 0.3px;">DESCRIPCIÓN</p>
            <p style="font-size: 11px; line-height: 1.6; color: #1e293b; margin: 0; font-weight: 500; text-transform: uppercase;">
              ${novedad.descripcion}
            </p>
          </div>
        </div>
      </div>
    `
    : '';

  // Información Rápida
  const metricasHtml = `
    <div style="display: flex; background: #fdfdfe; border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden; margin-bottom: 8px;">
      <div style="flex: 1; padding: 8px 10px; display: flex; align-items: center; gap: 8px; border-right: 1px solid #e2e8f0;">
        <div style="width: 26px; height: 26px; background: #eef2ff; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #3F51B5; font-size: 11px;">
          <i class="fas fa-boxes-stacked"></i>
        </div>
        <div>
          <p style="text-transform: uppercase; font-size: 8px; font-weight: 800; color: #3F51B5; margin: 0; letter-spacing: 0.3px;">CANTIDAD</p>
          <p style="font-size: 13px; font-weight: 800; color: #333; margin: 0; line-height: 1.2;">
            ${novedad.cantidadSolicitada || '0'}
          </p>
        </div>
      </div>
      <div style="flex: 1; padding: 8px 10px; display: flex; align-items: center; gap: 8px; ${novedad.tipoNovedad ? 'border-right: 1px solid #e2e8f0;' : ''}">
        <div style="width: 26px; height: 26px; background: #eef2ff; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #3F51B5; font-size: 11px;">
          <i class="fas fa-map-location-dot"></i>
        </div>
        <div>
          <p style="text-transform: uppercase; font-size: 8px; font-weight: 800; color: #3F51B5; margin: 0; letter-spacing: 0.3px;">ÁREA</p>
          <p style="font-size: 13px; font-weight: 800; color: #333; margin: 0; line-height: 1.2;">${novedad.area || 'N/A'}</p>
        </div>
      </div>
      ${novedad.tipoNovedad ? `
      <div style="flex: 1; padding: 8px 10px; display: flex; align-items: center; gap: 8px;">
        <div style="width: 26px; height: 26px; background: #eef2ff; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #3F51B5; font-size: 11px;">
          <i class="fas fa-exclamation-triangle"></i>
        </div>
        <div>
          <p style="text-transform: uppercase; font-size: 8px; font-weight: 800; color: #3F51B5; margin: 0; letter-spacing: 0.3px;">TIPO</p>
          <p style="font-size: 13px; font-weight: 800; color: #333; margin: 0; line-height: 1.2;">${novedad.tipoNovedad}</p>
        </div>
      </div>
      ` : ''}
    </div>
  `;

  // Detalle Específico
  const detalleHtml = _renderDetalleEspecifico(novedad);

  // Evidencias fotográficas (si existen)
  const imagenes = Array.isArray(novedad.imagenes) ? novedad.imagenes : [];
  const evidenciaHtml = imagenes.length > 0
    ? `
      <div class="evidencia-container" style="text-align: center; margin-top: 10px; display: flex; flex-wrap: wrap; justify-content: center; gap: 8px;">
        ${imagenes.map(img => `
          <img src="${img}" alt="Evidencia novedad" style="max-width: 100%; max-height: 280px; border: 1px solid #ddd; border-radius: 4px; padding: 3px; object-fit: contain;">
        `).join('')}
      </div>
    `
    : '';

  return `
    <div class="nov-section-dashed" style="margin-bottom: 8px;">
      <h3>Detalle de la Novedad</h3>
      ${descripcionHtml}
      ${metricasHtml}
      ${detalleHtml}
      ${evidenciaHtml}
    </div>
  `;
}

function _renderDetalleEspecifico(novedad) {
  const d = novedad.tipoDetalle;
  if (!d || typeof d !== 'object') return '';

  const area = novedad.area || '';
  let html = '<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px; margin-top: 6px;">';

  if (d.tipo_solicitud === 'LOTE_COMPLETO') {
    html += `
      <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
        <div style="width: 26px; height: 26px; background: #eef2ff; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #3F51B5; font-size: 11px;">
          <i class="fas fa-layer-group"></i>
        </div>
        <div>
          <p style="font-size: 8px; font-weight: 800; color: #3F51B5; text-transform: uppercase; margin: 0; letter-spacing: 0.3px;">Tipo de Solicitud</p>
          <p style="font-size: 11px; font-weight: 800; color: #1e293b; margin: 0;">LOTE COMPLETO</p>
        </div>
      </div>
      <div style="background: white; border-left: 2px solid #3F51B5; padding: 6px 8px; border-radius: 3px;">
        <p style="font-size: 9px; color: #64748b; margin: 0 0 2px 0; font-weight: 600;">Cantidad Total del Lote:</p>
        <p style="font-size: 13px; font-weight: 800; color: #1e293b; margin: 0;">${d.cantidad_total || 0} <span style="font-size: 9px; color: #64748b;">unidades</span></p>
      </div>
    `;
  } else if (d.tipo_solicitud === 'UNIDADES' && d.items && d.items.length > 0) {
    html += `
      <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
        <div style="width: 26px; height: 26px; background: #eef2ff; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #3F51B5; font-size: 11px;">
          <i class="fas fa-list-ul"></i>
        </div>
        <div>
          <p style="font-size: 8px; font-weight: 800; color: #3F51B5; text-transform: uppercase; margin: 0; letter-spacing: 0.3px;">Tipo de Solicitud</p>
          <p style="font-size: 11px; font-weight: 800; color: #1e293b; margin: 0;">UNIDADES ESPECÍFICAS</p>
        </div>
      </div>
      <table style="width: 100%; border-collapse: collapse; background: white; border-radius: 4px; overflow: hidden; box-shadow: 0 1px 2px rgba(0,0,0,0.04);">
        <thead>
          <tr style="background: #f1f5f9;">
            <th style="padding: 4px 8px; text-align: center; font-size: 8px; font-weight: 800; color: #475569; text-transform: uppercase; border-bottom: 1px solid #e2e8f0;">#</th>
            <th style="padding: 4px 8px; text-align: center; font-size: 8px; font-weight: 800; color: #475569; text-transform: uppercase; border-bottom: 1px solid #e2e8f0;">Talla</th>
            <th style="padding: 4px 8px; text-align: center; font-size: 8px; font-weight: 800; color: #475569; text-transform: uppercase; border-bottom: 1px solid #e2e8f0;">Color</th>
            <th style="padding: 4px 8px; text-align: center; font-size: 8px; font-weight: 800; color: #475569; text-transform: uppercase; border-bottom: 1px solid #e2e8f0;">Cantidad</th>
          </tr>
        </thead>
        <tbody>
    `;
    d.items.forEach((item, idx) => {
      html += `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 4px 8px; text-align: center; font-size: 10px; color: #64748b; font-weight: 600;">${idx + 1}</td>
          <td style="padding: 4px 8px; text-align: center; font-size: 10px; color: #1e293b; font-weight: 700;">${item.talla || item.codigo || ''}</td>
          <td style="padding: 4px 8px; text-align: center; font-size: 10px; color: #1e293b; font-weight: 700;">${item.color || item.descripcion || ''}</td>
          <td style="padding: 4px 8px; text-align: center; font-size: 11px; color: #3F51B5; font-weight: 800;">${item.cantidad || 0}</td>
        </tr>
      `;
    });
    html += `
        </tbody>
      </table>
    `;
  } else if (d.items && Array.isArray(d.items) && d.items.length > 0) {
    const iconMap = {
      'INSUMOS': 'fa-tags',
      'CORTE': 'fa-cut',
      'TELAS': 'fa-scroll'
    };
    const icon = iconMap[area] || 'fa-list';

    html += `
      <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
        <div style="width: 26px; height: 26px; background: #eef2ff; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #3F51B5; font-size: 11px;">
          <i class="fas ${icon}"></i>
        </div>
        <div>
          <p style="font-size: 8px; font-weight: 800; color: #3F51B5; text-transform: uppercase; margin: 0; letter-spacing: 0.3px;">Detalle de ${area}</p>
          <p style="font-size: 9px; font-weight: 400; color: #64748b; margin: 0;">${d.items.length} ítem${d.items.length !== 1 ? 's' : ''} registrado${d.items.length !== 1 ? 's' : ''}</p>
        </div>
      </div>
      <table style="width: 100%; border-collapse: collapse; background: white; border-radius: 4px; overflow: hidden; box-shadow: 0 1px 2px rgba(0,0,0,0.04);">
        <thead>
          <tr style="background: #f1f5f9;">
            <th style="padding: 4px 8px; text-align: center; font-size: 8px; font-weight: 800; color: #475569; text-transform: uppercase; border-bottom: 1px solid #e2e8f0;">#</th>
            <th style="padding: 4px 8px; text-align: center; font-size: 8px; font-weight: 800; color: #475569; text-transform: uppercase; border-bottom: 1px solid #e2e8f0;">Tipo</th>
            <th style="padding: 4px 8px; text-align: center; font-size: 8px; font-weight: 800; color: #475569; text-transform: uppercase; border-bottom: 1px solid #e2e8f0;">Cantidad</th>
          </tr>
        </thead>
        <tbody>
    `;
    d.items.forEach((item, idx) => {
      html += `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 4px 8px; text-align: center; font-size: 10px; color: #64748b; font-weight: 600;">${idx + 1}</td>
          <td style="padding: 4px 8px; text-align: center; font-size: 10px; color: #1e293b; font-weight: 700;">${item.tipo || item.descripcion || item.talla || ''}</td>
          <td style="padding: 4px 8px; text-align: center; font-size: 11px; color: #3F51B5; font-weight: 800;">${item.cantidad || 0}</td>
        </tr>
      `;
    });
    html += `
        </tbody>
      </table>
    `;
  } else {
    return '';
  }

  html += '</div>';
  return html;
}
