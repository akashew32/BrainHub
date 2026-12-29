import type { TopicBookmark } from "@/lib/bookmarks";
import type { StudyPreferences } from "@/lib/curriculum";

export type LearningExportCounts = {
  assessments: number;
  answers: number;
  progress: number;
  reflections: number;
  profile_lesson_notes?: number;
  bookmarks: number;
  saved_bookmarks: number;
  game_attempts: number;
  game_sessions: number;
  game_stats: number;
};
/** An archive of owned data; it is never a source of imported mastery or study time. */
export type LearningDataExport = {
  format: "brainhub-learning-data";
  version: 1;
  exported_at: string;
  profile: { id: number; name: string; created_at: string };
  counts: LearningExportCounts;
  data: {
    bookmarks: TopicBookmark[];
    preferences: StudyPreferences | null;
    assessments: Array<Record<string, unknown>>;
    answers: Array<Record<string, unknown>>;
    progress: Array<Record<string, unknown>>;
    reflections: Array<Record<string, unknown>>;
    profile_lesson_notes?: Array<Record<string, unknown>>;
    game_attempts: Array<Record<string, unknown>>;
    game_sessions: Array<Record<string, unknown>>;
    game_stats: Array<Record<string, unknown>>;
  };
  device_data?: {
    status: "included" | "unavailable";
    lesson_notes: Array<{ roadmap_slug: string; topic_slug: string; text: string }>;
  };
};
export type BookmarkExport = {
  format: "brainhub-bookmarks";
  version: 1;
  exported_at?: string;
  bookmarks: TopicBookmark[];
};
