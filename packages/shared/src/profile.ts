import { z } from "zod";
import { levelEffectSchema } from "./level-effects.js";
import { usernameSchema } from "./auth.js";
import { earnedAchievementSchema, isEarlyAdopter } from "./achievements.js";
import { animeSummarySchema } from "./anime.js";
import { libraryStatusSchema } from "./enums.js";

/** Max earned achievements a user can pin to their name at once. */
export const MAX_SHOWCASE_ACHIEVEMENTS = 3;


/**
 * Cosmetics are earned, never bought and never typed in.
 *
 * Both lists below name an achievement that unlocks the entry. `null` means
 * everyone has it from the start — there is always one of those in each
 * list, so a fresh account has something to pick rather than an empty grid.
 * The server re-checks the requirement on every save, so a key sent by hand
 * is worth no more than one clicked in the UI.
 */
export interface Cosmetic {
  id: string;
  /** Achievement id from ACHIEVEMENTS, or null for "everyone has this". */
  requires: string | null;
  /** Reached at this profile level (see levels.ts). */
  level?: number;
  /** For those who support the site (PRO / a donation). */
  pro?: boolean;
  /** A permanent top-999 weekly watch award is required. */
  weeklyWatch?: boolean;
  /** Earn this exact historical podium place to wear the title. */
  monthlyWatchTitlePlace?: 1 | 2 | 3;
  weeklyWatchTitlePlace?: 1 | 2 | 3;
  monthlyWatch?: boolean;
  watchAnime?: { animeId: number; requiredSeconds: number; episodeSeconds: number; episodesTotal: number; requiredEpisodes: number; scope?: string };
}

/** What an account has, for deciding what it may wear. */
export interface CosmeticContext {
  earnedIds: readonly string[];
  level: number;
  pro: boolean;
  /** Account creation time, for the existing early-adopter entitlement. */
  memberSince?: string;
  weeklyWatchPlace?: number | null;
  monthlyWatchPlaces?: readonly number[];
  weeklyWatchPlaces?: readonly number[];
  monthlyWatchPlace?: number | null;
  animeQualifiedEpisodes?: Readonly<Record<number, number>>;
}

