import { csrfToken, withCsrfToken } from "../csrf";
import type { ExamFormat } from "./exam-content";

export type Section = "reading" | "listening";
export type Mode = "practice" | "timed";
export interface ExamProgress {
  latestResult: { id: string; score: number; maxScore: number; submittedAt: string } | null;
  inProgressId: string | null;
}
export interface Exam {
  examFormat: ExamFormat; maxScore: number;
  id: string; title: string; section: Section; round: number; questionCount: number;
  durationSeconds: number | null; freeAvailable: boolean; accessible: boolean;
  myProgress: Record<Mode, ExamProgress> | null;
}
export interface Question {
  version?: string | null;
  stats?: { correctRate: number | null; responseCount: number; irtDifficulty: number | null } | null;
  answerMode?: "sentence_order";
  sentences?: { id: string; text: string }[];
  selectedOrder?: (string | null)[];
  correctOrder?: string[];
  groupId?: string | null;
  position: number; itemType: string; prompt: string; passage: string; auxiliary: string;
  highlight: string; choices: string[]; visuals: Record<string, string>; materialUrl: string;
  audioUrl: string; selectedOption: number | null; correctAnswer?: number;
  explanation?: string; transcript?: string; isCorrect?: boolean; points?: number;
}
export type Answer = { selectedOption: number | null } | { selectedOrder: (string | null)[] };

export function isAnswered(question: Question) {
  return question.answerMode === "sentence_order"
    ? question.selectedOrder?.length === 4 && question.selectedOrder.every(value => value !== null)
    : question.selectedOption !== null;
}

export function answerText(question: Question) {
  return question.answerMode === "sentence_order"
    ? (question.selectedOrder ?? [null, null, null, null]).map(value => value ?? "—").join(" → ")
    : String(question.selectedOption ?? "—");
}
export interface Attempt {
  examFormat: ExamFormat;
  id: string; examId: string; title: string; section: Section; mode: Mode;
  status: "in_progress" | "submitted"; startedAt: string; expiresAt: string | null;
  submittedAt: string | null; timedOut: boolean; score: number | null; maxScore: number;
  serverNow: string; items: Question[];
  guestAttempt: boolean; resultAccess: boolean; feedback?: FeedbackState;
  readingAbilityChange?: AbilityChange | null;
  listeningAbilityChange?: AbilityChange | null;
}

type AbilityChange = { before: number | null; after: number; addedCount: number };

export interface AbilitySummary {
  status: "not_started" | "in_progress" | "completed";
  level: number | null;
  initialLevel: number | null;
  band: "basic" | "standard" | "challenge" | null;
  answeredCount: number;
  expectedScore: number | null;
  recommendedExamId: string | null;
  updatedAt: string | null;
}

export interface Abilities {
  reading: AbilitySummary;
  listening: AbilitySummary;
  topik: { scoreSum: number; minGrade: number; maxGrade: number } | null;
  guestResult?: { reading: Pick<AbilitySummary, "level" | "band">; listening: AbilitySummary | null; topik: Abilities["topik"] };
}

export interface Placement {
  status: "in_progress" | "completed" | "login_required";
  answeredCount: number;
  section?: Section;
  question?: Question & { version: string };
}

export interface FeedbackState {
  completed: boolean; rating?: number; maskedEmail?: string;
  emailStatus?: "pending" | "sending" | "accepted" | "failed" | "uncertain";
  retryAt?: string | null; expiresAt?: string | null;
}

export class PbtError extends Error {
  constructor(public code: string, public status = 0, public fields: string[] = [], public feedback?: FeedbackState, public retryAfter = 0) { super(code); }
}

async function fetchResponse(path: string, options: RequestInit) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    return await fetch(path, { ...options, credentials: "same-origin", cache: "no-store", signal: controller.signal });
  } catch {
    throw new PbtError("network_error");
  } finally { clearTimeout(timer); }
}

async function json(response: Response) {
  try { return await response.json(); }
  catch { throw new PbtError("server_error", response.status); }
}

