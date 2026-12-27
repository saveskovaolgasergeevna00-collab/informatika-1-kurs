import React, { useState } from "react";
import { saveLogicProgress } from "../api/learning";

interface LevelDef {
  code: string;
  title: string;
  goal: string;
  expected: (a: number, b: number) => number;
}

const LEVELS: LevelDef[] = [
  { code: "nand-not", title: "Уровень 1: NOT из NAND", goal: "Выход = NOT(A)", expected: (a) => (a ? 0 : 1) },
  { code: "nand-and", title: "Уровень 2: AND из NAND", goal: "Выход = A AND B", expected: (a, b) => (a && b ? 1 : 0) },
  { code: "nand-or", title: "Уровень 3: OR из NAND", goal: "Выход = A OR B", expected: (a, b) => (a || b ? 1 : 0) },
];

type GateKind = "NAND" | "NOT_VIA_NAND" | "AND_VIA_NAND" | "OR_VIA_NAND";

const TRUTH_INPUTS: Array<readonly [number, number]> = [[0, 0].slice(), [0, 1].slice(), [1, 0].slice(), [1, 1].slice()].map((pair) => [pair[0], pair[1]] as const);

function evalScheme(kind: GateKind, a: number, b: number): number {
  const nand = (x: number, y: number) => (x === 1 && y === 1 ? 0 : 1);
  if (kind === "NAND") return nand(a, b);
  if (kind === "NOT_VIA_NAND") return nand(a, a);
  if (kind === "AND_VIA_NAND") {
    const t = nand(a, b);
    return nand(t, t);
  }
  return nand(nand(a, a), nand(b, b));
}

export const LogicGateLab: React.FC = () => {
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<GateKind>("NAND");
  const [status, setStatus] = useState<string>("");

  const level = LEVELS[idx];

  const handleCheck = async () => {
    const ok = TRUTH_INPUTS.every(([a, b]) => evalScheme(selected, a, b) === level.expected(a, b));
    if (!ok) {
      setStatus("Таблица истинности пока не совпадает. Попробуйте другую комбинацию на базе NAND.");
      return;
    }
    const gates = selected === "NOT_VIA_NAND" ? 1 : selected === "AND_VIA_NAND" ? 2 : 3;
    try {
      await saveLogicProgress(level.code, gates, true);
      setStatus(`Верно! Уровень пройден (${gates} NAND), прогресс сохранён.`);
    } catch {
      setStatus(`Верно! Уровень пройден (${gates} NAND).`);
    }
  };

  return (
    <div style={{ border: "1px solid #d0d7de", borderRadius: 8, padding: 16, marginTop: 16 }}>
      <h3>Тренажёр логики (базис NAND)</h3>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        {LEVELS.map((lv, i) => (
          <button key={lv.code} type="button" onClick={() => { setIdx(i); setStatus(""); }}>
            {lv.title}
          </button>
        ))}
      </div>
      <p>{level.goal}</p>
      <select value={selected} onChange={(e) => setSelected(e.target.value as GateKind)}>
        <option value="NAND">NAND(A, B)</option>
        <option value="NOT_VIA_NAND">NAND(A, A)</option>
        <option value="AND_VIA_NAND">NAND(NAND(A, B), NAND(A, B))</option>
        <option value="OR_VIA_NAND">NAND(NAND(A, A), NAND(B, B))</option>
      </select>
      <table style={{ marginTop: 12, borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={{ padding: "4px 8px" }}>A</th>
            <th style={{ padding: "4px 8px" }}>B</th>
            <th style={{ padding: "4px 8px" }}>Схема</th>
            <th style={{ padding: "4px 8px" }}>Цель</th>
          </tr>
        </thead>
        <tbody>
          {TRUTH_INPUTS.map(([a, b]) => (
            <tr key={`${a}${b}`}>
              <td style={{ padding: "4px 8px" }}>{a}</td>
              <td style={{ padding: "4px 8px" }}>{b}</td>
              <td style={{ padding: "4px 8px" }}>{evalScheme(selected, a, b)}</td>
              <td style={{ padding: "4px 8px" }}>{level.expected(a, b)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" onClick={handleCheck} style={{ marginTop: 12 }}>
        Проверить таблицу истинности
      </button>
      {status && <p style={{ marginTop: 8 }}>{status}</p>}
    </div>
  );
};
