import { locationObservation } from "@/lib/browser-observability";

export function currentLocation(): Promise<GeolocationPosition> {
  const report = locationObservation();
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { report("unsupported"); return reject(new Error("Location isn't available in this browser. You can still type an area or address.")); }
    navigator.geolocation.getCurrentPosition(position => { report("success"); resolve(position); }, error => {
      report(error.code === 1 ? "denied" : error.code === 3 ? "timeout" : "error");
      const message = error.code === 1
        ? "Location is blocked. Allow location for SwapCommunity in your browser's site settings and your device's Location Services, then try again. You can still type an area or address."
        : error.code === 3 ? "Finding your location took too long. Please try again or type an address."
        : "Your location couldn't be found. Check that Location Services are on, or type an address.";
      reject(new Error(message));
    }, { timeout: 12000, maximumAge: 300000, enableHighAccuracy: false });
  });
}
