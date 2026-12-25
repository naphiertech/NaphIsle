use serde::Deserialize;

use crate::lyrics::{url_encode, winhttp_get_https};
use crate::models::{WeatherCityResult, WeatherHourPoint, WeatherState};

pub const WEATHER_CACHE_TTL_MS: i64 = 15 * 60 * 1000;

pub fn location_cache_key(latitude: f64, longitude: f64) -> String {
    format!("{latitude:.2},{longitude:.2}")
}

pub fn wmo_weather_label(code: i32) -> &'static str {
    match code {
        0 => "Clear sky",
        1 => "Mainly clear",
        2 => "Partly cloudy",
        3 => "Overcast",
        45 | 48 => "Fog",
        51 | 53 | 55 => "Drizzle",
        56 | 57 => "Freezing drizzle",
        61 => "Light rain",
        63 => "Rain",
        65 => "Heavy rain",
        66 | 67 => "Freezing rain",
        71 | 73 | 75 | 77 => "Snow",
        80..=82 => "Rain showers",
        85 | 86 => "Snow showers",
        95 => "Thunderstorm",
        96 | 99 => "Thunderstorm & hail",
        _ => "Cloudy",
    }
}

#[derive(Debug, Deserialize)]
struct GeocodingResponse {
    results: Option<Vec<GeocodingItem>>,
}

#[derive(Debug, Deserialize)]
struct GeocodingItem {
    name: String,
    #[serde(default)]
    admin1: String,
    #[serde(default)]
    country: String,
    #[serde(default)]
    country_code: String,
    latitude: f64,
    longitude: f64,
}

pub fn parse_geocoding_results(body: &str) -> Vec<WeatherCityResult> {
    let Ok(parsed) = serde_json::from_str::<GeocodingResponse>(body) else {
        return Vec::new();
    };
    parsed
        .results
        .unwrap_or_default()
        .into_iter()
        .map(|item| WeatherCityResult {
            name: item.name,
            admin1: item.admin1,
            country: if !item.country_code.is_empty() {
                item.country_code
            } else {
                item.country
            },
            latitude: item.latitude,
            longitude: item.longitude,
        })
        .collect()
}

pub fn search_cities(query: &str) -> Vec<WeatherCityResult> {
    let trimmed = query.trim();
    if trimmed.len() < 2 {
        return Vec::new();
    }
    let path = format!(
        "/v1/search?name={}&count=6&language=en&format=json",
        url_encode(trimmed)
    );
    let Some((status, body)) = winhttp_get_https("geocoding-api.open-meteo.com", &path) else {
        return Vec::new();
    };
    if !(200..300).contains(&status) {
        return Vec::new();
    }
    parse_geocoding_results(&body)
}

#[derive(Debug, Deserialize)]
struct GeoJsResponse {
    city: Option<String>,
    region: Option<String>,
    country_code: Option<String>,
    country: Option<String>,
    latitude: Option<String>,
    longitude: Option<String>,
}

/// Opt-in keyless IP geolocation, invoked strictly when the user clicks "Detect City".
pub fn detect_city_by_ip() -> Option<WeatherCityResult> {
    let (status, body) = winhttp_get_https("get.geojs.io", "/v1/ip/geo.json")?;
    if !(200..300).contains(&status) {
        return None;
    }
    let resp: GeoJsResponse = serde_json::from_str(&body).ok()?;
    let name = resp.city?.trim().to_string();
    if name.is_empty() {
        return None;
    }
    let latitude = resp.latitude?.trim().parse::<f64>().ok()?;
    let longitude = resp.longitude?.trim().parse::<f64>().ok()?;
    let admin1 = resp.region.unwrap_or_default();
    let country = resp
        .country_code
        .filter(|s| !s.trim().is_empty())
        .or(resp.country)
        .unwrap_or_default();
    Some(WeatherCityResult {
        name,
        admin1,
        country,
        latitude,
        longitude,
    })
}

#[derive(Debug, Deserialize)]
struct ForecastResponse {
    current: Option<CurrentBlock>,
    hourly: Option<HourlyBlock>,
    daily: Option<DailyBlock>,
}

#[derive(Debug, Deserialize)]
struct CurrentBlock {
    #[serde(default)]
    time: String,
    #[serde(default)]
    temperature_2m: f64,
    #[serde(default)]
    apparent_temperature: f64,
    #[serde(default)]
    relative_humidity_2m: f64,
    #[serde(default)]
    is_day: i32,
    #[serde(default)]
    weather_code: i32,
    #[serde(default)]
    wind_speed_10m: f64,
}

#[derive(Debug, Deserialize)]
struct HourlyBlock {
    #[serde(default)]
    time: Vec<String>,
    #[serde(default)]
    temperature_2m: Vec<f64>,
    #[serde(default)]
    weather_code: Vec<i32>,
    #[serde(default)]
    is_day: Vec<i32>,
}

#[derive(Debug, Deserialize)]
struct DailyBlock {
    #[serde(default)]
    temperature_2m_max: Vec<f64>,
    #[serde(default)]
    temperature_2m_min: Vec<f64>,
}

fn format_iso_hour_label(iso: &str) -> String {
    // Expected format: "2026-12-24T19:00"
    let Some((_, time_part)) = iso.split_once('T') else {
        return iso.to_string();
    };
    let hour_str = time_part.split(':').next().unwrap_or("0");
    let Ok(hour) = hour_str.parse::<u32>() else {
        return time_part.to_string();
    };
    match hour {
        0 => "12 AM".into(),
        1..=11 => format!("{hour} AM"),
        12 => "12 PM".into(),
        _ => format!("{} PM", hour - 12),
    }
}

