"""Check the in-game guide against a temporary offline browser profile."""
import argparse
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.parse_args()
base = Path(__file__).resolve().parents[1]
out = base / '_reports/guide'
out.mkdir(exist_ok=True, parents=True)
words = dict(cat='猫', dog='狗', fish='鱼', bird='鸟')

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path=os.getenv('CHROMIUM_PATH'))
    page = browser.new_page(viewport={'width':1280,'height':720}, has_touch=True, offline=True)
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def shot(label):
        page.wait_for_timeout(310)
        page.screenshot(path=out/(label+'.jpg'), quality=88)

    def tap(label):
        scope = page.locator('.gd-mask') if page.locator('.gd-mask').count() else page
        scope.get_by_role('button', name=label, exact=True).tap()

    def open_guide():
        page.wait_for_timeout(280)  # onTap ignores taps on the same button for 250ms
        page.locator('.gd-open:visible').last.tap()
        page.wait_for_selector('.gd-mask')

    def layout():
        issues = page.locator('.gd-panel').evaluate("""panel => {
          const bad = [];
          for (const el of [panel,...panel.querySelectorAll('button,.gd-box,.gd-menu,.gd-step,.gd-main,.gd-foot')]) {
            if (el.scrollWidth > el.clientWidth+3 || el.scrollHeight > el.clientHeight+3)
              bad.push([el.className,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]);
            if (el.matches('button') && (el.offsetWidth<90 || el.offsetHeight<90 ||
                parseFloat(getComputedStyle(el).fontSize)<36)) bad.push(el.textContent);
          }
          const detail = panel.querySelector('.gd-detail');
          if (detail && detail.getBoundingClientRect().bottom > panel.querySelector('.gd-cycle').getBoundingClientRect().top)
            bad.push(detail.textContent);
          return bad;
        }""")
        assert not issues, issues

    def exercise(count):
        for i in range(count):
            word = page.locator('.gd-word').text_content()
            good = words[word]
            if not i:
                tap(next(option for option in words.values() if option != good))
                assert page.locator('.gd-answers .btn-primary').text_content() == good
            tap(good)

    try:
        page.goto((base/'dist/单词擂台.html').as_uri(),wait_until='networkidle')
        page.wait_for_selector('.sc-user-guest')
        page.locator('.sc-user-guest').tap()
        page.wait_for_selector('.sc-home-solo')
        shot('home')
        open_guide()
        shot('practice')
        layout()
        exercise(3)
        tap('大招')
        page.get_by_text('大招成功！').wait_for()
        tap('预览觉醒')
        page.locator('.sp-demo.sp-wings-on img').wait_for()
        layout()
        shot('complete')
        tap('再练一次')
        for n in range(1,11):
            tap('下一篇')
            shot('topic'+str(n+1))
            layout()
            if n == 10:
                tap('船')
                assert page.locator('.gd-answers .btn-primary').text_content() == '桥'
                tap('桥')
                page.get_by_text('星火恢复了！').wait_for()
                layout()
            elif n == 6:
                tap('邮筒')
                tap('再读便条')
                tap('看图')
                tap('●●')
                tap('换上好电池')
                tap('装好灯泡')
                tap('小包 1 格')
                tap('小船 已装 0 格')
                tap('大包 2 格')
                tap('小船 已装 1 格')
                tap('拿回：大包（2 格）')
                tap('大包 2 格')
                tap('小船 已装 1 格')
                tap('试跑')
                page.get_by_text('1＋2＝3 格', exact=False).wait_for()
                layout()
                for count in range(3):
                    tap(f'练习买篮票 · 放 1 枚（已放 {count}）')
                page.get_by_text('拿到一张篮票！').wait_for()
                layout()
                shot('story-practice')
            elif n == 3:
                exercise(2)
                page.get_by_text('合击成功！', exact=True).wait_for()
                tap('✋ 右边')
                tap('✋ 左边')
                page.get_by_text('冰火双龙！', exact=False).wait_for()
                layout()
            else:
                count = int(page.locator('.gd-cycle span').text_content().split('/')[-1].strip())
                for _ in range(count-1):
                    tap('下一个')
                    layout()
        tap('去修炼')
        page.wait_for_selector('.dy-chart')
        open_guide()
        assert '每日修炼' in page.locator('.gd-tab[aria-pressed=true]').text_content()
        tap('我知道了')
        tap('回大厅')
        open_guide()
        tap('下页')
        tap('去收藏室')
        page.wait_for_selector('.cl-room')
        tap('返回')
        assert page.evaluate("""()=>Object.keys(localStorage).every(k=>!k.match(/matches|mastery|last-game|trial|forest/))""")
        page.evaluate("""()=>{ const k='wordarena.guide.v1',v=JSON.parse(localStorage.getItem(k));
            v.coop='old';delete v.teacher;localStorage.setItem(k,JSON.stringify(v)); }""")
        page.reload(wait_until='networkidle')
        page.locator('.gd-badge:visible').wait_for()
        open_guide()
        assert '双人合作' in page.locator('.gd-tab[aria-pressed=true]').text_content()
        tap('关闭指引')
        open_guide()
        assert '教师工具' in page.locator('.gd-tab[aria-pressed=true]').text_content()
        tap('关闭指引')
        assert not page.locator('.gd-badge').is_visible()
        open_guide()
        page.locator('.gd-tab').filter(has_text='教师工具').tap()
        tap('打开工具')
        tap('返回大厅')
        open_guide()
        page.locator('.gd-tab').filter(has_text='云海巨龙').tap()
        tap('挑战巨龙')
        page.wait_for_selector('.sc-dragon:visible')
        tap('返回')
        open_guide()
        page.locator('.gd-tab').filter(has_text='星火远征').tap()
        tap('去远征')
        page.wait_for_selector('.fr-map')
        open_guide()
        assert '萤火小径' in page.locator('.gd-example').text_content()
        tap('我知道了')
        tap('探索故事')
        page.wait_for_selector('.fr-story-cover')
        assert '消失的森林营地' in page.locator('.fr-story-cover').text_content()
        tap('去找营地')
        page.wait_for_selector('.fc-root')
        assert '找到芽的小队' in page.locator('.fc-goal').text_content()
        tap('暂停')
        tap('玩法指引')
        assert '探索故事' in page.locator('.gd-tab[aria-pressed=true]').text_content()
        layout()
        tap('关闭指引')
        tap('回大厅')
        page.wait_for_selector('.sc-home-solo')
        open_guide()
        tap('去开局')
        shot('setup')
        open_guide()
        assert '选题开局' in page.locator('.gd-tab[aria-pressed=true]').text_content()
        tap('关闭指引')
        page.locator('.sc-sec-playmode .chip').nth(1).tap()
        open_guide()
        assert '双人合作' in page.locator('.gd-tab[aria-pressed=true]').text_content()
        tap('我知道了')
        page.locator('.sc-fight-btn').tap()
        page.wait_for_selector('.bt-panel-p1 .bt-option:enabled')
        page.keyboard.press('Escape')
        shot('pause')
        open_guide()
        assert '双人合作' in page.locator('.gd-tab[aria-pressed=true]').text_content()
        exercise(2)
        page.keyboard.press('Escape')
        page.wait_for_selector('.bt-pause-mask')
        assert page.locator('.bt-coop-count strong').text_content() == '0'
        assert not page.locator('.gd-mask').count()
        tap('继续')
        assert not page.locator('.bt-pause-mask').count()
        assert not errors, errors
        print('Guide, practice, chapter updates, setup, map and pause checks passed')
    except Exception:
        shot('failure')
        print(errors)
        raise
    finally:
        browser.close()