/** The public gallery; the remaining frames stay valid for existing selections. */
export const SHADOW_AVATAR_FRAMES = [
  { id: "winter-nova", name: "Полярная звезда", description: "Северное сияние и серебряные лучи.", requires: null, requirementLabel: "Новогодний подарок" },
  { id: "winter-holly", name: "Ягодный венок", description: "Остролист и рубиновые ягоды.", requires: null, requirementLabel: "Новогодний подарок" },
  { id: "winter-temple", name: "Первый рассвет", description: "Алые ворота над заснеженной горой.", requires: null, requirementLabel: "Новогодний подарок" },
  { id: "winter-bauble", name: "Звёздный шар", description: "Лиловое стекло и золотая подвеска.", requires: null, requirementLabel: "Новогодний подарок" },
  { id: "winter-sleigh", name: "Олень в метели", description: "Ледяные рога и искры первого снега.", requires: null, requirementLabel: "Новогодний подарок" },
  { id: "shadow-bastion", name: "Атака титанов · Бастион", description: "Парные крылья над зубцами стены.", requires: null, requirementLabel: "Доступно всем" },
  { id: "shadow-infinity", name: "Годжо Сатору · Бесконечность", description: "Две орбиты холодной энергии.", requires: null, requirementLabel: "Доступно всем" },
  { id: "shadow-domain", name: "Магическая битва · Печать", description: "Пульсирующий фиолетовый талисман.", requires: null, requirementLabel: "Доступно всем" },
  { id: "shadow-katana", name: "Клинок · Огненный танец", description: "Всполохи пламени на гарде меча.", requires: null, requirementLabel: "Доступно всем" },
  { id: "shadow-raven", name: "Токийский гуль · Алый глаз", description: "Багровая радужка среди чёрных перьев.", requires: null, requirementLabel: "Доступно всем" },
  {
    id: "winter-kitsune",
    name: "Снежный кицунэ",
    description: "Лисья маска, алые ворота и первый снег.",
    requires: null,
    requirementLabel: "Новогодний подарок всем участникам",
  },
  {
    id: "winter-okami",
    name: "Волк севера",
    description: "Серебряный волк и ледяной клинок.",
    requires: null,
    requirementLabel: "Новогодний подарок всем участникам",
  },
  {
    id: "winter-ribbon",
    name: "Звёздный бант",
    description: "Крылья и розовая лента с кристаллами.",
    requires: null,
    requirementLabel: "Новогодний подарок всем участникам",
  },
  {
    id: "winter-shinobi",
    name: "Полярный синоби",
    description: "Снежный вихрь вокруг фиолетового сюрикена.",
    requires: null,
    requirementLabel: "Новогодний подарок всем участникам",
  },
  {
    id: "winter-daruma",
    name: "Новогоднее желание",
    description: "Дарума в ветвях заснеженного бамбука.",
    requires: null,
    requirementLabel: "Новогодний подарок всем участникам",
  },
  {
    id: "winter-bells",
    name: "Алые колокольчики",
    description: "Золотой звон и цветущая камелия.",
    requires: null,
    requirementLabel: "Новогодний подарок всем участникам",
  },
  {
    id: "winter-frost",
    name: "Ледяная корона",
    description: "Грани сапфиров в серебряном инее.",
    requires: null,
    requirementLabel: "Новогодний подарок всем участникам",
  },
  {
    id: "winter-pine",
    name: "Зимняя хвоя",
    description: "Тёплые огни на пушистых ветвях ели.",
    requires: null,
    requirementLabel: "Новогодний подарок всем участникам",
  },
  {
    id: "winter-moon",
    name: "Полночное сияние",
    description: "Золотой полумесяц над аметистами.",
    requires: null,
    requirementLabel: "Новогодний подарок всем участникам",
  },
  {
    id: "winter-chime",
    name: "Двенадцать ударов",
    description: "Золотые куранты за мгновение до полуночи.",
    requires: null,
    requirementLabel: "Новогодний подарок всем участникам",
  },
  {
    id: "shadow-flare",
    name: "Алый феникс",
    description: "Огненные крылья и рубиновая подвеска.",
    requires: null,
    requirementLabel: "Подарок всем участникам",
  },
  {
    id: "shadow-winter",
    name: "Ледяная луна",
    description: "Лунный серп и осколки льда.",
    requires: null,
    requirementLabel: "Подарок всем участникам",
  },
  {
    id: "shadow-dragons",
    name: "Два дракона",
    description: "Аметистовая молния и серебряные драконы.",
    requires: null,
    requirementLabel: "Подарок всем участникам",
  },
  {
    id: "shadow-grove",
    name: "Зелёная роща",
    description: "Золотые ветви и изумрудные листья.",
    requires: null,
    requirementLabel: "Подарок всем участникам",
  },
  {
    id: "shadow-dawn",
    name: "Рассвет",
    description: "Солнечный венец с золотыми лучами.",
    requires: null,
    requirementLabel: "Подарок всем участникам",
  },
  {
    id: "shadow-standard",
    name: "AnimeShadow",
    description: "Фирменная рамка AnimeShadow.",
    requirementLabel: "Доступна всем",
    requires: null,
  },
  {
    id: "shadow-pro",
    name: "AnimeShadow PRO",
    description: "Рамка для пользователей с активным PRO, включая пробный период.",
    requirementLabel: "Активная подписка PRO",
    requires: null,
    pro: true,
  },
  {
    id: "shadow-founder",
    name: "Ранний пользователь",
    description: "Для тех, кто присоединился к AnimeShadow до 1 марта 2027 года.",
    requirementLabel: "Достижение «Ранний пользователь»",
    requires: "early-adopter",
  },
  {
    id: "shadow-shinobi",
    name: "Алый синоби",
    description: "Сюрикены в вихре осенних листьев.",
    requires: null,
    requirementLabel: "Подарок всем участникам",
  },
  {
    id: "shadow-tide",
    name: "Клинок прилива",
    description: "Катана в гребне морской волны.",
    requires: null,
    requirementLabel: "Подарок всем участникам",
  },
  {
    id: "shadow-wish",
    name: "Лунное желание",
    description: "Крылья, сакура и золотой месяц.",
    requires: null,
    requirementLabel: "Подарок всем участникам",
  },
  {
    id: "shadow-curse",
    name: "Грозовая печать",
    description: "Талисманы среди фиолетовых молний.",
    requires: null,
    requirementLabel: "Подарок всем участникам",
  },
  {
    id: "shadow-helm",
    name: "За горизонтом",
    description: "Золотой компас и алый парус.",
    requires: null,
    requirementLabel: "Подарок всем участникам",
  },
  {
    id: "shadow-one-piece",
    watchAnime: { animeId: 21, requiredSeconds: 17280, episodeSeconds: 1440, episodesTotal: 24, requiredEpisodes: 24, scope: "Стартовый блок из 24 серий: у онгоинга нет окончательной длительности" },
    name: "Ван-Пис",
    description: "Приключения под знаком пиратского флага.",
    requirementLabel: "Подтверждённое время просмотра тайтла",
    requires: null,
  },
  {
    id: "shadow-jujutsu",
    watchAnime: { animeId: 40748, requiredSeconds: 16560, episodeSeconds: 1380, episodesTotal: 24, requiredEpisodes: 24 },
    name: "Магическая битва",
    description: "Рамка с энергией мира магов и проклятий.",
    requirementLabel: "Подтверждённое время просмотра тайтла",
    requires: null,
  },
  {
    id: "shadow-tokyo-ghoul",
    watchAnime: { animeId: 22319, requiredSeconds: 8640, episodeSeconds: 1440, episodesTotal: 12, requiredEpisodes: 12 },
    name: "Токийский гуль",
    description: "Тёмная эстетика ночного Токио.",
    requirementLabel: "Подтверждённое время просмотра тайтла",
    requires: null,
  },
  {
    id: "shadow-black-clover",
    watchAnime: { animeId: 34572, requiredSeconds: 16560, episodeSeconds: 1380, episodesTotal: 170, requiredEpisodes: 24 },
    name: "Чёрный клевер",
    description: "Магия гримуаров и сила непоколебимой воли.",
    requirementLabel: "Подтверждённое время просмотра тайтла",
    requires: null,
  },
  {
    id: "shadow-frieren",
    watchAnime: { animeId: 52991, requiredSeconds: 17280, episodeSeconds: 1440, episodesTotal: 28, requiredEpisodes: 24 },
    name: "Фрирен",
    description: "Тихая магия долгого путешествия.",
    requirementLabel: "Подтверждённое время просмотра тайтла",
    requires: null,
  },
  {
    id: "shadow-naruto",
    watchAnime: { animeId: 20, requiredSeconds: 16560, episodeSeconds: 1380, episodesTotal: 220, requiredEpisodes: 24 },
    name: "Наруто",
    description: "Путь ниндзя и воля огня.",
    requirementLabel: "Подтверждённое время просмотра тайтла",
    requires: null,
  },
  {
    id: "shadow-demon-slayer",
    watchAnime: { animeId: 38000, requiredSeconds: 16560, episodeSeconds: 1380, episodesTotal: 26, requiredEpisodes: 24 },
    name: "Клинок, рассекающий демонов",
    description: "Узоры клинка и дыхание воды.",
    requirementLabel: "Подтверждённое время просмотра тайтла",
    requires: null,
  },
  {
    id: "shadow-attack-on-titan",
    watchAnime: { animeId: 16498, requiredSeconds: 17280, episodeSeconds: 1440, episodesTotal: 25, requiredEpisodes: 24 },
    name: "Атака титанов",
    description: "Крылья свободы за пределами стен.",
    requirementLabel: "Подтверждённое время просмотра тайтла",
    requires: null,
  },
  {
    id: "shadow-death-note",
    watchAnime: { animeId: 1535, requiredSeconds: 16560, episodeSeconds: 1380, episodesTotal: 37, requiredEpisodes: 24 },
    name: "Тетрадь смерти",
    description: "Чернила судьбы и тень синигами.",
    requirementLabel: "Подтверждённое время просмотра тайтла",
    requires: null,
  },
  {
    id: "shadow-chainsaw-man",
    watchAnime: { animeId: 44511, requiredSeconds: 8640, episodeSeconds: 1440, episodesTotal: 12, requiredEpisodes: 12 },
    name: "Человек-бензопила",
    description: "Стальная цепь и неудержимая энергия.",
    requirementLabel: "Подтверждённое время просмотра тайтла",
    requires: null,
  },
  {
    id: "shadow-halloween-pumpkin",
    name: "Тыквенная ночь",
    description: "Тёплый свет тыквенных фонарей в осенней ночи.",
    requirementLabel: "Доступна всем",
    requires: null,
  },
  {
    id: "shadow-halloween-witch",
    name: "Лунная ведьма",
    description: "Лунный свет, колдовские узоры и ночная магия.",
    requirementLabel: "Доступна всем",
    requires: null,
  },
  {
    id: "shadow-weekly",
    name: "Лидер недели",
    description: "Постоянная награда за топ-999 недельного рейтинга просмотра. На рамке — ваше лучшее место.",
    requirementLabel: "Топ-999 рейтинга просмотра за неделю",
    requires: null,
    weeklyWatch: true,
  },
  {
    id: "shadow-halloween-zombie",
    name: "Ночь зомби",
    description: "Мрачная рамка для тех, кто не спит даже в ночь Хэллоуина.",
    requirementLabel: "Доступна всем",
    requires: null,
  },
  {
    id: "shadow-halloween-phantom",
    name: "Призрачная ночь",
    description: "Тени, лунный свет и лёгкое дыхание потустороннего мира.",
    requirementLabel: "Доступна всем",
    requires: null,
  },
  {
    id: "shadow-monthly",
    name: "Лидер месяца",
    description: "Постоянная награда за топ-999 месячного рейтинга просмотра. На рамке — ваше лучшее место.",
    requirementLabel: "Топ-999 рейтинга просмотра за месяц",
    requires: null,
    monthlyWatch: true,
  },
  { id: "shadow-culling", name: "Магическая битва: Смертельная миграция", description: "Печати и помехи проклятой энергии.", requirementLabel: "Подтверждённое время просмотра тайтла", requires: null, watchAnime: { animeId: 57658, requiredSeconds: 8280, episodeSeconds: 1380, episodesTotal: 12, requiredEpisodes: 12 } },
  { id: "shadow-hells-paradise", name: "Адский рай", description: "Цветущие ветви и летящие лепестки.", requirementLabel: "Подтверждённое время просмотра тайтла", requires: null, watchAnime: { animeId: 46569, requiredSeconds: 9360, episodeSeconds: 1440, episodesTotal: 13, requiredEpisodes: 13 } },
  { id: "shadow-dorohedoro", name: "Дорохэдоро", description: "Потемневший металл и поднимающийся дым.", requirementLabel: "Подтверждённое время просмотра тайтла", requires: null, watchAnime: { animeId: 38668, requiredSeconds: 8280, episodeSeconds: 1380, episodesTotal: 12, requiredEpisodes: 12 } },
  { id: "shadow-witch-atelier", name: "Ателье колдовских колпаков", description: "Золотая линия, искры и мягкое свечение.", requirementLabel: "Подтверждённое время просмотра тайтла", requires: null, watchAnime: { animeId: 51553, requiredSeconds: 8970, episodeSeconds: 1380, episodesTotal: 13, requiredEpisodes: 13 } },
  { id: "shadow-reze", name: "Человек-бензопила: История Резе", description: "Ночной перелив и пульсирующий свет.", requirementLabel: "Подтверждённое время просмотра тайтла", requires: null, watchAnime: { animeId: 57555, requiredSeconds: 2970, episodeSeconds: 5940, episodesTotal: 1, requiredEpisodes: 1 } },
  { id: "shadow-solo-jinwoo", name: "Поднятие уровня в одиночку · Джин-Ву", description: "Обсидиан, клинки и тихое движение теней.", requirementLabel: "Посмотреть аниме «Поднятие уровня в одиночку»", requires: null, watchAnime: { animeId: 52299, requiredSeconds: 8280, episodeSeconds: 1380, episodesTotal: 12, requiredEpisodes: 12 } },
  { id: "shadow-solo-beru", name: "Поднятие уровня в одиночку · Беру", description: "Теневые доспехи короля муравьёв.", requirementLabel: "Посмотреть аниме «Поднятие уровня в одиночку 2»", requires: null, watchAnime: { animeId: 58567, requiredSeconds: 8970, episodeSeconds: 1380, episodesTotal: 13, requiredEpisodes: 13 } },
  { id: "shadow-sylphie", name: "Реинкарнация безработного · Сильфиетта", description: "Эльфийское серебро, листья и мягкий ветер.", requirementLabel: "Посмотреть аниме «Реинкарнация безработного 2»", requires: null, watchAnime: { animeId: 51179, requiredSeconds: 8280, episodeSeconds: 1380, episodesTotal: 12, requiredEpisodes: 12 } },
  { id: "shadow-eris", name: "Реинкарнация безработного · Эрис", description: "Сталь мечника и спокойное колыхание алой ленты.", requirementLabel: "Посмотреть аниме «Реинкарнация безработного. Часть 2»", requires: null, watchAnime: { animeId: 45576, requiredSeconds: 8280, episodeSeconds: 1380, episodesTotal: 12, requiredEpisodes: 12 } },
  { id: "shadow-roxy", name: "Реинкарнация безработного · Рокси", description: "Сапфиры, серебро и шёпот водяной магии.", requirementLabel: "Посмотреть аниме «Реинкарнация безработного»", requires: null, watchAnime: { animeId: 39535, requiredSeconds: 7590, episodeSeconds: 1380, episodesTotal: 11, requiredEpisodes: 11 } },
  { id: "shadow-gojo", name: "Магическая битва · Сатору Годжо", description: "Белые волосы, повязка и холодный свет шести глаз.", requirementLabel: "Посмотреть аниме «Магическая битва»", requires: null, watchAnime: { animeId: 40748, requiredSeconds: 16560, episodeSeconds: 1380, episodesTotal: 24, requiredEpisodes: 24 } },
  { id: "shadow-hunter", name: "Охотник × Охотник", description: "Удочка Гона, йо-йо Киллуа и лицензия охотника.", requirementLabel: "Посмотреть аниме «Охотник × Охотник»", requires: null, watchAnime: { animeId: 11061, requiredSeconds: 16560, episodeSeconds: 1380, episodesTotal: 148, requiredEpisodes: 24 } },
  { id: "shadow-akame", name: "Убийца Акаме", description: "Мурасамэ, алый узел и символика Ночного рейда.", requirementLabel: "Посмотреть аниме «Убийца Акаме»", requires: null, watchAnime: { animeId: 22199, requiredSeconds: 16560, episodeSeconds: 1380, episodesTotal: 24, requiredEpisodes: 24 } },
] as const satisfies readonly (Cosmetic & {
  name: string;
  description: string;
  requirementLabel: string;
})[];

