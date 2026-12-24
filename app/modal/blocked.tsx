import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, Face, Sheet, T } from '../../components/ui';
import { Ink } from '../../constants/theme';
import { BlockedPerson, getBlocks, unblockUser } from '../../data/api';
import { useToast } from '../../providers/ToastProvider';

export default function BlockedModal() {
  const toast = useToast();
  const [people, setPeople] = useState<BlockedPerson[] | null>(null);
  useEffect(() => { getBlocks().then(setPeople).catch(() => { setPeople([]); toast.show('Could not load the list. Try again.', 'error'); }); }, []);

  async function unblock(person: BlockedPerson) {
    try {
      await unblockUser(person.id);
      setPeople((list) => list?.filter((p) => p.id !== person.id) ?? null);
    } catch (e: any) { toast.show(e?.message ?? 'Could not unblock. Try again.', 'error'); }
  }
  return (
    <Sheet title="Blocked people">
      {!people ? <ActivityIndicator color={Ink.text} /> : people.length === 0 ? <T color={Ink.soft}>You have not blocked anyone.</T> : people.map((person) => (
        <View key={person.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Face face={person} size={48} />
          <T as="label" style={{ flex: 1 }}>{person.name}</T>
          <Button label="Unblock" kind="glass" onPress={() => unblock(person)} style={{ minHeight: 44 }} />
        </View>
      ))}
    </Sheet>
  );
}
