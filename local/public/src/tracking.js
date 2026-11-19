/* ============================================================
   tracking.js — Vista de Seguimiento de Novedad Pública
   Renderiza el estado, stepper, historial y chat interactivo
   ============================================================ */

const TrackState = {
    currentNovedad: null,
    realtimeChannel: null,
    chatChannel: null,
    chatNovedadId: null,
    chatLote: null,
    chatPlanta: null,
    supabase: null
};

// ── Utils ─────────────────────────────────────────────────────────────────────
function parseDate(val) {
    if (!val) return null;
    if (typeof val === 'number') return new Date(val);
    const s = String(val).trim();
    if (!s) return null;
    const d = new Date(s);
    if (!isNaN(d.getTime())) return d;
    const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    return null;
}

function formatDuracion(ms) {
    if (!ms || ms <= 0) return null;
    const mins = Math.floor(ms / 60000);
    const hrs = Math.floor(mins / 60);
    const days = Math.floor(hrs / 24);
    if (days > 0) return `${days}d ${hrs % 24}h`;
    if (hrs > 0) return `${hrs}h ${mins % 60}m`;
    return `${mins}m`;
}

function parseHistorial(raw) {
    const map = {};
    if (!raw) return map;
    String(raw).split('|').forEach(entry => {
        const m = entry.match(/->(\w+)@(.+)/);
        if (m) { const d = new Date(m[2]); if (!isNaN(d)) map[m[1]] = d; }
    });
    return map;
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Cargar Seguimiento ────────────────────────────────────────────────────────
async function loadTracking(idNovedad) {
    if (!idNovedad) {
        renderTrackEmpty('Ingresa el código de reporte para consultar su estado');
        return;
    }

    renderTrackSkeleton();
    const topBar = document.getElementById('seg-top-bar') || document.getElementById('seg-action-bar');
    if (topBar) topBar.style.display = 'flex';

    try {
        const result = await window.npApi.getSeguimiento(idNovedad);
        if (!result.success || !result.novedad) {
            renderTrackEmpty('Novedad no encontrada. Verifica que el número de reporte sea correcto.');
            return;
        }
        TrackState.currentNovedad = result.novedad;
        renderTracking(result.novedad);
        setupRealtime(idNovedad);
        // Abrir canal de chat inmediatamente para recibir notificaciones
        // aunque el modal esté cerrado
        setupChatRealtime(idNovedad);
    } catch (err) {
        renderTrackEmpty(`Error al consultar: ${err.message}`);
    }
}

async function refreshTracking() {
    const id = TrackState.currentNovedad?.id_novedad
        || document.getElementById('segSearchInput')?.value?.trim()
        || new URLSearchParams(window.location.search).get('id');
    if (!id) return;
    const btn = document.getElementById('refresh-btn');
    if (btn) btn.innerHTML = '<i class="fas fa-sync-alt fa-spin"></i> <span>Actualizando...</span>';
    await loadTracking(id);
    if (btn) btn.innerHTML = '<i class="fas fa-sync-alt"></i> <span>Actualizar</span>';
}

function renderTrackSkeleton() {
    const container = document.getElementById('tracking-container');
    container.innerHTML = `
        <div class="skeleton-card">
            <div style="display:flex;align-items:center;gap:12px;">
                <div class="skeleton-line" style="width:12px;height:12px;border-radius:50%;flex-shrink:0;"></div>
                <div style="flex:1;">
                    <div class="skeleton-line" style="width:40%;height:16px;margin-bottom:6px;"></div>
                    <div class="skeleton-line" style="width:60%;height:12px;"></div>
                </div>
                <div class="skeleton-line" style="width:80px;height:20px;border-radius:20px;"></div>
            </div>
        </div>
    `;
}

function renderTrackEmpty(msg) {
    const container = document.getElementById('tracking-container');
    container.innerHTML = `
        <div class="seg-state-box">
            <i class="fas fa-search-location"></i>
            <div class="title">Seguimiento de Novedad</div>
            <div class="sub">${escapeHtml(msg)}</div>
        </div>
    `;
}

// ── Render Principal ──────────────────────────────────────────────────────────
function renderTracking(nov) {
    const sub = document.getElementById('headerSubtitle');
    if (sub) sub.textContent = nov.id_novedad || 'Seguimiento';

    const container = document.getElementById('tracking-container');
    container.innerHTML = buildCard(nov);

    const card = container.querySelector('.seg-card');
    if (card) card.classList.add('open');
}

function buildCard(nov) {
    const id = nov.id_novedad || '';
    const estado = (nov.estado || 'PENDIENTE').toUpperCase();
    const stateLabels = {
        PENDIENTE: 'Pendiente',
        ELABORACION: 'En proceso',
        FINALIZADO: 'Solucionado',
        RESUELTA: 'Solucionado'
    };
    const label = stateLabels[estado] || estado;

    let fechaStr = '';
    if (nov.fecha) {
        const d = parseDate(nov.fecha);
        if (d) fechaStr = d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        else fechaStr = nov.fecha;
    }

    const descHtml = nov.descripcion
        ? `<div class="seg-desc">${escapeHtml(String(nov.descripcion).substring(0, 250))}${nov.descripcion.length > 250 ? '...' : ''}</div>`
        : '';

    const safeId = (id || '').replace(/'/g, "\\'");
    const safePlanta = (nov.planta || '').replace(/'/g, "\\'");
    const safeLote = String(nov.op || nov.id || nov.lote || '').replace(/'/g, "\\'");
    const isArchived = String(nov.chat || '').startsWith('https://');
    const solucion = nov.comentarios || '';

    return `
        <div class="seg-card st-${estado}" id="card-${id}">
            <div class="seg-card-header" onclick="toggleCard('${safeId}')">
                <div class="seg-state-dot"></div>
                <div class="seg-header-main">
                    <div class="seg-lote">
                        <i class="fas fa-barcode" style="color:#94a3b8;margin-right:5px;font-size:0.7rem;"></i>
                        OP ${nov.op || nov.id || nov.lote || 'S/N'}
                        <span class="seg-area-badge">${nov.area || ''}</span>
                    </div>
                    <div class="seg-meta">${fechaStr}${nov.cantidad_solicitada ? ` · ${nov.cantidad_solicitada} UND` : ''}</div>
                </div>
                <span class="seg-badge badge-${estado}">${label}</span>
                <i class="fas fa-chevron-down seg-chevron"></i>
            </div>
            <div class="seg-card-body">
                <div class="seg-card-body-inner">
                    <div class="seg-stepper">${buildStepperHtml(estado, nov.historial_estados, nov.fecha, safeId, safePlanta, safeLote, isArchived, solucion)}</div>
                    ${descHtml}
                    <div class="seg-card-footer">
                        <div class="seg-date-info">
                            <i class="fas fa-hashtag" style="margin-right:3px;"></i>${id || 'S/ID'}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

window.toggleCard = function (id) {
    const card = document.getElementById(`card-${id}`);
    if (card) card.classList.toggle('open');
};

// ── Stepper ───────────────────────────────────────────────────────────────────
function buildStepperHtml(estado, historialRaw, fechaCreacion, safeId, safePlanta, safeLote, isArchived, solucion) {
    const stateOrder = { PENDIENTE: 0, ELABORACION: 1, FINALIZADO: 2, RESUELTA: 2 };
    const currentIdx = stateOrder[estado] ?? 0;
    const historial = parseHistorial(historialRaw);
    const isFinalizado = estado === 'FINALIZADO' || estado === 'RESUELTA';

    const tsCreacion = fechaCreacion ? parseDate(fechaCreacion) : null;
    const tsElaboracion = historial['ELABORACION'] || null;
    const tsFinalizado = historial['FINALIZADO'] || historial['RESUELTA'] || null;

    const steps = [
        { icon: 'fa-file-alt', label: 'Reporte Recibido', desc: 'Tu novedad fue registrada en el sistema', ts: tsCreacion },
        { icon: 'fa-tools', label: 'En Elaboración', desc: 'El equipo está trabajando en la solución', ts: tsElaboracion },
        { icon: 'fa-check-circle', label: 'Solucionado', desc: 'La novedad ha sido resuelta', ts: tsFinalizado },
        { icon: 'fa-comments', label: 'Consultar', desc: '¿Tienes dudas? Escríbenos', ts: null, isChat: true }
    ];

    return steps.map((step, idx) => {
        const isDone = idx < currentIdx;
        const isActive = idx === currentIdx;
        const isFinal = isFinalizado && idx === 2;
        const isChat = !!step.isChat;

        let dotClass = '';
        if (isDone) dotClass = 'done';
        else if (isFinal) dotClass = 'done-final';
        else if (isActive) dotClass = 'active';

        let lblClass = '';
        if (isDone || isFinal) lblClass = 'done';
        else if (isActive) lblClass = 'active';

        const showLine = idx < steps.length - 1;
        const lineClass = isDone ? 'done' : '';

        // Duración
        let durChip = '';
        if (showLine && isDone && !isChat && !steps[idx + 1]?.isChat && step.ts && steps[idx + 1]?.ts) {
            const dur = formatDuracion(steps[idx + 1].ts - step.ts);
            if (dur) durChip = `<div class="seg-step-dur"><i class="fas fa-clock" style="font-size:0.45rem;"></i>${dur}</div>`;
        }

        // Timestamp
        let tsHtml = '';
        if (step.ts && (isDone || isFinal || isActive)) {
            tsHtml = `<div style="font-size:0.65rem;color:#80868b;margin-top:2px;">
                ${step.ts.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })}
                ${step.ts.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
            </div>`;
        }

        let lineCol = '';
        if (!isChat && showLine) {
            lineCol = `<div class="seg-step-connector-wrap"><div class="seg-step-connector ${lineClass}"></div>${durChip}</div>`;
        }

        const chatDotAttrs = isChat
            ? (isFinalizado
                ? `style="background:#10b981;border-color:#10b981;color:white;box-shadow:0 4px 10px rgba(16,185,129,0.2);"`
                : `id="chat-notify-dot" style="background:linear-gradient(135deg,#667eea,#764ba2);border-color:#667eea;color:white;cursor:pointer;" onclick="openChat('${safeId}','${safePlanta}','${safeLote}',${isArchived})"`
            ) : '';

        let textContent = '';
        if (isChat) {
            if (isFinalizado) {
                textContent = `<div style="flex:1;">
                    ${solucion
                        ? `<div style="margin-top:2px;font-size:0.78rem;color:#047857;background:#ecfdf5;border:1px solid #a7f3d0;border-left:4px solid #10b981;border-radius:10px;padding:10px 14px;line-height:1.55;">${escapeHtml(solucion)}</div>`
                        : `<div class="seg-step-desc">La novedad fue resuelta por el equipo.</div>`
                    }
                </div>`;
            } else {
                textContent = `<div>
                    <div id="chat-notify-label" class="seg-step-label" style="color:#667eea;cursor:pointer;"
                         onclick="openChat('${safeId}','${safePlanta}','${safeLote}',${isArchived})">Consultar</div>
                    <div class="seg-step-desc">¿Tienes dudas? Escríbenos</div>
                </div>`;
            }
        } else {
            textContent = `
                <div class="seg-step-label ${lblClass}">
                    ${step.label}
                    ${isActive && !isFinalizado ? `<span style="margin-left:5px;background:#fef3c7;color:#d97706;font-size:0.55rem;font-weight:800;padding:1px 6px;border-radius:10px;">ACTUAL</span>` : ''}
                    ${isDone || isFinal ? `<i class="fas fa-check" style="margin-left:4px;font-size:0.58rem;color:#10b981;"></i>` : ''}
                </div>
                <div class="seg-step-desc">${step.desc}</div>
                ${tsHtml}
            `;
        }

        return `
            <div class="seg-step">
                <div class="seg-step-line-col">
                    <div class="seg-step-dot ${dotClass}" ${chatDotAttrs}>
                        <i class="fas ${isFinalizado && isChat ? 'fa-lightbulb' : step.icon}"></i>
                    </div>
                    ${lineCol}
                </div>
                <div class="seg-step-text" style="${isChat ? `display:flex;align-items:${isFinalizado ? 'flex-start' : 'center'};` : ''}">
                    ${textContent}
                </div>
            </div>
        `;
    }).join('');
}

// ── Realtime ──────────────────────────────────────────────────────────────────
function setupRealtime(idNovedad) {
    if (!window.supabase) return;
    cleanupRealtime();
    try {
        TrackState.supabase = window.npApi.createRealtimeClient();
        if (!TrackState.supabase) return;
        const idNov = String(idNovedad).trim().toUpperCase();
        TrackState.realtimeChannel = TrackState.supabase
            .channel(`novedad-pub:${idNov}`)
            .on('postgres_changes', {
                event: 'UPDATE',
                schema: 'public',
                table: 'novedades',
                filter: `id_novedad=eq.${idNov}`
            }, payload => {
                if (payload.new) {
                    TrackState.currentNovedad = { ...TrackState.currentNovedad, ...payload.new };
                    renderTracking(TrackState.currentNovedad);
                }
            })
            .subscribe();
    } catch (_) { }
}

function cleanupRealtime() {
    try {
        if (TrackState.realtimeChannel) TrackState.supabase?.removeChannel(TrackState.realtimeChannel);
        if (TrackState.chatChannel) TrackState.supabase?.removeChannel(TrackState.chatChannel);
    } catch (_) { }
    TrackState.realtimeChannel = null;
    TrackState.chatChannel = null;
}

// ── Chat Modal ─────────────────────────────────────────────────────────────────
let _chatImgBase64 = null;

window.openChat = function (idNovedad, planta, lote, isArchived) {
    if (isArchived) {
        Swal.fire({
            icon: 'info',
            title: 'Chat Archivado',
            text: 'El chat de esta novedad ha sido archivado.',
            confirmButtonColor: '#667eea'
        });
        return;
    }

    TrackState.chatNovedadId = idNovedad;
    TrackState.chatPlanta = planta;
    TrackState.chatLote = lote;

    const modal = document.getElementById('chatModal');
    const sub = document.getElementById('chatModalSubtitle');
    if (sub) sub.textContent = `${planta} — OP ${lote}`;
    if (modal) modal.classList.remove('hidden');

    // Limpiar notificación al abrir el chat
    _resetNotifyDot();

    loadChatMessages(idNovedad);
    // Solo crear el canal si no existe ya (puede estar activo desde loadTracking)
    if (!TrackState.chatChannel) {
        setupChatRealtime(idNovedad);
    }
};

window.closeChat = function () {
    if (document.activeElement && document.getElementById('chatModal')?.contains(document.activeElement)) {
        document.activeElement.blur();
    }
    const modal = document.getElementById('chatModal');
    if (modal) modal.classList.add('hidden');
    // NO destruir el canal — sigue activo para recibir notificaciones
    // mientras el modal esté cerrado. Se destruye en cleanupRealtime().
};

function formatFullDateTime(val) {
    const d = parseDate(val);
    if (!d) return '';
    try {
        return d.toLocaleString('es-CO', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
        });
    } catch (_) {
        return '';
    }
}

function bindCheckTaps(parentEl) {
    if (!parentEl) return;
    const checks = parentEl.querySelectorAll('.chat-msg-check');
    checks.forEach(el => {
        if (el._boundCheck) return;
        el._boundCheck = true;
        el.addEventListener('click', (e) => {
            e.stopPropagation();
            // Cerrar cualquier tooltip abierto
            document.querySelectorAll('.chat-check-tooltip').forEach(t => t.remove());

            const created = el.dataset.created || '';
            const readAt = el.dataset.read || '';
            const isRead = el.classList.contains('read');

            const tooltip = document.createElement('div');
            tooltip.className = 'chat-check-tooltip';
            tooltip.innerHTML = `
                <div class="chat-check-tooltip-row">
                    <span class="chat-check-tooltip-icon delivered">✓✓</span>
                    <span>Entregado: ${created || '—'}</span>
                </div>
                <div class="chat-check-tooltip-row">
                    <span class="chat-check-tooltip-icon ${isRead ? 'read' : ''}">✓✓</span>
                    <span>Leído: ${readAt || 'Pendiente'}</span>
                </div>
            `;

            const metaContainer = el.closest('.chat-msg-meta') || el.parentElement;
            if (metaContainer) {
                metaContainer.style.position = 'relative';
                metaContainer.appendChild(tooltip);
                const close = () => {
                    tooltip.remove();
                    document.removeEventListener('click', close);
                };
                setTimeout(() => document.addEventListener('click', close), 50);
            }
        });
    });
}

function setupChatRealtime(idNovedad) {
    if (!TrackState.supabase) {
        TrackState.supabase = window.npApi?.createRealtimeClient() || null;
        if (!TrackState.supabase) return;
    }
    if (!idNovedad) return;
    try {
        const idNov = String(idNovedad).trim().toUpperCase();
        TrackState.chatChannel = TrackState.supabase
            .channel(`chat-pub:${idNov}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'chat',
                filter: `id_novedad=eq.${idNov}`
            }, payload => {
                if (!payload.new) return;
                const row = payload.new;
                const modal = document.getElementById('chatModal');
                const modalAbierto = modal && !modal.classList.contains('hidden');

                if (modalAbierto) {
                    // Modal abierto → mostrar el mensaje directamente
                    appendChatMessage(row);
                } else {
                    // Modal cerrado → solo notificar si el mensaje es del ADMIN (equipo)
                    const rol = String(row.rol || '').toUpperCase();
                    if (rol !== 'GUEST') {
                        _incrementNotifyDot();
                    }
                }
            })
            .on('postgres_changes', {
                event: 'UPDATE',
                schema: 'public',
                table: 'chat',
                filter: `id_novedad=eq.${idNov}`
            }, payload => {
                if (!payload.new) return;
                const row = payload.new;
                const msgId = row.id_msg || row.ID_MSG;
                if (!msgId) return;

                const container = document.getElementById('chatMessages');
                const bubbleEl = container?.querySelector(`[data-msg-id="${CSS.escape(msgId)}"]`);
                if (bubbleEl) {
                    const checkEl = bubbleEl.querySelector('.chat-msg-check');
                    if (checkEl) {
                        const isRead = Boolean(row.read_at);
                        if (isRead) {
                            checkEl.classList.remove('delivered', 'pending');
                            checkEl.classList.add('read');
                            checkEl.textContent = '✓✓';
                            checkEl.dataset.read = formatFullDateTime(row.read_at);
                        }
                        if (row.created_at) {
                            checkEl.dataset.created = formatFullDateTime(row.created_at);
                        }
                    }
                }
            })
            .subscribe();
    } catch (_) { }
}