/** Rings drawn around the avatar. Ten, plus the bare one. */
export const AVATAR_FRAMES = [
  ...SHADOW_AVATAR_FRAMES,
  { id: "none", requires: null },
  { id: "sakura", requires: "first-episode" },
  { id: "ember", requires: "hot-start" },
  { id: "midnight", requires: "night-owl" },
  { id: "tide", requires: "fifty-episodes" },
  { id: "marathon", requires: "marathoner" },
  { id: "inkwell", requires: "critic" },
  { id: "archive", requires: "bibliophile" },
  { id: "spectrum", requires: "genre-expert" },
  { id: "eclipse", requires: "completionist" },
  { id: "aurum", requires: "veteran" },
  // The road of levels: a frame every few steps.
  { id: "spark", requires: null, level: 3 },
  { id: "jade", requires: null, level: 10 },
  { id: "amethyst", requires: null, level: 25 },
  { id: "inferno", requires: null, level: 50 },
  { id: "celestial", requires: null, level: 100 },
  { id: "sovereign", requires: null, level: 200 },
  // For those who support the site.
  { id: "aurora", requires: null, pro: true },
] as const satisfies readonly Cosmetic[];

export const AVATAR_FRAME_IDS = AVATAR_FRAMES.map((f) => f.id);
export const avatarFrameSchema = z.enum(
  AVATAR_FRAME_IDS as [string, ...string[]],
);
export type AvatarFrame = (typeof AVATAR_FRAMES)[number]["id"];

