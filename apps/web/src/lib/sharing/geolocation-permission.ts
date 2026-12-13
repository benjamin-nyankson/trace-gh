/** Asks the browser for location once, so a block is found before any invitation is sent. */
export function requestLocationPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return Promise.resolve('unsupported');
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      () => {
        resolve('granted');
      },
      (error) => {
        // Only an explicit block stops the flow; no signal yet still lets sharing start.
        resolve(error.code === error.PERMISSION_DENIED ? 'denied' : 'granted');
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 },
    );
  });
}
