import React, { useMemo, useRef, useState } from "react";
import { saveLogicProgress } from "../api/learning";

interface GateNode {
  id: string;
  x: number;
  y: number;
  in1: string | null;
  in2: string | null;
}

interface LevelSpec {
  code: string;
  title: string;
  subtitle: string;
  usesB: boolean;
  target: (a: number, b: number) => number;
}

const LEVELS: LevelSpec[] = [
  { code: "nand-not", title: "01 · NOT", subtitle: "Инвертор из 1 вентиля NAND", usesB: false, target: (a) => (a ? 0 : 1) },
  { code: "nand-and", title: "02 · AND", subtitle: "Конъюнкция из 2 вентилей NAND", usesB: true, target: (a, b) => (a && b ? 1 : 0) },
  { code: "nand-or", title: "03 · OR", subtitle: "Дизъюнкция из 3 вентилей NAND", usesB: true, target: (a, b) => (a || b ? 1 : 0) },
  { code: "nand-xor", title: "04 · XOR", subtitle: "Исключающее ИЛИ из 4 вентилей NAND", usesB: true, target: (a, b) => (a !== b ? 1 : 0) },
];

const TRUTH_ROWS: Array<number[]> = [
  Array.of(0, 0),
  Array.of(0, 1),
  Array.of(1, 0),
  Array.of(1, 1),
];

