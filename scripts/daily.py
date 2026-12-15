"""Check C04 in a temporary, offline touch browser."""
import argparse
import os
from datetime import datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

argparse.ArgumentParser(description=__doc__).parse_args()
base = Path(__file__).resolve().parents[1]
out = base / '_reports/daily'
out.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path=os.getenv('CHROMIUM_PATH'))
    page = browser.new_page(viewport={'width':1280,'height':720}, has_touch=True, offline=True)
    page.set_default_timeout(5500)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def tap(label):
        page.get_by_role('button', name=label, exact=True).tap()

    def archive():
        return page.evaluate("JSON.parse(localStorage['wordarena.mastery.v1']).players['小禾']")

    def check(label):
        page.wait_for_timeout(310)
        page.screenshot(path=out/(label+'.jpg'),quality=90)
        issues = page.locator('.dy-body').evaluate("""el => {
          const bad = [];
          for (const e of el.querySelectorAll('button,.dy-card,.dy-prompt,.dy-tip,.dy-field,.dy-info')) {
            if (e.scrollHeight > e.clientHeight+3 || e.scrollWidth > e.clientWidth+3) bad.push([e.className,e.scrollHeight,e.clientHeight]);
            if (e.matches('button') && (e.offsetWidth<90 || e.offsetHeight<90 ||
                parseFloat(getComputedStyle(e).fontSize)<36)) bad.push(e.textContent);
          }
          return bad;
        }""")
        assert not issues, issues

    try:
        page.goto((base/'dist/单词擂台.html').as_uri(), wait_until='networkidle')
        page.wait_for_selector('.sc-user-guest')
        page.locator('.sc-user-guest').tap()
        page.wait_for_selector('.sc-home-solo')
        tap('每日修炼')
        check('first')
        tap('换玩家')
        page.locator('.sc-name-input').fill('小禾')
        tap('确定')
        tap('开始修炼')
        check('question')
        assert page.locator('.dy-prompt').text_content() == 'cat'
        page.locator('.dy-option').filter(has_not_text='猫').first.tap()
        check('miss')
        assert archive()['items']['w:cat']['b'] == 0
        tap('回星图')
        check('dim')
        tap('练这题')
        tap('猫')
        tap('下一题')
        tap('狗')
        tap('下一题')
        tap('鸟')
        check('award')
        tap('看知识星座')
        check('earned')
        assert len(archive()['stamps']) == 1 and archive()['items']['w:cat']['b'] == 1
        assert not page.evaluate("JSON.parse(localStorage['wordarena.mastery.v1']).sessions")
        page.reload(wait_until='networkidle')
        tap('每日修炼')
        assert page.locator('.dy-person').text_content() == '小禾'
        assert '累计 1 枚' in page.locator('.dy-score').text_content()
        midnight = archive()['items']['w:cat']['d']
        page.clock.set_fixed_time(datetime.fromtimestamp(midnight / 1000).astimezone())
        page.get_by_text('优先复习 · 3 道到期').wait_for()
        assert '答对 0 / 3' in page.locator('.dy-score').text_content()
        tap('开始复习')
        tap('猫')
        tap('回星图')
        assert archive()['items']['w:cat']['b'] == 2
        assert len(archive()['stamps']) == 1
        check('midnight')
        tap('换玩家')
        tap('共用档案')
        assert not page.locator('.dy-star').count()
        page.evaluate("""() => {
          const k='wordarena.mastery.v1',store=JSON.parse(localStorage[k]),p=store.players['小禾'];
          const t=new Date();t.setHours(0,0,0,0);
          const d=t.getTime(),l=d-60000;
          p.items['w:bird'].d=d+86400000; p.items['w:dog'].d=d+86400000;
          delete p.daily; p.stamps=['2025-10-01'];
          ['sun','air','paper','fire','bridge','tea'].forEach((en,i)=>{
            p.items['w:'+en]={en,zh:['太阳','空气','纸','火','桥','茶'][i],b:i<2?5:4,r:6,w:0,d:i<2?d+86400000:d,l};
          });
          p.items['c:q1']={b:0,d,l,w:1,r:0,e:{id:'q1',prompt:'三角形有几条边？',answer:'三条',
            distractors:['四条','五条','两条'],difficulty:'basic',explanation:'三角形由三条边围成。'}};
          localStorage[k]=JSON.stringify(store);
          const settings={names:{p1:'小禾',p2:'阿星'},chars:{p1:'blaze',p2:'frost'},lastListId:'builtin-animals',
            subject:'english',config:{maxHp:5000,timePerQuestion:10,mode:'mixed'}};
          localStorage['wordarena.settings.v1']=JSON.stringify(settings);
          localStorage['wordarena.last-game.v1']=JSON.stringify(settings);
        }""")
        page.reload(wait_until='networkidle')
        page.wait_for_timeout(500)
        page.screenshot(path=out/'home.jpg',quality=90)
        tap('每日修炼')
        check('constellation')
        tap('下页')
        check('second')
        tap('开始复习')
        tap('两条')
        tap('再试一次')
        tap('三条')
        check('recovered')
        tap('回星图')
        tap('bridge · 修炼中')
        tap('练这题')
        tap('桥')
        tap('回星图')
        assert page.locator('.dy-star.lit').count() == 1
        assert archive()['items']['w:bridge']['b'] == 5
        assert len(archive()['stamps']) == 1
        page.evaluate("""() => {
          const t=new Date(),date=[t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-');
          localStorage['wordarena.playtime.v1']=JSON.stringify({date,dailyLimitMin:10,usedMs:600000});
        }""")
        tap('开始复习')
        page.wait_for_selector('.sc-pt-mask')
        tap('好的，去休息')
        assert not page.locator('.dy-quiz').count()
        assert not errors, errors
        print('Daily correction, award, reload, separate profiles, old archives, pagination and rest lock passed')
    except Exception:
        page.screenshot(path=out/'failure.jpg',quality=90)
        print(errors)
        raise
    finally:
        browser.close()
