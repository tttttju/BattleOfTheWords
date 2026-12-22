const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
(async () => {
    const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
    try {
        const p = await b.newPage({ offline: true, hasTouch: true, viewport: { width: 1920, height: 1080 } });
        p.setDefaultTimeout(2200);
        const assert = require('node:assert/strict');
        const mode = process.argv[2];
        if (mode)
            await p.addInitScript(k => localStorage.setItem('wordarena.settings.v1', JSON.stringify({ [k]: true })), mode);
        await p.goto(require('node:url').pathToFileURL('dist/单词擂台.html').href);
        await p.getByText("游客", { exact: true }).first().click();
        await p.waitForTimeout(400);
        const click = async (k) => { const el = p.locator('[data-focus="' + k + '"]'); if (mode)
            await el.tap();
        else
            await el.press('Enter'); await p.waitForTimeout(75); };
        const tap = async (label) => { await p.getByText(label, { exact: true }).first().click(); await p.waitForTimeout(200); };
        await p.evaluate(() => {
            window.clips = [];
            const play = Audio.prototype.play;
            Audio.prototype.play = function () {
                this.addEventListener('playing', () => window.clips.push(this.src.slice(0, 60)), { once: true });
                return play.call(this);
            };
        });
        try {
            for (const l of ['星火远征', '探索故事', '去找营地'])
                await tap(l);
            await click('top-pause');
            await click('pause-guide');
            await p.getByRole('button', { name: '关闭指引' }).click();
            await click('pause-continue');
            await click('hint-btn');
            await p.locator('.fc-modal .fc-speak-btn').press('Space');
            await p.waitForFunction(() => window.clips.some(c => c.startsWith('data:audio/')));
            await click('hint-next');
            await click('hint-next');
            await p.keyboard.press('Escape');
            await click('top-note');
            await click('note-observe');
            await click('adult-read');
            await p.screenshot({ path: '/tmp/observation' + (mode || '') + '.png' });
            assert.match(await p.locator('.fc-modal-observe').innerText(), /家长记录 · 照读/);
            assert.match(await p.locator('.fc-ob-stats').innerText(), /中文点读 1 次/);
            await p.keyboard.press('Escape');
            await p.keyboard.press('Escape');
            for (const k of ['map-lookout', 'house-songguo', 'send-letter', 'ev-note', 'find-objects', 'object-0', 'modal-ok', 'top-back', 'map-lookout', 'obj-plate', 'hear-signal', 'show-words', 'hear-one', 'hear-two', 'hear-three', 'house-fengling', 'send-letter', 'house-luhua', 'send-letter'])
                await click(k);
            await click('send-letter');
            const seq = async (...steps) => { for (const k of steps)
                await click(k); };
            const shot = async (name) => p.screenshot({ path: '/tmp/' + name + '9' + (mode || '') + '.png' });
            await seq('spare-bulb', 'test-lamp', 'verify-battery');
            if (!mode)
                await seq('to-dock', 'open-desk-boat', 'good-stand', 'drop-boat', 'good-box', 'drop-boat', 'good-shade', 'drop-boat');
            else
                await seq('to-cable', 'open-desk-basket', 'good-stand', 'drop-basket-0', 'good-box', 'drop-basket-1', 'good-shade', 'drop-basket-1');
            await click('bottom-depart');
            if (!mode) {
                await p.waitForTimeout(3100);
                await shot('arrive');
                await p.waitForTimeout(1600);
            }
            await shot('main');
            await seq('bottom-reletter', 'letter-close', 'bottom-commission');
            if (!mode)
                await seq('changed-flag', 'bottom-start-load', 'tab-basket', 'reason-boat7', 'good-stand', 'drop-basket-0', 'good-flag', 'drop-basket-0', 'good-shade', 'drop-basket-1', 'good-box', 'drop-basket-1');
            else
                await seq('changed-frame', 'bottom-start-load', 'tab-boat', 'reason-basket4', 'good-frame', 'drop-boat', 'good-box', 'drop-boat');
            await click('bottom-depart');
            if (!mode)
                await click('skip-anim');
            await shot('recap');
            await seq('play-parcel', 'parcel-right', 'parcel-boat');
            await shot('parcel');
            await seq('play-tickets', 'ticket-boat', 'ticket-0', 'ticket-0', 'ticket-0', 'load-box-0');
            assert.ok(!(await p.locator('body').innerText()).includes('[object'));
            await p.reload();
            await p.waitForTimeout(550);
            for (const l of ['星火远征', '探索故事', '继续探索'])
                await tap(l);
            await seq('play-parcel', 'play-tickets');
            assert.equal(await p.locator('.fc-coins').textContent(), '●●●');
            await seq('ticket-1', 'ticket-1', 'ticket-1', 'ticket-flip', 'load-shade-1', 'load-stand-0', 'ticket-depart');
            await shot('ticket');
            await seq('load-box-1', 'ticket-depart');
            await shot('won');
            assert.ok(await p.getByText('三件货都送到了！', { exact: true }).isVisible());
            console.log(mode || "keyboard", 'ok', await p.locator('.fc-extra').evaluate(el => [el.clientHeight, el.scrollHeight]));
        }
        catch (e) {
            console.error(mode, e.message.slice(0, 260));
            await p.screenshot({ path: '/tmp/err9' + (mode || '') + '.png' });
            process.exitCode = 1;
        }
    }
    finally {
        await b.close();
    }
})();
