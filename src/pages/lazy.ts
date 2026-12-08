// Seiten werden erst geladen, wenn sie gebraucht werden (kleinerer Start-Download).
// Nach dem ersten Anzeigen werden die übrigen Seiten im Leerlauf vorgeladen,
// damit spätere Seitenwechsel ohne Wartezeit funktionieren.
import { lazy } from "react";

const loaders = {
  Dashboard: () => import("./Dashboard"),
  Subjects: () => import("./Subjects"),
  SubjectDetail: () => import("./SubjectDetail"),
  TopicDetail: () => import("./TopicDetail"),
  Analysis: () => import("./Analysis"),
  LearnMode: () => import("./LearnMode"),
  QuizPage: () => import("./QuizPage"),
  ResultPage: () => import("./ResultPage"),
  PracticePage: () => import("./PracticePage"),
  HistoryPage: () => import("./HistoryPage"),
  SettingsPage: () => import("./SettingsPage"),
  StudyNotesPage: () => import("./StudyNotesPage"),
};

export const Pages = {
  Dashboard: lazy(loaders.Dashboard),
  Subjects: lazy(loaders.Subjects),
  SubjectDetail: lazy(loaders.SubjectDetail),
  TopicDetail: lazy(loaders.TopicDetail),
  Analysis: lazy(loaders.Analysis),
  LearnMode: lazy(loaders.LearnMode),
  QuizPage: lazy(loaders.QuizPage),
  ResultPage: lazy(loaders.ResultPage),
  PracticePage: lazy(loaders.PracticePage),
  HistoryPage: lazy(loaders.HistoryPage),
  SettingsPage: lazy(loaders.SettingsPage),
  StudyNotesPage: lazy(loaders.StudyNotesPage),
};

let prefetched = false;
/** Lädt alle Seiten im Hintergrund vor, sobald der Browser Zeit hat. */
export function prefetchPages() {
  if (prefetched) return;
  prefetched = true;
  const run = () => Object.values(loaders).forEach((load) => void load().catch(() => undefined));
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 2000);
}