/**
 * The line under the name. It used to be free text for PRO accounts, which
 * meant the one thing on a profile nobody had earned was also the only one
 * anybody could write anything in. These are fixed, and each is a thing
 * that actually happened.
 */
export const PROFILE_TITLES = [
  { id: "monthly-watch-1", requires: null, monthlyWatchTitlePlace: 1 },
  { id: "monthly-watch-2", requires: null, monthlyWatchTitlePlace: 2 },
  { id: "monthly-watch-3", requires: null, monthlyWatchTitlePlace: 3 },
  { id: "weekly-watch-1", requires: null, weeklyWatchTitlePlace: 1 },
  { id: "weekly-watch-2", requires: null, weeklyWatchTitlePlace: 2 },
  { id: "weekly-watch-3", requires: null, weeklyWatchTitlePlace: 3 },
  { id: "thousand-episodes", requires: "thousand-episodes" },
  { id: "three-thousand-episodes", requires: "three-thousand-episodes" },
  { id: "ten-series", requires: "ten-series" },
  { id: "twenty-five-series", requires: "twenty-five-series" },
  { id: "fifty-series", requires: "fifty-series" },
  { id: "review-explorer", requires: "review-explorer" },
  { id: "collection-architect", requires: "collection-architect" },
  { id: "collection-library", requires: "collection-library" },
  { id: "curator-crowd", requires: "curator-crowd" },
  { id: "century-comments", requires: "century-comments" },
  { id: "guess-century", requires: "guess-century" },
  { id: "genre-master", requires: "genre-master" },
  { id: "newcomer", requires: null },
  { id: "first-steps", requires: "first-episode" },
  { id: "night-watch", requires: "night-owl" },
  { id: "serial-viewer", requires: "hundred-episodes" },
  { id: "marathoner", requires: "marathoner" },
  { id: "sharp-tongue", requires: "critic" },
  { id: "archivist", requires: "bibliophile" },
  { id: "genre-sage", requires: "genre-expert" },
  { id: "completionist", requires: "completionist" },
  { id: "old-guard", requires: "veteran" },
  { id: "patron", requires: "patron" },
  { id: "regular", requires: null, level: 15 },
  { id: "season-veteran", requires: null, level: 50 },
  { id: "shadow-lord", requires: null, level: 350 },
  { id: "benefactor", requires: null, pro: true },
  // Inviting friends
  { id: "guide", requires: "referral-guide" },
  { id: "spark-bearer", requires: "referral-spark" },
  { id: "ambassador", requires: "referral-ambassador" },
  { id: "community-legend", requires: "referral-legend" },
  { id: "star", requires: "referral-star" },
  // Secret achievements — the title is how others learn they exist
  { id: "secret-ghoul", requires: "secret-ghoul" },
  { id: "secret-shinigami", requires: "secret-shinigami" },
  { id: "secret-scout", requires: "secret-scout" },
  { id: "secret-hokage", requires: "secret-hokage" },
  { id: "secret-pirate", requires: "secret-pirate" },
  { id: "secret-alchemist", requires: "secret-alchemist" },
  { id: "secret-scientist", requires: "secret-scientist" },
  { id: "secret-hero", requires: "secret-hero" },
  { id: "secret-slayer", requires: "secret-slayer" },
  { id: "secret-sorcerer", requires: "secret-sorcerer" },
  { id: "secret-devil", requires: "secret-devil" },
  { id: "secret-pilot", requires: "secret-pilot" },
  { id: "secret-hunter", requires: "secret-hunter" },
  { id: "secret-spirit", requires: "secret-spirit" },
] as const satisfies readonly Cosmetic[];

