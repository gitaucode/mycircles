import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, T } from '../components/ui';
import { Ink } from '../constants/theme';

export default function NotFound() {
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 32 }}>
      <T as="title" style={{ textAlign: 'center' }}>Nothing here</T>
      <T color={Ink.soft} style={{ textAlign: 'center', marginBottom: 14 }}>This link is old or was typed wrong.</T>
      <Button label="Go to the app" onPress={() => router.replace('/')} />
    </View>
  );
}
