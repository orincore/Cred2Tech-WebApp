// Temporary switches for parts of the UI that are hidden for now. Flip to true (or build with VITE_PROMO_CODE_INPUT=true) to show again.
//
// Promo code entry boxes (MSME onboarding payment, wallet top-up, virtual workspace subscription, admin subscribe). Hidden only: nothing is
// removed, no server code changes, and with the box hidden no code is ever sent, so purchases are charged at the normal price.
// The admin "Promo Codes" management page and the display of promo details on past transactions are untouched.
export const PROMO_CODE_INPUT_ENABLED = import.meta.env.VITE_PROMO_CODE_INPUT === 'true';
