import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade, type State } from 'ts-fsrs';
import type { Confidence, ReviewState } from '../../types';
import { FAR_FUTURE } from '../constants';

export { Rating };

/**
 * Ánh xạ kết quả trả lời + mức tự tin sang điểm FSRS.
 * - Sai → Again
 * - Đúng + Đoán bừa → Hard
 * - Đúng + Phân vân → Good
 * - Đúng + Chắc chắn + nhanh → Easy (chậm → Good)
 * - Không hỏi mức tự tin: Đúng → Good
 */
export function mapRating(
  correct: boolean,
  confidence: Confidence | null,
  ms: number,
  fastSeconds: number,
): Grade {
  if (!correct) return Rating.Again;
  if (confidence === 'guess') return Rating.Hard;
  if (confidence === 'unsure') return Rating.Good;
  if (confidence === 'sure') return ms <= fastSeconds * 1000 ? Rating.Easy : Rating.Good;
  return Rating.Good;
}

/** Sai nhưng đã chọn "Chắc chắn" → cần ưu tiên sửa (hiệu ứng hypercorrection) */
export function isConfidentWrong(correct: boolean, confidence: Confidence | null): boolean {
  return !correct && confidence === 'sure';
}

/** Số lần đúng liên tiếp cần để "tốt nghiệp" giai đoạn học mới */
export const GRADUATE_STREAK = 2;

let cached: { retention: number; f: ReturnType<typeof fsrs> } | null = null;
function scheduler(retention: number) {
  if (!cached || cached.retention !== retention) {
    cached = {
      retention,
      f: fsrs(generatorParameters({ request_retention: retention, enable_fuzz: true, maximum_interval: 3650 })),
    };
  }
  return cached.f;
}

export function stateToCard(s: ReviewState): Card {
  return {
    due: new Date(s.due),
    stability: s.stability,
    difficulty: s.difficulty,
    scheduled_days: s.scheduled_days,
    learning_steps: s.learning_steps,
    reps: s.reps,
    lapses: s.lapses,
    state: s.state as State,
    last_review: s.last_review ? new Date(s.last_review) : undefined,
  };
}

function cardFields(c: Card) {
  return {
    due: c.due.getTime(),
    stability: c.stability,
    difficulty: c.difficulty,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: c.last_review ? c.last_review.getTime() : 0,
  };
}

export function newLearningState(questionId: number, deckId: number): ReviewState {
  const c = createEmptyCard(new Date());
  return {
    questionId,
    deckId,
    graduated: 0,
    streak: 0,
    wrongCount: 0,
    lastWrongAt: 0,
    confidentWrong: 0,
    ...cardFields(c),
    due: FAR_FUTURE,
  };
}

export interface AnswerInput {
  correct: boolean;
  confidence: Confidence | null;
  ms: number;
}

export interface ScheduleOptions {
  retention: number;
  fastSeconds: number;
  /** Có cập nhật lịch FSRS không (false với chế độ luyện tập/thi) */
  updateFsrs: boolean;
  /** Chế độ học mới: chỉ chuyển sang FSRS khi đúng đủ GRADUATE_STREAK lần liên tiếp */
  learning: boolean;
  now?: Date;
}

/** Tính trạng thái mới của một câu sau khi trả lời (hàm thuần, dễ test) */
export function applyAnswer(prev: ReviewState, ans: AnswerInput, opt: ScheduleOptions): ReviewState {
  const now = opt.now ?? new Date();
  const next: ReviewState = { ...prev };
  next.streak = ans.correct ? prev.streak + 1 : 0;
  if (!ans.correct) {
    next.wrongCount = prev.wrongCount + 1;
    next.lastWrongAt = now.getTime();
  }
  if (isConfidentWrong(ans.correct, ans.confidence)) next.confidentWrong = 1;
  else if (ans.correct && ans.confidence === 'sure') next.confidentWrong = 0;

  if (!opt.updateFsrs) return next;
  const grade = mapRating(ans.correct, ans.confidence, ans.ms, opt.fastSeconds);
  const f = scheduler(opt.retention);

  if (prev.graduated === 0) {
    if (opt.learning && next.streak < GRADUATE_STREAK) return next;
    if (!opt.learning && !ans.correct) return next;
    // Tốt nghiệp: tạo thẻ FSRS từ lần trả lời này
    const card = f.next(createEmptyCard(now), now, grade).card;
    return { ...next, ...cardFields(card), graduated: 1 };
  }
  const card = f.next(stateToCard(prev), now, grade).card;
  return { ...next, ...cardFields(card) };
}

export function formatInterval(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${Math.max(1, min)} phút`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} giờ`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d} ngày`;
  const mo = Math.round(d / 30);
  if (mo < 12) return `${mo} tháng`;
  return `${(d / 365).toFixed(1)} năm`;
}