// Contador de mensajes no leídos del equipo (modal cerrado)
let _notifyCount = 0;

function _incrementNotifyDot() {
    _notifyCount++;
    const dot = document.getElementById('chat-notify-dot');
    const label = document.getElementById('chat-notify-label');
    if (dot) dot.classList.add('has-new-msg');
    if (label) {
        label.classList.add('has-new-msg');
        label.textContent = _notifyCount === 1
            ? '1 mensaje nuevo'
            : `${_notifyCount > 9 ? '9+' : _notifyCount} mensajes nuevos`;
    }
}

function _resetNotifyDot() {
    _notifyCount = 0;
    const dot = document.getElementById('chat-notify-dot');
    const label = document.getElementById('chat-notify-label');
    if (dot) dot.classList.remove('has-new-msg');
    if (label) {
        label.classList.remove('has-new-msg');
        label.textContent = 'Consultar';
    }
}

function cleanupChatRealtime() {
    try {
        if (TrackState.chatChannel) TrackState.supabase?.removeChannel(TrackState.chatChannel);
    } catch (_) { }
    TrackState.chatChannel = null;
}

async function loadChatMessages(idNovedad) {
    const container = document.getElementById('chatMessages');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:24px;color:#94a3b8;"><i class="fas fa-spinner fa-spin"></i></div>';

    try {
        const result = await window.npApi.getChatMessages(idNovedad);
        const msgs = Array.isArray(result) ? result : (result.messages || result.data || []);
        if (msgs.length === 0) {
            container.innerHTML = `
                <div class="chat-empty">
                    <div class="chat-empty-icon">
                        <i class="far fa-comments"></i>
                    </div>
                    <div class="chat-empty-title">Sin mensajes aún</div>
                    <p class="chat-empty-desc">Escribe un mensaje para comunicarte con el equipo de producción.</p>
                </div>
            `;
        } else {
            container.innerHTML = '';
            msgs.forEach(m => appendChatMessage(m, false));
            container.scrollTop = container.scrollHeight;
        }
    } catch (err) {
        container.innerHTML = '<div style="text-align:center;color:#ef4444;padding:16px;">Error al cargar mensajes</div>';
    }
}

