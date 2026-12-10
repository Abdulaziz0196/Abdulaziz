package uz.lite.launcher;

import android.content.pm.ApplicationInfo;
import java.util.Locale;

/** Ilovalarni avtomatik papkalarga ajratadi. */
final class Categories {
    static final String ALL = "Hammasi";
    static final String SOCIAL = "Ijtimoiy";
    static final String GAMES = "O'yinlar";
    static final String MEDIA = "Media";
    static final String FINANCE = "Moliya";
    static final String USEFUL = "Foydali";
    static final String SYSTEM = "Tizim";
    static final String OTHER = "Boshqa";

    static final String[] ORDER = {ALL, SOCIAL, GAMES, MEDIA, FINANCE, USEFUL, SYSTEM, OTHER};

    private Categories() {}

    static String classify(ApplicationInfo ai, String packageName) {
        String p = packageName.toLowerCase(Locale.ROOT);
        int cat = ai != null ? ai.category : ApplicationInfo.CATEGORY_UNDEFINED;

        if (has(p, "telegram", "whatsapp", "instagram", "facebook", "tiktok", "musically",
                "zhiliaoapp", "trill", "snapchat", "twitter", "com.imo.", "viber", "vkontakte",
                "com.vk.", "discord", "messenger", "threads", "linkedin", "pinterest", "reddit",
                "wechat", "skype", "signal", "odnoklassniki")
                || cat == ApplicationInfo.CATEGORY_SOCIAL) {
            return SOCIAL;
        }
        if (cat == ApplicationInfo.CATEGORY_GAME || has(p, "game", "pubg", "tencent.ig", "freefire",
                "dts.", "supercell", "miniclip", "roblox", "mojang", "rovio", "gameloft", "com.ea.",
                "netease", "moonton", "activision", "playrix", "zeptolab", "outfit7", "voodoo")) {
            return GAMES;
        }
        if (has(p, "click", "payme", "uzum", "paynet", "humo", "uzcard", "bank", "kapital", "anor",
                "tbc", "oson", "apelsin", "alif", "sber", "tinkoff", "wallet", "paypal", "spay",
                "beeline", "ucell", "mobiuz", "uzmobile")) {
            return FINANCE;
        }
        if (cat == ApplicationInfo.CATEGORY_AUDIO || cat == ApplicationInfo.CATEGORY_VIDEO
                || cat == ApplicationInfo.CATEGORY_IMAGE || has(p, "youtube", "music", "spotify",
                "video", "player", "netflix", "gallery", "photos", "camera", "kinopoisk", "radio",
                "soundcloud", "shazam", "capcut", "lemon", "vlc", "mxtech", "inshot", "picsart")) {
            return MEDIA;
        }
        if (cat == ApplicationInfo.CATEGORY_PRODUCTIVITY || cat == ApplicationInfo.CATEGORY_MAPS
                || cat == ApplicationInfo.CATEGORY_NEWS || has(p, "docs", "office", "excel",
                "powerpoint", "android.gm", "mail", "drive", "calendar", "zoom", "teams", "notes",
                "keep", "calculator", "clock", "translate", "maps", "navi", "taxi", "uber", "files",
                "pdf", "scanner", "notion", "slack", "weather", "chrome", "browser", "opera",
                "firefox", "yandex")) {
            return USEFUL;
        }
        if (p.startsWith("com.android.") || p.startsWith("com.samsung.") || p.startsWith("com.sec.")
                || p.startsWith("com.google.android.")) {
            return SYSTEM;
        }
        return OTHER;
    }

    private static boolean has(String p, String... parts) {
        for (String s : parts) {
            if (p.contains(s)) return true;
        }
        return false;
    }
}
