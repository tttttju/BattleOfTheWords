"""Run the offline forest campaign against a clean, temporary Chromium profile."""
import argparse
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--quick', action='store_true', help='check the first stage only')
args = parser.parse_args()
base = Path(__file__).resolve().parents[1]
out = base / '_reports/forest'
out.mkdir(exist_ok=True, parents=True)
animals = (base/'src/data/samples.ts').read_text().split("list('builtin-animals'")[1].split(']),')[0]
words = dict(re.findall(r"\['([^']+)', '([^']+)'\]", animals))

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path=os.getenv('CHROMIUM_PATH'))
    page = browser.new_page(viewport={'width':1280,'height':720}, has_touch=True, offline=True)
    page.set_default_timeout(12000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    def shot(label):
        page.wait_for_timeout(460)
        page.screenshot(path=out/(label+'.jpg'), quality=90)
    def tap(label):
        page.get_by_role('button', name=label, exact=True).tap()
    def stored(key):
        return page.evaluate('(k)=>JSON.parse(localStorage.getItem("wordarena."+k+".v1"))', key)
    def answer(side):
        panel = page.locator('.bt-panel-'+side)
        panel.locator('.bt-option:enabled').first.wait_for()
        q = panel.locator('.bt-prompt').text_content()
        opts = panel.locator('.bt-option-copy').all_text_contents()
        page.keyboard.press(('asdf' if side == 'p1' else 'jkl;')[opts.index(words[q])])
    try:
        page.goto((base/'dist/单词擂台.html').as_uri(),wait_until='networkidle')
        page.wait_for_selector('.sc-user-guest')
        page.locator('.sc-user-guest').tap()
        page.wait_for_selector('.sc-home-solo')
        page.evaluate("""()=>localStorage.setItem('wordarena.settings.v1',JSON.stringify({lastListId:'builtin-animals'}))""")
        page.reload(wait_until='networkidle')
        page.wait_for_selector('.sc-home-solo')
        questions = [dict(id='sum'+str(n), prompt=f'{n} + 1', answer=str(n+1),
                          distractors=['11','12','13'], difficulty='basic') for n in range(1,9)]
        words.update({item['prompt']: item['answer'] for item in questions})
        page.evaluate("data=>localStorage.setItem('wordarena.choicepacks.v1', JSON.stringify([data]))",
                      dict(id='local-sums', subject='math', grade='小学', name='加一闯关', questions=questions))
        shot('home')
        tap('星火远征')
        shot('map')
        assert page.locator('.fr-node:disabled').count() == 11
        tap('选题出发')
        shot('setup')
        tap('返回')
        tap('选题出发')
        routes = ['1212','121212','121212121','121212','1121212121212']
        routes.extend('12' * (goal // 3) + '1' * (goal % 3) for goal in range(12, 25, 2))
        for i, sequence in enumerate(routes):
            if i:
                tap('下一关')
            if i == 1:
                tap('数学')
                tap('专项与自建')
                tap('加一闯关')
                shot('custom')
            if i == 2:
                tap('英语')
            page.locator('.sc-fight-btn').tap()
            page.wait_for_selector('.bt-panel-p1 .bt-option:enabled')
            if i == 0:
                page.keyboard.press('Escape')
                tap('返回地图')
                assert not stored('forest')
                tap('选题出发')
                page.locator('.sc-fight-btn').tap()
                page.wait_for_selector('.bt-panel-p1 .bt-option:enabled')
            if i == 1:
                assert ' + 1' in page.locator('.bt-panel-p1 .bt-prompt').text_content()
            shot('battle'+str(i+1))
            for j,side in enumerate(sequence):
                answer('p'+side)
                if i == 2 and j == 6:
                    page.locator('.bt-super-p1:enabled').tap()
            page.wait_for_selector('.fr-result')
            shot('result'+str(i+1))
            assert stored('forest')[i] == [True]*3, stored('forest')
            assert page.locator('.cl-result').count() == 2
            rows = stored('collection')
            assert [r['key'] for r in rows] == ['p1','p2']
            assert all('team' in row['trophies'] for row in rows)
            if i == 4:
                assert all('dragon' in row['trophies'] for row in rows)
            print('stage', i+1, 'ok', flush=True)
            if args.quick:
                break
        tap('返回地图')
        page.reload(wait_until='networkidle')
        tap('星火远征')
        assert page.locator('.fr-node:disabled').count() == (10 if args.quick else 0)
        shot('progress')
        if not args.quick:
            tap('上一页')
            tap('上一页')
        page.locator('.fr-node').first.tap()
        tap('再闯一次')
        tap('返回')
        assert page.locator('.fr-node').first.get_attribute('aria-pressed') == 'true'
        assert not stored('last-game')
        assert not errors, errors
        print('offline checks passed')
    except Exception:
        shot('failure')
        print(errors)
        raise
    finally:
        browser.close()
