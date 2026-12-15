/**
 * #buybackafrica — Account Creation Service (Backend Integration Stub)
 * =====================================================================
 * Stores member signups cleanly in memory/localStorage as a front-end stub
 * until the production backend API is wired in.
 *
 * @typedef {Object} AccountFormData
 * @property {string} fullName - Member's full name
 * @property {string} email - Member's email address
 * @property {string} country - Selected African nation or Diaspora region
 * @property {boolean} isAfricanDescent - Optional diaspora / African descent flag
 * @property {string} createdAt - ISO-8601 timestamp added upon submission
 */

const STORAGE_KEY = 'buybackafrica_member_signups';

/**
 * Registers a new #buybackafrica movement member account.
 *
 * @param {AccountFormData} formData
 * @returns {Promise<{ ok: boolean, memberId: string, record: AccountFormData }>}
 */
async function createAccount(formData) {
  const record = {
    fullName: String(formData.fullName || '').trim(),
    email: String(formData.email || '').trim().toLowerCase(),
    country: String(formData.country || '').trim(),
    isAfricanDescent: Boolean(formData.isAfricanDescent),
    createdAt: new Date().toISOString(),
  };

  /* -------------------------------------------------------------------------
   * TODO: BACKEND INTEGRATION — Wire your real API endpoint here.
   * Replace the simulated local storage stub below with a real fetch() call:
   *
   * const response = await fetch('https://api.buybackafrica.org/v1/accounts', {
   *   method: 'POST',
   *   headers: { 'Content-Type': 'application/json' },
   *   body: JSON.stringify(record),
   * });
   *
   * if (!response.ok) {
   *   const err = await response.json().catch(() => ({}));
   *   throw new Error(err.message || 'Unable to create account right now.');
   * }
   *
   * return await response.json();
   * ------------------------------------------------------------------------- */

  // Simulated network latency for realistic button/loading feedback
  await new Promise((resolve) => setTimeout(resolve, 420));

  const memberId = 'BBA-' + Math.random().toString(36).substring(2, 8).toUpperCase();

  try {
    const existing = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    existing.push({ memberId, ...record });
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  } catch (_) {
    // Gracefully ignore storage restrictions (e.g. strict privacy modes)
  }

  return {
    ok: true,
    memberId,
    record,
  };
}

// Expose globally for main.js and future module consumers
window.BuyBackAfricaAccount = {
  createAccount,
};
