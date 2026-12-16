import { SettingsNavigation } from '@/components/layout/settings-navigation';

export default function HomeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <SettingsNavigation />
      {children}
    </div>
  );
}
