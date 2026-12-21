import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
export default function Chart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={275}>
      <BarChart layout="vertical" data={data}>
        <XAxis
          domain={[0, (max) => Math.max(1, max)]}
          type="number"
          allowDecimals={false}
          fontSize={12}
          stroke="var(--muted)"
        />
        <YAxis
          width={105}
          type="category"
          dataKey="status"
          fontSize={12}
          stroke="var(--muted)"
          axisLine={false}
          tickLine={false}
        />
        <Tooltip cursor={false} contentStyle={{ background: 'var(--surface)' }} />
        <Bar dataKey="count" fill="var(--teal)" radius={[0, 5, 5, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  )
}
