import React from 'react';
import { router } from 'expo-router';
import CircleForm from '../../components/CircleForm';

export default function CreateCircleModal() {
  return <CircleForm title="New circle" onCreated={(id) => router.replace(`/circle/${id}/chat`)} />;
}
