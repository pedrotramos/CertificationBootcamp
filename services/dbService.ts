
import { User, Question, ExamResult, BrowseQuestionsResponse, AdminResultsDashboardData, SubmitResultPayload, ExamClock, ExamStatusInfo } from '../types';

const API_BASE_URL = (import.meta.env?.VITE_API_URL as string) || 'http://localhost:3001/api';

const API_TIMEOUT_MS = 20_000;

// Cache configuration
const CACHE_DURATION = 60 * 60 * 1000; // 1 hour in milliseconds
const CACHE_CLEANUP_INTERVAL = 15 * 60 * 1000; // Clean up every 15 minutes
const MAX_CACHE_SIZE = 100; // Maximum number of cache entries

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

export type ReviewUnavailableReason = 'LOW_EFFORT' | 'EXPIRED' | 'NO_RESULT';

export interface ReviewQuestionsResult {
  questions: Question[];
  reviewAvailable: boolean;
  reason?: ReviewUnavailableReason;
  unavailableMessage?: string;
}

export const RESPONSE_TOO_LARGE_USER_MESSAGE = 'Conteúdo temporariamente indisponível, avise o suporte.';

export function userFacingApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.code === 'RESPONSE_TOO_LARGE') return RESPONSE_TOO_LARGE_USER_MESSAGE;
  return error instanceof Error ? error.message : fallback;
}

const cache = new Map<string, CacheEntry<any>>();

// Cleanup function to remove expired entries
function cleanupCache(): void {
  const now = Date.now();
  const keysToDelete: string[] = [];

  for (const [key, entry] of cache.entries()) {
    const age = now - entry.timestamp;
    if (age > CACHE_DURATION) {
      keysToDelete.push(key);
    }
  }

  keysToDelete.forEach(key => cache.delete(key));

  // If cache is still too large, remove oldest entries
  if (cache.size > MAX_CACHE_SIZE) {
    const entries = Array.from(cache.entries())
      .sort((a, b) => a[1].timestamp - b[1].timestamp); // Sort by timestamp (oldest first)

    const entriesToRemove = entries.slice(0, cache.size - MAX_CACHE_SIZE);
    entriesToRemove.forEach(([key]) => cache.delete(key));
  }
}

// Start periodic cleanup
let cleanupInterval: number | null = null;

function startCacheCleanup(): void {
  if (cleanupInterval === null) {
    // Run cleanup immediately
    cleanupCache();
    // Then run cleanup every CACHE_CLEANUP_INTERVAL
    cleanupInterval = window.setInterval(cleanupCache, CACHE_CLEANUP_INTERVAL);
  }
}

// Initialize cleanup on module load
if (typeof window !== 'undefined') {
  startCacheCleanup();
}

function getCachedData<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;

  const now = Date.now();
  const age = now - entry.timestamp;

  if (age > CACHE_DURATION) {
    // Cache expired
    cache.delete(key);
    return null;
  }

  return entry.data as T;
}

function setCachedData<T>(key: string, data: T): void {
  cache.set(key, {
    data,
    timestamp: Date.now(),
  });

  // Cleanup if cache is getting too large
  if (cache.size > MAX_CACHE_SIZE) {
    cleanupCache();
  }
}

/** Extrai `data` de `{ "data": T }` ou devolve o corpo em bruto (legado). */
function unwrapApiBody<T>(body: unknown): T {
  if (body !== null && typeof body === 'object' && 'data' in body) {
    return (body as { data: T }).data;
  }
  return body as T;
}

function errorMessageFromBody(body: unknown, fallback: string): string {
  if (body !== null && typeof body === 'object' && 'error' in body) {
    const err = (body as { error: unknown }).error;
    if (typeof err === 'object' && err !== null && 'message' in err) {
      return String((err as { message: string }).message);
    }
    if (typeof err === 'string') return err;
  }
  return fallback;
}

/**
 * Normaliza lista de categorias (API devolve `string[]` em `data`).
 * Fallback: documentos de pergunta com campo `category`.
 */
