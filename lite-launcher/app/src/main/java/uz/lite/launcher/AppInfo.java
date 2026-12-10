package uz.lite.launcher;

import android.content.ComponentName;
import android.graphics.drawable.Drawable;

/** Bitta ishga tushiriladigan ilova. */
final class AppInfo {
    final String label;
    final ComponentName component;
    final String key;
    final String category;
    final Drawable icon;
    final String norm;
    final String skeleton;

    AppInfo(String label, ComponentName component, String category, Drawable icon) {
        this.label = label;
        this.component = component;
        this.key = component.flattenToShortString();
        this.category = category;
        this.icon = icon;
        this.norm = Search.normalize(label);
        this.skeleton = Search.skeleton(label);
    }
}
