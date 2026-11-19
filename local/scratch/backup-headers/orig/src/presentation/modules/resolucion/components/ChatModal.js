import { Toast } from '../../../components/Toast.js';
import { getSupabaseClient } from '../../../../infrastructure/supabase/SupabaseClient.js';

/**
 * ChatModal.js — Chat en tiempo real por Novedad (lado ADMIN)
 *
 * Estrategia Realtime:
 * - Usa el singleton getSupabaseClient() — la MISMA instancia que toda la app.
 *   Crear una instancia nueva genera "Multiple GoTrueClient instances" y Supabase
 *   suprime los eventos Realtime entre instancias del mismo contexto.
 * - Generation token: cada open() captura su propio token en closure. Cuando
 *   close() incrementa el token, los callbacks del canal anterior (que llegan
 *   asíncronos tras removeChannel) ven myToken !== _rtGenToken y se ignoran.
 * - Mensajes propios: aparecen en el DOM optimistamente al instante.
 * - Sin polling.
 */
export class ChatModal {
    constructor({
        container,
        currentUser,
        getChatMessagesUseCase,
        sendChatMessageUseCase,
        markChatReadUseCase = null,
        onMessageSent = null
    }) {
        this.container               = container;
        this.currentUser             = currentUser;
        this.getChatMessagesUseCase  = getChatMessagesUseCase;
        this.sendChatMessageUseCase  = sendChatMessageUseCase;
        this.markChatReadUseCase     = markChatReadUseCase;
        this.onMessageSent           = onMessageSent;

        this.currentNovedad   = null;
        this.messages         = [];
        this.pendingImageFile = null;

        this._rtChannel  = null;
        this._rtGenToken = 0;

        this._renderBase();
    }

    // ── DOM base ──────────────────────────────────────────────────────────────

    _renderBase() {
        if (this.container.querySelector('#res-chat-backdrop')) return;

        const backdrop = document.createElement('div');
        backdrop.id        = 'res-chat-backdrop';
        backdrop.className = 'res-chat-backdrop';
        backdrop.innerHTML = `
            <div class="res-chat-modal" id="res-chat-modal">
                <div class="res-chat-header">
                    <div class="res-chat-title-wrap">
                        <span class="res-chat-title" id="res-chat-title">Chat Novedad</span>
                        <span class="res-chat-sub"   id="res-chat-sub">OP / Planta</span>
                    </div>
                    <button type="button" class="icon-btn" id="res-btn-close-chat" aria-label="Cerrar chat">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                        </svg>
                    </button>
                </div>

                <div class="res-chat-body" id="res-chat-body"></div>

                <div id="res-chat-img-preview" style="display:none;padding:8px 14px;background:#f1f5f9;border-top:1px solid #e2e8f0;align-items:center;gap:8px;">
                    <img id="res-chat-img-thumb" src="" style="width:36px;height:36px;object-fit:cover;border-radius:6px;" />
                    <span style="font-size:0.75rem;color:#475569;flex:1;">Foto adjunta lista para enviar</span>
                    <button type="button" id="res-btn-remove-img" style="background:none;border:none;color:#ef4444;cursor:pointer;font-size:0.75rem;font-weight:700;">Quitar</button>
                </div>

                <form class="res-chat-footer" id="res-chat-form">
                    <input type="file" id="res-chat-file-input" accept="image/*" style="display:none;" />
                    <button type="button" class="icon-btn" id="res-btn-attach-img" title="Adjuntar foto">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                            <circle cx="12" cy="13" r="4"/>
                        </svg>
                    </button>
                    <input type="text" class="res-chat-input" id="res-chat-input"
                           placeholder="Escribe un mensaje..." autocomplete="off" />
                    <button type="submit" class="res-btn-send" id="res-btn-send-chat" aria-label="Enviar mensaje">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="22" y1="2" x2="11" y2="13"/>
                            <polygon points="22 2 15 22 11 13 2 9 22 2"/>
                        </svg>
                    </button>
                </form>
            </div>
        `;
        this.container.appendChild(backdrop);
        this._bindEvents(backdrop);
    }

