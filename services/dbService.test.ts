// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ApiError, dbService, loadReviewQuestions } from './dbService';

function backendFixture<T>(name: string): T {
  return JSON.parse(readFileSync(join(process.cwd(), 'services/fixtures/backend-contract', `${name}.json`), 'utf8')) as T;
}

function responder(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: status < 400,
    status,
    json: async () => body,
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  dbService.clearAdminAuth();
});

describe('dbService – erros da API', () => {
  it('expõe status e código do backend em ApiError', async () => {
    responder(429, { error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again later.' } });
    const erro = await dbService.generateOTP('a@empresa.com').catch(e => e);
    expect(erro).toBeInstanceOf(ApiError);
    expect(erro).toMatchObject({ status: 429, code: 'RATE_LIMITED', message: 'Too many requests. Try again later.' });
  });

  it('extrai o tempo mínimo restante de EXAM_TOO_EARLY', async () => {
    const fixture = backendFixture<{ error: Record<string, unknown> }>('exam-too-early-409');
    responder(409, fixture);
    const erro = await dbService.saveResult({ userId: 'u1', exam: 'Exam', answers: [] }).catch(e => e);
    expect(erro).toBeInstanceOf(ApiError);
    expect(erro).toMatchObject({ status: 409, code: 'EXAM_TOO_EARLY', message: 'Exam cannot be submitted yet', remainingSeconds: 1 });
    expect(fixture.error).toEqual({
      code: 'EXAM_TOO_EARLY',
      message: 'Exam cannot be submitted yet',
      minActiveSeconds: 540,
      activeSeconds: 539,
      remainingSeconds: 1,
    });
  });

  it('aceita remainingSeconds direto quando o backend o fornece', async () => {
    responder(409, { error: { code: 'EXAM_TOO_EARLY', message: 'Too early', remainingSeconds: 12 } });
    const erro = await dbService.saveResult({ userId: 'u1', exam: 'Exam', answers: [] }).catch(e => e);
    expect(erro.remainingSeconds).toBe(12);
  });

  it('preserva o contrato reviewAvailable/reason do backend para revisão indisponível', async () => {
    responder(200, { data: [], reviewAvailable: false, reason: 'LOW_EFFORT' });
    await expect(dbService.getAnsweredQuestions('u1', 'Exam')).resolves.toEqual({
      questions: [], reviewAvailable: false, reason: 'LOW_EFFORT',
    });
  });

  it.each([
    ['review-low-effort', 'LOW_EFFORT'],
    ['review-expired', 'EXPIRED'],
    ['review-no-result', 'NO_RESULT'],
  ])('interpreta a fixture exata de revisão indisponível (%s)', async (fixtureName, reason) => {
    const fixture = backendFixture<{ data: unknown[]; reviewAvailable: boolean; reason: string }>(fixtureName);
    responder(200, fixture);
    await expect(dbService.getAnsweredQuestions(`u-fixture-${reason}`, 'P')).resolves.toEqual({
      questions: [], reviewAvailable: false, reason,
    });
  });

  it('interpreta o corpo de revisão disponível emitido pelo backend', async () => {
    const fixture = backendFixture<{ data: Array<{ _id: string }>; reviewAvailable: boolean }>('review-available');
    responder(200, fixture);
    const review = await dbService.getAnsweredQuestions('u-fixture-available', 'P');
    expect(review.reviewAvailable).toBe(true);
    expect(review.questions.map(({ _id }) => _id)).toEqual([
      '000000000000000000000001',
      '000000000000000000000002',
    ]);
  });

  it.each([403, 404, 409])('loadReviewQuestions devolve revisão vazia em HTTP %i', async (status) => {
    responder(status, { error: { code: 'REVIEW_UNAVAILABLE', message: 'Review unavailable' } });
    await expect(loadReviewQuestions('user-review-' + status, 'Exam')).resolves.toEqual({
      questions: [], reviewAvailable: false,
    });
  });

  it('mantém compatibilidade com a resposta antiga em lista simples', async () => {
    responder(200, [{ _id: 'q1' }]);
    await expect(dbService.getAnsweredQuestions('u-legacy', 'Exam')).resolves.toEqual({
      questions: [{ _id: 'q1' }], reviewAvailable: true,
    });
  });

  it('carrega sequencialmente todas as páginas de listAll enquanto hasMore for true', async () => {
    dbService.setAdminAuth('admin@databricks.com', '123456', 'admin-token');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: [{ _id: 'q1' }], total: 501, page: 1, pageSize: 500, hasMore: true }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: [{ _id: 'q2' }], total: 501, page: 2, pageSize: 500, hasMore: false }) });
    vi.stubGlobal('fetch', fetchMock);

    await expect(dbService.listAllQuestionsForExam('Exam P')).resolves.toEqual([{ _id: 'q1' }, { _id: 'q2' }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toContain('page=1&pageSize=500');
    expect(fetchMock.mock.calls[1][0]).toContain('page=2&pageSize=500');
  });

  it('mantém compatibilidade com listAll sem hasMore e com o formato antigo de array', async () => {
    dbService.setAdminAuth('admin@databricks.com', '123456', 'admin-token');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: [{ _id: 'q1' }], total: 900, page: 1, pageSize: 500 }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => [{ _id: 'legacy' }] });
    vi.stubGlobal('fetch', fetchMock);

    await expect(dbService.listAllQuestionsForExam('Exam')).resolves.toEqual([{ _id: 'q1' }]);
    await expect(dbService.listAllQuestionsForExam('Legacy')).resolves.toEqual([{ _id: 'legacy' }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('domínio não liberado chega como FORBIDDEN', async () => {
    responder(403, { error: { code: 'FORBIDDEN', message: 'Email domain is not allowed' } });
    const erro = await dbService.generateOTP('a@uberip.com').catch(e => e);
    expect(erro.code).toBe('FORBIDDEN');
  });

  it('sessão inválida descarta o token guardado', async () => {
    sessionStorage.setItem('sessionToken', 'velho');
    responder(401, { error: { code: 'SESSION_INVALID', message: 'Session invalid' } });
    await dbService.getCurrentUser().catch(() => undefined);
    expect(localStorage.getItem('sessionToken')).toBeNull();
    expect(sessionStorage.getItem('sessionToken')).toBeNull();
  });

  it('remove a sessão legada de localStorage ao consultar autenticação', () => {
    localStorage.setItem('sessionToken', 'token-legado');
    expect(dbService.hasSession()).toBe(false);
    expect(localStorage.getItem('sessionToken')).toBeNull();
  });

  it('guarda o token de aluno apenas em sessionStorage', async () => {
    responder(200, { data: { valid: true, token: 'token-sessao' } });
    await dbService.validateOTP('aluno@example.com', '123456');
    expect(sessionStorage.getItem('sessionToken')).toBe('token-sessao');
    expect(localStorage.getItem('sessionToken')).toBeNull();
  });

  it('mantém o token de admin em memória e prioriza Authorization', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: { success: true } }) });
    vi.stubGlobal('fetch', fetchMock);
    dbService.setAdminAuth('admin@databricks.com', '123456', 'admin-bearer');
    await dbService.addDomain('example.com', 'admin@databricks.com', 'Example');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer admin-bearer');
    expect(fetchMock.mock.calls[0][1].headers['X-Admin-Otp']).toBeUndefined();
  });

  it('não persiste o token de admin curto junto à sessão longa do aluno', async () => {
    responder(200, { data: { valid: true, token: 'token-aluno', adminToken: 'token-admin-curto' } });
    const result = await dbService.validateOTP('admin@databricks.com', '123456', { admin: true });
    expect(result.adminToken).toBe('token-admin-curto');
    expect(sessionStorage.getItem('sessionToken')).toBeNull();
  });

  it('usa os headers de OTP antigos enquanto o backend não emite adminToken', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: { success: true } }) });
    vi.stubGlobal('fetch', fetchMock);
    dbService.setAdminAuth('admin@databricks.com', '654321');
    await dbService.addDomain('example.com', 'admin@databricks.com', 'Example');
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
      'X-Admin-Email': 'admin@databricks.com',
      'X-Admin-Otp': '654321',
    });
  });

  it('não existe mais consulta pública de domínio', () => {
    expect((dbService as Record<string, unknown>).checkDomain).toBeUndefined();
  });
});