function asDistinctCategoryList(data: unknown): string[] {
  const raw = Array.isArray(data) ? data : [];
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (rawStr: string) => {
    const s = rawStr.trim();
    if (!s) return;
    const k = s.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    out.push(s);
  };
  for (const item of raw) {
    if (typeof item === 'string') {
      push(item);
    } else if (item !== null && typeof item === 'object' && 'category' in item) {
      const c = (item as { category: unknown }).category;
      if (typeof c === 'string') push(c);
    }
  }
  return out;
}

// Sessão do usuário: token assinado emitido pelo backend quando o OTP é validado
const SESSION_TOKEN_KEY = 'sessionToken';

function getSessionToken(): string | null {
  try {
    // Drop tokens written by older builds and keep the active session tab-scoped.
    localStorage.removeItem(SESSION_TOKEN_KEY);
    return sessionStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

function clearSessionToken(): void {
  cache.clear(); // respostas em cache pertencem ao usuário que está saindo
  try {
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
    localStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

// Token administrativo fica só em memória; o OTP é fallback enquanto o backend migra o contrato.
let adminAuth: { email: string; otp: string; token?: string } | null = null;

function adminHeaders(): Record<string, string> {
  if (adminAuth?.token) return { Authorization: `Bearer ${adminAuth.token}` };
  return adminAuth ? { 'X-Admin-Email': adminAuth.email, 'X-Admin-Otp': adminAuth.otp } : {};
}

/** Erro de uma chamada à API: mantém o status HTTP e o código do backend (ex.: FORBIDDEN, RATE_LIMITED). */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly availableAt?: string,
    public readonly remainingSeconds?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Em COOLDOWN_ACTIVE o servidor informa quando a próxima tentativa é liberada. */
function availableAtFromBody(body: unknown): string | undefined {
  if (body !== null && typeof body === 'object' && 'error' in body) {
    const value = (body as { error?: { availableAt?: unknown } }).error?.availableAt;
    return typeof value === 'string' ? value : undefined;
  }
  return undefined;
}

function errorCodeFromBody(body: unknown): string | undefined {
  if (body !== null && typeof body === 'object' && 'error' in body) {
    const code = (body as { error?: { code?: unknown } }).error?.code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

function remainingSecondsFromBody(body: unknown): number | undefined {
  if (body === null || typeof body !== 'object' || !('error' in body)) return undefined;
  const error = (body as { error?: Record<string, unknown> }).error;
  if (!error || typeof error !== 'object') return undefined;

  for (const key of ['remainingSeconds', 'remainingActiveSeconds', 'retryAfterSeconds']) {
    const value = error[key];
    if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.ceil(value));
  }

  const minimum = error.minActiveSeconds;
  const active = error.activeSeconds;
  if (typeof minimum === 'number' && Number.isFinite(minimum) && typeof active === 'number' && Number.isFinite(active)) {
    return Math.max(0, Math.ceil(minimum - active));
  }
  return undefined;
}

async function apiRequest<T>(endpoint: string, options?: RequestInit, unwrap = true): Promise<T> {
  // `headers` é separado de `...rest` para não sobrescrever o Content-Type ao enviar cabeçalhos extras
  const { headers, ...rest } = options ?? {};
  const token = getSessionToken();
  // Sem timeout a interface parece travada em rede lenta; aborta e devolve uma mensagem que o usuário entende
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...rest,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(headers as Record<string, string> | undefined),
      },
    });
    body = await response.json().catch(() => ({}));
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error('O servidor demorou demais para responder. Tente novamente.');
    }
    throw new Error('Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.');
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    // Token expirado/inválido: descarta a sessão para o app voltar à tela de login
    const code = errorCodeFromBody(body);
    if (code === 'SESSION_INVALID') {
      clearSessionToken();
    }
    throw new ApiError(
      errorMessageFromBody(body, `Request failed (${response.status})`),
      response.status,
      code,
      availableAtFromBody(body),
      remainingSecondsFromBody(body),
    );
  }

  return unwrap ? unwrapApiBody<T>(body) : body as T;
}

