"""E2E for RealJoy v3: three roles, live store (memory mode), real metadata/QR, mocked AI responses."""
import sys, os, threading, http.server, functools, re
from playwright.sync_api import sync_playwright

SITE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'app')
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), 'screenshots')
os.makedirs(OUT, exist_ok=True)
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=SITE); H.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:8766/index.html'
MOCK = r"""
window.__aiCalls = [];
const mk = async (prompt, opts) => { window.__aiCalls.push({kind: prompt.slice(0,40), images: (opts&&opts.images||[]).length});
  await new Promise(r=>setTimeout(r,300));
  if (prompt.includes('audit holiday listings')) { const bad = prompt.includes('Sohil'); return bad
    ? {match:56, verdict:'misleading', same_place:true, findings:[{status:'problem',title:'Pool not usable today',detail:'Listing promises swimming; today the pool is under snow and closed.'},{status:'ok',title:'Same building and view',detail:'Facade and mountains match.'}], summary:'Same hotel, but the pool you see in the ads is closed for winter.'}
    : {match:88, verdict:'matches', same_place:true, findings:[{status:'ok',title:'Same place as advertised',detail:'Buildings and setting match.'},{status:'ok',title:'Promises visible today',detail:'Facilities shown are in use.'}], summary:'Looks like its photos, with winter conditions.'}; }
  if (prompt.includes('did not match its listing')) { const bad = prompt.includes('Sohil'); return bad
    ? {match:45, confirmed:true, confidence:84, findings:[{status:'problem',title:'Pool closed',detail:'Snow on loungers, no swimming.'}], summary:'The pool promised as open daily was closed during the stay.'}
    : {match:90, confirmed:false, confidence:80, findings:[{status:'ok',title:'Matches listing',detail:'Pool open and heated.'}], summary:'The photo shows the place as advertised.'}; }
  if (prompt.includes('verification walkthrough')) return {code_visible:true, code_read:'RJ-4817', same_place:83, screen_or_fake_signs:'', findings:[{status:'ok',title:'Code shown on paper',detail:'Readable in later frames.'}]};
  if (prompt.includes('likely this hotel review is fake')) { const fake = /universe|Perfect perfect/.test(prompt); return fake ? {score:93,label:'likely_fake',reasons:['No stay','Generic superlatives']} : {score:8,label:'genuine',reasons:['Verified stay','Specific details']}; }
  return {};
};
mk.json = mk; mk.limits = async () => ({images:true});
window.__mockSample = mk;
"""
results, errors = [], []
def check(n, c): results.append((n, bool(c)))
def txt(p, sel='#root'): return p.inner_text(sel).replace('\xa0',' ')

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    ctx.add_init_script(MOCK)
    p = ctx.new_page()
    p.on('console', lambda m: m.type == 'error' and errors.append('console: ' + m.text))
    p.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    p.goto(URL); p.wait_for_load_state('networkidle'); p.wait_for_timeout(300)
    check('start: 3 roles', p.locator('.role').count() == 3)
    p.screenshot(path=f'{OUT}/01_start_mobile.png', full_page=True)
    # ---------- TOURIST ----------
    p.click('#role-tourist'); p.wait_for_timeout(200)
    check('home: 4 places', p.locator('#list .place').count() == 4)
    imgs = p.evaluate("Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0)")
    check('home: images loaded', imgs)
    p.screenshot(path=f'{OUT}/02_home.png', full_page=True)
    p.click('.cat >> text=Ski and chalets'); check('category ski -> 1', p.locator('#list .place').count() == 1)
    p.click('.cat >> text=Ski and chalets'); check('category toggle off -> 4', p.locator('#list .place').count() == 4)
    p.fill('#q', 'pool'); p.wait_for_timeout(100); check('search pool -> 2', p.locator('#list .place').count() == 2)
    p.fill('#q', 'zzzz'); check('search none -> empty msg', 'Nothing matches' in txt(p, '#list'))
    p.fill('#q', ''); p.wait_for_timeout(50)
    p.click('#filters'); p.wait_for_timeout(100); p.screenshot(path=f'{OUT}/03_filters.png')
    p.click('.sheet >> text=Only places with a money-back guarantee'); p.wait_for_timeout(100)
    p.click('.sheet .chip >> text=Pool'); p.wait_for_timeout(100)
    p.click('.sheet .btn.block'); p.wait_for_timeout(100)
    check('filter guarantee+pool -> moviykol only', p.locator('#list .place').count() == 1 and "Moviy" in txt(p, '#list'))
    p.click('.chips .chip >> nth=0'); p.click('.chips .chip >> nth=0'); p.wait_for_timeout(100)
    check('clear chips -> 4', p.locator('#list .place').count() == 4)
    p.select_option('select[aria-label=Sort]', 'price'); p.wait_for_timeout(100)
    check('sort cheapest first = Sohil', 'Sohil' in p.locator('#list .place h3').first.inner_text())
    # place page + AI check
    p.goto(URL + '#place-sohil'); p.wait_for_timeout(300)
    check('place: trust breakdown 5 factors', p.locator('.factor').count() == 5)
    check('place: guarantee paused shown', 'Guarantee paused' in txt(p))
    check('place: unverified reviews hidden note', '2 reviews from people with no verified stay' in txt(p))
    p.screenshot(path=f'{OUT}/04_place_sohil.png', full_page=True)
    p.locator('#cmp input').fill('20'); check('slider moves', p.evaluate("getComputedStyle(document.getElementById('cmp')).getPropertyValue('--cut').trim()") == '20%')
    p.click('#aicheck button'); p.wait_for_timeout(900)
    check('AI check stored: 56%', '56% match' in txt(p, '#aicheck'))
    check('AI received 2 images', any(c['images'] == 2 for c in p.evaluate('window.__aiCalls')))
    check('verdict line updates', "Doesn't look like its ads" in txt(p))
    # book moviykol tonight
    p.goto(URL + '#place-moviykol'); p.wait_for_timeout(200)
    p.click('#bookbtn'); p.wait_for_timeout(200); p.screenshot(path=f'{OUT}/05_book.png', full_page=True)
    p.click('#confirmbook'); p.wait_for_timeout(300)
    check('booking in trips', "Moviy Ko'l" in txt(p) and 'Booked' in txt(p))
    n0 = p.evaluate("Store.list('bookings').length")
    # duplicate: same place, same night -> blocked
    p.goto(URL + '#book-moviykol'); p.wait_for_timeout(300)
    check('duplicate booking blocked', p.locator('#dupwarn').count() == 1 and p.locator('#confirmbook').is_disabled())
    p.screenshot(path=f'{OUT}/05b_duplicate_blocked.png', full_page=True)
    # different place same night -> warning, second tap books
    p.goto(URL + '#book-sohil'); p.wait_for_timeout(300)
    p.click('#confirmbook'); p.wait_for_timeout(200)
    check('other-place overlap warns first', p.locator('#otherwarn').count() == 1 and p.evaluate("Store.list('bookings').length") == n0)
    p.click('#confirmbook'); p.wait_for_timeout(400)
    check('second tap books it', p.evaluate("Store.list('bookings').length") == n0 + 1)
    # double-tap guard
    p.goto(URL + '#book-toglibog'); p.wait_for_timeout(300)
    p.select_option('#arrival', index=3); p.wait_for_timeout(100)
    p.evaluate("tConfirmBook('toglibog'); tConfirmBook('toglibog'); tConfirmBook('toglibog');"); p.wait_for_timeout(500)
    check('triple tap creates one booking', p.evaluate("Store.list('bookings').filter(b=>b.venueId==='toglibog').length") == 1)
    check('future booking: check-in locked', 'Check-in opens' in txt(p))
    # cancel the sohil one
    sohil_id = p.evaluate("Store.list('bookings').find(b=>b.venueId==='sohil'&&b.status==='booked').id")
    p.click(f"[data-trip='{sohil_id}'] >> text=Cancel booking"); p.click(f'#cancelyes-{sohil_id}'); p.wait_for_timeout(300)
    check('cancel works', 'Cancelled' in p.locator(f"[data-trip='{sohil_id}']").inner_text())
    p.goto(URL + '#book-sohil'); p.wait_for_timeout(300)
    check('cancelled booking no longer blocks dates', p.locator('#dupwarn').count() == 0)
    p.goto(URL + '#trips'); p.wait_for_timeout(200)
    p.screenshot(path=f'{OUT}/06b_trips_rules.png', full_page=True)
    p.screenshot(path=f'{OUT}/06_trips.png', full_page=True)
    mv = p.evaluate("Store.list('bookings').find(b=>b.venueId==='moviykol').id")
    p.click(f"[data-trip='{mv}'] >> text=I've arrived, check in"); p.wait_for_timeout(200)
    # GPS photo check-in with a photo from another venue/day -> should fail
    p.set_input_files('#gpsphoto', f'{SITE}/img/guest-sohil.jpg'); p.wait_for_timeout(400)
    check('GPS check-in rejects wrong place/time', "Couldn't check you in" in txt(p))
    p.screenshot(path=f'{OUT}/07_checkin_fail.png', full_page=True)
    p.click('#demoqr'); p.wait_for_timeout(500)
    check('QR check-in works', 'Checked in' in txt(p))
    # review -> appears on place page
    p.click(f"[data-trip='{mv}'] >> text=Write a review"); p.wait_for_timeout(200)
    p.click('#postreview'); check('review needs rating', 'Choose a star rating' in txt(p))
    p.click('.ratepick button >> nth=4'); p.fill('#rvtext', 'Pool was really heated, kids swam in the snow. Exactly like the photos.')
    p.click('#postreview'); p.wait_for_timeout(500)
    check('review shows on place page', 'kids swam in the snow' in txt(p, '#reviews'))
    p.goto(URL + '#review-' + mv); p.wait_for_timeout(200)
    check('second review for same stay not allowed', 'My trips' in txt(p) and p.locator('#postreview').count() == 0)
    p.screenshot(path=f'{OUT}/08_review_on_place.png', full_page=True)
    # report on honest venue -> rejected by AI
    p.goto(URL + '#trips'); p.wait_for_timeout(200)
    p.click(f"[data-trip='{mv}'] >> text=Report a problem"); p.wait_for_timeout(200)
    p.click('.chip >> text=Pool'); p.click('text=taken in Tashkent'); p.wait_for_timeout(500)
    check('report: wrong-place photo flagged', 'km away' in txt(p))
    p.click('#demophoto'); p.wait_for_timeout(500)
    check('report: venue photo location ok', 'Taken' in txt(p) and 'from Moviy' in txt(p) or 'at Moviy' in txt(p))
    p.screenshot(path=f'{OUT}/09_report_form.png', full_page=True)
    p.click('#sendreport'); p.wait_for_timeout(2500)
    check('honest venue report -> not confirmed', 'Report not confirmed' in txt(p))
    # past Sohil stay -> confirmed refund pending
    p.click("[data-trip='bk-past-sohil'] >> text=Report a problem"); p.wait_for_timeout(200)
    p.click('.chip >> text=Pool'); p.fill('#rpnote', 'Listing shows the pool open, it was closed and under snow.')
    p.click('#demophoto'); p.wait_for_timeout(500); p.click('#sendreport'); p.wait_for_timeout(700)
    p.screenshot(path=f'{OUT}/10_report_checking.png')
    p.wait_for_timeout(2000)
    check('sohil report -> confirmed, 196 000 pending', 'refund of 196 000 UZS waiting' in txt(p))
    p.screenshot(path=f'{OUT}/11_trips_after.png', full_page=True)
    # ---------- OWNER ----------
    d = br.new_page(viewport={'width': 1440, 'height': 900})
    d.on('console', lambda m: m.type == 'error' and errors.append('console(d): ' + m.text))
    d.on('pageerror', lambda e: errors.append('pageerror(d): ' + str(e)))
    d.add_init_script(MOCK)
    d.goto(URL + '#owner'); d.wait_for_timeout(300)
    check('owner picker: 4 places', d.locator('.role').count() == 4)
    d.click('#own-sohil'); d.wait_for_timeout(300)
    check('owner overview: paused', 'guarantee is paused' in txt(d))
    score_before = int(d.locator('.kpi .n').first.inner_text())
    d.screenshot(path=f'{OUT}/12_owner_overview.png', full_page=True)
    d.click('#otab-proof'); d.wait_for_timeout(200)
    check('QR rendered', d.evaluate("(()=>{const i=document.getElementById('qrimg');return !!i&&i.naturalWidth>0})()"))
    d.click('#democlip'); d.wait_for_timeout(5000)
    t = txt(d)
    check('video: GPS from file at venue', 'Taken at Sohil View Hotel' in t or 'm from Sohil View' in t)
    check('video: frames extracted', d.locator('.frames img').count() == 4)
    check('video accepted', 'Video accepted' in t)
    d.screenshot(path=f'{OUT}/13_owner_video.png', full_page=True)
    d.click('#otab-deposit'); d.wait_for_timeout(100); d.click('#topup'); d.wait_for_timeout(200)
    d.click('#otab-overview'); d.wait_for_timeout(200)
    check('guarantee back on after video+top-up', 'guarantee is on' in txt(d))
    score_after = int(d.locator('.kpi .n').first.inner_text())
    check(f'trust score rises ({score_before} -> {score_after})', score_after > score_before)
    d.click('#otab-reviews'); d.wait_for_timeout(100)
    d.locator('input[aria-label^="Reply to"]').first.fill('Sorry Nodira, we now mark the pool as closed for winter.')
    d.locator('.review >> text=Reply').first.click(); d.wait_for_timeout(200)
    check('owner reply saved', 'Your reply' in txt(d))
    d.click('#otab-reports'); d.wait_for_timeout(100)
    d.screenshot(path=f'{OUT}/14_owner_reports.png', full_page=True)
    # ---------- ADMIN ----------
    a = br.new_page(viewport={'width': 1440, 'height': 900}); a.add_init_script(MOCK)
    a.on('pageerror', lambda e: errors.append('pageerror(a): ' + str(e)))
    a.goto(URL + '#admin'); a.wait_for_timeout(300)
    a.screenshot(path=f'{OUT}/15_admin_overview.png', full_page=True)
    a.click('#atab-reviews'); a.wait_for_timeout(100)
    first = a.locator('table.t tbody tr').first.inner_text()
    check('admin reviews: most suspicious first', 'universe' in first or 'Perfect perfect' in first)
    a.locator('table.t tbody tr').first.locator('text=Check with AI').click(); a.wait_for_timeout(700)
    check('AI fake score stored (by Claude)', 'by Claude' in a.locator('table.t tbody tr').first.inner_text())
    a.locator('table.t tbody tr').first.locator('text=Hide').click(); a.wait_for_timeout(100)
    check('review hidden', 'Restore' in a.locator('table.t').inner_text())
    a.screenshot(path=f'{OUT}/16_admin_reviews.png', full_page=True)
    a.click('#atab-reports'); a.wait_for_timeout(100)
    a.screenshot(path=f'{OUT}/17_admin_reports.png', full_page=True)
    a.click('#atab-places'); a.wait_for_timeout(100); a.click('#checkall'); a.wait_for_timeout(2600)
    check('admin: all 4 places checked', a.locator('table.t td >> text=/\\d+%/').count() >= 4)
    a.screenshot(path=f'{OUT}/18_admin_places.png', full_page=True)
    a.click('#atab-data'); a.wait_for_timeout(100); a.screenshot(path=f'{OUT}/19_admin_data.png', full_page=True)
    # mobile widths for dashboards
    m = br.new_page(viewport={'width': 390, 'height': 844}); m.add_init_script(MOCK)
    m.on('pageerror', lambda e: errors.append('pageerror(m): ' + str(e)))
    for r in ['owner-sohil', 'admin']:
        m.goto(URL + '#' + r); m.wait_for_timeout(300)
        ov = m.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check(f'{r} mobile: no page overflow ({ov}px)', ov <= 1)
        m.screenshot(path=f'{OUT}/20_{r}_mobile.png', full_page=True)
    br.close()
srv.shutdown()
print('\n'.join(f"{'PASS' if ok else 'FAIL'}  {n}" for n, ok in results))
print(f"\n{sum(ok for _, ok in results)}/{len(results)} passed"); print('ERRORS:', errors or 'none')
