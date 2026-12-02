# 💧 HydroPop

A minimalist, tactile daily hydration tracker built as a Progressive Web App (PWA) with a Liquid Glass UI, an evolving companion mascot, and optional cloud synchronization.

🚀 **[Open Live App](https://hydropopwatertracker.vercel.app)** *(Works on iOS, Android, and Desktop)*

---

## ✨ Features

| Today | History | Settings | Light Mode |
| :---: | :---: | :---: | :---: |
| ![Today](./Screenshot_20261202_232613_Chrome.jpg) | ![History](./Screenshot_20261202_232624_Chrome.jpg) | ![Settings](./Screenshot_20261202_232646_Chrome.jpg) | ![Light Mode](./Screenshot_20261202_232842_Chrome.jpg) |


* **One-Tap Intake Logging:** Log water intake quickly using customizable cup and bottle presets.
* **Daily Goal & Streak Tracking:** Set personalized daily hydration targets and track your consistency over time.
* **Evolving Companion Mascot:** Stay motivated with an interactive mascot that reacts to your daily progress.
* **Offline-First & Local Storage:** Works immediately without an account—all data is saved locally on your device with JSON export/import backup support.
* **Optional Cloud Sync:** Create a free account to sync your intake history, presets, and progress across multiple devices via Supabase.
* **Installable PWA:** Add directly to your home screen on iOS and Android for a native full-screen experience with offline support.

---

## 📱 Installation

### Web / iOS / Android (PWA)
1. Open the **[Live App](https://hydropopwatertracker.vercel.app)** in Safari (iOS) or Chrome (Android/Desktop).
2. Tap **Share → Add to Home Screen** (iOS) or **Install App** (Android/Chrome).

### Android APK
Check the **[Releases](https://github.com/CONTxE/HydroPop/releases)** page to download the standalone `.apk` package if available.

---

## 🛠️ Tech Stack

* **Frontend:** HTML5, CSS3 (Liquid Glass UI), Vanilla JavaScript
* **PWA:** Service Worker & Web App Manifest for offline caching
* **Backend & Auth:** [Supabase](https://supabase.com/) (PostgreSQL + Row-Level Security)
* **Hosting:** [Vercel](https://vercel.com/)

---

## 🔒 Privacy

HydroPop works entirely locally by default. If you choose to enable cloud sync, your hydration logs are stored securely in your personal account with strict Row-Level Security policies, and you can export or permanently delete your account and data at any time from the app settings.

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).
