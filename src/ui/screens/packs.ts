import type { MountFn } from '../../app';
import { loadMastery } from '../../core/learning/mastery';
import { choicePackKeys, packGraduated, tierForChoicePack } from '../../core/learning/tier';
import { gradBadge, tierBadge } from '../common/tier-badges';
import { parseChoicePackText, type ChoicePackParseError } from '../../core/questions/choice-pack';
import { deleteChoicePack, saveChoicePack } from '../../core/platform/storage';
import { CHOICE_SUBJECTS, SUBJECT_LABELS, type ChoicePack, type ChoiceSubject, type Grade } from '../../core/types';
import { choicePacksForSubject, isBuiltinChoicePack } from '../../data/choice-packs';
import { icon } from '../common/icons';
import { h, onTap, uid } from '../common/dom';
import { backButton } from '../common/back-button';

const GRADES: Grade[] = ['小学', '初中', '高中', '其他'];

const SAMPLE = [
  '题目\t正确答案\t错误选项 1\t错误选项 2\t错误选项 3\t讲解',
  '52 − 18 = ?\t34\t44\t36\t46\t个位借十后，12 减 8 得 4；十位剩 4，再减 1 得 3。',
  '「一行白鹭上青天」中，「行」读什么？\tháng\txíng\thàng\txìng\t这里表示行列，读 háng。',
].join('\n');

interface PacksParams {
  subject?: ChoiceSubject;
}

function packEntriesText(pack: ChoicePack): string {
  const lines = ['题目\t正确答案\t错误选项 1\t错误选项 2\t错误选项 3\t讲解'];
  pack.questions.forEach(entry => {
    lines.push([entry.prompt, entry.answer, entry.distractors[0], entry.distractors[1], entry.distractors[2], entry.explanation || ''].join('\t'));
  });
  return lines.join('\n');
}

