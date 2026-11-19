/**
 * Componente: InfoTallerComponent
 * Muestra los datos de contacto del taller / planta productora.
 */
export function InfoTallerComponent(novedad) {
  const p = novedad?.planta || {};
  const plantaNombre = (p.nombre && p.nombre !== 'N/A') ? p.nombre : (p.PLANTA || '');
  const nitCedula    = (typeof novedad?.getPlantaIdFormateado === 'function' ? novedad.getPlantaIdFormateado() : (p.idPlanta || p.nit || '')) || '';
  const telefono     = (typeof novedad?.getPlantaTelefonoFormateado === 'function' ? novedad.getPlantaTelefonoFormateado() : (p.telefono || '')) || '';
  const correo       = (p.correo && p.correo !== 'N/A') ? p.correo : (p.email || '');

  let content = '';
  if (!plantaNombre && !nitCedula && !telefono && !correo) {
    content = `
      <div style="padding: 8px; background: #fff3f3; border: 1px solid #ffcdd2; color: #b71c1c; border-radius: 4px; font-size: 10px;">
        <i class="fas fa-exclamation-triangle" style="margin-right: 4px;"></i> No se encontraron datos de contacto registrados para esta planta.
      </div>
    `;
  } else {
    content = `
      <table class="nov-table-data">
        ${plantaNombre ? `<tr><td colspan="2"><strong>Planta:</strong> ${plantaNombre}</td></tr>` : ''}
        ${nitCedula ? `<tr><td colspan="2"><strong>Nit ó Cédula:</strong> ${nitCedula}</td></tr>` : ''}
        ${telefono ? `<tr><td colspan="2"><strong>Teléfono:</strong> ${telefono}</td></tr>` : ''}
        ${correo ? `<tr><td colspan="2"><strong>Correo:</strong> ${correo}</td></tr>` : ''}
      </table>
    `;
  }

  return `
    <div class="nov-section-dashed" style="flex: 1; margin: 0;">
      <h3>Información del Taller</h3>
      ${content}
    </div>
  `;
}