export const PROFILE_TITLE_IDS = PROFILE_TITLES.map((t) => t.id);
export const profileTitleSchema = z.enum(
  PROFILE_TITLE_IDS as [string, ...string[]],
);
export type ProfileTitle = (typeof PROFILE_TITLES)[number]["id"];

/** Whether an account may wear `id`: its achievement, level and support all there. */
export function cosmeticUnlocked(
  catalog: readonly Cosmetic[],
  id: string,
  has: CosmeticContext | readonly string[],
): boolean {
  const ctx: CosmeticContext = Array.isArray(has) ? { earnedIds: has, level: 1, pro: false } : (has as CosmeticContext);
  const entry = catalog.find((c) => c.id === id) as Cosmetic | undefined;
  if (!entry) return false;
  if (entry.level != null && ctx.level < entry.level) return false;
  if (entry.pro && !ctx.pro) return false;
  if (entry.weeklyWatch && (!Number.isInteger(ctx.weeklyWatchPlace) || ctx.weeklyWatchPlace! < 1 || ctx.weeklyWatchPlace! > 999)) return false;
  if (entry.monthlyWatchTitlePlace != null && !ctx.monthlyWatchPlaces?.includes(entry.monthlyWatchTitlePlace)) return false;
  if (entry.weeklyWatchTitlePlace != null && !ctx.weeklyWatchPlaces?.includes(entry.weeklyWatchTitlePlace)) return false;
  if (entry.monthlyWatch && (!Number.isInteger(ctx.monthlyWatchPlace) || ctx.monthlyWatchPlace! < 1 || ctx.monthlyWatchPlace! > 999)) return false;
  if (entry.watchAnime && (ctx.animeQualifiedEpisodes?.[entry.watchAnime.animeId] ?? 0) < entry.watchAnime.requiredEpisodes) return false;
  if (entry.requires === "early-adopter" && ctx.memberSince && isEarlyAdopter(ctx.memberSince)) return true;
  return entry.requires == null || ctx.earnedIds.includes(entry.requires);
}

/**
 * Resolve a saved selection without overwriting it. Subscription expiry hides
 * PRO frames until renewal; legacy earned/level frames retain their behavior.
 */
export function effectiveAvatarFrame(
  selected: string | null,
  context: CosmeticContext,
): AvatarFrame | null {
  const frame = AVATAR_FRAMES.find((entry) => entry.id === selected);
  if (!frame || frame.id === "none") return "shadow-standard";
  const current = SHADOW_AVATAR_FRAMES.some((entry) => entry.id === frame.id);
  if (("pro" in frame && frame.pro && !context.pro) ||
      (current && !cosmeticUnlocked(AVATAR_FRAMES, frame.id, context))) {
    return "shadow-standard";
  }
  return frame.id;
}

