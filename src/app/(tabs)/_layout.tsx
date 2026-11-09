import { NativeTabs } from 'expo-router/native-tabs';

import { useT } from '@/i18n';
import { useTheme } from '@/theme';

/** The main app: the native iOS tab bar (Liquid Glass on iOS 26+). */
export default function TabsLayout() {
  const t = useTheme();
  const tr = useT();
  return (
    <NativeTabs tintColor={t.accent}>
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
        <NativeTabs.Trigger.Label>{tr.tabs.home}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Icon sf={{ default: 'gearshape', selected: 'gearshape.fill' }} md="settings" />
        <NativeTabs.Trigger.Label>{tr.tabs.settings}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
