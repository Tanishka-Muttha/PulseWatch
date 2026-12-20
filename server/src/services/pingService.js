const http = require('http');
const https = require('https');
const axios = require('axios');
const { validateAndResolveUrl } = require('../utils/urlSecurity');

const PING_TIMEOUT_MS = 5000;

// Creates a custom DNS lookup function that always returns the pre-validated IP address.
// Prevents DNS rebinding while keeping the original hostname for HTTPS certificate checks.
function createPinnedLookup(pinnedIp, family) {
  // Supplies the pinned IP address to Node's HTTP/HTTPS socket connector.
  // Supports both single-address and all-addresses lookup callback signatures.
  return function pinnedLookup(hostname, options, callback) {
    if (typeof options === 'function') {
      return options(null, pinnedIp, family);
    }
    if (options && options.all) {
      return callback(null, [{ address: pinnedIp, family }]);
    }
    return callback(null, pinnedIp, family);
  };
}

// Converts Axios or network errors into a short, safe error string.
// Prevents internal stack traces or sensitive network details from being stored.
function sanitizeErrorMessage(error) {
  if (!error) {
    return 'Unknown network error';
  }

  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return 'Request timed out';
  }

  if (error.message && error.message.toLowerCase().includes('timeout')) {
    return 'Request timed out';
  }

  if (error.code === 'ERR_FR_TOO_MANY_REDIRECTS') {
    return 'Redirects are not allowed';
  }

  return 'Network request failed';
}

// Pings a target URL with Axios after SSRF validation and returns a normalized result object.
// Treats HTTP 200-399 as UP and 400-599, timeouts, or network errors as DOWN.
async function pingUrl(targetUrl) {
  let resolved;
  try {
    resolved = await validateAndResolveUrl(targetUrl);
  } catch (validationError) {
    return {
      isUp: false,
      statusCode: null,
      responseTime: 0,
      errorMessage: validationError.message
    };
  }

  const lookup = createPinnedLookup(resolved.pinnedIp, resolved.family);
  const httpAgent = new http.Agent({ lookup });
  const httpsAgent = new https.Agent({ lookup });
  const startTime = Date.now();

  try {
    const response = await axios.get(targetUrl, {
      timeout: PING_TIMEOUT_MS,
      maxRedirects: 0,
      proxy: false,
      httpAgent,
      httpsAgent,
      responseType: 'arraybuffer',
      validateStatus: function acceptAllStatuses() {
        return true;
      }
    });

    const responseTime = Math.max(0, Date.now() - startTime);
    const statusCode = response.status;

    if (statusCode >= 200 && statusCode <= 399) {
      return {
        isUp: true,
        statusCode,
        responseTime,
        errorMessage: null
      };
    }

    return {
      isUp: false,
      statusCode,
      responseTime,
      errorMessage: `HTTP ${statusCode}`
    };
  } catch (error) {
    const responseTime = Math.max(0, Date.now() - startTime);
    return {
      isUp: false,
      statusCode: null,
      responseTime,
      errorMessage: sanitizeErrorMessage(error)
    };
  }
}

module.exports = {
  PING_TIMEOUT_MS,
  createPinnedLookup,
  sanitizeErrorMessage,
  pingUrl
};