/** Weekly and monthly titles are permanent, but only an actual ledger receipt unlocks one. */
export function effectiveProfileTitle(selected: string | null, context: CosmeticContext): ProfileTitle | null {
  const title = PROFILE_TITLES.find((entry) => entry.id === selected);
  if (!title) return null;
  if (("weeklyWatchTitlePlace" in title || "monthlyWatchTitlePlace" in title) && !cosmeticUnlocked(PROFILE_TITLES, title.id, context)) return null;
  return title.id;
}

export const weeklyWatchAwardSchema = z.object({
  place: z.number().int().min(1).max(999),
  weekStart: z.string().datetime(),
  awardedAt: z.string().datetime(),
});
export type WeeklyWatchAward = z.infer<typeof weeklyWatchAwardSchema>;

export const monthlyWatchAwardSchema = weeklyWatchAwardSchema.omit({ weekStart: true }).extend({
  monthStart: z.string().datetime(),
  places: z.array(z.number().int().min(1).max(3)).optional(),
});
export type MonthlyWatchAward = z.infer<typeof monthlyWatchAwardSchema>;

export const frameWatchProgressSchema = z.object({
  animeId: z.number().int().positive(),
  watchedSeconds: z.number().int().nonnegative(),
  qualifiedEpisodes: z.number().int().nonnegative(),
  requiredEpisodes: z.number().int().positive(),
  requiredSeconds: z.number().int().positive(),
});
export type FrameWatchProgress = z.infer<typeof frameWatchProgressSchema>;

export const rankSchema = z.enum(["NOVICE", "ADVANCED", "EXPERT", "LEGEND"]);
export type Rank = z.infer<typeof rankSchema>;

export const onlineStatusSchema = z.enum(["ONLINE", "OFFLINE", "DND"]);
export type OnlineStatus = z.infer<typeof onlineStatusSchema>;

/** Curated icon set for a PRO title — a fixed key, never a URL/free-form SVG. */
export const TITLE_ICONS = [
  "sword",
  "flame",
  "crown",
  "star",
  "heart",
  "skull",
  "ghost",
  "zap",
  "gem",
  "moon",
  "sparkles",
  "shield",
] as const;
export const titleIconSchema = z.enum(TITLE_ICONS);
export type TitleIcon = z.infer<typeof titleIconSchema>;

export const profileStatsSchema = z.object({
  episodesWatched: z.number().int(),
  hoursWatched: z.number(),
  levelWatchSeconds: z.number().int().nonnegative().optional(),
  titlesCompleted: z.number().int(),
  meanScore: z.number().nullable(),
  topGenres: z.array(z.object({ name: z.string(), count: z.number().int() })),
  mostProductiveDay: z.string().nullable(),
  avgSessionMinutes: z.number().nullable(),
  /** One entry per day for the last two weeks, oldest first — the actual
   * watch history behind the totals above, so the profile can plot it. */
  dailyActivity: z.array(
    z.object({
      day: z.string(),
      minutes: z.number().int(),
      episodes: z.number().int(),
    }),
  ),
  /** Up to 3 titles from the list, highest personal score first — real
   * ratings only, never a title that hasn't actually been scored. */
  topRated: z.array(
    z.object({
      animeId: z.number().int(),
      slug: z.string(),
      title: z.string(),
      imageUrl: z.string().nullable(),
      score: z.number().int(),
    }),
  ),
});
export type ProfileStats = z.infer<typeof profileStatsSchema>;

export const profileCountersSchema = z.object({
  /** Titles in the list with a score. */
  rated: z.number().int(),
  /** Titles in the list at all. */
  listed: z.number().int(),
  /** Comments still up. */
  comments: z.number().int(),
  followers: z.number().int(),
  /** Accounts that follow back. */
  friends: z.number().int(),
});
export type ProfileCounters = z.infer<typeof profileCountersSchema>;

/**
 * The profile's movable blocks. The header, the stats line and the
 * achievements stay put; these are what a viewer arranges.
 */
export const PROFILE_BLOCKS = [
  "showcase",
  "watching",
  "year",
  "activity",
  "compare",
] as const;
export const profileBlockSchema = z.enum(PROFILE_BLOCKS);
export type ProfileBlock = z.infer<typeof profileBlockSchema>;

export const profileLayoutSchema = z.object({
  decor: z.enum(["none", "ruby", "ice", "moon", "mix"]).optional(),
  order: z.array(profileBlockSchema),
  hidden: z.array(profileBlockSchema),
  /** Take the accent from the avatar instead of a picked colour. */
  autoAccent: z.boolean().default(false),
  /** How the progress bar under the name looks. */
  progressStyle: z
    .enum(["classic", "fire", "shadow", "sparks", "neon", "sakura", "ice"])
    .default("classic"),
  /** What that bar measures. */
  progressMetric: z.enum(["rank", "episodes", "titles", "achievements"]).default("rank"),
});
export type ProfileLayout = z.infer<typeof profileLayoutSchema>;

export const DEFAULT_PROFILE_LAYOUT: ProfileLayout = {
  order: [...PROFILE_BLOCKS],
  hidden: [],
  autoAccent: false,
  progressStyle: "classic",
  progressMetric: "rank",
};

/** Who may see one part of a profile. "users" means signed-in accounts. */
export const visibilitySchema = z.enum(["public", "users", "friends", "private"]);
export type Visibility = z.infer<typeof visibilitySchema>;

