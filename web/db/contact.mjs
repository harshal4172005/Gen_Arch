// Configure GenArch contact details on the server and in the visitor build.
const serverPhone = typeof process !== 'undefined' ? process.env.GENARCH_CONTACT_PHONE : undefined;
export const PHONE_GENARCH = serverPhone || import.meta.env?.VITE_CONTACT_PHONE || '';
export const PHONE_GENARCH_DIGITS = PHONE_GENARCH.replace(/\D/g, '');
