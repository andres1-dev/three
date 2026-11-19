/* ==========================================================================
   SoundCatalog.js — Catálogo completo de 120 sonidos sintetizados (Web Audio API)
   
   Capa: DOMAIN (Arquitectura Hexagonal)
   
   Contiene la definición pura de todos los sonidos disponibles en la app.
   No depende de infraestructura: recibe un AudioContext y nodos de ganancia
   como parámetros, permitiendo inyección de dependencias desde el servicio.
   
   Categorías:
   ─ Notificaciones       (10)    ─ Campanas y timbres   (10)
   ─ Sistema y alertas    (10)    ─ Naturaleza           (10)
   ─ Interfaz             (10)    ─ Digital y electrónico(10)
   ─ Dispositivos          (9)    ─ Productividad         (9)
   ─ Videojuegos          (10)    ─ Musical              (10)
   ─ Mecánico              (8)    ─ Experimental          (9)
   ─ Ambiente              (5)    ─ Épico                 (5)
   ========================================================================== */

// ─────────────────────────────────────────────────────────────
// Primitivas de síntesis (funciones puras, sin estado global)
// ─────────────────────────────────────────────────────────────

/**
 * Crea un oscilador con envolvente de ganancia.
 * @param {AudioContext} ctx
 * @param {GainNode} masterGain
 * @param {number} freq       - Frecuencia de inicio (Hz)
 * @param {number} start      - Tiempo de inicio (ctx.currentTime + offset)
 * @param {number} duration   - Duración en segundos
 * @param {number} [volume]   - Volumen pico (0-1), default 0.12
 * @param {number} [endFreq]  - Frecuencia final para glissando
 * @param {string} [wave]     - Tipo de onda: 'sine','square','sawtooth','triangle'
 * @returns {OscillatorNode}
 */
function tone(ctx, masterGain, freq, start, duration, volume, endFreq, wave) {
    volume = volume != null ? volume : 0.12;
    wave = wave || 'sine';
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.setValueAtTime(volume, start + duration * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(start);
    osc.stop(start + duration + 0.02);
    osc.onended = () => { try { gain.disconnect(); } catch (_) {} };
    return osc;
}

/**
 * Campana: fundamental + armónicos con decaimiento.
 */
function chime(ctx, masterGain, freq, start, volume) {
    volume = volume != null ? volume : 0.08;
    tone(ctx, masterGain, freq, start, 0.55, volume);
    tone(ctx, masterGain, freq * 2.01, start, 0.38, volume * 0.35);
    tone(ctx, masterGain, freq * 3.9, start, 0.25, volume * 0.13);
}

/**
 * Secuencia de notas con soporte para silencios.
 */
function noteSeq(ctx, masterGain, notes, wave, volume) {
    const now = ctx.currentTime + 0.03;
    let t = now;
    notes.forEach(n => {
        if (n.rest) { t += n.dur; return; }
        tone(ctx, masterGain, n.freq, t, n.dur,
             n.vol != null ? n.vol : (volume || 0.12),
             n.end || null, n.wave || wave || 'sine');
        t += n.dur;
    });
}

/**
 * Ráfaga de ruido filtrado con envolvente.
 */
function noiseBurst(ctx, masterGain, start, dur, vol, filterType, filterFreq) {
    filterType = filterType || 'lowpass';
    filterFreq = filterFreq || 1000;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * dur);
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(filterFreq, start);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f); f.connect(g); g.connect(masterGain);
    src.start(start); src.stop(start + dur + 0.02);
    src.onended = () => { try { f.disconnect(); } catch (_) {} try { g.disconnect(); } catch (_) {} };
}

// ─────────────────────────────────────────────────────────────
// Catálogo de sonidos
// ─────────────────────────────────────────────────────────────

/** @type {Array<{id:string, name:string, category:string, description:string, tags:string[], play:function}>} */
const SOUND_CATALOG = [];

function mk(id, name, category, description, tags, playFn) {
    SOUND_CATALOG.push({ id, name, category, description, tags, play: playFn });
}

/* ═══════════════════════════════════════════════════════════════
   VOL.1 — 60 sonidos
   ═══════════════════════════════════════════════════════════════ */

/* --- NOTIFICACIONES (6) --- */
mk('cristal','Cristal suave','Notificaciones','Campanilla delicada',['cristal','campana'],(c,g)=>{
    const now = c.currentTime + 0.03;
    chime(c, g, 1046, now, 0.08);
    chime(c, g, 1318, now + 0.16, 0.06);
});
mk('mensaje','Mensaje','Notificaciones','Doble tono digital',['mensaje','chat'],(c,g)=>{
    const now = c.currentTime + 0.03;
    tone(c, g, 740, now, 0.12, 0.13);
    tone(c, g, 988, now + 0.17, 0.14, 0.13);
});
mk('gota-msg','Gota','Notificaciones','Tono descendente de agua',['gota','agua'],(c,g)=>{
    const now = c.currentTime + 0.03;
    tone(c, g, 1050, now, 0.30, 0.13, 520);
    tone(c, g, 1570, now + 0.03, 0.12, 0.035, 1000);
});
mk('campana-notif','Campana','Notificaciones','Resonancia metálica',['campana','metal'],(c,g)=>{
    chime(c, g, 880, c.currentTime + 0.03, 0.10);
});
mk('burbuja-msg','Burbuja','Notificaciones','Tono redondo acuático',['burbuja','agua'],(c,g)=>{
    const now = c.currentTime + 0.03;
    tone(c, g, 480, now, 0.25, 0.13, 210);
    tone(c, g, 720, now + 0.06, 0.19, 0.04, 390);
});
mk('ok-notif','Confirmación','Notificaciones','Tres notas ascendentes',['ok','confirmar'],(c,g)=>{
    const now = c.currentTime + 0.03;
    tone(c, g, 523.25, now, 0.16, 0.12);
    tone(c, g, 659.25, now + 0.13, 0.16, 0.12);
    tone(c, g, 783.99, now + 0.26, 0.20, 0.12);
});

