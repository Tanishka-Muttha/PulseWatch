const dns = require('dns').promises;
const net = require('net');
const { getEnvConfig } = require('../config/env');

// Checks whether an IPv4 address belongs to a private, loopback, link-local, or reserved range.
// Prevents SSRF attacks targeting internal networks or cloud metadata endpoints.
function isPrivateOrReservedIPv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((num) => Number.isNaN(num) || num < 0 || num > 255)) {
    return true;
  }

  const [a, b, c] = parts;

  if (a === 0 || a === 10 || a === 127) {
    return true;
  }
  if (a === 100 && b >= 64 && b <= 127) {
    return true;
  }
  if (a === 169 && b === 254) {
    return true;
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return true;
  }
  if (a === 192 && b === 0 && (c === 0 || c === 2)) {
    return true;
  }
  if (a === 192 && b === 168) {
    return true;
  }
  if (a === 198 && (b === 18 || b === 19)) {
    return true;
  }
  if (a === 198 && b === 51 && c === 100) {
    return true;
  }
  if (a === 203 && b === 0 && c === 113) {
    return true;
  }
  if (a >= 224) {
    return true;
  }

  return false;
}

// Checks whether an IPv6 address belongs to loopback, unique-local, link-local, or mapped private IPv4.
// Prevents SSRF bypasses using IPv6 notation such as ::1 or ::ffff:127.0.0.1.
function isPrivateOrReservedIPv6(ip) {
  const normalized = ip.toLowerCase().split('%')[0];

  if (normalized === '::' || normalized === '::1') {
    return true;
  }

  if (normalized.startsWith('::ffff:')) {
    const mappedPart = normalized.slice(7);
    if (net.isIPv4(mappedPart)) {
      return isPrivateOrReservedIPv4(mappedPart);
    }
    return true;
  }

  if (normalized.startsWith('fc') || normalized.startsWith('fd')) {
    return true;
  }

  if (
    normalized.startsWith('fe8') ||
    normalized.startsWith('fe9') ||
    normalized.startsWith('fea') ||
    normalized.startsWith('feb')
  ) {
    return true;
  }

  if (normalized.startsWith('ff')) {
    return true;
  }

  return false;
}

// Checks whether any IPv4 or IPv6 address is unsafe for outbound monitoring requests.
// Combines IPv4 and IPv6 range checks into a single reusable guard.
function isBlockedIp(ip) {
  const version = net.isIP(ip);
  if (version === 4) {
    return isPrivateOrReservedIPv4(ip);
  }
  if (version === 6) {
    return isPrivateOrReservedIPv6(ip);
  }
  return true;
}

// Checks if the parsed URL matches the exact application-owned local demo endpoint.
// Allows local evaluation of /api/demo/flaky in non-production without opening other local URLs.
function isTrustedDemoUrl(parsedUrl) {
  const { nodeEnv, port } = getEnvConfig();
  if (nodeEnv === 'production') {
    return false;
  }

  const isLocalHost =
    parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1';
  const expectedPort = String(port);

  return (
    parsedUrl.protocol === 'http:' &&
    isLocalHost &&
    parsedUrl.port === expectedPort &&
    parsedUrl.pathname === '/api/demo/flaky' &&
    !parsedUrl.username &&
    !parsedUrl.password
  );
}

// Validates a monitoring target URL and resolves a safe public IP address to pin.
// Blocks unsafe protocols, credentials, internal hostnames, and private DNS resolutions.
async function validateAndResolveUrl(rawUrl, dnsLookupFn = dns.lookup) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('Invalid URL');
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl.trim());
  } catch (err) {
    throw new Error('Invalid URL format');
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are allowed');
  }

  if (parsedUrl.username || parsedUrl.password) {
    throw new Error('URLs with embedded credentials are not allowed');
  }

  if (isTrustedDemoUrl(parsedUrl)) {
    return {
      parsedUrl,
      pinnedIp: '127.0.0.1',
      family: 4
    };
  }

  const hostname = parsedUrl.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.arpa')
  ) {
    throw new Error('Blocked unsafe internal hostname');
  }

  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new Error('Blocked private or reserved IP address');
    }
    return {
      parsedUrl,
      pinnedIp: hostname,
      family: net.isIP(hostname)
    };
  }

  const addresses = await dnsLookupFn(hostname, { all: true });
  if (!Array.isArray(addresses) || addresses.length === 0) {
    throw new Error('Could not resolve hostname');
  }

  for (let i = 0; i < addresses.length; i += 1) {
    if (isBlockedIp(addresses[i].address)) {
      throw new Error('Blocked private or reserved resolved IP address');
    }
  }

  return {
    parsedUrl,
    pinnedIp: addresses[0].address,
    family: addresses[0].family
  };
}

module.exports = {
  isPrivateOrReservedIPv4,
  isPrivateOrReservedIPv6,
  isBlockedIp,
  isTrustedDemoUrl,
  validateAndResolveUrl
};
