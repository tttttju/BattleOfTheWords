// 先构建五种预设。每个版本启动独立 Chromium，唯一迁移渠道是家长中心导出的 JSON。
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { EDITION_FLAGS } from '../../config/editions.mjs';
import { findChromium, withBrowser, waitFor, tapSelector, tapButtonByText, solveArithmetic, startStaticServer } from './e2e.mjs';

const chrome = findChromium();
const guest = process.argv.includes('--guest');
const camp = 'wordarena.forestcamp.v2.' + (guest ? '_guest' : '小雨');
const forest = 'wordarena.forest.v1';
const stars = JSON.stringify({ stars: [3, 2, 1] });
const hosted = await startStaticServer(resolve('dist-social'));

async function testEdition(id, incoming) {
  const flags = EDITION_FLAGS[id];
  const url = id === 'social' ? hosted.url : pathToFileURL(resolve(id === 'full' ? 'dist' : 'dist-' + id, 'index.html')).href;
  return withBrowser(chrome, async (cdp, errors) => {
    const tap = selector => tapSelector(cdp, selector);
    const click = name => tapButtonByText(cdp, name);
    const wait = selector => waitFor(cdp, 'Boolean(document.querySelector(' + JSON.stringify(selector) + '))');
    const read = key => cdp.eval('localStorage.getItem(' + JSON.stringify(key) + ')');
    async function parent() {
      await tap('.sc-parent-entry');
      const question = await waitFor(cdp, "document.querySelector('.sc-pt-gate-q')?.textContent");
      await click(String(solveArithmetic(question)));
      await wait('.sc-parent');
    }
    async function home() {
      await cdp.eval('window.beforeReload = true');
      await cdp.send('Page.reload', { ignoreCache: false });
      await waitFor(cdp, '!window.beforeReload');
      await wait('.sc-home-solo');
    }
    async function check(selector, expected) {
      assert.equal(await cdp.eval('Boolean(document.querySelector(' + JSON.stringify(selector) + ')?.offsetWidth)'), expected, id + ' ' + selector);
    }
    if (id !== 'social') await cdp.send('Network.emulateNetworkConditions', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    });
    await cdp.send('Page.navigate', { url });
    await wait('.sc-user-guest');
    if (!incoming && !guest) {
      await cdp.eval(`(() => {
        const input = document.querySelector('.sc-user-input');
        input.value = '小雨';
        input.dispatchEvent(new Event('input'));
      })()`);
      await tap('.sc-user-confirm');
    } else {
      await tap('.sc-user-guest');
    }
    await wait('.sc-home-solo');
    if (incoming) {
      assert.equal(await read(camp), null);
      await parent();
      await click('从文件导入');
      await wait('.sc-parent-textarea');
      await cdp.eval("document.querySelector('.sc-parent-textarea').value = " + JSON.stringify(incoming));
      await click('检查并导入');
      await wait('.sc-parent-confirm:not([hidden])');
      await click('确认覆盖并刷新');
      await wait('.sc-home-solo');
      for (const key of [camp, forest, 'wordarena.user.v1']) {
        assert.equal(await read(key), JSON.parse(incoming).keys[key], id + ' 导入 ' + key);
      }
    } else {
      await cdp.eval('localStorage.setItem(' + JSON.stringify(forest) + ',' + JSON.stringify(stars) + ')');
    }
    const text = await cdp.eval('document.body.innerText');
    for (const [label, expected] of [['双人合作', flags.coop], ['星火远征', flags.expedition], ['收藏室', flags.collection]]) {
      assert.equal(text.includes(label), expected, id + ' ' + label);
    }
    await click('选题·选角色');
    await wait('.sc-advanced');
    await tap('.sc-rules-toggle');
    await check('.sc-advanced', flags.advRules);
    await check('.sc-custom-btn', flags.rosterExtra);
    await home();
    if (flags.collection) {
      await click('收藏室');
      await wait('.cl-head');
      await check('.cl-color-open', flags.coloring);
      if (flags.coloring) {
        await tap('.cl-color-open');
        await wait('.color-book');
      }
      await home();
    }
    if (flags.expedition) {
      await click('星火远征');
      await check('.fr-story-open', flags.camp);
      if (flags.camp) {
        await click('探索故事');
        await click(incoming ? '继续探索' : '去找营地');
        if (!incoming) {
          await tap('[data-focus="map-lookout"]');
          await tap('[data-focus="obj-plate"]');
        }
        assert.ok(JSON.parse(await read(camp)).evidence.signal);
      }
      await home();
    }
    await tap('.sc-home-solo');
    await waitFor(cdp, "document.querySelectorAll('.bt-panel-p1 .bt-option:enabled').length === 4");
    await tap('.bt-panel-p1 .bt-option');
    await waitFor(cdp, "document.querySelector('.bt-panel-p1 .bt-option')?.disabled", 2000, '答题后锁定选项');
    await waitFor(cdp, "JSON.parse(localStorage.getItem('wordarena.metrics.v1') || '[]').some(x => x.e === 'first-q')");
    await home();
    await parent();
    const menu = await cdp.eval('document.body.innerText');
    assert.equal(menu.includes('画面风格'), flags.stage3d, id + ' 3D');
    assert.equal(menu.includes('临时解锁全部英雄'), flags.teacherTools, id + ' 教师工具');
    await click('自动存档与恢复');
    await wait('.sc-snap-row');
    await click('立即存一份');
    await click('关闭');
    await click('全量存档');
    const raw = await waitFor(cdp, "document.querySelector('.sc-parent-textarea')?.value");
    const { keys } = JSON.parse(raw);
    assert.equal(keys[forest], stars);
    if (!guest) assert.equal(keys['wordarena.roster.v1'], '小雨');
    assert.ok(keys[camp], id + ' 全量存档缺少探索进度');
    assert.ok(JSON.parse(keys[camp]).evidence.signal);
    assert.deepEqual(errors, []);
    console.log(id, 'OK');
    return raw;
  });
}

try {
  let save;
  for (const id of ['full', 'core', 'classroom', 'social', 'family', 'full']) {
    console.log('检查', id);
    save = await testEdition(id, save);
  }
} finally {
  hosted.server.close();
}
