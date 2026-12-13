/* Router, role picker, render scheduling */
'use strict';
const App = {
  route: null, pending: false,
  current() { return (location.hash || '').slice(1) || 'start'; },
  go(r) { this.render(r, true); try { if (location.hash.slice(1) !== r) location.hash = r; } catch { } window.scrollTo(0, 0); },
  render(r, force) {
    const route = r || this.current();
    const ae = document.activeElement, root = $('#root');
    // don't rebuild while someone is typing; render when they leave the field
    if (!force && route === this.route && ae && root.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ae.type !== 'range' && ae.type !== 'file' && ae.type !== 'checkbox') { this.pending = true; return; }
    this.route = route; this.pending = false;
    const y = window.scrollY, same = root.dataset.route === route;
    let html;
    if (!Store.ready) html = `<div class="empty" style="padding-top:30vh"><span class="spin"></span><p class="mt8">Loading live data…</p></div>`;
    else if (route === 'start') html = startView();
    else if (route === 'owner') html = oPicker();
    else if (route.startsWith('owner-')) html = oShell(route.slice(6));
    else if (route === 'admin') html = aShell();
    else html = tShell(route === 'tourist' ? 'app' : route);
    root.innerHTML = html; root.dataset.route = route;
    document.title = route === 'admin' ? 'RealJoy admin' : route.startsWith('owner') ? 'RealJoy for owners' : 'RealJoy';
    if (same) window.scrollTo(0, y);
    if (Store.ready && Store.mode === 'db' && Store.isEmpty() && Store.allLoaded && route !== 'admin') root.insertAdjacentHTML('afterbegin', `<div class="note warn" style="margin:12px">No data yet. Open the admin role and choose Demo data, then Load sample history.</div>`);
  },
};
function startView() {
  return `<div class="start"><div class="start-photo"><p>Charvak reservoir, Bostanliq district</p></div><div class="start-main">
    ${wordmark()}
    <h1>Know what a place is really like before you drive there.</h1>
    <p class="lede">Recent photos checked against the ads, reviews only from people who stayed, and money back when a place doesn't match its listing.</p>
    <div class="roles">
      <a class="role" href="#app" id="role-tourist"><span class="badge" style="background:var(--lake-soft);color:var(--lake)">${icon('compass')}</span><div><b>I'm planning a trip</b><span>The traveller app, best on a phone</span></div></a>
      <a class="role" href="#owner" id="role-owner"><span class="badge" style="background:var(--pine-soft);color:var(--pine)">${icon('home')}</span><div><b>I run a place</b><span>Prove your listing, see reviews and refunds</span></div></a>
      <a class="role" href="#admin" id="role-admin"><span class="badge" style="background:#e7eaec;color:var(--ink)">${icon('shield')}</span><div><b>RealJoy team</b><span>Moderate reviews, approve refunds</span></div></a>
    </div>
    <label class="field mt16" style="max-width:300px"><span>Your name in the traveller app</span><input class="input" value="${esc(T.name())}" onchange="try{localStorage.setItem('rj-name',this.value.trim()||'Nodira A.')}catch(e){}" aria-label="Traveller name"></label>
    <p class="fine">Hackathon prototype for Lumora IT Case C, Tashkent 2026. ${Store.mode === 'db' ? 'Live shared data.' : 'Offline preview: changes stay on this screen.'}</p>
  </div></div>`;
}
document.addEventListener('focusout', () => setTimeout(() => { if (App.pending) App.render(); }, 300));
window.addEventListener('hashchange', () => { if (App.current() !== App.route) { App.render(); window.scrollTo(0, 0); } });
Store.init(() => App.render());
App.render();
