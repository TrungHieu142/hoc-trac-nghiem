import { describe, expect, it } from 'vitest';
import { applyAnswer, GRADUATE_STREAK, isConfidentWrong, mapRating, newLearningState, Rating } from './scheduler';
import { FAR_FUTURE } from '../constants';

const opts = { retention: 0.9, fastSeconds: 8, updateFsrs: true, learning: true };

describe('mapRating – ánh xạ đúng/sai + mức tự tin sang điểm FSRS', () => {
  it('sai luôn là Again', () => {
    expect(mapRating(false, 'sure', 1000, 8)).toBe(Rating.Again);
    expect(mapRating(false, 'guess', 1000, 8)).toBe(Rating.Again);
    expect(mapRating(false, null, 1000, 8)).toBe(Rating.Again);
  });
  it('đúng + đoán bừa = Hard', () => expect(mapRating(true, 'guess', 1000, 8)).toBe(Rating.Hard));
  it('đúng + phân vân = Good', () => expect(mapRating(true, 'unsure', 1000, 8)).toBe(Rating.Good));
  it('đúng + chắc chắn + nhanh = Easy', () => expect(mapRating(true, 'sure', 5000, 8)).toBe(Rating.Easy));
  it('đúng + chắc chắn + chậm = Good', () => expect(mapRating(true, 'sure', 12000, 8)).toBe(Rating.Good));
  it('không hỏi mức tự tin: đúng = Good', () => expect(mapRating(true, null, 1000, 8)).toBe(Rating.Good));
  it('sai + chắc chắn = tự tin nhưng sai', () => {
    expect(isConfidentWrong(false, 'sure')).toBe(true);
    expect(isConfidentWrong(false, 'unsure')).toBe(false);
    expect(isConfidentWrong(true, 'sure')).toBe(false);
  });
});

describe('applyAnswer – giai đoạn học mới và FSRS', () => {
  const now = new Date('2026-01-01T08:00:00');

  it(`chỉ tốt nghiệp khi đúng ${GRADUATE_STREAK} lần liên tiếp`, () => {
    let s = newLearningState(1, 1);
    s = applyAnswer(s, { correct: true, confidence: 'sure', ms: 2000 }, { ...opts, now });
    expect(s.graduated).toBe(0);
    expect(s.due).toBe(FAR_FUTURE);
    s = applyAnswer(s, { correct: false, confidence: 'unsure', ms: 2000 }, { ...opts, now });
    expect(s.streak).toBe(0);
    expect(s.wrongCount).toBe(1);
    s = applyAnswer(s, { correct: true, confidence: 'unsure', ms: 2000 }, { ...opts, now });
    expect(s.graduated).toBe(0);
    s = applyAnswer(s, { correct: true, confidence: 'unsure', ms: 2000 }, { ...opts, now });
    expect(s.graduated).toBe(1);
    expect(s.due).toBeLessThan(FAR_FUTURE);
    expect(s.reps).toBe(1);
  });

  it('gắn cờ tự tin nhưng sai, gỡ cờ khi trả lời đúng chắc chắn', () => {
    let s = newLearningState(1, 1);
    s = applyAnswer(s, { correct: false, confidence: 'sure', ms: 2000 }, { ...opts, now });
    expect(s.confidentWrong).toBe(1);
    s = applyAnswer(s, { correct: true, confidence: 'sure', ms: 2000 }, { ...opts, now });
    expect(s.confidentWrong).toBe(0);
  });

  it('câu đã tốt nghiệp: Easy hẹn lâu hơn Hard, Again làm tăng lapses', () => {
    let s = newLearningState(1, 1);
    for (let i = 0; i < 2; i++) s = applyAnswer(s, { correct: true, confidence: 'unsure', ms: 2000 }, { ...opts, now });
    const later = new Date(s.due + 1000);
    const easy = applyAnswer(s, { correct: true, confidence: 'sure', ms: 1000 }, { ...opts, now: later });
    const hard = applyAnswer(s, { correct: true, confidence: 'guess', ms: 1000 }, { ...opts, now: later });
    expect(easy.due).toBeGreaterThan(hard.due);
    let r = applyAnswer(easy, { correct: true, confidence: 'unsure', ms: 1000 }, { ...opts, now: new Date(easy.due + 1000) });
    r = applyAnswer(r, { correct: false, confidence: 'unsure', ms: 1000 }, { ...opts, now: new Date(r.due + 1000) });
    expect(r.lapses).toBe(1);
  });

  it('chế độ luyện tập không đổi lịch FSRS', () => {
    const s = newLearningState(1, 1);
    const r = applyAnswer(s, { correct: false, confidence: null, ms: 1000 }, { ...opts, updateFsrs: false, now });
    expect(r.due).toBe(s.due);
    expect(r.wrongCount).toBe(1);
  });
});
