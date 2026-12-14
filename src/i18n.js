const DICT = {
  uz: {
    'intro.tagline': 'Doʻkonni aylanib chiqing',
    'intro.desc': 'Garmin doʻkonining 3D koʻrinishi: aylanib yuring, soatlarni yaqindan koʻring, savatni toʻldiring. Demo.',
    'intro.loading': 'Vitrinalar terilmoqda',
    'intro.enter': 'Doʻkonga kirish',
    'intro.saved': 'Savatingizda saqlangan: {n} ta mahsulot.',
    'keys.walk': 'Yurish', 'keys.look': 'Qarash', 'keys.take': 'Olish', 'keys.cart': 'Savat', 'keys.search': 'Qidirish', 'keys.map': 'Xarita', 'keys.run': 'Tez yurish', 'keys.inspect': 'Batafsil', 'keys.settings': 'Sozlamalar', 'keys.stopnav': 'Yoʻl koʻrsatishni toʻxtatish',
    'hint.click': 'Sichqoncha bilan qarash uchun boʻsh joyni bosing.',
    'hover.take': 'Savatga', 'hover.inspect': 'Batafsil',
    'hover.counter': 'Kassa — toʻlovga oʻtish',
    'search.title': 'Nima qidiryapsiz?', 'search.ph': 'Model nomi, masalan fēnix',
    'search.all': 'Barchasi', 'search.sale': 'Chegirmadagilar', 'search.empty': 'Hech narsa topilmadi.',
    'btn.add': 'Savatga', 'btn.added': 'Savatda', 'btn.way': 'Yoʻlni koʻrsatish', 'btn.close': 'Yopish',
    'cart.title': 'Savat', 'cart.items': '{n} ta mahsulot', 'cart.empty': 'Savat boʻsh. Vitrinadagi soatga qarab E tugmasini bosing.',
    'cart.subtotal': 'Mahsulotlar', 'cart.saved': 'Siz tejadingiz', 'cart.total': 'Jami', 'cart.checkout': 'Kassaga oʻtish', 'cart.way': 'Kassagacha yoʻlni koʻrsatish', 'cart.where': 'Qayerda?', 'cart.remove': 'Olib tashlash',
    'co.title': 'Buyurtmani rasmiylashtirish', 'co.pickup': 'Doʻkondan olib ketish', 'co.delivery': 'Yetkazib berish', 'co.pay': 'Toʻlash (demo)', 'co.note': 'Bu demo: haqiqiy toʻlov olinmaydi.',
    'co.done': 'Rahmat!', 'co.order': 'Buyurtma raqami', 'co.continue': 'Xaridni davom ettirish',
    'set.title': 'Sozlamalar', 'set.lang': 'Til', 'set.look': 'Qarash va yurish', 'set.sens': 'Sichqoncha sezgirligi', 'set.invert': 'Yuqori va pastni almashtirish', 'set.bob': 'Yurganda kamera tebranishi',
    'set.gfx': 'Tasvir sifati', 'set.high': 'Yuqori', 'set.low': 'Tejamkor', 'set.sound': 'Tovush effektlari', 'set.keys': 'Boshqaruv', 'set.resume': 'Davom ettirish',
    'set.note': 'Garmin doʻkonining norasmiy 3D demo-nusxasi. Narxlar namoyish uchun.',
    'spec.display': 'Ekran', 'spec.battery': 'Batareya', 'spec.size': 'Oʻlcham',
    'toast.added': '{name} savatga qoʻshildi', 'toast.arrived': 'Yetib keldingiz', 'toast.nav': 'Poldagi strelkalarga ergashing',
    'map.title': 'Doʻkon xaritasi', 'map.you': 'Siz', 'map.checkout': 'Kassa', 'map.featured': 'Tavsiya etamiz', 'map.entrance': 'Kirish', 'map.marine': 'Exolotlar',
    'hi.enter': 'Assalomu alaykum! Garmin doʻkoniga xush kelibsiz!', 'hi.near': 'Salom! Yordam kerak boʻlsa, ayting.', 'hi.who': 'Sotuvchi',
    'sum': 'soʻm',
  },
  ru: {
    'intro.tagline': 'Прогуляйтесь по магазину',
    'intro.desc': '3D-копия магазина Garmin: гуляйте, рассматривайте часы вблизи, наполняйте корзину. Демо.',
    'intro.loading': 'Раскладываем витрины',
    'intro.enter': 'Войти в магазин',
    'intro.saved': 'В вашей корзине сохранено: {n} шт.',
    'keys.walk': 'Ходьба', 'keys.look': 'Обзор', 'keys.take': 'Взять', 'keys.cart': 'Корзина', 'keys.search': 'Поиск', 'keys.map': 'Карта', 'keys.run': 'Быстрее', 'keys.inspect': 'Подробнее', 'keys.settings': 'Настройки', 'keys.stopnav': 'Остановить навигацию',
    'hint.click': 'Нажмите на пустое место, чтобы смотреть мышью.',
    'hover.take': 'В корзину', 'hover.inspect': 'Подробнее',
    'hover.counter': 'Касса — перейти к оплате',
    'search.title': 'Что вы ищете?', 'search.ph': 'Модель, например fēnix',
    'search.all': 'Все', 'search.sale': 'Со скидкой', 'search.empty': 'Ничего не найдено.',
    'btn.add': 'В корзину', 'btn.added': 'В корзине', 'btn.way': 'Показать путь', 'btn.close': 'Закрыть',
    'cart.title': 'Корзина', 'cart.items': '{n} шт.', 'cart.empty': 'Корзина пуста. Посмотрите на часы на витрине и нажмите E.',
    'cart.subtotal': 'Товары', 'cart.saved': 'Ваша экономия', 'cart.total': 'Итого', 'cart.checkout': 'Перейти на кассу', 'cart.way': 'Показать путь до кассы', 'cart.where': 'Где?', 'cart.remove': 'Удалить',
    'co.title': 'Оформление заказа', 'co.pickup': 'Самовывоз из магазина', 'co.delivery': 'Доставка', 'co.pay': 'Оплатить (демо)', 'co.note': 'Это демо: реальная оплата не производится.',
    'co.done': 'Спасибо!', 'co.order': 'Номер заказа', 'co.continue': 'Продолжить покупки',
    'set.title': 'Настройки', 'set.lang': 'Язык', 'set.look': 'Обзор и движение', 'set.sens': 'Чувствительность мыши', 'set.invert': 'Инвертировать по вертикали', 'set.bob': 'Покачивание камеры при ходьбе',
    'set.gfx': 'Качество графики', 'set.high': 'Высокое', 'set.low': 'Экономное', 'set.sound': 'Звуковые эффекты', 'set.keys': 'Управление', 'set.resume': 'Продолжить',
    'set.note': 'Неофициальная 3D-демо магазина Garmin. Цены приведены для примера.',
    'spec.display': 'Экран', 'spec.battery': 'Батарея', 'spec.size': 'Размер',
    'toast.added': '{name} — в корзине', 'toast.arrived': 'Вы на месте', 'toast.nav': 'Следуйте за стрелками на полу',
    'map.title': 'Карта магазина', 'map.you': 'Вы', 'map.checkout': 'Касса', 'map.featured': 'Рекомендуем', 'map.entrance': 'Вход', 'map.marine': 'Эхолоты',
    'hi.enter': 'Здравствуйте! Добро пожаловать в Garmin!', 'hi.near': 'Привет! Если нужна помощь — я рядом.', 'hi.who': 'Продавец',
    'sum': 'сум',
  },
  en: {
    'intro.tagline': 'Walk around the store',
    'intro.desc': 'A 3D Garmin store: walk the floor, look at watches up close, fill your cart. Demo.',
    'intro.loading': 'Setting up the displays',
    'intro.enter': 'Enter the store',
    'intro.saved': 'Saved in your cart: {n} items.',
    'keys.walk': 'Walk', 'keys.look': 'Look', 'keys.take': 'Take', 'keys.cart': 'Cart', 'keys.search': 'Search', 'keys.map': 'Map', 'keys.run': 'Walk faster', 'keys.inspect': 'Details', 'keys.settings': 'Settings', 'keys.stopnav': 'Stop directions',
    'hint.click': 'Click an empty spot to look around with the mouse.',
    'hover.take': 'Add to cart', 'hover.inspect': 'Details',
    'hover.counter': 'Checkout — pay for your order',
    'search.title': 'What are you looking for?', 'search.ph': 'Model name, e.g. fēnix',
    'search.all': 'Everything', 'search.sale': 'On sale', 'search.empty': 'Nothing found.',
    'btn.add': 'Add to cart', 'btn.added': 'In cart', 'btn.way': 'Show the way', 'btn.close': 'Close',
    'cart.title': 'Cart', 'cart.items': '{n} items', 'cart.empty': 'Your cart is empty. Look at a watch on display and press E.',
    'cart.subtotal': 'Items', 'cart.saved': 'You save', 'cart.total': 'Total', 'cart.checkout': 'Go to checkout', 'cart.way': 'Show the way to checkout', 'cart.where': 'Where?', 'cart.remove': 'Remove',
    'co.title': 'Checkout', 'co.pickup': 'Pick up in store', 'co.delivery': 'Delivery', 'co.pay': 'Pay (demo)', 'co.note': 'This is a demo: no real payment is taken.',
    'co.done': 'Thank you!', 'co.order': 'Order number', 'co.continue': 'Keep shopping',
    'set.title': 'Settings', 'set.lang': 'Language', 'set.look': 'Looking and walking', 'set.sens': 'Mouse sensitivity', 'set.invert': 'Invert up and down', 'set.bob': 'Camera bob while walking',
    'set.gfx': 'Graphics quality', 'set.high': 'High', 'set.low': 'Battery saver', 'set.sound': 'Sound effects', 'set.keys': 'Controls', 'set.resume': 'Resume',
    'set.note': 'Unofficial 3D demo of a Garmin store. Prices are for illustration.',
    'spec.display': 'Display', 'spec.battery': 'Battery', 'spec.size': 'Size',
    'toast.added': '{name} added to cart', 'toast.arrived': 'You have arrived', 'toast.nav': 'Follow the arrows on the floor',
    'map.title': 'Store map', 'map.you': 'You', 'map.checkout': 'Checkout', 'map.featured': 'Featured', 'map.entrance': 'Entrance', 'map.marine': 'Marine',
    'hi.enter': 'Hi! Welcome to Garmin!', 'hi.near': 'Hi! I’m here if you need help.', 'hi.who': 'Store assistant',
    'sum': 'UZS',
  },
};

