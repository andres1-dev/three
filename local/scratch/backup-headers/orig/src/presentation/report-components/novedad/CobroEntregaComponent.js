/**
 * Componente: CobroEntregaComponent
 * Renderiza las opciones de cobro (TALLER, LÍNEA, REFERENCIA, FICHA, OTROS)
 * y la modalidad de entrega (MANO A MANO), con checkboxes visuales.
 */
export function CobroEntregaComponent(novedad) {
  const c = String(novedad.cobro || '').toUpperCase().trim();

  const isTaller     = c === 'TALLER';
  const isLinea      = c === 'LINEA' || c === 'LÍNEA';
  const isReferencia = c === 'REFERENCIA';
  const isFicha      = c === 'FICHA';
  const isOtros      = c === 'PERSONALIZADO' || c === 'OTROS';
  const isEntrega    = c === 'MANO_A_MANO' || c === 'ENTREGA' || c === 'MANO A MANO';

  const makeBox = (active) => `
    <span style="display: inline-block; width: 16px; height: 16px; border: 1.5px solid #3F51B5; border-radius: 3px; vertical-align: middle; margin-left: 6px; background: #fff; box-sizing: border-box; text-align: center; line-height: 14px; ${active ? 'background: #3F51B5; color: white;' : ''}">
      ${active ? '<i class="fas fa-check" style="font-size: 10px; vertical-align: middle;"></i>' : ''}
    </span>
  `;

  return `
    <style>
      .nov-opciones-cobro {
        margin: 8px 0;
        padding: 8px 10px;
        border: 1.5px solid #3F51B5;
        background: #f8f9fc;
        border-radius: 6px;
        page-break-inside: avoid;
      }
      .nov-opciones-cobro h3 {
        margin: 0 0 6px 0;
        font-size: 11px;
        color: #3F51B5;
        text-transform: uppercase;
        border-bottom: 1px solid #ddd;
        padding-bottom: 3px;
        font-weight: 800;
        text-align: center;
      }
      .nov-opciones-row {
        display: flex;
        justify-content: space-between;
        font-size: 9px;
        font-weight: 600;
        color: #1e293b;
      }
      .nov-opcional-item {
        display: inline-flex;
        align-items: center;
      }
    </style>

    <div style="display: flex; gap: 10px; margin-bottom: 8px;">
      <!-- Opciones de Cobro -->
      <div class="nov-opciones-cobro" style="flex: 2; margin: 0;">
        <h3>Opciones de Cobro</h3>
        <div class="nov-opciones-row">
          <div class="nov-opcional-item">TALLER: ${makeBox(isTaller)}</div>
          <div class="nov-opcional-item">LÍNEA: ${makeBox(isLinea)}</div>
          <div class="nov-opcional-item">REFERENCIA: ${makeBox(isReferencia)}</div>
          <div class="nov-opcional-item">FICHA: ${makeBox(isFicha)}</div>
          <div class="nov-opcional-item">OTROS: ${makeBox(isOtros)}</div>
        </div>
      </div>

      <!-- Entrega -->
      <div class="nov-opciones-cobro" style="flex: 1; margin: 0;">
        <h3>Entrega</h3>
        <div style="text-align: center; font-size: 9px; font-weight: 600; color: #1e293b;">
          <div class="nov-opcional-item" style="justify-content: center;">
            MANO A MANO: ${makeBox(isEntrega)}
          </div>
        </div>
      </div>
    </div>
  `;
}