/* --- SISTEMA Y ALERTAS (6) --- */
mk('error','Error','Sistema y alertas','Dos tonos graves descendentes',['error','fallo'],(c,g)=>{
    noteSeq(c, g, [{freq:220,dur:0.15},{freq:165,dur:0.22}], 'square', 0.10);
});
mk('advertencia','Advertencia','Sistema y alertas','Tono repetido medio',['advertencia','aviso'],(c,g)=>{
    noteSeq(c, g, [{freq:660,dur:0.1},{rest:true,dur:0.06},{freq:660,dur:0.1}], 'triangle', 0.11);
});
mk('exito','Éxito','Sistema y alertas','Arpegio alegre ascendente',['éxito','ok'],(c,g)=>{
    noteSeq(c, g, [{freq:523,dur:0.1},{freq:659,dur:0.1},{freq:784,dur:0.16}], 'sine', 0.12);
});
mk('rechazo','Rechazo','Sistema y alertas','Tono descendente seco',['rechazo','no'],(c,g)=>{
    tone(c, g, 400, c.currentTime + 0.03, 0.18, 0.11, 150, 'square');
});
mk('bateria-baja','Batería baja','Sistema y alertas','Tres pulsos descendentes',['batería','energía'],(c,g)=>{
    noteSeq(c, g, [{freq:880,dur:0.08},{freq:660,dur:0.08},{freq:440,dur:0.14}], 'triangle', 0.11);
});
mk('alerta-critica','Alerta crítica','Sistema y alertas','Pulsos urgentes agudos',['crítico','alerta'],(c,g)=>{
    noteSeq(c, g, [{freq:1500,dur:0.08},{rest:true,dur:0.04},{freq:1500,dur:0.08},{rest:true,dur:0.04},{freq:1500,dur:0.12}], 'square', 0.09);
});

/* --- INTERFAZ (6) --- */
mk('clic','Clic','Interfaz','Clic seco y corto',['clic','botón'],(c,g)=>{
    tone(c, g, 1200, c.currentTime + 0.02, 0.03, 0.09, 600, 'square');
});
mk('doble-clic','Doble clic','Interfaz','Dos clics rápidos',['doble','clic'],(c,g)=>{
    noteSeq(c, g, [{freq:1400,dur:0.025},{rest:true,dur:0.03},{freq:1400,dur:0.025}], 'square', 0.08);
});
mk('seleccion','Selección','Interfaz','Tono suave ascendente',['selección','marcar'],(c,g)=>{
    tone(c, g, 660, c.currentTime + 0.03, 0.09, 0.10, 880, 'sine');
});
mk('interruptor-on','Interruptor ON','Interfaz','Tono ascendente seco',['on','interruptor'],(c,g)=>{
    tone(c, g, 440, c.currentTime + 0.03, 0.06, 0.10, 880, 'triangle');
});
mk('interruptor-off','Interruptor OFF','Interfaz','Tono descendente seco',['off','interruptor'],(c,g)=>{
    tone(c, g, 880, c.currentTime + 0.03, 0.06, 0.10, 440, 'triangle');
});
mk('apertura','Apertura','Interfaz','Barrido ascendente suave',['abrir','apertura'],(c,g)=>{
    tone(c, g, 300, c.currentTime + 0.03, 0.15, 0.10, 900, 'sine');
});

/* --- CAMPANAS Y TIMBRES (6) --- */
mk('campanilla','Campanilla','Campanas y timbres','Campana cristalina corta',['campanilla','cristal'],(c,g)=>{
    chime(c, g, 1046, c.currentTime + 0.03, 0.08);
});
mk('campana-metalica','Campana metálica','Campanas y timbres','Resonancia brillante',['campana','metal'],(c,g)=>{
    const now = c.currentTime + 0.03;
    chime(c, g, 880, now, 0.10);
    chime(c, g, 1320, now + 0.02, 0.05);
});
mk('carillon','Carillón','Campanas y timbres','Secuencia de campanas',['carillón','iglesia'],(c,g)=>{
    const now = c.currentTime + 0.03;
    chime(c, g, 659, now, 0.07);
    chime(c, g, 784, now + 0.19, 0.07);
    chime(c, g, 988, now + 0.38, 0.07);
});
mk('timbre-puerta','Timbre de puerta','Campanas y timbres','Ding-dong clásico',['timbre','puerta'],(c,g)=>{
    const now = c.currentTime + 0.03;
    chime(c, g, 659, now, 0.09);
    chime(c, g, 523, now + 0.32, 0.09);
});
mk('reloj-tick','Reloj','Campanas y timbres','Tic-tac suave',['reloj','tick'],(c,g)=>{
    noteSeq(c, g, [{freq:2000,dur:0.02},{rest:true,dur:0.3},{freq:1800,dur:0.02}], 'square', 0.06);
});
mk('alarma','Alarma','Campanas y timbres','Pulsos repetidos urgentes',['alarma','urgente'],(c,g)=>{
    noteSeq(c, g, [{freq:880,dur:0.1},{rest:true,dur:0.05},{freq:880,dur:0.1},{rest:true,dur:0.05},{freq:880,dur:0.1}], 'square', 0.10);
});

/* --- NATURALEZA (5) --- */
mk('gota','Gota','Naturaleza','Tono descendente de agua',['gota','agua'],(c,g)=>{
    const now = c.currentTime + 0.03;
    tone(c, g, 1050, now, 0.28, 0.13, 520);
    tone(c, g, 1570, now + 0.03, 0.10, 0.03, 1000);
});
mk('burbuja','Burbuja','Naturaleza','Tono redondo acuático',['burbuja','agua'],(c,g)=>{
    const now = c.currentTime + 0.03;
    tone(c, g, 480, now, 0.22, 0.13, 210);
    tone(c, g, 720, now + 0.06, 0.16, 0.04, 390);
});
mk('pajaro','Pájaro','Naturaleza','Chirrido agudo rápido',['pájaro','ave'],(c,g)=>{
    noteSeq(c, g, [{freq:2000,dur:0.04},{freq:2500,dur:0.04},{freq:2200,dur:0.05},{freq:2700,dur:0.06}], 'sine', 0.06);
});
mk('viento','Viento','Naturaleza','Ruido filtrado con barrido',['viento','aire'],(c,g)=>{
    const now = c.currentTime + 0.03;
    const sr = c.sampleRate, len = Math.floor(sr * 0.8);
    const buf = c.createBuffer(1, len, sr), data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.setValueAtTime(400, now);
    f.frequency.linearRampToValueAtTime(800, now + 0.8);
    const gn = c.createGain();
    gn.gain.setValueAtTime(0.0001, now);
    gn.gain.linearRampToValueAtTime(0.07, now + 0.1);
    gn.gain.setValueAtTime(0.07, now + 0.6);
    gn.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
    src.connect(f); f.connect(gn); gn.connect(g);
    src.start(now); src.stop(now + 0.82);
    src.onended = () => { try{f.disconnect()}catch(_){} try{gn.disconnect()}catch(_){} };
});
mk('salpicadura','Salpicadura','Naturaleza','Ruido corto agudo',['salpicar','agua'],(c,g)=>{
    const now = c.currentTime + 0.03;
    const sr = c.sampleRate, len = Math.floor(sr * 0.12);
    const buf = c.createBuffer(1, len, sr), data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500;
    const gn = c.createGain();
    gn.gain.setValueAtTime(0.10, now);
    gn.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    src.connect(f); f.connect(gn); gn.connect(g);
    src.start(now); src.stop(now + 0.14);
});