    _bindEvents(backdrop) {
        backdrop.querySelector('#res-btn-close-chat')
            ?.addEventListener('click', () => this.close());
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) this.close();
        });
        backdrop.querySelector('#res-chat-form')
            ?.addEventListener('submit', async (e) => { e.preventDefault(); await this._handleSend(); });

        const fileInput = backdrop.querySelector('#res-chat-file-input');
        backdrop.querySelector('#res-btn-attach-img')
            ?.addEventListener('click', () => fileInput?.click());
        fileInput?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            this.pendingImageFile = file;
            const prev  = backdrop.querySelector('#res-chat-img-preview');
            const thumb = backdrop.querySelector('#res-chat-img-thumb');
            if (prev && thumb) { thumb.src = URL.createObjectURL(file); prev.style.display = 'flex'; }
        });
        backdrop.querySelector('#res-btn-remove-img')
            ?.addEventListener('click', () => this._clearPendingImage());
    }

    // ── Ciclo de vida ─────────────────────────────────────────────────────────

    async open(novedad) {
        this.currentNovedad = novedad;
        const backdrop = this.container.querySelector('#res-chat-backdrop');
        if (!backdrop) return;

        backdrop.querySelector('#res-chat-title').textContent =
            `${novedad.idNovedad || 'Novedad'} · ${novedad.area || ''}`;
        backdrop.querySelector('#res-chat-sub').textContent =
            `OP: ${novedad.op || novedad.lote} — ${novedad.planta || ''}`;

        backdrop.classList.add('active');
        this._markAsSeen(novedad.idNovedad);
        this._markReadInDB(novedad.idNovedad);
        await this._loadMessages();
        this._startRealtime(novedad.idNovedad);
    }

    close() {
        const backdrop = this.container.querySelector('#res-chat-backdrop');
        if (backdrop) backdrop.classList.remove('active');
        this._rtGenToken++;
        this._stopRealtime();
        if (this.currentNovedad) this._markAsSeen(this.currentNovedad.idNovedad);
        this.currentNovedad = null;
        if (typeof this.onMessageSent === 'function') this.onMessageSent();
    }

    // ── Realtime ──────────────────────────────────────────────────────────────

    _startRealtime(idNovedad) {
        this._rtGenToken++;
        const myToken = this._rtGenToken;
        this._stopRealtime();

        const client = getSupabaseClient();
        if (!client) return;

        const idNov = String(idNovedad).trim().toUpperCase();

        this._rtChannel = client
            .channel(`admin-chat:${idNov}`)
            .on('postgres_changes', {
                event:  'INSERT',
                schema: 'public',
                table:  'chat',
                filter: `id_novedad=eq.${idNov}`
            }, (payload) => {
                if (myToken !== this._rtGenToken) return;
                if (!payload.new) return;
                this._onRealtimeInsert(payload.new);
            })
            .subscribe((status, err) => {
                if (myToken !== this._rtGenToken) return;
                if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    console.warn('[ChatModal] Realtime:', status, err || '');
                }
            });
    }

    _stopRealtime() {
        if (this._rtChannel) {
            try {
                const client = getSupabaseClient();
                client?.removeChannel(this._rtChannel);
            } catch (_) {}
            this._rtChannel = null;
        }
    }

    // ── Mensajes ──────────────────────────────────────────────────────────────

    /**
     * Evento Realtime: INSERT en tabla chat.
     * Solo añade la burbuja si el mensaje no existe ya en el DOM
     * (puede haber llegado por optimismo al enviar).
     */
    _onRealtimeInsert(raw) {
        const msgId = raw.id_msg || raw.ID_MSG || null;

        if (msgId && this.messages.some(m => (m.id || m.id_msg || m.ID_MSG) === msgId)) return;

        const body = this.container.querySelector('#res-chat-body');
        if (msgId && body?.querySelector(`[data-msg-id="${CSS.escape(msgId)}"]`)) return;

        // Si hay una burbuja pendiente (optimista), removerla antes de insertar la confirmada
        const rawText = String(raw.mensaje || '').trim();
        const provisional = (rawText ? body?.querySelector(`[data-pending="true"][data-texto="${CSS.escape(rawText)}"]`) : null)
                         || body?.querySelector('[data-pending="true"]');
        if (provisional) {
            provisional.remove();
        }

        const msg = this._normalizeMsg(raw);
        this.messages.push(msg);
        this._appendBubble(msg, msgId);
    }

    async _loadMessages() {
        if (!this.currentNovedad) return;
        try {
            const list = await this.getChatMessagesUseCase.execute({
                idNovedad:  this.currentNovedad.idNovedad,
                productora: this.currentNovedad.productora
            });
            this.messages = list || [];

            // Si no hay mensajes en la tabla chat pero la novedad tiene chat archivado
            if (!this.messages.length && this.currentNovedad.chat) {
                try {
                    const parsed = typeof this.currentNovedad.chat === 'string'
                        ? JSON.parse(this.currentNovedad.chat)
                        : this.currentNovedad.chat;
                    if (Array.isArray(parsed?.msgs) && parsed.msgs.length > 0) {
                        this.messages = parsed.msgs;
                        this.isArchivedView = true;
                    }
                } catch (_) {}
            } else {
                this.isArchivedView = false;
            }

            this._renderMessages();
            this._toggleArchivedInputState(this.isArchivedView);
        } catch (err) {
            console.error('[ChatModal] Error cargando mensajes:', err);
            Toast.error('No se pudieron cargar los mensajes del chat.');
        }
    }

    _toggleArchivedInputState(isArchived) {
        const input = this.container.querySelector('#res-chat-input');
        const sendBtn = this.container.querySelector('#res-btn-send-chat');
        const attachBtn = this.container.querySelector('#res-btn-attach-img');
        const footer = this.container.querySelector('#res-chat-form');

        const existingBanner = this.container.querySelector('#res-chat-archived-banner');
        if (existingBanner) existingBanner.remove();

        if (isArchived) {
            if (input) { input.disabled = true; input.placeholder = 'Chat archivado en historial permanente (solo lectura)'; }
            if (sendBtn) sendBtn.disabled = true;
            if (attachBtn) attachBtn.disabled = true;

            const banner = document.createElement('div');
            banner.id = 'res-chat-archived-banner';
            banner.style.cssText = 'background:#f1f5f9;color:#475569;border-top:1px solid #e2e8f0;padding:7px 12px;font-size:0.75rem;font-weight:700;display:flex;align-items:center;justify-content:center;gap:6px;';
            banner.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="21 8 21 21 3 21 3 8"></polyline><rect x="1" y="3" width="22" height="5"></rect><line x1="10" y1="12" x2="14" y2="12"></line></svg> Este chat ha sido archivado y se encuentra en modo solo lectura.';
            if (footer) footer.parentNode.insertBefore(banner, footer);
        } else {
            if (input) { input.disabled = false; input.placeholder = 'Escribe un mensaje...'; }
            if (sendBtn) sendBtn.disabled = false;
            if (attachBtn) attachBtn.disabled = false;
        }
    }

    _renderMessages() {
        const body = this.container.querySelector('#res-chat-body');
        if (!body) return;

        if (!this.messages.length) {
            body.innerHTML = `
                <div data-empty style="margin:auto;text-align:center;color:#94a3b8;font-size:0.8rem;">
                    <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="#cbd5e1" stroke-width="1.5" style="margin-bottom:8px;">
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                    </svg>
                    <p style="margin:0;font-weight:700;">Sin mensajes en esta novedad</p>
                    <p style="margin:4px 0 0;font-size:0.72rem;">Escribe el primer mensaje para coordinar la resolución.</p>
                </div>`;
            return;
        }

        const { myRole, myName } = this._myIdentity();
        body.innerHTML = this.messages
            .map(m => this._bubbleHTML(this._normalizeMsg(m), myRole, myName))
            .join('');
        body.scrollTop = body.scrollHeight;
    }

    /**
     * Añade una sola burbuja al final del DOM sin re-renderizar el historial.
     */
    _appendBubble(msg, msgId = null, pending = false) {
        const body = this.container.querySelector('#res-chat-body');
        if (!body) return;

        // Quitar estado vacío
        body.querySelector('[data-empty]')?.remove();

        const { myRole, myName } = this._myIdentity();
        const html = this._bubbleHTML(msg, myRole, myName, msgId, pending).trim();
        const tmp  = document.createElement('div');
        tmp.innerHTML = html;
        const el = tmp.firstElementChild;
        if (el) { body.appendChild(el); body.scrollTop = body.scrollHeight; }
    }

    // ── Envío ─────────────────────────────────────────────────────────────────

    async _handleSend() {
        const input   = this.container.querySelector('#res-chat-input');
        const text    = (input?.value || '').trim();
        const imgFile = this.pendingImageFile;

        if (!text && !imgFile) return;

        const btnSend  = this.container.querySelector('#res-btn-send-chat');
        const btnOrig  = btnSend?.innerHTML || '';
        if (btnSend) { btnSend.disabled = true; }

        // ── Mostrar burbuja optimista inmediatamente ──────────────────────────
        const optimisticMsg = {
            id_msg:    null,
            emisor:    this.currentUser?.displayName || this.currentUser?.nombre || 'Operador',
            rol:       (this.currentUser?.rol || this.currentUser?.ROL || 'ADMIN').toUpperCase(),
            mensaje:   text,
            imagen:    imgFile ? URL.createObjectURL(imgFile) : '',
            timestamp: new Date().toISOString(),
            _pending:  true,
            _texto:    text,
        };
        this._appendBubble(optimisticMsg, null, true /* pending */);

        if (input) input.value = '';
        this._clearPendingImage();

        try {
            const sent = await this.sendChatMessageUseCase.execute({
                idNovedad:  this.currentNovedad.idNovedad,
                lote:       this.currentNovedad.lote || this.currentNovedad.op,
                planta:     this.currentNovedad.planta,
                productora: this.currentNovedad.productora,
                emisor:     optimisticMsg.emisor,
                rol:        optimisticMsg.rol,
                mensaje:    text,
                imagen:     '',
                imagenFile: imgFile
            });

            // Si el mensaje se guardó y tenemos su id definitivo, consolidar la burbuja
            if (sent && (sent.id_msg || sent.id)) {
                const realId = sent.id_msg || sent.id;
                const body = this.container.querySelector('#res-chat-body');
                const prov = body?.querySelector(`[data-pending="true"][data-texto="${CSS.escape(text)}"]`)
                          || body?.querySelector('[data-pending="true"]');
                if (prov) {
                    prov.setAttribute('data-msg-id', realId);
                    prov.removeAttribute('data-pending');
                    prov.style.opacity = '1';
                }
                if (!this.messages.some(m => (m.id || m.id_msg || m.ID_MSG) === realId)) {
                    this.messages.push(this._normalizeMsg(sent));
                }
            }

            if (typeof this.onMessageSent === 'function') this.onMessageSent();
        } catch (err) {
            // Quitar burbuja provisional en caso de error
            const body = this.container.querySelector('#res-chat-body');
            body?.querySelector('[data-pending="true"]')?.remove();
            console.error('[ChatModal] Error enviando mensaje:', err);
            Toast.error(err?.message || 'Error al enviar el mensaje.');
        } finally {
            if (btnSend) { btnSend.disabled = false; btnSend.innerHTML = btnOrig; }
        }
    }

    // ── Helpers de render ─────────────────────────────────────────────────────

    _normalizeMsg(m) {
        return {
            id:        m.id       || m.ID       || null,
            id_msg:    m.id_msg   || m.ID_MSG   || null,
            emisor:    m.emisor   || m.autor     || m.AUTOR    || 'Usuario',
            rol:       (m.rol     || m.ROL       || 'GUEST').toUpperCase(),
            mensaje:   m.mensaje  || m.MENSAJE   || '',
            imagen:    m.imagen   || m.imagen_url || m.IMAGEN_URL || '',
            timestamp: m.timestamp|| m.created_at || m.ts || new Date().toISOString(),
        };
    }

    _myIdentity() {
        return {
            myRole: (this.currentUser?.rol || this.currentUser?.ROL || 'GUEST').toUpperCase(),
            myName: (this.currentUser?.displayName || this.currentUser?.nombre || '').toUpperCase(),
        };
    }

    /**
     * @param {Object}  msg
     * @param {string}  myRole
     * @param {string}  myName
     * @param {string|null} msgId  — para data-msg-id en DOM
     * @param {boolean} pending   — burbuja provisional (no confirmada)
     */
    _bubbleHTML(msg, myRole, myName, msgId = null, pending = false) {
        const emisor = msg.emisor || 'Usuario';
        const isMe   = (myName && emisor.toUpperCase() === myName) ||
                       (msg.rol === myRole && myRole !== 'GUEST');

        const timeStr = (() => {
            const d = new Date(msg.timestamp);
            return isNaN(d) ? '' : d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
        })();

        const id       = msgId || msg.id_msg || msg.id || '';
        const idAttr   = id ? ` data-msg-id="${id}"` : '';
        const pendAttr = pending ? ` data-pending="true" data-texto="${(msg.mensaje || '').replace(/"/g, '&quot;')}"` : '';
        const opacity  = pending ? ' style="opacity:0.65"' : '';

        return `
            <div class="res-msg-bubble ${isMe ? 'is-me' : 'is-other'}"${idAttr}${pendAttr}${opacity}>
                <div class="res-msg-author">${emisor}</div>
                ${msg.mensaje ? `<div>${msg.mensaje}</div>` : ''}
                ${msg.imagen  ? `<img src="${msg.imagen}" class="res-msg-img" onclick="window.open('${msg.imagen}','_blank')" alt="Foto" />` : ''}
                <div class="res-msg-time">${timeStr}</div>
            </div>`;
    }

    // ── Utilitarios ───────────────────────────────────────────────────────────

    _clearPendingImage() {
        this.pendingImageFile = null;
        const b = this.container.querySelector('#res-chat-backdrop');
        if (!b) return;
        const prev  = b.querySelector('#res-chat-img-preview');
        const thumb = b.querySelector('#res-chat-img-thumb');
        const fi    = b.querySelector('#res-chat-file-input');
        if (prev)  prev.style.display = 'none';
        if (thumb) thumb.src = '';
        if (fi)    fi.value  = '';
    }

    _markAsSeen(idNovedad) {
        if (!idNovedad) return;
        try {
            const map = JSON.parse(localStorage.getItem('busint_chat_seen') || '{}');
            map[idNovedad] = new Date().toISOString();
            localStorage.setItem('busint_chat_seen', JSON.stringify(map));
        } catch (_) {}
    }

    _markReadInDB(idNovedad) {
        if (!idNovedad || !this.markChatReadUseCase) return;
        const rol = (this.currentUser?.rol || this.currentUser?.ROL || 'ADMIN').toUpperCase();
        const isDM = String(idNovedad).startsWith('DM_');
        const destId = isDM ? String(this.currentUser?.cedula || this.currentUser?.id || '').trim().toUpperCase().replace(/[^A-Z0-9]/gi, '') : null;
        this.markChatReadUseCase.execute({ idNovedad, rol, destinatario_id: destId }).catch(() => {});
    }
}
