import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Box, List, ListItem, ListItemText, Typography } from "@mui/material";

// One brand hue, varying lightness, so the chart keeps the single-primary-colour look.
const shade = (i: number, n: number) =>
  `hsl(43 70% ${28 + (i * 50) / Math.max(1, n - 1)}%)`;
export default function CategoryPie({
  data,
}: {
  data: { name: string; value: number }[];
}) {
  if (!data.length)
    return (
      <Typography variant="body2" color="text.secondary">
        ยังไม่มีทรัพย์สิน
      </Typography>
    );
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <>
      <Box sx={{ width: "100%", height: { xs: 200, sm: 220 } }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="55%"
              outerRadius="90%"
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
      </Box>
      <List dense disablePadding>
        {data.map((d, i) => (
          <ListItem
            key={d.name}
            disableGutters
            secondaryAction={
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {d.value}
              </Typography>
            }
            sx={{ pr: 5 }}
          >
            <Box
              sx={{
                width: 12,
                height: 12,
                borderRadius: "50%",
                flexShrink: 0,
                mr: 1.5,
                bgcolor: shade(i, data.length),
              }}
            />
            <ListItemText primary={d.name} slotProps={{ primary: { noWrap: true } }} />
          </ListItem>
        ))}
      </List>
    </>
  );
}