/* --- DIGITAL Y ELECTRÓNICO (5) --- */
mk('beep','Beep','Digital y electrónico','Beep clásico',['beep','tono'],(c,g)=>{
    tone(c, g, 1000, c.currentTime + 0.03, 0.1, 0.10, null, 'square');
});
mk('escaner','Escáner','Digital y electrónico','Barrido digital ascendente',['escaner','digital'],(c,g)=>{
    tone(c, g, 200, c.currentTime + 0.03, 0.3, 0.09, 2000, 'sawtooth');
});
mk('radar','Radar','Digital y electrónico','Ping de radar con eco',['radar','ping'],(c,g)=>{
    const now = c.currentTime + 0.03;
    tone(c, g, 1200, now, 0.15, 0.08);
    tone(c, g, 1200, now + 0.22, 0.2, 0.04);
});
mk('transmision','Transmisión','Digital y electrónico','Datos digitales rápidos',['datos','transmisión'],(c,g)=>{
    noteSeq(c, g, [{freq:1000,dur:0.03},{freq:1400,dur:0.03},{freq:800,dur:0.03},{freq:1200,dur:0.03}], 'square', 0.07);
});
mk('glitch','Glitch','Digital y electrónico','Cortes digitales erráticos',['glitch','error'],(c,g)=>{
    noteSeq(c, g, [{freq:800,dur:0.02},{freq:1600,dur:0.02},{freq:400,dur:0.03},{freq:2000,dur:0.02},{freq:600,dur:0.03}], 'square', 0.08);
});

/* --- DISPOSITIVOS (5) --- */
mk('telefono','Teléfono','Dispositivos','Timbre de teléfono clásico',['teléfono','llamada'],(c,g)=>{
    noteSeq(c, g, [{freq:440,dur:0.15},{freq:480,dur:0.15},{rest:true,dur:0.1},{freq:440,dur:0.15},{freq:480,dur:0.15}], 'sine', 0.10);
});
mk('llamada','Llamada entrante','Dispositivos','Melodía de llamada',['llamada','entrante'],(c,g)=>{
    noteSeq(c, g, [{freq:660,dur:0.12},{freq:880,dur:0.12},{freq:660,dur:0.12},{freq:880,dur:0.2}], 'sine', 0.10);
});
mk('ocupado','Ocupado','Dispositivos','Tono de ocupado',['ocupado','busy'],(c,g)=>{
    noteSeq(c, g, [{freq:480,dur:0.2},{rest:true,dur:0.1},{freq:480,dur:0.2}], 'sine', 0.10);
});
mk('conectado','Conectado','Dispositivos','Ding de conexión',['conectado','usb'],(c,g)=>{
    chime(c, g, 1046, c.currentTime + 0.03, 0.08);
});
mk('carga-completa','Carga completada','Dispositivos','Arpegio de carga completa',['carga','batería'],(c,g)=>{
    noteSeq(c, g, [{freq:659,dur:0.1},{freq:784,dur:0.1},{freq:988,dur:0.18}], 'sine', 0.11);
});

/* --- PRODUCTIVIDAD (5) --- */
mk('tarea-completada','Tarea completada','Productividad','Arpegio de éxito',['tarea','completada'],(c,g)=>{
    noteSeq(c, g, [{freq:523,dur:0.1},{freq:659,dur:0.1},{freq:784,dur:0.18}], 'sine', 0.12);
});
mk('archivo-guardado','Archivo guardado','Productividad','Dos tonos de guardado',['guardar','archivo'],(c,g)=>{
    noteSeq(c, g, [{freq:660,dur:0.08},{freq:880,dur:0.12}], 'triangle', 0.10);
});
mk('sincronizacion','Sincronización','Productividad','Tono de sincronización',['sync','nube'],(c,g)=>{
    noteSeq(c, g, [{freq:440,dur:0.08},{freq:660,dur:0.08},{freq:880,dur:0.15}], 'sine', 0.10);
});
mk('temporizador','Temporizador','Productividad','Tic-tac de temporizador',['timer','reloj'],(c,g)=>{
    noteSeq(c, g, [{freq:1500,dur:0.02},{rest:true,dur:0.4},{freq:1500,dur:0.02}], 'square', 0.06);
});
mk('alarma-fin','Alarma de fin','Productividad','Alarma de finalización',['fin','alarma'],(c,g)=>{
    noteSeq(c, g, [{freq:1046,dur:0.1},{freq:1318,dur:0.1},{freq:1046,dur:0.1},{freq:1318,dur:0.2}], 'square', 0.09);
});