export const mountPacks: MountFn = (root, ctx, params) => {
  root.classList.add('bg-stripes', 'sc-packs');
  let subject: ChoiceSubject = params && CHOICE_SUBJECTS.indexOf(params.subject) >= 0 ? params.subject : 'math';

  const goSetup = () => {
    ctx.updateSettings({ subject });
    ctx.go('setup', { level: params?.level });
  };

  function head(title: string, count: string, actions: HTMLElement[]): HTMLElement {
    const back = backButton(title === '题库管理' ? '返回开局' : '返回列表', () => {
      ctx.audio.play('tap');
      if (title === '题库管理') goSetup();
      else renderList();
    }, 'ls-back');
    return h('div', { class: 'ls-head pk-head' },
      back,
      h('div', { class: 'ls-title' }, title),
      count ? h('span', { class: 'ls-total-pill' }, count) : null,
      h('div', { class: 'pk-head-actions' }, actions),
    );
  }

  function subjectRow(): HTMLElement {
    const row = h('div', { class: 'pk-subject-row', role: 'group', 'aria-label': '选择题包学科' });
    CHOICE_SUBJECTS.forEach(value => {
      const chip = h('button', { class: 'chip' + (subject === value ? ' on' : ''), type: 'button' }, SUBJECT_LABELS[value]);
      onTap(chip, () => {
        ctx.audio.play('tap');
        subject = value;
        ctx.updateSettings({ subject });
        renderList();
      });
      row.appendChild(chip);
    });
    return row;
  }

  function renderList(): void {
    root.innerHTML = '';
    const packs = choicePacksForSubject(subject);
    const newBtn = h('button', { class: 'btn btn-primary', type: 'button' }, icon('plus'), '新建题包');
    onTap(newBtn, () => {
      ctx.audio.play('tap');
      renderEditor(null);
    });

    const page = h('div', { class: 'pk-page' });
    page.appendChild(head('题库管理', '共 ' + packs.length + ' 份', [newBtn]));
    page.appendChild(subjectRow());

    const grid = h('div', { class: 'pk-grid' });
    const badgeItems = loadMastery().players[(ctx.settings.names.p1 || '').trim()]?.items || {};
    packs.forEach(pack => {
      const builtin = isBuiltinChoicePack(pack);
      const useBtn = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, '去对战');
      onTap(useBtn, () => {
        ctx.audio.play('tap');
        const ids = { ...(ctx.settings.choicePackIds || {}), [subject]: pack.id };
        ctx.updateSettings({ subject, choicePackIds: ids });
        ctx.go('setup', { level: params?.level });
      });
      const actions: HTMLElement[] = [useBtn];
      if (builtin) {
        const copy = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '复制一份来改');
        onTap(copy, () => {
          ctx.audio.play('tap');
          renderEditor({
            ...pack,
            id: uid('cp-'),
            name: pack.name + '（副本）',
            builtin: false,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          });
        });
        actions.push(copy);
      } else {
        const edit = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '编辑');
        onTap(edit, () => {
          ctx.audio.play('tap');
          renderEditor(pack);
        });
        actions.push(edit);
      }

      const tier = tierForChoicePack(pack);
      const graduated = packGraduated(badgeItems, choicePackKeys(pack));
      const card = h('div', { class: 'pk-card panel' + (builtin ? ' pk-builtin' : '') },
        h('div', { class: 'pk-card-top' },
          h('span', { class: 'pk-badge' + (builtin ? '' : ' pk-badge-own') }, builtin ? '内置' : '自建'),
          h('span', { class: 'pk-card-subject' }, SUBJECT_LABELS[pack.subject]),
          tierBadge(tier),
          gradBadge(graduated),
        ),
        h('div', { class: 'pk-card-name cn-strong' }, pack.name),
        h('div', { class: 'pk-card-meta' },
          h('span', { class: 'ls-tag' }, pack.grade),
          pack.unit ? h('span', { class: 'pk-unit' }, pack.unit) : null,
          h('span', { class: 'pk-count' }, pack.questions.length + ' 题'),
        ),
        h('div', { class: 'pk-card-actions' }, actions),
      );
      grid.appendChild(card);
    });
    page.appendChild(h('div', { class: 'pk-grid-wrap' }, grid));
    root.appendChild(page);
  }

  function renderEditor(pack: ChoicePack | null): void {
    root.innerHTML = '';
    const isNew = !pack;
    let grade: Grade = pack ? pack.grade : '小学';
    let entries = pack ? pack.questions.slice() : [];
    let errors: ChoicePackParseError[] = [];
    let previewIndex = 0;

    const nameInput = h('input', { class: 'ls-input pk-name', type: 'text', placeholder: '例如：两位数退位减法', maxlength: 40 }) as HTMLInputElement;
    nameInput.value = pack ? pack.name : '';
    const unitInput = h('input', { class: 'ls-input pk-unit-input', type: 'text', placeholder: '选填，例如：第三单元', maxlength: 30 }) as HTMLInputElement;
    unitInput.value = pack ? pack.unit || '' : '';

    const gradeRow = h('div', { class: 'pk-grades', role: 'group', 'aria-label': '选择学段' });
    const gradeChips: HTMLButtonElement[] = [];
    GRADES.forEach(value => {
      const chip = h('button', { class: 'chip' + (grade === value ? ' on' : ''), type: 'button' }, value) as HTMLButtonElement;
      onTap(chip, () => {
        ctx.audio.play('tap');
        grade = value;
        gradeChips.forEach((node, index) => node.classList.toggle('on', GRADES[index] === grade));
      });
      gradeChips.push(chip);
      gradeRow.appendChild(chip);
    });

    const textarea = h('textarea', {
      class: 'pk-textarea',
      spellcheck: false,
      placeholder: '直接从 Excel 或 WPS 表格复制 5～6 列粘贴进来就行。\n手动输入时每列按一下 Tab 键隔开：\n题目、正确答案、错误选项 1、错误选项 2、错误选项 3、讲解（可不填）',
    }) as HTMLTextAreaElement;
    textarea.value = pack ? packEntriesText(pack) : '';

    const stats = h('div', { class: 'pk-stats' });
    const errorBox = h('div', { class: 'pk-errors ls-scroll' });
    const preview = h('div', { class: 'pk-student' });
    const previewBar = h('div', { class: 'pk-student-bar' });
    const prev = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '上一题');
    const next = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '下一题');
    onTap(prev, () => {
      if (!entries.length) return;
      ctx.audio.play('tap');
      previewIndex = (previewIndex - 1 + entries.length) % entries.length;
      paintPreview();
    });
    onTap(next, () => {
      if (!entries.length) return;
      ctx.audio.play('tap');
      previewIndex = (previewIndex + 1) % entries.length;
      paintPreview();
    });
    previewBar.appendChild(prev);
    previewBar.appendChild(next);

    const saveBtn = h('button', { class: 'btn btn-primary', type: 'button' }, '保存题包') as HTMLButtonElement;
    const deleteBtn = pack
      ? h('button', { class: 'btn btn-danger', type: 'button' }, '删除题包') as HTMLButtonElement
      : null;

    function paintPreview(): void {
      preview.innerHTML = '';
      preview.appendChild(h('div', { class: 'pk-student-label' },
        h('span', null, '答题效果预览'),
        entries.length ? h('span', { class: 'pk-student-index' }, (previewIndex + 1) + ' / ' + entries.length) : null,
      ));
      if (!entries.length) {
        preview.appendChild(h('div', { class: 'pk-student-empty' }, '粘贴题目后，这里会显示孩子答题时看到的样子。'));
        return;
      }
      const entry = entries[Math.max(0, Math.min(previewIndex, entries.length - 1))];
      const options = [entry.answer, entry.distractors[0], entry.distractors[1], entry.distractors[2]];
      preview.appendChild(h('div', { class: 'pk-student-prompt' }, entry.prompt));
      preview.appendChild(h('div', { class: 'pk-student-options' },
        options.map(text => h('div', { class: 'pk-student-option' }, text)),
      ));
      if (entry.explanation) preview.appendChild(h('div', { class: 'pk-student-expl' }, '讲解：' + entry.explanation));
      preview.appendChild(previewBar);
    }

    function parseNow(): void {
      const result = parseChoicePackText(textarea.value);
      entries = result.entries;
      errors = result.errors;
      if (previewIndex >= entries.length) previewIndex = 0;
      stats.innerHTML = '';
      stats.appendChild(h('span', { class: 'pk-stat-ok' }, '识别 ' + entries.length + ' 题'));
      if (errors.length) stats.appendChild(h('span', { class: 'pk-stat-bad' }, errors.length + ' 行有问题'));
      errorBox.innerHTML = '';
      errorBox.appendChild(h('div', { class: 'pk-error-title' }, errors.length ? '需要修改的行' : '格式没问题，可以保存'));
      errors.slice(0, 12).forEach(err => {
        errorBox.appendChild(h('div', { class: 'pk-error-item' }, '第 ' + err.line + ' 行：' + err.reason));
      });
      if (errors.length > 12) errorBox.appendChild(h('div', { class: 'pk-error-item' }, '还有 ' + (errors.length - 12) + ' 行问题…'));
      paintPreview();
      syncSave();
    }

    function syncSave(): void {
      const ok = Boolean(nameInput.value.trim()) && entries.length > 0 && errors.length === 0;
      saveBtn.disabled = !ok;
      saveBtn.classList.toggle('disabled', !ok);
    }

    textarea.addEventListener('input', () => {
      parseNow();
    });
    nameInput.addEventListener('input', syncSave);

    const exampleBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '填入示例');
    onTap(exampleBtn, () => {
      ctx.audio.play('tap');
      textarea.value = SAMPLE;
      parseNow();
      textarea.focus();
    });

    onTap(saveBtn, () => {
      if (saveBtn.disabled) return;
      const name = nameInput.value.trim();
      if (!name) return;
      const now = Date.now();
      const nextPack: ChoicePack = {
        id: pack ? pack.id : uid('cp-'),
        subject,
        name,
        grade,
        unit: unitInput.value.trim(),
        questions: entries.map((entry, index) => ({ ...entry, id: 'q' + (index + 1) })),
        builtin: false,
        createdAt: pack ? (pack.createdAt || now) : now,
        updatedAt: now,
      };
      saveChoicePack(nextPack);
      const ids = { ...(ctx.settings.choicePackIds || {}), [subject]: nextPack.id };
      ctx.updateSettings({ subject, choicePackIds: ids });
      ctx.audio.play('correct');
      renderList();
    });

    if (deleteBtn) {
      let confirming = false;
      onTap(deleteBtn, () => {
        ctx.audio.play('tap');
        if (!confirming) {
          confirming = true;
          deleteBtn.textContent = '再点一次确认删除';
          return;
        }
        deleteChoicePack(pack!.id);
        const ids = { ...(ctx.settings.choicePackIds || {}) };
        if (ids[subject] === pack!.id) delete ids[subject];
        ctx.updateSettings({ subject, choicePackIds: Object.keys(ids).length ? ids : undefined });
        renderList();
      });
    }

    const page = h('div', { class: 'pk-page' });
    const actions: HTMLElement[] = [];
    if (deleteBtn) actions.push(deleteBtn);
    actions.push(saveBtn);
    page.appendChild(head(isNew ? '新建题包' : '编辑题包', '', actions));
    page.appendChild(h('div', { class: 'pk-meta' },
      h('div', { class: 'pk-field' }, h('span', { class: 'ls-label' }, '名称'), nameInput),
      h('div', { class: 'pk-field' }, h('span', { class: 'ls-label' }, '年级段'), gradeRow),
      h('div', { class: 'pk-field' }, h('span', { class: 'ls-label' }, '单元'), unitInput),
    ));
    page.appendChild(h('div', { class: 'pk-editor-body' },
      h('section', { class: 'pk-input-col panel' },
        h('div', { class: 'pk-input-head' },
          h('div', { class: 'pk-input-hint' }, '从表格复制 5～6 列粘贴（手输按 Tab 隔开），每行一题；讲解可不填。'),
          exampleBtn,
        ),
        textarea,
      ),
      h('section', { class: 'pk-side' },
        stats,
        errorBox,
        h('div', { class: 'pk-preview panel' }, preview),
      ),
    ));
    root.appendChild(page);
    parseNow();
  }

  renderList();
};
