import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canGoBackHistory,
  canGoForwardHistory,
  createLinkHistory,
  extractDomainLabel,
  goBackHistory,
  goForwardHistory,
  normalizeInAppUrl,
  prefersReaderView,
  pushLinkHistory,
  resolveEmbeddableLinkUrl,
  shouldInterceptExternalLink,
} from './inAppLinkViewer.ts';

describe('inAppLinkViewer', () => {
  it('validates HTTP/HTTPS URLs and rejects unsafe schemes', () => {
    assert.equal(normalizeInAppUrl('https://data.worldbank.org/country/KE'), 'https://data.worldbank.org/country/KE');
    assert.equal(normalizeInAppUrl('http://example.com/news'), 'http://example.com/news');
    assert.equal(normalizeInAppUrl('javascript:alert(1)'), null);
    assert.equal(normalizeInAppUrl('data:text/html,<h1>x</h1>'), null);
    assert.equal(normalizeInAppUrl(''), null);
  });

  it('intercepts only external HTTP(S) links and preserves local SPA routes', () => {
    assert.equal(shouldInterceptExternalLink('https://en.wikipedia.org/wiki/Africa', 'http://localhost:3000'), true);
    assert.equal(shouldInterceptExternalLink('/atlas?theme=light', 'http://localhost:3000'), false);
    assert.equal(shouldInterceptExternalLink('#features', 'http://localhost:3000'), false);
    assert.equal(shouldInterceptExternalLink('http://localhost:3000/atlas', 'http://localhost:3000'), false);
    assert.equal(shouldInterceptExternalLink('mailto:test@example.com', 'http://localhost:3000'), false);
  });

  it('extracts clean domain labels and upgrades YouTube links into embeddable players', () => {
    assert.equal(extractDomainLabel('https://www.worldbank.org/en/home'), 'worldbank.org');
    assert.equal(extractDomainLabel('https://en.wikipedia.org/wiki/Kenya'), 'en.wikipedia.org');

    const ytWatch = resolveEmbeddableLinkUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    assert.equal(ytWatch.hint, 'youtube');
    assert.equal(ytWatch.embedUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0');

    const ytShort = resolveEmbeddableLinkUrl('https://youtu.be/abc123XYZ');
    assert.equal(ytShort.hint, 'youtube');
    assert.equal(ytShort.embedUrl, 'https://www.youtube.com/embed/abc123XYZ?rel=0');

    const wiki = resolveEmbeddableLinkUrl('https://en.wikipedia.org/wiki/Kenya');
    assert.equal(wiki.hint, 'wikipedia');
  });

  it('manages back and forward history navigation deterministically', () => {
    let h = createLinkHistory({ url: 'https://example.org/one', title: 'One' });
    assert.equal(canGoBackHistory(h), false);
    assert.equal(canGoForwardHistory(h), false);

    h = pushLinkHistory(h, { url: 'https://example.org/two', title: 'Two' });
    h = pushLinkHistory(h, { url: 'https://example.org/three', title: 'Three' });
    assert.equal(h.entries.length, 3);
    assert.equal(canGoBackHistory(h), true);

    h = goBackHistory(h);
    assert.equal(h.entries[h.index].title, 'Two');
    assert.equal(canGoForwardHistory(h), true);

    h = goForwardHistory(h);
    assert.equal(h.entries[h.index].title, 'Three');
    assert.equal(canGoForwardHistory(h), false);
  });

  it('prefers Reader View for known frame-blocking domains and Web View for embeddable domains', () => {
    assert.equal(prefersReaderView('https://x.com/EarnFormation'), true);
    assert.equal(prefersReaderView('https://data.worldbank.org/indicator/NY.GDP.MKTP.CD'), true);
    assert.equal(prefersReaderView('https://www.imf.org/en/Home'), true);
    assert.equal(prefersReaderView('https://www.kaggle.com/search?q=Botswana'), true);
    assert.equal(prefersReaderView('https://data.who.int/countries/072'), true);
    assert.equal(prefersReaderView('https://stats.wto.org/'), true);
    assert.equal(prefersReaderView('https://www.ocpgroup.ma/'), true);
    assert.equal(prefersReaderView('https://www.tsmc.com/english'), true);
    assert.equal(prefersReaderView('https://en.wikipedia.org/wiki/Kenya'), false);
    assert.equal(prefersReaderView('https://open-meteo.com/'), false);
  });
});
