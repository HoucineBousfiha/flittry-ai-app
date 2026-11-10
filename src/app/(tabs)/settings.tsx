import { SettingsScreen } from '@/components/settings/SettingsScreen';
import { TabTransition } from '@/components/TabTransition';

export default function SettingsTab() {
  return (
    <TabTransition index={1}>
      <SettingsScreen />
    </TabTransition>
  );
}
