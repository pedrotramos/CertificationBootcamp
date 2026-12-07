import type { ExamResult, Question } from '../types';

export interface ExamReviewItem {
  answer: ExamResult['answers'][number];
  question: Question;
  index: number;
}

export function prepareExamResultsView(result: ExamResult, questions: Question[]) {
  const answers = Array.isArray(result.answers) ? result.answers : [];
  const questionById = new Map(
    questions
      .filter((question) => question?._id != null)
      .map((question) => [question._id!.toString(), question]),
  );
  const matchedItems = answers.flatMap((answer, index) => {
    const question = questionById.get(answer.questionId);
    return question ? [{ answer, question, index }] : [];
  });
  const reviewUnavailable = result.reviewAvailable === false || result.expired === true || matchedItems.length === 0;
  const reason = (result.reason ?? result.reviewReason ?? '').toUpperCase();
  const unavailableMessage = !reviewUnavailable
    ? null
    : result.reviewUnavailableMessage ?? (result.expired || reason === 'EXPIRED'
      ? 'Revisão indisponível: o tempo da prova expirou.'
      : reason === 'LOW_EFFORT'
        ? 'Revisão indisponível: esta tentativa não liberou o gabarito.'
        : reason === 'NO_RESULT'
          ? 'Revisão indisponível: nenhum resultado foi encontrado para esta tentativa.'
        : 'Revisão indisponível.');
  const totalQuestions = Number.isFinite(result.totalQuestions) && result.totalQuestions > 0
    ? result.totalQuestions
    : 0;
  const score = Number.isFinite(result.score) ? result.score : 0;

  return {
    percentage: totalQuestions > 0 ? Math.round((score / totalQuestions) * 100) : 0,
    items: reviewUnavailable ? [] : matchedItems,
    unavailableMessage,
  };
}
