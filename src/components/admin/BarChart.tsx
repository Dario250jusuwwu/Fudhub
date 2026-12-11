import { formatMT } from "@/lib/money";

/** Gráfico de barras leve (SVG), sem bibliotecas. */
export function BarChart({ data, height = 160 }: { data: Array<{ label: string; value: number }>; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = Math.max(data.length * 28, 280);
  return (
    <svg viewBox={`0 0 ${w} ${height + 24}`} className="w-full h-auto" role="img" aria-label="Gráfico de vendas">
      {data.map((d, i) => {
        const h = (d.value / max) * height;
        return (
          <g key={d.label}>
            <rect x={i * 28 + 4} y={height - h} width={20} height={Math.max(h, 1)} rx={4} fill={d.value ? "#e3121b" : "#333"}><title>{`${d.label}: ${formatMT(d.value)}`}</title></rect>
            <text x={i * 28 + 14} y={height + 16} textAnchor="middle" fontSize="9" fill="#999">{d.label}</text>
          </g>
        );
      })}
    </svg>
  );
}
