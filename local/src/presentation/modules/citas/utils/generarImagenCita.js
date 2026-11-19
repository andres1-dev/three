/**
 * generarImagenCita.js
 * Imagen composite profesional — diseño minimalista blanco/gris.
 *
 * Layout (840px × alto dinámico):
 *
 *  ┌──────────────────────────────────────────────────────┐
 *  │ HEADER  —  OP · Referencia   |   Planta · Proceso   │  64px  blanco
 *  ├──────────────────────────────────────────────────────┤
 *  │ CITA    —  📅 Fecha completa · Hora AM/PM            │  48px  gris muy claro
 *  ├────────────────────────┬─────────────────────────────┤
 *  │  FOTO PRENDA           │  FOTO ETIQUETA / PRECIO     │  340px
 *  │  [badge género]        │                             │
 *  ├────────────────────────┴─────────────────────────────┤
 *  │ CURVA DE PRODUCCIÓN  (tabla limpia)                  │  dinámico
 *  ├──────────────────────────────────────────────────────┤
 *  │ FOOTER  —  auditado por · cantidad                   │  36px
 *  └──────────────────────────────────────────────────────┘
 */

import { compartirWhatsApp } from '../../archivo/utils/generarMensajeWhatsAppCalidad.js';

// ── Paleta única: blanco / gris / negro ───────────────────────────────────────
const C = {
    white:    '#ffffff',
    bg:       '#f8fafc',       // gris casi blanco
    line:     '#e2e8f0',       // separador
    muted:    '#94a3b8',       // texto secundario
    sub:      '#64748b',       // texto terciario
    text:     '#1e293b',       // texto principal
    accent:   '#0f172a',       // negro profundo para énfasis
    // Badge género
    dama:     { bg: '#fff0f6', border: '#fbb6ce', text: '#9d174d' },
    nina:     { bg: '#fdf4ff', border: '#e9d5ff', text: '#6b21a8' },
    caballero:{ bg: '#eff6ff', border: '#bfdbfe', text: '#1e40af' },
    nino:     { bg: '#f0f9ff', border: '#bae6fd', text: '#0c4a6e' },
    unisex:   { bg: '#f8fafc', border: '#e2e8f0', text: '#475569' },
}

const W    = 840
const PAD  = 28
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif'

// ── Badge por género ──────────────────────────────────────────────────────────
function getBadge(genero) {
    const g = (genero || '').toUpperCase().trim()
    if (g === 'DAMA' || g === 'DAMAS' || g === 'MUJER')         return { ...C.dama,      label: 'DAMA'      }
    if (g === 'NIÑA' || g === 'NINA' || g === 'GIRL')           return { ...C.nina,      label: 'NIÑA'      }
    if (g === 'CABALLERO' || g === 'HOMBRE' || g === 'MAN')     return { ...C.caballero, label: 'CABALLERO' }
    if (g === 'NIÑO' || g === 'NINO' || g === 'BOY')            return { ...C.nino,      label: 'NIÑO'      }
    return g ? { ...C.unisex, label: g } : null
}

// ── Helpers canvas ────────────────────────────────────────────────────────────
function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + w - r, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + r)
    ctx.lineTo(x + w, y + h - r)
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    ctx.lineTo(x + r, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - r)
    ctx.lineTo(x, y + r)
    ctx.quadraticCurveTo(x, y, x + r, y)
    ctx.closePath()
}

function clip(ctx, x, y, w, h, r = 0) {
    rrect(ctx, x, y, w, h, r)
    ctx.clip()
}

function line(ctx, y) {
    ctx.fillStyle = C.line
    ctx.fillRect(0, y, W, 1)
}

function fit(ctx, txt, maxW) {
    if (!txt) return ''
    if (ctx.measureText(txt).width <= maxW) return txt
    let t = txt
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1)
    return t + '…'
}

function loadImg(src) {
    return new Promise((res, rej) => {
        if (!src) return rej(new Error('sin src'))
        const i = new Image()
        i.crossOrigin = 'anonymous'
        i.onload  = () => res(i)
        i.onerror = () => rej(new Error('no cargó'))
        i.src = src
    })
}

