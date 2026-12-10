// 合作演出调度器：延时回调可以随暂停冻结，恢复后按剩余时间继续。
// 只负责时间轴，不碰 DOM；浏览器与单测各自注入定时器实现。

export interface CoopFxTimer {
  now(): number;
  setTimeout(fn: () => void, ms: number): number;
  clearTimeout(id: number): void;
}

interface CoopFxTask {
  id: number;
  due: number;
  fn: () => void;
}

export class CoopFxScheduler {
  private readonly tasks = new Set<CoopFxTask>();
  private paused = false;
  private pausedAt = 0;
  private disposed = false;

  constructor(private readonly timer: CoopFxTimer) {}

  schedule(fn: () => void, delayMs: number): void {
    if (this.disposed) return;
    const delay = Math.max(0, delayMs);
    const task: CoopFxTask = { id: 0, due: this.timer.now() + delay, fn };
    this.tasks.add(task);
    if (!this.paused) this.arm(task, delay);
  }

  /** 冻结所有尚未执行的回调；已经触发过的回调不受影响。 */
  pause(): void {
    if (this.paused || this.disposed) return;
    this.paused = true;
    this.pausedAt = this.timer.now();
    this.tasks.forEach(task => this.disarm(task));
  }

  /** 恢复队列，返回本次暂停时长，供调用方顺延自己的绝对时间轴。 */
  resume(): number {
    if (!this.paused || this.disposed) return 0;
    const now = this.timer.now();
    const pausedMs = Math.max(0, now - this.pausedAt);
    this.paused = false;
    this.tasks.forEach(task => {
      const remaining = Math.max(0, task.due - this.pausedAt);
      task.due = now + remaining;
      this.arm(task, remaining);
    });
    return pausedMs;
  }

  dispose(): void {
    this.disposed = true;
    this.tasks.forEach(task => this.disarm(task));
    this.tasks.clear();
  }

  private arm(task: CoopFxTask, delay: number): void {
    task.id = this.timer.setTimeout(() => {
      this.tasks.delete(task);
      if (!this.disposed) task.fn();
    }, Math.max(0, delay));
  }

  private disarm(task: CoopFxTask): void {
    if (!task.id) return;
    this.timer.clearTimeout(task.id);
    task.id = 0;
  }
}
