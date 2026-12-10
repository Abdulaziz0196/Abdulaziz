package uz.lite.launcher;

import java.util.Locale;

/** Lotin va kirill yozuvida qidirish uchun matnni bir xil ko'rinishga keltiradi. */
final class Search {
    private Search() {}

    private static final String[][] CYR = {
            {"ё", "yo"}, {"ж", "j"}, {"ц", "ts"}, {"ч", "ch"}, {"ш", "sh"}, {"щ", "sh"},
            {"ю", "yu"}, {"я", "ya"}, {"ў", "o"}, {"ғ", "g"}, {"қ", "q"}, {"ҳ", "h"},
            {"а", "a"}, {"б", "b"}, {"в", "v"}, {"г", "g"}, {"д", "d"}, {"е", "e"},
            {"з", "z"}, {"и", "i"}, {"й", "y"}, {"к", "k"}, {"л", "l"}, {"м", "m"},
            {"н", "n"}, {"о", "o"}, {"п", "p"}, {"р", "r"}, {"с", "s"}, {"т", "t"},
            {"у", "u"}, {"ф", "f"}, {"х", "x"}, {"ъ", ""}, {"ы", "i"}, {"ь", ""}, {"э", "e"},
    };

    /** Kichik harf, kirill -> lotin, faqat harf va raqam qoladi. */
    static String normalize(String s) {
        String t = s.toLowerCase(Locale.ROOT);
        StringBuilder out = new StringBuilder(t.length() + 8);
        outer:
        for (int i = 0; i < t.length(); i++) {
            String ch = String.valueOf(t.charAt(i));
            for (String[] pair : CYR) {
                if (pair[0].equals(ch)) {
                    out.append(pair[1]);
                    continue outer;
                }
            }
            char c = t.charAt(i);
            if (Character.isLetterOrDigit(c)) out.append(c);
        }
        return out.toString();
    }

    /** Talaffuzga yaqin "skelet": youtube ~ ютуб, play ~ плей, whatsapp ~ ватсап. */
    static String skeleton(String s) {
        String t = normalize(s);
        t = t.replace("wh", "v").replace("w", "v").replace("ph", "f").replace("ck", "k")
                .replace("c", "k").replace("q", "k").replace("x", "ks").replace("you", "u")
                .replace("yu", "u").replace("ou", "u").replace("ay", "e").replace("ey", "e")
                .replace("ya", "a").replace("j", "z").replace("y", "i");
        StringBuilder out = new StringBuilder(t.length());
        char prev = 0;
        for (int i = 0; i < t.length(); i++) {
            char c = t.charAt(i);
            if (c != prev) out.append(c);
            prev = c;
        }
        return out.toString();
    }

    /** 0 = mos emas, kattaroq son = yaxshiroq moslik. */
    static int score(AppInfo app, String qNorm, String qSkel) {
        if (qNorm.isEmpty()) return 1;
        if (app.norm.startsWith(qNorm)) return 4;
        if (app.norm.contains(qNorm)) return 3;
        if (!qSkel.isEmpty() && app.skeleton.startsWith(qSkel)) return 2;
        if (!qSkel.isEmpty() && app.skeleton.contains(qSkel)) return 1;
        return 0;
    }
}
