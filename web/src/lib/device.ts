/** iPads say they are Macs, but Macs have no touch screen. */
export const isAppleMobile = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Whether a tap on a switch can be felt. Only on iPhones: see TapTick. */
export const canTick = () => isAppleMobile() && 'switch' in HTMLInputElement.prototype;
