import { locationObservation } from "@/lib/browser-observability";

export function locationAvailabilityError(): string | null {
  if (!window.isSecureContext) {
    return "Automatic location needs a secure connection. Open SwapCommunity over HTTPS to use your location, or type an area or address instead.";
  }
  if (!navigator.geolocation) {
    return "Location isn't available in this browser. You can still type an area or address.";
  }
  return null;
}

export function locationPermissionHint(): string {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|SamsungBrowser/.test(ua);
  let steps: string;
  if (ios && safari) {
    steps = "In Safari, open the page menu → Website Settings → Location → Allow. In device Settings → Privacy & Security → Location Services, turn it on and allow Safari Websites access.";
  } else if (ios) {
    steps = "In device Settings → Privacy & Security → Location Services, turn it on, select your browser and allow access while using the app. Also allow Location in the browser's settings for this site.";
  } else if (/Android/.test(ua)) {
    steps = "Open the site information icon beside the web address → Permissions → Location and allow access. Also turn on device Location and allow your browser access in Android Settings → Apps → your browser → Permissions → Location.";
  } else if (safari) {
    steps = "In Safari → Settings → Websites → Location, choose Allow for this site. Also enable Safari in System Settings → Privacy & Security → Location Services.";
  } else if (/Firefox/.test(ua)) {
    steps = "Open the permissions icon beside the web address and clear the blocked Location permission. Try again and choose Allow. Also turn on your device's Location Services.";
  } else {
    steps = "Open the site information icon beside the web address → Site settings → Location → Allow. Also turn on your device's Location Services and allow your browser access.";
  }
  return `Location is blocked. ${steps} Then try again, or type an area or address instead.`;
}

export function currentLocation(): Promise<GeolocationPosition> {
  const report = locationObservation();
  return new Promise((resolve, reject) => {
    const unavailable = locationAvailabilityError();
    if (unavailable) { report("unsupported"); return reject(new Error(unavailable)); }
    navigator.geolocation.getCurrentPosition(position => { report("success"); resolve(position); }, error => {
      report(error.code === 1 ? "denied" : error.code === 3 ? "timeout" : "error");
      const message = error.code === 1
        ? locationPermissionHint()
        : error.code === 3 ? "Finding your location took too long. Please try again or type an address."
        : "Your location couldn't be found. Check that Location Services are on, or type an address.";
      reject(new Error(message));
    }, { timeout: 12000, maximumAge: 300000, enableHighAccuracy: false });
  });
}
