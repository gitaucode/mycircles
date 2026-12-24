import React from 'react';
import { router } from 'expo-router';
import CirclePicks from '../../components/CirclePicks';
import { Sheet } from '../../components/ui';

export default function NewPlan() {
  return (
    <Sheet title="Start a plan">
      <CirclePicks one picked={[]} onChange={([id]) => router.replace({ pathname: '/circle/[id]/detail', params: { id, adding: '1' } })} />
    </Sheet>
  );
}
