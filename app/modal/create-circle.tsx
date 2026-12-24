import React from 'react';
import { router } from 'expo-router';
import CircleForm from '../../components/CircleForm';

export default function CreateCircleModal() {
  // Straight to the people page: a new circle needs people first.
  return <CircleForm title="New circle" onCreated={(id) => router.replace({ pathname: '/circle/[id]/detail', params: { id, tab: 'People' } })} />;
}
