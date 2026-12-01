# GitHub

Hamma ish `claude/hunter-hosting-platform-1bae1q` branchida lokal commit qilingan. **Remote'ga hech narsa yuborilmagan** (sizning ruxsatingizsiz push qilmayman).

```bash
git status
git log --oneline -5
git push -u origin claude/hunter-hosting-platform-1bae1q     # push (ruxsat bergach)
```
Keyin GitHub'da Pull Request oching → ko'rib chiqing → `main` ga merge qiling.

Tekshiring: `git ls-files | grep -E "config/config.php|installed.lock|\.env"` — hech narsa chiqmasligi kerak (maxfiy fayllar `.gitignore` da).
CI: `.github/workflows/hunter-hosting-ci.yml` har pushda PHP lint + testlarni MySQL bilan ishga tushiradi.
