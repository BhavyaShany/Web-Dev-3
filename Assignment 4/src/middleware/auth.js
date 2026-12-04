const jwt = require('jsonwebtoken');

/**
 * Verifies the "Authorization: Bearer <token>" header and attaches the decoded
 * payload to req.user. Nothing downstream trusts a client-supplied user id.
 */
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({
      success: false,
      error: 'Missing credentials. Send: Authorization: Bearer <token>',
    });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.sub, name: payload.name, email: payload.email, role: payload.role };
    return next();
  } catch (err) {
    const error = err.name === 'TokenExpiredError' ? 'Token has expired' : 'Invalid token';
    return res.status(401).json({ success: false, error });
  }
}

/** Route-level RBAC, e.g. router.get('/', authenticate, authorize('admin'), handler). */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: `Role "${req.user.role}" cannot access this resource`,
      });
    }
    return next();
  };
}

module.exports = { authenticate, authorize };
