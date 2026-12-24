import React, { useEffect } from 'react';
import { router, Stack } from 'expo-router';
import { useAuth } from '../../contexts/AuthContext';
import { Ink } from '../../constants/theme';

// Two screens do not need a tab bar: your face on the main screen opens your profile.
export default function HomeLayout() {
  const { isAuthenticated, isLoading } = useAuth();
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isAuthenticated, isLoading]);
  return <Stack initialRouteName="circles" screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Ink.white } }} />;
}
