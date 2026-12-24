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
    button(page, "Add provider").click()
    for name, value in {"name": "Browser Test Office", "location": "Browser Town",
                        "services": "Browser Design", "contact": "5551239999"}.items():
        page.locator("[name=" + name + "]").fill(value)
    width_ok(page)
    provider = submit(page, "/submissions/providers", lambda: button(page, "Save provider").click())
    expect(page.get_by_text("Browser Test Office", exact=True)).to_be_visible()

    page.goto(base + "/associate/resources")
    created = []
    for kind in ["image", "video", "link"]:
        button(page, "Add resource").click()
        page.get_by_label("Resource type").select_option(kind)
        if kind == "link":
            page.get_by_label("External HTTPS URL").fill("https://example.org/browser-test")
        else:
            page.locator("input[type=file]").set_input_files({
                "name": "test.png" if kind == "image" else "test.webm",
                "mimeType": "image/png" if kind == "image" else "video/webm",
                "buffer": png if kind == "image" else webm})
        created.append(submit(page, "/submissions/resources", lambda: button(page, "Publish resource").click()))
        expect(button(page, "Add resource")).to_be_visible()
    public_resources = owner.request.get(base + "/api/resources").json()
    assert {r["_id"] for r in created} <= {r["_id"] for r in public_resources}
    public_providers = owner.request.get(base + "/api/franchise-partners").json()
    assert provider["_id"] in {r["_id"] for r in public_providers}

    viewer = context(360)
    other = viewer.new_page()
    other.set_default_timeout(12000)
    login(other, "associate", "cara", config["password"])
    other.goto(base + "/associate/providers")
    expect(other.get_by_text("Browser Test Office", exact=True)).to_be_visible()
    expect(button(other, "Edit")).to_have_count(0)
    expect(button(other, "Delete")).to_have_count(0)
    width_ok(other)
    other.goto(base + "/associate/resources")
    expect(other.get_by_text("example.org", exact=True)).to_be_visible()
    expect(other.locator("article img[alt=Poster]")).to_have_count(1)
    expect(other.locator("video[controls]")).to_have_count(1)
    expect(button(other, "Edit")).to_have_count(0)
    expect(button(other, "Delete")).to_have_count(0)
    width_ok(other)
    # Exercise public pages at both desktop and mobile widths.
    for width in [1280, 360]:
        page.set_viewport_size({"width": width, "height": 800})
        page.goto(base + "/contact")
        page.get_by_role("textbox", name="Search by name, location, service or number...").fill("Browser Test Office")
        expect(page.get_by_text("Browser Test Office", exact=True)).to_be_visible()
        width_ok(page)
        page.goto(base + "/associate-resources")
        expect(page.get_by_text("example.org", exact=True)).to_be_visible()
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

    # Owners can edit and delete their own records without a review.
    page.goto(base + "/associate/providers")
    button(page, "My providers").click()
    card = page.locator("article").filter(has_text="Browser Test Office")
    card.get_by_role("button", name="Edit").click()
    page.locator("[name=location]").fill("Updated Browser Town")
    button(page, "Save provider").click()
    expect(page.get_by_text("Updated Browser Town", exact=False)).to_be_visible()
    page.once("dialog", lambda dialog: dialog.accept())
    card.get_by_role("button", name="Delete").click()
    expect(page.get_by_text("Browser Test Office", exact=True)).to_have_count(0)
    page.goto(base + "/associate/resources")
    button(page, "My resources").click()
    link = page.locator("article").filter(has_text="example.org")
    link.get_by_role("button", name="Edit").click()
    page.get_by_label("External HTTPS URL").fill("https://example.org/browser-updated")
    button(page, "Save and publish").click()
    expect(button(page, "Add resource")).to_be_visible()
    for selector in ["article:has(img[alt=Poster])", "article:has(video)", "article:has(a[href*='browser-updated'])"]:
        row = page.locator(selector).first
        expect(row).to_be_visible()
        page.once("dialog", lambda dialog: dialog.accept())
        row.get_by_role("button", name="Delete").click()
        expect(row).to_have_count(0)
    viewer.close()
    owner.close()
    browser.close()
    print("Browser checks passed at 1280px and 360px.")
