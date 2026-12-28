import { useEffect, useState } from "react";
import {
  AiAnalyzeResponse,
  LessonItem,
  TaskItem,
  analyzeSubmissionWithAi,
  createSubmission,
  fetchLessonTasks,
  fetchLessons,
} from "../api/learning";
import { LogicGateLab } from "./LogicGateLab";

export function LearningWorkspace({ role }: { role: string }) {
  const [mode, setMode] = useState<"labs" | "nand">("labs");
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [selectedLesson, setSelectedLesson] = useState<LessonItem | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [code, setCode] = useState("");
  const [aiResult, setAiResult] = useState<AiAnalyzeResponse | null>(null);
  const [lastSub, setLastSub] = useState<{ version: number; status: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    fetchLessons()
      .then((list) => {
        setLessons(list);
        if (list.length > 0) setSelectedLesson(list[0]);
      })
      .catch((e) => setNotice(`Не удалось загрузить лабораторные (${String(e)}).`));
  }, []);

  useEffect(() => {
    if (!selectedLesson) return;
    fetchLessonTasks(selectedLesson.id)
      .then((list) => {
        setTasks(list);
        const first = list[0] ?? null;
        setSelectedTask(first);
        setCode(first?.starter_code ?? "");
        setAiResult(null);
        setLastSub(null);
      })
      .catch(() => setTasks([]));
  }, [selectedLesson]);

  const badLines = new Set<number>(
    (aiResult?.citations ?? []).map((c) => c.line).filter((n): n is number => typeof n === "number")
  );

  const handleSave = async (submit: boolean) => {
    if (!selectedTask) return;
    setBusy(true);
    setNotice("");
    try {
      const sub = await createSubmission(selectedTask.id, code, submit);
      setLastSub({ version: sub.version, status: sub.status });
      setNotice(
        submit
          ? `Лабораторная сдана на проверку (версия v${sub.version}).`
          : `Черновик сохранён (версия v${sub.version}).`
      );
    } catch {
      setNotice("Ошибка сохранения решения.");
    } finally {
      setBusy(false);
    }
  };

  const handleAiCheck = async () => {
    if (!selectedTask) return;
    setBusy(true);
    setNotice("");
    try {
      const sub = await createSubmission(selectedTask.id, code, false);
      setLastSub({ version: sub.version, status: sub.status });
      const res = await analyzeSubmissionWithAi(sub.id);
      setAiResult(res);
    } catch {
      setNotice("Не удалось выполнить проверку ИИ.");
    } finally {
      setBusy(false);
    }
  };

  const panel: React.CSSProperties = {
    background: "var(--inf-surface)",
    border: "1px solid var(--inf-border)",
    borderRadius: 10,
    padding: 14,
  };

  return (
    <div style={{ padding: 16, display: "grid", gap: 14 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className={mode === "labs" ? "inf-btn inf-btn-accent" : "inf-btn"} onClick={() => setMode("labs")}>
            Лабораторные работы ({lessons.length})
          </button>
          <button type="button" className={mode === "nand" ? "inf-btn inf-btn-accent" : "inf-btn"} onClick={() => setMode("nand")}>
            Лаборатория схем · NAND
          </button>
        </div>
        <span style={{ fontSize: 12, color: "var(--inf-muted)" }}>
          Роль: {role}{lastSub ? ` · v${lastSub.version} (${lastSub.status === "submitted" ? "сдано" : "черновик"})` : ""}
        </span>
      </div>

      {mode === "nand" ? (
        <LogicGateLab />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "260px minmax(0, 1fr) 340px", gap: 14, alignItems: "start" }}>
          <aside style={{ ...panel, display: "grid", gap: 6, maxHeight: "calc(100vh - 130px)", overflowY: "auto" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--inf-muted)", marginBottom: 4 }}>
              СПИСОК ЛАБОРАТОРНЫХ
            </div>
            {lessons.map((l) => {
              const active = selectedLesson?.id === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setSelectedLesson(l)}
                  style={{
                    textAlign: "left",
                    background: active ? "var(--inf-accent-soft)" : "var(--inf-surface-alt)",
                    color: "var(--inf-text)",
                    border: `1px solid ${active ? "var(--inf-accent)" : "var(--inf-border)"}`,
                    borderRadius: 8,
                    padding: "8px 10px",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontSize: 11, color: "var(--inf-muted)" }}>{l.module_title}</div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{l.title}</div>
                </button>
              );
            })}
            {lessons.length === 0 && (
              <div style={{ fontSize: 12, color: "var(--inf-muted)" }}>{notice || "Загрузка списка…"}</div>
            )}
          </aside>

          <div style={{ display: "grid", gap: 14 }}>
            {selectedLesson && (
              <div style={panel}>
                <div style={{ fontSize: 11, color: "var(--inf-muted)" }}>{selectedLesson.module_title}</div>
                <h2 style={{ margin: "4px 0 8px", fontSize: 18 }}>{selectedLesson.title}</h2>
                <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: 13, margin: 0 }}>
                  {selectedLesson.handbook_md}
                </pre>
              </div>
            )}

            {selectedTask && (
              <div style={panel}>
                {tasks.length > 1 && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                    {tasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={selectedTask.id === t.id ? "inf-btn inf-btn-accent" : "inf-btn"}
                        onClick={() => { setSelectedTask(t); setCode(t.starter_code); setAiResult(null); }}
                      >
                        {t.title}
                      </button>
                    ))}
                  </div>
                )}
                <h3 style={{ margin: "0 0 6px", fontSize: 15 }}>{selectedTask.title}</h3>
                <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--inf-muted)" }}>{selectedTask.description_md}</p>
                <textarea
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  rows={13}
                  spellCheck={false}
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    fontFamily: "monospace",
                    fontSize: 13,
                    background: "var(--inf-board)",
                    color: "var(--inf-text)",
                    border: "1px solid var(--inf-border)",
                    borderRadius: 8,
                    padding: 10,
                  }}
                />
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                  <button type="button" className="inf-btn inf-btn-accent" disabled={busy} onClick={() => handleSave(true)}>
                    Сдать лабораторную
                  </button>
                  <button type="button" className="inf-btn" disabled={busy} onClick={() => handleSave(false)}>
                    Сохранить черновик
                  </button>
                </div>
                {notice && <div style={{ marginTop: 8, fontSize: 12, color: "var(--inf-accent)" }}>{notice}</div>}
              </div>
            )}
          </div>

          <aside style={{ ...panel, position: "sticky", top: 16, display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <strong style={{ fontSize: 14 }}>Инспектор ИИ</strong>
              <button type="button" className="inf-btn inf-btn-accent" disabled={busy || !selectedTask} onClick={handleAiCheck}>
                {busy ? "Разбор…" : "Проверить код"}
              </button>
            </div>
            {selectedTask?.rubric && selectedTask.rubric.length > 0 && (
              <div style={{ fontSize: 12, background: "var(--inf-surface-alt)", padding: 10, borderRadius: 8 }}>
                <div style={{ fontWeight: 700, marginBottom: 4, color: "var(--inf-muted)" }}>Критерии приёмки</div>
                <ul style={{ margin: 0, paddingLeft: 16 }}>
                  {selectedTask.rubric.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
            <pre style={{ margin: 0, fontFamily: "monospace", fontSize: 12, background: "var(--inf-board)", padding: 8, borderRadius: 8, overflowX: "auto" }}>
              {code.split("\n").map((line, i) => {
                const ln = i + 1;
                return (
                  <div key={ln} style={{ background: badLines.has(ln) ? "var(--inf-err-bg)" : "transparent", padding: "0 4px" }}>
                    {ln}: {line}
                  </div>
                );
              })}
            </pre>
            {aiResult ? (
              <div style={{ fontSize: 12, display: "grid", gap: 6 }}>
                <div style={{ color: "var(--inf-muted)" }}>{aiResult.provider}</div>
                <div style={{ whiteSpace: "pre-wrap" }}>{aiResult.reply}</div>
                {aiResult.citations.map((c, idx) => (
                  <div key={idx} style={{ background: "var(--inf-err-bg)", color: "var(--inf-err)", padding: 8, borderRadius: 6 }}>
                    <strong>{c.snippet}</strong> — {c.reason}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 12, color: "var(--inf-muted)" }}>
                Напиши решение в редакторе и нажми «Проверить код» — локальная модель подсветит проблемные строки и проверит критерии.
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
