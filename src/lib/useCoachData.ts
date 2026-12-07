import { useMemo } from "react";
import { useStore } from "@/store";
import { useAllQuestions, useSubjectViews, useTopicViews } from "./analytics";
import type { CoachData } from "./coach";

export function useCoachData(): CoachData {
  const subjects = useSubjectViews();
  const topics = useTopicViews();
  const sessions = useStore((s) => s.sessions);
  const answers = useStore((s) => s.answers);
  const userName = useStore((s) => s.user.name);
  const questions = useAllQuestions();
  return useMemo(() => ({ userName, subjects, topics, sessions, answers, questions }), [userName, subjects, topics, sessions, answers, questions]);
}
