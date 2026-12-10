export type OsKey = 'ios' | 'android' | 'windows' | 'mac' | 'linux' | 'tv';

export interface StepItem {
  title: string;
  text: string;
}

export interface StoreLink {
  name: string;
  note: string;
  href: string;
  external?: boolean;
  isWinApp?: boolean;
}

export const OS_TABS: { id: OsKey; label: string }[] = [
  { id: 'ios', label: 'iPhone' },
  { id: 'android', label: 'Android' },
  { id: 'windows', label: 'Windows' },
  { id: 'mac', label: 'Mac' },
  { id: 'linux', label: 'Linux' },
  { id: 'tv', label: 'ТВ' },
];

const OPEN_BOT: StepItem = {
  title: 'Откройте бота',
  text: 'Нажмите «Попробовать бесплатно»\u00a0— пробный период включится сразу.',
};

const OPEN_BOT_HERE: StepItem = {
  title: 'Откройте бота',
  text: 'В\u00a0Telegram на\u00a0этом компьютере. Нажмите «Попробовать бесплатно»\u00a0— пробный период включится сразу.',
};

const ADD_DEVICE =
  'Нажмите в\u00a0боте «Подключить устройство»\u00a0— подписка сама добавится в\u00a0приложение.';

export const STEPS_BY_OS: Record<OsKey, [StepItem, StepItem, StepItem]> = {
  ios: [
    OPEN_BOT,
    { title: 'Установите Happ или\u00a0Incy', text: 'Бесплатно, из\u00a0App Store. Ссылки\u00a0— ниже.' },
    { title: 'Подключите iPhone', text: ADD_DEVICE },
  ],
  android: [
    OPEN_BOT,
    {
      title: 'Установите Happ или\u00a0Incy',
      text: 'Из\u00a0Google Play, а\u00a0если магазина нет\u00a0— файлом. Ссылки\u00a0— ниже.',
    },
    { title: 'Подключите телефон', text: ADD_DEVICE },
  ],
  windows: [
    {
      title: 'Скачайте ByMeVPN',
      text: 'Наше приложение для\u00a0Windows 10 и\u00a011. Кнопка\u00a0— ниже.',
    },
    {
      title: 'Войдите через Telegram',
      text: 'В\u00a0приложении нажмите «Войти через Telegram» и\u00a0подтвердите вход в\u00a0боте.',
    },
    {
      title: 'Нажмите «Подключить»',
      text: 'Подписки ещё нет\u00a0— в\u00a0приложении есть «Попробовать бесплатно».',
    },
  ],
  mac: [
    OPEN_BOT_HERE,
    { title: 'Установите Happ или\u00a0Incy', text: 'Бесплатно, из\u00a0App Store. Ссылки\u00a0— ниже.' },
    { title: 'Подключите Mac', text: ADD_DEVICE },
  ],
  linux: [
    OPEN_BOT_HERE,
    { title: 'Установите Happ', text: 'Пакет для\u00a0вашей системы\u00a0— ниже. Incy есть на\u00a0GitHub.' },
    { title: 'Подключите компьютер', text: ADD_DEVICE },
  ],
  tv: [
    {
      title: 'Откройте бота на\u00a0телефоне',
      text: 'Нажмите «Попробовать бесплатно»\u00a0— пробный период включится сразу.',
    },
    {
      title: 'Установите Happ на\u00a0телевизор',
      text: 'Из\u00a0Google Play или\u00a0App Store на\u00a0самом телевизоре. Подойдёт и\u00a0Incy.',
    },
    {
      title: 'Введите код с\u00a0экрана',
      text: 'Happ на\u00a0телевизоре покажет код. В\u00a0боте откройте «Подключить», затем «Подключить телевизор» и\u00a0введите его.',
    },
  ],
};

