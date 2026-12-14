// UI preview is opt-in and only runs on loopback. It grants no API permissions.
export const UI_PREVIEW = import.meta.env.VITE_UI_PREVIEW === '1'
  && typeof location !== 'undefined'
  && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
