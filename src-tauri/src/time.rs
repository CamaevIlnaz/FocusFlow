//! Local dates and clocks, as `src/shared/time.ts` computes them: a day is the user's local
//! calendar day, and every instant is a Unix timestamp in milliseconds.

use chrono::{Datelike, Duration, Local, LocalResult, NaiveDate, NaiveTime, TimeZone, Timelike};

pub fn now_ms() -> i64 {
    Local::now().timestamp_millis()
}

fn local(ms: i64) -> chrono::DateTime<Local> {
    match Local.timestamp_millis_opt(ms) {
        LocalResult::Single(t) | LocalResult::Ambiguous(t, _) => t,
        LocalResult::None => Local::now(),
    }
}

/// `YYYY-MM-DD` of the local day an instant falls on.
pub fn date_key(ms: i64) -> String {
    let t = local(ms);
    format!("{:04}-{:02}-{:02}", t.year(), t.month(), t.day())
}

pub fn parse_date_key(key: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(key, "%Y-%m-%d").ok()
}

/// Minutes since local midnight.
pub fn minute_of_day(ms: i64) -> i64 {
    let t = local(ms);
    i64::from(t.hour()) * 60 + i64::from(t.minute())
}

/// `HH:MM` → minutes since midnight. The value is validated before it gets here.
pub fn minute_of_time(time: &str) -> i64 {
    let mut parts = time.split(':').map(|p| p.parse::<i64>().unwrap_or(0));
    let h = parts.next().unwrap_or(0);
    let m = parts.next().unwrap_or(0);
    h * 60 + m
}

/// The instant of `HH:MM` on the local day of `ms`, or on the next day when `next_day`.
/// A wall-clock time skipped by a DST change moves to the first valid instant after it.
pub fn at_local_time(ms: i64, time: &str, next_day: bool) -> i64 {
    let minutes = minute_of_time(time);
    let mut day = local(ms).date_naive();
    if next_day {
        day += Duration::days(1);
    }
    let clock =
        NaiveTime::from_hms_opt((minutes / 60) as u32, (minutes % 60) as u32, 0).unwrap_or(NaiveTime::MIN);
    let mut naive = day.and_time(clock);
    for _ in 0..4 {
        match Local.from_local_datetime(&naive) {
            LocalResult::Single(t) | LocalResult::Ambiguous(t, _) => return t.timestamp_millis(),
            LocalResult::None => naive += Duration::minutes(30),
        }
    }
    ms
}

/// `mm:ss`, rounding up, as the timer shows it.
pub fn format_time(ms: i64) -> String {
    let seconds = (ms.max(0) + 999) / 1000;
    format!("{:02}:{:02}", seconds / 60, seconds % 60)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_like_the_ui() {
        assert_eq!(format_time(25 * 60_000), "25:00");
        assert_eq!(format_time(1), "00:01");
        assert_eq!(format_time(-5), "00:00");
        assert_eq!(format_time(61_001), "01:02");
    }

    #[test]
    fn date_keys_round_trip() {
        let ms = Local.with_ymd_and_hms(2026, 12, 15, 12, 0, 0).unwrap().timestamp_millis();
        assert_eq!(date_key(ms), "2026-12-15");
        assert_eq!(minute_of_day(ms), 12 * 60);
        assert_eq!(at_local_time(ms, "08:30", true), ms + 20 * 3_600_000 + 30 * 60_000);
    }
}
