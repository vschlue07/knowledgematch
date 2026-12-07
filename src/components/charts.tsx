import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { scoreColor } from "./common";
import { fmtShort } from "@/lib/utils";

const axisStyle = { fontSize: 12, fill: "#64748B" };

function TooltipBox({ active, payload, label, unit = "%" }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lift">
      {label && <div className="mb-1 font-medium text-slate-900">{label}</div>}
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-slate-600">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color ?? p.payload?.fill }} />
          {p.name}: <span className="font-semibold text-slate-900">{p.value === null ? "–" : `${p.value} ${unit}`}</span>
        </div>
      ))}
    </div>
  );
}

/** Horizontaler Balken pro Fach bzw. Thema, eingefärbt nach Wissensstand. */
export function KnowledgeBarChart({ data, height, onSelect }: { data: { id: string; name: string; score: number | null }[]; height?: number; onSelect?: (id: string) => void }) {
  const h = height ?? Math.max(160, data.length * 44 + 20);
  const rows = data.map((d) => ({ ...d, value: d.score ?? 0 }));
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 44, bottom: 4, left: 4 }} barCategoryGap={10}>
        <CartesianGrid horizontal={false} stroke="#F1F5F9" />
        <XAxis type="number" domain={[0, 100]} tick={axisStyle} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" width={170} tick={{ ...axisStyle, fill: "#334155" }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: "#F8FAFC" }} content={<TooltipBox />} />
        <Bar dataKey="value" name="Wissensstand" radius={[0, 6, 6, 0]} maxBarSize={22} onClick={(d: any) => onSelect?.(d.id)} className={onSelect ? "cursor-pointer" : undefined}>
          {rows.map((r) => (
            <Cell key={r.id} fill={scoreColor(r.score)} />
          ))}
          <LabelList dataKey="score" position="right" formatter={(v: any) => (v === null || v === undefined ? "–" : `${v} %`)} style={{ fontSize: 12, fontWeight: 600, fill: "#0F172A" }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Verlauf von Testergebnis und Wissensstand über die Zeit. */
export function TrendChart({ data, height = 260 }: { data: { date: string; score: number; knowledge: number | null }[]; height?: number }) {
  const rows = data.map((d) => ({ ...d, label: fmtShort(d.date) }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
        <CartesianGrid stroke="#F1F5F9" vertical={false} />
        <XAxis dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} />
        <YAxis domain={[0, 100]} tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
        <Tooltip content={<TooltipBox />} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "#475569" }} />
        <Line type="monotone" dataKey="score" name="Testergebnis" stroke="#CBD5E1" strokeWidth={2} dot={{ r: 3, fill: "#CBD5E1" }} activeDot={{ r: 5 }} />
        <Line type="monotone" dataKey="knowledge" name="Wissensstand" stroke="#7C3AED" strokeWidth={2.5} dot={{ r: 3, fill: "#7C3AED" }} activeDot={{ r: 5 }} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  );
}
