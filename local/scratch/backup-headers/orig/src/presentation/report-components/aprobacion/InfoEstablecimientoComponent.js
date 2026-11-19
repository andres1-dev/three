/**
 * Componente: InfoEstablecimientoComponent
 * NIT, Teléfono y Correo (doble ancho). Auditor va en la sección de firmas.
 */
export function InfoEstablecimientoComponent(entity) {
  return `
    <div class="section-card">
      <div class="section-header">
        <h4><i class="fas fa-store"></i> Información de la Planta</h4>
        <span class="badge-info">NIT: ${entity.formatCedula()}</span>
      </div>
      <div class="data-grid">
        <div class="data-cell"><span class="lbl">NIT / Cédula</span><div class="val highlight">${entity.formatCedula()}</div></div>
        <div class="data-cell"><span class="lbl">Teléfono</span><div class="val">${entity.telefono || '—'}</div></div>
        <div class="data-cell span2"><span class="lbl">Correo Planta</span><div class="val">${entity.correoPlanta || '—'}</div></div>
      </div>
    </div>
  `;
}
