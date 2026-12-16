/** Kế hoạch học: học hết bộ đề trong N ngày */

export interface StudyPlan {
  /** Ngày cuối cùng (YYYY-MM-DD), tính cả ngày này */
  endDay: string;
  /** Số ngày cuối dành để ôn tổng, không học câu mới */
  reviewDays: number;
  createdAt: number;
}

const DAY = 86_400_000;

function parseDay(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(day: string, n: number): string {
  return new Date(parseDay(day) + n * DAY).toISOString().slice(0, 10);
}

/** Số ngày từ `from` đến `to`, tính cả hai đầu (cùng ngày = 1) */
export function daysBetweenInclusive(from: string, to: string): number {
  return Math.round((parseDay(to) - parseDay(from)) / DAY) + 1;
}

export function formatDay(day: string): string {
  const [y, m, d] = day.split('-');
  return `${d}/${m}/${y}`;
}

export interface PlanQuota {
  /** Số ngày còn lại, tính cả hôm nay (≤ 0: đã quá hạn) */
  daysLeft: number;
  /** Số ngày còn lại dành cho học câu mới */
  learnDaysLeft: number;
  /** Số câu mới cần học hôm nay (cả phần đã học hôm nay) */
  perDay: number;
  /** Số câu mới còn phải học hôm nay */
  leftToday: number;
  /** Đang trong giai đoạn ôn tổng cuối kỳ */
  reviewPhase: boolean;
  overdue: boolean;
}

/**
 * Tính chỉ tiêu câu mới hôm nay.
 * Tính lại mỗi ngày theo số câu còn lại, nên nếu hôm trước học dư thì hôm sau nhẹ hơn
 * và nếu bỏ một ngày thì phần thiếu được chia đều cho những ngày còn lại.
 * @param untouched số câu chưa học lần nào (tại thời điểm hiện tại)
 * @param introducedToday số câu mới đã học hôm nay
 */
export function computeQuota(plan: StudyPlan, today: string, untouched: number, introducedToday: number): PlanQuota {
  const daysLeft = daysBetweenInclusive(today, plan.endDay);
  const remainingAtStart = untouched + introducedToday;
  const learnDaysLeft = daysLeft - plan.reviewDays;
  const overdue = daysLeft <= 0;
  const reviewPhase = !overdue && learnDaysLeft <= 0;
  // Quá hạn hoặc đã sang giai đoạn ôn mà vẫn còn câu chưa học: dồn hết vào hôm nay
  const perDay = learnDaysLeft >= 1 ? Math.ceil(remainingAtStart / learnDaysLeft) : remainingAtStart;
  return {
    daysLeft,
    learnDaysLeft: Math.max(0, learnDaysLeft),
    perDay,
    leftToday: Math.min(untouched, Math.max(0, perDay - introducedToday)),
    reviewPhase,
    overdue,
  };
}

/** Xem trước kế hoạch khi người dùng nhập số ngày */
export function previewPlan(untouched: number, days: number, reviewDays: number) {
  const learnDays = Math.max(1, days - reviewDays);
  const perDay = Math.ceil(untouched / learnDays);
  const daysNeeded = perDay > 0 ? Math.ceil(untouched / perDay) : 0;
  return { learnDays, perDay, daysNeeded };
}
