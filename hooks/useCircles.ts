import { ahead } from '../components/Pic';
import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getCircles } from '../data/api';
import { Circle } from '../data/mockData';

let cachedCircles: Circle[] = [];
const listeners = new Set<(circles: Circle[]) => void>();

function publish(circles: Circle[]) {
  cachedCircles = circles;
  listeners.forEach((listener) => listener(circles));
}

export const forgetCircles = () => publish([]); // when someone else logs in on this phone

export function useCircles() {
  const [circles, setCircles] = useState<Circle[]>(cachedCircles);
  const [isLoading, setIsLoading] = useState(cachedCircles.length === 0);
  const [error, setError] = useState<Error | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getCircles();
      publish(data);
      setTimeout(() => ahead(data.map((c) => c.coverUri)), 1500);
      setError(null);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to load circles'));
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    listeners.add(setCircles);
    return () => {
      listeners.delete(setCircles);
    };
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return { circles, isLoading, error, refresh: load };
}
