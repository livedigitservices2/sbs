"""Invoked by backend/test/submissions.test.js with temporary credentials on stdin."""
import json
import sys
from playwright.sync_api import sync_playwright, expect

config = json.load(sys.stdin)
base = config['base']
assert base.startswith('http://127.0.0.1:')
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path='/usr/bin/chromium')
    context = browser.new_context(viewport={'width': 360, 'height': 740})
    context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base+'/') else r.abort())
    stored = 'https://res.cloudinary.com/sbs-local-test/image/upload/v1/sbs-resources/associates/poster.png'
    png = context.request.get(base+'/poster.png').body()
    context.route(stored, lambda r: r.fulfill(body=png,content_type='image/png',headers={'Access-Control-Allow-Origin':base}))
    context.grant_permissions(['clipboard-write','clipboard-read'])
    page = context.new_page()
    page.set_default_timeout(5000)
    text = lambda s: page.get_by_text(s, exact=True)
    button = lambda s: page.get_by_role('button', name=s, exact=True)
    def check_width():
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    def login(role, user, password):
        page.goto(base+'/'+role+'/login')
        page.locator('input').first.fill(user)
        page.locator('input[type=password]').fill(password)
        page.locator('button[type=submit]').click()
        page.wait_for_url(base+('/admin' if role=='admin' else '/associate/tutors'))

    login('associate','alice',config['password'])
    text('Service Providers').click()
    button('Add provider').click()
    for field, value in dict(name='New Office', location='London', services='Arts', contact='5551230000').items():
        page.locator('input[name='+field+'],textarea[name='+field+']').fill(value)
    check_width()
    page.locator('input[name=contact]').fill('abc')
    button('Save provider').click()
    expect(text('Enter a valid contact number with 8–15 digits.')).to_be_visible()
    page.locator('input[name=contact]').fill('5551230000')
    button('Save provider').click()
    expect(text('Pending review')).to_be_visible()
    text('Associate Resources').click()
    button('Add poster').click()
    for label in ['Poster title','Description']:
        assert not page.get_by_label(label).evaluate('field => field.required')
    page.locator('input[type=file]').set_input_files({
        'name':'sample.png', 'mimeType':'image/png','buffer':png})
    expect(page.get_by_alt_text('Poster preview')).to_be_visible()
    check_width()
    button('Save poster').click()
    expect(text('Pending review')).to_be_visible()

    expect(text('Untitled poster')).to_be_visible()
    with page.expect_download() as pending:
        button('Download').click()
    assert pending.value.path().read_bytes() == png
    page.evaluate("navigator.clipboard.writeText('unchanged')")
    button('Share').click()
    expect(page.get_by_text('Download the poster to share the file.',exact=False)).to_be_visible()
    assert page.evaluate('navigator.clipboard.readText()') == 'unchanged'
    # Emulate a device that supports native file sharing. No OS share action occurs.
    page.evaluate("""() => {
        navigator.canShare = ({files}) => files.length === 1
        navigator.share = async data => { window.shared = [data.files[0].size, data.files[0].type, !!data.url] }
    }""")
    button('Share').click()
    page.wait_for_function('window.shared !== undefined')
    assert page.evaluate('window.shared') == [len(png), 'image/png', False]
    button('Edit').click()
    page.get_by_label('Poster title').fill('Spring poster')
    button('Save poster').click()
    expect(text('Spring poster')).to_be_visible()

    # An independent associate session sees pending posters but has no management controls.
    viewer = browser.new_context(viewport={'width': 360, 'height': 740})
    viewer.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base+'/') else r.abort())
    viewer.route(stored, lambda r: r.fulfill(body=png, content_type='image/png'))
    owner_page = page
    page = viewer.new_page()
    login('associate','cara',config['password'])
    page.goto(base+'/associate/resources')
    expect(text('Spring poster')).to_be_visible()
    expect(text('Uploaded by alice')).to_be_visible()
    expect(button('Edit')).to_have_count(0)
    expect(button('Delete')).to_have_count(0)
    expect(button('Add poster')).to_be_visible()
    check_width()
    button('My posters').click()
    expect(text('No submissions yet.')).to_be_visible()
    button('All posters').click()
    expect(text('Spring poster')).to_be_visible()
    viewer.close()
    page = owner_page

    def directory(count):
        page.goto(base+'/contact')
        records = []
        for i in range(4):
            links = page.locator('a[href^="tel:"]')
            expect(links).to_have_count(min(4,count-4*i))
            records.extend(links.evaluate_all('a => a.map(x=>[x.href, x.parentElement.parentElement.parentElement.innerText])'))
            if i<3:
                button('Next').click()
                expect(text(f'Page {i+2} of 4')).to_be_visible()
        assert len(set(row[0] for row in records)) == count
        check_width()
        return records
    baseline = directory(13)
    page.set_viewport_size({'width':1280,'height':850})
    login('admin','owner@example.invalid',config['adminPassword'])
    for path, name in [('franchise-partners','New Office'),('resources','Spring poster')]:
        page.goto(base+'/admin/'+path)
        expect(text(name)).to_be_visible()
        button('Approve').click()
        expect(page.locator('article').get_by_text('Published')).to_be_visible()
    assert directory(14)[:13] == baseline
    page.get_by_role('textbox').fill('London')
    expect(text('New Office')).to_be_visible()
    expect(page.locator('a[href="tel:5551230000"]')).to_have_count(1)
    for width in [1280,360]:
        page.set_viewport_size({'width':width,'height':800})
        page.goto(base+'/associate/resources')
        expect(text('Published')).to_be_visible()
        check_width()
        with page.expect_download() as owned:
            button('Download').click()
        assert owned.value.path().read_bytes() == png
        button('Share').click()
        expect(text('Link copied to clipboard')).to_be_visible()
        assert page.evaluate('navigator.clipboard.readText()') == stored
        page.goto(base+'/associate-resources')
        expect(text('Spring poster')).to_be_visible()
        check_width()
        with page.expect_download() as download:
            button('Download').click()
        assert download.value.path().read_bytes() == png
        button('Share').click()
        expect(text('Link copied to clipboard')).to_be_visible()
        assert page.evaluate('navigator.clipboard.readText()') == stored
        button('View image').click()
        expect(page.get_by_role('heading',name='Spring poster')).to_be_visible()
        button('Close preview').click()
    for kind,field in [('resources','title'), ('providers','name')]:
        page.goto(base+'/associate/'+kind)
        button('Edit').click()
        page.locator('input[name='+field+']').fill('Revised entry')
        button('Save poster' if kind=='resources' else 'Save provider').click()
        expect(text('Pending review')).to_be_visible()
        expect(text('Revised entry')).to_be_visible()
        page.once('dialog',lambda dialog: dialog.accept())
        button('Delete').click()
        expect(text('No submissions yet.')).to_be_visible()
    assert directory(13) == baseline
    browser.close()
