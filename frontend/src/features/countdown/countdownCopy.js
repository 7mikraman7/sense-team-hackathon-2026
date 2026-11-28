/**
 * Переклади відліку.
 *
 * Власного стану мови тут немає: активна мова приходить з наявного
 * LanguageProvider (src/i18n) через useLanguage(), тому перемикання мови
 * та збереження вибору працюють так само, як для решти публічних сторінок.
 *
 * Чому окремий словник, а не плоский dictionaries.js: опис для скрінрідера
 * збирається з чисел, а слов'янські мови потребують трьох форм множини
 * (1 день / 2 дні / 5 днів). Плоский «ключ -> рядок» такого не виражає.
 */

export const DEFAULT_COUNTDOWN_LANGUAGE = 'en'

export const countdownCopy = {
  en: {
    beforeLabel: 'Conference starts in',
    liveTitle: 'Conference is live',
    liveMessage: 'The programme is running — check the agenda for rooms and times.',
    endedTitle: 'Conference has ended',
    endedMessage: 'Thank you for joining us. See you next time!',
    unavailable: 'Countdown unavailable',
    missingSchedule: 'The event schedule has not been published yet.',
    loading: 'Loading the schedule…',
    conjunction: 'and',
    unit: { days: 'Days', hours: 'Hours', minutes: 'Minutes', seconds: 'Seconds' },
    unitForms: {
      days: { one: 'day', many: 'days' },
      hours: { one: 'hour', many: 'hours' },
      minutes: { one: 'minute', many: 'minutes' },
      seconds: { one: 'second', many: 'seconds' },
    },
  },
  sk: {
    beforeLabel: 'Do štartu zostáva',
    liveTitle: 'Konferencia práve prebieha',
    liveMessage: 'Program práve prebieha — pozrite si program pre sály a časy.',
    endedTitle: 'Konferencia sa skončila',
    endedMessage: 'Ďakujeme, že ste boli s nami. Uvidíme sa nabudúce!',
    unavailable: 'Odpočítavanie nie je dostupné',
    missingSchedule: 'Program podujatia zatiaľ nie je zverejnený.',
    loading: 'Načítava sa program…',
    conjunction: 'a',
    unit: { days: 'Dni', hours: 'Hodiny', minutes: 'Minúty', seconds: 'Sekundy' },
    unitForms: {
      days: { one: 'deň', few: 'dni', many: 'dní' },
      hours: { one: 'hodina', few: 'hodiny', many: 'hodín' },
      minutes: { one: 'minúta', few: 'minúty', many: 'minút' },
      seconds: { one: 'sekunda', few: 'sekundy', many: 'sekúnd' },
    },
  },
  uk: {
    beforeLabel: 'До старту залишилося',
    liveTitle: 'Конференція триває',
    liveMessage: 'Програма триває — перегляньте розклад, щоб дізнатися зали й час.',
    endedTitle: 'Конференція завершилася',
    endedMessage: 'Дякуємо, що були з нами. До зустрічі наступного разу!',
    unavailable: 'Відлік недоступний',
    missingSchedule: 'Розклад події ще не опубліковано.',
    loading: 'Завантажуємо розклад…',
    conjunction: 'і',
    unit: { days: 'Дні', hours: 'Години', minutes: 'Хвилини', seconds: 'Секунди' },
    unitForms: {
      days: { one: 'день', few: 'дні', many: 'днів' },
      hours: { one: 'година', few: 'години', many: 'годин' },
      minutes: { one: 'хвилина', few: 'хвилини', many: 'хвилин' },
      seconds: { one: 'секунда', few: 'секунди', many: 'секунд' },
    },
  },
  ru: {
    beforeLabel: 'До старта осталось',
    liveTitle: 'Конференция идёт',
    liveMessage: 'Программа идёт — посмотрите расписание, чтобы узнать залы и время.',
    endedTitle: 'Конференция завершилась',
    endedMessage: 'Спасибо, что были с нами. До встречи в следующий раз!',
    unavailable: 'Обратный отсчёт недоступен',
    missingSchedule: 'Расписание мероприятия ещё не опубликовано.',
    loading: 'Загружаем расписание…',
    conjunction: 'и',
    unit: { days: 'Дни', hours: 'Часы', minutes: 'Минуты', seconds: 'Секунды' },
    unitForms: {
      days: { one: 'день', few: 'дня', many: 'дней' },
      hours: { one: 'час', few: 'часа', many: 'часов' },
      minutes: { one: 'минута', few: 'минуты', many: 'минут' },
      seconds: { one: 'секунда', few: 'секунды', many: 'секунд' },
    },
  },
  cs: {
    beforeLabel: 'Do startu zbývá',
    liveTitle: 'Konference právě probíhá',
    liveMessage: 'Program právě probíhá — podívejte se do programu na sály a časy.',
    endedTitle: 'Konference skončila',
    endedMessage: 'Děkujeme, že jste byli s námi. Uvidíme se příště!',
    unavailable: 'Odpočítávání není dostupné',
    missingSchedule: 'Program akce zatím nebyl zveřejněn.',
    loading: 'Načítá se program…',
    conjunction: 'a',
    unit: { days: 'Dny', hours: 'Hodiny', minutes: 'Minuty', seconds: 'Sekundy' },
    unitForms: {
      days: { one: 'den', few: 'dny', many: 'dní' },
      hours: { one: 'hodina', few: 'hodiny', many: 'hodin' },
      minutes: { one: 'minuta', few: 'minuty', many: 'minut' },
      seconds: { one: 'sekunda', few: 'sekundy', many: 'sekund' },
    },
  },
  de: {
    beforeLabel: 'Die Konferenz beginnt in',
    liveTitle: 'Die Konferenz läuft',
    liveMessage: 'Das Programm läuft — Räume und Zeiten finden Sie im Programm.',
    endedTitle: 'Die Konferenz ist beendet',
    endedMessage: 'Danke, dass Sie dabei waren. Bis zum nächsten Mal!',
    unavailable: 'Countdown nicht verfügbar',
    missingSchedule: 'Der Programmplan wurde noch nicht veröffentlicht.',
    loading: 'Programm wird geladen…',
    conjunction: 'und',
    unit: { days: 'Tage', hours: 'Stunden', minutes: 'Minuten', seconds: 'Sekunden' },
    unitForms: {
      days: { one: 'Tag', many: 'Tagen' },
      hours: { one: 'Stunde', many: 'Stunden' },
      minutes: { one: 'Minute', many: 'Minuten' },
      seconds: { one: 'Sekunde', many: 'Sekunden' },
    },
  },
  fr: {
    beforeLabel: 'La conférence commence dans',
    liveTitle: 'La conférence est en cours',
    liveMessage: 'Le programme est en cours — consultez le programme pour les salles et les horaires.',
    endedTitle: 'La conférence est terminée',
    endedMessage: 'Merci de votre présence. À la prochaine !',
    unavailable: 'Compte à rebours indisponible',
    missingSchedule: 'Le programme de l’événement n’a pas encore été publié.',
    loading: 'Chargement du programme…',
    conjunction: 'et',
    unit: { days: 'Jours', hours: 'Heures', minutes: 'Minutes', seconds: 'Secondes' },
    unitForms: {
      days: { one: 'jour', many: 'jours' },
      hours: { one: 'heure', many: 'heures' },
      minutes: { one: 'minute', many: 'minutes' },
      seconds: { one: 'seconde', many: 'secondes' },
    },
  },
  pl: {
    beforeLabel: 'Do startu pozostało',
    liveTitle: 'Konferencja trwa',
    liveMessage: 'Program trwa — sprawdź program, aby poznać sale i godziny.',
    endedTitle: 'Konferencja zakończyła się',
    endedMessage: 'Dziękujemy, że byliście z nami. Do zobaczenia następnym razem!',
    unavailable: 'Odliczanie niedostępne',
    missingSchedule: 'Program wydarzenia nie został jeszcze opublikowany.',
    loading: 'Wczytywanie programu…',
    conjunction: 'i',
    unit: { days: 'Dni', hours: 'Godziny', minutes: 'Minuty', seconds: 'Sekundy' },
    unitForms: {
      days: { one: 'dzień', few: 'dni', many: 'dni' },
      hours: { one: 'godzina', few: 'godziny', many: 'godzin' },
      minutes: { one: 'minuta', few: 'minuty', many: 'minut' },
      seconds: { one: 'sekunda', few: 'sekundy', many: 'sekund' },
    },
  },
}

