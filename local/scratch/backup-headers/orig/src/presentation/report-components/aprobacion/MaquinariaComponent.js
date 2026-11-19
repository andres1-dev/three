/**
 * Componente: MaquinariaComponent
 * Tabla y censo de maquinaria instalada en la planta/taller (estilo liquidacion-table).
 */
export function MaquinariaComponent(entity) {
  let list = [];
  if (Array.isArray(entity.maquinaria)) {
    list = entity.maquinaria;
  } else if (entity.maquinaria && Array.isArray(entity.maquinaria.items)) {
    list = entity.maquinaria.items;
  } else if (typeof entity.maquinaria === 'string') {
    try {
      const parsed = JSON.parse(entity.maquinaria);
      list = Array.isArray(parsed) ? parsed : (parsed.items || []);
    } catch (_) {}
  }

  const totalMaquinas = list.reduce((acc, it) => acc + (parseInt(it.cantidad, 10) || 0), 0);

  return `
    <div class="section-card">
      <div class="section-header">
        <h4><i class="fas fa-cogs"></i> Censo de Maquinaria Instalada</h4>
        <span class="badge-info">${totalMaquinas} ${totalMaquinas === 1 ? 'máquina' : 'máquinas'}</span>
      </div>

      ${list.length === 0 ? `
        <div class="empty-msg">No se registró maquinaria instalada para este establecimiento.</div>
      ` : `
        <table class="liquidacion-table">
          <thead>
            <tr>
              <th style="width: 45px; text-align: center;">#</th>
              <th style="text-align: left; padding-left: 10px;">Tipo de Maquinaria</th>
              <th style="width: 110px; text-align: center;">Cantidad</th>
            </tr>
          </thead>
          <tbody>
            ${list.map((it, idx) => `
              <tr>
                <td style="text-align: center; color: var(--color-text-label); font-weight: 600;">${idx + 1}</td>
                <td style="text-align: left; padding-left: 10px; font-weight: 600;">${it.tipo || it.nombre || '—'}</td>
                <td style="text-align: center; font-weight: 700; color: var(--color-text-main);">${it.cantidad || 1}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="2" style="text-align: right; padding-right: 12px;">TOTAL MAQUINARIA:</td>
              <td style="text-align: center;">${totalMaquinas}</td>
            </tr>
          </tbody>
        </table>
      `}
    </div>
  `;
}
