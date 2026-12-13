"""E2E for RealJoy v3: three roles, live store (memory mode), real metadata/QR, mocked AI responses."""
import sys, os, threading, http.server, functools, re
from playwright.sync_api import sync_playwright

SITE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'app')
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), 'screenshots')
os.makedirs(OUT, exist_ok=True)
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=SITE); H.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:8766/index.html'
FAKE = os.environ.get('FAKE', os.path.join(os.path.dirname(__file__), 'fake'))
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
  if (prompt.includes('real, unedited photograph')) return window.__photoAI || {ai_generated:7, screen_or_print:false, edited:false, signs:['Natural noise and lighting'], summary:'Looks like an ordinary phone photo.'};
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

# ---------- photo fixtures for the owner's "today's photo" check, built fresh so "today" is always today ----------
import datetime, io, piexif
from PIL import Image
FIX = os.path.join(OUT, 'fixtures'); os.makedirs(FIX, exist_ok=True)
SOHIL = (41.6352, 70.0102); TASHKENT = (41.3111, 69.2797)
def _dms(x):
    x = abs(x); d = int(x); m = int((x - d) * 60); s = round(((x - d) * 60 - m) * 60 * 100)
    return ((d, 1), (m, 1), (s, 100))
def make_photo(name, when=None, gps=SOHIL, camera=True, xmp=None, fmt='JPEG', src='3b.jpg'):
    im = Image.open(os.path.join(SITE, 'img', src)).convert('RGB')
    path = os.path.join(FIX, name)
    if fmt != 'JPEG': im.save(path, fmt); return path
    when = when or datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5))) - datetime.timedelta(minutes=3)
    ex = {'0th': {}, 'Exif': {}, 'GPS': {}}
    if camera:
        ex['0th'] = {piexif.ImageIFD.Make: b'samsung', piexif.ImageIFD.Model: b'SM-S928B', piexif.ImageIFD.Software: b'S928BXXU2AXK1'}
        ex['Exif'] = {piexif.ExifIFD.DateTimeOriginal: when.strftime('%Y:%m:%d %H:%M:%S').encode(), piexif.ExifIFD.OffsetTimeOriginal: b'+05:00',
                      piexif.ExifIFD.ExposureTime: (1, 120), piexif.ExifIFD.FNumber: (18, 10), piexif.ExifIFD.ISOSpeedRatings: 50, piexif.ExifIFD.FocalLength: (630, 100)}
        if gps: ex['GPS'] = {piexif.GPSIFD.GPSLatitudeRef: b'N', piexif.GPSIFD.GPSLatitude: _dms(gps[0]), piexif.GPSIFD.GPSLongitudeRef: b'E', piexif.GPSIFD.GPSLongitude: _dms(gps[1])}
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=85, exif=piexif.dump(ex) if camera else b''); data = buf.getvalue()
    if xmp:  # an XMP APP1 segment right after SOI, as AI tools write it
        payload = b'http://ns.adobe.com/xap/1.0/\x00' + xmp.encode()
        data = data[:2] + b'\xff\xe1' + (len(payload) + 2).to_bytes(2, 'big') + payload + data[2:]
    open(path, 'wb').write(data); return path

