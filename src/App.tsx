import { Link, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { Compass } from "lucide-react";
import { useStore } from "@/store";
import { AppShell } from "@/components/layout/AppShell";
import { EmptyState } from "@/components/common";
import { Button } from "@/components/ui/button";
import Welcome from "@/pages/Welcome";
import { Pages } from "@/pages/lazy";

export default function App() {
  const initialized = useStore((s) => s.initialized);
  return (
    <>
      <Toaster position="top-right" richColors closeButton toastOptions={{ style: { fontFamily: "inherit" } }} />
      {!initialized ? (
        <Welcome />
      ) : (
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<Pages.Dashboard />} />
            <Route path="faecher" element={<Pages.Subjects />} />
            <Route path="faecher/:subjectId" element={<Pages.SubjectDetail />} />
            <Route path="themen/:topicId" element={<Pages.TopicDetail />} />
            <Route path="analyse" element={<Pages.Analysis />} />
            <Route path="lernen" element={<Pages.LearnMode />} />
            <Route path="quiz" element={<Pages.QuizPage />} />
            <Route path="ergebnis/:sessionId" element={<Pages.ResultPage />} />
            <Route path="ueben/:topicId" element={<Pages.PracticePage />} />
            <Route path="verlauf" element={<Pages.HistoryPage />} />
            <Route path="einstellungen" element={<Pages.SettingsPage />} />
            <Route path="lernzettel/:notesId" element={<Pages.StudyNotesPage />} />
            <Route
              path="*"
              element={
                <EmptyState
                  icon={Compass}
                  title="Seite nicht gefunden"
                  description="Diese Seite existiert nicht oder wurde verschoben."
                  action={
                    <Button asChild>
                      <Link to="/">Zum Dashboard</Link>
                    </Button>
                  }
                />
              }
            />
          </Route>
        </Routes>
      )}
    </>
  );
}
