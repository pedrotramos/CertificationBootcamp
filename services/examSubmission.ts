export function earlySubmissionWaitMessage(remainingSeconds: number | null): string {
  if (remainingSeconds === null) {
    return 'Ainda não é possível enviar a prova. O servidor não informou o tempo restante; suas respostas foram mantidas. Tente reenviar em instantes.';
  }
  if (remainingSeconds <= 0) {
    return 'Tempo mínimo atingido. Suas respostas foram mantidas e você pode reenviar a prova agora.';
  }
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const display = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return `Você poderá reenviar a prova em ${display}. Suas respostas foram mantidas.`;
}

export function canRetryEarlySubmission(remainingSeconds: number | null): boolean {
  return remainingSeconds === null || remainingSeconds <= 0;
}

export function earlySubmissionDeadline(remainingSeconds: number | null, now = Date.now()): number | null {
  return remainingSeconds === null ? null : now + Math.max(0, remainingSeconds) * 1000;
}

export function secondsUntilEarlySubmissionDeadline(deadline: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
