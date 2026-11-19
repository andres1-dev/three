/**
 * Componente: TablaLineaComponent
 * Tabla de UNA línea del documento:
 * - Textos en color negro nítido (#000000) para máxima legibilidad en impresión.
 * - Plantas y números con tipografía regular sin negrita (font-weight: 400).
 * - Columna explícita "Línea" después de "Planta".
 */
export function TablaLineaComponent(entity, linea) {
  const data = entity.lineas?.[linea];
  if (!data) return '';

  const dias = entity.getDiasEtiqueta();
  const plantas = entity.getPlantas(linea);

  const filas = plantas.map(planta => `
      <tr>
        <td class="planta">${planta.nombre}</td>
        <td class="linea-col">${linea}</td>
        ${dias.map(dia => {
          const visitas = planta.visitasPorDia?.[dia] || 0;
          return `<td class="dia ${visitas > 0 ? 'marca' : ''}">${visitas > 0 ? visitas : ''}</td>`;
        }).join('')}
        <td class="num">${planta.totalVisitas}</td>
        <td class="num">${entity.formatValor(planta.valor)}</td>
      </tr>
  `).join('');

  const totalesDia = dias.map(dia => {
    const total = plantas.reduce((sum, p) => sum + (p.visitasPorDia?.[dia] || 0), 0);
    return `<td class="dia">${total > 0 ? total : ''}</td>`;
  }).join('');

  const total = entity.getTotalLinea(linea);

  // SVG estilo FontAwesome en azul #1e40af
  const SVG_LINEA_ICON = `
    <svg viewBox="0 0 512 512" width="10" height="10" fill="currentColor" style="vertical-align: -1px; margin-right: 5px; display: inline-block;">
      <path d="M12.41 187.59l236 116a16 16 0 0014.18 0l236-116a16 16 0 000-28.62l-236-116a16 16 0 00-14.18 0l-236 116a16 16 0 000 28.62zM248.59 347.59a16 16 0 0014.18 0l236-116a16 16 0 000-28.62L480 211.72 262.59 318.59a16 16 0 01-14.18 0L32 211.72l-18.41-9a16 16 0 000 28.62l235 116.25zM498.41 299.72L480 290.72 262.59 397.59a16 16 0 01-14.18 0L32 290.72l-18.41 9a16 16 0 000 28.62l236 116a16 16 0 0014.18 0l236-116a16 16 0 000-28.62z"/>
    </svg>
  `;

  return `
    <style>
      .liqdoc-linea {
        font-family: 'Inter', sans-serif;
        margin-bottom: 5px;
        page-break-inside: avoid;
        width: 100%;
      }
      .liqdoc-linea h2 {
        font-family: 'Inter', sans-serif;
        font-size: 9.5px;
        font-weight: 700;
        color: #1e40af;
        text-transform: uppercase;
        letter-spacing: 0.3px;
        margin: 0 0 3px;
        display: flex;
        align-items: center;
      }
      .liqdoc-table-wrap {
        width: 100%;
        border: 1px solid #CBD5E1;
        border-radius: 8px;
        overflow: hidden;
        background: #FFFFFF;
        box-sizing: border-box;
      }
      .liqdoc-table {
        font-family: 'Inter', sans-serif;
        width: 100%;
        border-collapse: separate;
        border-spacing: 0;
        table-layout: auto;
      }
      .liqdoc-table th,
      .liqdoc-table td {
        border: none;
        border-bottom: 1px solid #CBD5E1;
        border-right: 1px solid #CBD5E1;
        padding: 2px 3px;
        font-size: 8px;
        font-weight: 400;
        text-align: center;
        vertical-align: middle;
        line-height: 1.25;
        color: #000000;
      }
      .liqdoc-table tr th:last-child,
      .liqdoc-table tr td:last-child {
        border-right: none;
      }
      .liqdoc-table tr:last-child td {
        border-bottom: none;
      }
      .liqdoc-table thead th {
        background: #f8fafc;
        color: #000000;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.2px;
        font-size: 7.5px;
        white-space: nowrap;
        padding: 3px 3px;
      }
      .liqdoc-table th.planta,
      .liqdoc-table td.planta {
        text-align: left;
        font-weight: 400;
        color: #000000;
        padding: 2px 6px;
        width: auto;
        min-width: 90px;
      }
      .liqdoc-table th.linea-col,
      .liqdoc-table td.linea-col {
        text-align: center;
        white-space: nowrap;
        padding: 2px 4px;
        width: 1%;
        min-width: 50px;
        font-size: 7.5px;
        font-weight: 400;
        color: #000000;
      }
      .liqdoc-table th.dia {
        width: 25px;
        min-width: 25px;
        max-width: 25px;
        padding: 2px 1px;
        text-align: center;
        font-size: 8px;
        font-weight: 700;
        color: #000000;
      }
      .liqdoc-table td.dia {
        width: 25px;
        min-width: 25px;
        max-width: 25px;
        padding: 2px 1px;
        text-align: center;
        font-size: 8px;
        font-weight: 400;
        color: #000000;
      }
      .liqdoc-table td.marca { 
        background: #dbeafe !important; 
        color: #1e40af !important; 
        font-weight: 700; 
      }
      .liqdoc-table th.num, .liqdoc-table td.num {
        text-align: center;
        white-space: nowrap;
        width: 1%;
        min-width: 55px;
        padding: 2px 5px;
        font-weight: 400;
        color: #000000;
      }
      .liqdoc-table tr.total td {
        background: #f8fafc;
        font-weight: 600;
        color: #000000;
      }
      .liqdoc-table tr.total td.num {
        text-align: center;
        color: #000000;
        font-weight: 600;
      }
    </style>

    <section class="liqdoc-linea">
      <h2>${SVG_LINEA_ICON}<span>${linea}</span></h2>
      <div class="liqdoc-table-wrap">
        <table class="liqdoc-table">
          <thead>
            <tr>
              <th class="planta">Planta</th>
              <th class="linea-col">Línea</th>
              ${dias.map(dia => `<th class="dia">${dia}</th>`).join('')}
              <th class="num"># Visitas</th>
              <th class="num">Valor</th>
            </tr>
          </thead>
          <tbody>
            ${filas}
            <tr class="total">
              <td class="planta" colspan="2">TOTAL</td>
              ${totalesDia}
              <td class="num">${total.visitas}</td>
              <td class="num">${entity.formatValor(total.valor)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  `;
}
