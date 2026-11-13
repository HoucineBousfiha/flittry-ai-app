import { HomeScreen } from '@/components/HomeScreen';
import { KeyboardReportOpener } from '@/components/report/KeyboardReportOpener';
import { TabTransition } from '@/components/TabTransition';

export default function HomeTab() {
  return (
    <TabTransition index={0}>
      <HomeScreen tips />
      {/* The keyboard's "Something else" on a translation report lands here. */}
      <KeyboardReportOpener />
    </TabTransition>
  );
}
