/**
 * Componente: UbicacionComponent
 * Todos los campos en UNA fila. Los separadores son elementos flex independientes
 * de 1px que se estiran al alto completo — igual que las demás tablas.
 */
export function UbicacionComponent(entity) {
  const _dir = String(entity.direccion    || '').trim();
  const _dep = String(entity.departamento || '').trim();
  const _ciu = String(entity.ciudad       || '').trim();
  const _bar = String(entity.barrio       || '').trim();
  const _com = String(entity.comuna       || '').trim();

  const campos = [
    { icon: 'fa-road',    label: 'Dirección',    val: _dir, flex: 2 },
    { icon: 'fa-map',     label: 'Departamento', val: _dep, flex: 1 },
    { icon: 'fa-city',    label: 'Ciudad',       val: _ciu, flex: 1 },
    { icon: 'fa-home',    label: 'Barrio',       val: _bar, flex: 1 },
    { icon: 'fa-hashtag', label: 'Comuna',       val: _com, flex: 0.6 },
  ].filter(c => c.val);

  // Separador de altura completa (elemento flex independiente)
  const SEP = `<div style="width:1px;flex-shrink:0;background:#e2e8f0;align-self:stretch;"></div>`;

  // Campos con separador entre ellos (no antes del primero)
  const itemsHtml = campos.map((c, i) => `
    ${i > 0 ? SEP : ''}
    <div style="flex:${c.flex};min-width:0;padding:8px 10px;">
      <div style="display:flex;align-items:center;gap:4px;
                  font-size:7pt;color:#64748b;font-weight:600;
                  text-transform:uppercase;letter-spacing:.04em;margin-bottom:2px;">
        <i class="fas ${c.icon}" style="color:#94a3b8;font-size:7pt;"></i>${c.label}
      </div>
      <div style="font-size:9.5pt;color:#1e293b;font-weight:700;
                  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.3;">
        ${c.val}
      </div>
    </div>
  `).join('');

  return `
    <div class="section-card">
      <div class="section-header">
        <h4><i class="fas fa-map-marker-alt"></i> Ubicación</h4>
      </div>
      <div style="display:flex;align-items:stretch;overflow:hidden;">
        ${itemsHtml}
      </div>
    </div>
  `;
}