/* --- VIDEOJUEGOS (6) --- */
mk('moneda','Moneda','Videojuegos','Ding de moneda',['moneda','coin'],(c,g)=>{
    noteSeq(c, g, [{freq:988,dur:0.06},{freq:1318,dur:0.15}], 'square', 0.09);
});
mk('puntos','Puntos','Videojuegos','Tono de puntos',['puntos','score'],(c,g)=>{
    noteSeq(c, g, [{freq:880,dur:0.05},{freq:1100,dur:0.05},{freq:1320,dur:0.1}], 'square', 0.09);
});
mk('logro','Logro desbloqueado','Videojuegos','Arpegio de logro',['logro','achievement'],(c,g)=>{
    noteSeq(c, g, [{freq:523,dur:0.1},{freq:659,dur:0.1},{freq:784,dur:0.1},{freq:1046,dur:0.2}], 'sine', 0.11);
});
mk('subir-nivel','Subir de nivel','Videojuegos','Fanfarria ascendente',['nivel','level'],(c,g)=>{
    noteSeq(c, g, [{freq:392,dur:0.08},{freq:523,dur:0.08},{freq:659,dur:0.08},{freq:784,dur:0.08},{freq:1046,dur:0.2}], 'square', 0.10);
});
mk('salto','Salto','Videojuegos','Glissando de salto',['salto','jump'],(c,g)=>{
    tone(c, g, 300, c.currentTime + 0.03, 0.15, 0.10, 900, 'square');
});
mk('game-over','Game Over','Videojuegos','Secuencia descendente',['game over','fin'],(c,g)=>{
    noteSeq(c, g, [{freq:523,dur:0.15},{freq:392,dur:0.15},{freq:330,dur:0.15},{freq:262,dur:0.4}], 'triangle', 0.11);
});

/* --- MUSICAL (5) --- */
mk('arpegio-do','Arpegio en Do','Musical','Arpegio mayor de Do',['arpegio','do'],(c,g)=>{
    noteSeq(c, g, [{freq:262,dur:0.12},{freq:330,dur:0.12},{freq:392,dur:0.12},{freq:523,dur:0.24}], 'sine', 0.12);
});
mk('arpegio-la','Arpegio en La','Musical','Arpegio menor de La',['arpegio','la'],(c,g)=>{
    noteSeq(c, g, [{freq:220,dur:0.12},{freq:262,dur:0.12},{freq:330,dur:0.12},{freq:440,dur:0.24}], 'sine', 0.12);
});
mk('escala-asc','Escala ascendente','Musical','Escala de Do ascendente',['escala','ascendente'],(c,g)=>{
    noteSeq(c, g, [{freq:262,dur:0.1},{freq:294,dur:0.1},{freq:330,dur:0.1},{freq:349,dur:0.1},{freq:392,dur:0.1},{freq:440,dur:0.1},{freq:494,dur:0.1},{freq:523,dur:0.2}], 'sine', 0.10);
});
mk('escala-desc','Escala descendente','Musical','Escala de Do descendente',['escala','descendente'],(c,g)=>{
    noteSeq(c, g, [{freq:523,dur:0.1},{freq:494,dur:0.1},{freq:440,dur:0.1},{freq:392,dur:0.1},{freq:349,dur:0.1},{freq:330,dur:0.1},{freq:294,dur:0.1},{freq:262,dur:0.2}], 'sine', 0.10);
});
mk('motivo-alegre','Motivo alegre','Musical','Melodía alegre breve',['melodía','alegre'],(c,g)=>{
    noteSeq(c, g, [{freq:523,dur:0.1},{freq:659,dur:0.1},{freq:784,dur:0.1},{freq:659,dur:0.1},{freq:784,dur:0.2}], 'triangle', 0.10);
});

/* --- MECÁNICO (5) --- */
mk('engranaje','Engranaje','Mecánico','Clics mecánicos repetidos',['engranaje','mecánico'],(c,g)=>{
    noteSeq(c, g, [{freq:300,dur:0.03},{rest:true,dur:0.05},{freq:350,dur:0.03},{rest:true,dur:0.05},{freq:400,dur:0.03}], 'square', 0.08);
});
mk('interruptor-mec','Interruptor mecánico','Mecánico','Clic seco mecánico',['interruptor','mecánico'],(c,g)=>{
    tone(c, g, 800, c.currentTime + 0.03, 0.04, 0.10, 400, 'square');
});
mk('mecanismo','Mecanismo','Mecánico','Secuencia de clics',['mecanismo','clics'],(c,g)=>{
    noteSeq(c, g, [{freq:600,dur:0.02},{rest:true,dur:0.04},{freq:700,dur:0.02},{rest:true,dur:0.04},{freq:800,dur:0.02}], 'square', 0.07);
});
mk('robot','Movimiento robótico','Mecánico','Pulsos robóticos',['robot','movimiento'],(c,g)=>{
    noteSeq(c, g, [{freq:400,dur:0.06},{freq:600,dur:0.06},{freq:800,dur:0.06},{freq:600,dur:0.06}], 'square', 0.08);
});
mk('cerradura','Cerradura','Mecánico','Clic de cerradura',['cerradura','llave'],(c,g)=>{
    noteSeq(c, g, [{freq:500,dur:0.03},{rest:true,dur:0.03},{freq:900,dur:0.05}], 'square', 0.09);
});

/* --- EXPERIMENTAL (5) --- */
mk('barrido','Barrido de frecuencia','Experimental','Barrido completo',['barrido','sweep'],(c,g)=>{
    tone(c, g, 100, c.currentTime + 0.03, 0.6, 0.09, 3000, 'sawtooth');
});
mk('modulado','Tono modulado','Experimental','Vibrato profundo',['modulado','vibrato'],(c,g)=>{
    const now = c.currentTime + 0.03;
    const o = c.createOscillator(), gn = c.createGain();
    const lfo = c.createOscillator(), lg = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(440, now);
    lfo.frequency.value = 6; lg.gain.value = 100;
    lfo.connect(lg); lg.connect(o.frequency);
    gn.gain.setValueAtTime(0.0001, now);
    gn.gain.linearRampToValueAtTime(0.09, now + 0.05);
    gn.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
    o.connect(gn); gn.connect(g);
    o.start(now); lfo.start(now);
    o.stop(now + 0.82); lfo.stop(now + 0.82);
    o.onended = () => { try{gn.disconnect()}catch(_){} try{lg.disconnect()}catch(_){} };
});
mk('scifi','Ciencia ficción','Experimental','Sonido espacial',['sci-fi','espacio'],(c,g)=>{
    tone(c, g, 200, c.currentTime + 0.03, 0.5, 0.09, 2000, 'sawtooth');
});
mk('pulsar','Pulsar','Experimental','Pulsos rítmicos',['pulsar','espacio'],(c,g)=>{
    const now = c.currentTime + 0.03;
    for (let i = 0; i < 5; i++) {
        tone(c, g, 220 + i * 80, now + i * 0.1, 0.06, 0.08, null, 'square');
    }
});
mk('distorsion','Distorsión','Experimental','Tono distorsionado',['distorsión','ruido'],(c,g)=>{
    const now = c.currentTime + 0.03;
    const o = c.createOscillator(), gn = c.createGain(), ws = c.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i * 2 / 256 - 1; curve[i] = Math.tanh(x * 5); }
    ws.curve = curve;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(220, now);
    gn.gain.setValueAtTime(0.0001, now);
    gn.gain.linearRampToValueAtTime(0.08, now + 0.02);
    gn.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    o.connect(ws); ws.connect(gn); gn.connect(g);
    o.start(now); o.stop(now + 0.42);
    o.onended = () => { try{gn.disconnect()}catch(_){} try{ws.disconnect()}catch(_){} };
});

