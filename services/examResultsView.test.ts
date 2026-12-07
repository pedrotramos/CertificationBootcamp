import { describe, expect, it } from 'vitest';
import type { ExamResult, Question } from '../types';
import { prepareExamResultsView } from './examResultsView';

function result(overrides: Partial<ExamResult> = {}): ExamResult {
  return {
    userId: 'user-1',
    timestamp: new Date('2026-12-07T12:00:00Z'),
    score: 6,
    totalQuestions: 10,
    exam: 'Exam',
    answers: [],
    ...overrides,
  };
}

function question(id: string): Question {
  return {
    _id: { toString: () => id } as Question['_id'],
    enunciado: '<p>Question text</p>',
    options: [],
    category: 'Category',
    exam: 'Exam',
  };
}

describe('prepareExamResultsView', () => {
  it('preserves the score and reports an unavailable low-effort review with no answers', () => {
    const view = prepareExamResultsView(result({ reviewAvailable: false, reason: 'LOW_EFFORT' }), []);
    expect(view.percentage).toBe(60);
    expect(view.items).toEqual([]);
    expect(view.unavailableMessage).toContain('Revisão indisponível');
  });

  it('shows a generic unavailable message when the review endpoint returns an empty list', () => {
    const view = prepareExamResultsView(result(), []);
    expect(view.percentage).toBe(60);
    expect(view.unavailableMessage).toBe('Revisão indisponível.');
  });

  it('filters answers with no matching question and never includes an undefined question', () => {
    const view = prepareExamResultsView(result({
      answers: [
        { questionId: 'missing', selectedOptionId: 'a', isCorrect: false, category: 'A' },
        { questionId: 'present', selectedOptionId: 'b', isCorrect: true, category: 'B' },
      ],
    }), [question('present')]);
    expect(view.unavailableMessage).toBeNull();
    expect(view.items).toHaveLength(1);
    expect(view.items[0].question.enunciado).toBe('<p>Question text</p>');
  });

  it('reports expired reviews without trying to render cached questions', () => {
    const view = prepareExamResultsView(result({
      expired: true,
      answers: [{ questionId: 'present', selectedOptionId: '', isCorrect: false, category: 'A' }],
    }), [question('present')]);
    expect(view.unavailableMessage).toContain('Revisão indisponível');
    expect(view.items).toEqual([]);
  });

  it('shows the backend NO_RESULT reason instead of a generic message', () => {
    const view = prepareExamResultsView(result({ reviewAvailable: false, reason: 'NO_RESULT' }), []);
    expect(view.unavailableMessage).toBe('Revisão indisponível: nenhum resultado foi encontrado para esta tentativa.');
  });

  it('preserves the grade and shows the support message when review exceeds the response limit', () => {
    const view = prepareExamResultsView(result({
      reviewAvailable: false,
      reviewUnavailableMessage: 'Conteúdo temporariamente indisponível, avise o suporte.',
    }), []);
    expect(view.percentage).toBe(60);
    expect(view.items).toEqual([]);
    expect(view.unavailableMessage).toBe('Conteúdo temporariamente indisponível, avise o suporte.');
  });

  it('preserves omitted image flags for the results renderer when image URLs are absent', () => {
    const omittedQuestion = question('q-omitted');
    omittedQuestion.enunciadoImageOmitted = true;
    omittedQuestion.options = [{ id: 'a', text: 'Option', imageOmitted: true }];
    const view = prepareExamResultsView(result({
      answers: [{ questionId: 'q-omitted', selectedOptionId: 'a', isCorrect: false, category: 'A' }],
    }), [omittedQuestion]);

    expect(view.items[0].question.enunciadoImageOmitted).toBe(true);
    expect(view.items[0].question.options[0].imageOmitted).toBe(true);
  });
});