/** Мова без власного словника показує англійський відлік, а не порожнечу. */
export function getCountdownCopy(language) {
  return countdownCopy[language] ?? countdownCopy[DEFAULT_COUNTDOWN_LANGUAGE]
}

/**
 * Форма множини для числа.
 *
 * Правила різняться між мовами, тому трьох груп достатньо:
 *
 * - `ru`, `uk`, `pl` — східнослов'янська схема: одна (1, 21), кілька (2–4,
 *   22–24), багато (решта), причому 11–14 завжди «багато»;
 * - `sk`, `cs` — лише 1 дає однину, 2–4 кілька, а складені числівники
 *   (21, 22, 24) вимагають родового множини: «24 minút», не «24 minúty»;
 * - `fr` — однина також для нуля («0 jour»), решта — множина;
 * - усі інші (en, de) — одна й багато.
 */
const EAST_SLAVIC = new Set(['ru', 'uk', 'pl'])
const FOUR_FORM = new Set(['sk', 'cs'])

export function pluralForm(language, count) {
  const value = Math.abs(count)

  if (FOUR_FORM.has(language)) {
    if (value === 1) return 'one'
    if (value >= 2 && value <= 4) return 'few'
    return 'many'
  }

  if (!EAST_SLAVIC.has(language)) {
    if (value === 1) return 'one'
    if (language === 'fr' && value === 0) return 'one'
    return 'many'
  }

  const mod10 = value % 10
  const mod100 = value % 100
  if (mod10 === 1 && mod100 !== 11) return 'one'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few'
  return 'many'
}