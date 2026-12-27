import React, { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform,
  ActivityIndicator, Image, KeyboardAvoidingView, Modal, Pressable, ScrollView,
  StyleProp, StyleSheet, Text, TextInput, TextInputProps, TextProps, TextStyle, View, ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Pic from './Pic';
import { USER_AVATARS } from '../constants/assets';
import { Font, glowOf, Ink, Night, softOf, toNight } from '../constants/theme';
import { isLight } from '../lib/look';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Circle, Face as FaceData } from '../data/mockData';

const TYPE: Record<string, TextStyle> = {
  title: { fontFamily: Font.strong, fontSize: 30, lineHeight: 35, letterSpacing: -1 },
  heading: { fontFamily: Font.strong, fontSize: 19, lineHeight: 24, letterSpacing: -0.35 },
  label: { fontFamily: Font.medium, fontSize: 16, lineHeight: 21, letterSpacing: -0.15 },
  body: { fontFamily: Font.regular, fontSize: 16, lineHeight: 22 },
  small: { fontFamily: Font.regular, fontSize: 14, lineHeight: 19 },
};

// Anything inside sits on a photo, so it keeps the night colours in both looks.
const Photo = createContext(false);
export const OnPhoto = ({ children }: { children: ReactNode }) => <Photo.Provider value>{children}</Photo.Provider>;
// Pop-ups opened from there are ordinary again.
export const OffPhoto = ({ children }: { children: ReactNode }) => <Photo.Provider value={false}>{children}</Photo.Provider>;

// A whole screen of photos, dark in both looks.
export function night<P extends object>(Screen: React.ComponentType<P>) {
  return function NightScreen(props: P) { return <OnPhoto><StatusBar style="light" /><Screen {...props} /></OnPhoto>; };
}

export const useInk = () => (useContext(Photo) ? Night : Ink);

export function T({ as = 'body', color, style, ...rest }: TextProps & { as?: keyof typeof TYPE; color?: string }) {
  const plain = color ?? (as === 'small' ? Ink.soft : Ink.text), photo = useContext(Photo);
  return <Text {...rest} style={[TYPE[as], { color: photo ? toNight(plain) : plain }, style]} />;
}

