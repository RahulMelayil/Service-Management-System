/** Mobile numbers are always exactly ten digits. */
export const digits10 = (v: string) => v.replace(/\D/g, '').slice(0, 10);
export const MOBILE_OK = /^\d{10}$/;
/** True when the value should block saving: wrong length, or empty where a number is required. */
export const mobileInvalid = (v: string, required = false) => (v.trim() === '' ? required : !MOBILE_OK.test(v));
export const MOBILE_HINT = 'Exactly 10 digits';
