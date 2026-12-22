// Client-side geolocation, reverse geocoding, and live Open-Meteo weather helpers.
// Zero API keys required — works directly in web browsers and Chrome extensions.

export interface GeoLocationResult {
  city: string;
  region?: string;
  latitude: number;
  longitude: number;
  isAuto?: boolean;
}

export interface WeatherSnapshot {
  tempC: number;
  highC: number;
  lowC: number;
  windKmh: number;
  humidity?: number;
  code: number;
}

export function formatCoords(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lon).toFixed(2)}°${lonDir}`;
}

export function formatTemp(tempC: number, unit: 'C' | 'F'): string {
  const val = unit === 'F' ? Math.round((tempC * 9) / 5 + 32) : Math.round(tempC);
  return `${val}°`;
}

export async function reverseGeocode(lat: number, lon: number): Promise<GeoLocationResult> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        lat
      )}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`
    );
    if (!res.ok) throw new Error('Reverse geocode failed');
    const data = await res.json();
    const city =
      data?.city ||
      data?.locality ||
      data?.principalSubdivision ||
      formatCoords(lat, lon);
    const region =
      data?.city && data?.principalSubdivision
        ? data.principalSubdivision
        : data?.countryCode || undefined;
    return { city, region, latitude: lat, longitude: lon, isAuto: true };
  } catch {
    return {
      city: formatCoords(lat, lon),
      latitude: lat,
      longitude: lon,
      isAuto: true,
    };
  }
}

export function detectCurrentLocation(): Promise<GeoLocationResult> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(new Error('Location is not supported in this browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const resolved = await reverseGeocode(latitude, longitude);
        resolve(resolved);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Location permission denied. Enable it or search a city.'));
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('Location request timed out. Try again or search a city.'));
        } else {
          reject(new Error('Could not detect location. Search a city instead.'));
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 300000,
      }
    );
  });
}

export async function searchCityLocation(query: string): Promise<GeoLocationResult | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;
  const res = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      trimmed
    )}&count=1&format=json`
  );
  if (!res.ok) throw new Error('City lookup failed');
  const data = await res.json();
  const first = data?.results?.[0];
  if (!first) return null;
  return {
    city: first.name,
    region: first.admin1 || first.country_code,
    latitude: first.latitude,
    longitude: first.longitude,
    isAuto: false,
  };
}

export async function fetchWeather(lat: number, lon: number): Promise<WeatherSnapshot> {
  const res = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`
  );
  if (!res.ok) throw new Error('Weather unavailable');
  const data = await res.json();
  return {
    tempC: Math.round(data.current.temperature_2m),
    highC: Math.round(data.daily.temperature_2m_max[0]),
    lowC: Math.round(data.daily.temperature_2m_min[0]),
    windKmh: Math.round(data.current.wind_speed_10m),
    humidity:
      typeof data.current.relative_humidity_2m === 'number'
        ? Math.round(data.current.relative_humidity_2m)
        : undefined,
    code: data.current.weather_code,
  };
}

export function getWmoLabel(code: number): string {
  if (code === 0) return 'Clear';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 48) return 'Fog';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers';
  return 'Storm';
}