function appendChatMessage(msg, autoScroll = true) {
    const container = document.getElementById('chatMessages');
    if (!container) return;

    // Deduplicar por id_msg
    const msgId = msg.id_msg || msg.ID_MSG;
    if (msgId && container.querySelector(`[data-msg-id="${CSS.escape(msgId)}"]`)) return;

    // rol=GUEST → mensaje del usuario externo (derecha)
    // cualquier otro rol → equipo interno (izquierda)
    const isGuest = (msg.rol || '').toUpperCase() === 'GUEST';

    const texto = escapeHtml(msg.mensaje || '');
    const imgUrl = msg.imagen_url || '';

    // Timestamp: preferir created_at, fallback a ts/timestamp legacy
    const ts = (() => {
        const d = parseDate(msg.created_at || msg.ts || msg.timestamp);
        if (!d) return '';
        return d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    })();

    // Check de entrega y lectura con timestamps exactos para ver al tocar
    const createdAtFormatted = formatFullDateTime(msg.created_at || msg.ts || msg.timestamp);
    const readAtFormatted = msg.read_at ? formatFullDateTime(msg.read_at) : '';
    const isRead = Boolean(msg.read_at);

    const checkHtml = `
        <span class="chat-msg-check ${isRead ? 'read' : 'delivered'}" 
              data-created="${escapeHtml(createdAtFormatted)}" 
              data-read="${escapeHtml(readAtFormatted)}"
              title="Toca para ver fecha de entrega y lectura">✓✓</span>
    `;

    // Nombre del remitente: en chat público mostrar el nombre real de quien respondió (msg.autor)
    const autorLabel = isGuest
        ? escapeHtml(msg.autor || TrackState.chatPlanta || 'Taller')
        : escapeHtml(msg.autor || 'Equipo TDM');

    const empty = container.querySelector('.chat-empty');
    if (empty) empty.remove();

    const el = document.createElement('div');
    el.className = `chat-msg ${isGuest ? 'guest' : 'equipo'}`;
    if (msgId) el.dataset.msgId = msgId;
    el.innerHTML = `
        <div class="chat-bubble">
            ${imgUrl ? `<img src="${escapeHtml(imgUrl)}" alt="adjunto" style="max-width:180px;border-radius:8px;margin-bottom:${texto ? '6px' : '0'};display:block;">` : ''}
            ${texto ? `<span>${texto}</span>` : ''}
        </div>
        ${ts ? `<div class="chat-msg-meta">${autorLabel} · ${ts} ${checkHtml}</div>` : ''}
    `;

    container.appendChild(el);
    bindCheckTaps(el);
    if (autoScroll) container.scrollTop = container.scrollHeight;
}

