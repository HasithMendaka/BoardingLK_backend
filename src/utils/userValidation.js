const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_ROLES = new Set(['customer', 'landlord', 'admin']);
const VALID_STATUSES = new Set(['active', 'inactive', 'suspended']);
const VALID_GENDERS = new Set(['male', 'female', 'other']);

/**
 * Parses a positive integer route parameter.
 * @param {string|number} value
 * @returns {number|null}
 */
function parsePositiveInt(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    return null;
  }
  return num;
}

/**
 * Validates and extracts role-specific Customer or Landlord profile fields.
 * When isUpdate is true, only provided fields are validated and returned.
 * @param {object} body
 * @param {'customer'|'landlord'|'admin'} role
 * @param {{ isUpdate?: boolean }} [options]
 * @returns {{ error?: string, profileData?: object }}
 */
function validateProfileFields(body = {}, role, { isUpdate = false } = {}) {
  if (role === 'admin') {
    return { profileData: {} };
  }

  const profileData = {};
  const requiredFields = ['nic', 'full_name', 'phone'];

  for (const field of requiredFields) {
    if (body[field] !== undefined) {
      const value = typeof body[field] === 'string' ? body[field].trim() : '';
      if (!value) {
        return { error: `${field} cannot be empty.` };
      }
      profileData[field] = value;
    } else if (!isUpdate) {
      const labels = { nic: 'NIC', full_name: 'Full name', phone: 'Phone number' };
      return { error: `${labels[field]} is required.` };
    }
  }

  if (role === 'customer') {
    if (body.gender !== undefined) {
      if (body.gender === null || body.gender === '') {
        profileData.gender = null;
      } else {
        const gender = String(body.gender).trim().toLowerCase();
        if (!VALID_GENDERS.has(gender)) {
          return { error: "Gender must be 'male', 'female', or 'other'." };
        }
        profileData.gender = gender;
      }
    }

    if (body.date_of_birth !== undefined) {
      if (body.date_of_birth === null || body.date_of_birth === '') {
        profileData.date_of_birth = null;
      } else {
        const dob = String(body.date_of_birth).trim();
        if (!DATE_REGEX.test(dob)) {
          return { error: 'date_of_birth must be in YYYY-MM-DD format.' };
        }
        profileData.date_of_birth = dob;
      }
    }

    if (body.address !== undefined) {
      profileData.address =
        typeof body.address === 'string' && body.address.trim() ? body.address.trim() : null;
    }
  } else if (role === 'landlord' && body.description !== undefined) {
    profileData.description =
      typeof body.description === 'string' && body.description.trim()
        ? body.description.trim()
        : null;
  }

  return { profileData };
}

/**
 * Maps MySQL duplicate key errors to readable 409 messages.
 * @param {Error} err
 * @returns {string}
 */
function getDuplicateKeyMessage(err) {
  if (err.message?.includes('uq_user_email')) {
    return 'An account with this email already exists.';
  }
  if (err.message?.includes('uq_customer_nic') || err.message?.includes('uq_landlord_nic')) {
    return 'An account with this NIC already exists.';
  }
  return 'Duplicate record conflict.';
}

module.exports = {
  EMAIL_REGEX,
  DATE_REGEX,
  VALID_ROLES,
  VALID_STATUSES,
  VALID_GENDERS,
  parsePositiveInt,
  validateProfileFields,
  getDuplicateKeyMessage,
};
