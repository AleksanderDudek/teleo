import type { Experiment } from '@/domain/experiment/rules'
import type { Intention, IntentionPhoto } from '@/domain/intention/rules'
import type { NovenaProgress } from '@/domain/novena/progress'
import type { BackupFile, BackupKey, BackupSummary } from '@/domain/backup'
import type { BibleTranslation } from '@/domain/bible/types'
import type { InstallOffer } from '@/domain/install/offer'
import type { FriendCard } from '@/domain/leaderboard/friends'
import type { MemoryLevel } from '@/domain/memory/mask'
import type { SavedSentence } from '@/domain/favorites/sentences'
import type { RecitedSentence } from '@/domain/session/recitation'
import type { EntryState, PlanEntry, TemplateItem } from '@/domain/session/types'
import type {
  Checking,
  CharacterId,
  ContentFocus,
  DayKey,
  EngineId,
  GrammaticalForm,
  Lang,
  SplitMode,
  TextSet,
  TextType,
  Tier,
} from '@/domain/types'

/** Row types stored in IndexedDB (spec §10, additions documented in docs/DECISIONS.md). */

export interface TextItem {
  id: string
  title: string
  type: TextType
  lang: Lang
  body: string
  /**
   * `bible`: a Bible-challenge reading, materialised when started; hidden from the library and pickers.
   * `course`: the prayer of a course lesson (DECISIONS #163), materialised the same way.
   * `novena`: a day of a novena (DECISIONS #182), likewise.
   */
  /** `experiment`: the closing moment or a novena day of a prayer experiment (DECISIONS #188), hidden likewise. */
  source: 'builtin' | 'user' | 'bible' | 'course' | 'novena' | 'experiment'
  tags: string[]
  /**
   * What it is prayed for: need ids of `src/domain/text/needs.ts`, main need first (DECISIONS #125). Not indexed;
   * absent on rows written before v1.7. Read through `needsOf`, which drops ids this version does not know.
   */
  needs?: string[]
  /** Hidden from the library and pickers (builtin texts can only be hidden, never deleted). */
  archived: boolean
  splitMode: SplitMode
  createdAt: number
  updatedAt: number
  /** Stable identifier of builtin content, used for idempotent seeding. */
  builtinKey?: string
  /**
   * Read before praying (DECISIONS #132): the opening verse, where the prayer comes from, cautions. Never spoken, so it
   * may hold references and numbers; paragraphs are separated by a blank line. Builtin texts only, kept by a copy.
   */
  note?: string
  /** Where a Bible reading comes from. */
  bible?: { translation: BibleTranslation; book: string; index: number; ofBook: number }
  /** A part of a prayer split for its size (DECISIONS #144). Builtin texts only; an own copy does not keep it. */
  set?: TextSet
  /** The course lesson whose prayer this is (DECISIONS #163): its id, its place and how many lessons there are. */
  course?: { lesson: string; number: number; of: number }
  /** The novena this is a day of (DECISIONS #182): its id, the day it was last started for and how many there are. */
  novena?: { id: string; day: number; of: number }
}

export interface Segment {
  id: string
  textId: string
  order: number
  content: string
  wordCount: number
  /** Replaced by an edit after it had been spoken — kept for history, never practiced again. */
  archived: boolean
}

export interface SessionTemplate {
  id: string
  name: string
  pinned: boolean
  items: TemplateItem[]
  createdAt: number
  updatedAt: number
  source: 'builtin' | 'user'
  archived: boolean
  /** Language of builtin sessions (used for default visibility). */
  lang?: Lang
  builtinKey?: string
  lastUsedAt?: number
}

export type SessionRunStatus = 'in_progress' | 'completed' | 'partial'

export interface SessionRun {
  id: string
  templateId?: string
  /** Set for ad-hoc "say it now" runs started from a single text. */
  textId?: string
  /** Set for runs started from a daily task (its text repeated for what was left that day). */
  taskId?: string
  /** Set for a day of a prayer experiment (DECISIONS #188): counted when the run is gone through. */
  experimentId?: string
  title: string
  dayKey: DayKey
  startedAt: number
  endedAt?: number
  status: SessionRunStatus
  plan: PlanEntry[]
  entries: EntryState[]
  /** Index of the next plan entry to speak. */
  cursor: number
  xpEarned: number
  lastActivityAt: number
  mode: 'read' | 'memory'
  /** Memory mode difficulty (spec §7.3); only the "hidden" level earns `text.memory`. */
  memoryLevel?: MemoryLevel
  /** Achievement keys unlocked by this run (listed on its summary). */
  unlocked?: string[]
}

export interface Attempt {
  id: string
  segmentId: string
  textId: string
  sessionRunId: string
  dayKey: DayKey
  timestamp: number
  /** Omitted when the user disabled transcript storage. */
  transcript?: string
  coverage: number
  extra: number
  wrong: number
  accepted: boolean
  firstTry: boolean
  /** The coverage this attempt needed (spec §6.4: stored for honest statistics); absent before 2026-09-27. */
  threshold?: number
  /** Its place in the run's plan (the prayer review, DECISIONS #148); absent before 2026-12-05. */
  entryIndex?: number
  engine: EngineId
  durationMs: number
}

