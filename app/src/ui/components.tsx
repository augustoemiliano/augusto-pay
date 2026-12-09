import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Tone } from '@/lib/labels';
import { AlertIcon, BackIcon, CloseIcon, EyeIcon, EyeOffIcon, LogoMark } from './icons';
import { font, radius, space, type, usePalette } from './theme';

/** Animated's native driver is missing on web, where it falls back with a console warning. */
export const NATIVE_DRIVER = Platform.OS !== 'web';

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);
  return reduced;
}

/** Fades and lifts content in once, on mount. Skipped when the user asks for less motion. */
export function FadeIn({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: reduced ? 0 : 220, delay: reduced ? 0 : delay, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE_DRIVER }).start();
  }, [t, delay, reduced]);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [8, 0] });
  return <Animated.View style={[{ opacity: t, transform: [{ translateY }] }, style]}>{children}</Animated.View>;
}

type TProps = { v?: keyof typeof type; color?: string; center?: boolean; num?: boolean; style?: StyleProp<TextStyle>; children: ReactNode; lines?: number };

export function T({ v = 'body', color, center, num, style, children, lines }: TProps) {
  const c = usePalette();
  return (
    <Text
      numberOfLines={lines}
      style={[type[v], { color: color ?? c.ink }, center && { textAlign: 'center' }, num && { fontVariant: ['tabular-nums'] }, style]}>
      {children}
    </Text>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'onHero';
  icon?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  size?: 'lg' | 'md';
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, variant = 'primary', icon, loading, disabled, size = 'lg', style }: ButtonProps) {
  const c = usePalette();
  const look = {
    primary: { bg: c.primary, fg: c.onPrimary, border: c.primary },
    accent: { bg: c.accent, fg: c.onAccent, border: c.accent },
    secondary: { bg: c.surface, fg: c.ink, border: c.line },
    ghost: { bg: 'transparent', fg: c.accent, border: 'transparent' },
    danger: { bg: c.surface, fg: c.bad, border: c.line },
    onHero: { bg: 'rgba(255,255,255,0.08)', fg: c.onHero, border: 'rgba(255,255,255,0.18)' },
  }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.button,
        { height: size === 'lg' ? 54 : 44, backgroundColor: look.bg, borderColor: look.border, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        pressed && !off && { transform: [{ scale: 0.985 }] },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <>
          {icon}
          <T v={size === 'lg' ? 'bodyStrong' : 'smStrong'} color={look.fg}>
            {label}
          </T>
        </>
      )}
    </Pressable>
  );
}

export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const c = usePalette();
  return <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }, padded && { padding: space(5) }, style]}>{children}</View>;
}

/** Page shell: background, safe areas and optional scrolling. */
export function Screen({ children, scroll = true, bg, edges = 'both', contentStyle, refresh }: {
  children: ReactNode;
  scroll?: boolean;
  bg?: string;
  edges?: 'both' | 'top' | 'bottom' | 'none';
  contentStyle?: StyleProp<ViewStyle>;
  refresh?: ReactNode;
}) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const pad = {
    paddingTop: edges === 'both' || edges === 'top' ? insets.top : 0,
    paddingBottom: edges === 'both' || edges === 'bottom' ? insets.bottom : 0,
  };
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: bg ?? c.bg }, pad, contentStyle]}>{children}</View>;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: bg ?? c.bg }}
      contentContainerStyle={[pad, contentStyle]}
      keyboardShouldPersistTaps="handled"
      refreshControl={refresh as never}>
      {children}
    </ScrollView>
  );
}

