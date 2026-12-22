"""Run the offline teacher flow against a clean, temporary Chromium profile."""
import argparse
import json
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--quick', action='store_true', help='check the lobby and first round only')
args = parser.parse_args()
base = Path(__file__).resolve().parents[2]
out = base / '_reports/teacher'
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
        page.goto((base/'dist/星火学院.html').as_uri(),wait_until='networkidle')
        page.wait_for_selector('.sc-user-guest')
        page.locator('.sc-user-guest').tap()
        page.wait_for_selector('.sc-home-solo')
        assert page.locator('.sc-home-replay').count() == 0
        shot('lobby')
        tap('教师工具')
        shot('tools')
        tap('关闭大厅动效')
        tap('双人合作')
        page.wait_for_selector('.sc-rule-coop:visible')
        page.locator('.sc-sec-playmode .chip').first.tap()
        tap('返回')
        tap('开始对战')
        page.locator('.sc-fight-btn').tap()
        page.wait_for_selector('.bt-panel-p1 .bt-option:enabled')
        page.keyboard.press('Escape')
        tap('返回主页')
        shot('replay')
        assert page.locator('.sc-home.is-still').count()
        tap('上次配置再玩')
        page.wait_for_selector('.bt-panel-p1 .bt-option:enabled')
        page.keyboard.press('Escape')
        tap('返回主页')
        replay = stored('last-game')
        page.evaluate("""()=>{const key='wordarena.last-game.v1';const data=JSON.parse(localStorage.getItem(key));
        data.lastListId='removed';localStorage.setItem(key,JSON.stringify(data))}""")
        page.reload(wait_until='networkidle')
        tap('上次配置再玩')
        page.get_by_text('上次题库已失效，请重新选题').wait_for()
        page.evaluate("data=>localStorage.setItem('wordarena.last-game.v1',JSON.stringify(data))",replay)
        tap('返回')
        tap('教师工具')
        tap('双人试玩')
        shot('trial')
        for i in range(1 if args.quick else 4):
            if i:
                tap('下一局')
            if i == 2:
                page.locator('.tr-p1 .tr-grid button').nth(2).tap()
                page.locator('.tr-p2 .tr-grid button').nth(10).tap()
                shot('pick')
            tap('开始第 '+str(i+1)+' 局')
            page.wait_for_selector('.bt-panel-p1 .bt-option:enabled')
            if i == 0:
                answer('p1')
                page.keyboard.press('Escape')
                tap('返回试玩')
                assert not stored('trial')['rounds']
                tap('开始第 1 局')
                page.wait_for_selector('.bt-panel-p1 .bt-option:enabled')
            if i == 3:
                answer('p1')
                answer('p1')
                answer('p2')
                for _ in range(5):
                    answer('p1')
                    answer('p2')
            else:
                for j in range(18):
                    if page.locator('.bt-winner, .trial').count():
                        break
                    page.wait_for_selector('.bt-panel-p1 .bt-option:enabled, .bt-winner, .trial')
                    if page.locator('.bt-winner, .trial').count():
                        break
                    answer('p1')
                    if j == 2:
                        page.keyboard.press(['w','q','e'][i])
            page.wait_for_selector('.trial')
            assert len(stored('trial')['rounds']) == i + 1
            shot('result'+str(i+1))
            print('round',i+1,'ok',flush=True)
        page.reload(wait_until='networkidle')
        tap('教师工具')
        tap('双人试玩')
        tap('现场观察')
        page.get_by_role('button',name='能说明',exact=True).first.tap()
        shot('observations')
        with page.expect_download() as download:
            tap('导出记录')
        report = json.loads(Path(download.value.path()).read_text())
        assert report['观察'][0]['甲'] == '能说明' and report['观察'][0]['乙'] == '未观察'
        if not args.quick:
            assert report['对局'][1]['玩家'][0]['强化'] == 1
            assert report['对局'][2]['玩家'][0]['编号'] == '乙'
            assert report['对局'][2]['玩家'][0]['守护'] == 1
            assert report['对局'][3]['玩家'][0]['支援'] == 1
        assert not stored('matches') and not stored('mastery')
        assert stored('last-game') == replay
        assert not errors, errors
        print('offline checks passed')
    except Exception:
        shot('failure')
        print(errors)
        raise
    finally:
        browser.close()