with sync_playwright() as pw:
    # CHROMIUM_PATH lets the suite use a preinstalled browser. The fake device gives getUserMedia a test camera,
    # but only contexts granted 'camera' get it, so the tourist context still exercises the phone-camera fallback.
    CHROME = os.environ.get('CHROMIUM_PATH') or None
    br = pw.chromium.launch(executable_path=CHROME, args=['--use-fake-device-for-media-stream'])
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
    p.click('#gpscheck'); p.wait_for_timeout(600)
    check('camera blocked -> phone-camera fallback shown', p.locator('#cam-file').count() == 1 and p.get_attribute('#cam-file', 'capture') == 'environment')
    p.screenshot(path=f'{OUT}/07a_camera_fallback.png')
    p.set_input_files('#cam-file', f'{SITE}/img/guest-sohil.jpg'); p.wait_for_timeout(500)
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
    # ---------- LIVE CAMERA (fake device feeding today's QR, GPS at the venue) ----------
    lb = pw.chromium.launch(executable_path=CHROME, args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={FAKE}/qr.y4m'])
    lc = lb.new_context(viewport={'width': 390, 'height': 844}, permissions=['camera', 'geolocation'], geolocation={'latitude': 41.6207, 'longitude': 69.9410, 'accuracy': 15})
    lc.add_init_script(MOCK); lp = lc.new_page()
    lp.on('pageerror', lambda e: errors.append('pageerror(live): ' + str(e)))
    lp.goto(URL + '#book-moviykol'); lp.wait_for_timeout(400); lp.click('#confirmbook'); lp.wait_for_timeout(400)
    lid = lp.evaluate("Store.list('bookings').find(b=>b.venueId==='moviykol'&&b.status==='booked').id")
    lp.goto(URL + '#checkin-' + lid); lp.wait_for_timeout(300); lp.click('#scanqr'); lp.wait_for_timeout(400)
    lp.screenshot(path=f'{OUT}/07c_live_qr.png')
    lp.wait_for_timeout(2500)
    check('LIVE: QR scanned from camera feed -> checked in', lp.evaluate(f"Store.get('bookings','{lid}').status") == 'checked_in')
    check('LIVE: method says scanned live', 'live' in lp.evaluate(f"Store.get('bookings','{lid}').checkInMethod"))
    # live photo check-in on a second booking, GPS at venue
    lp.goto(URL + '#book-moviykol'); lp.wait_for_timeout(300)
    lp.select_option('#arrival', index=0); lp.select_option('#nights', '2'); lp.wait_for_timeout(100)
    check('LIVE: duplicate still blocked with 2 nights', lp.locator('#dupwarn').count() == 1)
    lp.evaluate("Promise.all(Store.list('bookings').filter(b=>b.venueId==='moviykol'&&b.status!=='cancelled').map(b=>Store.patch('bookings', b.id, {status:'cancelled'})))"); lp.wait_for_timeout(300)
    lp.goto(URL + '#book-moviykol'); lp.wait_for_timeout(300); lp.click('#confirmbook'); lp.wait_for_timeout(400)
    lid2 = lp.evaluate("Store.list('bookings').find(b=>b.venueId==='moviykol'&&b.status==='booked').id")
    lp.goto(URL + '#checkin-' + lid2); lp.wait_for_timeout(300); lp.click('#gpscheck'); lp.wait_for_timeout(2500)
    check('LIVE: viewfinder shows live GPS lock', 'Location locked' in lp.inner_text('#cam'))
    lp.screenshot(path=f'{OUT}/07d_live_photo.png')
    lp.click('#cam-shoot'); lp.wait_for_timeout(600)
    check('LIVE: photo check-in by live GPS', lp.evaluate(f"Store.get('bookings','{lid2}').status") == 'checked_in' and 'live GPS' in lp.evaluate(f"Store.get('bookings','{lid2}').checkInMethod"))
    # live photo far away -> rejected
    lc.set_geolocation({'latitude': 41.3111, 'longitude': 69.2797, 'accuracy': 20})
    lp.goto(URL + '#book-chimyon'); lp.wait_for_timeout(300); lp.click('#confirmbook'); lp.wait_for_timeout(200)
    check('LIVE: other-place warning before 2nd tap', lp.locator('#otherwarn').count() == 1)
    lp.click('#confirmbook'); lp.wait_for_timeout(400)
    lid3 = lp.evaluate("Store.list('bookings').find(b=>b.venueId==='chimyon').id")
    lp.goto(URL + '#checkin-' + lid3); lp.wait_for_timeout(300); lp.click('#gpscheck'); lp.wait_for_timeout(2500); lp.click('#cam-shoot'); lp.wait_for_timeout(600)
    check('LIVE: photo from Tashkent rejected', "Couldn't check you in" in txt(lp) and 'km away' in txt(lp))
    lb.close()
    # ---------- LIVE CROWD AND STATUS ----------
    CHIMYON = (41.5545, 70.0287)
    vc = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, permissions=['geolocation'], geolocation={'latitude': CHIMYON[0] + .002, 'longitude': CHIMYON[1], 'accuracy': 25})
    vc.add_init_script(MOCK); v = vc.new_page()
    v.on('pageerror', lambda e: errors.append('pageerror(live): ' + str(e)))
    v.goto(URL + '#place-chimyon'); v.wait_for_timeout(300)
    lt = txt(v, '#live')
    check('live: no fake numbers before any signal', 'No recent reports' in lt and 'Status not confirmed today' in lt and "hasn't shared a status" in lt)
    # owner posts today's status
    v.goto(URL + '#owner-chimyon'); v.wait_for_timeout(300)
    v.click('#ostatus-limited'); v.click('#opost'); v.wait_for_timeout(100)
    check('owner live: partly open needs a note', 'Say what is open' in txt(v, '#ownerlive') and v.evaluate("Store.list('pulse').length") == 0)
    v.fill('#onote', 'Lift 2 closed for repairs'); v.click('#ocrowd-3'); v.click('#opost'); v.wait_for_timeout(200)
    ot = txt(v, '#ownerlive')
    check('owner live: status posted and shown as visitors see it', 'Partly open' in ot and 'Busy' in ot and 'posted just now' in ot)
    v.screenshot(path=f'{OUT}/25_owner_live_status.png', full_page=True)
    v.goto(URL + '#app'); v.wait_for_timeout(200)
    check('live: place card shows "Busy now"', 'Busy now' in v.inner_text("[data-live='chimyon']") and v.locator('.live-line').count() == 1)
    v.goto(URL + '#place-chimyon'); v.wait_for_timeout(200)
    lt = txt(v, '#live')
    check('live: place shows owner status, note and crowd', 'Partly open' in lt and 'Lift 2 closed' in lt and 'Busy' in lt and 'From 1 report' in lt)
    # a visitor at the place (live location 220 m away) reports
    v.click('#livereport'); v.click("[data-crowd='4']"); v.fill('#livenote', 'Lift queue about 30 minutes'); v.click('#livesend'); v.wait_for_timeout(800)
    pl = v.evaluate("Store.list('pulse').filter(p=>p.by==='visitor')")
    check('live: visitor report saved after location check', len(pl) == 1 and pl[0]['crowd'] == 4 and pl[0]['dist'] < 1000)
    lt = txt(v, '#live')
    check('live: report listed with who and note', 'Visitor, location checked' in lt and 'Lift queue about 30 minutes' in lt and 'From 2 reports' in lt)
    v.screenshot(path=f'{OUT}/26_place_live.png', full_page=True)
    v.click('#livereport'); v.click("[data-crowd='3']"); v.click('#livesend'); v.wait_for_timeout(800)
    check('live: second report within 30 min replaces the first', v.evaluate("Store.list('pulse').filter(p=>p.by==='visitor').length") == 1 and v.evaluate("Store.list('pulse').find(p=>p.by==='visitor').crowd") == 3 and 'updated' in txt(v, '#livemsg'))
    # far from the place -> refused, nothing stored
    vc.set_geolocation({'latitude': TASHKENT[0], 'longitude': TASHKENT[1], 'accuracy': 20})
    v.goto(URL + '#place-moviykol'); v.wait_for_timeout(200)
    v.click('#livereport'); v.click("[data-crowd='1']"); v.click('#livesend'); v.wait_for_timeout(800)
    check('live: report from 50 km away refused', 'Only people at' in txt(v, '#livemsg') and 'km away' in txt(v, '#livemsg') and v.evaluate("Store.list('pulse').filter(p=>p.venueId==='moviykol').length") == 0)
    # estimate from tonight's bookings, clearly labelled
    v.goto(URL + '#book-moviykol'); v.wait_for_timeout(200); v.click('#confirmbook'); v.wait_for_timeout(400)
    v.goto(URL + '#place-moviykol'); v.wait_for_timeout(200)
    lt = txt(v, '#live')
    check('live: no reports -> estimate from bookings, labelled', 'Estimate' in lt and '1 of 24 rooms taken tonight' in lt and 'Quiet' in lt)
    check('live: card shows nothing for an estimate', v.evaluate("livePill('moviykol')") is None)
    # a checked-in guest reports without needing location
    bid = v.evaluate("Store.list('bookings').find(b=>b.venueId==='moviykol').id")
    v.goto(URL + '#checkin-' + bid); v.wait_for_timeout(200); v.click('#demoqr'); v.wait_for_timeout(600)
    v.click(f'#tripcrowd-{bid}'); v.wait_for_timeout(300)
    check('live: trip links to an open report form', v.locator('#liveform').count() == 1 and 'You checked in here' in txt(v, '#liveform'))
    v.click("[data-crowd='2']"); v.click('#livesend'); v.wait_for_timeout(400)
    g = v.evaluate("Store.list('pulse').find(p=>p.venueId==='moviykol')")
    check('live: checked-in guest report needs no location', g and g['by'] == 'guest' and g['bookingId'] == bid)
    check('live: check-ins today counted', v.evaluate("liveStatus('moviykol').checkinsToday") == 1 and 'guest checked in today' in txt(v, '#live') and 'Guest who checked in' in txt(v, '#live'))
    # recency weighting, 3-hour window, owner-vs-guest disagreement, closed places
    v.evaluate("""(async()=>{ const m=6e4;
      await Store.set('pulse','t1',{venueId:'sohil',by:'guest',author:'A',crowd:4,at:now()-150*m});
      await Store.set('pulse','t2',{venueId:'sohil',by:'visitor',author:'B',crowd:1,at:now()-5*m});
      await Store.set('pulse','t3',{venueId:'sohil',by:'guest',author:'C',crowd:4,at:now()-240*m});
      await Store.set('pulse','t4',{venueId:'toglibog',by:'owner',author:'o',status:'open',crowd:1,at:now()-20*m});
      await Store.set('pulse','t5',{venueId:'toglibog',by:'guest',author:'D',crowd:4,at:now()-10*m});
      await Store.set('pulse','t6',{venueId:'toglibog',by:'visitor',author:'E',crowd:4,at:now()-8*m}); })()"""); v.wait_for_timeout(200)
    ls = v.evaluate("liveStatus('sohil').crowd")
    check(f"live: newer report outweighs older, >3h ignored (level {ls['level']:.2f})", ls['n'] == 2 and ls['level'] < 2)
    v.goto(URL + '#place-toglibog'); v.wait_for_timeout(200)
    check('live: guests contradicting the owner is shown', 'busier than the owner reports' in txt(v, '#live'))
    v.evaluate("Store.set('pulse','t7',{venueId:'chimyon',by:'owner',author:'o',status:'closed',crowd:null,note:'Closed for wind',at:now()})"); v.wait_for_timeout(100)
    v.goto(URL + '#app'); v.wait_for_timeout(200); v.select_option('select[aria-label=Sort]', 'quiet'); v.wait_for_timeout(200)
    names = v.locator('#list .place h3').all_inner_texts()
    check('live: "Quietest now" sort, closed places last', 'Closed now' in v.inner_text("[data-live='chimyon']") and names[-1].startswith('Chimyon') and names[0].startswith('Sohil'))
    v.screenshot(path=f'{OUT}/27_home_live.png', full_page=True)
    # yesterday's owner status is not shown as today's
    v.evaluate("Store.set('pulse','t8',{venueId:'sohil',by:'owner',author:'o',status:'open',crowd:2,note:'',at:now()-26*36e5})"); v.goto(URL + '#owner-sohil'); v.wait_for_timeout(200)
    check("owner live: yesterday's status not shown as today's", 'not posted today' in txt(v, '#ownerlive') and v.locator('#oconfirm').count() == 1)
    v.click('#oconfirm'); v.wait_for_timeout(200)
    check('owner live: one tap confirms it for today', v.evaluate("liveStatus('sohil').status && liveStatus('sohil').status.key") == 'open')
    v.goto(URL + '#place-chimyon'); v.wait_for_timeout(200)
    ov = v.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    check(f'live: place page fits a phone ({ov}px)', ov <= 1)
    vc.close()
    # location blocked -> clear message
    nc = br.new_context(viewport={'width': 390, 'height': 844}); nc.add_init_script(MOCK); n = nc.new_page()
    n.goto(URL + '#place-chimyon'); n.wait_for_timeout(300); n.click('#livereport'); n.click("[data-crowd='2']"); n.click('#livesend'); n.wait_for_timeout(1500)
    check('live: location off -> asks to allow it', 'Allow location' in txt(n, '#livemsg') and n.evaluate("Store.list('pulse').length") == 0)
    nc.close()
    # ---------- OWNER ----------
    dctx = br.new_context(viewport={'width': 1440, 'height': 900}, geolocation={'latitude': SOHIL[0], 'longitude': SOHIL[1], 'accuracy': 12}, permissions=['geolocation', 'camera'])
    d = dctx.new_page()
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
    check('video: no file upload offered', d.locator('input[type=file][accept*=video]').count() == 0)
    d.evaluate('window.__recMin = 2')
    d.click('#recstart')
    d.wait_for_selector('#recgps.ok', timeout=10000); d.wait_for_function("!document.getElementById('recbtn').disabled", timeout=10000)
    check('recorder: GPS at venue shown', 'GPS on' in d.inner_text('#recgps') and 'your place' in d.inner_text('#recgps'))
    d.click('#recbtn'); d.wait_for_timeout(1000)
    check('recorder: stop locked before minimum length', d.locator('#recbtn').is_disabled())
    d.wait_for_timeout(2600); d.screenshot(path=f'{OUT}/13a_owner_recording.png')
    d.click('#recbtn'); d.wait_for_selector('#videoverdict', timeout=20000)
    t = txt(d)
    check('video: recorded in app', 'Recorded live in the RealJoy app' in t)
    check('video: GPS on at venue the whole time', 'of Sohil View Hotel' in t and 'GPS reading' in t)
    check('video: frames taken from the live camera', d.locator('.frames img').count() >= 2)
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
    # ---------- today's photo: approve only a real camera photo taken today at the place ----------
    def upload(path, ai=None):
        d.click('#otab-proof'); d.wait_for_timeout(150)
        d.evaluate('a => window.__photoAI = a', ai)
        n = len(d.evaluate('window.__aiCalls'))
        d.set_input_files('#photofile', path); d.wait_for_selector('#photoverdict', timeout=15000); d.wait_for_timeout(200)
        return txt(d, '#photocard'), d.evaluate('window.__aiCalls').__len__() - n
    t, calls = upload(make_photo('ok.jpg'))
    check('photo: real camera photo from today approved', 'Photo approved' in t and 'samsung SM-S928B' in t and 'Taken at' in t)
    check('photo: AI looked at it, then compared with listing', calls == 2)
    check('photo: shown to guests as verified today', 'Verified today' in t and d.evaluate("!!vstate('sohil').todayPhoto && vstate('sohil').todayPhoto.startsWith('data:')"))
    d.screenshot(path=f'{OUT}/21_photo_approved.png', full_page=True)
    t, _ = upload(make_photo('nogps.jpg', gps=None))
    check("photo: no GPS in file -> phone's location used", 'Photo approved' in t and "used your phone's location" in t)
    t, _ = upload(make_photo('old.jpg', when=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5))) - datetime.timedelta(days=3)))
    check('photo: taken 3 days ago -> denied', 'Photo denied' in t and 'Only photos taken today' in t)
    t, calls = upload(os.path.join(SITE, 'img', '3a.jpg'))
    check('photo: no camera data (AI image) -> denied', 'Photo denied' in t and 'no camera data' in t and calls == 0)
    d.screenshot(path=f'{OUT}/22_photo_denied_nocamera.png', full_page=True)
    t, _ = upload(make_photo('ai-label.jpg', xmp='<x:xmpmeta><rdf:Description Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></x:xmpmeta>'))
    check('photo: IPTC/C2PA AI label -> denied', 'Photo denied' in t and 'labelled as AI-generated' in t)
    t, _ = upload(make_photo('edited.jpg', xmp='<x:xmpmeta><rdf:Description xmp:CreatorTool="Adobe Photoshop 25.0"/></x:xmpmeta>'))
    check('photo: saved by an editor -> denied', 'Photo denied' in t and 'Photoshop' in t)
    t, _ = upload(make_photo('render.png', fmt='PNG'))
    check('photo: PNG -> denied', 'Photo denied' in t and 'PNG' in t)
    t, _ = upload(make_photo('far.jpg', gps=TASHKENT))
    check('photo: taken in Tashkent -> denied', 'Photo denied' in t and 'km away' in t)
    t, _ = upload(make_photo('looks-ai.jpg'), ai={'ai_generated': 91, 'screen_or_print': False, 'edited': False, 'signs': ['Warped railings', 'Garbled sign text'], 'summary': 'Looks generated.'})
    check('photo: AI vision says generated -> denied', 'Photo denied' in t and '91% likely AI-generated' in t)
    d.screenshot(path=f'{OUT}/23_photo_denied_ai.png', full_page=True)
    check('photo: upload history lists recent approvals and denials', d.locator('#photolog > div').count() == 6 and d.locator('#photolog .tag.bad').count() >= 4)
    check('photo: denied photo did not replace the approved one', d.evaluate("vstate('sohil').todayPhotoCheck.camera").startswith('samsung'))
    # ---------- recorder blocked without GPS, and away from the place ----------
    for label, kw in [('no-gps', {}), ('far', {'geolocation': {'latitude': TASHKENT[0], 'longitude': TASHKENT[1], 'accuracy': 20}, 'permissions': ['geolocation', 'camera']})]:
        gctx = br.new_context(viewport={'width': 390, 'height': 844}, **kw); g = gctx.new_page(); g.add_init_script(MOCK)
        g.on('pageerror', lambda e: errors.append('pageerror(g): ' + str(e)))
        g.goto(URL + '#owner-sohil'); g.wait_for_timeout(300); g.click('#otab-proof'); g.wait_for_timeout(150); g.click('#recstart')
        if label == 'no-gps':
            g.wait_for_selector('#recblocktitle', timeout=15000)
            check('recorder: location off -> recording blocked', 'Turn on location' in g.inner_text('#recblocktitle') and g.locator('#recbtn').is_disabled())
        else:
            g.wait_for_selector('#recgps.bad', timeout=10000); g.wait_for_timeout(1500)
            check('recorder: away from the place -> recording blocked', g.locator('#recbtn').is_disabled() and 'km from' in g.inner_text('#rechint'))
        g.screenshot(path=f'{OUT}/24_recorder_{label}.png'); gctx.close()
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
