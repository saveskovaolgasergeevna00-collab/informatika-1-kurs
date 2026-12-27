import { useEffect, useState } from 'react';
import {
  AiAnalyzeResponse,
  LessonItem,
  TaskItem,
  analyzeSubmissionWithAi,
  createSubmission,
  fetchLessonTasks,
  fetchLessons,
} from '../api/learning';
import { LogicGateLab } from './LogicGateLab';

export function LearningWorkspace({ role }: { role: string }) {
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [selectedLesson, setSelectedLesson] = useState<LessonItem | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [code, setCode] = useState('');
  const [aiResult, setAiResult] = useState<AiAnalyzeResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    fetchLessons()
      .then((list) => {
        setLessons(list);
        if (list.length > 0) setSelectedLesson(list[0]);
      })
      .catch(() => setNotice('Не удалось загрузить список уроков.'));
  }, []);

  useEffect(() => {
    if (!selectedLesson) return;
    fetchLessonTasks(selectedLesson.id)
      .then((list) => {
        setTasks(list);
        const first = list[0] ?? null;
        setSelectedTask(first);
        setCode(first?.starter_code ?? '');
        setAiResult(null);
      })
      .catch(() => setTasks([]));
  }, [selectedLesson]);

  const highlightedLines = new Set<number>(
    (aiResult?.citations ?? []).map((c) => c.line).filter((n): n is number => typeof n === 'number')
  );

  const handleAnalyze = async () => {
    if (!selectedTask) return;
    setBusy(true);
    setNotice('');
    try {
      const sub = await createSubmission(selectedTask.id, code, false);
      const res = await analyzeSubmissionWithAi(sub.id);
      setAiResult(res);
    } catch {
      setNotice('Ошибка при сохранении или разборе кода.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16, padding: 16 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {lessons.map((l) => (
          <button key={l.id} type="button" onClick={() => setSelectedLesson(l)}>
            {l.module_title}: {l.title}
          </button>
        ))}
      </div>

      {selectedLesson && (
        <div style={{ border: '1px solid #d0d7de', borderRadius: 8, padding: 16 }}>
          <h2>{selectedLesson.title}</h2>
          <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', margin: 0 }}>
            {selectedLesson.handbook_md}
          </pre>
        </div>
      )}

      {tasks.length > 0 && selectedTask && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div style={{ border: '1px solid #d0d7de', borderRadius: 8, padding: 16 }}>
            <h3>{selectedTask.title}</h3>
            <p>{selectedTask.description_md}</p>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              rows={12}
              style={{ width: '100%', fontFamily: 'monospace' }}
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button type="button" disabled={busy} onClick={handleAnalyze}>
                {busy ? 'Проверка…' : 'Разобрать ошибки (ИИ)'}
              </button>
              <span style={{ fontSize: 12, opacity: 0.7 }}>Роль: {role}</span>
            </div>
            {notice && <p>{notice}</p>}
          </div>

          <div style={{ border: '1px solid #d0d7de', borderRadius: 8, padding: 16 }}>
            <h3>Подсветка строк и обоснование</h3>
            <pre style={{ fontFamily: 'monospace', fontSize: 13, overflowX: 'auto' }}>
              {code.split('\n').map((line, i) => {
                const ln = i + 1;
                const bad = highlightedLines.has(ln);
                return (
                  <div
                    key={ln}
                    style={{
                      background: bad ? '#ffebe9' : 'transparent',
                      padding: '0 6px',
                    }}
                  >
                    {ln}: {line}
                  </div>
                );
              })}
            </pre>
            {aiResult && (
              <div style={{ marginTop: 12 }}>
                <small>{aiResult.provider}</small>
                <p style={{ whiteSpace: 'pre-wrap' }}>{aiResult.reply}</p>
                <ul>
                  {aiResult.citations.map((c, idx) => (
                    <li key={idx}>
                      <strong>{c.snippet}</strong> — {c.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      <LogicGateLab />
    </div>
  );
}