export function Button({ label, onPress, busy, disabled, kind = 'solid', icon, style }: {
  label: string; onPress: () => void; busy?: boolean; disabled?: boolean; kind?: 'solid' | 'quiet' | 'glass' | 'danger';
  icon?: keyof typeof Ionicons.glyphMap; style?: StyleProp<ViewStyle>;
}) {
  const ink = useInk();
  const back = kind === 'danger' ? '#C93226' : kind === 'solid' ? ink.text : ink.glass;
  const front = kind === 'danger' ? '#FFFFFF' : kind === 'solid' ? ink.white : ink.text;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || busy, busy }}
      onPress={onPress} disabled={disabled || busy}
      style={({ pressed }) => [s.button, { backgroundColor: back, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 }, style]}
    >
      {busy ? <ActivityIndicator color={front} /> : (
        <>
          {icon && <Ionicons name={icon} size={18} color={front} />}
          <Text style={[TYPE.label, { color: front }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color = Ink.text, back = 'transparent', size = 24, disabled }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; color?: string; back?: string; size?: number; disabled?: boolean;
}) {
  const photo = useContext(Photo);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
      style={({ pressed }) => [s.iconButton, { backgroundColor: photo ? toNight(back) : back, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}>
      <Ionicons name={icon} size={size} color={photo ? toNight(color) : color} />
    </Pressable>
  );
}

export function Field({ label, hint, error, style, quietLabel, ...input }: TextInputProps & { label: string; hint?: string; error?: string; quietLabel?: boolean }) {
  const secret = Boolean(input.secureTextEntry);
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {!quietLabel && <T as="label">{label}</T>}
      <View style={{ justifyContent: 'center' }}>
        <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" accessibilityLabel={label} placeholderTextColor={Ink.soft} {...input} secureTextEntry={secret && !shown}
          style={[s.input, secret ? { paddingRight: 54 } : null, error ? { borderColor: Ink.danger } : null, style]} />
        {secret && (
          <View style={{ position: 'absolute', right: 6 }}>
            <IconButton icon={shown ? 'eye-off-outline' : 'eye-outline'} label={shown ? 'Hide password' : 'Show password'} size={21} color={Ink.soft} onPress={() => setShown(!shown)} />
          </View>
        )}
      </View>
      {error || hint ? <T as="small" color={error ? Ink.danger : undefined}>{error || hint}</T> : null}
    </View>
  );
}

// A person. Coloured initials until they choose a picture, so no two strangers look the same.
export function Face({ face, size = 40, edge }: { face?: Partial<FaceData> | null; size?: number; edge?: string }) {
  const [back, front] = softOf(face?.gradientIndex);
  const source = face?.avatarId ? USER_AVATARS[face.avatarId] : undefined;
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={[round, { backgroundColor: back, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
      edge ? { borderWidth: 2, borderColor: edge } : null]}>
      {face?.photoUri ? <Pic uri={face.photoUri} size={size > 100 ? 'm' : 's'} style={{ width: '100%', height: '100%' }} />
        : source ? <Image source={source} style={{ width: '100%', height: '100%' }} />
        : <Text style={{ fontFamily: Font.medium, fontSize: size * (size < 34 ? 0.42 : 0.36), color: front }}>{face?.initials || '?'}</Text>}
    </View>
  );
}

// A circle's picture is its people. [size, left, top] as fractions of the whole.
const SEATS: Record<number, number[][]> = {
  1: [[1, 0, 0]],
  2: [[0.72, 0, 0], [0.62, 0.38, 0.38]],
  3: [[0.63, 0.185, 0], [0.53, 0, 0.47], [0.53, 0.47, 0.47]],
};
export function Cluster({ faces = [], size = 54, edge = Ink.white }: { faces?: Partial<FaceData>[]; size?: number; edge?: string }) {
  const shown = faces.slice(0, 3);
  return (
    <View style={{ width: size, height: size }}>
      {(SEATS[shown.length] ?? []).map(([scale, left, top], i) => (
        <View key={i} style={{ position: 'absolute', left: left * size, top: top * size }}>
          <Face face={shown[i]} size={Math.round(scale * size)} edge={shown.length > 1 ? edge : undefined} />
        </View>
      ))}
    </View>
  );
}

type Covered = Partial<Pick<Circle, 'coverUri' | 'faces' | 'gradientIndex'>>;

// The circle's photo. Until it has one, a member's picture stands in, then a plain glow.
// `small` is for thumbnails.
export function Cover({ circle, blur = 0, small }: { circle?: Covered | null; blur?: number; small?: boolean }) {
  const person = circle?.faces?.find((f) => f.photoUri || (f.avatarId && USER_AVATARS[f.avatarId]));
  const uri = circle?.coverUri ?? person?.photoUri;
  const drawn = !uri && person?.avatarId ? USER_AVATARS[person.avatarId] : null;
  const look = { resizeMode: 'cover' as const, blurRadius: blur, style: [StyleSheet.absoluteFill, { width: '100%' as const, height: '100%' as const }, blur ? { transform: [{ scale: 1.5 }] } : null] };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <LinearGradient colors={glowOf(circle?.gradientIndex)} style={StyleSheet.absoluteFill} />
      {uri ? <Pic uri={uri} size={small ? 's' : 'm'} {...look} /> : drawn ? <Image source={drawn} {...look} /> : null}
    </View>
  );
}