/* ═══════════════════════════════════════════════════════════════
   VOL.2 — 60 sonidos adicionales
   ═══════════════════════════════════════════════════════════════ */

/* --- NOTIFICACIONES (4) --- */
mk('nuevo-correo-v2','Nuevo correo','Notificaciones','Tres notas ascendentes claras',['email','correo'],(c,g)=>{
    noteSeq(c, g, [{freq:523,dur:0.09},{freq:659,dur:0.09},{freq:784,dur:0.15}], 'triangle', 0.11);
});
mk('respuesta-v2','Respuesta recibida','Notificaciones','Ding metálico con brillo',['respuesta','ding'],(c,g)=>{
    chime(c, g, 1046, c.currentTime + 0.03, 0.09);
});
mk('notif-discreta-v2','Notificación discreta','Notificaciones','Pulso corto y bajo',['discreta','silenciosa'],(c,g)=>{
    tone(c, g, 600, c.currentTime + 0.03, 0.07, 0.07);
});
mk('notif-urgente-v2','Notificación urgente','Notificaciones','Dos pulsos agudos rápidos',['urgente','alerta'],(c,g)=>{
    noteSeq(c, g, [{freq:1200,dur:0.06},{rest:true,dur:0.04},{freq:1200,dur:0.06},{freq:1400,dur:0.1}], 'square', 0.08);
});

/* --- SISTEMA Y ALERTAS (4) --- */
mk('confirmacion-v2','Confirmación','Sistema y alertas','Dos notas afirmativas',['confirmar','ok'],(c,g)=>{
    noteSeq(c, g, [{freq:523,dur:0.1},{freq:784,dur:0.14}], 'sine', 0.12);
});
mk('desconexion-v2','Desconexión','Sistema y alertas','Dos tonos graves con caída',['desconexión','offline'],(c,g)=>{
    noteSeq(c, g, [{freq:330,dur:0.14},{freq:220,dur:0.2}], 'sawtooth', 0.09);
});
mk('perdida-senal-v2','Pérdida de señal','Sistema y alertas','Tono grave con vibrato',['señal','pérdida'],(c,g)=>{
    const now = c.currentTime + 0.03;
    const o = c.createOscillator(), gn = c.createGain();
    const lfo = c.createOscillator(), lg = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(440, now);
    lfo.frequency.value = 12; lg.gain.value = 40;
    lfo.connect(lg); lg.connect(o.frequency);
    gn.gain.setValueAtTime(0.0001, now);
    gn.gain.linearRampToValueAtTime(0.11, now + 0.02);
    gn.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    o.connect(gn); gn.connect(g);
    o.start(now); lfo.start(now);
    o.stop(now + 0.42); lfo.stop(now + 0.42);
    o.onended = () => { try{gn.disconnect()}catch(_){} try{lg.disconnect()}catch(_){} };
});
mk('sistema-listo-v2','Sistema listo','Sistema y alertas','Arpegio ascendente grande',['listo','inicio'],(c,g)=>{
    noteSeq(c, g, [{freq:392,dur:0.1},{freq:523,dur:0.1},{freq:659,dur:0.1},{freq:784,dur:0.18}], 'triangle', 0.10);
});

/* --- INTERFAZ (4) --- */
mk('cambio-opcion-v2','Cambio de opción','Interfaz','Ping corto neutro',['opción','cambio'],(c,g)=>{
    tone(c, g, 880, c.currentTime + 0.03, 0.07, 0.10);
});
mk('cierre-v2','Cierre','Interfaz','Barrido descendente suave',['cerrar','cierre'],(c,g)=>{
    tone(c, g, 900, c.currentTime + 0.03, 0.15, 0.10, 300);
});
mk('scroll-v2','Desplazamiento','Interfaz','Tic corto repetido',['scroll','deslizar'],(c,g)=>{
    noteSeq(c, g, [{freq:1800,dur:0.02},{rest:true,dur:0.04},{freq:2000,dur:0.02}], 'square', 0.05);
});
mk('activacion-v2','Activación','Interfaz','Dos tonos brillantes',['activar','on'],(c,g)=>{
    noteSeq(c, g, [{freq:880,dur:0.08},{freq:1320,dur:0.12}], 'sine', 0.10);
});

/* --- CAMPANAS Y TIMBRES (4) --- */
mk('despertador-v2','Despertador','Campanas y timbres','Timbre repetido agudo',['despertador','mañana'],(c,g)=>{
    noteSeq(c, g, [{freq:1200,dur:0.08},{freq:1500,dur:0.08},{rest:true,dur:0.06},{freq:1200,dur:0.08},{freq:1500,dur:0.08}], 'square', 0.09);
});
mk('gong-v2','Gong','Campanas y timbres','Golpe grave resonante',['gong','grave'],(c,g)=>{
    const now = c.currentTime + 0.03;
    [110,165,220,330].forEach((f,i) => tone(c, g, f, now + i*0.005, 0.8, 0.07/(i+1)));
});
mk('campana-lejana-v2','Campana lejana','Campanas y timbres','Campana suave con eco',['lejana','eco'],(c,g)=>{
    const now = c.currentTime + 0.03;
    chime(c, g, 523, now, 0.05);
    chime(c, g, 523, now + 0.32, 0.03);
});
mk('cascabel-v2','Cascabel','Campanas y timbres','Vibración metálica alegre',['cascabel','navidad'],(c,g)=>{
    const now = c.currentTime + 0.03;
    for (let i = 0; i < 4; i++) chime(c, g, 1500 + Math.random()*300, now + i*0.06, 0.04);
});

