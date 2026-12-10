package uz.lite.launcher;

import android.app.Activity;
import android.app.ActivityOptions;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.app.SearchManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.AlarmClock;
import android.provider.MediaStore;
import android.provider.Settings;
import android.text.Editable;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.GestureDetector;
import android.view.Gravity;
import android.view.Menu;
import android.view.MotionEvent;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.GridView;
import android.widget.LinearLayout;
import android.widget.PopupMenu;
import android.widget.TextView;
import android.widget.Toast;
import java.text.Collator;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final int MAX_FAVORITES = 8;
    private static final String[] DAYS = {"Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba", "Yakshanba"};
    private static final String[] MONTHS = {"yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul",
            "avgust", "sentabr", "oktabr", "noyabr", "dekabr"};

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    private View drawer;
    private TextView clock, date, city, qibla, nextPrayer, webSearch, empty;
    private LinearLayout prayerRow, favoritesBox, chips;
    private EditText search;
    private GridView appGrid;
    private AppAdapter adapter;
    private SharedPreferences prefs;
    private GestureDetector gestures;

    private List<AppInfo> allApps = new ArrayList<>();
    private final List<AppInfo> shown = new ArrayList<>();
    private final List<String> favorites = new ArrayList<>();
    private String category = Categories.ALL;
    private boolean tickRegistered;
    private TextView gameBtn;
    private final TextView[] prayerNames = new TextView[6];
    private final TextView[] prayerTimes = new TextView[6];
    private final View[] prayerCells = new View[6];
    private final Runnable reloadApps = this::loadApps;

    private static final String[] PUBG_PACKAGES = {"com.tencent.ig", "com.pubg.imobile", "com.pubg.krmobile",
            "com.vng.pubgmobile", "com.rekoo.pubgm", "com.tencent.tmgp.pubgmhd"};

    private final BroadcastReceiver tickReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            updateClock();
            updatePrayers();
        }
    };

    private final BroadcastReceiver packageReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            main.removeCallbacks(reloadApps);
            main.postDelayed(reloadApps, 500);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);

        prefs = getSharedPreferences("lite", MODE_PRIVATE);

        View home = findViewById(R.id.home);
        drawer = findViewById(R.id.drawer);
        clock = findViewById(R.id.clock);
        date = findViewById(R.id.date);
        city = findViewById(R.id.city);
        qibla = findViewById(R.id.qibla);
        nextPrayer = findViewById(R.id.nextPrayer);
        prayerRow = findViewById(R.id.prayerRow);
        favoritesBox = findViewById(R.id.favorites);
        chips = findViewById(R.id.chips);
        search = findViewById(R.id.search);
        webSearch = findViewById(R.id.webSearch);
        empty = findViewById(R.id.empty);
        appGrid = findViewById(R.id.appGrid);

        adapter = new AppAdapter(getLayoutInflater());
        appGrid.setAdapter(adapter);
        appGrid.setOnItemClickListener((parent, view, position, id) -> launch(adapter.getItem(position), view));
        appGrid.setOnItemLongClickListener((parent, view, position, id) -> {
            showAppMenu(adapter.getItem(position), view, false);
            return true;
        });

        findViewById(R.id.searchBar).setOnClickListener(v -> openDrawer(true));
        findViewById(R.id.drawerHint).setOnClickListener(v -> openDrawer(false));
        findViewById(R.id.settings).setOnClickListener(v -> showSettings());
        findViewById(R.id.prayerCard).setOnClickListener(v -> chooseCity());
        gameBtn = findViewById(R.id.gameBtn);
        gameBtn.setOnClickListener(v -> startGameMode());
        gameBtn.setOnLongClickListener(v -> {
            pickGame(false);
            return true;
        });
        findViewById(R.id.boostBtn).setOnClickListener(v -> boost());
        clock.setOnClickListener(v -> startSafe(new Intent(AlarmClock.ACTION_SHOW_ALARMS), null));
        date.setOnClickListener(v -> startSafe(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN,
                Intent.CATEGORY_APP_CALENDAR), null));
        home.setOnLongClickListener(v -> {
            showSettings();
            return true;
        });

        search.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void afterTextChanged(Editable s) { applyFilter(); }
        });
        search.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                if (!shown.isEmpty()) launch(shown.get(0), null);
                else searchWeb();
                return true;
            }
            return false;
        });
        webSearch.setOnClickListener(v -> searchWeb());

        gestures = new GestureDetector(this, new GestureDetector.SimpleOnGestureListener() {
            @Override
            public boolean onFling(MotionEvent e1, MotionEvent e2, float vx, float vy) {
                if (e1 == null) return false;
                float dy = e2.getY() - e1.getY();
                float dx = e2.getX() - e1.getX();
                if (Math.abs(dy) < Math.abs(dx) || Math.abs(dy) < dp(60) || Math.abs(vy) < 500) return false;
                boolean open = drawer.getVisibility() == View.VISIBLE;
                if (dy < 0 && !open) {
                    openDrawer(false);
                    return true;
                }
                if (dy > 0 && open && !appGrid.canScrollVertically(-1)) {
                    closeDrawer(true);
                    return true;
                }
                if (dy > 0 && !open) {
                    expandNotifications();
                    return true;
                }
                return false;
            }
        });

        IntentFilter pf = new IntentFilter();
        pf.addAction(Intent.ACTION_PACKAGE_ADDED);
        pf.addAction(Intent.ACTION_PACKAGE_REMOVED);
        pf.addAction(Intent.ACTION_PACKAGE_CHANGED);
        pf.addAction(Intent.ACTION_PACKAGE_REPLACED);
        pf.addDataScheme("package");
        register(packageReceiver, pf);

        loadFavorites();
        updateClock();
        updatePrayers();
        loadApps();
        maybeAskDefault();
    }

    @Override
    protected void onResume() {
        super.onResume();
        endGameMode();
        updateClock();
        updatePrayers();
        if (!tickRegistered) {
            IntentFilter f = new IntentFilter(Intent.ACTION_TIME_TICK);
            f.addAction(Intent.ACTION_TIME_CHANGED);
            f.addAction(Intent.ACTION_TIMEZONE_CHANGED);
            register(tickReceiver, f);
            tickRegistered = true;
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (tickRegistered) {
            unregisterReceiver(tickReceiver);
            tickRegistered = false;
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (drawer.getVisibility() == View.VISIBLE) closeDrawer(false);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        unregisterReceiver(packageReceiver);
        worker.shutdownNow();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (drawer.getVisibility() == View.VISIBLE) closeDrawer(true);
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (drawer.getVisibility() == View.VISIBLE) closeDrawer(true);
        // Bosh ekranda "orqaga" hech narsa qilmaydi.
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (gestures != null && gestures.onTouchEvent(ev)) {
            ev.setAction(MotionEvent.ACTION_CANCEL);
        }
        return super.dispatchTouchEvent(ev);
    }

    // ---------------- Ilovalar ----------------

    private void loadApps() {
        worker.execute(() -> {
            PackageManager pm = getPackageManager();
            Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
            List<ResolveInfo> list = pm.queryIntentActivities(i, 0);
            List<AppInfo> apps = new ArrayList<>(list.size());
            int iconPx = dp(54);
            for (ResolveInfo ri : list) {
                String pkg = ri.activityInfo.packageName;
                if (pkg.equals(getPackageName())) continue;
                CharSequence label = ri.loadLabel(pm);
                apps.add(new AppInfo(label != null ? label.toString() : pkg,
                        new ComponentName(pkg, ri.activityInfo.name),
                        Categories.classify(ri.activityInfo.applicationInfo, pkg),
                        prerender(ri.loadIcon(pm), iconPx)));
            }
            Collator c = Collator.getInstance(Locale.ROOT);
            Collections.sort(apps, (a, b) -> c.compare(a.label, b.label));
            main.post(() -> {
                allApps = apps;
                if (!prefs.contains("favs")) defaultFavorites();
                renderFavorites();
                buildChips();
                applyFilter();
                updateGameButton();
            });
        });
    }

    private void applyFilter() {
        String q = search.getText().toString().trim();
        String qn = Search.normalize(q);
        String qs = Search.skeleton(q);
        List<AppInfo> res = new ArrayList<>();
        List<Integer> scores = new ArrayList<>();
        for (AppInfo a : allApps) {
            if (!Categories.ALL.equals(category) && !category.equals(a.category)) continue;
            int s = Search.score(a, qn, qs);
            if (s > 0) {
                // Saralashni barqaror saqlash uchun: kattaroq ball oldinda.
                int pos = 0;
                while (pos < scores.size() && scores.get(pos) >= s) pos++;
                res.add(pos, a);
                scores.add(pos, s);
            }
        }
        shown.clear();
        shown.addAll(res);
        adapter.setItems(res);
        empty.setVisibility(res.isEmpty() ? View.VISIBLE : View.GONE);
        if (q.isEmpty()) {
            webSearch.setVisibility(View.GONE);
        } else {
            webSearch.setVisibility(View.VISIBLE);
            webSearch.setText("🌐  Internetda qidirish: “" + q + "”");
        }
    }

    private void buildChips() {
        chips.removeAllViews();
        Set<String> present = new LinkedHashSet<>();
        for (AppInfo a : allApps) present.add(a.category);
        if (!Categories.ALL.equals(category) && !present.contains(category)) category = Categories.ALL;
        for (String name : Categories.ORDER) {
            if (!Categories.ALL.equals(name) && !present.contains(name)) continue;
            TextView chip = new TextView(this);
            chip.setText(name);
            chip.setTextColor(getColor(R.color.text));
            chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            chip.setBackgroundResource(R.drawable.chip_bg);
            chip.setPadding(dp(16), dp(8), dp(16), dp(8));
            chip.setSelected(name.equals(category));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lp.setMarginEnd(dp(8));
            chip.setOnClickListener(v -> {
                category = name;
                for (int i = 0; i < chips.getChildCount(); i++) {
                    View child = chips.getChildAt(i);
                    child.setSelected(child == v);
                }
                applyFilter();
                appGrid.setSelection(0);
            });
            chips.addView(chip, lp);
        }
    }

    private void launch(AppInfo app, View from) {
        Intent i = Intent.makeMainActivity(app.component);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
        Bundle opts;
        if (fastMode()) {
            opts = ActivityOptions.makeCustomAnimation(this, 0, 0).toBundle();
        } else if (from != null) {
            opts = ActivityOptions.makeScaleUpAnimation(from, 0, 0, from.getWidth(), from.getHeight()).toBundle();
        } else {
            opts = null;
        }
        startSafe(i, opts);
    }

    private void startSafe(Intent i, Bundle opts) {
        try {
            startActivity(i, opts);
        } catch (Exception e) {
            Toast.makeText(this, "Ochib bo'lmadi", Toast.LENGTH_SHORT).show();
        }
    }

    private void searchWeb() {
        String q = search.getText().toString().trim();
        if (q.isEmpty()) return;
        Intent i = new Intent(Intent.ACTION_WEB_SEARCH).putExtra(SearchManager.QUERY, q);
        if (i.resolveActivity(getPackageManager()) == null) {
            i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/search?q=" + Uri.encode(q)));
        }
        startSafe(i, null);
    }

    private void showAppMenu(AppInfo app, View anchor, boolean onHome) {
        PopupMenu menu = new PopupMenu(this, anchor);
        Menu m = menu.getMenu();
        boolean fav = favorites.contains(app.key);
        m.add(0, 1, 0, fav ? "Bosh ekrandan olib tashlash" : "Bosh ekranga qo'shish");
        if (onHome && favorites.indexOf(app.key) > 0) m.add(0, 2, 1, "Chapga surish");
        m.add(0, 3, 2, "Ilova ma'lumoti");
        m.add(0, 4, 3, "O'chirish");
        menu.setOnMenuItemClickListener(item -> {
            switch (item.getItemId()) {
                case 1:
                    if (fav) {
                        favorites.remove(app.key);
                    } else if (favorites.size() >= MAX_FAVORITES) {
                        Toast.makeText(this, "Bosh ekranda " + MAX_FAVORITES + " ta joy bor", Toast.LENGTH_SHORT).show();
                        return true;
                    } else {
                        favorites.add(app.key);
                        Toast.makeText(this, "Bosh ekranga qo'shildi", Toast.LENGTH_SHORT).show();
                    }
                    saveFavorites();
                    renderFavorites();
                    return true;
                case 2:
                    int idx = favorites.indexOf(app.key);
                    Collections.swap(favorites, idx, idx - 1);
                    saveFavorites();
                    renderFavorites();
                    return true;
                case 3:
                    startSafe(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.fromParts("package", app.component.getPackageName(), null)), null);
                    return true;
                case 4:
                    startSafe(new Intent(Intent.ACTION_DELETE,
                            Uri.fromParts("package", app.component.getPackageName(), null)), null);
                    return true;
                default:
                    return false;
            }
        });
        menu.show();
    }

    // ---------------- Sevimlilar (bosh ekran) ----------------

    private void loadFavorites() {
        favorites.clear();
        String s = prefs.getString("favs", "");
        if (!TextUtils.isEmpty(s)) {
            for (String k : s.split("\\|")) if (!k.isEmpty()) favorites.add(k);
        }
    }

    private void saveFavorites() {
        prefs.edit().putString("favs", TextUtils.join("|", favorites)).apply();
    }

    private void defaultFavorites() {
        favorites.clear();
        addDefault(packageFor(new Intent(Intent.ACTION_DIAL)));
        addDefault(packageFor(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MESSAGING)));
        addDefault(packageFor(new Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)));
        addDefault(packageFor(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_BROWSER)));
        String[] popular = {"org.telegram.messenger", "com.instagram.android", "com.google.android.youtube",
                "com.whatsapp", "com.android.vending", "com.sec.android.gallery3d"};
        for (String p : popular) addDefault(p);
        saveFavorites();
    }

    private String packageFor(Intent i) {
        ResolveInfo ri = getPackageManager().resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY);
        if (ri == null || ri.activityInfo == null) return null;
        String p = ri.activityInfo.packageName;
        return "android".equals(p) ? null : p;
    }

    private void addDefault(String pkg) {
        if (pkg == null || favorites.size() >= MAX_FAVORITES) return;
        for (AppInfo a : allApps) {
            if (a.component.getPackageName().equals(pkg)) {
                if (!favorites.contains(a.key)) favorites.add(a.key);
                return;
            }
        }
    }

    private void renderFavorites() {
        favoritesBox.removeAllViews();
        List<AppInfo> favApps = new ArrayList<>();
        for (String k : favorites) {
            for (AppInfo a : allApps) {
                if (a.key.equals(k)) {
                    favApps.add(a);
                    break;
                }
            }
        }
        LinearLayout row = null;
        for (int i = 0; i < favApps.size(); i++) {
            if (i % 4 == 0) {
                row = new LinearLayout(this);
                row.setOrientation(LinearLayout.HORIZONTAL);
                row.setWeightSum(4);
                favoritesBox.addView(row);
            }
            AppInfo app = favApps.get(i);
            View v = getLayoutInflater().inflate(R.layout.item_app, row, false);
            AppAdapter.bind(new AppAdapter.Holder(v), app);
            v.setOnClickListener(x -> launch(app, x));
            v.setOnLongClickListener(x -> {
                showAppMenu(app, x, true);
                return true;
            });
            row.addView(v, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        }
    }

    // ---------------- Ilovalar oynasi ----------------

    private void openDrawer(boolean keyboard) {
        if (drawer.getVisibility() != View.VISIBLE && fastMode()) {
            drawer.setAlpha(1f);
            drawer.setTranslationY(0);
            drawer.setVisibility(View.VISIBLE);
        } else if (drawer.getVisibility() != View.VISIBLE) {
            drawer.setAlpha(0f);
            drawer.setTranslationY(dp(40));
            drawer.setVisibility(View.VISIBLE);
            drawer.animate().alpha(1f).translationY(0).setDuration(160).start();
        }
        if (keyboard) {
            search.requestFocus();
            main.postDelayed(() -> {
                InputMethodManager imm = getSystemService(InputMethodManager.class);
                if (imm != null) imm.showSoftInput(search, InputMethodManager.SHOW_IMPLICIT);
            }, 80);
        }
    }

    private void closeDrawer(boolean animate) {
        InputMethodManager imm = getSystemService(InputMethodManager.class);
        if (imm != null) imm.hideSoftInputFromWindow(search.getWindowToken(), 0);
        search.clearFocus();
        if (search.length() > 0) search.setText("");
        if (!Categories.ALL.equals(category)) {
            category = Categories.ALL;
            buildChips();
            applyFilter();
        }
        appGrid.setSelection(0);
        if (animate && !fastMode()) {
            drawer.animate().alpha(0f).translationY(dp(40)).setDuration(140)
                    .withEndAction(() -> drawer.setVisibility(View.GONE)).start();
        } else {
            drawer.animate().cancel();
            drawer.setVisibility(View.GONE);
        }
    }

    // ---------------- Soat va namoz vaqtlari ----------------

    private void updateClock() {
        ZonedDateTime now = ZonedDateTime.now();
        clock.setText(String.format(Locale.ROOT, "%02d:%02d", now.getHour(), now.getMinute()));
        DayOfWeek dow = now.getDayOfWeek();
        date.setText(DAYS[dow.getValue() - 1] + ", " + now.getDayOfMonth() + "-" + MONTHS[now.getMonthValue() - 1]);
    }

    private City currentCity() {
        int idx = prefs.getInt("city", 0);
        if (idx < 0 || idx >= City.ALL.length) idx = 0;
        return City.ALL[idx];
    }

    private void updatePrayers() {
        City c = currentCity();
        ZonedDateTime now = ZonedDateTime.now(ZoneOffset.ofTotalSeconds((int) Math.round(c.tz * 3600)));
        LocalDate today = now.toLocalDate();
        double[] t = PrayerTimes.compute(today.getYear(), today.getMonthValue(), today.getDayOfMonth(), c.lat, c.lon, c.tz);
        int nowMin = now.getHour() * 60 + now.getMinute();

        int next = -1;
        int[] prayers = {0, 2, 3, 4, 5};
        for (int p : prayers) {
            if (PrayerTimes.toMinutes(t[p]) > nowMin) {
                next = p;
                break;
            }
        }
        int nextMin;
        String nextName;
        String nextTime;
        if (next >= 0) {
            nextMin = PrayerTimes.toMinutes(t[next]);
            nextName = PrayerTimes.NAMES[next];
            nextTime = PrayerTimes.format(t[next]);
        } else {
            LocalDate tm = today.plusDays(1);
            double[] t2 = PrayerTimes.compute(tm.getYear(), tm.getMonthValue(), tm.getDayOfMonth(), c.lat, c.lon, c.tz);
            nextMin = PrayerTimes.toMinutes(t2[0]) + 1440;
            nextName = PrayerTimes.NAMES[0];
            nextTime = PrayerTimes.format(t2[0]);
        }
        int left = nextMin - nowMin;
        String leftText = left >= 60 ? (left / 60) + " soat " + (left % 60) + " daqiqa" : left + " daqiqa";

        city.setText("🕌  " + c.name);
        qibla.setText("🧭 Qibla " + PrayerTimes.qibla(c.lat, c.lon) + "°");
        nextPrayer.setText(nextName + "  " + nextTime + "  ·  " + leftText + " qoldi");

        if (prayerRow.getChildCount() == 0) buildPrayerRow();
        for (int i = 0; i < t.length; i++) {
            prayerTimes[i].setText(PrayerTimes.format(t[i]));
            prayerCells[i].setSelected(i == next);
        }
    }

    private void buildPrayerRow() {
        for (int i = 0; i < 6; i++) {
            LinearLayout cell = new LinearLayout(this);
            cell.setOrientation(LinearLayout.VERTICAL);
            cell.setGravity(Gravity.CENTER_HORIZONTAL);
            cell.setBackgroundResource(R.drawable.prayer_cell_bg);
            cell.setPadding(0, dp(6), 0, dp(6));

            TextView name = new TextView(this);
            name.setText(PrayerTimes.NAMES[i]);
            name.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);
            name.setTextColor(getColor(R.color.text_dim));
            name.setMaxLines(1);
            TextView time = new TextView(this);
            time.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
            time.setTextColor(getColor(R.color.text));
            time.setTypeface(time.getTypeface(), android.graphics.Typeface.BOLD);
            cell.addView(name);
            cell.addView(time);
            prayerRow.addView(cell, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
            prayerNames[i] = name;
            prayerTimes[i] = time;
            prayerCells[i] = cell;
        }
    }

    // ---------------- Sozlamalar ----------------

    private void showSettings() {
        String[] items = {
                "🕌  Namoz vaqti: shaharni tanlash",
                "🎮  O'yin rejimi uchun o'yinni tanlash",
                "⚡  Tez ochish (animatsiyasiz): " + (fastMode() ? "YOQILGAN" : "o'chirilgan"),
                "🚀  Telefonni tezlashtirish maslahatlari",
                "🖼  Fon rasmini o'zgartirish",
                "🏠  Asosiy launcher qilib tanlash",
                "⚙  Telefon sozlamalari",
                "🔄  Ilovalar ro'yxatini yangilash",
                "ℹ  Lite Launcher haqida",
        };
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("Lite Launcher")
                .setItems(items, (d, which) -> {
                    switch (which) {
                        case 0: chooseCity(); break;
                        case 1: pickGame(false); break;
                        case 2:
                            prefs.edit().putBoolean("fast", !fastMode()).apply();
                            Toast.makeText(this, fastMode() ? "Tez ochish yoqildi" : "Animatsiyalar yoqildi", Toast.LENGTH_SHORT).show();
                            break;
                        case 3: showSpeedTips(); break;
                        case 4: startSafe(Intent.createChooser(new Intent(Intent.ACTION_SET_WALLPAPER), "Fon rasmi"), null); break;
                        case 5: startSafe(new Intent(Settings.ACTION_HOME_SETTINGS), null); break;
                        case 6: startSafe(new Intent(Settings.ACTION_SETTINGS), null); break;
                        case 7: loadApps(); Toast.makeText(this, "Yangilandi", Toast.LENGTH_SHORT).show(); break;
                        default: showAbout(); break;
                    }
                })
                .show();
    }

    private void showAbout() {
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("Lite Launcher " + versionName())
                .setMessage("Yengil va tez bosh ekran.\n\n"
                        + "• Yuqoriga suring: barcha ilovalar\n"
                        + "• Pastga suring: bildirishnomalar\n"
                        + "• Ilovani bosib turing: bosh ekranga qo'shish, o'chirish\n"
                        + "• Bo'sh joyni bosib turing: sozlamalar\n"
                        + "• 🎮 tugmasini bosib turing: o'yinni almashtirish\n\n"
                        + "Namoz vaqtlari internetsiz hisoblanadi: Bomdod va Xufton 15°, Asr Hanafiy. "
                        + "Rasmiy taqvimdan 1–3 daqiqa farq qilishi mumkin.")
                .setPositiveButton("Yaxshi", null)
                .show();
    }

    private void chooseCity() {
        int current = prefs.getInt("city", 0);
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("Shaharni tanlang")
                .setSingleChoiceItems(City.names(), current, (d, which) -> {
                    prefs.edit().putInt("city", which).apply();
                    updatePrayers();
                    d.dismiss();
                })
                .show();
    }

    private void maybeAskDefault() {
        if (prefs.getBoolean("askedDefault", false) || isDefaultLauncher()) return;
        prefs.edit().putBoolean("askedDefault", true).apply();
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("Lite Launcher'ni yoqish")
                .setMessage("Uy tugmasini bosganda Lite Launcher ochilishi uchun uni asosiy ekran ilovasi qilib tanlang.")
                .setPositiveButton("Tanlash", (d, w) -> startSafe(new Intent(Settings.ACTION_HOME_SETTINGS), null))
                .setNegativeButton("Keyinroq", null)
                .show();
    }

    private boolean isDefaultLauncher() {
        Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        ResolveInfo ri = getPackageManager().resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY);
        return ri != null && ri.activityInfo != null && getPackageName().equals(ri.activityInfo.packageName);
    }

    // ---------------- O'yin rejimi va tozalash ----------------

    private AppInfo findApp(String pkg) {
        if (pkg == null) return null;
        for (AppInfo a : allApps) if (a.component.getPackageName().equals(pkg)) return a;
        return null;
    }

    private AppInfo currentGame() {
        AppInfo g = findApp(prefs.getString("game", null));
        if (g != null) return g;
        for (String p : PUBG_PACKAGES) {
            g = findApp(p);
            if (g != null) return g;
        }
        for (AppInfo a : allApps) if (Categories.GAMES.equals(a.category)) return a;
        return null;
    }

    private void updateGameButton() {
        AppInfo g = currentGame();
        gameBtn.setText(g == null ? "🎮  O'yin rejimi" : "🎮  " + g.label);
    }

    private void pickGame(boolean startAfter) {
        List<AppInfo> games = new ArrayList<>();
        for (AppInfo a : allApps) if (Categories.GAMES.equals(a.category)) games.add(a);
        for (AppInfo a : allApps) if (!games.contains(a)) games.add(a);
        if (games.isEmpty()) return;
        String[] labels = new String[games.size()];
        for (int i = 0; i < labels.length; i++) {
            AppInfo a = games.get(i);
            labels[i] = (Categories.GAMES.equals(a.category) ? "🎮  " : "      ") + a.label;
        }
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("Qaysi o'yin?")
                .setItems(labels, (d, which) -> {
                    prefs.edit().putString("game", games.get(which).component.getPackageName()).apply();
                    updateGameButton();
                    if (startAfter) startGameMode();
                })
                .show();
    }

    private void startGameMode() {
        AppInfo game = currentGame();
        if (game == null) {
            pickGame(true);
            return;
        }
        gameBtn.setText("⏳  Tayyorlanmoqda…");
        worker.execute(() -> {
            Booster.Report r = Booster.run(this, game.component.getPackageName());
            main.post(() -> {
                updateGameButton();
                showGameDialog(game, r);
            });
        });
    }

    private void showGameDialog(AppInfo game, Booster.Report r) {
        boolean dnd = dndAllowed();
        StringBuilder m = new StringBuilder();
        m.append("✅  Fon ilovalari yopildi");
        if (r.freedMem >= 10L * 1024 * 1024) m.append(": ").append(Booster.size(r.freedMem)).append(" bo'shadi");
        m.append("\n      Bo'sh RAM: ").append(Booster.size(r.availMem)).append(" / ").append(Booster.size(r.totalMem));
        m.append(r.powerSave ? "\n⚠️  Quvvat tejash YOQILGAN: o'yin sekinlashadi, o'chiring"
                : "\n✅  Quvvat tejash o'chiq");
        m.append(r.charging ? "\n⚠️  Zaryadlanmoqda: telefon qiziydi va qotishi mumkin"
                : "\n✅  Zaryadga ulanmagan");
        if (r.tempC > 0) {
            m.append(r.tempC >= 40 ? "\n⚠️  Harorat " : "\n✅  Harorat ").append(Math.round(r.tempC)).append("°C");
            if (r.tempC >= 40) m.append(": biroz soviting, qizigan telefon sekinlashadi");
        }
        if (r.freeStorage >= 0) {
            boolean low = r.freeStorage < 5L * 1024 * 1024 * 1024;
            m.append(low ? "\n⚠️  Xotirada " : "\n✅  Xotirada ").append(Booster.size(r.freeStorage)).append(" bo'sh");
            if (low) m.append(": kamida 5 GB bo'lsin");
        }
        m.append(dnd ? "\n✅  Qo'ng'iroq va xabarlar o'yin paytida bloklanadi"
                : "\n⚠️  Xabarlarni bloklash uchun ruxsat kerak");
        m.append("\n\nMaslahat: PUBG'da Grafika = Smooth, Kadr tezligi = High.");

        AlertDialog.Builder b = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("🎮  " + game.label)
                .setMessage(m.toString())
                .setPositiveButton("▶  O'ynash", (d, w) -> {
                    enableGameDnd();
                    launch(game, null);
                })
                .setNegativeButton("Bekor", null);
        if (!dnd) {
            b.setNeutralButton("Ruxsat berish", (d, w) ->
                    startSafe(new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS), null));
        } else if (r.powerSave) {
            b.setNeutralButton("Quvvat tejash", (d, w) ->
                    startSafe(new Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS), null));
        }
        b.show();
    }

    private boolean dndAllowed() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        return nm != null && nm.isNotificationPolicyAccessGranted();
    }

    private void enableGameDnd() {
        if (!dndAllowed()) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        try {
            prefs.edit().putInt("dndPrev", nm.getCurrentInterruptionFilter()).putBoolean("gameActive", true).apply();
            nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALARMS);
        } catch (Exception ignored) {
            prefs.edit().putBoolean("gameActive", false).apply();
        }
    }

    private void endGameMode() {
        if (!prefs.getBoolean("gameActive", false)) return;
        prefs.edit().putBoolean("gameActive", false).apply();
        if (!dndAllowed()) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        try {
            int prev = prefs.getInt("dndPrev", NotificationManager.INTERRUPTION_FILTER_ALL);
            if (prev == NotificationManager.INTERRUPTION_FILTER_UNKNOWN) prev = NotificationManager.INTERRUPTION_FILTER_ALL;
            nm.setInterruptionFilter(prev);
            Toast.makeText(this, "🎮 O'yin rejimi tugadi, xabarlar qayta yoqildi", Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) {
            // Ruxsat olib qo'yilgan bo'lishi mumkin.
        }
    }

    private void boost() {
        Toast.makeText(this, "⚡ Tozalanmoqda…", Toast.LENGTH_SHORT).show();
        worker.execute(() -> {
            Booster.Report r = Booster.run(this, null);
            main.post(() -> {
                String text = r.freedMem >= 10L * 1024 * 1024
                        ? "⚡ " + Booster.size(r.freedMem) + " bo'shadi. Bo'sh RAM: " + Booster.size(r.availMem)
                        : "⚡ Toza. Bo'sh RAM: " + Booster.size(r.availMem) + " / " + Booster.size(r.totalMem);
                Toast.makeText(this, text, Toast.LENGTH_LONG).show();
            });
        });
    }

    private void showSpeedTips() {
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("🚀 Tezlashtirish")
                .setMessage("1. Animatsiyalarni qisqartiring (eng sezilarli farq):\n"
                        + "Sozlamalar → Telefon haqida → Dastur ma'lumoti → \"Qurilma raqami\"ni 7 marta bosing. "
                        + "Keyin Dasturchi sozlamalarida 3 ta \"animatsiya miqyosi\"ni 0.5x qiling.\n\n"
                        + "2. Quvvat tejash rejimini o'chiring.\n\n"
                        + "3. Xotirada kamida 5 GB bo'sh joy qoldiring.\n\n"
                        + "4. Ishlatmaydigan ilovalarni o'chiring.\n\n"
                        + "5. Haftada bir marta telefonni qayta yoqing.")
                .setPositiveButton("Dasturchi sozlamalari", (d, w) -> {
                    Intent dev = new Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS);
                    if (Settings.Global.getInt(getContentResolver(), Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0) == 0) {
                        dev = new Intent(Settings.ACTION_DEVICE_INFO_SETTINGS);
                        Toast.makeText(this, "\"Qurilma raqami\"ni 7 marta bosing", Toast.LENGTH_LONG).show();
                    }
                    startSafe(dev, null);
                })
                .setNegativeButton("Yopish", null)
                .show();
    }

    // ---------------- Yordamchilar ----------------

    private boolean fastMode() {
        return prefs.getBoolean("fast", true);
    }

    private String versionName() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    /** Ikonkani bir marta tayyor rasmga aylantiramiz: ro'yxat silliq aylanadi. */
    private Drawable prerender(Drawable d, int px) {
        if (d == null) return null;
        try {
            Bitmap b = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(b);
            d.setBounds(0, 0, px, px);
            d.draw(c);
            return new BitmapDrawable(getResources(), b);
        } catch (Exception e) {
            return d;
        }
    }

    @SuppressWarnings({"WrongConstant", "JavaReflectionMemberAccess"})
    private void expandNotifications() {
        try {
            Object sb = getSystemService("statusbar");
            if (sb != null) sb.getClass().getMethod("expandNotificationsPanel").invoke(sb);
        } catch (Exception ignored) {
            // Ba'zi telefonlarda ruxsat berilmaydi.
        }
    }

    private void register(BroadcastReceiver r, IntentFilter f) {
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(r, f, Context.RECEIVER_EXPORTED);
        else registerReceiver(r, f);
    }

    private int dp(float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }
}
