import type { StudyPlan } from './lib/plan';

export interface Deck {
  id?: number;
  name: string;
  description: string;
  color: string;
  createdAt: number;
  tags: string[];
  /** Kế hoạch học hết bộ đề trước một ngày */
  plan?: StudyPlan;
}

export interface Option {
  text: string;
  /** Giữ cố định vị trí khi xáo (vd: "Tất cả các đáp án trên") */
  fixed?: boolean;
}

export interface Question {
  id?: number;
  deckId: number;
  text: string;
  options: Option[];
  /** Chỉ số (0-based) các đáp án đúng */
  correct: number[];
  explanation: string;
  tags: string[];
  starred: 0 | 1;
  flagged: 0 | 1;
  /** Khóa chuẩn hóa để phát hiện trùng */
  normText: string;
  /** Văn bản không dấu, chữ thường để tìm kiếm */
  searchText: string;
  createdAt: number;
}

export type Confidence = 'sure' | 'unsure' | 'guess';

export interface ReviewState {
  questionId: number;
  deckId: number;
  /** 0 = đang trong giai đoạn "Học mới", 1 = đã tốt nghiệp sang lịch FSRS */
  graduated: 0 | 1;
  /** Số lần đúng liên tiếp */
  streak: number;
  wrongCount: number;
  lastWrongAt: number;
  confidentWrong: 0 | 1;
  // --- FSRS card ---
  due: number;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: number;
}

export type StudyMode = 'smart' | 'learn' | 'review' | 'recall' | 'wrong' | 'interleave' | 'ids' | 'exam';

export interface ReviewLogEntry {
  id?: number;
  questionId: number;
  deckId: number;
  at: number;
  day: string;
  correct: 0 | 1;
  confidence: Confidence | null;
  ms: number;
  mode: StudyMode;
  /** 1 = lần đầu trả lời câu này */
  isNew?: 0 | 1;
}

export interface DailyStat {
  day: string;
  count: number;
  correct: number;
  newCount: number;
  reviewCount: number;
  ms: number;
}

export interface Meta {
  key: string;
  value: unknown;
}
