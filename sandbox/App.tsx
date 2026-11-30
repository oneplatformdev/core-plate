import { useState } from 'react';

import { FeedCreatePage } from './FeedCreatePage';
import { HtmlConvertSandbox } from './HtmlConvertSandbox';
import { SandboxHome } from './SandboxHome';
import { TablePreviewSandbox } from './TablePreviewSandbox';

export default function App() {
  const [page, setPage] = useState<
    'home' | 'feed-create' | 'table-preview' | 'html-convert'
  >('home');

  if (page === 'html-convert') {
    return <HtmlConvertSandbox onBack={() => setPage('home')} />;
  }

  if (page === 'feed-create') {
    return <FeedCreatePage onBack={() => setPage('home')} />;
  }

  if (page === 'table-preview') {
    return <TablePreviewSandbox onBack={() => setPage('home')} />;
  }

  return (
    <SandboxHome
      onOpenFeedCreate={() => setPage('feed-create')}
      onOpenTablePreview={() => setPage('table-preview')}
      onOpenHtmlConvert={() => setPage('html-convert')}
    />
  );
}
