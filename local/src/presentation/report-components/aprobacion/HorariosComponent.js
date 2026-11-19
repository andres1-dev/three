/**
 * Componente: HorariosComponent
 * Muestra el horario laboral en formato compacto:
 * "Lunes - Sábado de 7:10 a.m. a 4:19 p.m. con 15 min Desayuno y 30 min Almuerzo"
 * Fila inferior: Jornada Neta / Día | Jornada Semanal | Operarios
 */
export function HorariosComponent(entity) {
  let h = entity.horarios;
  if (typeof h === 'string') {
    try { h = JSON.parse(h); } catch (_) { h = null; }
  }

  // ── Formatear hora: "07:10" → "7:10 a.m."
  function fmtHora(raw) {
    if (!raw || raw === '—') return raw || '—';
    const [hStr, mStr] = String(raw).split(':');
    const hNum = parseInt(hStr, 10);
    const mNum = parseInt(mStr || '0', 10);
    if (isNaN(hNum)) return raw;
    const ap = hNum >= 12 ? 'p.m.' : 'a.m.';
    const h12 = hNum % 12 || 12;
    return `${h12}:${String(mNum).padStart(2, '0')} ${ap}`;
  }

  // ── Rango de días compacto
  function getDiasRango() {
    const DIAS = {
      1: 'Lunes', 2: 'Martes', 3: 'Miércoles',
      4: 'Jueves', 5: 'Viernes', 6: 'Sábado', 7: 'Domingo'
    };
    const nums = h?.dias_numeros;
    if (!Array.isArray(nums) || nums.length === 0) {
      // Fallback: si solo hay un conteo de días
      if (h?.dias) return `${h.dias} día${h.dias !== 1 ? 's' : ''}`;
      return '—';
    }
    const sorted = [...nums].sort((a, b) => a - b);
    // Si son consecutivos, mostrar rango "Lunes - Sábado"
    const isConsecutive = sorted.every((v, i) => i === 0 || v === sorted[i - 1] + 1);
    if (sorted.length >= 2 && isConsecutive) {
      return `${DIAS[sorted[0]]} - ${DIAS[sorted[sorted.length - 1]]}`;
    }
    // Si no son todos consecutivos, listar los nombres
    return sorted.map(d => DIAS[d]).filter(Boolean).join(', ') || '—';
  }

  const diasRango = getDiasRango();
  const horaInicio = fmtHora(h?.inicio);
  const horaFin    = fmtHora(h?.fin);
  const desayuno   = h?.desayuno  ? `${h.desayuno} min` : null;
  const almuerzo   = h?.almuerzo  ? `${h.almuerzo} min` : null;

  // Descansos en texto: "con 15 min Desayuno y 30 min Almuerzo"
  const descansoPartes = [];
  if (desayuno) descansoPartes.push(`${desayuno} Desayuno`);
  if (almuerzo) descansoPartes.push(`${almuerzo} Almuerzo`);
  const descansoTexto = descansoPartes.length > 0 ? `con ${descansoPartes.join(' y ')}` : '';

  // Línea principal del horario
  const horarioLineal = (diasRango && diasRango !== '—')
    ? `${diasRango} de ${horaInicio} a ${horaFin}${descansoTexto ? ' ' + descansoTexto : ''}`
    : `${horaInicio} a ${horaFin}${descansoTexto ? ' ' + descansoTexto : ''}`;

  // Jornada neta
  const minDia = h?.minutos_dia != null ? Number(h.minutos_dia) : null;
  const minSem = h?.minutos_semanales != null ? Number(h.minutos_semanales) : null;

  const jornadaDiaHtml = minDia != null
    ? `${minDia} min <span style="color:#64748b;font-weight:500;">(${(minDia / 60).toFixed(1)} hrs)</span>`
    : '—';
  const jornadaSemHtml = minSem != null
    ? `${minSem} min <span style="color:#64748b;font-weight:500;">(${(minSem / 60).toFixed(1)} hrs)</span>`
    : '—';

  const operariosHtml = entity.operarios
    ? `<strong style="color:var(--color-primary);font-size:11pt;">${entity.operarios}</strong>`
    : '—';

  return `
    <div class="section-card">
      <div class="section-header">
        <h4><i class="fas fa-clock"></i> Horarios de Operación y Jornada</h4>
        ${minSem != null ? `<span class="badge-info">${minSem} min / semana</span>` : ''}
      </div>

      <!-- Fila principal: horario compacto en una línea -->
      <div style="padding: 10px 14px 4px;">
        <div style="font-size:9pt;color:var(--color-text-label,#64748b);font-weight:600;
                    text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px;">Horario de Operación</div>
        <div style="font-size:10pt;color:var(--color-text-main,#1e293b);font-weight:500;line-height:1.5;">
          <i class="fas fa-sun" style="color:#f59e0b;margin-right:5px;"></i>${horarioLineal}
        </div>
      </div>

      <!-- Fila inferior: 3 columnas simétricas con separadores -->
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;
                  margin-top:8px;border-top:1px solid var(--color-border,#e2e8f0);">
        <div style="padding:8px 14px;text-align:center;">
          <div style="font-size:7.5pt;color:#64748b;font-weight:600;text-transform:uppercase;
                      letter-spacing:.05em;margin-bottom:3px;">Jornada Neta / Día</div>
          <div style="font-size:10.5pt;color:var(--color-primary,#3f51b5);font-weight:800;">${jornadaDiaHtml}</div>
        </div>
        <div style="padding:8px 14px;text-align:center;
                    border-left:1px solid var(--color-border,#e2e8f0);
                    border-right:1px solid var(--color-border,#e2e8f0);">
          <div style="font-size:7.5pt;color:#64748b;font-weight:600;text-transform:uppercase;
                      letter-spacing:.05em;margin-bottom:3px;">Jornada Neta / Semana</div>
          <div style="font-size:10.5pt;color:var(--color-primary,#3f51b5);font-weight:800;">${jornadaSemHtml}</div>
        </div>
        <div style="padding:8px 14px;text-align:center;">
          <div style="font-size:7.5pt;color:#64748b;font-weight:600;text-transform:uppercase;
                      letter-spacing:.05em;margin-bottom:3px;">Número de Operarios</div>
          <div style="font-size:10.5pt;color:var(--color-primary,#3f51b5);font-weight:800;">${operariosHtml}</div>
        </div>
      </div>
    </div>
  `;
}