export const profilePrivacySchema = z.object({
  list: visibilitySchema,
  stats: visibilitySchema,
  activity: visibilitySchema,
  watching: visibilitySchema,
  /** The whole profile: hidden, a visitor sees only the name and the face. */
  profile: visibilitySchema.default("public"),
  /** Followers, following, friends — the counts and the lists. */
  social: visibilitySchema.default("public"),
  /** The favourite five. */
  favorites: visibilitySchema.default("public"),
  /** Achievements and the showcase. */
  achievements: visibilitySchema.default("public"),
  /** The wall: reading it and writing on it. */
  wall: visibilitySchema.default("public"),
  /** How many people have looked at the profile. */
  views: visibilitySchema.default("public"),
});
export type ProfilePrivacy = z.infer<typeof profilePrivacySchema>;

export const DEFAULT_PROFILE_PRIVACY: ProfilePrivacy = {
  list: "public",
  stats: "public",
  activity: "public",
  watching: "public",
  profile: "public",
  social: "public",
  favorites: "public",
  achievements: "public",
  wall: "public",
  views: "public",
};

/** Every part a privacy setting covers, in the order the settings show them. */
export const PRIVACY_PARTS = ["profile", "stats", "list", "watching", "activity", "favorites", "achievements", "social", "wall", "views"] as const;

export const publicProfileSchema = z.object({
  /** Public earned cosmetics, independent of stats/achievement privacy. */
  weeklyWatchAward: weeklyWatchAwardSchema.nullable().optional(),
  weeklyWatchPlaces: z.array(z.number().int().min(1).max(3)).optional(),
  monthlyWatchAward: monthlyWatchAwardSchema.nullable().optional(),
  /** The account's id — what the profile's own sub-resources are keyed by,
   *  since a username is optional. */
  id: z.string(),
  username: z.string().nullable(),
  displayName: z.string(),
  bio: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  /** The wide picture behind the profile header, uploaded or picked at random. */
  bannerUrl: z.string().nullable().default(null),
  accentColor: z.string().nullable(),
  onlineStatus: onlineStatusSchema,
  rank: rankSchema,
  isPro: z.boolean(),
  memberSince: z.string(),
  stats: profileStatsSchema,
  achievements: z.array(earnedAchievementSchema),
  /** Up to MAX_SHOWCASE_ACHIEVEMENTS ids, order preserved (first = leftmost circle). */
  showcaseAchievementIds: z.array(z.string()),
  /** PRO-only custom title next to the name. Both null unless the account is PRO. */
  titlePrefix: z.string().nullable(),
  titleIcon: titleIconSchema.nullable(),
  /** Earned cosmetics. Null on both means "wearing nothing", which is a
   *  real choice and not the same as never having picked. */
  avatarFrame: avatarFrameSchema.nullable().default(null),
  levelEffect: levelEffectSchema.nullable().optional(),
  profileTitle: profileTitleSchema.nullable().default(null),
  /** Likes received across every comment that's still visible (not deleted). */
  totalCommentLikes: z.number().int(),
  /** Experience granted by the site's admins, added to the level's own. */
  bonusXp: z.number().int().default(0),
  /** The numbers behind the endless tasks. Rated and listed are zero when
   *  the list is hidden from this viewer. */
  counters: profileCountersSchema.default({ rated: 0, listed: 0, comments: 0, followers: 0, friends: 0 }),
  /** Experience from the parts hidden from this viewer — one sum, so the
   *  level reads the same for everyone without showing what's behind it. */
  hiddenXp: z.number().int().default(0),
  /** 1-based standing among everyone who's ever posted a comment, by total
   * likes received — null for an account with no comments at all (nothing
   * to rank). */
  commenterRank: z.number().int().nullable(),
  /** How many accounts are in that ranking at all — the "of N" in "#4 of N". */
  totalRankedCommenters: z.number().int(),
  layout: profileLayoutSchema,
  /** The "my five" showcase, in the owner's order. */
  favorites: z.array(animeSummarySchema),
  /** What this viewer may not see — the blocks for these simply don't render. */
  hidden: z.object({
    list: z.boolean(),
    stats: z.boolean(),
    activity: z.boolean(),
    watching: z.boolean(),
    profile: z.boolean().default(false),
    social: z.boolean().default(false),
    favorites: z.boolean().default(false),
    achievements: z.boolean().default(false),
    wall: z.boolean().default(false),
    views: z.boolean().default(false),
  }),
  /** Profile views (unique people, once a day each); null when hidden. */
  views: z.number().int().nullable().default(null),
});
export type PublicProfile = z.infer<typeof publicProfileSchema>;

/** "light" | "dark" | "system" — mirrors next-themes' own values. */
export const themePreferenceSchema = z.enum(["light", "dark", "system"]);
export type ThemePreference = z.infer<typeof themePreferenceSchema>;

export const myProfileSchema = publicProfileSchema.extend({
  frameWatchProgress: z.array(frameWatchProgressSchema).optional(),
  /** Saved preference, which may differ from avatarFrame after PRO expires. */
  selectedAvatarFrame: avatarFrameSchema.nullable().optional(),
  email: z.string(),
  /** Saved so the choice follows the account across devices, not just this browser. */
  theme: themePreferenceSchema.nullable(),
  /** Set once (see profile.service.ts) — the only basis for `isAdult`. Never
   * shown to anyone but the account owner. */
  birthDate: z.string().nullable(),
  /** Computed server-side from `birthDate` on every read — unlocks R+-rated
   * titles. Hentai stays excluded either way. */
  isAdult: z.boolean(),
  privacy: profilePrivacySchema,
});
export type MyProfile = z.infer<typeof myProfileSchema>;

