import { icon } from '../common/icons';
import { backButton } from '../common/back-button';
import { loadMastery } from '../../core/learning/mastery';
import { packGraduated, tierForWordList, wordListKeys } from '../../core/learning/tier';
import { gradBadge, tierBadge } from '../common/tier-badges';
import { englishStudyForList } from '../../data/english-grades';
import type { MountFn } from '../../app';
import type { Grade, WordEntry, WordList } from '../../core/types';
import {
  deleteList,
  exportListsJson,
  getList,
  importListsJson,
  loadLists,
  saveList,
} from '../../core/platform/storage';
import { importWordText, parseWordText, serializeWords, validateForBattle, type ParseError } from '../../core/questions/wordlist';
import { h, onTap, uid } from '../common/dom';

type FilterKey = '全部' | '小学' | '初中' | '高中' | '我的';

interface ParseResult {
  words: WordEntry[];
  errors: ParseError[];
  duplicates: string[];
}

interface Editor {
  mode: 'new' | 'edit';
  id: string;
  name: string;
  grade: Grade;
  unit: string;
  text: string;
  builtin: boolean;
  createdAt: number;
  snapName: string;
  snapGrade: Grade;
  snapUnit: string;
  snapText: string;
}

const FILTERS: FilterKey[] = ['全部', '小学', '初中', '高中', '我的'];
const GRADES: Grade[] = ['小学', '初中', '高中', '其他'];
const PLACEHOLDER =
  'hurt 伤害\n' + 'often,常常；时常\n' + 'hardly ever\t几乎从不';

function hashQuery(): URLSearchParams {
  const raw = location.hash.charAt(0) === '#' ? location.hash.slice(1) : location.hash;
  const i = raw.indexOf('?');
  return new URLSearchParams(i >= 0 ? raw.slice(i + 1) : '');
}

function setHash(query: string) {
  const next = query ? '#lists?' + query : '#lists';
  if (location.hash === next) return;
  try {
    history.replaceState(null, '', next);
  } catch {
    location.hash = next;
  }
}

function ymd(d = new Date()): string {
  const p = (n: number) => (n < 10 ? '0' : '') + n;
  return String(d.getFullYear()) + p(d.getMonth() + 1) + p(d.getDate());
}

function emptyParse(): ParseResult {
  return { words: [], errors: [], duplicates: [] };
}

function findList(id: string): WordList | null {
  const direct = getList(id);
  if (direct) return direct;
  const english = englishStudyForList(id);
  if (english) return english.topic?.list ?? english.term?.list ?? english.grade.list;
  const all = loadLists();
  for (let i = 0; i < all.length; i++) {
    if (all[i].id === id) return all[i];
  }
  return null;
}

function matchesFilter(list: WordList, filter: FilterKey): boolean {
  if (filter === '全部') return true;
  if (filter === '我的') return !list.builtin;
  return list.grade === filter;
}