function bezier(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(48, Math.abs(x2 - x1) * 0.5);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

function simulate(gates: GateNode[], pin: string | null, a: number, b: number): number | null {
  const map = new Map<string, GateNode>();
  gates.forEach((g) => map.set(g.id, g));
  const memo = new Map<string, number>();
  const seen = new Set<string>();
  const run = (p: string | null): number | null => {
    if (!p) return null;
    if (p === "IN_A") return a;
    if (p === "IN_B") return b;
    if (memo.has(p)) return memo.get(p) as number;
    if (seen.has(p)) return null;
    const g = map.get(p);
    if (!g) return null;
    seen.add(p);
    const v1 = run(g.in1);
    const v2 = run(g.in2);
    seen.delete(p);
    if (v1 === null || v2 === null) return null;
    const out = v1 === 1 && v2 === 1 ? 0 : 1;
    memo.set(p, out);
    return out;
  };
  return run(pin);
}

export const LogicGateLab: React.FC = () => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [levelIdx, setLevelIdx] = useState(0);
  const [gates, setGates] = useState<GateNode[]>([{ id: "G1", x: 310, y: 165, in1: null, in2: null }]);
  const [outPin, setOutPin] = useState<string | null>(null);
  const [wiringFrom, setWiringFrom] = useState<string | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number }>({ x: 360, y: 165 });
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const [liveA, setLiveA] = useState(1);
  const [liveB, setLiveB] = useState(0);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const level = LEVELS[levelIdx];
  const rows = useMemo(() => (level.usesB ? TRUTH_ROWS : TRUTH_ROWS.filter((r) => r[1] === 0)), [level.usesB]);

  const srcPos = (pin: string): { x: number; y: number } => {
    if (pin === "IN_A") return { x: 86, y: level.usesB ? 115 : 165 };
    if (pin === "IN_B") return { x: 86, y: 225 };
    const g = gates.find((n) => n.id === pin);
    return g ? { x: g.x + 42, y: g.y } : { x: 86, y: 165 };
  };

  const toSvgCoords = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: ((e.clientX - rect.left) / rect.width) * 720, y: ((e.clientY - rect.top) / rect.height) * 340 };
  };

  const switchLevel = (idx: number) => {
    setLevelIdx(idx);
    setGates([{ id: "G1", x: 310, y: 165, in1: null, in2: null }]);
    setOutPin(null);
    setWiringFrom(null);
    setStatus(null);
  };

  const addGate = () => {
    if (gates.length >= 8) return;
    const n = gates.reduce((m, g) => Math.max(m, Number(g.id.slice(1)) || 0), 0) + 1;
    const x = 250 + (gates.length % 3) * 115;
    const y = 105 + (Math.floor(gates.length / 3) % 2) * 125;
    setGates([...gates, { id: `G${n}`, x, y, in1: null, in2: null }]);
    setStatus(null);
  };

  const removeGate = (id: string) => {
    setGates(
      gates.filter((g) => g.id !== id).map((g) => ({
        ...g,
        in1: g.in1 === id ? null : g.in1,
        in2: g.in2 === id ? null : g.in2,
      }))
    );
    if (outPin === id) setOutPin(null);
    if (wiringFrom === id) setWiringFrom(null);
    setStatus(null);
  };

  const connectIn = (gateId: string, slot: "in1" | "in2") => {
    if (!wiringFrom) {
      setGates(gates.map((g) => (g.id === gateId ? { ...g, [slot]: null } : g)));
      return;
    }
    if (wiringFrom === gateId) return;
    setGates(gates.map((g) => (g.id === gateId ? { ...g, [slot]: wiringFrom } : g)));
    setWiringFrom(null);
    setStatus(null);
  };

  const liveOut = simulate(gates, outPin, liveA, liveB);

  const verify = async () => {
    const passed = rows.every((r) => simulate(gates, outPin, r[0], r[1]) === level.target(r[0], r[1]));
    if (!passed) {
      setStatus({ ok: false, text: "Таблица истинности не сошлась — проверь красные строки справа." });
      return;
    }
    try {
      await saveLogicProgress(level.code, gates.length, true);
    } catch {
      /* локально засчитано */
    }
    setStatus({ ok: true, text: `Уровень пройден! Вентилей NAND: ${gates.length}.` });
  };

  const btn = (active = false): React.CSSProperties => ({
    background: active ? "var(--inf-accent)" : "var(--inf-border)",
    color: "var(--inf-text)",
    border: `1px solid ${active ? "var(--inf-accent)" : "var(--inf-border)"}`,
    borderRadius: 6,
    padding: "6px 12px",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
  });

  const cols = level.usesB ? "1fr 1fr 1fr 1fr" : "1fr 1fr 1fr";

  return (
    <section style={{ background: "var(--inf-surface)", color: "var(--inf-text)", borderRadius: 12, padding: 18, border: "1px solid var(--inf-border)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>Лаборатория схем · NAND</div>
          <div style={{ fontSize: 12, color: "var(--inf-muted)" }}>{level.subtitle} · таскай вентили мышью, кликай выход → вход</div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {LEVELS.map((lv, i) => (
            <button key={lv.code} type="button" style={btn(i === levelIdx)} onClick={() => switchLevel(i)}>{lv.title}</button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <button type="button" style={btn(false)} onClick={addGate}>+ Добавить NAND</button>
        <button type="button" style={btn(false)} onClick={() => { setGates([]); setOutPin(null); setWiringFrom(null); setStatus(null); }}>Очистить</button>
        <button type="button" style={btn(true)} onClick={verify}>Проверить схему</button>
        {wiringFrom && <button type="button" style={btn(false)} onClick={() => setWiringFrom(null)}>Отменить провод ({wiringFrom})</button>}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 230px", gap: 14, alignItems: "start" }}>
        <svg
          ref={svgRef}
          viewBox="0 0 720 340"
          style={{ width: "100%", background: "var(--inf-board)", borderRadius: 10, border: "1px solid var(--inf-border)", userSelect: "none" }}
          onMouseMove={(e) => {
            const pt = toSvgCoords(e);
            setCursor(pt);
            if (drag) {
              const nx = Math.max(150, Math.min(570, pt.x - drag.dx));
              const ny = Math.max(48, Math.min(292, pt.y - drag.dy));
              setGates((prev) => prev.map((g) => (g.id === drag.id ? { ...g, x: nx, y: ny } : g)));
            }
          }}
          onMouseUp={() => setDrag(null)}
          onMouseLeave={() => setDrag(null)}
        >
          <defs>
            <pattern id="pcb-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1" fill="var(--inf-grid)" />
            </pattern>
          </defs>
          <rect width="720" height="340" fill="url(#pcb-grid)" />

          {gates.map((g) => {
            const p1 = g.in1 ? srcPos(g.in1) : null;
            const p2 = g.in2 ? srcPos(g.in2) : null;
            const s1 = g.in1 ? simulate(gates, g.in1, liveA, liveB) : null;
            const s2 = g.in2 ? simulate(gates, g.in2, liveA, liveB) : null;
            return (
              <g key={`w-${g.id}`}>
                {p1 && <path d={bezier(p1.x, p1.y, g.x - 36, g.y - 12)} fill="none" stroke={s1 === 1 ? "var(--inf-on)" : "var(--inf-wire-off)"} strokeWidth={s1 === 1 ? 3.5 : 2.5} />}
                {p2 && <path d={bezier(p2.x, p2.y, g.x - 36, g.y + 12)} fill="none" stroke={s2 === 1 ? "var(--inf-on)" : "var(--inf-wire-off)"} strokeWidth={s2 === 1 ? 3.5 : 2.5} />}
              </g>
            );
          })}
          {outPin && <path d={bezier(srcPos(outPin).x, srcPos(outPin).y, 636, 170)} fill="none" stroke={liveOut === 1 ? "var(--inf-on)" : "var(--inf-wire-off)"} strokeWidth={liveOut === 1 ? 4 : 2.5} />}
          {wiringFrom && <path d={bezier(srcPos(wiringFrom).x, srcPos(wiringFrom).y, cursor.x, cursor.y)} fill="none" stroke="var(--inf-accent)" strokeWidth={2.5} strokeDasharray="6 4" />}

          {(level.usesB ? ["IN_A", "IN_B"] : ["IN_A"]).map((id) => {
            const pos = srcPos(id);
            const val = id === "IN_A" ? liveA : liveB;
            return (
              <g key={id}>
                <rect x={22} y={pos.y - 20} width={56} height={40} rx={8} fill={val ? "var(--inf-on-bg)" : "var(--inf-surface-alt)"} stroke={val ? "var(--inf-on)" : "var(--inf-border)"} strokeWidth={2} style={{ cursor: "pointer" }} onClick={() => (id === "IN_A" ? setLiveA(liveA ? 0 : 1) : setLiveB(liveB ? 0 : 1))} />
                <text x={50} y={pos.y + 4} textAnchor="middle" fill={val ? "var(--inf-on)" : "var(--inf-text)"} fontSize={12} fontWeight={700} style={{ pointerEvents: "none" }}>{id === "IN_A" ? `A = ${val}` : `B = ${val}`}</text>
                <circle cx={pos.x} cy={pos.y} r={8} fill={wiringFrom === id ? "var(--inf-accent)" : val ? "var(--inf-on)" : "var(--inf-border)"} stroke="var(--inf-surface)" strokeWidth={2} style={{ cursor: "crosshair" }} onClick={() => setWiringFrom(wiringFrom === id ? null : id)} />
              </g>
            );
          })}

          {gates.map((g) => {
            const val = simulate(gates, g.id, liveA, liveB);
            return (
              <g key={g.id}>
                <path
                  d={`M ${g.x - 32} ${g.y - 26} L ${g.x + 2} ${g.y - 26} A 26 26 0 0 1 ${g.x + 2} ${g.y + 26} L ${g.x - 32} ${g.y + 26} Z`}
                  fill="var(--inf-surface-alt)"
                  stroke={val === 1 ? "var(--inf-on)" : "var(--inf-accent)"}
                  strokeWidth={2.2}
                  style={{ cursor: "grab" }}
                  onMouseDown={(e) => {
                    const pt = toSvgCoords(e as unknown as React.MouseEvent<SVGSVGElement>);
                    setDrag({ id: g.id, dx: pt.x - g.x, dy: pt.y - g.y });
                  }}
                />
                <circle cx={g.x + 33} cy={g.y} r={5} fill="var(--inf-surface-alt)" stroke={val === 1 ? "var(--inf-on)" : "var(--inf-accent)"} strokeWidth={2} />
                <text x={g.x - 6} y={g.y + 4} textAnchor="middle" fill="var(--inf-text)" fontSize={10} fontWeight={700} style={{ pointerEvents: "none" }}>{g.id}</text>
                <circle cx={g.x + 22} cy={g.y - 24} r={7} fill="var(--inf-border)" stroke="var(--inf-wire-off)" style={{ cursor: "pointer" }} onClick={() => removeGate(g.id)} />
                <text x={g.x + 22} y={g.y - 21} textAnchor="middle" fill="var(--inf-muted)" fontSize={10} style={{ pointerEvents: "none" }}>x</text>
                <circle cx={g.x - 36} cy={g.y - 12} r={7} fill={g.in1 ? "var(--inf-accent)" : "var(--inf-border)"} stroke="var(--inf-text)" strokeWidth={1.5} style={{ cursor: "crosshair" }} onClick={() => connectIn(g.id, "in1")} />
                <circle cx={g.x - 36} cy={g.y + 12} r={7} fill={g.in2 ? "var(--inf-accent)" : "var(--inf-border)"} stroke="var(--inf-text)" strokeWidth={1.5} style={{ cursor: "crosshair" }} onClick={() => connectIn(g.id, "in2")} />
                <circle cx={g.x + 42} cy={g.y} r={7.5} fill={wiringFrom === g.id ? "var(--inf-accent)" : val === 1 ? "var(--inf-on)" : "var(--inf-border)"} stroke="var(--inf-surface)" strokeWidth={2} style={{ cursor: "crosshair" }} onClick={() => setWiringFrom(wiringFrom === g.id ? null : g.id)} />
              </g>
            );
          })}

          <g>
            <circle cx={636} cy={170} r={8} fill={outPin ? "var(--inf-accent)" : "var(--inf-border)"} stroke="var(--inf-text)" strokeWidth={1.5} style={{ cursor: "crosshair" }} onClick={() => (wiringFrom ? (setOutPin(wiringFrom), setWiringFrom(null)) : setOutPin(null))} />
            <rect x={648} y={146} width={52} height={48} rx={10} fill={liveOut === 1 ? "var(--inf-on-bg)" : "var(--inf-surface-alt)"} stroke={liveOut === 1 ? "var(--inf-on)" : "var(--inf-border)"} strokeWidth={2} />
            <text x={674} y={175} textAnchor="middle" fill={liveOut === 1 ? "var(--inf-on)" : "var(--inf-muted)"} fontSize={16} fontWeight={700}>{liveOut === null ? "?" : liveOut}</text>
          </g>
        </svg>

        <div style={{ background: "var(--inf-surface-alt)", border: "1px solid var(--inf-border)", borderRadius: 10, padding: 12, fontSize: 12 }}>
          <div style={{ fontWeight: 700, marginBottom: 8, color: "var(--inf-muted)" }}>ТАБЛИЦА ИСТИННОСТИ</div>
          <div style={{ display: "grid", gridTemplateColumns: cols, textAlign: "center", color: "var(--inf-muted)", paddingBottom: 4, borderBottom: "1px solid var(--inf-border)" }}>
            <span>A</span>
            {level.usesB && <span>B</span>}
            <span>Выход</span>
            <span>Цель</span>
          </div>
          {rows.map((r, i) => {
            const got = simulate(gates, outPin, r[0], r[1]);
            const exp = level.target(r[0], r[1]);
            const ok = got === exp;
            return (
              <div key={i} style={{ display: "grid", gridTemplateColumns: cols, textAlign: "center", padding: "5px 0", borderBottom: "1px solid var(--inf-border)" }}>
                <span>{r[0]}</span>
                {level.usesB && <span>{r[1]}</span>}
                <span style={{ color: ok ? "var(--inf-on)" : "var(--inf-err)", fontWeight: 700 }}>{got === null ? "—" : got}</span>
                <span>{exp}</span>
              </div>
            );
          })}
          {status && (
            <div style={{ marginTop: 10, padding: 8, borderRadius: 6, background: status.ok ? "var(--inf-on-bg)" : "var(--inf-err-bg)", color: status.ok ? "var(--inf-on)" : "var(--inf-err)" }}>
              {status.text}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