export const updateProfileInputSchema = z.object({
  bio: z.string().trim().max(500).nullable().optional(),
  onlineStatus: onlineStatusSchema.optional(),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .nullable()
    .optional(),
  theme: themePreferenceSchema.nullable().optional(),
  showcaseAchievementIds: z.array(z.string()).max(MAX_SHOWCASE_ACHIEVEMENTS).optional(),
  titlePrefix: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .nullable()
    .optional(),
  titleIcon: titleIconSchema.nullable().optional(),
  avatarFrame: avatarFrameSchema.nullable().optional(),
  levelEffect: levelEffectSchema.nullable().optional(),
  profileTitle: profileTitleSchema.nullable().optional(),
  layout: profileLayoutSchema.optional(),
  favoriteAnimeIds: z.array(z.number().int().positive()).max(5).optional(),
  privacy: profilePrivacySchema.optional(),
  /** YYYY-MM-DD. Accepted once — profile.service.ts rejects a second change. */
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileInputSchema>;

export const setUsernameInputSchema = z.object({
  username: usernameSchema,
});
export type SetUsernameInput = z.infer<typeof setUsernameInputSchema>;

export const progressDetailSchema = z.object({
  animeId: z.number().int(),
  slug: z.string(),
  title: z.string(),
  imageUrl: z.string().nullable(),
  episode: z.number().int(),
  episodesTotal: z.number().int().nullable(),
  positionSeconds: z.number().int(),
  durationSeconds: z.number().int().nullable(),
  completed: z.boolean(),
  status: libraryStatusSchema.nullable(),
  totalSecondsOnTitle: z.number().int(),
  lastWatchedAt: z.string(),
});
export type ProgressDetail = z.infer<typeof progressDetailSchema>;

export const logSessionInputSchema = z.object({
  animeId: z.number().int().positive(),
  episode: z.number().int().positive().default(1),
  seconds: z.number().int().min(0).max(86_400),
  startedAt: z.string(),
});
export type LogSessionInput = z.infer<typeof logSessionInputSchema>;

/** The same session from a visitor who isn't signed in, tied only to the
 *  random browser id the pageview beacon already uses. */
export const guestSessionInputSchema = logSessionInputSchema.extend({
  visitorId: z.string().min(8).max(64),
});
export type GuestSessionInput = z.infer<typeof guestSessionInputSchema>;

/** One day on the year heatmap. */
export const yearDaySchema = z.object({ day: z.string(), episodes: z.number().int() });

export const yearRecapSchema = z.object({
  year: z.number().int(),
  days: z.array(yearDaySchema),
  episodes: z.number().int(),
  hours: z.number(),
  titlesCompleted: z.number().int(),
  activeDays: z.number().int(),
  longestStreak: z.number().int(),
  busiestDay: yearDaySchema.nullable(),
  topGenre: z.string().nullable(),
});
export type YearRecap = z.infer<typeof yearRecapSchema>;

export const feedEventSchema = z.object({
  kind: z.enum(["completed", "episode", "rated", "added", "achievement"]),
  at: z.string(),
  anime: animeSummarySchema.nullable(),
  /** Episode number, score, or achievement id, depending on `kind`. */
  value: z.union([z.number(), z.string()]).nullable(),
});
export type FeedEvent = z.infer<typeof feedEventSchema>;

export const tasteCompareSchema = z.object({
  /** 0–100: how alike two lists are, from shared titles and their scores. */
  percent: z.number().int(),
  sharedCount: z.number().int(),
  common: z.array(
    z.object({
      anime: animeSummarySchema,
      mine: z.number().int().nullable(),
      theirs: z.number().int().nullable(),
    }),
  ),
  sharedGenres: z.array(z.string()),
});
export type TasteCompare = z.infer<typeof tasteCompareSchema>;

export const libraryImportInputSchema = z.object({
  format: z.enum(["mal", "shikimori", "animeshadow"]),
  content: z.string().min(1).max(5_000_000),
});
export type LibraryImportInput = z.infer<typeof libraryImportInputSchema>;

// ---------------------------------------------------------------------------
// Favourite moments: an episode at a second, with its dub and a few words.
// ---------------------------------------------------------------------------

export const MAX_MOMENTS = 5;

export const favoriteMomentSchema = z.object({
  id: z.string(),
  anime: z.object({
    id: z.number().int(),
    slug: z.string(),
    title: z.string(),
    titleLocalized: z.string().nullable(),
    imageUrl: z.string().nullable(),
  }),
  episode: z.number().int(),
  seconds: z.number().int(),
  dub: z.string().nullable(),
  note: z.string().nullable(),
  createdAt: z.string(),
});
export type FavoriteMoment = z.infer<typeof favoriteMomentSchema>;

export const createMomentInputSchema = z.object({
  animeId: z.number().int().positive(),
  episode: z.number().int().min(1).max(5000),
  seconds: z.number().int().min(0).max(24 * 3600),
  dub: z.string().trim().max(80).optional(),
  note: z.string().trim().max(80).optional(),
});
export type CreateMomentInput = z.infer<typeof createMomentInputSchema>;

export const updateMomentInputSchema = z.object({
  note: z.string().trim().max(80).nullable().optional(),
  /** Move to this place in the five (0 first). */
  position: z.number().int().min(0).max(MAX_MOMENTS - 1).optional(),
});