export const mountLists: MountFn = (root, ctx, params) => {
  let alive = true;
  let view: 'browse' | 'editor' = 'browse';
  let filter: FilterKey = '全部';
  let editor: Editor | null = null;
  let parsed: ParseResult = emptyParse();
  let battleWarn: string | null = null;
  let parseTimer: number | undefined;
  let toastTimer: number | undefined;
  let pageOff: Array<() => void> = [];
  let toastEl: HTMLElement | null = null;
  let modalEl: HTMLElement | null = null;

  const shell = h('div', { class: 'ls-root bg-stripes' });
  const page = h('div', { class: 'ls-page' });
  const fileInput = h('input', {
    class: 'ls-file',
    type: 'file',
    accept: '.json,.txt,.csv,.tsv',
  }) as HTMLInputElement;

  shell.appendChild(page);
  shell.appendChild(fileInput);
  root.appendChild(shell);

  function tap(el: HTMLElement, fn: (e: PointerEvent) => void) {
    pageOff.push(onTap(el, fn));
  }

  function clearPage() {
    for (let i = 0; i < pageOff.length; i++) pageOff[i]();
    pageOff = [];
    page.innerHTML = '';
  }

  function showToast(msg: string) {
    if (!alive) return;
    if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
    if (toastTimer !== undefined) window.clearTimeout(toastTimer);
    toastEl = h('div', { class: 'toast' }, msg);
    shell.appendChild(toastEl);
    toastTimer = window.setTimeout(() => {
      if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
      toastEl = null;
      toastTimer = undefined;
    }, 2400);
  }

  function closeModal() {
    if (modalEl && modalEl.parentNode) modalEl.parentNode.removeChild(modalEl);
    modalEl = null;
  }

  function showModal(opts: { title: string; body: string; ok: string; okClass: string; onOk: () => void }) {
    closeModal();
    const okBtn = h('button', { type: 'button', class: 'btn ' + opts.okClass }, opts.ok);
    const cancelBtn = h('button', { type: 'button', class: 'btn btn-ghost' }, '取消');
    const mask = h(
      'div',
      { class: 'modal-mask' },
      h('div', { class: 'modal' }, h('h2', null, opts.title), h('p', null, opts.body), h('div', { class: 'actions' }, cancelBtn, okBtn)),
    );
    modalEl = mask;
    const offOk = onTap(okBtn, () => {
      offOk();
      offCancel();
      offMask();
      closeModal();
      opts.onOk();
    });
    const offCancel = onTap(cancelBtn, () => {
      offOk();
      offCancel();
      offMask();
      closeModal();
    });
    const offMask = onTap(mask, (e) => {
      if (e.target !== mask) return;
      offOk();
      offCancel();
      offMask();
      closeModal();
    });
    shell.appendChild(mask);
  }

  function isDirty(): boolean {
    if (!editor) return false;
    return (
      editor.name !== editor.snapName ||
      editor.grade !== editor.snapGrade ||
      editor.unit !== editor.snapUnit ||
      editor.text !== editor.snapText
    );
  }

  function canSave(): boolean {
    if (!editor || editor.builtin) return false;
    return editor.name.trim().length > 0 && parsed.words.length > 0;
  }

  function runParse() {
    if (!alive || !editor) return;
    try {
      parsed = parseWordText(editor.text);
    } catch {
      parsed = {
        words: [],
        errors: [{ line: 1, text: '', reason: '没能认出这行内容，请检查格式' }],
        duplicates: [],
      };
    }
    try {
      battleWarn = validateForBattle(parsed.words);
    } catch {
      battleWarn = '这份词表还不能用来对战';
    }
  }

  function parseNow() {
    if (parseTimer !== undefined) {
      window.clearTimeout(parseTimer);
      parseTimer = undefined;
    }
    runParse();
  }

  function scheduleParse(update: () => void) {
    if (parseTimer !== undefined) window.clearTimeout(parseTimer);
    parseTimer = window.setTimeout(() => {
      parseTimer = undefined;
      runParse();
      update();
    }, 200);
  }

  function snapshot(ed: Editor) {
    ed.snapName = ed.name;
    ed.snapGrade = ed.grade;
    ed.snapUnit = ed.unit;
    ed.snapText = ed.text;
  }

  function goBrowse() {
    view = 'browse';
    editor = null;
    parsed = emptyParse();
    battleWarn = null;
    if (parseTimer !== undefined) {
      window.clearTimeout(parseTimer);
      parseTimer = undefined;
    }
    setHash('');
    paintBrowse();
  }

  function leaveEditor() {
    if (isDirty()) {
      showModal({
        title: '放弃修改？',
        body: '还没保存，离开后改动会丢掉。',
        ok: '放弃',
        okClass: 'btn-danger',
        onOk: goBrowse,
      });
      return;
    }
    goBrowse();
  }

  function openNew(name = '', text = '') {
    const ed: Editor = {
      mode: 'new',
      id: uid('list-'),
      name: '',
      grade: '小学',
      unit: '',
      text: '',
      builtin: false,
      createdAt: Date.now(),
      snapName: '',
      snapGrade: '小学',
      snapUnit: '',
      snapText: '',
    };
    snapshot(ed);
    ed.name = name;
    ed.text = text;
    editor = ed;
    view = 'editor';
    parseNow();
    setHash('new=1');
    paintEditor();
  }

  function openExisting(id: string) {
    const list = findList(id);
    if (!list) {
      showToast('找不到这份词表');
      goBrowse();
      return;
    }
    let text = '';
    try {
      text = serializeWords(list.words);
    } catch {
      text = list.words
        .map((w) => w.en + '\t' + w.zh)
        .join('\n');
    }
    const ed: Editor = {
      mode: 'edit',
      id: list.id,
      name: list.name,
      grade: list.grade,
      unit: list.unit || '',
      text,
      builtin: list.builtin,
      createdAt: list.createdAt,
      snapName: list.name,
      snapGrade: list.grade,
      snapUnit: list.unit || '',
      snapText: text,
    };
    editor = ed;
    view = 'editor';
    setHash('edit=' + encodeURIComponent(list.id));
    parseNow();
    paintEditor();
  }

  function doSave() {
    if (!editor || editor.builtin) return;
    parseNow();
    if (!canSave()) return;
    const now = Date.now();
    const list: WordList = {
      id: editor.id,
      name: editor.name.trim(),
      grade: editor.grade,
      unit: editor.unit.trim(),
      words: parsed.words.slice(),
      builtin: false,
      createdAt: editor.mode === 'new' ? now : editor.createdAt,
      updatedAt: now,
    };
    saveList(list);
    showToast('已保存');
    goBrowse();
  }

  function doDelete() {
    if (!editor || editor.builtin || editor.mode !== 'edit') return;
    const id = editor.id;
    const name = editor.name.trim() || '这份词表';
    showModal({
      title: '删除『' + name + '』？',
      body: '删除后找不回来',
      ok: '删除',
      okClass: 'btn-danger',
      onOk: () => {
        deleteList(id);
        showToast('已删除');
        goBrowse();
      },
    });
  }

  function copyBuiltin() {
    if (!editor || !editor.builtin) return;
    editor.mode = 'new';
    editor.id = uid('list-');
    editor.builtin = false;
    editor.name = editor.name + '（副本）';
    editor.createdAt = Date.now();
    snapshot(editor);
    setHash('new=1');
    parseNow();
    paintEditor();
  }

  function doExport() {
    const userLists = loadLists().filter((l) => !l.builtin);
    if (!userLists.length) {
      showToast('还没有你自己建的词表可以导出');
      return;
    }
    let json = '';
    try {
      json = exportListsJson(userLists);
    } catch {
      showToast('导出失败');
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = h('a', {
      href: url,
      download: '星火学院词表-' + ymd() + '.json',
      style: { display: 'none' },
    }) as HTMLAnchorElement;
    document.body.appendChild(a);
    a.click();
    if (a.parentNode) a.parentNode.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast('已导出 ' + userLists.length + ' 份');
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const extension = file.name.split('.').pop()!.toLowerCase();
    if (['txt', 'csv', 'tsv', 'json'].indexOf(extension) < 0) {
      showToast('暂不支持这个文件类型，请选择本软件导出的备份文件（.json）或文本/表格文件（.txt / .csv）');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (!alive || view !== 'browse') return;
      const text = String(reader.result || '');
      if (extension !== 'json') {
        try {
          openNew(file.name.replace(/\.[^.]+$/, ''), importWordText(text, extension));
        } catch (error) {
          showToast(error instanceof Error ? error.message : '读取词表失败');
        }
        return;
      }
      let result: { added: number; skipped: number; error: string | null };
      try {
        result = importListsJson(text);
      } catch {
        showToast('导入失败');
        return;
      }
      if (result.error) {
        showToast(result.error);
        return;
      }
      showToast('已导入 ' + result.added + ' 份' + (result.skipped ? '，跳过 ' + result.skipped + ' 份已存在的' : ''));
      if (view === 'browse') paintBrowse();
    };
    reader.onerror = () => showToast('读取文件失败');
    reader.readAsText(file, 'utf-8');
  });

  function paintBrowse() {
    clearPage();
    const lists = loadLists().filter((l) => matchesFilter(l, filter));
    const badgeItems = loadMastery().players[(ctx.settings.names.p1 || '').trim()]?.items || {};

    const back = backButton('返回', undefined, 'ls-back');
    tap(back, () => params?.level === undefined ? ctx.go('home') : ctx.go('setup', { level: params.level }));

    const chips = FILTERS.map((key) => {
      const chip = h('div', { class: 'chip' + (filter === key ? ' on' : ''), dataset: { filter: key } }, key);
      tap(chip, () => {
        if (filter === key) return;
        filter = key;
        paintBrowse();
      });
      return chip;
    });

    const cards = lists.map((list) => {
      const tier = tierForWordList(list);
      const graduated = packGraduated(badgeItems, wordListKeys(list));
      const card = h(
        'div',
        { class: 'panel ls-card', dataset: { id: list.id } },
        list.builtin ? h('div', { class: 'ls-badge' }, '内置') : null,
        h('div', { class: 'ls-card-name' }, list.name),
        (tier > 1 || graduated) ? h('div', { class: 'sc-list-badge-row' }, tierBadge(tier), gradBadge(graduated)) : null,
        h(
          'div',
          { class: 'ls-card-meta' },
          h('span', { class: 'ls-tag' }, list.grade),
          list.unit ? h('span', { class: 'ls-unit' }, list.unit) : null,
        ),
        h('div', { class: 'ls-count' }, String(list.words.length) + ' 词'),
      );
      tap(card, () => openExisting(list.id));
      return card;
    });

    const empty = h(
      'div',
      { class: 'ls-empty' },
      loadLists().length === 0 ? '还没有词表，点下面「＋ 新建词表」开始。' : '这个分类还没有词表',
    );

    const btnNew = h('button', { type: 'button', class: 'btn btn-primary' }, icon('plus'), '新建词表');
    const btnExport = h('button', { type: 'button', class: 'btn btn-ghost' }, '导出全部');
    const btnImport = h('button', { type: 'button', class: 'btn btn-ghost' }, '导入');
    tap(btnNew, () => openNew());
    tap(btnExport, doExport);
    tap(btnImport, () => fileInput.click());

    page.appendChild(
      h(
        'div',
        { class: 'ls-col' },
        h('div', { class: 'ls-head' }, back, h('div', { class: 'ls-title' }, '词表管理'), h('div', { class: 'ls-total-pill' }, '共 ' + lists.length + ' 份')),
        h('div', { class: 'ls-filters' }, chips),
        h('div', { class: 'ls-grid-wrap ls-scroll' }, h('div', { class: 'ls-grid' }, cards.length ? cards : empty)),
        h('div', { class: 'ls-foot' }, btnNew, btnExport, btnImport),
      ),
    );
  }

  function paintEditor() {
    clearPage();
    const ed = editor;
    if (!ed) return;

    const locked = ed.builtin;
    const titleText = ed.builtin ? '内置词表' : ed.mode === 'new' ? '新建词表' : '编辑词表';

    const nameInput = h('input', {
      class: 'ls-input ls-name',
      type: 'text',
      placeholder: '给这份词表起个名',
      maxlength: '48',
    }) as HTMLInputElement;
    nameInput.value = ed.name;
    nameInput.readOnly = locked;

    const unitInput = h('input', {
      class: 'ls-input ls-unit-input',
      type: 'text',
      placeholder: '例：三上 Unit 2',
      maxlength: '40',
    }) as HTMLInputElement;
    unitInput.value = ed.unit;
    unitInput.readOnly = locked;

    const gradeChips: HTMLElement[] = [];
    for (let gi = 0; gi < GRADES.length; gi++) {
      const g = GRADES[gi];
      const chip = h(
        'div',
        { class: 'chip' + (ed.grade === g ? ' on' : '') + (locked ? ' ls-chip-lock' : ''), dataset: { grade: g } },
        g,
      );
      if (!locked) {
        tap(chip, () => {
          if (!editor) return;
          editor.grade = g;
          for (let i = 0; i < gradeChips.length; i++) {
            if (gradeChips[i].getAttribute('data-grade') === g) gradeChips[i].classList.add('on');
            else gradeChips[i].classList.remove('on');
          }
        });
      }
      gradeChips.push(chip);
    }

    const textarea = h('textarea', {
      class: 'ls-textarea' + (locked ? ' ls-textarea-ro' : ''),
      placeholder: PLACEHOLDER,
      spellcheck: false,
    }) as HTMLTextAreaElement;
    textarea.value = ed.text;
    textarea.readOnly = locked;

    const statOk = h('div', { class: 'ls-stat ls-stat-ok' }, '');
    const statBad = h('div', { class: 'ls-stat ls-stat-bad' }, '');
    const statDup = h('div', { class: 'ls-stat ls-stat-dup' }, '');
    const wordBox = h('div', { class: 'ls-preview-list ls-scroll' });
    const errBox = h('div', { class: 'ls-err-list ls-scroll' });
    const battleBox = h('div', { class: 'ls-battle-warn' });

    const saveBtn = h('button', { type: 'button', class: 'btn btn-primary' }, '保存') as HTMLButtonElement;
    const cancelBtn = h('button', { type: 'button', class: 'btn btn-ghost' }, '取消');
    const delBtn = h('button', { type: 'button', class: 'btn btn-danger' }, '删除');
    const copyBtn = h('button', { type: 'button', class: 'btn btn-primary' }, '复制一份来改');

    function syncSave() {
      const ok = canSave();
      saveBtn.disabled = !ok;
      if (ok) saveBtn.classList.remove('disabled');
      else saveBtn.classList.add('disabled');
    }

    function paintPreview() {
      statOk.textContent = '识别 ' + parsed.words.length + ' 个词';
      if (parsed.errors.length) {
        statBad.style.display = '';
        statBad.textContent = parsed.errors.length + ' 行有问题';
      } else {
        statBad.style.display = 'none';
      }
      if (parsed.duplicates.length) {
        statDup.style.display = '';
        statDup.textContent = parsed.duplicates.length + ' 个重复已合并';
      } else {
        statDup.style.display = 'none';
      }

      wordBox.innerHTML = '';
      if (!parsed.words.length) {
        wordBox.appendChild(h('div', { class: 'ls-preview-empty' }, '左边写词，这里会立刻出现。'));
      } else {
        for (let i = 0; i < parsed.words.length; i++) {
          const w = parsed.words[i];
          const num = (i + 1 < 10 ? '0' : '') + (i + 1);
          wordBox.appendChild(
            h('div', { class: 'ls-word-row' }, h('span', { class: 'ls-idx' }, num), h('span', { class: 'ls-en' }, w.en), h('span', { class: 'ls-zh' }, w.zh)),
          );
        }
      }

      errBox.innerHTML = '';
      if (parsed.errors.length) {
        errBox.style.display = '';
        errBox.appendChild(h('div', { class: 'ls-preview-label' }, '问题行'));
        for (let i = 0; i < parsed.errors.length; i++) {
          const err = parsed.errors[i];
          errBox.appendChild(
            h('div', { class: 'ls-err-item' }, '第 ' + err.line + ' 行：' + err.text + ' —— ' + err.reason),
          );
        }
      } else {
        errBox.style.display = 'none';
      }

      if (battleWarn) {
        battleBox.style.display = '';
        battleBox.textContent = battleWarn;
      } else {
        battleBox.style.display = 'none';
      }
      syncSave();
    }

    nameInput.addEventListener('input', () => {
      if (!editor) return;
      editor.name = nameInput.value;
      syncSave();
    });
    unitInput.addEventListener('input', () => {
      if (!editor) return;
      editor.unit = unitInput.value;
    });
    textarea.addEventListener('input', () => {
      if (!editor) return;
      editor.text = textarea.value;
      scheduleParse(paintPreview);
    });

    tap(saveBtn, doSave);
    tap(cancelBtn, leaveEditor);
    tap(delBtn, doDelete);
    tap(copyBtn, copyBuiltin);

    const footBtns = locked
      ? [copyBtn, cancelBtn]
      : ed.mode === 'edit'
        ? [saveBtn, cancelBtn, delBtn]
        : [saveBtn, cancelBtn];

    page.appendChild(
      h(
        'div',
        { class: 'ls-col' },
        h('div', { class: 'ls-head' }, h('div', { class: 'ls-title' }, titleText)),
        locked ? h('div', { class: 'ls-banner' }, '内置词表不能直接改') : null,
        h(
          'div',
          { class: 'ls-fields' },
          h('div', { class: 'ls-field' }, h('div', { class: 'ls-label' }, '名称'), nameInput),
          h('div', { class: 'ls-field ls-field-grades' }, h('div', { class: 'ls-label' }, '年级段'), h('div', { class: 'ls-grades' }, gradeChips)),
          h('div', { class: 'ls-field' }, h('div', { class: 'ls-label' }, '单元'), unitInput),
        ),
        h('div', { class: 'ls-hint' }, '每行一个：英文 + 中文，中间用空格、逗号或表格分列（Tab）都行，可直接从 Excel / WPS 两列复制粘贴。'),
        h(
          'div',
          { class: 'ls-body' },
          h('div', { class: 'ls-editor-col panel' }, textarea),
          h(
            'div',
            { class: 'panel ls-preview' },
            h('div', { class: 'ls-preview-stats' }, statOk, statBad, statDup),
            h('div', { class: 'ls-preview-label' }, '识别结果'),
            wordBox,
            errBox,
            battleBox,
          ),
        ),
        h('div', { class: 'ls-foot' }, footBtns),
      ),
    );

    paintPreview();
    if (!locked) {
      window.setTimeout(() => {
        if (!alive) return;
        if (!ed.name) nameInput.focus();
        else textarea.focus();
      }, 40);
    }
  }

  const fromParams = params && typeof params === 'object' ? (params as Record<string, unknown>) : {};
  const q = hashQuery();
  const editId = q.get('edit') || (typeof fromParams.edit === 'string' ? fromParams.edit : '');
  const isNew = q.get('new') === '1' || q.get('new') === 'true' || fromParams.new === 1 || fromParams.new === true;

  if (isNew) openNew();
  else if (editId) openExisting(editId);
  else paintBrowse();

  return () => {
    alive = false;
    if (parseTimer !== undefined) window.clearTimeout(parseTimer);
    if (toastTimer !== undefined) window.clearTimeout(toastTimer);
    for (let i = 0; i < pageOff.length; i++) pageOff[i]();
    pageOff = [];
    closeModal();
  };
};