/** Screen header: back or close on the left, centered title. */
export function TopBar({ title, onBack, close, tone = 'default', right }: { title?: string; onBack?: () => void; close?: boolean; tone?: 'default' | 'hero'; right?: ReactNode }) {
  const c = usePalette();
  const fg = tone === 'hero' ? c.onHero : c.ink;
  return (
    <View style={styles.topbar}>
      <View style={styles.topbarSide}>
        {onBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel={close ? 'Fechar' : 'Voltar'} onPress={onBack} hitSlop={12} style={styles.iconButton}>
            {close ? <CloseIcon color={fg} /> : <BackIcon color={fg} />}
          </Pressable>
        ) : null}
      </View>
      <T v="bodyStrong" color={fg} center lines={1} style={{ flex: 1 }}>
        {title ?? ''}
      </T>
      <View style={[styles.topbarSide, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
  );
}

export function Badge({ label, tone, style }: { label: string; tone: Tone; style?: StyleProp<ViewStyle> }) {
  const c = usePalette();
  const map: Record<Tone, [string, string]> = { ok: [c.okSoft, c.ok], bad: [c.badSoft, c.bad], warn: [c.warnSoft, c.warn], neutral: [c.soft, c.muted] };
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }, style]}>
      <View style={[styles.badgeDot, { backgroundColor: fg }]} />
      <T v="xs" color={fg}>
        {label}
      </T>
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const c = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: active ? c.primary : c.surface, borderColor: active ? c.primary : c.line }]}>
      <T v="smStrong" color={active ? c.onPrimary : c.ink}>
        {label}
      </T>
    </Pressable>
  );
}

/** Grey placeholder block that pulses while data loads. */
export function Skeleton({ h = 16, w = '100%', r = radius.sm, style }: { h?: number; w?: ViewStyle['width']; r?: number; style?: StyleProp<ViewStyle> }) {
  const c = usePalette();
  const reduced = useReducedMotion();
  const t = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 700, useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(t, { toValue: 0.5, duration: 700, useNativeDriver: NATIVE_DRIVER }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, reduced]);
  return <Animated.View style={[{ height: h, width: w, borderRadius: r, backgroundColor: c.soft, opacity: t }, style]} />;
}

/** Empty and error states share one layout: icon, title, text, optional action. */
export function StateView({ title, text, action, onAction, tone = 'neutral', icon }: {
  title: string;
  text?: string;
  action?: string;
  onAction?: () => void;
  tone?: 'neutral' | 'bad';
  icon?: ReactNode;
}) {
  const c = usePalette();
  return (
    <View style={styles.state} accessibilityLiveRegion="polite">
      <View style={[styles.stateIcon, { backgroundColor: tone === 'bad' ? c.badSoft : c.soft }]}>
        {icon ?? <AlertIcon color={tone === 'bad' ? c.bad : c.muted} />}
      </View>
      <T v="bodyStrong" center>
        {title}
      </T>
      {text ? (
        <T v="sm" color={c.muted} center style={{ maxWidth: 280 }}>
          {text}
        </T>
      ) : null}
      {action && onAction ? <Button label={action} onPress={onAction} variant="secondary" size="md" style={{ marginTop: space(2), paddingHorizontal: space(5) }} /> : null}
    </View>
  );
}

type FieldProps = TextInputProps & { label: string; error?: string | null; hint?: string; secret?: boolean };

export function Field({ label, error, hint, secret, style, ...input }: FieldProps) {
  const c = usePalette();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const border = error ? c.bad : focused ? c.accent : c.line;
  return (
    <View style={{ gap: space(1.5) }}>
      <T v="smStrong">{label}</T>
      <Pressable onPress={() => ref.current?.focus()} style={[styles.field, { borderColor: border, backgroundColor: c.surface }, focused && { borderWidth: 1.5 }]}>
        <TextInput
          ref={ref}
          placeholderTextColor={c.faint}
          secureTextEntry={secret && hidden}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, { color: c.ink }, style]}
          accessibilityLabel={label}
          {...input}
        />
        {secret ? (
          <Pressable accessibilityRole="button" accessibilityLabel={hidden ? 'Mostrar senha' : 'Esconder senha'} onPress={() => setHidden((h) => !h)} hitSlop={10}>
            {hidden ? <EyeIcon color={c.muted} /> : <EyeOffIcon color={c.muted} />}
          </Pressable>
        ) : null}
      </Pressable>
      {error ? (
        <T v="xs" color={c.bad}>
          {error}
        </T>
      ) : hint ? (
        <T v="xs" color={c.muted}>
          {hint}
        </T>
      ) : null}
    </View>
  );
}

