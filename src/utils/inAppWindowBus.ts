export const OPEN_IN_APP_LINK_EVENT = 'lefatshe:open-in-app-link';

export interface OpenInAppLinkDetail {
  url: string;
  title?: string;
}

export function openInAppLink(detail: OpenInAppLinkDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OpenInAppLinkDetail>(OPEN_IN_APP_LINK_EVENT, { detail }));
}
