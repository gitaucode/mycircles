import React, { createContext, useContext, useState, useRef, ReactNode, useEffect } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Font, Ink } from '../constants/theme';

export type ToastType = 'success' | 'error' | 'info';

interface ToastContextType {
  show: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    if (toast) {
      // Animate in
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          friction: 6,
          useNativeDriver: true,
        }),
      ]).start();

      // Auto dismiss
      const timer = setTimeout(() => {
        hide();
      }, 3000);

      return () => clearTimeout(timer);
    }
  }, [toast]);

  const hide = () => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 20,
        friction: 6,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setToast(null);
    });
  };

  const show = (message: string, type: ToastType = 'info') => {
    setToast({ message, type });
  };

  let iconName = 'information-circle';
  let iconColor: string = Ink.white;
  
  if (toast?.type === 'success') {
    iconName = 'checkmark-circle';
    iconColor = '#12804A';
  } else if (toast?.type === 'error') {
    iconName = 'alert-circle';
    iconColor = '#C42B1D';
  }

  const insets = useSafeAreaInsets();

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {toast && (
        <View style={[styles.toastWrapper, { bottom: insets.bottom + 92 }]} pointerEvents="none">
          <Animated.View
            style={[
              styles.toast,
              { opacity, transform: [{ translateY }] },
            ]}
          >
            <Ionicons name={iconName as any} size={20} color={iconColor} />
            <Text style={styles.toastText}>{toast.message}</Text>
          </Animated.View>
        </View>
      )}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  toastWrapper: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 9999 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Ink.text, borderRadius: 26, paddingVertical: 14, paddingHorizontal: 20, maxWidth: 460 },
  toastText: { flexShrink: 1, color: Ink.white, fontFamily: Font.medium, fontSize: 15, lineHeight: 20 },
});
