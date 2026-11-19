/**
 * Componente: FirmasNovedadComponent
 * Sección de firmas al pie de la plantilla de Novedad.
 */
export function FirmasNovedadComponent(novedad) {
  return `
    <style>
      .nov-firmas {
        margin-top: 25px;
        padding-top: 8px;
        display: flex;
        justify-content: space-between;
        text-align: center;
        page-break-inside: avoid;
      }
      .nov-firma-box {
        width: 45%;
      }
      .nov-firma-line {
        border-bottom: 1.5px solid #000;
        height: 30px;
        margin-bottom: 6px;
      }
      .nov-firma-leyenda {
        font-size: 10px;
        font-weight: bold;
        color: #1e293b;
        margin: 0;
        text-transform: uppercase;
      }
      .nov-firma-sub {
        font-size: 9px;
        color: #666;
        font-weight: 700;
        margin: 2px 0 0;
      }
    </style>

    <div class="nov-firmas">
      <div class="nov-firma-box">
        <div class="nov-firma-line"></div>
        <p class="nov-firma-leyenda">FIRMA DE ACEPTACIÓN</p>
        <p class="nov-firma-sub">Coordinador del Área</p>
      </div>
      <div class="nov-firma-box">
        <div class="nov-firma-line"></div>
        <p class="nov-firma-leyenda">FIRMA DE AUTORIZACIÓN</p>
        <p class="nov-firma-sub">Dirección / Auditoría de Control</p>
      </div>
    </div>
  `;
}
