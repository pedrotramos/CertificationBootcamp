import { describe, expect, it } from 'vitest';
import { canRetryEarlySubmission, earlySubmissionWaitMessage } from './examSubmission';

describe('EXAM_TOO_EARLY feedback', () => {
  it('shows the remaining time and confirms answers were preserved', () => {
    expect(earlySubmissionWaitMessage(61)).toBe('Você poderá reenviar a prova em 01:01. Suas respostas foram mantidas.');
    expect(canRetryEarlySubmission(61)).toBe(false);
  });

  it('permits retry when the minimum has elapsed', () => {
    expect(earlySubmissionWaitMessage(0)).toContain('você pode reenviar');
    expect(canRetryEarlySubmission(0)).toBe(true);
  });

  it('shows a clear fallback and keeps retry available when the server omits time remaining', () => {
    expect(earlySubmissionWaitMessage(null)).toContain('servidor não informou o tempo restante');
    expect(canRetryEarlySubmission(null)).toBe(true);
  });
});
