"""Run after npm run build. Serve only local dist assets and synthetic API fixtures."""
import unittest
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

DIST = Path(__file__).resolve().parents[1] / 'dist'
PROVIDERS = '/api/franchise-partners'


class Directory(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.page = self.browser.new_page(viewport={'width': 1280, 'height': 800})
        self.page.set_default_timeout(3000)
        self.addCleanup(self.page.close)
        self.failed = False
        self.rows = [{'_id': 'fixture', 'revision': 0, 'persons': [
            {'name': 'Ada Example', 'location': 'Testville', 'services': 'Robotics',
             'phones': ['5551234567'], 'whatsapp': '+15551234567', 'active': True, 'order': -2, 'index': 0}]}]
        self.page.route('**/*', self.respond)

    def respond(self, route):
        url = urlparse(route.request.url)
        if url.hostname != '127.0.0.1':
            return route.abort()
        path = url.path
        if path.startswith('/assets/'):
            return route.fulfill(path=DIST / 'assets' / Path(path).name)
        if path == '/api/contacts':
            return route.fulfill(json=[{'state': 'Sample State', 'districts': [
                {'district': 'Hilltown', 'persons': [{'name': 'Local Contact', 'phone': '5557779999'}]}]}])
        if path.startswith(PROVIDERS):
            if self.failed:
                return route.fulfill(status=503, json={})
            if route.request.method == 'POST':
                self.rows.append(dict(route.request.post_data_json, _id='added'))
                return route.fulfill(status=201, json=self.rows[-1])
            return route.fulfill(json=self.rows)
        if path.startswith('/api/'):
            return route.fulfill(json={})
        return route.fulfill(path=DIST / 'index.html')

    def contact(self):
        self.page.goto('http://127.0.0.1/contact')
        expect(self.page.get_by_text('Service Provider', exact=True)).to_be_visible()

    def provider_phone_links(self):
        directory = self.page.get_by_role('heading', name='Service Provider', exact=True).locator('..').locator('..')
        return directory.locator('a[href^="tel:"]')

    def test_malformed_neighbor_and_duplicate(self):
        self.rows[0]['persons'].append({'name':'Missing phone'})
        self.rows.append({'associateSubmission':True,'persons':[
            {'name':'Ada Example','phones':['+91 5551234567']}]})
        self.contact()
        expect(self.page.get_by_role('alert')).to_contain_text('Directory incomplete')
        self.page.get_by_role('textbox').fill('Ada Example')
        expect(self.provider_phone_links()).to_have_count(1)
        expect(self.page.get_by_text('Testville')).to_be_visible()

    def test_search(self):
        self.contact()
        for query in ['Ada', 'Testville', 'robotics', '555-123']:
            self.page.get_by_role('textbox').fill(query)
            expect(self.provider_phone_links()).to_have_count(1)
            expect(self.page.get_by_text('Ada Example')).to_be_visible()
        expect(self.page.get_by_text('WhatsApp')).to_have_attribute('href', 'https://wa.me/15551234567')
        self.page.get_by_role('textbox').fill('Hilltown')
        expect(self.page.get_by_text('Sample State')).to_be_visible()
        expect(self.page.get_by_text('Local Contact')).to_be_visible()
        self.page.get_by_role('textbox').fill('absent')
        expect(self.page.get_by_text('No contacts found')).to_be_visible()

    def test_paging_and_mobile(self):
        self.contact()
        expect(self.provider_phone_links()).to_have_count(4)
        self.page.get_by_role('button', name='Next').click()
        expect(self.page.get_by_text('Sample State')).to_be_visible()
        self.page.get_by_role('button', name='Previous').click()
        self.page.set_viewport_size({'width': 360, 'height': 740})
        expect(self.page.get_by_text('Ada Example')).to_be_visible()
        self.assertTrue(self.page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
        for link in self.provider_phone_links().all():
            self.assertLessEqual(link.bounding_box()['x'] + link.bounding_box()['width'], 360)

    def test_error_and_retry(self):
        self.failed = True
        self.contact()
        expect(self.page.get_by_role('alert')).to_contain_text('Directory incomplete')
        self.failed = False
        self.page.get_by_text('Retry').click()
        expect(self.page.get_by_text('Ada Example')).to_be_visible()
        expect(self.page.get_by_role('alert')).to_have_count(0)

    def test_admin(self):
        self.page.add_init_script("localStorage.setItem('sbs_token','test-only')")
        self.page.goto('http://127.0.0.1/admin/franchise-partners')
        self.page.get_by_text('View details').click()
        expect(self.page.get_by_text('Services offered: Robotics')).to_be_visible()
        self.page.get_by_text('Add provider').click()
        self.page.get_by_label('Provider name').fill('New provider')
        self.page.get_by_label('Primary number').fill('5553334444')
        self.page.get_by_label('Service category').fill('Training')
        self.page.get_by_text('Save provider').click()
        expect(self.page.get_by_text('New provider', exact=True)).to_be_visible()
        self.page.get_by_label('Category', exact=True).select_option('Training')
        expect(self.page.get_by_text('Ada Example')).to_have_count(0)


if __name__ == '__main__':
    unittest.main()
