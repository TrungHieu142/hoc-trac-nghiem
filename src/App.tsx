import { lazy, Suspense, useEffect } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { SettingsProvider } from './lib/settings';
import { seedIfFirstRun } from './db/seed';
import { autoInstallLibrary } from './lib/library';
import { requestPersist } from './lib/backup';
import HomePage from './features/home/HomePage';

const StudyPage = lazy(() => import('./features/study/StudyPage'));
const ExamPage = lazy(() => import('./features/study/ExamPage'));
const BrowsePage = lazy(() => import('./features/study/BrowsePage'));
const ImportPage = lazy(() => import('./features/import/ImportPage'));
const QuestionsPage = lazy(() => import('./features/manage/QuestionsPage'));
const DecksPage = lazy(() => import('./features/manage/DecksPage'));
const StatsPage = lazy(() => import('./features/stats/StatsPage'));
const SettingsPage = lazy(() => import('./features/settings/SettingsPage'));

function Loading() {
  return <div className="grid min-h-[50vh] place-items-center text-slate-500">Đang tải...</div>;
}

export default function App() {
  useEffect(() => {
    seedIfFirstRun()
      .then(autoInstallLibrary)
      .catch(console.error);
    requestPersist();
  }, []);
  return (
    <SettingsProvider>
      <HashRouter>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/study" element={<StudyPage />} />
            <Route path="/exam" element={<ExamPage />} />
            <Route path="/browse" element={<BrowsePage />} />
            <Route element={<Layout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/import" element={<ImportPage />} />
              <Route path="/questions" element={<QuestionsPage />} />
              <Route path="/decks" element={<DecksPage />} />
              <Route path="/stats" element={<StatsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Routes>
        </Suspense>
      </HashRouter>
    </SettingsProvider>
  );
}
