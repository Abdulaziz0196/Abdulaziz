package uz.lite.launcher;

/** Namoz vaqti hisoblanadigan shahar. */
final class City {
    final String name;
    final double lat;
    final double lon;
    final double tz;

    private City(String name, double lat, double lon, double tz) {
        this.name = name;
        this.lat = lat;
        this.lon = lon;
        this.tz = tz;
    }

    static final City[] ALL = {
            new City("Toshkent", 41.2995, 69.2401, 5),
            new City("Andijon", 40.7821, 72.3442, 5),
            new City("Namangan", 40.9983, 71.6726, 5),
            new City("Farg'ona", 40.3864, 71.7864, 5),
            new City("Qo'qon", 40.5286, 70.9425, 5),
            new City("Guliston", 40.4897, 68.7842, 5),
            new City("Jizzax", 40.1158, 67.8422, 5),
            new City("Samarqand", 39.6542, 66.9597, 5),
            new City("Navoiy", 40.0844, 65.3792, 5),
            new City("Buxoro", 39.7747, 64.4286, 5),
            new City("Qarshi", 38.8606, 65.7891, 5),
            new City("Termiz", 37.2242, 67.2783, 5),
            new City("Urganch", 41.5500, 60.6333, 5),
            new City("Nukus", 42.4600, 59.6000, 5),
            new City("Moskva", 55.7558, 37.6173, 3),
            new City("Sankt-Peterburg", 59.9343, 30.3351, 3),
            new City("Qozon", 55.7963, 49.1088, 3),
            new City("Yekaterinburg", 56.8389, 60.6057, 5),
            new City("Novosibirsk", 55.0084, 82.9357, 7),
            new City("Istanbul", 41.0082, 28.9784, 3),
            new City("Seul", 37.5665, 126.9780, 9),
    };

    static String[] names() {
        String[] n = new String[ALL.length];
        for (int i = 0; i < ALL.length; i++) n[i] = ALL[i].name;
        return n;
    }
}
