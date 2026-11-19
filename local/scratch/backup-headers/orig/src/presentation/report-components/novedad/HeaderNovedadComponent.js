/**
 * Componente: HeaderNovedadComponent
 * Header del reporte de novedad: QR, folio, fecha y badge de estado dinámico.
 */
export function HeaderNovedadComponent(novedad) {
  const qrUrl = novedad.qrDataUrl || `https://api.qrserver.com/v1/create-qr-code/?size=75x75&data=${encodeURIComponent(novedad.imagen || novedad.idNovedad)}&color=3F51B5`;
  const fechaFormateada = _formatearFecha(novedad.fecha);

  const getColor = (estado) => {
    if (estado === 'FINALIZADO') return '#388e3c';
    if (estado === 'ELABORACION') return '#f57c00';
    return '#d32f2f'; // PENDIENTE o vacíos
  };

  return `
    <style>
      .nov-header {
        display: flex;
        justify-content: flex-start;
        align-items: flex-start;
        gap: 12px;
        border: 1.5px dashed #3F51B5;
        border-radius: 6px;
        padding: 8px 12px;
        margin-bottom: 10px;
        background: #fdfdfe;
      }
      .nov-header-qr img {
        width: 75px;
        height: 75px;
        mix-blend-mode: multiply;
      }
      .nov-header-body {
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        height: 75px;
      }
      .nov-header-title {
        color: #3F51B5;
        margin: 0;
        font-size: 18px;
        font-weight: 800;
        letter-spacing: -0.5px;
        line-height: 1;
      }
      .nov-header-folio {
        font-family: 'JetBrains Mono', monospace;
        font-size: 13px;
        font-weight: 800;
        color: #3F51B5;
        margin: 0;
        line-height: 1;
      }
      .nov-header-fecha {
        font-size: 10px;
        font-weight: 700;
        color: #333;
        margin: 0;
        line-height: 1;
      }
      .nov-status-badge {
        display: inline-block;
        padding: 2px 10px;
        color: white;
        border-radius: 2px;
        font-size: 9px;
        font-weight: bold;
        text-transform: uppercase;
        letter-spacing: 0.3px;
      }
    </style>

    <div class="nov-header">
      <div class="nov-header-qr">
        <img src="${qrUrl}" alt="QR Novedad ${novedad.idNovedad}">
      </div>
      <div class="nov-header-body">
        <h1 class="nov-header-title">REPORTE DE NOVEDADES</h1>
        <p class="nov-header-folio">${novedad.idNovedad || 'SIN REGISTRO'}</p>
        <p class="nov-header-fecha">${fechaFormateada}</p>
        <div style="margin: 0; line-height: 1;">
          <span class="nov-status-badge" style="background: ${getColor(novedad.estado)};">
            ${novedad.estado || 'PENDIENTE'}
          </span>
        </div>
      </div>
    </div>
  `;
}

function _formatearFecha(dateString) {
  if (!dateString) return '';
  const s = String(dateString).replace('T', ' ').trim();
  const sep = s.includes('/') ? '/' : (s.includes('-') ? '-' : null);
  if (sep) {
    const parts = s.split(/\s+/);
    const dateParts = parts[0].split(sep);
    if (dateParts.length === 3) {
      let dia, mes, anio;
      if (dateParts[0].length === 4) {
        anio = parseInt(dateParts[0]); mes = parseInt(dateParts[1]) - 1; dia = parseInt(dateParts[2]);
      } else {
        dia = parseInt(dateParts[0]); mes = parseInt(dateParts[1]) - 1; anio = parseInt(dateParts[2].length === 2 ? '20' + dateParts[2] : dateParts[2]);
      }
      const d = new Date(anio, mes, dia);
      if (!isNaN(d.getTime())) {
        const format = d.toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' });
        return format.charAt(0).toUpperCase() + format.slice(1);
      }
    }
  }
  const d = new Date(dateString);
  if (!isNaN(d.getTime())) {
    const format = d.toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' });
    return format.charAt(0).toUpperCase() + format.slice(1);
  }
  return String(dateString);
}