/* --- NATURALEZA (5) --- */
mk('lluvia-v2','Lluvia ligera','Naturaleza','Ruido filtrado suave',['lluvia','agua'],(c,g)=>{
    noiseBurst(c, g, c.currentTime + 0.03, 0.6, 0.06, 'highpass', 3000);
});
mk('ola-v2','Ola suave','Naturaleza','Ruido con envolvente lenta',['ola','mar'],(c,g)=>{
    noiseBurst(c, g, c.currentTime + 0.03, 0.7, 0.06, 'lowpass', 600);
});
mk('arroyo-v2','Arroyo','Naturaleza','Ruido filtrado continuo',['arroyo','agua'],(c,g)=>{
    noiseBurst(c, g, c.currentTime + 0.03, 0.5, 0.05, 'bandpass', 1500);
});
mk('trueno-v2','Trueno','Naturaleza','Ruido grave con cola',['trueno','tormenta'],(c,g)=>{
    const now = c.currentTime + 0.03;
    noiseBurst(c, g, now, 0.8, 0.12, 'lowpass', 200);
    tone(c, g, 60, now, 0.6, 0.10, 30);
});
mk('grillo-v2','Grillo','Naturaleza','Chirrido agudo repetido',['grillo','noche'],(c,g)=>{
    const now = c.currentTime + 0.03;
    for (let i = 0; i < 3; i++) tone(c, g, 4000, now + i*0.08, 0.03, 0.05, null, 'sine');
});

/* --- DIGITAL Y ELECTRÓNICO (5) --- */
mk('pulso-v2','Pulso digital','Digital y electrónico','Pulso cuadrado corto',['pulso','digital'],(c,g)=>{
    tone(c, g, 440, c.currentTime + 0.03, 0.05, 0.09, null, 'square');
});
mk('datos-v2','Flujo de datos','Digital y electrónico','Secuencia digital rápida',['datos','digital'],(c,g)=>{
    noteSeq(c, g, [{freq:600,dur:0.04},{freq:900,dur:0.04},{freq:1200,dur:0.04},{freq:1500,dur:0.04}], 'square', 0.07);
});
mk('senal-digital-v2','Señal digital','Digital y electrónico','Tono digital limpio',['señal','digital'],(c,g)=>{
    tone(c, g, 880, c.currentTime + 0.03, 0.12, 0.10, null, 'triangle');
});
mk('interferencia-v2','Interferencia','Digital y electrónico','Ruido modulado caótico',['interferencia','ruido'],(c,g)=>{
    noiseBurst(c, g, c.currentTime + 0.03, 0.25, 0.07, 'bandpass', 2000);
});
mk('conexion-tono-v2','Tono de conexión','Digital y electrónico','Tono de módem',['conexión','módem'],(c,g)=>{
    noteSeq(c, g, [{freq:1000,dur:0.1},{freq:1200,dur:0.1},{freq:1400,dur:0.1},{freq:1600,dur:0.1}], 'sine', 0.08);
});

/* --- DISPOSITIVOS (4) --- */
mk('dispositivo-conectado-v2','Dispositivo conectado','Dispositivos','Ding de conexión USB',['conectado','usb'],(c,g)=>{
    chime(c, g, 1046, c.currentTime + 0.03, 0.08);
});
mk('dispositivo-desconectado-v2','Dispositivo desconectado','Dispositivos','Ding descendente',['desconectado','usb'],(c,g)=>{
    const now = c.currentTime + 0.03;
    tone(c, g, 880, now, 0.12, 0.09);
    tone(c, g, 523, now + 0.12, 0.15, 0.09);
});
mk('bluetooth-v2','Bluetooth','Dispositivos','Tono de emparejamiento',['bluetooth','conexión'],(c,g)=>{
    noteSeq(c, g, [{freq:880,dur:0.08},{freq:1320,dur:0.08},{freq:1046,dur:0.12}], 'sine', 0.09);
});
mk('conexion-establecida-v2','Conexión establecida','Dispositivos','Tono de conexión exitosa',['conexión','ok'],(c,g)=>{
    noteSeq(c, g, [{freq:523,dur:0.1},{freq:784,dur:0.15}], 'sine', 0.11);
});

/* --- PRODUCTIVIDAD (4) --- */
mk('documento-v2','Documento generado','Productividad','Ding de documento',['documento','generado'],(c,g)=>{
    chime(c, g, 880, c.currentTime + 0.03, 0.08);
});
mk('cuenta-regresiva-v2','Cuenta regresiva','Productividad','Pulsos descendentes',['cuenta','regresiva'],(c,g)=>{
    noteSeq(c, g, [{freq:880,dur:0.08},{freq:660,dur:0.08},{freq:440,dur:0.15}], 'sine', 0.10);
});
mk('notificacion-tarea-v2','Notificación de tarea','Productividad','Ping de tarea',['tarea','notificación'],(c,g)=>{
    chime(c, g, 1320, c.currentTime + 0.03, 0.07);
});
mk('guardado-v2','Guardado rápido','Productividad','Clic suave de guardado',['guardar','rápido'],(c,g)=>{
    noteSeq(c, g, [{freq:1200,dur:0.04},{freq:1600,dur:0.08}], 'sine', 0.10);
});

