import { expect, it } from 'vitest';
import { campClip } from '../src/audio/camp-clips';
import { EVIDENCE, HINTS, campLetter, createCampRun } from '../src/core/modes/forest-camp';

it('营地便条、五步提示和两条路线的回信都有离线音频', () => {
  expect(campClip(EVIDENCE.note.text)).toBeTruthy();
  for (const hint of Object.values(HINTS)) {
    for (const line of hint.levels) expect(campClip(line), line).toBeTruthy();
  }
  const t = createCampRun().transport;
  for (const route of ['boat', 'basket'] as const) {
    for (const done of [false, true]) {
      const line = campLetter({ ...t, mainRoute: route, commissionDone: done });
      expect(campClip(line), line).toBeTruthy();
    }
  }
  expect(campClip('未知句子')).toBeUndefined();
});