function parseReviewQuestionsResponse(body: unknown): ReviewQuestionsResult {
  if (Array.isArray(body)) {
    return { questions: body as Question[], reviewAvailable: body.length > 0 };
  }
  if (!body || typeof body !== 'object') return { questions: [], reviewAvailable: false };

  const envelope = body as { data?: unknown; reviewAvailable?: unknown; reason?: unknown };
  const questions = Array.isArray(envelope.data) ? envelope.data as Question[] : [];
  const reason = ['LOW_EFFORT', 'EXPIRED', 'NO_RESULT'].includes(String(envelope.reason))
    ? envelope.reason as ReviewUnavailableReason
    : undefined;
  return {
    questions,
    reviewAvailable: typeof envelope.reviewAvailable === 'boolean' ? envelope.reviewAvailable : questions.length > 0,
    ...(reason ? { reason } : {}),
  };
}

/** Carrega a revisão, tratando respostas HTTP esperadas quando a revisão não está disponível. */
export async function loadReviewQuestions(userId: string, exam: string, resultId?: string): Promise<ReviewQuestionsResult> {
  try {
    return await dbService.getAnsweredQuestions(userId, exam, resultId);
  } catch (error) {
    if (error instanceof ApiError && [403, 404, 409].includes(error.status)) {
      return { questions: [], reviewAvailable: false };
    }
    if (error instanceof ApiError && error.status === 503 && error.code === 'RESPONSE_TOO_LARGE') {
      return { questions: [], reviewAvailable: false, unavailableMessage: RESPONSE_TOO_LARGE_USER_MESSAGE };
    }
    throw error;
  }
}

