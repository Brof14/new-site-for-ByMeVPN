/* Где скачать приложения: общий список для экрана подключения и страницы открытия приложения.
   main — главная кнопка, more — остальные варианты. Incy из российского App Store убрали
   в октябре 2026 года, поэтому на iPhone он идёт как вариант для других стран. В ноябре 2026
   пропали Happ Plus (App Store, все страны) и Happ в Google Play: на Android главная — Happ.apk
   с GitHub разработчика, на iPhone и Mac — Happ из App Store других стран. */
window.ByMeStores = (() => {
  const HAPP_WORLD = ["Happ", "App Store, другие страны", "https://apps.apple.com/us/app/happ-proxy-utility/id6504287215"];
  const INCY_APPLE = ["Incy", "App Store, другие страны", "https://apps.apple.com/us/app/incy/id6756943388"];
  const INCY_PLAY = ["Incy", "Google Play", "https://play.google.com/store/apps/details?id=llc.itdev.incy"];
  const INCY_GITHUB = ["Incy", "GitHub", "https://github.com/INCY-DEV/incy-platforms/releases"];
  const APK = ["Happ", "Файл .apk с GitHub", "https://github.com/Happ-proxy/happ-android/releases/latest/download/Happ.apk"];
  const WINDOWS = ["Happ", "Windows 10 и 11", "https://github.com/Happ-proxy/happ-desktop/releases/latest/download/setup-Happ.x64.exe"];
  const DEB = ["Happ .deb", "Ubuntu, Debian", "https://github.com/Happ-proxy/happ-desktop/releases/latest/download/Happ.linux.x64.deb"];
  const RPM = ["Happ .rpm", "Fedora, openSUSE", "https://github.com/Happ-proxy/happ-desktop/releases/latest/download/Happ.linux.x64.rpm"];

  return {
    // Своё приложение для Android: вход через Telegram, подписку в него добавлять не нужно.
    // Постоянная ссылка на последнюю версию (app/tools/publish_release.sh)
    ownAndroid: "https://github.com/Brof14/ByMeVPN-app/releases/latest",
    // Для Windows — установщик; на ноутбуках с ARM (Snapdragon) — свой
    ownWindows: "https://github.com/Brof14/ByMeVPN-app-windows/releases/latest",
    ownWindowsArm: "https://github.com/Brof14/ByMeVPN-app-windows/releases/latest",
    forPlatform(platform) {
      const apple = { main: HAPP_WORLD, more: [INCY_APPLE] };
      return {
        ios: apple,
        mac: apple,
        android: { main: APK, more: [INCY_PLAY] },
        windows: { main: WINDOWS, more: [INCY_GITHUB] },
        linux: { main: DEB, more: [RPM, INCY_GITHUB] },
      }[platform];
    },
    incy: { ios: INCY_APPLE, mac: INCY_APPLE, android: INCY_PLAY, windows: INCY_GITHUB, linux: INCY_GITHUB },
  };
})();
