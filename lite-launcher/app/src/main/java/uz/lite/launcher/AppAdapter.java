package uz.lite.launcher;

import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.ImageView;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;

/** Ilovalar to'ri uchun yengil adapter. */
final class AppAdapter extends BaseAdapter {
    private final LayoutInflater inflater;
    private final List<AppInfo> items = new ArrayList<>();

    AppAdapter(LayoutInflater inflater) {
        this.inflater = inflater;
    }

    void setItems(List<AppInfo> list) {
        items.clear();
        items.addAll(list);
        notifyDataSetChanged();
    }

    @Override
    public int getCount() {
        return items.size();
    }

    @Override
    public AppInfo getItem(int position) {
        return items.get(position);
    }

    @Override
    public long getItemId(int position) {
        return position;
    }

    @Override
    public View getView(int position, View convertView, ViewGroup parent) {
        View v = convertView;
        Holder h;
        if (v == null) {
            v = inflater.inflate(R.layout.item_app, parent, false);
            h = new Holder(v);
            v.setTag(h);
        } else {
            h = (Holder) v.getTag();
        }
        bind(h, items.get(position));
        return v;
    }

    static void bind(Holder h, AppInfo app) {
        h.icon.setImageDrawable(app.icon);
        h.label.setText(app.label);
        h.root.setContentDescription(app.label);
    }

    static final class Holder {
        final View root;
        final ImageView icon;
        final TextView label;

        Holder(View v) {
            root = v;
            icon = v.findViewById(R.id.icon);
            label = v.findViewById(R.id.label);
        }
    }
}
