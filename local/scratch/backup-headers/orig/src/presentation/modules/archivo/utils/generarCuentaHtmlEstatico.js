/**
 * Genera el documento HTML estático y autosuficiente de la Cuenta de Cobro
 * para renderizado y descarga/compartir en PDF.
 *
 * Utiliza exactamente las mismas clases, medidas, tipografía y diseño CSS
 * de la plantilla original (reports/cuenta.html).
 */
import { CuentaDeCobroEntity } from '../../../../core/report-entities/cuenta/CuentaDeCobroEntity.js';
import { HtmlCuentaRenderer } from '../../../../infrastructure/report-renderers/HtmlCuentaRenderer.js';

export function generarCuentaHtmlEstatico(rawData = {}) {
    const entity = new CuentaDeCobroEntity(rawData);
    const renderer = new HtmlCuentaRenderer();
    const firmaPerfil = rawData.incluir_firma !== false ? (rawData.firma_svg || rawData.beneficiario?.firma_svg || '') : '';
    const bodyMarkup = renderer.render(entity, firmaPerfil);

    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=816, initial-scale=1.0">
  <title>Cuenta de Cobro — ${entity.empresa.nombre} — ${entity.beneficiario.nombres || ''}</title>

  <!-- Tipografía idéntica a la plantilla de impresión -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">

  <style>
    /* ============================================================================
       Cuenta de cobro · Hoja de estilos del documento (100% idéntico a cuenta.html)
       ========================================================================== */
    :root {
      --ancho-hoja: 8.5in;   /* 215,9 mm: ancho carta */
      --alto-hoja: 11in;     /* 279,4 mm: alto carta  */
      --margen-hoja: 0.5in;  /* 12,7 mm de margen interno de la hoja */

      --tinta: #2c4a6b;
      --tinta-media: #3a5570;
      --tinta-tenue: #5a7590;
      --linea: #a8bcd0;
      --linea-fuerte: #7a95b0;
      --fondo: #f3f6fa;

      --color-primary: #1e293b;
      --color-border: #e2e8f0;
      --color-text-main: #0f172a;
    }

    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    html, body {
      width: 816px;
      height: 1056px;
      margin: 0;
      padding: 0;
      background: #ffffff;
      font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: var(--tinta-media);
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    .interfaz {
      width: 816px;
      height: 1056px;
      display: flex;
      flex-direction: column;
      align-items: center;
      background: #ffffff;
    }

    /* Hoja carta */
    .lienzo {
      width: 816px;
      height: 1056px;
      background: #ffffff;
      position: relative;
    }

    .hoja {
      width: 816px;
      height: 1056px;
      padding: var(--margen-hoja);
      background: #ffffff;
      overflow: hidden;
      box-sizing: border-box;
    }

    /* Marco interior del documento */
    .marco {
      width: 100%;
      height: 100%;
      border: 2px solid var(--tinta);
      border-radius: 1rem;
      padding: 24px 30px 26px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      background: #ffffff;
    }

    /* Área útil del documento */
    .documento {
      width: 100%;
      height: 100%;
      flex: 1;
      display: flex;
      flex-direction: column;
      font-size: 15px;
      line-height: 1.4;
      color: var(--tinta-media);
    }

    /* Fecha */
    .fecha {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 13px;
      color: var(--tinta-media);
      margin-bottom: 48px;
    }

    .fecha strong {
      font-weight: 700;
      letter-spacing: 0.3px;
      color: var(--tinta);
    }

    /* Encabezado */
    .header {
      text-align: center;
      margin-bottom: 20px;
    }

    .header h1 {
      font-size: 26px;
      font-weight: 800;
      line-height: 1.15;
      letter-spacing: 0.5px;
      color: var(--tinta);
      margin-bottom: 2px;
      text-transform: uppercase;
    }

    .header .nit {
      font-size: 13px;
      font-weight: 500;
      color: var(--tinta-tenue);
    }

    /* Debe a */
    .debe-a {
      text-align: center;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 1px;
      color: var(--tinta);
      margin: 18px 0 14px;
    }

    /* Filas de datos */
    .data-row {
      display: grid;
      grid-template-columns: 200px 1fr;
      align-items: center;
      gap: 16px;
      margin-bottom: 9px;
    }

    .data-label {
      font-size: 13.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      color: var(--tinta);
      text-align: right;
    }

    .data-value {
      font-size: 15px;
      font-weight: 500;
      line-height: 1.5;
      color: var(--tinta-media);
      border-bottom: 1.5px solid var(--linea);
      padding-bottom: 3px;
      padding-left: 4px;
    }

    /* Por concepto de */
    .concepto-label {
      text-align: center;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.8px;
      color: var(--tinta);
      margin: 22px 0 12px;
    }

    .concepto-value {
      width: 90%;
      margin: 0 auto 20px;
      text-align: center;
      font-size: 16px;
      font-weight: 600;
      line-height: 1.35;
      color: var(--tinta);
      border-bottom: 2px solid var(--linea);
      padding-bottom: 6px;
    }

    /* Total y letras */
    .total-line {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }

    .total-line .label {
      font-size: 13px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      color: var(--tinta);
      min-width: 64px;
    }

    .total-line .value-box {
      font-size: 26px;
      font-weight: 800;
      line-height: 1.2;
      letter-spacing: 0.5px;
      color: var(--tinta);
      background: #f5f9fd;
      border: 2px solid var(--linea-fuerte);
      border-radius: 0.6rem;
      padding: 5px 20px;
    }

    .total-line .value-text {
      flex: 1;
      font-size: 15px;
      font-weight: 500;
      line-height: 1.5;
      color: var(--tinta-media);
      border-bottom: 1.5px solid var(--linea);
      padding: 4px 10px;
    }

    /* Tabla de retenciones tributarias */
    .tabla {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      margin-top: 26px;
      border: 1.5px solid var(--linea-fuerte);
      border-radius: 0.8rem;
      overflow: hidden;
    }

    .tabla th,
    .tabla td {
      border-right: 1px solid var(--linea);
      border-bottom: 1px solid var(--linea);
      padding: 7px 8px;
    }

    .tabla th:last-child,
    .tabla td:last-child {
      border-right: none;
    }

    .tabla tr:last-child td {
      border-bottom: none;
    }

    .tabla th {
      background: #e4ecf5;
      color: var(--tinta);
      font-size: 11.5px;
      font-weight: 700;
      line-height: 1.3;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      text-align: center;
    }

    .tabla th:first-child {
      text-align: left;
      padding-left: 12px;
    }

    .tabla td {
      background: #ffffff;
      font-size: 12.5px;
      font-weight: 500;
      line-height: 1.4;
      color: var(--tinta-media);
      text-align: center;
    }

    .tabla td:first-child {
      text-align: left;
      padding-left: 12px;
    }

    .tabla tbody tr:nth-child(even) td {
      background: #f8fbfe;
    }

    .tabla .check {
      font-weight: 700;
      color: var(--tinta);
      font-size: 13px;
    }

    /* Firmas */
    .firmas {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 40px;
      margin-top: auto;
      padding-top: 22px;
    }

    .firma-block {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }

    .firma-linea {
      width: 100%;
      min-height: 52px;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      border-bottom: 1.5px solid var(--linea-fuerte);
      padding-bottom: 3px;
    }

    .firma-svg {
      width: 100%;
      max-width: 210px;
      max-height: 52px;
      height: auto;
      display: block;
    }

    .firma-label {
      width: 100%;
      margin-top: 6px;
      font-size: 11.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: var(--tinta);
    }
  </style>
</head>
<body>
  ${bodyMarkup}
</body>
</html>`;
}