/* --- VIDEOJUEGOS (4) --- */
mk('victoria-v2','Victoria','Videojuegos','Fanfarria de victoria',['victoria','win'],(c,g)=>{
    noteSeq(c, g, [{freq:523,dur:0.1},{freq:523,dur:0.1},{freq:523,dur:0.1},{freq:659,dur:0.3}], 'square', 0.10);
});
mk('derrota-v2','Derrota','Videojuegos','Tono descendente triste',['derrota','lose'],(c,g)=>{
    noteSeq(c, g, [{freq:440,dur:0.15},{freq:330,dur:0.15},{freq:220,dur:0.3}], 'triangle', 0.10);
});
mk('energia-v2','Energía','Videojuegos','Tono brillante de energía',['energía','power'],(c,g)=>{
    noteSeq(c, g, [{freq:880,dur:0.08},{freq:1320,dur:0.08},{freq:1760,dur:0.15}], 'sine', 0.10);
});
mk('menu-v2','Selección de menú','Videojuegos','Clic de menú',['menú','selección'],(c,g)=>{
    noteSeq(c, g, [{freq:660,dur:0.04},{freq:880,dur:0.08}], 'square', 0.08);
});

/* --- MUSICAL (5) --- */
mk('acorde-mayor-v2','Acorde mayor','Musical','Acorde mayor sostenido',['acorde','mayor'],(c,g)=>{
    const now = c.currentTime + 0.03;
    tone(c, g, 262, now, 0.5, 0.08);
    tone(c, g, 330, now, 0.5, 0.08);
    tone(c, g, 392, now, 0.5, 0.08);
});
mk('acorde-menor-v2','Acorde menor','Musical','Acorde menor sostenido',['acorde','menor'],(c,g)=>{
    const now = c.currentTime + 0.03;
    tone(c, g, 262, now, 0.5, 0.08);
    tone(c, g, 311, now, 0.5, 0.08);
    tone(c, g, 392, now, 0.5, 0.08);
});
mk('motivo-melancolico-v2','Motivo melancólico','Musical','Melodía melancólica',['melodía','triste'],(c,g)=>{
    noteSeq(c, g, [{freq:440,dur:0.15},{freq:392,dur:0.15},{freq:349,dur:0.15},{freq:330,dur:0.3}], 'sine', 0.10);
});
mk('motivo-misterioso-v2','Motivo misterioso','Musical','Melodía con tensión',['melodía','misterio'],(c,g)=>{
    noteSeq(c, g, [{freq:392,dur:0.12},{freq:415,dur:0.12},{freq:440,dur:0.12},{freq:466,dur:0.24}], 'triangle', 0.09);
});
mk('secuencia-ritmica-v2','Secuencia rítmica','Musical','Patrón rítmico repetido',['ritmo','secuencia'],(c,g)=>{
    noteSeq(c, g, [{freq:660,dur:0.08},{freq:660,dur:0.08},{rest:true,dur:0.08},{freq:660,dur:0.08},{freq:880,dur:0.16}], 'square', 0.09);
});

/* --- MECÁNICO (3) --- */
mk('motor-v2','Pequeño motor','Mecánico','Zumbido de motor',['motor','zumbido'],(c,g)=>{
    const now = c.currentTime + 0.03;
    const o = c.createOscillator(), gn = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(80, now);
    gn.gain.setValueAtTime(0.0001, now);
    gn.gain.linearRampToValueAtTime(0.08, now + 0.05);
    gn.gain.setValueAtTime(0.08, now + 0.3);
    gn.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    o.connect(gn); gn.connect(g);
    o.start(now); o.stop(now + 0.42);
    o.onended = () => { try{gn.disconnect()}catch(_){} };
});
mk('puerta-v2','Puerta','Mecánico','Chirrido de puerta',['puerta','chirrido'],(c,g)=>{
    const now = c.currentTime + 0.03;
    const o = c.createOscillator(), gn = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(300, now);
    o.frequency.linearRampToValueAtTime(500, now + 0.2);
    o.frequency.linearRampToValueAtTime(400, now + 0.5);
    gn.gain.setValueAtTime(0.0001, now);
    gn.gain.linearRampToValueAtTime(0.06, now + 0.05);
    gn.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    o.connect(gn); gn.connect(g);
    o.start(now); o.stop(now + 0.57);
    o.onended = () => { try{gn.disconnect()}catch(_){} };
});
mk('cadena-v2','Cadena','Mecánico','Clics metálicos repetidos',['cadena','metal'],(c,g)=>{
    const now = c.currentTime + 0.03;
    for (let i = 0; i < 5; i++) tone(c, g, 1200 + i*100, now + i*0.05, 0.03, 0.06, null, 'square');
});

/* --- EXPERIMENTAL (4) --- */
mk('eco-lejano-v2','Eco lejano','Experimental','Tono con ecos múltiples',['eco','lejano'],(c,g)=>{
    const now = c.currentTime + 0.03;
    tone(c, g, 660, now, 0.3, 0.08);
    tone(c, g, 660, now + 0.2, 0.3, 0.04);
    tone(c, g, 660, now + 0.4, 0.4, 0.02);
});
mk('onda-cuadrada-v2','Onda cuadrada pura','Experimental','Onda cuadrada sostenida',['onda','cuadrada'],(c,g)=>{
    tone(c, g, 440, c.currentTime + 0.03, 0.5, 0.09, null, 'square');
});
mk('onda-sierra-v2','Onda de sierra pura','Experimental','Onda de sierra sostenida',['onda','sierra'],(c,g)=>{
    tone(c, g, 440, c.currentTime + 0.03, 0.5, 0.09, null, 'sawtooth');
});
mk('onda-triangular-v2','Onda triangular pura','Experimental','Onda triangular sostenida',['onda','triangular'],(c,g)=>{
    tone(c, g, 440, c.currentTime + 0.03, 0.5, 0.10, null, 'triangle');
});

