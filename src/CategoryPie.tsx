import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

// One brand hue, varying lightness, so the chart keeps the single-primary-colour look.
const shade = (i: number, n: number) =>
  `hsl(43 70% ${28 + (i * 50) / Math.max(1, n - 1)}%)`;
export default function CategoryPie({
  data,
}: {
  data: { name: string; value: number }[];
}) {
  if (!data.length) return <p className="muted">ยังไม่มีทรัพย์สิน</p>;
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <>
      <div style={{ width: "100%", height: 220 }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={55}
              outerRadius={95}
              paddingAngle={2}
              stroke="#fff"
            >
              {data.map((_, i) => (
                <Cell key={i} fill={shade(i, data.length)} />
              ))}
            </Pie>
            <Tooltip
              formatter={(v: any, n: any) => [
                v + " รายการ (" + Math.round((v / total) * 100) + "%)",
                n,
              ]}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="legend-list">
        {data.map((d, i) => (
          <li key={d.name}>
            <i style={{ background: shade(i, data.length) }} />
            {d.name}
            <b>{d.value}</b>
          </li>
        ))}
      </ul>
    </>
  );
}
