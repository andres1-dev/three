/**
 * Componente: SignaturePadModal
 * Modal interactivo con Canvas HTML5 para captura de firma táctil y de mouse.
 * Replica la funcionalidad del legacy FirmaTaller:
 * - Canvas inline pequeño (normal)
 * - Botón "Pantalla Completa" que abre fullscreen con rotación 90° en portrait
 * - Los trazos se sincronizan entre ambos canvas
 * - Exporta como SVG vectorial (~1-8KB) o PNG base64
 */
export class SignaturePadModal {
    /**
     * @param {Object} options
     * @param {string} options.title
     * @param {string} options.subtitle
     * @param {'svg'|'png'} [options.format='svg'] - Formato de salida
     * @param {Function} options.onSave - Recibe el SVG o dataURL PNG
     */
    static open({ title = 'Firma Digital', subtitle = 'Firme en el recuadro para validar', format = 'svg', onSave }) {
        const modalEl = document.createElement('div');
        modalEl.className = 'f-modal-backdrop';
        modalEl.id = 'modal-signature-pad';

        modalEl.innerHTML = `
            <div class="f-modal-sheet sig-modal-sheet">
                <div class="f-sheet-header">
                    <div class="f-sheet-pill"></div>
                    <div class="f-sheet-title-row">
                        <div class="f-sheet-title-icon">
                            <svg viewBox="0 0 640 512" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M192 128c0-17.7 14.3-32 32-32s32 14.3 32 32v7.8c0 27.7-2.4 55.3-7.1 82.5l-84.4 25.3c-40.6 12.2-68.4 49.6-68.4 92v71.9c0 40 32.5 72.5 72.5 72.5c26 0 50-13.9 62.9-36.5l13.9-24.3c26.8-47 46.5-97.7 58.4-150.5l94.4-28.3-12.5 37.5c-3.3 9.8-1.6 20.5 4.4 28.8s15.7 13.3 26 13.3H544c17.7 0 32-14.3 32-32s-14.3-32-32-32H460.4l18-53.9c3.8-11.3.9-23.8-7.4-32.4s-20.7-11.8-32.2-8.4L316.4 198.1c2.4-20.7 3.6-41.4 3.6-62.3V128c0-53-43-96-96-96s-96 43-96 96v32c0 17.7 14.3 32 32 32s32-14.3 32-32V128zm-9.2 177l49-14.7c-10.4 33.8-24.5 66.4-42.1 97.2l-13.9 24.3c-1.5 2.6-4.3 4.3-7.4 4.3c-4.7 0-8.5-3.8-8.5-8.5V335.6c0-14.1 9.3-26.6 22.8-30.7zM24 368c-13.3 0-24 10.7-24 24s10.7 24 24 24H64.3c-.2-2.8-.3-5.6-.3-8.5V368H24zm592 48c13.3 0 24-10.7 24-24s-10.7-24-24-24H305.9c-6.7 16.3-14.2 32.3-22.3 48H616z"/></svg>
                        </div>
                        <div style="flex:1;">
                            <h3 class="f-sheet-title">${title}</h3>
                            <p class="f-sheet-subtitle">${subtitle}</p>
                        </div>
                        <button type="button" class="sig-rotate-btn" id="btn-rotate-sig" aria-label="Pantalla completa horizontal" title="Pantalla completa horizontal">
                            <svg viewBox="0 0 512 512" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M463.5 224H472c13.3 0 24-10.7 24-24V72c0-9.7-5.8-18.5-14.8-22.2s-19.3-1.7-26.2 5.2L413.4 96.6c-87.6-86.5-228.7-86.2-315.8 1c-87.5 87.5-87.5 229.3 0 316.8s229.3 87.5 316.8 0c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0c-62.5 62.5-163.8 62.5-226.3 0s-62.5-163.8 0-226.3c62.2-62.2 162.7-62.5 225.3-1L327 183c-6.9 6.9-8.9 17.2-5.2 26.2s12.5 14.8 22.2 14.8H463.5z"/></svg>
                        </button>
                    </div>
                </div>

                <div class="f-sheet-body">
                    <div class="signature-canvas-wrap" id="sig-inline-wrap">
                        <canvas id="signature-canvas" width="400" height="200"></canvas>
                        <div class="signature-line"></div>
                        <span class="signature-hint">Trace su firma aquí</span>
                    </div>
                </div>

                <div class="f-sheet-footer">
                    <button type="button" class="f-btn-secondary" id="btn-clear-sig">Borrar</button>
                    <button type="button" class="f-btn-primary" id="btn-save-sig">Confirmar Firma</button>
                </div>
            </div>
        `;

        // Crear modal fullscreen (inicialmente oculto)
        const fsModal = document.createElement('div');
        fsModal.id = 'sig-fullscreen-modal';
        fsModal.style.cssText = `
            position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
            background: #ffffff; z-index: 10000; display: none;
            flex-direction: column; justify-content: space-between;
            padding: 20px; box-sizing: border-box;
        `;
        fsModal.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px;">
                <h2 style="font-size: 1.1rem; font-weight: 700; color: #1e293b; margin: 0;">Firma de Conformidad</h2>
                <div style="display: flex; gap: 10px;">
                    <button type="button" class="f-btn-secondary" id="btn-clear-fs-sig" style="font-size: 0.8rem;">Borrar</button>
                    <button type="button" class="f-btn-secondary" id="btn-close-fs-sig" style="font-size: 0.8rem;">Cerrar</button>
                </div>
            </div>
            <div id="sig-fs-wrap" style="flex: 1; position: relative; margin: 20px 0; border: 2px dashed #cbd5e1; border-radius: 12px; background: #ffffff; overflow: hidden; cursor: crosshair;">
                <canvas id="sig-fs-canvas" style="position: absolute; top:0; left:0; width: 100%; height: 100%; touch-action: none; display: block;"></canvas>
            </div>
            <div style="display: flex; justify-content: center;">
                <button type="button" class="f-btn-primary" id="btn-apply-fs-sig" style="width: 100%; max-width: 400px; padding: 12px 24px; font-weight: 700; font-size: 0.9rem;">Aplicar Firma</button>
            </div>
        `;

        document.body.appendChild(modalEl);
        document.body.appendChild(fsModal);
        requestAnimationFrame(() => modalEl.classList.add('visible'));

        const canvas = modalEl.querySelector('#signature-canvas');
        const wrap = modalEl.querySelector('#sig-inline-wrap');
        const ctx = canvas.getContext('2d');
        const rotateBtn = modalEl.querySelector('#btn-rotate-sig');

        const fsCanvas = fsModal.querySelector('#sig-fs-canvas');
        const fsWrap = fsModal.querySelector('#sig-fs-wrap');
        const fsCtx = fsCanvas.getContext('2d');

        const penColor = '#1e293b';
        const penThin = 2.5;
        const penThick = 4.5;

        // Estado compartido: trazos actuales (canvas actual)
        let inlineStrokes = [];
        let inlineRawStrokes = [];
        let inlineOrigW = 0;
        let inlineOrigH = 0;
        let inlineRefW = 0;
        let inlineRefH = 0;
        let inlineIsDrawing = false;
        let inlineCurrentStroke = null;
        let inlineLastX = 0;
        let inlineLastY = 0;

        let fsStrokes = [];
        let fsRawStrokes = [];
        let fsOrigW = 0;
        let fsOrigH = 0;
        let fsRefW = 0;
        let fsRefH = 0;
        let fsIsDrawing = false;
        let fsCurrentStroke = null;
        let fsLastX = 0;
        let fsLastY = 0;

        let hasDrawn = false;

        // ── HELPERS ──────────────────────────────────────────────────────
        const transformStrokesClone = (strokes, oldW, oldH, newW, newH) => {
            if (!strokes.length || !oldW || !oldH) return [];
            const s = Math.min(newW / oldW, newH / oldH);
            const dx = (newW - oldW * s) / 2;
            const dy = (newH - oldH * s) / 2;
            return strokes.map(st => st.map(p => ({ x: p.x * s + dx, y: p.y * s + dy })));
        };

        const inverseTransformStroke = (stroke, origW, origH, newW, newH) => {
            const s = Math.min(newW / origW, newH / origH);
            const dx = (newW - origW * s) / 2;
            const dy = (newH - origH * s) / 2;
            return stroke.map(p => ({ x: (p.x - dx) / s, y: (p.y - dy) / s }));
        };

        const redrawInline = () => {
            const size = logicalSizeInline();
            if (!size) return;
            ctx.clearRect(0, 0, size.w, size.h);
            ctx.strokeStyle = penColor;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            inlineStrokes.forEach(stroke => {
                if (stroke.length < 2) return;
                ctx.beginPath();
                ctx.moveTo(stroke[0].x, stroke[0].y);
                for (let i = 1; i < stroke.length; i++) ctx.lineTo(stroke[i].x, stroke[i].y);
                ctx.stroke();
            });
        };

        const redrawFs = () => {
            const size = logicalSizeFs();
            if (!size) return;
            fsCtx.clearRect(0, 0, size.w, size.h);
            fsCtx.strokeStyle = penColor;
            fsCtx.lineCap = 'round';
            fsCtx.lineJoin = 'round';
            fsStrokes.forEach(stroke => {
                if (stroke.length < 2) return;
                fsCtx.beginPath();
                fsCtx.moveTo(stroke[0].x, stroke[0].y);
                for (let i = 1; i < stroke.length; i++) fsCtx.lineTo(stroke[i].x, stroke[i].y);
                fsCtx.stroke();
            });
        };

        const logicalSizeInline = () => {
            const r = wrap?.getBoundingClientRect() || canvas.getBoundingClientRect();
            return r.width && r.height ? { w: r.width, h: r.height } : null;
        };

        const logicalSizeFs = () => {
            const isPortrait = window.innerHeight > window.innerWidth;
            const r = fsWrap?.getBoundingClientRect() || fsCanvas.getBoundingClientRect();
            if (!r.width || !r.height) return null;
            return isPortrait ? { w: r.height, h: r.width } : { w: r.width, h: r.height };
        };

        const fitCanvasInline = () => {
            const size = logicalSizeInline();
            if (!size) return false;
            const dpr = window.devicePixelRatio || 1;
            canvas.width = Math.round(size.w * dpr);
            canvas.height = Math.round(size.h * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.strokeStyle = penColor;
            ctx.lineWidth = (penThin + penThick) / 2;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            if (inlineRawStrokes.length && inlineOrigW && inlineOrigH) {
                inlineStrokes = transformStrokesClone(inlineRawStrokes, inlineOrigW, inlineOrigH, size.w, size.h);
            }
            redrawInline();
            return true;
        };

        const fitCanvasFs = () => {
            const size = logicalSizeFs();
            if (!size) return false;
            const dpr = window.devicePixelRatio || 1;
            fsCanvas.width = Math.round(size.w * dpr);
            fsCanvas.height = Math.round(size.h * dpr);
            fsCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            fsCtx.strokeStyle = penColor;
            fsCtx.lineWidth = 3.2;
            fsCtx.lineCap = 'round';
            fsCtx.lineJoin = 'round';
            if (fsRawStrokes.length && fsOrigW && fsOrigH) {
                fsStrokes = transformStrokesClone(fsRawStrokes, fsOrigW, fsOrigH, size.w, size.h);
            }
            redrawFs();
            return true;
        };

        if (!fitCanvasInline()) {
            const retry = setInterval(() => {
                if (fitCanvasInline()) clearInterval(retry);
            }, 60);
            setTimeout(() => clearInterval(retry), 1500);
        }

        // ── INLINE CANVAS ────────────────────────────────────────────────
        const getPosInline = (e) => {
            const r = canvas.getBoundingClientRect();
            const touch = e.touches ? e.touches[0] : e;
            return { x: touch.clientX - r.left, y: touch.clientY - r.top };
        };

        canvas.addEventListener('mousedown', (e) => {
            e.preventDefault();
            inlineIsDrawing = true;
            hasDrawn = true;
            const size = logicalSizeInline();
            if (!inlineOrigW || !inlineOrigH) {
                inlineOrigW = size?.w || 400;
                inlineOrigH = size?.h || 200;
            }
            inlineRefW = size?.w || 400;
            inlineRefH = size?.h || 200;
            const pos = getPosInline(e);
            inlineLastX = pos.x;
            inlineLastY = pos.y;
            inlineCurrentStroke = [pos];
            inlineStrokes.push(inlineCurrentStroke);
            ctx.beginPath();
            ctx.moveTo(pos.x, pos.y);
        });

        canvas.addEventListener('mousemove', (e) => {
            if (!inlineIsDrawing) return;
            e.preventDefault();
            const pos = getPosInline(e);
            ctx.lineTo(pos.x, pos.y);
            ctx.stroke();
            inlineLastX = pos.x;
            inlineLastY = pos.y;
            if (inlineCurrentStroke) inlineCurrentStroke.push(pos);
        });

        const stopInlineDrawing = () => {
            if (inlineIsDrawing && inlineCurrentStroke && inlineCurrentStroke.length > 1) {
                const rawStroke = inverseTransformStroke(inlineCurrentStroke, inlineOrigW, inlineOrigH, inlineRefW, inlineRefH);
                inlineRawStrokes.push(rawStroke);
            }
            inlineCurrentStroke = null;
            inlineIsDrawing = false;
        };

        canvas.addEventListener('mouseup', stopInlineDrawing);
        canvas.addEventListener('mouseleave', stopInlineDrawing);

        canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            inlineIsDrawing = true;
            hasDrawn = true;
            const size = logicalSizeInline();
            if (!inlineOrigW || !inlineOrigH) {
                inlineOrigW = size?.w || 400;
                inlineOrigH = size?.h || 200;
            }
            inlineRefW = size?.w || 400;
            inlineRefH = size?.h || 200;
            const pos = getPosInline(e);
            inlineLastX = pos.x;
            inlineLastY = pos.y;
            inlineCurrentStroke = [pos];
            inlineStrokes.push(inlineCurrentStroke);
            ctx.beginPath();
            ctx.moveTo(pos.x, pos.y);
        }, { passive: false });

        canvas.addEventListener('touchmove', (e) => {
            if (!inlineIsDrawing) return;
            e.preventDefault();
            const pos = getPosInline(e);
            ctx.lineTo(pos.x, pos.y);
            ctx.stroke();
            inlineLastX = pos.x;
            inlineLastY = pos.y;
            if (inlineCurrentStroke) inlineCurrentStroke.push(pos);
        }, { passive: false });

        canvas.addEventListener('touchend', stopInlineDrawing);

        // ── FULLSCREEN CANVAS ────────────────────────────────────────────
        const isPortraitOrientation = () => window.innerHeight > window.innerWidth;

        const getPosFs = (e) => {
            const r = fsCanvas.getBoundingClientRect();
            const touch = e.touches ? e.touches[0] : e;
            const clientX = touch.clientX;
            const clientY = touch.clientY;

            if (isPortraitOrientation()) {
                const centerX = r.left + r.width / 2;
                const centerY = r.top + r.height / 2;
                const size = logicalSizeFs();
                const wCss = size ? size.w : r.height;
                const hCss = size ? size.h : r.width;
                const canvasX = (clientY - centerY) + wCss / 2;
                const canvasY = -(clientX - centerX) + hCss / 2;
                return { x: canvasX, y: canvasY };
            }

            return { x: clientX - r.left, y: clientY - r.top };
        };

        fsCanvas.addEventListener('mousedown', (e) => {
            e.preventDefault();
            fsIsDrawing = true;
            hasDrawn = true;
            const size = logicalSizeFs();
            if (!fsOrigW || !fsOrigH) {
                fsOrigW = size?.w || 600;
                fsOrigH = size?.h || 400;
            }
            fsRefW = size?.w || 600;
            fsRefH = size?.h || 400;
            const pos = getPosFs(e);
            fsLastX = pos.x;
            fsLastY = pos.y;
            fsCurrentStroke = [pos];
            fsStrokes.push(fsCurrentStroke);
            fsCtx.beginPath();
            fsCtx.moveTo(pos.x, pos.y);
        });

        fsCanvas.addEventListener('mousemove', (e) => {
            if (!fsIsDrawing) return;
            e.preventDefault();
            const pos = getPosFs(e);
            fsCtx.lineTo(pos.x, pos.y);
            fsCtx.stroke();
            fsLastX = pos.x;
            fsLastY = pos.y;
            if (fsCurrentStroke) fsCurrentStroke.push(pos);
        });

        const stopFsDrawing = () => {
            if (fsIsDrawing && fsCurrentStroke && fsCurrentStroke.length > 1) {
                const rawStroke = inverseTransformStroke(fsCurrentStroke, fsOrigW, fsOrigH, fsRefW, fsRefH);
                fsRawStrokes.push(rawStroke);
            }
            fsCurrentStroke = null;
            fsIsDrawing = false;
        };

        fsCanvas.addEventListener('mouseup', stopFsDrawing);
        fsCanvas.addEventListener('mouseleave', stopFsDrawing);

        fsCanvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            fsIsDrawing = true;
            hasDrawn = true;
            const size = logicalSizeFs();
            if (!fsOrigW || !fsOrigH) {
                fsOrigW = size?.w || 600;
                fsOrigH = size?.h || 400;
            }
            fsRefW = size?.w || 600;
            fsRefH = size?.h || 400;
            const pos = getPosFs(e);
            fsLastX = pos.x;
            fsLastY = pos.y;
            fsCurrentStroke = [pos];
            fsStrokes.push(fsCurrentStroke);
            fsCtx.beginPath();
            fsCtx.moveTo(pos.x, pos.y);
        }, { passive: false });

        fsCanvas.addEventListener('touchmove', (e) => {
            if (!fsIsDrawing) return;
            e.preventDefault();
            const pos = getPosFs(e);
            fsCtx.lineTo(pos.x, pos.y);
            fsCtx.stroke();
            fsLastX = pos.x;
            fsLastY = pos.y;
            if (fsCurrentStroke) fsCurrentStroke.push(pos);
        }, { passive: false });

        fsCanvas.addEventListener('touchend', stopFsDrawing);

        // ── BOTONES ──────────────────────────────────────────────────────
        modalEl.querySelector('#btn-clear-sig')?.addEventListener('click', () => {
            const size = logicalSizeInline();
            ctx.clearRect(0, 0, size?.w || 1, size?.h || 1);
            hasDrawn = false;
            inlineStrokes = [];
            inlineRawStrokes = [];
            inlineOrigW = 0;
            inlineOrigH = 0;
            inlineCurrentStroke = null;
        });

        modalEl.querySelector('#btn-save-sig')?.addEventListener('click', () => {
            if (!hasDrawn) {
                alert('Por favor dibuje una firma antes de continuar.');
                return;
            }

            let salida = null;

            if (format === 'svg') {
                salida = SignaturePadModal.strokesToSVG(inlineStrokes);
            } else {
                salida = canvas.toDataURL('image/png');
            }

            if (!salida) {
                alert('Por favor dibuje una firma antes de continuar.');
                return;
            }

            if (typeof onSave === 'function') {
                onSave(salida);
            }
            close();
        });

        fsModal.querySelector('#btn-clear-fs-sig')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const size = logicalSizeFs();
            fsCtx.clearRect(0, 0, size?.w || 1, size?.h || 1);
            fsStrokes = [];
            fsRawStrokes = [];
            fsOrigW = 0;
            fsOrigH = 0;
            fsCurrentStroke = null;
            // Resetear hasDrawn si no hay trazos en el canvas inline
            if (inlineStrokes.length === 0) {
                hasDrawn = false;
            }
        });

        fsModal.querySelector('#btn-close-fs-sig')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            fsModal.style.display = 'none';
        });

        fsModal.querySelector('#btn-apply-fs-sig')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();

            inlineOrigW = fsOrigW || fsRefW;
            inlineOrigH = fsOrigH || fsRefH;
            inlineRawStrokes = JSON.parse(JSON.stringify(fsRawStrokes));

            fitCanvasInline();

            // Marcar que se ha dibujado al aplicar desde pantalla completa
            hasDrawn = true;

            fsModal.style.display = 'none';
        });

        rotateBtn?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();

            fsOrigW = inlineOrigW || inlineRefW;
            fsOrigH = inlineOrigH || inlineRefH;
            fsRawStrokes = JSON.parse(JSON.stringify(inlineRawStrokes));

            fsModal.style.display = 'flex';
            requestAnimationFrame(() => {
                setTimeout(() => {
                    fitCanvasFs();
                    if (fsRawStrokes.length > 0 && fsOrigW && fsOrigH && fsRefW && fsRefH) {
                        fsStrokes = transformStrokesClone(fsRawStrokes, fsOrigW, fsOrigH, fsRefW, fsRefH);
                    } else {
                        fsStrokes = [];
                    }
                    redrawFs();
                }, 80);
            });
        });

        let resizeTimeout;
        const onResize = () => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(() => {
                fitCanvasInline();
                if (fsModal.style.display === 'flex') {
                    fitCanvasFs();
                }
            }, 150);
        };
        window.addEventListener('resize', onResize);
        window.addEventListener('orientationchange', onResize);

        modalEl.addEventListener('click', (e) => {
            if (e.target === modalEl) {
                close();
            }
        });

        // Limpieza al cerrar
        const close = () => {
            modalEl.remove();
            fsModal.remove();
            window.removeEventListener('resize', onResize);
            window.removeEventListener('orientationchange', onResize);
        };
    }

    /**
     * Convierte los trazos registrados en un SVG vectorial, replicando el
     * algoritmo del legacy `FirmaTaller.getSVG` (firma.js)
     *
     * @param {Array<Array<{x:number,y:number}>>} strokes
     * @returns {string|null} SVG como texto, o null si no hay trazos válidos
     */
    static strokesToSVG(strokes) {
        if (!Array.isArray(strokes) || strokes.length === 0) return null;

        const W = 600;
        const H = 150;

        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;

        strokes.forEach(stroke => {
            (stroke || []).forEach(p => {
                if (p.x < minX) minX = p.x;
                if (p.x > maxX) maxX = p.x;
                if (p.y < minY) minY = p.y;
                if (p.y > maxY) maxY = p.y;
            });
        });

        if (minX === Infinity || minY === Infinity) return null;

        const sigW = maxX - minX;
        const sigH = maxY - minY;

        const maxUsefulW = W - 40;
        const maxUsefulH = H - 30;

        let scale = 1;
        if (sigW > 0 || sigH > 0) {
            const scaleX = maxUsefulW / (sigW || 1);
            const scaleY = maxUsefulH / (sigH || 1);
            scale = Math.min(scaleX, scaleY, 1.5);
        }

        const finalSigW = sigW * scale;
        const finalSigH = sigH * scale;
        const offsetX = (W - finalSigW) / 2;
        const offsetY = (H - finalSigH) / 2;

        const paths = strokes
            .map(stroke => {
                if (!stroke || stroke.length < 2) return '';
                const d = stroke.map((p, i) => {
                    const x = ((p.x - minX) * scale + offsetX).toFixed(1);
                    const y = ((p.y - minY) * scale + offsetY).toFixed(1);
                    return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
                }).join(' ');
                return `<path d="${d}" fill="none" stroke="#1e293b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
            })
            .join('');

        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${paths}</svg>`;
    }
}
