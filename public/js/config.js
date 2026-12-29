// Empty = same-origin (local / direct Docker).
// On Vercel Hybrid deploy, scripts/build-vercel.mjs overwrites this file with process.env.LOCALKIT_API_BASE.
window.LOCALKIT_API_BASE = window.LOCALKIT_API_BASE || ''
