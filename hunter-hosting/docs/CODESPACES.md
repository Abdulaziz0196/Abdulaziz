# GitHub Codespaces orqali ishga tushirish (hostingsiz)

GitHub Pages PHP/MySQL ni ishlata olmaydi, lekin **Codespaces** (GitHub'ning bulutdagi kompyuteri) ishlatadi.

1. GitHub'da repozitoriyani oching → yashil **Code** tugmasi → **Codespaces** → **Create codespace on main**.
2. 2–4 daqiqa kuting (MariaDB o'rnatiladi, sayt o'zi o'rnatiladi, demo tariflar bilan).
3. Terminalda admin login/paroli chiqadi (`~/hunter-admin.txt` da ham). **Ports** tabida `8080` ni oching — sayt shu yerda.
4. Admin: `/login` → `admin@hunter.test`.

**Cheklovlar:** bu faqat ko'rish/sinov uchun. Codespace to'xtaganda (30 daqiqa harakatsizlik) sayt ham to'xtaydi (qayta ochsangiz o'zi yonadi);
havola faqat sizga ochiq (Private); GitHub bepul kvotasi oyiga ~120 yadro-soat. Haqiqiy mijozlarga sotish uchun doimiy hosting kerak
([INSTALL_SYSDC.md](INSTALL_SYSDC.md) yoki istalgan PHP hosting/VPS).