/* --- AMBIENTE (5) --- */
mk('cuenco-v2','Cuenco tibetano','Ambiente','Resonancia meditativa',['cuenco','meditación'],(c,g)=>{
    const now = c.currentTime + 0.03;
    chime(c, g, 440, now, 0.09);
    chime(c, g, 660, now + 0.02, 0.04);
});
mk('drone-grave-v2','Drone grave','Ambiente','Zumbido ambiental profundo',['drone','grave'],(c,g)=>{
    const now = c.currentTime + 0.03;
    [110,165,220].forEach(f => {
        const o = c.createOscillator(), gn = c.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f, now);
        gn.gain.setValueAtTime(0.0001, now);
        gn.gain.linearRampToValueAtTime(0.03, now + 0.15);
        gn.gain.exponentialRampToValueAtTime(0.0001, now + 1);
        o.connect(gn); gn.connect(g);
        o.start(now); o.stop(now + 1.02);
        o.onended = () => { try{gn.disconnect()}catch(_){} };
    });
});
mk('viento-ambiente-v2','Viento ambiental','Ambiente','Ruido filtrado suave',['viento','ambiente'],(c,g)=>{
    noiseBurst(c, g, c.currentTime + 0.03, 1.0, 0.05, 'lowpass', 800);
});
mk('respiracion-v2','Respiración','Ambiente','Ruido con envolvente suave',['respiración','relax'],(c,g)=>{
    const now = c.currentTime + 0.03;
    noiseBurst(c, g, now, 0.5, 0.05, 'bandpass', 600);
    noiseBurst(c, g, now + 0.6, 0.5, 0.05, 'bandpass', 600);
});
mk('paz-v2','Paz interior','Ambiente','Acorde suave sostenido',['paz','relax'],(c,g)=>{
    const now = c.currentTime + 0.03;
    [262, 330, 392, 523].forEach(f => tone(c, g, f, now, 1.0, 0.04));
});

/* --- ÉPICO (5) --- */
mk('fanfarria-v2','Fanfarria','Épico','Fanfarria triunfal',['fanfarria','triunfo'],(c,g)=>{
    noteSeq(c, g, [{freq:523,dur:0.12},{freq:523,dur:0.12},{freq:523,dur:0.12},{freq:659,dur:0.4}], 'sawtooth', 0.10);
});
mk('impacto-v2','Impacto','Épico','Impacto grave potente',['impacto','grave'],(c,g)=>{
    const now = c.currentTime + 0.03;
    tone(c, g, 80, now, 0.6, 0.15, 30);
    noiseBurst(c, g, now, 0.3, 0.08, 'lowpass', 400);
});
mk('poder-v2','Poder','Épico','Ascenso épico de poder',['poder','ascenso'],(c,g)=>{
    noteSeq(c, g, [{freq:262,dur:0.1},{freq:330,dur:0.1},{freq:392,dur:0.1},{freq:523,dur:0.1},{freq:659,dur:0.1},{freq:784,dur:0.3}], 'sawtooth', 0.09);
});
mk('magia-v2','Magia','Épico','Destello mágico',['magia','destello'],(c,g)=>{
    const now = c.currentTime + 0.03;
    for (let i = 0; i < 6; i++) tone(c, g, 800 + i*200, now + i*0.04, 0.08, 0.06);
});
mk('tension-v2','Tensión','Épico','Tono de tensión creciente',['tensión','suspenso'],(c,g)=>{
    tone(c, g, 100, c.currentTime + 0.03, 1.0, 0.07, 400, 'sawtooth');
});


// ─────────────────────────────────────────────────────────────
// Mapeo semántico: roles funcionales → IDs de sonido del catálogo
// Estos mapeos definen qué sonido del catálogo se usa para cada
// función en la app (reemplazando los .mp3 originales).
// ─────────────────────────────────────────────────────────────

/**
 * Roles semánticos de sonidos en la app.
 * Facilita cambiar qué sonido se usa para cada función sin
 * modificar el código que llama al servicio.
 */
export const SOUND_ROLES = Object.freeze({
    // === Reemplazos de los 3 MP3 originales ===
    INICIO:       'sistema-listo-v2',    // Era: inicio.mp3 — Bienvenida al cargar sesión
    CHAT:         'apertura',             // Era: chat.mp3   — Nuevo mensaje de chat
    ESTADO:       'arpegio-do',           // Era: estado.mp3  — Cambio de estado / notificación

    // === Roles adicionales para la app ===
    NOTIFICACION: 'campana-notif',       // Notificación genérica
    EXITO:        'exito',               // Acción completada con éxito
    ERROR:        'error',               // Error en acción
    ADVERTENCIA:  'advertencia',         // Advertencia
    CONFIRMACION: 'ok-notif',            // Confirmación de acción
    CLIC:         'clic',                // Clic de botón / interacción
    SELECCION:    'seleccion',           // Selección de elemento
    APERTURA:     'apertura',            // Abrir panel / modal / menú
    CIERRE:       'cierre-v2',           // Cerrar panel / modal / menú
    TOGGLE_ON:    'interruptor-on',      // Activar interruptor
    TOGGLE_OFF:   'interruptor-off',     // Desactivar interruptor
    GUARDADO:     'archivo-guardado',    // Guardar / enviar datos
    SINCRONIZAR:  'sincronizacion',      // Sincronización con servidor
    TAREA_OK:     'tarea-completada',    // Tarea completada
    NAVEGAR:      'cambio-opcion-v2',    // Navegación entre vistas
    ENVIAR_MSG:   'gota-msg',            // Envío de mensaje
    RECIBIR_MSG:  'burbuja-msg',         // Recepción de mensaje
    CONECTADO:    'conectado',           // Conexión establecida
    DESCONECTADO: 'desconexion-v2',      // Conexión perdida
});

/**
 * Obtener todas las categorías únicas del catálogo.
 * @returns {string[]}
 */
export function getSoundCategories() {
    return [...new Set(SOUND_CATALOG.map(s => s.category))];
}

/**
 * Obtener todos los sonidos del catálogo.
 * @returns {ReadonlyArray<{id:string, name:string, category:string, description:string, tags:string[]}>}
 */
export function getAllSounds() {
    return SOUND_CATALOG.map(({ play, ...rest }) => rest);
}

/**
 * Buscar un sonido por ID.
 * @param {string} id
 * @returns {{id:string, name:string, category:string, description:string, tags:string[], play:function}|null}
 */
export function getSoundById(id) {
    return SOUND_CATALOG.find(s => s.id === id) || null;
}

/**
 * Buscar sonidos por categoría.
 * @param {string} category
 * @returns {Array}
 */
export function getSoundsByCategory(category) {
    return SOUND_CATALOG.filter(s => s.category === category);
}

/**
 * Obtener el total de sonidos en el catálogo.
 * @returns {number}
 */
export function getSoundCount() {
    return SOUND_CATALOG.length;
}

export { SOUND_CATALOG };