export const PANELS_BY_OS: Record<OsKey, StoreLink[]> = {
  ios: [
    {
      name: 'Happ',
      note: 'App Store, другие страны',
      href: 'https://apps.apple.com/us/app/happ-proxy-utility/id6504287215',
      external: true,
    },
    {
      name: 'Incy',
      note: 'App Store, другие страны',
      href: 'https://apps.apple.com/us/app/incy/id6756943388',
      external: true,
    },
  ],
  android: [
    {
      name: 'ByMeVPN',
      note: 'Наше приложение, вход через\u00a0Telegram',
      href: 'https://github.com/Brof14/ByMeVPN-app/releases/latest',
    },
    {
      name: 'Happ',
      note: 'Файл .apk с\u00a0GitHub',
      href: 'https://github.com/Happ-proxy/happ-android/releases/latest/download/Happ.apk',
    },
    {
      name: 'Incy',
      note: 'Google Play',
      href: 'https://play.google.com/store/apps/details?id=llc.itdev.incy',
      external: true,
    },
  ],
  windows: [
    {
      name: 'ByMeVPN',
      note: 'Наше приложение, Windows 10 и\u00a011',
      href: 'https://github.com/Brof14/ByMeVPN-app-windows/releases/latest',
      isWinApp: true,
    },
    {
      name: 'Happ',
      note: 'Windows 10 и\u00a011',
      href: 'https://github.com/Happ-proxy/happ-desktop/releases/latest/download/setup-Happ.x64.exe',
    },
    {
      name: 'Incy',
      note: 'GitHub',
      href: 'https://github.com/INCY-DEV/incy-platforms/releases',
      external: true,
    },
  ],
  mac: [
    {
      name: 'Happ',
      note: 'App Store, другие страны',
      href: 'https://apps.apple.com/us/app/happ-proxy-utility/id6504287215',
      external: true,
    },
    {
      name: 'Incy',
      note: 'App Store, другие страны',
      href: 'https://apps.apple.com/us/app/incy/id6756943388',
      external: true,
    },
  ],
  linux: [
    {
      name: '.deb',
      note: 'Ubuntu, Debian',
      href: 'https://github.com/Happ-proxy/happ-desktop/releases/latest/download/Happ.linux.x64.deb',
    },
    {
      name: '.rpm',
      note: 'Fedora, openSUSE',
      href: 'https://github.com/Happ-proxy/happ-desktop/releases/latest/download/Happ.linux.x64.rpm',
    },
    {
      name: '.pkg.tar.zst',
      note: 'Arch',
      href: 'https://github.com/Happ-proxy/happ-desktop/releases/latest/download/Happ.linux.x64.pkg.tar.zst',
    },
    {
      name: 'Incy',
      note: 'GitHub',
      href: 'https://github.com/INCY-DEV/incy-platforms/releases',
      external: true,
    },
  ],
  tv: [
    {
      name: 'Happ для Android TV',
      note: 'Файл .apk с\u00a0GitHub',
      href: 'https://github.com/Happ-proxy/happ-android/releases/latest/download/Happ.apk',
    },
    {
      name: 'Happ для Apple TV',
      note: 'App Store',
      href: 'https://apps.apple.com/us/app/happ-proxy-utility-for-tv/id6748297274',
      external: true,
    },
    {
      name: 'Incy для Android TV',
      note: 'Google Play',
      href: 'https://play.google.com/store/apps/details?id=llc.itdev.incy',
      external: true,
    },
    {
      name: 'Incy для Apple TV',
      note: 'App Store',
      href: 'https://apps.apple.com/us/app/incy/id6756943388',
      external: true,
    },
    {
      name: 'Инструкция',
      note: 'Как добавить подписку на\u00a0ТВ',
      href: 'https://www.happ.su/main/ru/faq/android-tv',
      external: true,
    },
  ],
};

export type TierColor = 'green' | 'silver' | 'gold';

export interface TariffItem {
  id: string;
  shortLabel: string;
  title: string;
  perDay: string;
  price: string;
  totalSuffix: string;
  term: TierColor;
  best?: boolean;
  delayClass?: string;
}

export const TARIFFS: TariffItem[] = [
  {
    id: 'month',
    shortLabel: '1\u00a0мес',
    title: '1\u00a0месяц',
    perDay: '4,3\u00a0₽',
    price: '129\u00a0₽',
    totalSuffix: ' за\u00a0месяц',
    term: 'green',
  },
  {
    id: 'm3',
    shortLabel: '3\u00a0мес',
    title: '3\u00a0месяца',
    perDay: '3,9\u00a0₽',
    price: '349\u00a0₽',
    totalSuffix: ' за\u00a03\u00a0месяца, выгода 9%',
    term: 'green',
    delayClass: 'd1',
  },
  {
    id: 'm6',
    shortLabel: '6\u00a0мес',
    title: '6\u00a0месяцев',
    perDay: '3,6\u00a0₽',
    price: '649\u00a0₽',
    totalSuffix: ' за\u00a06\u00a0месяцев, выгода 16%',
    term: 'silver',
    delayClass: 'd2',
  },
  {
    id: 'm12',
    shortLabel: '12\u00a0мес',
    title: '12\u00a0месяцев',
    perDay: '3,2\u00a0₽',
    price: '1169\u00a0₽',
    totalSuffix: ' за\u00a012\u00a0месяцев, выгода 24%',
    term: 'gold',
    best: true,
    delayClass: 'd2',
  },
];

export const TIER_NAMES: Record<TierColor, string> = {
  green: '',
  silver: 'Серебряная',
  gold: 'Золотая',
};

export interface GiftCardItem {
  variant: 'friend' | 'thanks' | 'largo' | 'birthday';
  frog: string;
  width: number;
  height: number;
  label: string;
  term: string;
  wish: string;
}