function cover(ctx, img, x, y, w, h) {
    const ir = img.naturalWidth / img.naturalHeight
    const dr = w / h
    let sx, sy, sw, sh
    if (ir > dr) { sh = img.naturalHeight; sw = sh * dr; sy = 0; sx = (img.naturalWidth - sw) / 2 }
    else         { sw = img.naturalWidth;  sh = sw / dr; sx = 0; sy = (img.naturalHeight - sh) / 2 }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

function fechaCompleta(fechaCita, horaCita) {
    if (!fechaCita) return ''
    try {
        const [y, m, d] = fechaCita.split('-').map(Number)
        const dt   = new Date(y, m - 1, d)
        const dias = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado']
        const mes  = ['enero','febrero','marzo','abril','mayo','junio',
                      'julio','agosto','septiembre','octubre','noviembre','diciembre']
        let s = `${dias[dt.getDay()]}, ${d} de ${mes[m-1]} de ${y}`
        if (horaCita) {
            const [hh, mm] = horaCita.split(':').map(Number)
            const ampm = hh >= 12 ? 'PM' : 'AM'
            s += `   ·   ${hh % 12 || 12}:${String(mm).padStart(2,'0')} ${ampm}`
        }
        return s
    } catch (_) { return fechaCita }
}

// ── SECCIÓN 1: HEADER ─────────────────────────────────────────────────────────
function drawHeader(ctx, { op, referencia, planta, proceso }) {
    const H = 64
    ctx.fillStyle = C.white
    ctx.fillRect(0, 0, W, H)

    // OP
    ctx.font = `700 20px ${FONT}`
    ctx.fillStyle = C.accent
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    const opStr = op ? `OP ${op}` : '—'
    ctx.fillText(opStr, PAD + 14, H / 2 - 9)

    // Referencia debajo
    if (referencia) {
        ctx.font = `400 13px ${FONT}`
        ctx.fillStyle = C.sub
        ctx.fillText(`Ref. ${referencia}`, PAD + 14, H / 2 + 10)
    }

    // Planta + proceso a la derecha
    const rightX = W - PAD
    ctx.textAlign = 'right'
    if (planta) {
        ctx.font = `600 13px ${FONT}`
        ctx.fillStyle = C.text
        ctx.fillText(fit(ctx, planta.toUpperCase(), 280), rightX, H / 2 - 9)
    }
    if (proceso) {
        ctx.font = `400 11px ${FONT}`
        ctx.fillStyle = C.muted
        ctx.fillText(proceso.toUpperCase(), rightX, H / 2 + 10)
    }

    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    line(ctx, H)
    return H
}

// ── SECCIÓN 2: BANNER CITA ────────────────────────────────────────────────────
function drawBannerCita(ctx, { fechaCita, horaCita }, yOff) {
    const H = 48
    ctx.fillStyle = C.bg
    ctx.fillRect(0, yOff, W, H)

    const txt = fechaCompleta(fechaCita, horaCita)
    if (txt) {
        // Ícono calendario (SVG path → primitivas canvas)
        const ix = PAD + 14
        const iy = yOff + H / 2 - 9
        const is = 18

        ctx.strokeStyle = C.sub
        ctx.lineWidth   = 1.5
        ctx.lineJoin    = 'round'

        // Marco calendario
        rrect(ctx, ix, iy + 3, is, is - 3, 2)
        ctx.fillStyle = C.white
        ctx.fill()
        ctx.stroke()

        // Barra superior rellena
        ctx.fillStyle = C.text
        rrect(ctx, ix, iy + 3, is, 6, 2)
        ctx.fill()

        // Pines
        ctx.strokeStyle = C.sub
        ctx.lineWidth = 1.5
        ctx.beginPath(); ctx.moveTo(ix + 5, iy); ctx.lineTo(ix + 5, iy + 6); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(ix + is - 5, iy); ctx.lineTo(ix + is - 5, iy + 6); ctx.stroke()

        // Texto fecha
        ctx.font = `500 13px ${FONT}`
        ctx.fillStyle = C.text
        ctx.textBaseline = 'middle'
        ctx.fillText(txt, ix + is + 12, yOff + H / 2)
        ctx.textBaseline = 'alphabetic'
    }

    line(ctx, yOff + H)
    return H
}

// ── SECCIÓN 3: FOTOS ──────────────────────────────────────────────────────────
async function drawFotos(ctx, { fotoPrenda, fotoEtiqueta, genero }, yOff) {
    const H       = 340
    const GAP     = 1
    const halfW   = Math.floor((W - GAP) / 2)
    const labelH  = 32
    const imgH    = H - labelH
    const badge   = getBadge(genero)

    const getSrc = f => {
        if (!f) return null;
        if (typeof f === 'string') return f;
        return f.url || f.previewUrl ||
            (f.base64 ? `data:${f.mimeType || 'image/jpeg'};base64,${f.base64}` : null);
    };

    const [imgP, imgE] = await Promise.all([
        getSrc(fotoPrenda)   ? loadImg(getSrc(fotoPrenda)).catch(()=>null)   : null,
        getSrc(fotoEtiqueta) ? loadImg(getSrc(fotoEtiqueta)).catch(()=>null) : null,
    ])

    const drawPanel = (img, x, labelTxt, showBadge) => {
        // Fondo imagen
        ctx.fillStyle = '#f1f5f9'
        ctx.fillRect(x, yOff, halfW, imgH)

        if (img) {
            ctx.save()
            ctx.beginPath()
            ctx.rect(x, yOff, halfW, imgH)
            ctx.clip()
            cover(ctx, img, x, yOff, halfW, imgH)
            ctx.restore()
        } else {
            // Placeholder
            ctx.fillStyle = '#f1f5f9'
            ctx.fillRect(x, yOff, halfW, imgH)
            const cx = x + halfW / 2, cy = yOff + imgH / 2
            // Círculo con ícono cámara
            ctx.beginPath()
            ctx.arc(cx, cy - 10, 28, 0, Math.PI * 2)
            ctx.fillStyle = '#e2e8f0'
            ctx.fill()
            // Lente
            ctx.beginPath()
            ctx.arc(cx, cy - 10, 12, 0, Math.PI * 2)
            ctx.fillStyle = '#cbd5e1'
            ctx.fill()
            ctx.beginPath()
            ctx.arc(cx, cy - 10, 6, 0, Math.PI * 2)
            ctx.fillStyle = '#94a3b8'
            ctx.fill()
            ctx.font = `400 12px ${FONT}`
            ctx.fillStyle = C.muted
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText('Sin foto', cx, cy + 22)
            ctx.textAlign = 'left'
            ctx.textBaseline = 'alphabetic'
        }

        // Badge género en esquina superior derecha de la foto de prenda
        if (showBadge && badge) {
            ctx.font = `700 10px ${FONT}`
            const bW = ctx.measureText(badge.label).width + 18
            const bH = 22
            const bX = x + halfW - bW - 10
            const bY = yOff + 10

            rrect(ctx, bX, bY, bW, bH, bH / 2)
            ctx.fillStyle = badge.bg
            ctx.fill()
            ctx.strokeStyle = badge.border
            ctx.lineWidth = 1
            ctx.stroke()

            ctx.fillStyle = badge.text
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText(badge.label, bX + bW / 2, bY + bH / 2)
            ctx.textAlign = 'left'
            ctx.textBaseline = 'alphabetic'
        }

        // Etiqueta inferior
        ctx.fillStyle = C.white
        ctx.fillRect(x, yOff + imgH, halfW, labelH)
        ctx.fillStyle = C.line
        ctx.fillRect(x, yOff + imgH, halfW, 1)

        ctx.font = `600 11px ${FONT}`
        ctx.fillStyle = C.sub
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(labelTxt, x + halfW / 2, yOff + imgH + labelH / 2)
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
    }

    drawPanel(imgP, 0,           'PRENDA',            true)

    // Separador vertical
    ctx.fillStyle = C.line
    ctx.fillRect(halfW, yOff, GAP, H)

    drawPanel(imgE, halfW + GAP, 'ETIQUETA / PRECIO', false)

    line(ctx, yOff + H)
    return H
}

// ── SECCIÓN 4: CURVA ──────────────────────────────────────────────────────────
function drawCurva(ctx, extensiones, yOff) {
    const ROW_H    = 28
    const TITLE_H  = 40
    const COL_C    = 130   // columna color
    const COL_T    = 56    // columna total

    // Título de sección
    ctx.fillStyle = C.white
    ctx.fillRect(0, yOff, W, TITLE_H)

    ctx.font = `600 11px ${FONT}`
    ctx.fillStyle = C.muted
    ctx.textBaseline = 'middle'
    ctx.fillText('CURVA DE PRODUCCIÓN', PAD + 14, yOff + TITLE_H / 2)
    ctx.textBaseline = 'alphabetic'

    if (!extensiones?.length) {
        const eH = 48
        ctx.fillStyle = C.bg
        ctx.fillRect(0, yOff + TITLE_H, W, eH)
        ctx.font = `400 12px ${FONT}`
        ctx.fillStyle = C.muted
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('Sin datos de curva', W / 2, yOff + TITLE_H + eH / 2)
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        line(ctx, yOff + TITLE_H + eH)
        return TITLE_H + eH
    }

    // Construir matriz
    const tallasSet = new Set()
    extensiones.forEach(e => tallasSet.add(e.talla))
    const tallas = Array.from(tallasSet)
    const colW   = Math.floor((W - COL_C - COL_T) / tallas.length)

    const colorMap = new Map()
    extensiones.forEach(e => {
        const c = (e.color || 'ÚNICO').trim()
        if (!colorMap.has(c)) colorMap.set(c, {})
        colorMap.get(c)[e.talla] = (colorMap.get(c)[e.talla] || 0) + e.cantidad
    })
    const filas = Array.from(colorMap.entries())

    const xTot = W - COL_T

    // ── Encabezado de tallas
    const encY = yOff + TITLE_H
    ctx.fillStyle = C.bg
    ctx.fillRect(0, encY, W, ROW_H)
    line(ctx, encY)

    ctx.font = `700 10px ${FONT}`
    ctx.fillStyle = C.sub
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'

    ctx.fillText('COLOR', COL_C / 2, encY + ROW_H / 2)
    tallas.forEach((t, i) => {
        ctx.fillText(t, COL_C + i * colW + colW / 2, encY + ROW_H / 2)
    })
    ctx.font = `700 10px ${FONT}`
    ctx.fillStyle = C.text
    ctx.fillText('TOTAL', xTot + COL_T / 2, encY + ROW_H / 2)

    // Separadores verticales del encabezado
    ctx.fillStyle = C.line
    ctx.fillRect(COL_C - 1, encY, 1, ROW_H)
    ctx.fillRect(xTot - 1,  encY, 1, ROW_H)

    line(ctx, encY + ROW_H)

    let curY = encY + ROW_H

    // ── Filas de colores
    filas.forEach(([color, cants], idx) => {
        ctx.fillStyle = idx % 2 === 0 ? C.white : C.bg
        ctx.fillRect(0, curY, W, ROW_H)

        // Separadores
        ctx.fillStyle = C.line
        ctx.fillRect(COL_C - 1, curY, 1, ROW_H)
        ctx.fillRect(xTot - 1,  curY, 1, ROW_H)

        // Nombre color
        ctx.font = `500 11px ${FONT}`
        ctx.fillStyle = C.text
        ctx.textBaseline = 'middle'
        ctx.textAlign = 'center'
        ctx.fillText(fit(ctx, color.toUpperCase(), COL_C - 12), COL_C / 2, curY + ROW_H / 2)

        // Cantidades
        let rowTotal = 0
        tallas.forEach((t, i) => {
            const v = cants[t] || 0
            rowTotal += v
            ctx.font = `400 11px ${FONT}`
            ctx.fillStyle = v > 0 ? C.text : C.line
            ctx.fillText(v > 0 ? String(v) : '—', COL_C + i * colW + colW / 2, curY + ROW_H / 2)
        })

        // Total fila
        ctx.font = `700 11px ${FONT}`
        ctx.fillStyle = C.text
        ctx.fillText(String(rowTotal), xTot + COL_T / 2, curY + ROW_H / 2)

        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'

        line(ctx, curY + ROW_H - 1)
        curY += ROW_H
    })

    // ── Fila TOTAL
    ctx.fillStyle = C.bg
    ctx.fillRect(0, curY, W, ROW_H)
    ctx.fillStyle = C.line
    ctx.fillRect(0, curY, W, 1)
    ctx.fillRect(COL_C - 1, curY, 1, ROW_H)
    ctx.fillRect(xTot - 1,  curY, 1, ROW_H)

    const granTotal = filas.reduce((s, [, c]) =>
        s + Object.values(c).reduce((ss, v) => ss + v, 0), 0)

    ctx.font = `700 11px ${FONT}`
    ctx.fillStyle = C.text
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'

    ctx.fillText('TOTAL', COL_C / 2, curY + ROW_H / 2)
    tallas.forEach((t, i) => {
        const tot = filas.reduce((s, [, c]) => s + (c[t] || 0), 0)
        ctx.fillText(String(tot), COL_C + i * colW + colW / 2, curY + ROW_H / 2)
    })
    ctx.font = `800 12px ${FONT}`
    ctx.fillText(String(granTotal), xTot + COL_T / 2, curY + ROW_H / 2)

    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'

    line(ctx, curY + ROW_H)
    return TITLE_H + (filas.length + 2) * ROW_H
}

// ── SECCIÓN 5: FOOTER ─────────────────────────────────────────────────────────
function drawFooter(ctx, { cantidadTotal, auditor }, yOff) {
    const H = 36
    ctx.fillStyle = C.white
    ctx.fillRect(0, yOff, W, H)

    const parts = [
        cantidadTotal > 0 && `${Number(cantidadTotal).toLocaleString()} unidades`,
        auditor            && `Auditado por ${auditor}`,
    ].filter(Boolean)

    ctx.font = `400 11px ${FONT}`
    ctx.fillStyle = C.muted
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'right'
    ctx.fillText(parts.join('   ·   '), W - PAD, yOff + H / 2)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    return H
}

// ── API pública ───────────────────────────────────────────────────────────────

/**
 * @param {Object} params
 * @returns {Promise<{ canvas, blob, dataUrl }>}
 */
export async function generarImagenCita({
    op, referencia, planta, proceso,
    genero, cantidadTotal = 0, auditor = '',
    fechaCita, horaCita,
    fotoPrenda, fotoEtiqueta,
    extensiones = [],
    escala = 2
}) {
    // Calcular alto total
    const ROW_H   = 28
    const nColores = new Set(extensiones.map(e => (e.color||'ÚNICO').trim())).size
    const CURVA_H  = extensiones.length
        ? 40 + (nColores + 2) * ROW_H
        : 40 + 48

    const TOTAL_H = 64 + 48 + 340 + CURVA_H + 36 + 2

    const canvas = document.createElement('canvas')
    canvas.width  = W * escala
    canvas.height = TOTAL_H * escala

    const ctx = canvas.getContext('2d')
    ctx.scale(escala, escala)

    ctx.fillStyle = C.white
    ctx.fillRect(0, 0, W, TOTAL_H)

    let y = 0
    y += drawHeader(ctx, { op, referencia, planta, proceso })
    y += drawBannerCita(ctx, { fechaCita, horaCita }, y)
    y += await drawFotos(ctx, { fotoPrenda, fotoEtiqueta, genero }, y)
    y += drawCurva(ctx, extensiones, y)
    drawFooter(ctx, { cantidadTotal, auditor }, y)

    // Borde exterior 1px gris
    ctx.strokeStyle = C.line
    ctx.lineWidth   = 1
    ctx.strokeRect(0.5, 0.5, W - 1, TOTAL_H - 1)

    const dataUrl = canvas.toDataURL('image/jpeg', 0.94)
    const blob    = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.94))

    return { canvas, blob, dataUrl }
}

