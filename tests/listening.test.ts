import { describe, expect, it, vi } from 'vitest';
import { ListeningQueue } from '../src/audio/listening';

describe('共用扬声器', () => {
  it('依次首播，新题先于重听，丢弃重复和过期请求', () => {
    const played: string[] = [];
    let end: (ok: boolean) => void = () => {};
    const cancel = vi.fn();
    const queue = new ListeningQueue((word, finish) => {
      played.push(word);
      end = finish;
      return cancel;
    });
    const finish = vi.fn();
    const add = (id: number, replay: boolean) => queue.add({ id, replay, word: String(id), start() {}, finish });
    add(1, false);
    add(2, true);
    add(2, true);
    add(3, false);
    end(true);
    expect(played).toEqual(['1', '3']);
    const stale = end;
    queue.remove(3);
    expect(played).toEqual(['1', '3', '2']);
    stale(true);
    expect(finish).toHaveBeenCalledTimes(1);
    queue.remove();
    end(true);
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(finish).toHaveBeenCalledTimes(1);
  });
});
