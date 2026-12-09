import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { money, weekdayShort } from '@/lib/format';
import { T } from './components';
import { space, usePalette } from './theme';

type Day = { date: string; total_cents: number };

/** Seven-day bars. The last bar (today) uses the accent; tapping a bar shows its value. */
export function BarChart({ days, height = 120 }: { days: Day[]; height?: number }) {
  const c = usePalette();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.total_cents), 1);
  const gap = 10;
  const barW = width > 0 ? (width - gap * (days.length - 1)) / days.length : 0;
  const shown = picked ?? days.length - 1;

  return (
    <View style={{ gap: space(2) }}>
      <T v="xs" color={c.muted} num>
        {days[shown] ? `${weekdayShort(days[shown].date)}: ${money(days[shown].total_cents)}` : ' '}
      </T>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height }} accessibilityRole="image" accessibilityLabel="Vendas dos últimos 7 dias">
        {width > 0 ? (
          <Svg width={width} height={height}>
            {days.map((d, i) => {
              // Empty days still show a sliver so the week reads as seven slots.
              const h = Math.max((d.total_cents / max) * (height - 4), 3);
              const active = i === shown;
              return (
                <Rect
                  key={d.date}
                  x={i * (barW + gap)}
                  y={height - h}
                  width={barW}
                  height={h}
                  rx={5}
                  fill={active ? c.accent : c.soft}
                />
              );
            })}
          </Svg>
        ) : null}
        {/* Tap targets live outside the SVG: Rect.onPress leaks responder props into the DOM on web */}
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row', gap }]}>
          {days.map((d, i) => (
            <Pressable
              key={d.date}
              style={{ flex: 1 }}
              onPress={() => setPicked(i)}
              accessibilityRole="button"
              accessibilityLabel={`${weekdayShort(d.date)}: ${money(d.total_cents)}`}
            />
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap }}>
        {days.map((d, i) => (
          <T key={d.date} v="xs" color={i === shown ? c.ink : c.faint} center style={{ flex: 1 }}>
            {weekdayShort(d.date)}
          </T>
        ))}
      </View>
    </View>
  );
}
