import { icon } from '../common/icons';
import type { AppContext } from '../../app';
import { track } from '../../core/analytics/metrics';
import type { AudioSlot, BgmScene, BgmTrackMap, SfxName, SoundStyle } from '../../audio/types';
import {
  BGM_SCENE_LABELS,
  BGM_SCENES,
  BGM_TRACK_LABELS,
  BGM_TRACK_OPTIONS_BY_SCENE,
  BGM_TRACK_SHORT,
  bgmCustomSlot,
  bgmSceneFromCustomSlot,
  mappedBgmTrack,
} from '../../audio/bgm-options';
import { h, onTap } from '../common/dom';

const STYLES: { value: SoundStyle; label: string }[] = [
  { value: 'arcade', label: '活力动感' },
  { value: 'playful', label: '童趣柔和' },
  { value: 'quiet', label: '安静专注' },
];

const BGM_TRACK_FULL = BGM_TRACK_LABELS;

const SFX_SLOTS: { slot: AudioSlot; label: string }[] = [
  { slot: 'correct', label: '答对提示' },
  { slot: 'wrong', label: '答错提示' },
  { slot: 'hit1', label: '普通攻击' },
  { slot: 'hit3', label: '连击重击' },
  { slot: 'superStart', label: '大招开场' },
  { slot: 'ko', label: 'K.O. 终结' },
  { slot: 'victory', label: '结算胜利' },
];

function slotLabel(slot: AudioSlot): string {
  const scene = bgmSceneFromCustomSlot(slot);
  if (scene) return BGM_SCENE_LABELS[scene];
  for (let i = 0; i < SFX_SLOTS.length; i++) {
    if (SFX_SLOTS[i].slot === slot) return SFX_SLOTS[i].label;
  }
  return '自定义音效';
}

function readBlobBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise(function (resolve, reject) {
    const reader = new FileReader();
    reader.onload = function () {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new Error('读取失败'));
    };
    reader.onerror = function () {
      reject(new Error('读取失败'));
    };
    reader.readAsArrayBuffer(blob);
  });
}

function canRecordMic(): boolean {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const g = typeof globalThis !== 'undefined' ? (globalThis as any) : null;
  return Boolean(
    nav &&
      nav.mediaDevices &&
      typeof nav.mediaDevices.getUserMedia === 'function' &&
      g &&
      typeof g.MediaRecorder === 'function',
  );
}

