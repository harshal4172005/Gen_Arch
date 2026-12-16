// Public local editing mode. This grants no staff identity or server API access.
// Cloud features remain disabled until GenArch's own backend is configured.
export const UI_PREVIEW = import.meta.env.VITE_ENABLE_CLOUD !== '1';
