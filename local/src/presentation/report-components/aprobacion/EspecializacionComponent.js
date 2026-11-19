/**
 * Componente: EspecializacionComponent
 * Muestra el tipo de prenda fuerte (especialización) y tipos de tejido que maneja el taller.
 */
export function EspecializacionComponent(entity) {
  let fuerte = Array.isArray(entity.fuerte) ? entity.fuerte : [];
  if (typeof entity.fuerte === 'string') {
    try { fuerte = JSON.parse(entity.fuerte); } catch (_) { fuerte = [entity.fuerte]; }
  }

  let tejido = Array.isArray(entity.tejido) ? entity.tejido : [];
  if (typeof entity.tejido === 'string') {
    try { tejido = JSON.parse(entity.tejido); } catch (_) { tejido = [entity.tejido]; }
  }

  const fuerteBadges = fuerte.length > 0
    ? fuerte.map(f => `<span class="badge-info" style="background:#eff6ff;color:#1e40af;border-color:#bfdbfe;font-size:7.5pt;font-weight:700;padding:2px 8px;border-radius:4px;display:inline-block;margin:2px;">${f}</span>`).join('')
    : '<span style="font-size:8pt;color:var(--color-text-label);font-style:italic;">No especificado</span>';

  const tejidoBadges = tejido.length > 0
    ? tejido.map(t => `<span class="badge-info" style="background:#f0fdf4;color:#166534;border-color:#bbf7d0;font-size:7.5pt;font-weight:700;padding:2px 8px;border-radius:4px;display:inline-block;margin:2px;">${t}</span>`).join('')
    : '<span style="font-size:8pt;color:var(--color-text-label);font-style:italic;">No especificado</span>';

  return `
    <div class="section-card">
      <div class="section-header">
        <h4><i class="fas fa-tags"></i> Especialización y Tipos de Tejido</h4>
      </div>
      <div class="data-grid" style="grid-template-columns: 1fr 1fr;">
        <div class="data-cell" style="padding: 8px 12px;">
          <span class="lbl">Línea de Prenda (Fuerte)</span>
          <div style="display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px;">
            ${fuerteBadges}
          </div>
        </div>
        <div class="data-cell" style="border-right: none; padding: 8px 12px;">
          <span class="lbl">Tipos de Tejido</span>
          <div style="display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px;">
            ${tejidoBadges}
          </div>
        </div>
      </div>
    </div>
  `;
}