/**
 * Comparte vía Web Share API con imagen o descarga directa + WhatsApp en fallback.
 * @param {Blob} blob
 * @param {string} [titulo]
 * @param {string} [texto]
 * @returns {Promise<{ shared: boolean, downloaded: boolean, aborted?: boolean, metodo: string }>}
 */
export async function compartirImagenCita(blob, titulo = 'Cita', texto = '') {
    const fileName = `${titulo}.jpg`;
    const file = new File([blob], fileName, { type: 'image/jpeg' });

    // 1. Web Share API con archivo (Móvil Android, iOS Safari 15+, Windows/Mac nativo)
    if (navigator?.canShare && navigator.canShare({ files: [file] })) {
        try {
            await navigator.share({ files: [file], title: titulo, text: texto });
            return { shared: true, downloaded: false, metodo: 'share' };
        } catch (shareErr) {
            if (shareErr.name === 'AbortError' || shareErr.name === 'NotAllowedError') {
                return { shared: false, downloaded: false, aborted: true, metodo: 'aborted' };
            }
            console.warn('[Citas] navigator.share con archivos falló, usando fallback:', shareErr.message);
        }
    }

    // 2. Fallback: descarga directa del archivo en el navegador
    const blobUrl = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), {
        href: blobUrl,
        download: fileName,
        rel: 'noopener'
    });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);

    // Si hay texto formateado, copiarlo al portapapeles para facilitar el pegado manual en PC
    if (texto && navigator?.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(texto);
        } catch (_) {}
    }

    // En fallback de PC/Desktop, también abrimos WhatsApp para enviar el mensaje
    try {
        await compartirWhatsApp('', texto);
    } catch (_) {}

    return { shared: false, downloaded: true, metodo: 'descarga' };
}
