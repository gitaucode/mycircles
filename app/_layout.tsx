import { Platform } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';

import UpdateBar from '../components/UpdateBar';
import NotificationTaps from '../components/NotificationTaps';
import { AuthProvider } from '../contexts/AuthContext';
import { ToastProvider } from '../providers/ToastProvider';
import { isLight } from '../lib/look';
import { Ink } from '../constants/theme';

// The window behind the app, so nothing flashes the other colour.
if (Platform.OS === 'web') {
  if (typeof document !== 'undefined') { document.documentElement.style.colorScheme = isLight ? 'light' : 'dark'; document.body.style.backgroundColor = Ink.white; }
} else SystemUI.setBackgroundColorAsync(Ink.white).catch(() => {});

export default function RootLayout() {
  const [loaded, failed] = useFonts({ Geist_400Regular, Geist_500Medium, Geist_600SemiBold });
  if (!loaded && !failed) return null; // if a font fails, the system font takes over

  const modal = { presentation: 'modal', animation: 'slide_from_bottom' } as const;
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ToastProvider>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <StatusBar style={isLight ? 'dark' : 'light'} />
            <NotificationTaps />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Ink.white } }}>
              <Stack.Screen name="onboarding" options={{ animation: 'fade', gestureEnabled: false }} />
              <Stack.Screen name="circle/[id]/chat" options={{ animation: 'slide_from_right' }} />
              <Stack.Screen name="circle/[id]/detail" options={{ animation: 'slide_from_right' }} />
              <Stack.Screen name="moment/[id]" options={{ animation: 'fade' }} />
              <Stack.Screen name="story/[circleId]" options={{ animation: 'fade' }} />
              <Stack.Screen name="watch" options={{ animation: 'fade' }} />
              <Stack.Screen name="music/[id]" options={{ animation: 'slide_from_right' }} />
              <Stack.Screen name="post/[id]" options={{ animation: 'slide_from_right' }} />
              <Stack.Screen name="person/[username]" options={{ animation: 'slide_from_right' }} />
              <Stack.Screen name="discover" options={{ animation: 'fade' }} />
              <Stack.Screen name="reports" options={{ animation: 'slide_from_right' }} />
              <Stack.Screen name="settings" options={{ animation: 'slide_from_right' }} />
              <Stack.Screen name="happening" options={{ animation: 'slide_from_right' }} />
              <Stack.Screen name="modal/new-post" options={modal} />
              <Stack.Screen name="modal/new-story" options={modal} />
              <Stack.Screen name="modal/edit-photo" options={{ animation: 'fade', gestureEnabled: false }} />
              <Stack.Screen name="modal/song" options={modal} />
              <Stack.Screen name="player" options={modal} />
              <Stack.Screen name="modal/free" options={modal} />
              <Stack.Screen name="modal/sign" options={modal} />
              <Stack.Screen name="stars/[id]" options={modal} />
              <Stack.Screen name="modal/cover" options={modal} />
              <Stack.Screen name="modal/new-chat" options={modal} />
              <Stack.Screen name="modal/new-plan" options={modal} />
              <Stack.Screen name="modal/create-circle" options={modal} />
              <Stack.Screen name="modal/join-circle" options={modal} />
              <Stack.Screen name="modal/edit-profile" options={modal} />
              <Stack.Screen name="modal/edit-avatar" options={modal} />
              <Stack.Screen name="modal/circle-profile" options={modal} />
              <Stack.Screen name="modal/blocked" options={modal} />
              <Stack.Screen name="modal/change-password" options={modal} />
              <Stack.Screen name="modal/delete-account" options={modal} />
            </Stack>
            <UpdateBar />
          </GestureHandlerRootView>
        </ToastProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