export interface DailyStats {
  dayKey: DayKey
  segmentsAccepted: number
  attempts: number
  textsCompleted: number
  sessionsCompleted: number
  xp: number
  langs: Lang[]
  goalReached: boolean
  /** Inactive day bridged by a streak freeze. */
  frozen: boolean
  firstActivityAt?: number
  lastActivityAt?: number
  /** Had an accepted segment before 08:00 (after the day start). */
  morning: boolean
  /** Had an accepted segment at/after 21:00 (or after midnight, before the day start). */
  evening: boolean
  firstTryAccepted: number
  /** Estimated time spent reading aloud (accepted sentences); missing on rows from before v1.3. */
  readingMs?: number
}

export interface TextStats {
  textId: string
  repetitions: number
  segmentsAccepted: number
  currentDayStreak: number
  bestDayStreak: number
  lastDayKey?: DayKey
  /** Full-text blocks where every segment was accepted on the first try. */
  perfectRuns: number
  /** Consecutive first-try accepts (drives `text.perfect` for one-sentence texts). */
  consecutiveFirstTry: number
  bestConsecutiveFirstTry: number
  /** Full-text repetitions completed in memory mode at the "hidden" level (v1.1). */
  memoryRuns: number
  /** Full repetitions on `lastDayKey`; counted from the version that added it (DECISIONS #158). */
  dayRepetitions?: number
  /** Most full repetitions in one day (`text.day.*`). */
  bestDayRepetitions?: number
  lastPracticedAt?: number
}

export interface AchievementRow {
  /** `ruleId` for global rules, `ruleId:textId` for per-text rules. */
  key: string
  ruleId: string
  textId?: string
  tier: Tier
  xp: number
  unlockedAt: number
}

/** A Bible reading said to the end (every sentence accepted, or skipped after three tries). */
export interface BibleReadingRow {
  /** `<translation>.<BOOK>.<index>` */
  readingId: string
  translation: BibleTranslation
  /** Book code, e.g. `GEN`. */
  book: string
  /** 0-based reading within the book. */
  index: number
  /** Readings in the whole book (lets book completion be counted without the book file). */
  ofBook: number
  completedAt: number
  dayKey: DayKey
  /** Sentences skipped after three failed tries. */
  skipped: number
}

/** A course lesson whose prayer was gone through to the end, every sentence said or skipped (DECISIONS #163). */
export interface CourseLessonRow {
  /** `<lang>.<lessonId>`: the course is walked once in each language. */
  id: string
  lang: Lang
  lessonId: string
  completedAt: number
  dayKey: DayKey
  /** Sentences skipped after three failed tries. */
  skipped: number
}

/** Where someone stands in a novena (DECISIONS #182); shared by both languages. */
export type NovenaRow = NovenaProgress

/** A prayer experiment (DECISIONS #188). */
export type ExperimentRow = Experiment

/** An intention of the dream gallery and its photographs (DECISIONS #189). */
export type IntentionRow = Intention
export type IntentionPhotoRow = IntentionPhoto

/**
 * The other version of the data, kept on this device (DECISIONS #113): what the latest restore replaced
 * (`beforeRestore`) or, after switching back, the restored data with everything done since (`beforeUndo`).
 * Switching exchanges it with the current data, so neither is ever lost.
 */
export interface RestorePointRow {
  key: 'previous'
  kind: 'beforeRestore' | 'beforeUndo'
  createdAt: number
  /** What it holds, for the "undo" offer without reading the whole copy. */
  summary: BackupSummary
  file: BackupFile
}

/**
 * The cloud copy of this device (DECISIONS #172), one row while it is switched on. Local only: never in a backup.
 * The key can only encrypt and cannot be exported; the password itself is not stored.
 */
export interface CloudBackupRow {
  key: 'drive'
  backupKey: BackupKey
  /** The Google account, so the sign-in goes straight to it; absent when Google did not say. */
  email?: string
  enabledAt: number
  lastBackupAt?: number
  /** "Later" on Today's one-tap reminder. */
  snoozedAt?: number
}

/**
 * Copies that leave the browser by themselves (DECISIONS #174), one row while switched on: into a folder the user chose
 * (`folder` = its handle), or to the downloads. Local only: never in a backup.
 */
export interface DeviceBackupRow {
  key: 'device'
  kind: 'folder' | 'downloads'
  folder?: FileSystemDirectoryHandle
  /** Files this device wrote there, oldest first: the only ones it may write over or delete. */
  files: string[]
  /** What the newest file holds: one that holds more is not written over. */
  summary?: BackupSummary
  /** Seals the files; absent = readable files. */
  backupKey?: BackupKey
  enabledAt: number
  lastBackupAt?: number
  /** Why the last automatic copy could not be written. */
  problem?: FolderProblem
  /** "Later" on Today's old word about the problem; no longer written (DECISIONS #177), kept for old rows. */
  snoozedAt?: number
}