export function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const c = usePalette();
  return (
    <View style={styles.row}>
      <T v="sm" color={c.muted}>
        {label}
      </T>
      <T v={strong ? 'bodyStrong' : 'smStrong'} num style={{ flexShrink: 1, textAlign: 'right' }}>
        {value}
      </T>
    </View>
  );
}

export function Divider({ dashed, style }: { dashed?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = usePalette();
  return <View style={[{ borderTopWidth: 1, borderColor: c.line, borderStyle: dashed ? 'dashed' : 'solid' }, style]} />;
}

export function Wordmark({ inverse }: { inverse?: boolean }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
      <LogoMark size={30} tile={inverse ? '#FFFFFF' : c.hero} color={inverse ? '#0B1E3A' : '#FFFFFF'} />
      <T v="bodyStrong" color={inverse ? c.onHero : c.ink} style={{ fontFamily: font.bold, letterSpacing: -0.3 }}>
        Augusto Pay
      </T>
    </View>
  );
}

/** Bottom sheet that slides up over a dim overlay. Used instead of native pickers. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const t = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) setMounted(true);
    Animated.timing(t, { toValue: visible ? 1 : 0, duration: reduced ? 0 : visible ? 240 : 180, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE_DRIVER }).start(
      ({ finished }) => finished && !visible && setMounted(false),
    );
  }, [visible, t, reduced]);

  if (!mounted) return null;
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [400, 0] });
  return (
    <Modal transparent visible statusBarTranslucent onRequestClose={onClose} animationType="none">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay, opacity: t }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Fechar" />
      </Animated.View>
      <View style={styles.sheetWrap} pointerEvents="box-none">
        <Animated.View style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: insets.bottom + space(4), transform: [{ translateY }] }]}>
          <View style={[styles.grabber, { backgroundColor: c.line }]} />
          <T v="h2" style={{ paddingHorizontal: space(5), marginBottom: space(2) }}>
            {title}
          </T>
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

/** Centered confirm dialog for actions that can't be undone. */
export function ConfirmDialog({ visible, title, text, confirm, onConfirm, onCancel, loading, danger }: {
  visible: boolean;
  title: string;
  text: string;
  confirm: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
  danger?: boolean;
}) {
  const c = usePalette();
  return (
    <Modal transparent visible={visible} animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]} onPress={onCancel} accessibilityLabel="Fechar" />
      <View style={styles.dialogWrap} pointerEvents="box-none">
        <View accessibilityRole="alert" style={[styles.dialog, { backgroundColor: c.surface }]}>
          <T v="h2">{title}</T>
          <T v="sm" color={c.muted} style={{ marginTop: space(2) }}>
            {text}
          </T>
          <View style={{ flexDirection: 'row', gap: space(3), marginTop: space(6) }}>
            <Button label="Cancelar" variant="secondary" size="md" onPress={onCancel} style={{ flex: 1 }} />
            <Button label={confirm} size="md" onPress={onConfirm} loading={loading} style={[{ flex: 1 }, danger && { backgroundColor: c.bad, borderColor: c.bad }]} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: radius.md, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(2), paddingHorizontal: space(4) },
  card: { borderRadius: radius.lg, borderWidth: 1 },
  topbar: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(3) },
  topbarSide: { width: 48 },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space(1.5), paddingHorizontal: space(2.5), paddingVertical: space(1), borderRadius: radius.full },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  chip: { paddingHorizontal: space(4), height: 36, borderRadius: radius.full, borderWidth: 1, justifyContent: 'center' },
  state: { alignItems: 'center', paddingVertical: space(10), paddingHorizontal: space(6), gap: space(2) },
  stateIcon: { width: 48, height: 48, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', marginBottom: space(2) },
  field: { height: 52, borderRadius: radius.md, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(4), gap: space(2) },
  input: { flex: 1, height: '100%', fontFamily: font.regular, fontSize: 16, outlineStyle: 'none' } as unknown as TextStyle,
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space(4), paddingVertical: space(2.5) },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 520, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: space(3), maxHeight: '80%' },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: space(4) },
  dialogWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space(6) },
  dialog: { width: '100%', maxWidth: 380, borderRadius: radius.xl, padding: space(6) },
});
