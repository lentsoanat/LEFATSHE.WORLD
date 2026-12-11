import { useEffect, useState } from 'react';
import { shouldInterceptExternalLink } from '../utils/inAppLinkViewer';
import { OPEN_IN_APP_LINK_EVENT, type OpenInAppLinkDetail } from '../utils/inAppWindowBus';
import { InAppLinkWindow } from './InAppLinkWindow';

/**
 * Root-mounted host for the universal maximizable/minimizable In-App Link Window.
 * Intercepts all external anchor clicks across both LandingPage and AtlasApp so every link
 * opens inside an interactive in-app window instead of leaving the app.
 */
export function InAppBrowserHost() {
  const [linkState, setLinkState] = useState<{
    open: boolean;
    url: string | null;
    title?: string;
    nonce: number;
  }>({ open: false, url: null, title: undefined, nonce: 0 });

  useEffect(() => {
    const onOpenLink = (ev: Event) => {
      const detail = (ev as CustomEvent<OpenInAppLinkDetail>).detail;
      if (!detail?.url) return;
      setLinkState((prev) => ({
        open: true,
        url: detail.url,
        title: detail.title,
        nonce: prev.nonce + 1,
      }));
    };

    window.addEventListener(OPEN_IN_APP_LINK_EVENT, onOpenLink);
    return () => {
      window.removeEventListener(OPEN_IN_APP_LINK_EVENT, onOpenLink);
    };
  }, []);

  // Global capture-phase click interceptor so ALL external links open inside the app
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      if (e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.hasAttribute('download')) return;
      if (anchor.hasAttribute('data-inapp-bypass')) return;

      const rawHref = anchor.getAttribute('href');
      if (!shouldInterceptExternalLink(rawHref, window.location.origin)) return;

      e.preventDefault();
      e.stopPropagation();

      const resolvedUrl = anchor.href;
      const label =
        anchor.getAttribute('aria-label') ||
        anchor.getAttribute('title') ||
        anchor.textContent?.trim() ||
        undefined;

      setLinkState((prev) => ({
        open: true,
        url: resolvedUrl,
        title: label,
        nonce: prev.nonce + 1,
      }));
    };

    document.addEventListener('click', handleDocumentClick, true);
    return () => document.removeEventListener('click', handleDocumentClick, true);
  }, []);

  return (
    <InAppLinkWindow
      open={linkState.open}
      openNonce={linkState.nonce}
      url={linkState.url}
      title={linkState.title}
      onClose={() => setLinkState((prev) => ({ ...prev, open: false }))}
    />
  );
}
