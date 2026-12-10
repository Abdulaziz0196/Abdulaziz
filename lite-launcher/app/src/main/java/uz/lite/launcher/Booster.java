package uz.lite.launcher;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.BatteryManager;
import android.os.Environment;
import android.os.PowerManager;
import android.os.StatFs;
import android.provider.Settings;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * O'yin oldidan telefon holatini tekshiradi va fon ilovalarini yopadi.
 * Halol ishlaydi: protsessor yoki FPS'ni o'zgartirmaydi, faqat xalaqit beradigan narsalarni olib tashlaydi.
 */
final class Booster {
    private Booster() {}

    static final class Report {
        boolean powerSave;
        boolean charging;
        float tempC;
        long freeStorage;
        long freedMem;
        long availMem;
        long totalMem;
    }

    /** Fon ilovalarini yopadi va holatni tekshiradi. Asosiy oqimda chaqirmang. */
    static Report run(Context c, String keepPackage) {
        Report r = new Report();
        ActivityManager am = c.getSystemService(ActivityManager.class);
        long before = availMem(am);
        killBackground(c, am, keepPackage);
        try {
            Thread.sleep(400);
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        if (am != null) am.getMemoryInfo(mi);
        r.availMem = mi.availMem;
        r.totalMem = mi.totalMem;
        r.freedMem = Math.max(0, mi.availMem - before);

        PowerManager pm = c.getSystemService(PowerManager.class);
        r.powerSave = pm != null && pm.isPowerSaveMode();

        Intent bat = c.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        if (bat != null) {
            r.charging = bat.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0;
            r.tempC = bat.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) / 10f;
        }
        try {
            r.freeStorage = new StatFs(Environment.getDataDirectory().getPath()).getAvailableBytes();
        } catch (Exception e) {
            r.freeStorage = -1;
        }
        return r;
    }

    private static long availMem(ActivityManager am) {
        if (am == null) return 0;
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        am.getMemoryInfo(mi);
        return mi.availMem;
    }

    private static void killBackground(Context c, ActivityManager am, String keepPackage) {
        if (am == null) return;
        Set<String> skip = new HashSet<>();
        skip.add(c.getPackageName());
        if (keepPackage != null) skip.add(keepPackage);
        String ime = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.DEFAULT_INPUT_METHOD);
        if (ime != null && ime.contains("/")) skip.add(ime.substring(0, ime.indexOf('/')));

        PackageManager pm = c.getPackageManager();
        List<ApplicationInfo> apps = pm.getInstalledApplications(0);
        for (ApplicationInfo ai : apps) {
            if (skip.contains(ai.packageName)) continue;
            if ((ai.flags & ApplicationInfo.FLAG_PERSISTENT) != 0) continue;
            try {
                am.killBackgroundProcesses(ai.packageName);
            } catch (Exception ignored) {
                // Ba'zi tizim ilovalari ruxsat bermaydi.
            }
        }
    }

    static String size(long bytes) {
        if (bytes >= 1024L * 1024 * 1024) {
            return String.format(Locale.ROOT, "%.1f GB", bytes / (1024.0 * 1024 * 1024));
        }
        return (bytes / (1024 * 1024)) + " MB";
    }
}
