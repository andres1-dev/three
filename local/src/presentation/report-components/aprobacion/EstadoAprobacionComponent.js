/**
 * Componente: EstadoAprobacionComponent
 * Barra de estado y taller con gradiente (idéntica a la plantilla de reportes de calidad).
 */
export function EstadoAprobacionComponent(entity) {
  const aprobado = entity.isAprobado();
  const stText = (entity.estado || (aprobado ? 'APROBADO' : 'RECHAZADO')).toUpperCase();
  const cls = aprobado ? 'aprobado' : 'rechazado';

  const bgClaro = aprobado ? '#f0fdf4' : '#fff5f5';
  const bgMedio = aprobado ? '#dcfce7' : '#fee2e2';
  const color   = aprobado ? '#16a34a' : '#dc2626';

  return `
    <div class="status-band" style="padding:0;background:linear-gradient(to right, ${bgClaro}, ${bgMedio});border-color:${bgMedio};">
      <div style="flex:1;padding:6px 12px;display:flex;align-items:center;gap:6px;color:${color};font-size:8pt;font-weight:700;">
        <i class="fas fa-building"></i>${entity.nombrePlanta || 'Establecimiento Sin Nombre'}
      </div>
      <div style="padding:6px 20px;display:flex;align-items:center;color:${color};font-size:8pt;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;">
        ${stText}
      </div>
    </div>
  `;
}