export const dbService = {
  hasSession: (): boolean => getSessionToken() !== null,

  clearSession: (): void => clearSessionToken(),

  /**
   * Encerra a sessão: descarta o token localmente na hora e pede ao servidor para revogá-lo
   * (vale também para os tokens de outros dispositivos). Falha de rede não impede o logout local.
   */
  logout: async (): Promise<void> => {
    const token = getSessionToken();
    clearSessionToken();
    if (!token) return;
    try {
      await apiRequest('/session/logout', {
        method: 'POST',
        keepalive: true,
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch (error) {
      console.error('Failed to revoke session on the server:', error);
    }
  },

  /** Usuário dono da sessão (null se o OTP foi validado mas o cadastro ainda não foi feito). */
  getCurrentUser: async (): Promise<User | null> => apiRequest<User | null>('/users/me'),

  setAdminAuth: (email: string, otp: string, token?: string): void => {
    adminAuth = { email, otp, token };
  },

  clearAdminAuth: (): void => {
    adminAuth = null;
  },

  getAdminResultsDashboard: async (email: string, otp: string): Promise<AdminResultsDashboardData> =>
    apiRequest<AdminResultsDashboardData>('/admin/results-dashboard', {
      headers: adminAuth?.email === email ? adminHeaders() : { 'X-Admin-Email': email, 'X-Admin-Otp': otp },
    }),

  /** Inicia ou retoma a prova no servidor; devolve o tempo restante (fonte da verdade do cronômetro). */
  startExamSession: async (userId: string, exam: string): Promise<ExamClock> =>
    apiRequest<ExamClock>('/exam-sessions/start', { method: 'POST', body: JSON.stringify({ userId, exam }) }),

  /** Sinal periódico enquanto a prova está aberta. */
  heartbeatExamSession: async (userId: string, exam: string): Promise<ExamClock> =>
    apiRequest<ExamClock>('/exam-sessions/heartbeat', { method: 'POST', body: JSON.stringify({ userId, exam }) }),

  /** Pausa o relógio do servidor. `keepalive` deixa a chamada terminar mesmo se a aba estiver sendo fechada. */
  pauseExamSession: async (userId: string, exam: string, keepalive = false): Promise<ExamClock> =>
    apiRequest<ExamClock>('/exam-sessions/pause', { method: 'POST', body: JSON.stringify({ userId, exam }), keepalive }),

  completeExamSession: async (userId: string, exam: string): Promise<void> => {
    await apiRequest('/exam-sessions/complete', { method: 'POST', body: JSON.stringify({ userId, exam }) });
  },

  /**
   * Lista nomes de prova distintos.
   * Com `minQuestions`, a API retorna só provas com pelo menos essa quantidade de questões na base (ex.: home do simulado).
   */
  getExams: async (options?: { minQuestions?: number }): Promise<string[]> => {
    const cacheKey =
      options?.minQuestions != null && options.minQuestions > 0
        ? `getExams:minQuestions=${options.minQuestions}`
        : 'getExams';
    const cached = getCachedData<string[]>(cacheKey);
    if (cached !== null) {
      return cached;
    }

    const qs =
      options?.minQuestions != null && options.minQuestions > 0
        ? `?minQuestions=${encodeURIComponent(String(options.minQuestions))}`
        : '';
    const data = await apiRequest<string[]>(`/exams${qs}`);
    setCachedData(cacheKey, data);
    return data;
  },

  /** GET /categories?exam= — categorias distintas (campo `category`). */
  getQuestionCategoriesForExam: async (exam: string): Promise<string[]> => {
    const q = encodeURIComponent(exam.trim());
    const data = await apiRequest<unknown>(`/categories?exam=${q}`);
    return asDistinctCategoryList(data);
  },

  getQuestions: async (exam?: string): Promise<Question[]> => {
    const endpoint = exam ? `/questions?exam=${encodeURIComponent(exam)}` : '/questions';
    const data = await apiRequest<Question[]>(endpoint);
    return data;
  },

  /** Todas as perguntas de uma prova, seguindo a paginação listAll do backend. */
  listAllQuestionsForExam: async (exam: string): Promise<Question[]> => {
    const q = encodeURIComponent(exam.trim());
    const pageSize = 500;
    const questions: Question[] = [];
    let page = 1;
    let offset: number | undefined;

    while (true) {
      const offsetQuery = offset === undefined ? '' : `&offset=${encodeURIComponent(String(offset))}`;
      const body = await apiRequest<unknown>(
        `/questions?exam=${q}&listAll=1&page=${page}&pageSize=${pageSize}${offsetQuery}`,
        { headers: adminHeaders() },
        false,
      );
      // Compatibilidade com versões antigas que devolviam diretamente Question[].
      if (Array.isArray(body)) return questions.concat(body as Question[]);
      if (!body || typeof body !== 'object') return questions;

      const envelope = body as { data?: unknown; hasMore?: unknown; truncated?: unknown; nextOffset?: unknown; total?: unknown };
      const batch = Array.isArray(envelope.data) ? envelope.data as Question[] : [];
      questions.push(...batch);
      const nextOffset = typeof envelope.nextOffset === 'number' && Number.isInteger(envelope.nextOffset)
        ? envelope.nextOffset
        : undefined;
      const hasMore = typeof envelope.hasMore === 'boolean'
        ? envelope.hasMore
        : envelope.truncated === true
          || (nextOffset !== undefined && typeof envelope.total === 'number' && nextOffset < envelope.total);
      if (!hasMore || batch.length === 0) return questions;
      if (nextOffset !== undefined && nextOffset > (offset ?? 0)) {
        offset = nextOffset;
      } else if (offset !== undefined) {
        offset += batch.length;
      } else {
        // Backends antigos não enviam nextOffset: mantém a paginação por número de página.
        page += 1;
      }
    }
  },

  /** Lista paginada por prova; `search` ativa ordenação por relevância (busca semântica leve no servidor). */
  browseQuestions: async (params: {
    exam: string;
    page?: number;
    pageSize?: number;
    offset?: number;
    search?: string;
    category?: string;
  }): Promise<BrowseQuestionsResponse> => {
    const e = encodeURIComponent(params.exam.trim());
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    let qs = `?exam=${e}&page=${encodeURIComponent(String(page))}&pageSize=${encodeURIComponent(String(pageSize))}`;
    if (params.offset !== undefined) qs += `&offset=${encodeURIComponent(String(params.offset))}`;
    const s = (params.search ?? '').trim();
    if (s.length >= 2) {
      qs += `&search=${encodeURIComponent(s)}`;
    }
    const cat = (params.category ?? '').trim();
    if (cat) {
      qs += `&category=${encodeURIComponent(cat)}`;
    }
    const response = await apiRequest<BrowseQuestionsResponse>(`/questions/browse${qs}`, { headers: adminHeaders() });
    if (response.hasMore === undefined && response.nextOffset !== undefined) {
      return { ...response, hasMore: response.nextOffset < response.total };
    }
    return response;
  },

  updateQuestion: async (id: string, question: Omit<Question, '_id'>): Promise<Question> => {
    const updated = await apiRequest<Question>(`/questions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: adminHeaders(),
      body: JSON.stringify(question),
    });
    cache.delete('getExams');
    return updated;
  },

  deleteQuestion: async (id: string): Promise<void> => {
    await apiRequest<unknown>(`/questions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: adminHeaders(),
    });
    cache.delete('getExams');
  },

  /** Questões (com gabarito) de uma tentativa enviada; sem `resultId`, a mais recente. */
  getAnsweredQuestions: async (userId: string, exam: string, resultId?: string): Promise<ReviewQuestionsResult> => {
    const cacheKey = `getAnsweredQuestions:${userId}:${exam}:${resultId ?? 'latest'}`;
    const cached = getCachedData<ReviewQuestionsResult>(cacheKey);
    if (cached !== null) {
      return cached;
    }

    const resultQuery = resultId ? `&resultId=${encodeURIComponent(resultId)}` : '';
    const endpoint = `/results/user/${encodeURIComponent(userId)}/questions?exam=${encodeURIComponent(exam)}${resultQuery}`;
    const response = await apiRequest<unknown>(endpoint, undefined, false);
    const data = parseReviewQuestionsResponse(response);
    setCachedData(cacheKey, data);
    return data;
  },

  getUserByEmail: async (email: string): Promise<User | null> => {
    const cacheKey = `getUserByEmail:${email}`;
    const cached = getCachedData<User | null>(cacheKey);
    if (cached !== null) {
      return cached;
    }

    const data = await apiRequest<User | null>(`/users/email/${email}`);
    setCachedData(cacheKey, data);
    return data;
  },

  saveUser: async (user: Omit<User, 'id'>): Promise<User> => {
    return apiRequest<User>('/users', {
      method: 'POST',
      body: JSON.stringify(user),
    });
  },

  /** Envia só as respostas escolhidas; o servidor corrige, calcula a nota e define a data. */
  saveResult: async (result: SubmitResultPayload): Promise<ExamResult> => {
    const saved = await apiRequest<ExamResult>('/results', {
      method: 'POST',
      body: JSON.stringify(result),
    });
    // A revisão em cache é da tentativa anterior: a nova precisa ser buscada de novo
    for (const key of [...cache.keys()]) {
      if (key.startsWith('getAnsweredQuestions:')) cache.delete(key);
    }
    return saved;
  },

  /** Situação da prova (nova, em andamento, em intervalo ou liberada para nova tentativa). */
  getExamStatus: async (exam: string): Promise<ExamStatusInfo> =>
    apiRequest<ExamStatusInfo>(`/exam-status?exam=${encodeURIComponent(exam)}`),

  getUserResults: async (userId: string, exam: string): Promise<ExamResult[]> => {
    const data = await apiRequest<ExamResult[]>(`/results/user/${encodeURIComponent(userId)}?exam=${encodeURIComponent(exam)}`);
    return data;
  },

  generateOTP: async (email: string): Promise<{ email: string; message?: string }> => {
    return apiRequest<{ email: string; message?: string }>('/otp/send', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  validateOTP: async (
    email: string,
    otp: string,
    options: { admin?: boolean } = {},
  ): Promise<{ valid: boolean; message?: string; token?: string; adminToken?: string; admin_token?: string }> => {
    const result = await apiRequest<{ valid: boolean; message?: string; token?: string; adminToken?: string; admin_token?: string }>('/otp/validate', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    });
    if (result.valid && result.token && !options.admin) {
      try {
        sessionStorage.setItem(SESSION_TOKEN_KEY, result.token);
        localStorage.removeItem(SESSION_TOKEN_KEY);
      } catch {
        // Storage can be disabled; the server validation remains successful for this request.
      }
    }
    return result;
  },

  addDomain: async (domain: string, requesterEmail: string, company: string): Promise<{ success: boolean; message?: string }> => {
    return apiRequest<{ success: boolean; message?: string }>('/domain', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({ domain, requesterEmail, company }),
    });
  },

  addQuestion: async (question: Omit<Question, '_id'>): Promise<Question> => {
    const created = await apiRequest<Question>('/questions', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(question),
    });
    cache.delete('getExams');
    return created;
  },
};
