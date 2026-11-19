/**
 * Componente: FirmaAprobacionComponent
 * Muestra las observaciones registradas, la firma digital del auditor
 * (tomada de perfiles.firma_svg igual que en calidad.html)
 * y el pie de página institucional.
 *
 * Mapeo de campos (idéntico al que usa calidad.html):
 *   entity.firmaSvg    → firma del AUDITOR  (raw.auditor_firma → perfiles.firma_svg)
 *   entity.firmaPlanta → firma del REPRESENTANTE de planta (raw.firma_svg)
 */
export function FirmaAprobacionComponent(entity) {
  const renderFirma = (firma, fallbackHtml) => {
    if (!firma) return fallbackHtml;
    const f = String(firma).trim();
    if (!f || f === 'null' || f === 'undefined') return fallbackHtml;

    if (f.startsWith('<svg') || f.includes('<svg')) {
      const match = f.match(/<svg[\s\S]*<\/svg>/i);
      let svg = match ? match[0] : f;
      if (!svg.includes('viewBox') && !svg.includes('viewbox')) {
        const w = svg.match(/width=["'](\d+(?:\.\d+)?)["']/i);
        const h = svg.match(/height=["'](\d+(?:\.\d+)?)["']/i);
        if (w && h) {
          svg = svg.replace(/<svg/i, `<svg viewBox="0 0 ${w[1]} ${h[1]}"`);
        }
      }
      return svg.replace(/<svg/i, '<svg style="max-height:46px;max-width:160px;width:auto;height:auto;display:inline-block;"');
    }

    if (f.startsWith('data:') || f.startsWith('http://') || f.startsWith('https://') || f.startsWith('/') || f.startsWith('./')) {
      return `<img src="${f}" alt="Firma" style="max-height:46px;max-width:160px;object-fit:contain;display:inline-block;">`;
    }

    return fallbackHtml;
  };

  // Firma del auditor: viene de perfiles.firma_svg a través de auditor_firma en la EF archivo
  const auditorFirmaHtml = renderFirma(
    entity.firmaSvg,
    '<div style="font-size:7pt;color:var(--color-text-label);font-style:italic;">Registro Digital Verificado</div>'
  );

  // Firma del representante de la planta: viene de aprobaciones.firma_svg
  const plantaFirmaHtml = renderFirma(
    entity.firmaPlanta,
    '<span style="color:#94a3b8;font-size:7.5pt;font-style:italic;">Firma No Registrada</span>'
  );

  const auditorCcHtml = (entity.auditorCedula && entity.auditorCedula !== '—' && entity.auditorCedula !== 'N/A')
    ? `<div class="firma-cc">CC: ${entity.auditorCedula}</div>`
    : '<div class="firma-cc">Grupo TDM</div>';

  return `
    <!-- OBSERVACIONES Y CONCLUSIÓN -->
    <div class="section-card">
      <div class="section-header">
        <h4><i class="fas fa-comment-dots"></i> Observaciones y Conclusión</h4>
      </div>
      <div class="obs-box" style="${entity.comentarios ? '' : 'color:#94a3b8;font-style:italic;'}">
        ${(entity.comentarios || '').trim() || 'Sin observaciones adicionales registradas para esta aprobación.'}
      </div>
    </div>

    <!-- FIRMAS DE CONFORMIDAD -->
    <div class="section-card">
      <div class="section-header">
        <h4><i class="fas fa-signature"></i> Firmas de Conformidad</h4>
      </div>
      <div class="firmas-grid">
        <div class="firma-cell">
          <div class="firma-img-box">
            ${auditorFirmaHtml}
          </div>
          <div class="firma-line"></div>
          <div class="firma-role">Auditor de Calidad</div>
          <div class="firma-name">${entity.auditor || 'Auditor Asignado'}</div>
          ${auditorCcHtml}
        </div>
        <div class="firma-cell">
          <div class="firma-img-box">
            ${plantaFirmaHtml}
          </div>
          <div class="firma-line"></div>
          <div class="firma-role">Representante del Taller</div>
          <div class="firma-name">${entity.nombrePlanta || 'Representante Planta'}</div>
          <div class="firma-cc">NIT: ${entity.formatCedula()}</div>
        </div>
      </div>
    </div>

    <!-- PIE DE PÁGINA -->
    <div class="doc-footer">
      <span>Radicado #${entity.idAprobacion || '—'} | Generado el ${new Date().toLocaleDateString('es-CO')}</span>
    </div>
  `;
}
