const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validateSignup({ name, email, password }) {
  const errors = [];

  if (typeof name !== 'string' || name.trim().length < 2) {
    errors.push('name must be at least 2 characters');
  }
  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
    errors.push('email must be a valid address');
  }
  if (typeof password !== 'string' || password.length < 8) {
    errors.push('password must be at least 8 characters');
  } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    errors.push('password must contain at least one letter and one number');
  }

  return errors;
}

function validateNote({ title, content }, { partial = false } = {}) {
  const errors = [];

  if (!partial || title !== undefined) {
    if (typeof title !== 'string' || title.trim().length === 0) {
      errors.push('title is required');
    } else if (title.trim().length > 120) {
      errors.push('title must be 120 characters or fewer');
    }
  }
  if (!partial || content !== undefined) {
    if (typeof content !== 'string' || content.trim().length === 0) {
      errors.push('content is required');
    }
  }

  return errors;
}

module.exports = { validateSignup, validateNote };
