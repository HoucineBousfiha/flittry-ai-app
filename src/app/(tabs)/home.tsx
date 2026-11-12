import { HomeScreen } from '@/components/HomeScreen';
import { TabTransition } from '@/components/TabTransition';

export default function HomeTab() {
  return (
    <TabTransition index={0}>
      <HomeScreen tips />
    </TabTransition>
  );
}
