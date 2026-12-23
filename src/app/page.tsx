import { TabPlayerApp } from "@/components/TabPlayerApp";
import { getInitialLibraryState } from "@/lib/storage/tabStore";

export const revalidate = 30;

export default async function HomePage() {
  let initialTabs;
  let initialBundle = null;

  try {
    const state = await Promise.race([
      getInitialLibraryState(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
    ]);
    if (state) {
      initialTabs = state.tabs;
      initialBundle = state.defaultBundle;
    }
  } catch {
    // Fall back to client-side loading if storage is temporarily unavailable
  }

  return (
    <TabPlayerApp
      initialTabs={initialTabs}
      initialBundle={initialBundle}
    />
  );
}