export const GIFT_CARDS: GiftCardItem[] = [
  {
    variant: 'friend',
    frog: '/img/frog-pipe.webp',
    width: 860,
    height: 624,
    label: 'Просто так',
    term: '1\u00a0месяц',
    wish: 'Просто так. Пусть всё открывается с первого раза',
  },
  {
    variant: 'thanks',
    frog: '/img/frog-wave.webp',
    width: 674,
    height: 861,
    label: 'Спасибо',
    term: '3\u00a0месяца',
    wish: 'Спасибо, что ты рядом!',
  },
  {
    variant: 'largo',
    frog: '/img/frog-play-still.webp',
    width: 305,
    height: 334,
    label: 'Подарочная карта',
    term: '6\u00a0месяцев',
    wish: 'Хорошего интернета и спокойных вечеров',
  },
  {
    variant: 'birthday',
    frog: '/img/frog-jump.webp',
    width: 811,
    height: 860,
    label: 'С\u00a0днём рождения',
    term: '12\u00a0месяцев',
    wish: 'С днём рождения! Пусть всё работает и никогда не подводит',
  },
];

export interface FaqItem {
  q: string;
  a: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    q: 'Как подключиться?',
    a: 'Откройте бота и\u00a0нажмите «Подключить устройство». Откроется инструкция для\u00a0вашего устройства: скачайте Happ или Incy и\u00a0добавьте подписку.',
  },
  {
    q: 'Есть пробный период?',
    a: 'Да, три дня бесплатно: все страны\u00a0— 10\u00a0ГБ, строка для мобильного интернета\u00a0— до\u00a03\u00a0ГБ из\u00a0них. Включается в\u00a0боте одной кнопкой, без\u00a0оплаты.',
  },
  {
    q: 'Что такое Happ и\u00a0Incy?',
    a: 'Бесплатные приложения, через которые работает подписка. Подойдёт любое из\u00a0двух. Они есть для\u00a0iPhone, Android, Windows, Mac, Linux и\u00a0телевизоров. В\u00a0российском App Store сейчас только Happ.',
  },
  {
    q: 'Что будет после пробного периода?',
    a: 'Ничего не\u00a0спишется: подписка просто остановится. Продлить её можно в\u00a0боте, когда захотите, а\u00a0устройства и\u00a0настройки сохранятся.',
  },
  {
    q: 'Спишут ли деньги сами?',
    a: 'Нет. Подписка не\u00a0продлевается сама: каждое продление вы оплачиваете сами. Бот напомнит за\u00a03\u00a0дня и\u00a0за\u00a0день до\u00a0конца срока.',
  },
  {
    q: 'Работает на\u00a0телевизоре?',
    a: 'Да, на\u00a0Android TV и\u00a0Apple TV. Установите Happ на\u00a0телевизор: он покажет код. Введите его в\u00a0приложении ByMeVPN в\u00a0Telegram, и\u00a0подписка появится на\u00a0экране.',
  },
  {
    q: 'Нужна регистрация?',
    a: 'Нет. Аккаунт\u00a0— ваш Telegram: без\u00a0почты, телефона и\u00a0паролей.',
  },
  {
    q: 'Сколько устройств можно подключить?',
    a: 'До\u00a0трёх в\u00a0одной подписке. Нужно больше\u00a0— докупите место в\u00a0боте, в\u00a0разделе «Мои устройства».',
  },
  {
    q: 'Сколько стоит?',
    a: 'От\u00a0129\u00a0₽ за\u00a0месяц. За\u00a012\u00a0месяцев\u00a0— 1169\u00a0₽, это 97\u00a0₽ в\u00a0месяц.',
  },
  {
    q: 'Как оплатить?',
    a: 'По\u00a0СБП или криптовалютой. Платёжные данные к\u00a0нам не\u00a0попадают.',
  },
  {
    q: 'Вы храните историю посещений?',
    a: 'Нет. Мы не\u00a0записываем, какие сайты вы открываете, и\u00a0не\u00a0храним историю подключений.',
  },
  {
    q: 'Не\u00a0подключается',
    a: 'Проверьте, что подписка активна, и\u00a0обновите её в\u00a0приложении: потяните список серверов вниз. Попробуйте другой сервер. Не\u00a0помогло\u00a0— напишите в\u00a0поддержку: @ByMeVPNSupportBot.',
  },
  {
    q: 'Ссылку подписки увидел кто-то другой',
    a: 'В\u00a0боте откройте «Мои устройства» и\u00a0нажмите «Сбросить ссылку»\u00a0— старая перестанет работать. Затем заново добавьте подписку на\u00a0своих устройствах.',
  },
  {
    q: 'Как вернуть деньги?',
    a: 'Напишите в\u00a0поддержку @ByMeVPNSupportBot: укажите дату оплаты и\u00a0причину.',
  },
];