/** `permission` — the browser wants a tap again; `missing` — the folder is gone; `full` — no space; `failed` — the rest. */
export type FolderProblem = 'permission' | 'missing' | 'full' | 'failed'

/** A daily task (owner request 2026-10-05): say `textId` `timesPerDay` times a day from `startDay` to `endDay` (inclusive). */
export interface TaskRow {
  id: string
  textId: string
  timesPerDay: number
  startDay: DayKey
  endDay: DayKey
  createdAt: number
  /** Stopped early by the user; kept for history. */
  archived: boolean
}

/** One full repetition of a task's text on a day, from whatever run said it (progress = rows per day). */
export interface TaskLogRow {
  id: string
  taskId: string
  dayKey: DayKey
  runId: string
  timestamp: number
}

/**
 * A whole text said in a session, kept for the prayer review (DECISIONS #148): each sentence and what was heard on its
 * last try. Only with transcripts saved, never for Bible readings; the last five per text.
 */
export interface RecitationRow {
  id: string
  textId: string
  sessionRunId: string
  dayKey: DayKey
  endedAt: number
  lang: Lang
  /** The text's title then (a text can be renamed or deleted later). */
  title: string
  /** The way of checking it was said under: the review reads added words the same way. */
  checking: Checking
  sentences: RecitedSentence[]
}

/** A text starred as a favourite (DECISIONS #154). Its own table: a re-seed rewrites the builtin text rows. */
export interface FavoriteRow {
  textId: string
  createdAt: number
}

/** A sentence starred on its text's page (DECISIONS #154): see {@link SavedSentence}. */
export type SavedSentenceRow = SavedSentence

/** The latest card received from a friend (friends' leaderboard, no server). */
export interface FriendRow extends FriendCard {
  receivedAt: number
}

export type XpReason = 'segment' | 'textComplete' | 'sessionComplete' | 'dailyGoal' | 'achievement'

export interface XpLedgerRow {
  id?: number
  timestamp: number
  dayKey: DayKey
  reason: XpReason
  amount: number
  /** Attempt id, run id, achievement key or day key the award refers to. */
  refId?: string
}

export type ThemePreference = 'system' | 'light' | 'dark'
export type FontSize = 'sm' | 'md' | 'lg'

export interface AppSettings {
  uiLang: Lang
  theme: ThemePreference
  engine: 'auto' | EngineId
  whisperModel: 'tiny' | 'base'
  /** Hour (0–6) at which a new day starts. */
  dayStartHour: number
  /** Accepted segments per day (1–150). */
  dailyGoal: number
  handsFree: boolean
  saveTranscripts: boolean
  fontSize: FontSize
  listenFirst: boolean
  grammaticalForm: GrammaticalForm
  contentFocus: ContentFocus
  /** `HH:MM` reminder hours (1–3): the calendar events, the in-app and background notifications. */
  reminderTimes: string[]
  /** Device notifications at the reminder hours (needs the browser's permission). */
  notifications: boolean
  onboardingCompleted: boolean
  speechPrivacyAcknowledged: boolean
  /** The figure shown as the user's avatar. */
  character: CharacterId
  /** Chime for every accepted sentence. */
  sounds: boolean
  /** A pop-up for every achievement and new level, with confetti (DECISIONS #167). */
  celebrations: boolean
  /** How sentences are checked: gentle (60 %, the default) or strict (90/80/70 %) — DECISIONS #133. */
  checking: Checking
  /** Seconds before a moment for one's own words can be ended, and after which it ends itself (DECISIONS #181). */
  ownWordsMin: number
  ownWordsMax: number
  /** Name on shared cards and friends' leaderboards; empty = the character's name. */
  displayName: string
}

export interface GameState {
  freezesAvailable: number
  /** Streak value that last earned a freeze (prevents double awards). */
  lastFreezeAwardStreak: number
  perfectSessions: number
  fullSessions: number
  comebacks: number
  /** Cached sum of the XP ledger. */
  totalXp: number
  /** Days bridged by freezes that the user has not been told about yet. */
  pendingFreezeNotice: DayKey[]
}

export interface MetaState {
  schemaVersion: number
  seedVersion: number
  installedAt: number
  lastBackupAt?: number
  backupReminderSnoozedAt?: number
  /** Random id of this install on friend cards, so a friend's board updates instead of duplicating. */
  shareId?: string
  /** The guided tour version this install has taken or declined (DECISIONS #127); absent = none. */
  tourVersion?: number
  /** "Not now"s on the install offer (DECISIONS #140); absent = never asked. */
  installOffer?: InstallOffer
}

export type SettingsRow =
  | { key: 'app'; value: AppSettings }
  | { key: 'game'; value: GameState }
  | { key: 'meta'; value: MetaState }
