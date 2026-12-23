const TZ = 'Asia/Kolkata';

/** Today's date in India as "YYYY-MM-DD", whatever time zone the server runs in. */
export const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });

/** The India calendar date `offsetDays` from today, as a Date at midnight UTC (what a Postgres DATE column holds). */
export const istDate = (offsetDays = 0) => new Date(new Date(`${istToday()}T00:00:00.000Z`).getTime() + offsetDays * 86_400_000);
