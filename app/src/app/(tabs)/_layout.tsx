import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/ui/components';
import { CalendarIcon, HomeIcon, ListIcon, UserIcon } from '@/ui/icons';
import { space, usePalette } from '@/ui/theme';

const TABS = {
  index: { label: 'Início', Icon: HomeIcon },
  sales: { label: 'Vendas', Icon: ListIcon },
  receivables: { label: 'Recebíveis', Icon: CalendarIcon },
  account: { label: 'Conta', Icon: UserIcon },
} as const;

export default function TabsLayout() {
  const c = usePalette();
  return (
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }} tabBar={(p) => <TabBar {...p} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="sales" />
      <Tabs.Screen name="receivables" />
      <Tabs.Screen name="account" />
    </Tabs>
  );
}

function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { backgroundColor: c.surface, borderColor: c.line, paddingBottom: insets.bottom }]} accessibilityRole="tablist">
      {state.routes.map((route, i) => {
        const tab = TABS[route.name as keyof typeof TABS];
        if (!tab) return null;
        const active = state.index === i;
        const color = active ? c.accent : c.faint;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            onPress={() => {
              const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!active && !e.defaultPrevented) navigateToTab(route.key);
            }}
            style={styles.tab}>
            <View style={[styles.indicator, { backgroundColor: active ? c.accent : 'transparent' }]} />
            <tab.Icon size={22} color={color} />
            <T v="xs" color={active ? c.ink : c.faint}>
              {tab.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1 },
  tab: { flex: 1, alignItems: 'center', gap: space(1), paddingTop: space(2.5), paddingBottom: space(2), minHeight: 60 },
  indicator: { position: 'absolute', top: -1, width: 28, height: 2, borderRadius: 1 },
});