export const CAT_NAMES = {
  uz: { running: 'Yugurish', adventure: 'Sarguzasht', lifestyle: 'Kundalik', cycling: 'Velosport', outdoor: 'Turizm', golf: 'Golf', accessories: 'Aksessuarlar' },
  ru: { running: 'Бег', adventure: 'Приключения', lifestyle: 'Лайфстайл', cycling: 'Велоспорт', outdoor: 'Туризм', golf: 'Гольф', accessories: 'Аксессуары' },
  en: { running: 'Running', adventure: 'Adventure', lifestyle: 'Lifestyle', cycling: 'Cycling', outdoor: 'Outdoor', golf: 'Golf', accessories: 'Accessories' },
};

let lang = 'uz';
try { const s = localStorage.getItem('g3d.lang'); if (s && DICT[s]) lang = s; } catch {}
const listeners = new Set();

export const getLang = () => lang;
export function setLang(l) {
  if (!DICT[l] || l === lang) return;
  lang = l;
  try { localStorage.setItem('g3d.lang', l); } catch {}
  document.documentElement.lang = l;
  listeners.forEach((fn) => fn(l));
}
export const onLang = (fn) => listeners.add(fn);

export function t(key, vars) {
  let s = DICT[lang][key] ?? DICT.en[key] ?? key;
  if (vars) for (const k in vars) s = s.replace(`{${k}}`, vars[k]);
  return s;
}
export const catName = (id) => CAT_NAMES[lang][id] ?? id;
export const localTag = (p) => p.tag?.[lang] ?? p.tag?.en ?? '';

// "12 900 000" with thin spaces, like a price tag.
export const fmt = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const money = (n) => `${fmt(n)} ${t('sum')}`;
