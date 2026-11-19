/**
 * Componente: EvidenciaAprobacionComponent
 * Muestra las fotografías de soporte del taller/planta en un grid adaptable.
 */
export function EvidenciaAprobacionComponent(entity) {
  const fotos = entity.getSoporteUrls ? entity.getSoporteUrls() : [];
  if (!fotos || fotos.length === 0) return '';

  const count = fotos.length;
  let gridCols = '1fr';
  if (count === 2) gridCols = '1fr 1fr';
  else if (count >= 3 && count <= 4) gridCols = 'repeat(2, 1fr)';
  else if (count > 4) gridCols = 'repeat(3, 1fr)';

  return `
    <div class="section-card">
      <div class="section-header">
        <h4><i class="fas fa-camera"></i> Evidencia Fotográfica</h4>
        <span class="badge-info">${count} ${count === 1 ? 'foto' : 'fotos'}</span>
      </div>
      <div style="display: grid; grid-template-columns: ${gridCols}; gap: 8px; padding: 10px; background: #f8fafc;">
        ${fotos.map((url, idx) => `
          <div style="position: relative; border-radius: 6px; overflow: hidden; border: 1px solid var(--color-border); background: #000; height: ${count === 1 ? '220px' : count <= 4 ? '150px' : '120px'}; display: flex; align-items: center; justify-content: center;">
            <img src="${url}" alt="Evidencia ${idx + 1}" loading="lazy" style="width: 100%; height: 100%; object-fit: contain; display: block;" />
            <span style="position: absolute; bottom: 4px; right: 4px; background: rgba(0,0,0,0.65); color: #fff; font-size: 7pt; padding: 2px 6px; border-radius: 4px; font-weight: 700;">${idx + 1} / ${count}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
