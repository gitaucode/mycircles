import React, { ReactNode } from 'react';
import { View } from 'react-native';

// Phones have pull to refresh built in: see RefreshControl on each screen.
export default function Pull({ children }: { onRefresh: () => Promise<unknown> | void; under?: boolean; children: ReactNode }) {
  return <View style={{ flex: 1 }}>{children}</View>;
}