// The same photo, melted into the background of a whole screen.
export function Backdrop({ circle, dim = 0.34 }: { circle?: Covered | null; dim?: number }) {
  // By day it is a pale wash instead of a dark one.
  const day = isLight && !useContext(Photo), veil = day ? Ink.veil : Night.veil, from = day ? Math.min(0.9, dim + 0.36) : dim;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Cover circle={circle} blur={45} />
      <LinearGradient colors={[`rgba(${veil},${from})`, `rgba(${veil},${Math.min(day ? 0.97 : 1, from + (day ? 0.15 : 0.3))})`]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

// The warm light behind sign-up and other forms, the same one as the welcome screen.
const SHEET_LIGHT = { faces: [{ initials: '', gradientIndex: 5, avatarId: 'avatar_5' }] };

// Every form and secondary screen shares this frame.
// `solid` is the plain night page, for questions. `clear` shows whatever the screen put behind. Otherwise a soft blurred light sits behind.
export function Sheet({ title, children, footer, onClose, close = 'close', solid, clear, right }: {
  title?: string; children: ReactNode; footer?: ReactNode; onClose?: (() => void) | null; close?: 'close' | 'chevron-back'; solid?: boolean; clear?: boolean; right?: ReactNode;
}) {
  const photo = useContext(Photo), day = isLight && !photo; // by day a clean page is nicer than a tinted one
  return (
    <View style={clear ? { flex: 1 } : [s.screen, photo && { backgroundColor: Night.white }]}>
    {!solid && !clear && !day && <Backdrop circle={SHEET_LIGHT} dim={0.42} />}
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={s.bar}>
          {onClose !== null && <IconButton icon={close} label={close === 'close' ? 'Close' : 'Back'} onPress={onClose ?? goBack} />}
          <T as="heading" style={{ flex: 1 }}>{title}</T>
          {right}
        </View>
        <ScrollView contentContainerStyle={s.sheetBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
        {footer ? <View style={s.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
    </View>
  );
}

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/(tabs)/home');
}

export function Confirm({ open, title, text, action, onYes, onNo, busy, safe }: {
  open: boolean; title: string; text: string; action: string; onYes: () => void; onNo: () => void; busy?: boolean; safe?: boolean; // nothing is lost, so no red
}) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onNo}><OffPhoto>
      <View style={s.veil}>
        <Pressable accessibilityLabel="Cancel" style={StyleSheet.absoluteFill} onPress={onNo} />
        <View style={s.confirm}>
          <T as="heading">{title}</T>
          <T color={Ink.muted}>{text}</T>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            <Button label="Cancel" kind="quiet" onPress={onNo} style={{ flex: 1 }} />
            <Button label={action} kind={safe ? 'solid' : 'danger'} busy={busy} onPress={onYes} style={{ flex: 1 }} />
          </View>
        </View>
      </View></OffPhoto>
    </Modal>
  );
}

// Goes on top of a page while something small is open over it, so a tap anywhere else, a swipe or Android's back button closes that first.
export function TapAway({ onClose, label = 'Close' }: { onClose: () => void; label?: string }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { close.current(); return true; });
    return () => back.remove();
  }, []);
  return <Pressable accessibilityLabel={label} style={StyleSheet.absoluteFill} onPress={onClose} onTouchMove={onClose} />;
}

export type Action = { label: string; icon: keyof typeof Ionicons.glyphMap; danger?: boolean; onPress: () => void };

// A short list of things you can do with one message or one person.
export function ActionMenu({ title, actions, onClose, top }: { title: string; actions: Action[] | null; onClose: () => void; top?: ReactNode }) {
  return (
    <Modal visible={Boolean(actions)} transparent animationType="fade" onRequestClose={onClose}><OffPhoto>
      <View style={[s.veil, { justifyContent: 'flex-end' }]}>
        <Pressable accessibilityLabel="Close menu" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[s.confirm, { gap: 2, paddingHorizontal: 12, maxWidth: 480 }]}>
          <T as="small" numberOfLines={1} style={{ paddingHorizontal: 12, paddingBottom: 6 }}>{title}</T>
          {top}
          {actions?.map((action) => (
            <Pressable key={action.label} accessibilityRole="button" accessibilityLabel={action.label} onPress={() => { onClose(); action.onPress(); }}
              style={({ pressed }) => [s.action, pressed && { backgroundColor: Ink.glass }]}>
              <Ionicons name={action.icon} size={21} color={action.danger ? Ink.danger : Ink.text} />
              <T as="label" color={action.danger ? Ink.danger : Ink.text}>{action.label}</T>
            </Pressable>
          ))}
        </View>
      </View></OffPhoto>
    </Modal>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Ink.white },
  button: { minHeight: 52, borderRadius: 26, paddingHorizontal: 22, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 54, borderRadius: 14, borderWidth: 1.5, borderColor: Ink.glassEdge, paddingHorizontal: 16, paddingVertical: 12,
    fontFamily: Font.regular, fontSize: 16, color: Ink.text, backgroundColor: Ink.input },
  bar: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 6 },
  glass: { backgroundColor: Ink.bubble, borderWidth: 1, borderColor: Ink.glassEdge },
  nightGlass: { backgroundColor: Night.glass, borderWidth: 1, borderColor: Night.glassEdge },
  sheetBody: { padding: 20, paddingTop: 10, gap: 22, flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  footer: { paddingHorizontal: 20, paddingVertical: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 12, borderRadius: 16 },
  veil: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  confirm: { backgroundColor: Ink.raised, borderRadius: 24, padding: 22, gap: 10, width: '100%', maxWidth: 380 },
});

export const glass = s.glass, nightGlass = s.nightGlass;
