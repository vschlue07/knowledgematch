import { Link, Navigate, useNavigate } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import { useStore } from "@/store";
import { QuizRunner } from "@/components/QuizRunner";
import { EmptyState } from "@/components/common";
import { Button } from "@/components/ui/button";

export default function QuizPage() {
  const quiz = useStore((s) => s.activeQuiz);
  const subjects = useStore((s) => s.subjects);
  const practice = useStore((s) => s.practice);
  const navigate = useNavigate();

  if (!quiz) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="Kein aktives Quiz"
        description="Starte im Lernmodus ein neues Quiz."
        action={<Button asChild><Link to="/lernen">Zum Lernmodus</Link></Button>}
      />
    );
  }
  if (quiz.kind !== "quiz" && practice) return <Navigate to={`/ueben/${practice.topicId}`} replace />;

  const subject = subjects.find((s) => s.id === quiz.subjectId);
  return (
    <QuizRunner
      title={`Quiz · ${subject?.name ?? ""}`}
      immediateFeedback={false}
      onFinished={(s) => navigate(`/ergebnis/${s.id}`, { replace: true })}
      onCancel={() => navigate("/lernen")}
    />
  );
}
