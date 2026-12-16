import { describe, expect, test } from 'vitest';
import { addDays, computeQuota, daysBetweenInclusive, previewPlan, type StudyPlan } from './plan';

const plan = (endDay: string, reviewDays = 0): StudyPlan => ({ endDay, reviewDays, createdAt: 0 });

describe('kế hoạch học', () => {
  test('330 câu trong 12 ngày = 28 câu/ngày', () => {
    expect(previewPlan(330, 12, 0).perDay).toBe(28);
    const end = addDays('2026-12-16', 11);
    expect(end).toBe('2026-12-27');
    expect(daysBetweenInclusive('2026-12-16', end)).toBe(12);
    const q = computeQuota(plan(end), '2026-12-16', 330, 0);
    expect(q).toMatchObject({ daysLeft: 12, perDay: 28, leftToday: 28, overdue: false });
  });

  test('chỉ tiêu không đổi trong ngày khi đã học một phần', () => {
    const q = computeQuota(plan('2026-12-27'), '2026-12-16', 320, 10);
    expect(q.perDay).toBe(28);
    expect(q.leftToday).toBe(18);
  });

  test('bỏ một ngày thì chia lại cho các ngày còn lại', () => {
    // ngày 2 bị bỏ, sang ngày 3 còn 302 câu, 10 ngày
    const q = computeQuota(plan('2026-12-27'), '2026-12-18', 302, 0);
    expect(q.daysLeft).toBe(10);
    expect(q.perDay).toBe(31);
  });

  test('dành ngày cuối để ôn tổng', () => {
    expect(previewPlan(330, 12, 2).perDay).toBe(33);
    const q = computeQuota(plan('2026-12-27', 2), '2026-12-26', 0, 0);
    expect(q.reviewPhase).toBe(true);
    expect(q.leftToday).toBe(0);
  });

  test('quá hạn thì dồn hết câu còn lại', () => {
    const q = computeQuota(plan('2026-12-10'), '2026-12-16', 40, 0);
    expect(q.overdue).toBe(true);
    expect(q.leftToday).toBe(40);
  });

  test('học hết rồi thì không còn chỉ tiêu', () => {
    const q = computeQuota(plan('2026-12-27'), '2026-12-20', 0, 5);
    expect(q.leftToday).toBe(0);
  });
});
