/**
 * Pure server-side escaping, query reconstruction, and IP range validation utilities.
 * Kept dependency-free so they can be unit-tested directly and imported by server.ts.
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Rebuilds a clean, canonical query string using only allowed keys so multi-parameter
 * URLs preserve `&` separators without risking injection or parameter pollution.
 */
export function buildSafePreviewQueryString(
  rawQuery: Record<string, unknown>,
  allowedKeys: readonly string[]
): string {
  const params = new URLSearchParams();
  for (const key of allowedKeys) {
    const value = rawQuery[key];
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed !== '') {
        params.set(key, trimmed.slice(0, 120));
      }
    }
  }
  const encoded = params.toString();
  return encoded ? `?${encoded}` : '';
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

function isPrivateOrReservedIpv4(octets: [number, number, number, number]): boolean {
  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8 ("this network")
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved/broadcast
  return false;
}

/**
 * Returns true if the resolved IPv4 or IPv6 address belongs to loopback, private,
 * link-local, unique-local, unspecified, CGNAT, or multicast/reserved space.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 in dotted form (::ffff:127.0.0.1)
  if (ip.startsWith('::ffff:')) {
    const tail = ip.slice(7);
    const dotted = parseIpv4Octets(tail);
    if (dotted) return isPrivateOrReservedIpv4(dotted);
    // Handle IPv4-mapped IPv6 in hex form (::ffff:7f00:0001)
    const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(tail);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      return isPrivateOrReservedIpv4([(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff]);
    }
    return true;
  }

  // Plain IPv4
  const ipv4 = parseIpv4Octets(ip);
  if (ipv4) {
    return isPrivateOrReservedIpv4(ipv4);
  }

  // IPv6 loopback, unspecified, link-local (fe80::/10), unique-local (fc00::/7), multicast (ff00::/8)
  if (ip === '::' || ip === '::1' || /^0:0:0:0:0:0:0:[01]$/.test(ip)) return true;
  if (/^fe[89ab][0-9a-f]?:/i.test(ip)) return true;
  if (/^f[cd][0-9a-f]{0,2}:/i.test(ip)) return true;
  if (/^ff[0-9a-f]{0,2}:/i.test(ip)) return true;

  return false;
}
