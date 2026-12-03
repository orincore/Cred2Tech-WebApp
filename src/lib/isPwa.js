// True when the app is running as an installed PWA (home-screen / standalone window), false in a normal browser tab.
// The backend gives installed-app logins a 90-day session (X-Client-Mode header, see axiosInstance.js), and the
// "trust this device for 30 days" option and the idle auto-logout only make sense in a browser.
export function isPwa() {
  try {
    return window.navigator.standalone === true
      || window.matchMedia('(display-mode: standalone)').matches
      || window.matchMedia('(display-mode: fullscreen)').matches;
  } catch {
    return false;
  }
}
