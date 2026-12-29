"""Checkout UI smoke tests using local static assets and mocked API (no real payments)."""
import json, os, threading
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1] / 'public'
class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}'
products = [
    dict(id='tea', name='Trà dưỡng sinh', kind='physical', price=89000, image='/assets/kitchen.webp', category='Trà'),
    dict(id='ebook', name='Sổ tay dưỡng sinh mỗi ngày', kind='digital', price=59000, image='/assets/library.webp', category='Ebook'),
]
requests = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH', '/usr/bin/chromium'), args=['--no-sandbox'])
    def open_checkout(ids, ready=True, member=True):
        page = browser.new_page(viewport={'width':1440,'height':1000})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script('if (!sessionStorage.getItem("checkout-test-seeded")) {localStorage.setItem("moc-cart-v2", '+json.dumps(json.dumps(ids))+');sessionStorage.setItem("checkout-test-seeded", "1")}')
        def route(r):
            url = r.request.url
            if not url.startswith(base): return r.abort()
            if url.endswith('/api/public/catalog'):
                return r.fulfill(json=dict(content=[], products=products, affiliate=[], settings={}, categories=[], paymentReady=ready))
            if url.endswith('/api/session'):
                return r.fulfill(json=dict(role='member',name='Nguyễn Minh Anh') if member else dict(role=None))
            if url.endswith('/api/orders') and r.request.method=='POST':
                requests.append(r.request.post_data_json)
                if len(requests)==1: return r.fulfill(status=503,json={'error':'Chưa kết nối payOS. Thử lại sau.'})
                return r.fulfill(json={'status':'PENDING','code':123,'checkoutUrl':base+'/mock-pay'})
            if url.endswith('/mock-pay'):
                return r.fulfill(content_type='text/html',body='<h1>PayOS mock</h1>')
            if '/api/' in url: return r.fulfill(json={})
            return r.continue_()
        page.route('**/*',route)
        page.goto(base+'/#checkout')
        if member: expect(page.locator('#checkout-title')).to_be_visible()
        else: expect(page.locator('#member-form')).to_be_visible()
        return page,errors
    page,errors=open_checkout(['tea','tea','ebook'])
    expect(page.locator('#mc-name')).to_have_value('Nguyễn Minh Anh')
    expect(page.locator('.mc-product')).to_have_count(2)
    expect(page.locator('.mc-total strong')).to_have_text('237.000 ₫')
    expect(page.locator('#mc-address')).to_be_visible()
    page.locator('#mc-phone').fill('0123456789')
    page.locator('#mc-address').fill('Địa chỉ kiểm thử')
    if os.getenv('MOC_SCREENSHOTS'): page.screenshot(path=os.path.join(os.environ['MOC_SCREENSHOTS'],'checkout-desktop.png'),full_page=True)
    for width in (390,320):
        page.set_viewport_size({'width':width,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'Horizontal overflow at {width}'
        expect(page.locator('.mc-primary')).to_be_visible()
        if width==390 and os.getenv('MOC_SCREENSHOTS'): page.screenshot(path=os.path.join(os.environ['MOC_SCREENSHOTS'],'checkout-mobile.png'),full_page=True)
    page.locator('.mc-primary').click()
    expect(page.locator('#moc-msg')).to_have_text('Chưa kết nối payOS. Thử lại sau.')
    expect(page.locator('.mc-primary')).to_be_enabled()
    expect(page.locator('#mc-address')).to_have_value('Địa chỉ kiểm thử')
    page.locator('.mc-primary').click()
    expect(page.get_by_role('heading',name='PayOS mock')).to_be_visible()
    assert requests[0]==requests[1], 'Retry must preserve idempotency key and payload'
    assert requests[0]['items']==[{'id':'tea','quantity':2},{'id':'ebook','quantity':1}]
    assert requests[0]['shipping']=={'name':'Nguyễn Minh Anh','phone':'0123456789','address':'Địa chỉ kiểm thử'}
    assert page.evaluate('JSON.parse(localStorage.getItem("moc-cart-v2")).length === 0')
    assert not errors,errors
    page.close()
    page,errors=open_checkout(['ebook'])
    expect(page.locator('.mc-kind')).to_have_text('Sản phẩm số')
    expect(page.locator('.mc-member strong')).to_have_text('Nguyễn Minh Anh')
    expect(page.locator('#mc-address')).to_have_count(0)
    expect(page.locator('.mc-total strong')).to_have_text('59.000 ₫')
    if os.getenv('MOC_SCREENSHOTS'): page.screenshot(path=os.path.join(os.environ['MOC_SCREENSHOTS'],'checkout-digital.png'),full_page=True)
    page.locator('.mc-primary').click()
    expect(page.get_by_role('heading',name='PayOS mock')).to_be_visible()
    assert requests[-1]['shipping']=={}
    assert not errors,errors
    page.close()
    page,errors=open_checkout(['tea'],ready=False)
    expect(page.locator('.mc-primary')).to_be_disabled()
    expect(page.locator('#moc-msg')).to_contain_text('Thanh toán chưa được mở')
    assert not errors,errors
    page.close()
    page,errors=open_checkout([])
    expect(page.locator('.mc-empty')).to_be_visible()
    expect(page.locator('#checkout-form')).to_have_count(0)
    assert not errors,errors
    page.close()
    page,errors=open_checkout(['tea'],member=False)
    expect(page.locator('#checkout-form')).to_have_count(0)
    assert not errors,errors
    browser.close()
server.shutdown()
print('PASS: responsive checkout, product types, names, totals, disabled and empty states, login gate, simulated error/retry, unchanged shipping/payment payload.')