pub fn parse_open_meteo_forecast(
    city: &str,
    region: &str,
    body: &str,
    now_ms: i64,
) -> Option<WeatherState> {
    let parsed: ForecastResponse = serde_json::from_str(body).ok()?;
    let cur = parsed.current?;

    let high_c = parsed
        .daily
        .as_ref()
        .and_then(|d| d.temperature_2m_max.first().copied())
        .unwrap_or(cur.temperature_2m);
    let low_c = parsed
        .daily
        .as_ref()
        .and_then(|d| d.temperature_2m_min.first().copied())
        .unwrap_or(cur.temperature_2m);

    // Pick next 5 hourly points starting from the current local hour string (YYYY-MM-DDTHH)
    let cur_hour_prefix: String = cur.time.chars().take(13).collect();
    let mut hourly = Vec::new();
    if let Some(h) = parsed.hourly {
        let start_idx = h
            .time
            .iter()
            .position(|t| {
                let prefix: String = t.chars().take(13).collect();
                prefix >= cur_hour_prefix
            })
            .unwrap_or(0);

        for offset in 0..5 {
            let idx = start_idx + offset;
            if idx >= h.time.len() || idx >= h.temperature_2m.len() {
                break;
            }
            let label = if offset == 0 {
                "Now".into()
            } else {
                format_iso_hour_label(&h.time[idx])
            };
            hourly.push(WeatherHourPoint {
                time_label: label,
                temp_c: h.temperature_2m[idx],
                weather_code: h.weather_code.get(idx).copied().unwrap_or(cur.weather_code),
                is_day: h.is_day.get(idx).copied().unwrap_or(cur.is_day) != 0,
            });
        }
    }

    Some(WeatherState {
        status: "ready".into(),
        city: city.to_string(),
        region: region.to_string(),
        temp_c: cur.temperature_2m,
        feels_like_c: cur.apparent_temperature,
        high_c,
        low_c,
        humidity: cur.relative_humidity_2m.round().clamp(0.0, 100.0) as u8,
        wind_kmh: cur.wind_speed_10m,
        weather_code: cur.weather_code,
        condition_label: wmo_weather_label(cur.weather_code).into(),
        is_day: cur.is_day != 0,
        hourly,
        updated_at: Some(now_ms),
        error_message: None,
    })
}

pub fn fetch_forecast_for_coords(
    city: &str,
    region: &str,
    latitude: f64,
    longitude: f64,
    now_ms: i64,
) -> Result<WeatherState, String> {
    let path = format!(
        "/v1/forecast?latitude={latitude:.4}&longitude={longitude:.4}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2"
    );
    let Some((status, body)) = winhttp_get_https("api.open-meteo.com", &path) else {
        return Err("Unable to reach Open-Meteo".into());
    };
    if !(200..300).contains(&status) {
        return Err(format!("Open-Meteo returned HTTP {status}"));
    }
    parse_open_meteo_forecast(city, region, &body, now_ms)
        .ok_or_else(|| "Unexpected weather response format".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_open_meteo_forecast_and_selects_five_upcoming_hours() {
        let sample = r#"{
            "current": {
                "time": "2026-12-24T19:15",
                "temperature_2m": 27.4,
                "apparent_temperature": 30.1,
                "relative_humidity_2m": 78,
                "is_day": 0,
                "weather_code": 61,
                "wind_speed_10m": 11.2
            },
            "hourly": {
                "time": [
                    "2026-12-24T18:00",
                    "2026-12-24T19:00",
                    "2026-12-24T20:00",
                    "2026-12-24T21:00",
                    "2026-12-24T22:00",
                    "2026-12-24T23:00",
                    "2026-12-25T00:00"
                ],
                "temperature_2m": [28.0, 27.4, 26.8, 26.2, 25.9, 25.5, 25.1],
                "weather_code": [3, 61, 61, 3, 2, 2, 1],
                "is_day": [1, 0, 0, 0, 0, 0, 0]
            },
            "daily": {
                "temperature_2m_max": [31.5, 32.0],
                "temperature_2m_min": [24.2, 24.5]
            }
        }"#;

        let state = parse_open_meteo_forecast("Manila", "Metro Manila, PH", sample, 123_456)
            .expect("parsed weather");
        assert_eq!(state.status, "ready");
        assert_eq!(state.city, "Manila");
        assert_eq!(state.condition_label, "Light rain");
        assert!(!state.is_day);
        assert_eq!(state.humidity, 78);
        assert_eq!(state.high_c, 31.5);
        assert_eq!(state.low_c, 24.2);
        assert_eq!(state.hourly.len(), 5);
        assert_eq!(state.hourly[0].time_label, "Now");
        assert_eq!(state.hourly[1].time_label, "8 PM");
        assert_eq!(state.hourly[4].time_label, "11 PM");
    }

    #[test]
    fn parses_geocoding_results_cleanly() {
        let body = r#"{
            "results": [
                {"name": "Tokyo", "admin1": "Tokyo", "country_code": "JP", "latitude": 35.68, "longitude": 139.65}
            ]
        }"#;
        let list = parse_geocoding_results(body);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].name, "Tokyo");
        assert_eq!(list[0].country, "JP");
    }
}
