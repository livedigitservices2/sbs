const cors = require('cors');

const local = ['http://localhost:5173', 'http://localhost:3000'];
const production = [
  'https://sbs-chi-ten.vercel.app',
  'https://sbs.ind.in',
  'https://www.sbs.ind.in',
];

function stagingOrigin(value) {
  const invalid = () => new Error('STAGING_FRONTEND_ORIGIN must be one canonical HTTPS staging origin');
  if (typeof value !== 'string') throw invalid();
  let url;
  try {
    url = new URL(value);
  } catch {
    throw invalid();
  }

  // Match the browser's serialized origin exactly. Reject paths, aliases of
  // production hosts on other ports, IP literals and non-DNS hostnames.
  const host = url.hostname;
  const labels = host.split('.');
  if (url.protocol !== 'https:' || url.origin !== value || url.port === '0' ||
      host.length > 253 || labels.length < 2 ||
      labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
      host.endsWith('.localhost') || /^\d+$/.test(labels.at(-1)) ||
      production.some(origin => new URL(origin).hostname === host)) {
    throw invalid();
  }
  return value;
}

function allowedOrigins({ SBS_ENV, STAGING_FRONTEND_ORIGIN }) {
  switch (SBS_ENV) {
    case undefined:
    case 'production':
      return [...production, ...local];
    case 'development':
      return local;
    case 'staging':
      return [stagingOrigin(STAGING_FRONTEND_ORIGIN)];
    default:
      throw new Error('Invalid SBS_ENV. Expected production, development or staging.');
  }
}

module.exports = function createCors(env) {
  const origins = allowedOrigins(env);
  const middleware = cors({ origin: origins, credentials: true });
  return (req, res, next) => {
    res.vary('Origin');
    const origin = req.headers.origin;
    // Health probes and non-browser clients still go through route authentication.
    if (origin === undefined) return next();
    if (!origins.includes(origin)) {
      return res.status(403).json({ message: 'Origin not allowed' });
    }
    return middleware(req, res, next);
  };
};