async function submitChatMsg() {
    const input = document.getElementById('chatInput');
    const sendBtn = document.getElementById('chatSendBtn');
    const mensaje = input?.value?.trim() || '';

    if (!mensaje && !_chatImgBase64) return;
    if (!TrackState.chatNovedadId) return;

    if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    }

    try {
        const result = await window.npApi.sendChatMessage(TrackState.chatNovedadId, mensaje, _chatImgBase64);
        if (input) { input.value = ''; input.style.height = 'auto'; }
        clearChatImage();
        // Mostrar el mensaje en el DOM inmediatamente sin esperar Realtime
        if (result?.message) {
            appendChatMessage(result.message, true);
        } else {
            // Fallback: construir el objeto mínimo para mostrar
            appendChatMessage({
                id_msg: result?.id_msg || `local_${Date.now()}`,
                mensaje,
                rol: 'GUEST',
                autor: TrackState.chatPlanta || 'Taller',
                created_at: new Date().toISOString(),
                read_at: null,
                imagen_url: _chatImgBase64 || null,
            }, true);
        }
    } catch (err) {
        Swal.fire({ icon: 'error', title: 'Error al Enviar', text: err.message });
    } finally {
        if (sendBtn) {
            sendBtn.disabled = false;
            sendBtn.innerHTML = '<i class="fas fa-paper-plane"></i>';
        }
    }
}

