"""Playwright smoke test. Run only against an isolated, disposable local database."""
import os
import uuid
from playwright.sync_api import sync_playwright, expect

assert os.environ["LOCAL_DISPOSABLE"] == "yes"
assert os.environ["DATABASE_URL"] == "postgresql://tester@127.0.0.1:55432/postgres"
base = "http://127.0.0.1:3216"
csv = "Mã môn,Mã lớp,Tên môn,TC,GK,Học kỳ\n"
for code, credits, grade in zip(
    ["CS005","IT001.R11.CTTA.2","IT001.R11.CTTA","SS003","SS006","MA003","MA006","IEL04","IEL05"],
    [1,1,3,2,2,3,4,6,6], ["0","","","","6.5","10","10","",""], strict=True):
    csv += f"{code.split('.')[0]},{code},Môn {code},{credits},{grade},1/2026-2027\n"

with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
    page = browser.new_page(viewport={"width":1440,"height":1000})
    page.set_default_timeout(8000)
    page.on("pageerror",lambda e: print("UI error",e))
    page.on("dialog",lambda d:d.accept())
    user = {"username":"qa"+uuid.uuid4().hex[:8],"password":uuid.uuid4().hex,"daoHieu":"Học viên"}
    response=page.request.post(base+"/api/auth/register",data=user)
    assert response.ok, response.status
    page.goto(base,wait_until="domcontentloaded")
    loc = page.locator
    loc("#nav-tab-academy").click()
    expect(loc("#kpi-official-gpa4")).to_have_text("—")
    for run in range(2):
        loc("#academy-hall-section input[type=file]").first.set_input_files({"name":"demo.csv","mimeType":"text/csv","buffer":csv.encode()})
        loc("#btn-academy-analyze-batch").click()
        confirm = loc("#btn-academy-confirm-import")
        expect(confirm).to_be_enabled()
        if run:
            confirm.press("Enter")
        else:
            confirm.click()
        expect(confirm).to_have_count(0)
        expect(loc("#academy-excel-table tbody tr")).to_have_count(9)
        for code, value in [("MA003","10"),("MA006","10"),("SS006","6.5"),("CS005","0")]:
            expect(loc('[aria-label="GK '+code+'"]')).to_have_value(value)
        expect(loc("#credit-total")).to_have_text("28 TC")
    print("PASS browser import and reimport")
    for code in ["IEL04","IEL05"]:
        selector = loc('[data-exemption-select="'+code+'"]')
        selector.select_option("exempt_m")
        selector.locator("..").locator("summary").click()
        loc('[aria-label="TC công nhận '+code+'"]').fill("6")
        loc('[aria-label="Minh chứng '+code+'"]').fill("Giả lập")
        loc('[aria-label="Đã xác nhận '+code+'"]').check()
    expect(loc("#credit-gpa-eligible")).to_have_text("16 TC")
    expect(loc("#credit-official-acc")).to_have_text("12 TC")
    loc("#input-gpa-target").fill("3.8")
    expect(loc("#academy-autosave-status")).to_contain_text("Đã lưu")
    page.reload(wait_until="domcontentloaded")
    loc("#nav-tab-academy").click()
    expect(loc("#input-gpa-target")).to_have_value("3.8")
    expect(loc("#credit-official-acc")).to_have_text("12 TC")
    print("PASS browser recognition and reload")
    loc("#tab-academy-optimizer").click()
    loc('[id^="btn-apply-plan-"]:enabled').first.click()
    loc("#tab-academy-grades").click()
    expect(loc('[aria-label="GK MA003"]')).to_have_value("10")
    expect(loc("#btn-academy-undo")).to_be_visible()
    loc("#btn-academy-undo").click()
    print("PASS browser strategy apply and undo")
    loc("#tab-academy-planner").click()
    loc("label").filter(has_text="Xác nhận giờ rảnh").locator("input").check()
    loc("#btn-planner-optimize").click()
    expect(loc("#planner-preview-box")).to_be_visible()
    loc("#btn-planner-apply-preview").click()
    expect(page.get_by_text("Hoàn tác lịch",exact=True)).to_be_visible()
    print("PASS browser study plan")
    loc("#tab-academy-advisor").click()
    loc("#advisor-input-main").fill("Mục tiêu GPA của tôi có khả thi không?")
    with page.expect_response("**/api/ai-advisor/chat") as exchange:
        loc("#btn-advisor-send").click()
    answer = exchange.value.json()
    assert answer["usedAi"] is False and answer["fallbackReason"]=="MISSING_API_KEY"
    assert "3.80" in answer["reply"]
    print("PASS browser local advisor, no external service")
    browser.close()
