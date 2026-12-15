'use client';

import { useState } from 'react';
import { NewsSourcesManager } from '@/components/platform/sources/manage/news-sources-manager';

export default function NewsSourcesPage() {
  const [, setBusy] = useState(false);
  return (
    <main className="mx-auto max-w-7xl p-4 md:p-8">
      <NewsSourcesManager
        standalone
        onBusyChange={setBusy}
        returnTo="/platform/news/sources"
      />
    </main>
  );
}
