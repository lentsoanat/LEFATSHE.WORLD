import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSafePreviewQueryString,
  escapeHtml,
  isPrivateOrReservedIp,
} from './serverSafety.ts';

test('escapeHtml escapes HTML and XML special characters without stripping ampersands', () => {
  assert.equal(escapeHtml('Trinidad & Tobago'), 'Trinidad &amp; Tobago');
  assert.equal(
    escapeHtml(`"Kenya" <script>'x'</script>`),
    '&quot;Kenya&quot; &lt;script&gt;&#39;x&#39;&lt;/script&gt;'
  );
});

test('buildSafePreviewQueryString preserves ampersands and filters to allowed keys', () => {
  const allowed = ['country', 'metric', 'tab', 'region'] as const;
  assert.equal(
    buildSafePreviewQueryString({ country: 'ZAF', metric: 'gdp', tab: 'overview' }, allowed),
    '?country=ZAF&metric=gdp&tab=overview'
  );

  const sanitized = buildSafePreviewQueryString(
    { country: ' ZAF ', metric: 'gdp" onclick="alert(1)', evil: '1' },
    allowed
  );
  assert.equal(sanitized.includes('evil'), false);
  assert.equal(sanitized.includes('country=ZAF'), true);
  assert.equal(sanitized.includes('"'), false);

  assert.equal(buildSafePreviewQueryString({ foo: 'bar' }, allowed), '');
});

test('isPrivateOrReservedIp blocks loopback, private, link-local, unique-local, and reserved ranges', () => {
  const blocked = [
    '127.0.0.1',
    '10.0.0.4',
    '172.16.5.2',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '::1',
    '::',
    'fe80::1',
    'febf::1',
    'fc00::1',
    'fd12:3456::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:a9fe:a9fe',
  ];
  for (const ip of blocked) {
    assert.equal(isPrivateOrReservedIp(ip), true, `Expected ${ip} to be blocked`);
  }

  const allowed = ['1.1.1.1', '8.8.8.8', '172.32.0.1', '2606:4700:4700::1111', '::ffff:1.1.1.1'];
  for (const ip of allowed) {
    assert.equal(isPrivateOrReservedIp(ip), false, `Expected ${ip} to be allowed`);
  }
});