export function openSoundModal(root: HTMLElement, ctx: AppContext): () => void {
  const old = root.querySelector('.sc-sound-mask');
  if (old && old.parentNode) old.parentNode.removeChild(old);

  const initialBgmScene = ctx.audio.getBgmScene();
  let previewScene: BgmScene | null = null;
  let tab: 'bgm' | 'sfx' = 'bgm';
  let activeSlot: AudioSlot | null = null;
  let activeRecorder: MediaRecorder | null = null;
  let activeStream: MediaStream | null = null;
  let recStopTimer = 0;
  let resetConfirm = false;
  let resetTimer = 0;

  const statusLine = h('div', { class: 'sc-sound-status' }, '');
  const setStatus = (msg: string) => {
    statusLine.textContent = msg;
  };

  const stopRecording = () => {
    if (recStopTimer) {
      window.clearTimeout(recStopTimer);
      recStopTimer = 0;
    }
    if (activeRecorder && activeRecorder.state !== 'inactive') {
      try {
        activeRecorder.stop();
      } catch (_e) {}
    }
    activeRecorder = null;
    if (activeStream) {
      activeStream.getTracks().forEach((tr) => tr.stop());
      activeStream = null;
    }
    activeSlot = null;
  };

  const stopBgmPreview = () => {
    if (previewScene !== null) {
      previewScene = null;
      ctx.audio.stopBgm();
    }
  };

  const mask = h('div', { class: 'modal-mask sc-sound-mask', role: 'dialog', 'aria-label': '音效与背景音乐' });
  const close = () => {
    window.clearTimeout(resetTimer);
    stopRecording();
    previewScene = null;
    if (ctx.settings.bgm) ctx.audio.startBgm(initialBgmScene);
    else ctx.audio.stopBgm();
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };

  const bgmBtn = h('button', { class: 'btn btn-ghost sc-bgm-ctl', type: 'button' });
  const nightQuietBtn = h('button', { class: 'btn btn-ghost sc-bgm-ctl', type: 'button' });
  const nightQuietHint = h(
    'div',
    { class: 'bgm-page-tip', style: { flexBasis: '100%', margin: '10px 0 0' } },
    '睡前轻柔音乐与音效，保留清晰朗读',
  );
  const resetAllBtn = h('button', { class: 'btn btn-ghost sc-bgm-ctl', type: 'button' }, '全部恢复默认');
  const closeBtn = h('button', { class: 'btn btn-primary sc-bgm-ctl', type: 'button' }, '完成');
  const bgmTabBtn = h('button', { class: 'bgm-tab', type: 'button' }, '背景音乐');
  const sfxTabBtn = h('button', { class: 'bgm-tab', type: 'button' }, '游戏音效');
  const bodyWrap = h('div', { class: 'sc-sound-body' });

  const renderTop = () => {
    bgmBtn.textContent = ctx.settings.bgm ? '背景音乐：开' : '背景音乐：关';
    bgmBtn.classList.toggle('on', Boolean(ctx.settings.bgm));
    const nq = Boolean(ctx.settings.nightQuiet);
    nightQuietBtn.textContent = nq ? '夜间轻音：开' : '夜间轻音：关';
    nightQuietBtn.classList.toggle('on', nq);
    nightQuietBtn.setAttribute('aria-pressed', String(nq));
    bgmTabBtn.classList.toggle('on', tab === 'bgm');
    sfxTabBtn.classList.toggle('on', tab === 'sfx');
  };

  const previewOrToggle = (scene: BgmScene) => {
    if (previewScene === scene) {
      stopBgmPreview();
      renderBody();
      return;
    }
    if (!ctx.settings.bgm) ctx.updateSettings({ bgm: true });
    previewScene = scene;
    ctx.audio.startBgm(scene);
    renderTop();
    renderBody();
  };

  const makeActionButtons = (slot: AudioSlot): HTMLElement[] => {
    const kind = ctx.audio.getSourceKind(slot);
    const isRec = activeSlot === slot;
    const isSceneSlot = bgmSceneFromCustomSlot(slot) !== null;
    const scene = bgmSceneFromCustomSlot(slot);
    const playBtn = h(
      'button',
      { class: 'sc-sound-mini', type: 'button' },
      isSceneSlot && previewScene === scene && scene
        ? icon('pause', 30)
        : icon('speaker', 30),
      isSceneSlot && previewScene === scene ? '停止' : '试听',
    );
    onTap(playBtn, () => {
      if (isSceneSlot && scene) {
        previewOrToggle(scene);
        return;
      }
      ctx.audio.play(slot as SfxName);
    });

    const fileInput = h('input', {
      type: 'file',
      accept: 'audio/*',
      style: { display: 'none' },
    }) as HTMLInputElement;
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!f) return;
      if (f.size > 5 * 1024 * 1024) {
        setStatus('音频文件太大（请控制在 5 MB 以内）');
        return;
      }
      try {
        const buf = await readBlobBuffer(f);
        await ctx.audio.setCustomAudio(slot, buf, f.name);
        setStatus('已替换「' + slotLabel(slot) + '」：' + f.name + '，点「试听」听听看');
        renderBody();
      } catch {
        setStatus('音频读取失败，请换一个 mp3 / wav / ogg 文件');
      }
    });

    const uploadBtn = h('button', { class: 'sc-sound-mini', type: 'button' }, '上传');
    onTap(uploadBtn, () => {
      ctx.audio.play('tap');
      fileInput.click();
    });

    const recBtn = canRecordMic()
      ? h(
          'button',
          { class: 'sc-sound-mini' + (isRec ? ' rec' : ''), type: 'button' },
          isRec ? h('span', { class: 'sc-rec-dot', 'aria-hidden': 'true' }) : null,
          isRec ? '停止' : '录音',
        )
      : null;
    if (recBtn) {
      onTap(recBtn, () => {
        startRecFor(slot);
      });
    }

    const resetBtn = kind === 'custom'
      ? h('button', { class: 'sc-sound-mini ghost', type: 'button' }, '恢复')
      : null;
    if (resetBtn) {
      onTap(resetBtn, async () => {
        ctx.audio.play('tap');
        await ctx.audio.setCustomAudio(slot, null);
        setStatus('「' + slotLabel(slot) + '」已恢复默认');
        renderBody();
      });
    }

    const nodes: (HTMLElement | null)[] = [playBtn, uploadBtn, recBtn, resetBtn];
    const wrap = h('div', { class: 'sc-sound-btns' });
    for (let i = 0; i < nodes.length; i++) if (nodes[i]) wrap.appendChild(nodes[i]!);
    wrap.appendChild(fileInput);
    return [wrap];
  };

  const startRecFor = async (slot: AudioSlot) => {
    if (activeSlot === slot) {
      stopRecording();
      renderBody();
      return;
    }
    stopRecording();
    stopBgmPreview();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      activeStream = stream;
      activeRecorder = rec;
      activeSlot = slot;
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = async () => {
        const tracks = stream.getTracks();
        for (let i = 0; i < tracks.length; i++) tracks[i].stop();
        if (activeStream === stream) activeStream = null;
        if (activeRecorder === rec) activeRecorder = null;
        if (activeSlot === slot) activeSlot = null;
        if (recStopTimer) {
          window.clearTimeout(recStopTimer);
          recStopTimer = 0;
        }
        if (chunks.length) {
          try {
            const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
            const buf = await readBlobBuffer(blob);
            await ctx.audio.setCustomAudio(slot, buf, '我的录音');
            setStatus('「' + slotLabel(slot) + '」录音已保存，点「试听」听听看');
          } catch {
            setStatus('录音保存失败，请重录一次或改选本地音频');
          }
        }
        renderBody();
      };
      rec.start();
      setStatus('正在录制「' + slotLabel(slot) + '」（最多 6 秒），再点一次结束…');
      recStopTimer = window.setTimeout(() => {
        stopRecording();
      }, 6000);
      renderBody();
    } catch {
      stopRecording();
      setStatus('无法访问麦克风，请检查浏览器权限或直接上传音频文件');
      renderBody();
    }
  };

  const renderBgmPage = () => {
    const page = h('div', { class: 'bgm-scene-list' });
    page.appendChild(
      h(
        'div',
        { class: 'bgm-page-tip' },
        '每个场景可单独换曲：点曲目立即替换并试听；也可上传音频或录音，不影响其他场景。',
      ),
    );

    if (ctx.audio.getSourceKind('bgm') === 'custom') {
      const clearLegacyBtn = h('button', { class: 'sc-sound-mini ghost', type: 'button' }, '清除统一替换');
      onTap(clearLegacyBtn, async () => {
        ctx.audio.play('tap');
        await ctx.audio.setCustomAudio('bgm', null);
        setStatus('已清除全部场景统一替换，恢复按场景选曲');
        renderBody();
      });
      page.appendChild(
        h(
          'div',
          { class: 'bgm-legacy-banner' },
          h('span', null, '当前所有页面都在共用旧版自定义音乐「' + (ctx.audio.getCustomLabel('bgm') || '自定义音频') + '」。'),
          clearLegacyBtn,
        ),
      );
    }

    const map = ctx.settings.bgmTracks || {};
    for (let i = 0; i < BGM_SCENES.length; i++) {
      const scene = BGM_SCENES[i];
      const slot = bgmCustomSlot(scene);
      const kind = ctx.audio.getSourceKind(slot);
      const currentSource = mappedBgmTrack(scene, map);
      const isCustomized = kind === 'custom' || currentSource !== scene;

      let statusText = '默认 · ' + BGM_TRACK_FULL[scene];
      if (kind === 'custom') {
        const rawLabel = ctx.audio.getCustomLabel(slot) || '自定义音频';
        const label = rawLabel.length > 12 ? rawLabel.slice(0, 12) + '…' : rawLabel;
        statusText = '自定义 · ' + label;
      } else if (currentSource !== scene) {
        statusText = '已换为「' + BGM_TRACK_FULL[currentSource] + '」';
      }

      const chips = h('div', { class: 'bgm-preset-chips' });
      const options = BGM_TRACK_OPTIONS_BY_SCENE[scene];
      for (let j = 0; j < options.length; j++) {
        (function (src) {
          const chip = h(
            'button',
            { class: 'bgm-track-chip' + (currentSource === src ? ' on' : ''), type: 'button' },
            BGM_TRACK_SHORT[src],
          );
          onTap(chip, async () => {
            ctx.audio.play('tap');
            if (ctx.audio.getSourceKind(slot) === 'custom') {
              await ctx.audio.setCustomAudio(slot, null);
            }
            const next: BgmTrackMap = {};
            const prev = ctx.settings.bgmTracks || {};
            for (const k in prev) {
              if (Object.prototype.hasOwnProperty.call(prev, k)) {
                const key = k as BgmScene;
                const val = prev[key];
                if (val) next[key] = val;
              }
            }
            if (src === scene) delete next[scene];
            else next[scene] = src;
            ctx.updateSettings({ bgmTracks: next });
            ctx.audio.setBgmTracks(next);
            if (!ctx.settings.bgm) ctx.updateSettings({ bgm: true });
            previewScene = scene;
            ctx.audio.startBgm(scene);
            setStatus('「' + BGM_SCENE_LABELS[scene] + '」已换为「' + BGM_TRACK_FULL[src] + '」，正在试听');
            renderTop();
            renderBody();
          });
          chips.appendChild(chip);
        })(options[j]);
      }

      const row = h(
        'div',
        { class: 'bgm-scene-card' + (isCustomized ? ' is-custom' : '') },
        h(
          'div',
          { class: 'bgm-scene-meta' },
          h('div', { class: 'bgm-scene-name cn-strong' }, BGM_SCENE_LABELS[scene]),
          h('div', { class: 'bgm-scene-status' }, statusText),
        ),
        chips,
        ...makeActionButtons(slot),
      );
      page.appendChild(row);
    }
    return page;
  };

  const renderSfxPage = () => {
    const styleRow = h('div', { class: 'sc-sound-styles' });
    const curStyle: SoundStyle = ctx.settings.soundStyle || 'arcade';
    for (let i = 0; i < STYLES.length; i++) {
      (function (item) {
        const chip = h(
          'button',
          { class: 'chip sc-style-chip' + (curStyle === item.value ? ' on' : ''), type: 'button' },
          item.label,
        );
        onTap(chip, () => {
          ctx.updateSettings({ soundStyle: item.value });
          ctx.audio.play('correct');
          setStatus('已切换为「' + item.label + '」风格');
          renderBody();
        });
        styleRow.appendChild(chip);
      })(STYLES[i]);
    }

    const slotGrid = h('div', { class: 'sc-sound-grid' });
    for (let i = 0; i < SFX_SLOTS.length; i++) {
      const item = SFX_SLOTS[i];
      const kind = ctx.audio.getSourceKind(item.slot);
      const sourceText = kind === 'custom'
        ? '自定义 · ' + (ctx.audio.getCustomLabel(item.slot) || '自定义音频').slice(0, 10)
        : '默认音效';
      slotGrid.appendChild(
        h(
          'div',
          { class: 'sc-sound-item' + (kind === 'custom' ? ' is-custom' : '') },
          h(
            'div',
            { class: 'sc-sound-meta' },
            h('div', { class: 'sc-sound-name cn-strong' }, item.label),
            h('div', { class: 'sc-sound-tag' }, sourceText),
          ),
          ...makeActionButtons(item.slot),
        ),
      );
    }
    return h(
      'div',
      null,
      h('div', { class: 'sc-sound-bar' }, h('span', { class: 'sc-sound-lab cn-strong' }, '音效风格'), styleRow),
      slotGrid,
      h(
        'div',
        { class: 'sc-sound-tip dim' },
        '音效支持上传 mp3 / wav / ogg / m4a 或现场录音，离线保存在本机。',
      ),
    );
  };

  function renderBody() {
    bodyWrap.innerHTML = '';
    bodyWrap.appendChild(tab === 'bgm' ? renderBgmPage() : renderSfxPage());
  }

  onTap(bgmTabBtn, () => {
    ctx.audio.play('tap');
    tab = 'bgm';
    renderTop();
    renderBody();
  });

  onTap(sfxTabBtn, () => {
    ctx.audio.play('tap');
    tab = 'sfx';
    renderTop();
    renderBody();
  });

  onTap(bgmBtn, () => {
    ctx.audio.play('tap');
    const next = !ctx.settings.bgm;
    ctx.updateSettings({ bgm: next });
    if (!next) {
      previewScene = null;
      ctx.audio.stopBgm();
    } else {
      ctx.audio.startBgm();
    }
    renderTop();
    renderBody();
  });

  onTap(nightQuietBtn, () => {
    const next = !ctx.settings.nightQuiet;
    ctx.updateSettings({ nightQuiet: next });
    ctx.audio.setNightQuiet(next);
    track({ e: 'feature', name: 'night_quiet', act: next ? 'on' : 'off' });
    ctx.audio.play('tap');
    setStatus(next ? '已开启夜间轻音：睡前轻柔音乐与音效，保留清晰朗读' : '已关闭夜间轻音，恢复正常音量');
    renderTop();
  });

  onTap(resetAllBtn, async () => {
    ctx.audio.play('tap');
    if (!resetConfirm) {
      resetConfirm = true;
      resetAllBtn.textContent = '再点一次恢复默认';
      setStatus('再点一次将清空全部自定义音乐与录音，恢复默认');
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        resetConfirm = false;
        resetAllBtn.textContent = '全部恢复默认';
      }, 4000);
      return;
    }
    window.clearTimeout(resetTimer);
    resetConfirm = false;
    resetAllBtn.textContent = '全部恢复默认';
    await ctx.audio.clearAllCustomAudio();
    ctx.updateSettings({ bgmTracks: {} });
    ctx.audio.setBgmTracks({});
    setStatus('已恢复全部默认音乐与音效');
    renderBody();
  });

  onTap(closeBtn, () => {
    ctx.audio.play('tap');
    close();
  });

  const modal = h(
    'div',
    { class: 'panel sc-sound-modal' },
    h(
      'div',
      { class: 'sc-sound-head' },
      h('div', { class: 'sc-sound-title cn-strong' }, '音效与背景音乐'),
      closeBtn,
    ),
    h('div', { class: 'sc-sound-topbar' }, bgmBtn, nightQuietBtn, bgmTabBtn, sfxTabBtn, resetAllBtn, nightQuietHint),
    bodyWrap,
    statusLine,
  );

  mask.appendChild(modal);
  root.appendChild(mask);
  renderTop();
  renderBody();
  return close;
}
