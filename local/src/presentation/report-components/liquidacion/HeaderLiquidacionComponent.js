/**
 * Componente: HeaderLiquidacionComponent
 * Cabecera compacta del documento imprimible para ajuste en 1 sola página.
 */
export function HeaderLiquidacionComponent(entity) {
  const cedulaFormateada = entity.formatCedula ? entity.formatCedula(entity.cc) : (entity.cc || '');

  return `
    <style>
      .liqdoc-header {
        font-family: 'Inter', sans-serif;
        border: 1.5px solid #1e40af;
        border-radius: 6px;
        padding: 6px 10px;
        margin-bottom: 6px;
        background: #fff;
        text-align: center;
      }
      .liqdoc-header-stack {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1px;
      }
      .liqdoc-title-main {
        font-size: 16px;
        font-weight: 700;
        color: #1e40af;
        letter-spacing: 0.4px;
        text-transform: uppercase;
        margin: 0;
        line-height: 1.2;
      }
      .liqdoc-prod-name {
        font-size: 8.5px;
        font-weight: 600;
        color: #94a3b8;
        text-transform: uppercase;
        margin: 0;
        letter-spacing: 0.3px;
        line-height: 1.25;
      }
      .liqdoc-auditora-name {
        font-size: 11px;
        font-weight: 600;
        color: #475569;
        text-transform: uppercase;
        margin: 0;
        line-height: 1.25;
      }
      .liqdoc-cedula {
        font-size: 9.5px;
        font-weight: 500;
        color: #475569;
        margin: 0;
        letter-spacing: 0.3px;
        line-height: 1.25;
      }
    </style>

    <div class="liqdoc-header">
      <div class="liqdoc-header-stack">
        <h1 class="liqdoc-title-main">LIQUIDACIÓN DE RODAMIENTO</h1>
        <p class="liqdoc-prod-name">${entity.productora || ''}</p>
        <p class="liqdoc-auditora-name">${entity.auditora || ''}</p>
        <p class="liqdoc-cedula">${cedulaFormateada}</p>
      </div>
    </div>
  `;
}
