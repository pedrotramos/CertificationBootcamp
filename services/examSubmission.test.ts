import { describe, expect, it } from 'vitest';
import { canRetryEarlySubmission, earlySubmissionDeadline, earlySubmissionWaitMessage, secondsUntilEarlySubmissionDeadline } from './examSubmission';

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

  it('counts down from a deadline so delayed interval ticks do not accumulate drift', () => {
    const deadline = earlySubmissionDeadline(10, 1_000);
    expect(deadline).toBe(11_000);
    expect(secondsUntilEarlySubmissionDeadline(deadline!, 4_100)).toBe(7);
    expect(secondsUntilEarlySubmissionDeadline(deadline!, 10_100)).toBe(1);
    expect(secondsUntilEarlySubmissionDeadline(deadline!, 11_100)).toBe(0);
  });
});
