import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Image, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, T, night } from '../components/ui';
import Opening from '../components/Opening';
import Wordmark from '../components/Wordmark';
import { resetRing } from '../components/Ring';
import { Night as Ink } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';

const PAGES = [
  { photo: require('../assets/welcome/circle.jpg'), title: 'Share your life.\nKeep your\npeople close.', text: 'Chat, stories, plans and photos with the friends you choose. You decide when something is for everyone.' },
  { photo: require('../assets/welcome/plan.jpg'), title: 'Say you’re free.\nMake it a plan.', text: 'One tap tells your circle. When enough people say “Me too”, it’s on.' },
  { photo: require('../assets/welcome/camera.jpg'), title: 'One camera\nfor all of you', text: 'Everyone’s photos stay sealed until nine the next morning. Then they open together.' },
];

function WelcomeScreen() {
  const window = useWindowDimensions();
  const width = Math.min(window.width, 560);
  const [at, setAt] = useState(0);
  const [room, setRoom] = useState(0); // height left above the buttons
  const size = Math.max(72, Math.min(width - 48, (room || window.height - 298) - 222, 420));
  const x = useRef(new Animated.Value(0)).current;
  const pages = useRef<any>(null);
  const touched = useRef(false);

  useFocusEffect(useCallback(() => { resetRing(); }, []));

  // Turns the page by itself until someone touches it.
  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setInterval> | undefined, live = true;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((still) => {
      if (still || !live) return;
      timer = setInterval(() => {
        if (touched.current) { clearInterval(timer); return; }
        setAt((now) => { const next = (now + 1) % PAGES.length; pages.current?.scrollTo({ x: next * width, animated: true }); return next; });
      }, 5500);
    });
    return () => { live = false; clearInterval(timer); };
  }, [width]));
  useEffect(() => { pages.current?.scrollTo({ x: at * width, animated: false }); }, [width]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (i: number) => { touched.current = true; setAt(i); pages.current?.scrollTo({ x: i * width, animated: true }); };
  const near = PAGES.map((_, i) => [(i - 1) * width, i * width, (i + 1) * width]);
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white, overflow: 'hidden' }}>
      {PAGES.map(({ photo }, i) => (
        <Animated.View key={i} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: x.interpolate({ inputRange: near[i], outputRange: [0, 1, 0], extrapolate: 'clamp' }) }]}>
          <Image source={photo} blurRadius={45} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', transform: [{ scale: 1.5 }] }]} />
        </Animated.View>
      ))}
      <LinearGradient colors={['rgba(15,14,18,0.5)', 'rgba(15,14,18,0.78)', Ink.white]} locations={[0, 0.5, 0.86]} style={StyleSheet.absoluteFill} />
      <SafeAreaView style={{ flex: 1, width, alignSelf: 'center' }}>
        <View style={{ alignItems: 'center', paddingTop: 14, height: 58 }}><Wordmark /></View>
        <View style={{ flex: 1 }} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', bottom: 172 }]}>
            {PAGES.map(({ photo }, i) => (
              <Animated.View key={i} style={{ position: 'absolute', opacity: x.interpolate({ inputRange: near[i], outputRange: [0, 1, 0], extrapolate: 'clamp' }),
                transform: [{ rotate: x.interpolate({ inputRange: near[i], outputRange: ['70deg', '0deg', '-70deg'], extrapolate: 'clamp' }) }, { scale: x.interpolate({ inputRange: near[i], outputRange: [0.8, 1, 0.8], extrapolate: 'clamp' }) }] }}>
                <Image source={photo} accessible={false} style={{ width: size, height: size, borderRadius: size / 2 }} />
              </Animated.View>
            ))}
          </View>
          <Animated.ScrollView ref={pages} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={16} style={{ flex: 1 }}
            onTouchStart={() => { touched.current = true; }} onScrollBeginDrag={() => { touched.current = true; }}
            onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: Platform.OS !== 'web',
              listener: (e: any) => { if (touched.current) setAt(Math.round(e.nativeEvent.contentOffset.x / width)); } })}>
            {PAGES.map(({ title, text }, i) => (
              <View key={i} accessibilityElementsHidden={i !== at} aria-hidden={i !== at} style={{ width, height: room, justifyContent: 'flex-end', paddingHorizontal: 24 }}>
                <View style={{ minHeight: 160, gap: 10, alignItems: 'center' }}>
                  <T as="title" accessibilityRole="header" style={{ fontSize: 35, lineHeight: 39, letterSpacing: -1.3, textAlign: 'center' }}>{title}</T>
                  <T color={Ink.soft} style={{ textAlign: 'center', maxWidth: 350 }}>{text}</T>
                </View>
              </View>
            ))}
          </Animated.ScrollView>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'center', height: 34 }}>
          {PAGES.map((page, i) => (
            <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Page ${i + 1} of ${PAGES.length}`} accessibilityState={{ selected: i === at }} onPress={() => go(i)} hitSlop={6} style={s.dotBox}>
              <View style={[s.dot, i === at && { width: 11, height: 11, backgroundColor: 'transparent', borderWidth: 2.5, borderColor: Ink.accent }]} />
            </Pressable>
          ))}
        </View>
        <View style={{ paddingHorizontal: 20, paddingBottom: 6, gap: 8 }}>
          <Button label="Create an account" onPress={() => router.push('/register')} />
          <Button label="Log in" kind="glass" onPress={() => router.push('/login')} />
          <Pressable accessibilityRole="link" onPress={() => router.push('/modal/join-circle')} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <T as="label" color={Ink.soft}>I have an invite link</T>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  dotBox: { width: 26, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 7, height: 7, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.4)' },
});

const Welcome = night(WelcomeScreen);

// The welcome pages are for people who are not logged in. Everyone else sees only the logo on the way to their feed.
export default function Index() {
  const { isAuthenticated, isLoading, offline, refreshUser } = useAuth();
  // Only while this screen is showing. Behind the sign-up form it must not pull new people away.
  useFocusEffect(useCallback(() => { if (isAuthenticated) router.replace('/(tabs)/home'); }, [isAuthenticated]));
  return isLoading || isAuthenticated || offline ? <Opening stuck={offline && !isAuthenticated && !isLoading} onRetry={refreshUser} /> : <Welcome />;
}