function clearChatImage() {
    _chatImgBase64 = null;
    const wrap = document.getElementById('chatImgPreviewWrap');
    if (wrap) wrap.style.display = 'none';
    const inp = document.getElementById('chatFileInput');
    if (inp) inp.value = '';
}

// ── Attach Listeners de Tracking ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    // Buscar seguimiento manual
    document.getElementById('btnBuscarSeguimiento')?.addEventListener('click', () => {
        const val = document.getElementById('segSearchInput')?.value?.trim();
        if (val) loadTracking(val);
    });

    document.getElementById('segSearchInput')?.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const val = e.target.value.trim();
            if (val) loadTracking(val);
        }
    });

    document.getElementById('refresh-btn')?.addEventListener('click', refreshTracking);

    // Chat listeners
    document.getElementById('chatModalClose')?.addEventListener('click', window.closeChat);
    document.getElementById('chatSendBtn')?.addEventListener('click', submitChatMsg);
    document.getElementById('chatAttachBtn')?.addEventListener('click', () => {
        document.getElementById('chatFileInput')?.click();
    });
    document.getElementById('chatImgPreviewRemove')?.addEventListener('click', clearChatImage);

    document.getElementById('chatFileInput')?.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
            Swal.fire({ icon: 'warning', text: 'La imagen no debe superar los 5MB' });
            return;
        }
        const reader = new FileReader();
        reader.onload = ev => {
            _chatImgBase64 = ev.target.result;
            const wrap = document.getElementById('chatImgPreviewWrap');
            const preview = document.getElementById('chatImgPreview');
            if (wrap && preview) {
                preview.src = ev.target.result;
                wrap.style.display = 'block';
            }
        };
        reader.readAsDataURL(file);
    });

    document.getElementById('chatInput')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submitChatMsg();
        }
    });
});
