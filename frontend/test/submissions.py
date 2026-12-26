"""Local Chromium integration test, invoked by backend/test/submissions.test.js."""
import base64
import json
import os
import shutil
import sys
from email.parser import BytesParser
from email.policy import default
from playwright.sync_api import sync_playwright, expect

config = json.load(sys.stdin)
base = config["base"]
assert base.startswith("http://127.0.0.1:")
png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
chrome = os.environ.get("SBS_CHROMIUM_PATH") or shutil.which("chromium") or shutil.which("google-chrome")
if not chrome and os.path.exists(r"C:\Program Files\Google\Chrome\Application\chrome.exe"):
    chrome = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=chrome)
    def context(width):
        ctx = browser.new_context(viewport={"width": width, "height": 800})
        def route_request(route):
            req = route.request
            if req.url.startswith(base + "/"):
                return route.continue_()
            headers = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS",
                       "Access-Control-Allow-Headers": "*"}
            if req.url.startswith("https://api.cloudinary.com/v1_1/sbs-local-test/"):
                if req.method == "OPTIONS":
                    return route.fulfill(status=204, headers=headers)
                content = req.headers.get("content-type", "")
                message = BytesParser(policy=default).parsebytes(
                    ("Content-Type: " + content + "\r\nMIME-Version: 1.0\r\n\r\n").encode() + (req.post_data_buffer or b""))
                fields = {p.get_param("name", header="content-disposition"): p.get_payload(decode=True)
                          for p in message.iter_parts() if p.get_filename() is None}
                return route.fulfill(json={"public_id": fields["public_id"].decode()}, headers=headers)
            if req.url.startswith("https://res.cloudinary.com/sbs-local-test/"):
                video = "/video/upload/" in req.url
                return route.fulfill(body=webm if video else png, content_type="video/webm" if video else "image/png", headers=headers)
            return route.abort()
        ctx.route("**/*", route_request)
        return ctx

    webm = b""
    owner = context(1280)
    page = owner.new_page()
    page.set_default_timeout(12000)
    def login(p, role, name, password):
        p.goto(base + "/" + role + "/login")
        p.locator("input").first.fill(name)
        p.locator("input[type=password]").fill(password)
        p.locator("button[type=submit]").click()
        p.wait_for_url(base + ("/admin" if role == "admin" else "/associate/tutors"))

    def button(p, name):
        return p.get_by_role("button", name=name, exact=True)

    def width_ok(p):
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth")

    def submit(p, path, click):
        with p.expect_response(lambda r: r.url == base + "/api" + path and r.request.method == "POST") as response:
            click()
        result = response.value
        assert result.status == 201, result.text()
        return result.json()

    login(page, "associate", "alice", config["password"])
    # Record a small silent WebM locally for a real playable preview.
    encoded = page.evaluate("""async () => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 32;
      const ctx = canvas.getContext('2d'); ctx.fillStyle = 'blue'; ctx.fillRect(0,0,32,32);
      const stream = canvas.captureStream(10); const recorder = new MediaRecorder(stream, {mimeType:'video/webm'});
      const chunks = []; recorder.ondataavailable = e => chunks.push(e.data);
      const done = new Promise(resolve => recorder.onstop = resolve);
      recorder.start(); await new Promise(r => setTimeout(r, 300)); recorder.stop(); await done;
      stream.getTracks().forEach(t => t.stop());
      return await new Promise(resolve => { const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]); reader.readAsDataURL(new Blob(chunks)); });
    }""")
    webm = base64.b64decode(encoded)
    page.goto(base + "/associate/providers")
    button(page, "Add Provider").click()
    for name, value in {"name": "Browser Test Office", "location": "Browser Town",
                        "services": "Browser Design", "contact": "5551239999"}.items():
        page.locator("[name=" + name + "]").fill(value)
    width_ok(page)
    provider = submit(page, "/submissions/providers", lambda: button(page, "Save provider").click())
    expect(button(page, "Add Provider")).to_be_visible()
    expect(page.get_by_text("Provider published", exact=True)).to_be_visible()
    expect(page.get_by_text("Browser Test Office", exact=True)).to_have_count(0)

    page.goto(base + "/associate/resources")
    created = []
    for kind in ["image", "video", "link"]:
        button(page, "Add Resource").click()
        page.get_by_label("Resource type").select_option(kind)
        if kind == "link":
            page.get_by_label("External HTTPS URL").fill("https://example.org/browser-test")
        else:
            page.locator("input[type=file]").set_input_files({
                "name": "test.png" if kind == "image" else "test.webm",
                "mimeType": "image/png" if kind == "image" else "video/webm",
                "buffer": png if kind == "image" else webm})
        created.append(submit(page, "/submissions/resources", lambda: button(page, "Publish resource").click()))
        expect(button(page, "Add Resource")).to_be_visible()
    public_resources = owner.request.get(base + "/api/resources").json()
    assert {r["_id"] for r in created} <= {r["_id"] for r in public_resources}
    public_providers = owner.request.get(base + "/api/franchise-partners").json()
    assert provider["_id"] in {r["_id"] for r in public_providers}

    viewer = context(360)
    other = viewer.new_page()
    other.set_default_timeout(12000)
    login(other, "associate", "cara", config["password"])
    other.goto(base + "/associate/providers")
    expect(button(other, "Add Provider")).to_be_visible()
    expect(button(other, "All providers")).to_have_count(0)
    expect(button(other, "My providers")).to_have_count(0)
    expect(other.locator("article")).to_have_count(0)
    width_ok(other)
    other.goto(base + "/associate/resources")
    expect(button(other, "Add Resource")).to_be_visible()
    expect(button(other, "Shared gallery")).to_have_count(0)
    expect(button(other, "My resources")).to_have_count(0)
    expect(other.locator("article")).to_have_count(0)
    width_ok(other)
    # Exercise public pages at both desktop and mobile widths.
    for width in [1280, 360]:
        page.set_viewport_size({"width": width, "height": 800})
        page.goto(base + "/contact")
        expect(page.get_by_text("Browser Test Office", exact=True)).to_be_visible()
        page.reload()
        expect(page.get_by_text("Browser Test Office", exact=True)).to_be_visible()
        page.get_by_role("textbox", name="Search by name, location, service or number...").fill("Browser Test Office")
        expect(page.get_by_text("Browser Test Office", exact=True)).to_be_visible()
        width_ok(page)
        page.get_by_role("textbox", name="Search by name, location, service or number...").fill("Existing 0")
        expect(page.get_by_text("Existing 0", exact=True)).to_be_visible()
        page.goto(base + "/associate-resources")
        expect(page.get_by_text("example.org", exact=True)).to_be_visible()
        page.reload()
        expect(page.get_by_text("example.org", exact=True)).to_be_visible()
        assert page.evaluate("""() => {
          const link = [...document.querySelectorAll('a')].find(a => a.textContent.trim() === 'example.org' ||
            [...a.querySelectorAll('span')].some(s => s.textContent.trim() === 'example.org'));
          const video = document.querySelector('button[aria-label="Play video"]');
          const image = document.querySelector('button[aria-label="View image"]');
          return !!(link && video && image && (link.compareDocumentPosition(video) & Node.DOCUMENT_POSITION_FOLLOWING)
            && (video.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING));
        }""")
        expect(button(page, "View image")).to_have_count(1)
        button(page, "View image").click()
        expect(page.get_by_alt_text("Media preview")).to_be_visible()
        button(page, "Close preview").click()
        expect(button(page, "Play video")).to_have_count(1)
        button(page, "Play video").click()
        expect(page.locator("video[controls]")).to_be_visible()
        page.wait_for_function("document.querySelector('video[controls]')?.readyState >= 1")
        width_ok(page)
        button(page, "Close preview").click()

    # Submission forms close after success and no listing cards are rendered.
    page.goto(base + "/associate/providers")
    expect(button(page, "Add Provider")).to_be_visible()
    expect(page.locator("article")).to_have_count(0)
    page.goto(base + "/associate/resources")
    expect(button(page, "Add Resource")).to_be_visible()
    expect(page.locator("article")).to_have_count(0)
    expect(page.locator("form")).to_have_count(0)
    expect(page.get_by_text("Legacy", exact=True)).to_have_count(0)
    assert any(r.get("title") == "Legacy" for r in public_resources)
    # Existing admin management remains available.
    admin = context(1280)
    admin_page = admin.new_page()
    login(admin_page, "admin", "owner@example.invalid", config["adminPassword"])
    admin_page.goto(base + "/admin/franchise-partners")
    admin_page.get_by_placeholder("Search providers…").fill("Browser Test Office")
    expect(admin_page.get_by_text("Browser Test Office", exact=True)).to_be_visible()
    button(admin_page, "Edit").click()
    expect(admin_page.get_by_role("dialog", name="Provider details")).to_be_visible()
    button(admin_page, "Cancel").click()
    admin.close()
    viewer.close()
    owner.close()
    browser.close()
    print("Browser checks passed at 1280px and 360px.")
