/* In-app camera: live viewfinder for photos, proof videos and QR scanning, with live GPS.
   Falls back to the phone's camera app (file input) when the browser blocks camera access,
   e.g. inside the Claude preview sandbox. */
'use strict';
const Cam = {
  stream: null, rec: null, chunks: [], timer: null, scanT: null, geo: null, geoErr: null, geoWatch: null,
  supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext !== false; },
  startGeo() {
    this.geo = null; this.geoErr = null;
    if (!navigator.geolocation) { this.geoErr = 'This browser has no location access'; return; }
    try {
      this.geoWatch = navigator.geolocation.watchPosition(
        p => { this.geo = { lat: p.coords.latitude, lon: p.coords.longitude, acc: Math.round(p.coords.accuracy), at: p.timestamp || now() }; this.paintGeo(); },
        e => { this.geoErr = e.code === 1 ? 'Location permission was denied' : "Couldn't get your location"; this.paintGeo(); },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
    } catch { this.geoErr = 'Location is blocked here'; }
  },
  paintGeo() {
    const el = $('#cam-geo'); if (!el) return;
    el.innerHTML = this.geo ? `${icon('pin')} Location locked, ±${this.geo.acc} m` : this.geoErr ? `${icon('alert')} ${esc(this.geoErr)}` : `<span class="spin"></span> Getting your location…`;
  },
  liveMeta() { return this.geo ? { lat: this.geo.lat, lon: this.geo.lon, acc: this.geo.acc, date: now(), source: 'live' } : { date: now(), source: 'live', geoErr: this.geoErr || 'No location yet' }; },
  close() {
    clearInterval(this.timer); clearInterval(this.scanT);
    if (this.rec && this.rec.state !== 'inactive') try { this.rec.stop(); } catch { }
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    if (this.geoWatch != null && navigator.geolocation) navigator.geolocation.clearWatch(this.geoWatch);
    this.stream = null; this.rec = null; this.geoWatch = null;
    const m = $('#cam'); if (m) m.remove();
  },
  /* opts: {kind:'photo'|'video'|'qr', title, hint, overlay, fallbackAccept, fallbackCapture}
     resolves {blob|text, meta, file?} ; resolves null if the person cancels */
  open(opts) {
    return new Promise(async resolve => {
      this.close();
      const m = document.createElement('div'); m.id = 'cam'; m.className = 'cam'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', opts.title);
      document.body.appendChild(m);
      const done = r => { this.close(); resolve(r); };
      const fallback = (why) => {
        m.innerHTML = `<div class="cam-fb"><h3>${esc(opts.title)}</h3>
          <p class="muted mt8">${esc(why)} Use your phone's camera instead. We'll read where and when the ${opts.kind === 'video' ? 'video' : 'photo'} was taken from the file.</p>
          <label class="btn block mt16" style="cursor:pointer">${icon(opts.kind === 'video' ? 'video' : 'camera')}${opts.kind === 'video' ? 'Record with phone camera' : 'Take a photo with phone camera'}
            <input type="file" id="cam-file" class="hidden" accept="${opts.fallbackAccept || (opts.kind === 'video' ? 'video/*' : 'image/*')}" capture="environment"></label>
          <button class="btn quiet block mt8" id="cam-cancel">Cancel</button>
          <p class="faint tiny mt12">Allow camera access for this site to use the in-app camera with live location.</p></div>`;
        $('#cam-cancel').onclick = () => done(null);
        $('#cam-file').onchange = async e => {
          const f = e.target.files[0]; if (!f) return;
          if (opts.kind === 'qr') { let text = null; try { text = await decodeQR(f); } catch { } return done({ text, meta: { source: 'file' }, file: f }); }
          const buf = await f.arrayBuffer();
          const meta = opts.kind === 'video' ? readVideoMeta(buf) : (readExif(buf) || {});
          done({ blob: f, file: f, meta: { ...meta, source: 'file' } });
        };
      };
      if (!this.supported()) return fallback("This browser can't open the camera inside the app.");
      m.innerHTML = `<div class="cam-view"><video id="cam-v" playsinline muted autoplay></video>
        ${opts.kind === 'qr' ? '<div class="cam-qrframe"></div>' : ''}
        <div class="cam-top"><b>${esc(opts.title)}</b><button id="cam-x" aria-label="Close">${icon('x')}</button></div>
        ${opts.overlay ? `<div class="cam-overlay">${opts.overlay}</div>` : ''}
        <div class="cam-bottom"><div id="cam-geo" class="cam-geo"></div><div class="cam-hint">${esc(opts.hint || '')}</div>
          <div class="cam-ctrl">${opts.kind === 'qr' ? '<span class="cam-scan"><span class="spin"></span> Looking for a QR code…</span>' : opts.kind === 'video' ? '<button class="cam-shutter rec" id="cam-shoot" aria-label="Start recording"></button>' : '<button class="cam-shutter" id="cam-shoot" aria-label="Take photo"></button>'}</div></div></div>`;
      $('#cam-x').onclick = () => done(null);
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch (e) {
        return fallback(e && e.name === 'NotAllowedError' ? 'Camera access is blocked here.' : "The camera couldn't start.");
      }
      const v = $('#cam-v'); v.srcObject = this.stream; try { await v.play(); } catch { }
      if (opts.kind !== 'qr') { this.startGeo(); this.paintGeo(); } else $('#cam-geo').remove();
      const grab = (q = .88) => { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); return c; };
      if (opts.kind === 'qr') {
        this.scanT = setInterval(() => {
          if (!v.videoWidth || !window.jsQR) return;
          const c = grab(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height), r = jsQR(d.data, c.width, c.height, { inversionAttempts: 'dontInvert' });
          if (r && r.data) done({ text: r.data, meta: { source: 'live', date: now() } });
        }, 250);
        return;
      }
      if (opts.kind === 'photo') {
        $('#cam-shoot').onclick = () => { const c = grab(); c.toBlob(b => done({ blob: b, meta: this.liveMeta() }), 'image/jpeg', .88); };
        return;
      }
      // video
      const btn = $('#cam-shoot'); let started = 0;
      btn.onclick = () => {
        if (this.rec && this.rec.state === 'recording') { this.rec.stop(); return; }
        const type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
        try { this.rec = new MediaRecorder(this.stream, type ? { mimeType: type } : undefined); } catch { return fallback("This browser can't record video inside the app."); }
        this.chunks = []; const meta0 = this.liveMeta();
        this.rec.ondataavailable = e => e.data && e.data.size && this.chunks.push(e.data);
        this.rec.onstop = () => { const meta = this.geo ? this.liveMeta() : meta0; const blob = new Blob(this.chunks, { type: this.rec.mimeType || 'video/webm' }); done({ blob, file: new File([blob], 'proof.' + (blob.type.includes('mp4') ? 'mp4' : 'webm'), { type: blob.type }), meta: { ...meta, startedAt: meta0.date } }); };
        this.rec.start(500); started = now(); btn.classList.add('on'); btn.setAttribute('aria-label', 'Stop recording');
        const hint = $('.cam-hint');
        this.timer = setInterval(() => { const s = Math.floor((now() - started) / 1000); hint.textContent = `Recording ${s}s. Show the code, then tap to stop.`; if (s >= 60) this.rec.stop(); }, 250);
      };
    });
  },
};
/* where the evidence came from, in words, plus file red flags */
function evidenceNote(meta) {
  if (!meta) return '';
  if (meta.source === 'live') return meta.lat != null ? `In-app camera, live GPS ±${meta.acc} m` : `In-app camera, but no live location (${meta.geoErr || 'unavailable'})`;
  return 'Phone camera file, GPS and time read from the file';
}
function fileRedFlags(meta, kind) {
  if (!meta || meta.source === 'live') return [];
  if (kind === 'video') return meta.lat == null ? ['No location saved in the video file.'] : [];
  const f = [];
  if (!meta.make && !meta.model && meta.lat == null) f.push('No camera details or location in the file. Screenshots, edited and AI-made images usually look like this.');
  else if (!meta.make && !meta.model) f.push('No camera make or model in the file.');
  return f;
}
