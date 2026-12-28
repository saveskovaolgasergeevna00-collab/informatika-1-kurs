export interface LessonItem {
  id: number;
  slug: string;
  module_title: string;
  title: string;
  handbook_md: string;
  order_index: number;
}

export interface TaskItem {
  id: number;
  lesson_id: number;
  title: string;
  description_md: string;
  starter_code: string;
  language: string;
  max_code_bytes: number;
  rubric?: string[];
}

export interface AiCitation {
  line?: number;
  snippet: string;
  reason: string;
}

export interface AiAnalyzeResponse {
  provider: string;
  reply: string;
  citations: AiCitation[];
  is_real_llm: boolean;
}

function getCsrfToken(): string {
  const m = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (init?.method && init.method !== "GET") {
    const csrf = getCsrfToken();
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }
  const resp = await fetch(`/api/api${path}`, { credentials: "include", ...init, headers });
  if (resp.status === 404) {
    const fallback = await fetch(`/api${path}`, { credentials: "include", ...init, headers });
    if (!fallback.ok) throw new Error(`HTTP ${fallback.status}`);
    return fallback.json() as Promise<T>;
  }
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json() as Promise<T>;
}

export const fetchLessons = () => requestJson<LessonItem[]>("/learning/lessons");

export const fetchLessonTasks = (lessonId: number) =>
  requestJson<TaskItem[]>(`/learning/lessons/${lessonId}/tasks`);

export const createSubmission = (taskId: number, codeText: string, submit = false) =>
  requestJson<{ id: number; version: number; status: string }>(
    `/learning/tasks/${taskId}/submissions`,
    { method: "POST", body: JSON.stringify({ code_text: codeText, submit }) }
  );

export const analyzeSubmissionWithAi = (submissionId: number, question?: string) =>
  requestJson<AiAnalyzeResponse>(`/learning/submissions/${submissionId}/ai-analyze`, {
    method: "POST",
    body: JSON.stringify({
      question: question || "Проверь решение по критериям урока, укажи проблемные строки и объясни без готового ответа.",
    }),
  });

export const saveLogicProgress = (levelCode: string, gateCount: number, completed: boolean) =>
  requestJson<{ level_code: string; gate_count: number; completed: boolean }>(
    `/learning/logic/${encodeURIComponent(levelCode)}`,
    { method: "PUT", body: JSON.stringify({ gate_count: gateCount, completed }) }
  );
