"""Run after python3 build.py. Requires Playwright for Python and Chromium."""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]


def test_walkthrough(browser, url, lang, width, height):
    page = browser.new_page(viewport={'width': width, 'height': height},
                            has_touch=width < 500,
                            reduced_motion='reduce' if width != 1366 else 'no-preference')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('requestfailed', lambda r: errors.append(r.url))
    page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
    if lang == 'es':
        page.set_content((ROOT / 'The-Other-Wire.html').read_text(encoding='utf-8'))
    else:
        page.goto(url)
    page.set_default_timeout(6000)
    page.select_option('#lang', lang)
    page.evaluate('document.fonts.ready')
    assert page.evaluate('Array.from(document.images).every(i=>i.complete && i.naturalWidth)')

    def click(selector):
        item = page.locator(selector)
        if width < 500:
            item.tap()
        else:
            item.click()
        page.wait_for_function('!document.querySelector(".busy")')
        assert 'undefined' not in page.locator('body').inner_text(), selector
        assert page.evaluate('innerWidth >= document.documentElement.scrollWidth')
        assert not errors, errors

    click('.bottom')
    assert page.is_hidden('#notes')
    page.select_option('#lang', 'es' if lang == 'pl' else 'pl')
    assert page.is_hidden('#lower')
    page.select_option('#lang', lang)
    click('.bottom')
    click('.top')
    assert page.is_visible('#notes')
    click('#nextPage')
    click('[data-answer=less]')
    page.locator('#voltage').focus()
    page.keyboard.press('ArrowRight')
    assert page.inner_text('.before') == page.inner_text('.after')
    click('#cut')
    assert page.is_hidden('#lower')
    click('#nextPage')
    assert page.locator('.s1').is_disabled()
    click('.s4')
    click('.branch:first-child .lamp')
    assert page.locator('.on-path').count() == 2
    click('#advance')
    for sequence in ([2,4,5], [4,5,1,3]):
        for i in sequence:
            click('.s' + str(i))
        click('#advance')
    click('.s5')
    click('#test')
    click('#advance')
    click('#test')
    assert not page.is_visible('#advance')
    for i in [4,5,2]:
        click('.s' + str(i))
    click('#test')
    click('#advance')
    for switch in [4,5,1,3,4]:
        if page.is_visible('#advance'):
            break
        click('.s' + str(switch))
    click('#advance')
    assert page.is_hidden('#oneTry')
    click('[data-pick=no]' if lang != 'pl' else '[data-pick=yes]')
    assert page.locator('.contact-rig.off').count() == 0
    for sample in ['gap', 'paper', 'foil', 'touch']:
        click('[data-material=' + sample + ']')
        assert bool(page.locator('.contact-rig.off').count()) == (sample in ['gap','paper'])
    assert page.is_visible('#oneConclusion')
    click('#nextPage')
    assert page.input_value('#code') == '01027'
    click('#preview')
    click('.s4')
    click('.s5')
    assert page.is_visible('#report.success')
    click('#edit')
    click('#locks button:nth-child(4)')
    click('#locks button:nth-child(5)')
    assert page.locator('#preview').is_disabled()
    page.fill('#code','xxxxx')
    click('#load')
    assert page.inner_text('#message')
    page.fill('#code','01027')
    click('#load')
    click('#hint')
    assert page.inner_text('#report')
    click('.page')
    click('#contents button:nth-child(1)')
    assert page.is_visible('#notes')
    click('#restart')
    assert not page.is_visible('#notes')
    print(lang, width, height, 'passed', flush=True)
    page.close()


def test_keyboard(browser, url):
    page = browser.new_page(viewport={'width':1280,'height':720})
    page.goto(url)
    def press(selector, key='Enter'):
        for _ in range(25):
            if page.evaluate('s=>document.activeElement.matches(s)', selector):
                break
            page.keyboard.press('Tab')
        else:
            raise AssertionError('Cannot reach ' + selector)
        page.keyboard.press(key)
        page.wait_for_function('!document.querySelector(".busy")')
    press('.bottom')
    press('.bottom','Space')
    assert page.evaluate('document.activeElement.matches(".top")')
    press('.top')
    press('#nextPage')
    press('[data-answer=same]')
    assert page.evaluate('document.activeElement.matches("#voltage")')
    page.keyboard.press('ArrowRight')
    assert page.inner_text('.reading.before') == '0.4 A'
    press('#cut')
    press('#nextPage')
    press('.s4','Space')
    press('#advance')
    press('#nextPage')
    press('[data-pick=yes]')
    press('[data-material=paper]')
    press('[data-material=foil]')
    press('#nextPage')
    press('#preview')
    press('.s4')
    press('.s5')
    assert page.is_visible('#report.success')
    press('.page')
    page.keyboard.press('Escape')
    assert page.is_hidden('#contents')
    print('Keyboard path passed', flush=True)
    page.close()


def test_reader_form(browser):
    page = browser.new_page()
    page.set_content((ROOT / 'Proby-z-czytelnikami.html').read_text(encoding='utf-8'))
    page.set_default_timeout(6000)
    page.click('#begin')
    frame = page.frame_locator('iframe')
    frame.locator('.bottom').click()
    frame.locator('.experiment.off').wait_for()
    page.click('#pause')
    page.click('#pause')
    page.click('#end')
    page.fill('#answer', 'Automated form test')
    page.select_option('#grade',index=3)
    page.click('form button')
    with page.expect_download() as info:
        page.click('#save')
    result = json.loads(info.value.path().read_text(encoding='utf-8'))
    assert len(result) == 1 and result[0]['answer'] == 'Automated form test'
    page.close()
    print('Reader form passed. No participant data collected.')


if __name__ == '__main__':
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        with ZipFile(ROOT / 'The-Other-Wire-site.zip') as site:
            site.extractall(tmp)
        http = ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=tmp))
        Thread(target=http.serve_forever,daemon=True).start()
        url = f'http://127.0.0.1:{http.server_port}/'
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for config in [('pl',390,844), ('es',320,640), ('en',1366,768), ('pl',844,390)]:
            test_walkthrough(browser, url, *config)
        test_keyboard(browser,url)
        test_reader_form(browser)
        browser.close()
        http.shutdown()