async function examRequest<T>(path: string, method: string, body?: object, sessionToken?: string): Promise<T> {
  const payload = JSON.stringify(body);
  function send(token?: string) {
    const headers: Record<string, string> = {};
    if (sessionToken) headers["X-Exam-Session"] = sessionToken;
    if (token) {
      headers["X-CSRFToken"] = token;
      headers["Content-Type"] = "application/json";
    }
    return fetchResponse(path, { method, headers, body: payload });
  }
  const response = method === "GET" ? await send() : await withCsrfToken(PbtError, send);
  if (response.status === 404) throw new PbtError("not_found", 404);
  const data = await json(response);
  if (!response.ok) throw new PbtError(typeof data?.error === "string" ? data.error : "server_error", response.status,
    Array.isArray(data?.fields) ? data.fields : [], data?.feedback, Number(data?.retryAfter) || 0);
  return data as T;
}

export function pbtRequest<T>(path: string, method = "GET", body?: object, examFormat: ExamFormat = "pbt", sessionToken?: string) {
  return examRequest<T>(`/api/${examFormat}/${path}`, method, body, sessionToken);
}

export function getAbilities() {
  return examRequest<Abilities>("/api/me/abilities/", "GET");
}

export function claimReadingTest() {
  return examRequest<Abilities>("/api/level-test/start/", "POST", { mode: "combined", claim: true });
}

export function startLevelTest() {
  return examRequest<Placement>("/api/level-test/start/", "POST", { mode: "combined" });
}

export function submitLevelAnswer(version: string, selectedOption: number) {
  return examRequest<Placement>("/api/level-test/answers/", "POST", { mode: "combined", version, selectedOption });
}

// Each catalog or history view owns its pending reads. Never share answers or timed sessions.
export function createExamReader() {
  const pending = new Map<string, Promise<unknown>>();
  return function read<T>(path: string, format: ExamFormat): Promise<T> {
    const key = `${format}/${path}`;
    const existing = pending.get(key);
    if (existing) return existing as Promise<T>;
    const request = pbtRequest<T>(path, "GET", undefined, format).finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  };
}

export async function saveQuestionAnswer(attemptId: string, question: Pick<Question, "position" | "version">,
    answer: Answer, examFormat: ExamFormat, sessionToken: string): Promise<Attempt | null> {
  const path = `attempts/${attemptId}/`;
  try {
    await pbtRequest(`${path}answers/${question.position}/`, "PUT", { ...answer, version: question.version ?? undefined }, examFormat, sessionToken);
    return null;
  } catch (cause) {
    if (!(cause instanceof PbtError && cause.code === "question_changed")) throw cause;
  }
  // Reload in the same timed session without replaying the old answer.
  const fresh = await pbtRequest<Attempt>(path, "GET", undefined, examFormat, sessionToken);
  if (fresh.status === "submitted") throw new PbtError("attempt_closed", 409);
  return fresh;
}

export function submitOnPageExit(id: string, examFormat: ExamFormat) {
  if (!csrfToken) return;
  // Re-entry closes the attempt if the browser cannot deliver this request.
  void fetch(`/api/${examFormat}/attempts/${id}/submit/`, {
    method: "POST", credentials: "same-origin", keepalive: true,
    headers: { "X-CSRFToken": csrfToken, "Content-Type": "application/json" }, body: "{}",
  }).catch(() => {});
}

export function remainingSeconds(attempt: Pick<Attempt, "expiresAt" | "serverNow">, elapsedMs: number) {
  return attempt.expiresAt === null ? null : Math.max(0, Math.ceil((Date.parse(attempt.expiresAt) - Date.parse(attempt.serverNow) - elapsedMs) / 1000));
}

export function clockText(seconds: number) {
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}


export function questionGroup(items: Question[], current: Question): Question[] {
  if (current.groupId) return items.filter(item => item.groupId === current.groupId);
  // Older PBT snapshots predate explicit grouping.
  if (current.groupId === undefined && current.itemType.startsWith("paired_")) {
    return items.filter(item => item.itemType === current.itemType);
  }
  return [current];
}
