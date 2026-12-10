package uz.lite.launcher;

/**
 * Namoz vaqtlarini internet kerak bo'lmasdan, quyosh holatidan hisoblaydi
 * (PrayTimes.org algoritmi). Bomdod va Xufton 15°, Asr Hanafiy mazhabi bo'yicha.
 */
final class PrayerTimes {
    static final String[] NAMES = {"Bomdod", "Quyosh", "Peshin", "Asr", "Shom", "Xufton"};

    private static final double FAJR_ANGLE = 15.0;
    private static final double ISHA_ANGLE = 15.0;
    private static final double ASR_FACTOR = 2.0; // Hanafiy

    private PrayerTimes() {}

    /** Mahalliy vaqt bo'yicha soatlar (masalan 12.5 = 12:30), 6 ta qiymat. */
    static double[] compute(int year, int month, int day, double lat, double lon, double tz) {
        double jd = julian(year, month, day) - lon / (15.0 * 24.0);
        double[] t = {5, 6, 12, 13, 18, 18};
        for (int i = 0; i < t.length; i++) t[i] /= 24.0;

        double fajr = sunAngleTime(jd, lat, FAJR_ANGLE, t[0], true);
        double sunrise = sunAngleTime(jd, lat, 0.833, t[1], true);
        double dhuhr = midDay(jd, t[2]);
        double asr = asrTime(jd, lat, ASR_FACTOR, t[3]);
        double sunset = sunAngleTime(jd, lat, 0.833, t[4], false);
        double isha = sunAngleTime(jd, lat, ISHA_ANGLE, t[5], false);

        double[] r = {fajr, sunrise, dhuhr, asr, sunset, isha};
        double shift = tz - lon / 15.0;
        for (int i = 0; i < r.length; i++) r[i] += shift;

        // Shimoliy shaharlarda (yozda) quyosh 15° ga tushmasa: tunning qismi usuli.
        double night = fixHour(r[1] - r[4]);
        double fajrPortion = FAJR_ANGLE / 60.0 * night;
        if (Double.isNaN(r[0]) || fixHour(r[1] - r[0]) > fajrPortion) r[0] = r[1] - fajrPortion;
        double ishaPortion = ISHA_ANGLE / 60.0 * night;
        if (Double.isNaN(r[5]) || fixHour(r[5] - r[4]) > ishaPortion) r[5] = r[4] + ishaPortion;

        for (int i = 0; i < r.length; i++) r[i] = fixHour(r[i]);
        return r;
    }

    /** Qibla yo'nalishi, shimoldan soat mili bo'yicha gradus. */
    static int qibla(double lat, double lon) {
        double phiK = Math.toRadians(21.4225);
        double lamK = Math.toRadians(39.8262);
        double phi = Math.toRadians(lat);
        double lam = Math.toRadians(lon);
        double q = Math.atan2(Math.sin(lamK - lam),
                Math.cos(phi) * Math.tan(phiK) - Math.sin(phi) * Math.cos(lamK - lam));
        return (int) Math.round((Math.toDegrees(q) + 360) % 360);
    }

    static int toMinutes(double hours) {
        return (int) Math.round(hours * 60) % 1440;
    }

    static String format(double hours) {
        int m = toMinutes(hours);
        return String.format(java.util.Locale.ROOT, "%02d:%02d", m / 60, m % 60);
    }

    // --- Astronomiya ---

    private static double julian(int y, int m, int d) {
        if (m <= 2) {
            y -= 1;
            m += 12;
        }
        double a = Math.floor(y / 100.0);
        double b = 2 - a + Math.floor(a / 4.0);
        return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
    }

    /** [0] = quyosh og'ishi (gradus), [1] = vaqt tenglamasi (soat). */
    private static double[] sunPosition(double jd) {
        double d = jd - 2451545.0;
        double g = fixAngle(357.529 + 0.98560028 * d);
        double q = fixAngle(280.459 + 0.98564736 * d);
        double l = fixAngle(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g));
        double e = 23.439 - 0.00000036 * d;
        double ra = darctan2(dcos(e) * dsin(l), dcos(l)) / 15.0;
        double eqt = q / 15.0 - fixHour(ra);
        double decl = darcsin(dsin(e) * dsin(l));
        return new double[] {decl, eqt};
    }

    private static double midDay(double jd, double time) {
        double eqt = sunPosition(jd + time)[1];
        return fixHour(12 - eqt);
    }

    private static double sunAngleTime(double jd, double lat, double angle, double time, boolean ccw) {
        double decl = sunPosition(jd + time)[0];
        double noon = midDay(jd, time);
        double t = (1 / 15.0) * darccos((-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat)));
        return noon + (ccw ? -t : t);
    }

    private static double asrTime(double jd, double lat, double factor, double time) {
        double decl = sunPosition(jd + time)[0];
        double angle = -darccot(factor + dtan(Math.abs(lat - decl)));
        return sunAngleTime(jd, lat, angle, time, false);
    }

    private static double dsin(double d) { return Math.sin(Math.toRadians(d)); }
    private static double dcos(double d) { return Math.cos(Math.toRadians(d)); }
    private static double dtan(double d) { return Math.tan(Math.toRadians(d)); }
    private static double darcsin(double x) { return Math.toDegrees(Math.asin(x)); }
    private static double darccos(double x) { return Math.toDegrees(Math.acos(x)); }
    private static double darctan2(double y, double x) { return Math.toDegrees(Math.atan2(y, x)); }
    private static double darccot(double x) { return Math.toDegrees(Math.atan(1 / x)); }

    private static double fixAngle(double a) {
        a = a - 360.0 * Math.floor(a / 360.0);
        return a < 0 ? a + 360.0 : a;
    }

    private static double fixHour(double a) {
        a = a - 24.0 * Math.floor(a / 24.0);
        return a < 0 ? a + 24.0 : a;
    }
}
