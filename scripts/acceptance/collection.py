"""Run the offline hero collection against a clean, temporary Chromium profile."""
import argparse
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--quick', action='store_true', help='check collection and previews only')
args = parser.parse_args()
base = Path(__file__).resolve().parents[2]
out = base / '_reports/collection'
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
        page.evaluate("""()=>{
          localStorage.setItem('wordarena.settings.v1',JSON.stringify({
            lastListId:'builtin-animals', names:{p1:'小云',p2:'小光'},config:{timePerQuestion:0,maxHp:3000}
          }));
          localStorage.setItem('wordarena.mastery.v1',JSON.stringify({v:1,players:{'老玩家':{items:{},days:[],updatedAt:1}},sessions:[],calib:[]}));
        }""")
        page.reload(wait_until='networkidle')
        page.wait_for_selector('.sc-home-solo')
        shot('home')
        tap('收藏室')
        shot('room')
        def check_layout():
            issues = page.locator('.cl-room').evaluate("""room=>Array.from(room.querySelectorAll('button,.cl-head,.cl-pane,.cl-body,.cl-stand'))
                .filter(el=>el.scrollWidth>el.clientWidth+4 || el.scrollHeight>el.clientHeight+4 ||
                  (el.matches('button') && (el.offsetWidth<90 || el.offsetHeight<90 || parseFloat(getComputedStyle(el).fontSize)<36)))
                .map(el=>[el.className,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight])""")
            assert not issues, issues
        check_layout()
        tap('更多玩家')
        shot('players')
        tap('老玩家')
        tap('小云')
        for i in range(7):
            page.locator('.cl-reward').nth(i).tap()
            assert page.locator('.cl-caption').text_content().startswith('预览')
            if i==6:
                shot('royal')
            check_layout()
        tap('结束预览')
        tap('下一组英雄')
        check_layout()
        tap('上一组英雄')
        tap('返回')
        assert stored('collection') is None
        assert stored('mastery')['players']['老玩家']['updatedAt']==1
        if not args.quick:
            tap('开始对战')
            page.locator('.sc-fight-btn').tap()
            page.wait_for_selector('.bt-panel-p1 .bt-option:enabled')
            answer('p2')
            for i in range(32):
                page.wait_for_selector('.bt-panel-p1 .bt-option:enabled, .bt-winner, .cl-result')
                if page.locator('.bt-winner, .cl-result').count():
                    break
                answer('p1')
            page.wait_for_selector('.cl-result')
            shot('result')
            rows = stored('collection')
            assert rows[0]['heroes']['blaze']['xp'] >= 5 and rows[1]['heroes']['frost']['xp'] == 1, rows
            players = stored('mastery')['players']
            assert len(players['小云']['stamps']) == 1
            assert len(players['小光']['daily']['keys']) == 1 and not players['小光'].get('stamps')
            tap('P1 收藏室')
            page.locator('.cl-tabs button').nth(1).tap()
            page.locator('.cl-cup').first.tap()
            shot('cups')
            check_layout()
            page.locator('.cl-tabs button').last.tap()
            tap('零失误大师')
            shot('badges')
            check_layout()
            assert '双人对战' in page.locator('.cl-cup-info').text_content()
            tap('返回')
            assert stored('collection')==rows
            page.evaluate("""()=>{
              const k='wordarena.settings.v1', data=JSON.parse(localStorage.getItem(k));
              data.names={p1:'小光',p2:'小云'};data.chars={p1:'frost',p2:'blaze'};
              localStorage.setItem(k,JSON.stringify(data));
              const c='wordarena.collection.v1', rows=JSON.parse(localStorage.getItem(c));
              rows[0].heroes.blaze.xp=95;localStorage.setItem(c,JSON.stringify(rows));
            }""")
            page.reload(wait_until='networkidle')
            tap('每日修炼')
            assert page.locator('.dy-person').text_content() == '小光'
            assert '答对 1 / 3' in page.locator('.dy-score').text_content()
            tap('换玩家')
            tap('小云')
            assert '累计 1 枚' in page.locator('.dy-score').text_content()
            tap('回大厅')
            tap('收藏室')
            assert page.locator('.cl-xp span').first.text_content()=='熟练度 1'
            tap('小云')
            assert page.locator('.cl-xp span').first.text_content()=='熟练度 95'
            tap('换回原貌')
            assert stored('collection')[0]['heroes']['blaze']['original']
            tap('穿上外观')
            tap('返回')
            tap('开始对战')
            page.locator('.sc-fight-btn').tap()
            page.wait_for_selector('.bt-panel-p1 .bt-option:enabled')
            assert page.locator('.bt-p2.look-royal').count()==1
            assert not page.locator('.bt-p1.look-royal').count()
            answer('p2')
            shot('battle')
            page.keyboard.press('Escape')
            tap('返回主页')
            assert stored('collection')[0]['heroes']['blaze']['xp']==95
        assert not errors, errors
        print('Collection checks passed')
    except Exception:
        shot('failure')
        print(errors)
        raise
    finally:
        browser.close()
