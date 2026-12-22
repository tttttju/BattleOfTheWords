import { describe, expect, it } from 'vitest';
import { CoopFxScheduler, type CoopFxTimer } from '../src/core/battle/coop-fx';

class FakeClock implements CoopFxTimer {
  private current = 0;
  private nextId = 1;
  private readonly timers = new Map<number, { at: number; fn: () => void }>();

  now(): number {
    return this.current;
  }

  setTimeout(fn: () => void, ms: number): number {
    const id = this.nextId++;
    this.timers.set(id, { at: this.current + Math.max(0, ms), fn });
    return id;
  }

  clearTimeout(id: number): void {
    this.timers.delete(id);
  }

  advance(ms: number): void {
    const target = this.current + ms;
    for (;;) {
      let nextId = 0;
      let nextAt = Number.POSITIVE_INFINITY;
      this.timers.forEach((timer, id) => {
        if (timer.at <= target && timer.at < nextAt) {
          nextId = id;
          nextAt = timer.at;
        }
      });
      if (!nextId) break;
      const timer = this.timers.get(nextId)!;
      this.timers.delete(nextId);
      this.current = Math.max(this.current, timer.at);
      timer.fn();
    }
    this.current = target;
  }

  get pending(): number {
    return this.timers.size;
  }
}

describe('合作演出调度器', () => {
  it('暂停冻结已排队的回调，恢复后按剩余时间继续', () => {
    const clock = new FakeClock();
    const scheduler = new CoopFxScheduler(clock);
    const calls: string[] = [];
    scheduler.schedule(() => calls.push('impact'), 100);
    clock.advance(40);
    scheduler.pause();
    clock.advance(1000);
    expect(calls).toEqual([]);
    expect(scheduler.resume()).toBe(1000);
    clock.advance(59);
    expect(calls).toEqual([]);
    clock.advance(1);
    expect(calls).toEqual(['impact']);
  });

  it('暂停期间触发的嵌套清理回调也会跟着冻结', () => {
    const clock = new FakeClock();
    const scheduler = new CoopFxScheduler(clock);
    const calls: string[] = [];
    scheduler.schedule(() => {
      calls.push('impact');
      scheduler.schedule(() => calls.push('cleanup'), 200);
    }, 50);
    clock.advance(50);
    expect(calls).toEqual(['impact']);
    scheduler.pause();
    clock.advance(500);
    expect(calls).toEqual(['impact']);
    scheduler.resume();
    clock.advance(199);
    expect(calls).toEqual(['impact']);
    clock.advance(1);
    expect(calls).toEqual(['impact', 'cleanup']);
  });

  it('重复暂停不会重置暂停起点', () => {
    const clock = new FakeClock();
    const scheduler = new CoopFxScheduler(clock);
    scheduler.schedule(() => {}, 100);
    clock.advance(20);
    scheduler.pause();
    clock.advance(100);
    scheduler.pause();
    clock.advance(100);
    expect(scheduler.resume()).toBe(200);
  });

  it('dispose 后不再执行任何回调', () => {
    const clock = new FakeClock();
    const scheduler = new CoopFxScheduler(clock);
    const calls: string[] = [];
    scheduler.schedule(() => calls.push('late'), 100);
    clock.advance(50);
    scheduler.dispose();
    clock.advance(1000);
    expect(calls).toEqual([]);
    expect(clock.pending).toBe(0);
  });
});
