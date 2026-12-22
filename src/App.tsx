/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProjectProvider } from './context/ProjectContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';

import { HomePage } from './pages/public/HomePage';
import {
  AboutPage,
  ContactPage,
  ExploreExamplesPage,
  FaqPage,
  FeaturesPage,
  HelpCenterPage,
  HowItWorksPage,
  PrivacyPage,
  TermsPage,
} from './pages/public/PublicInfoPages';
import { SignInPage, SignUpPage } from './pages/public/AuthPages';

const DashboardPage = React.lazy(() => import('./pages/studio/DashboardPage').then(m => ({default: m.DashboardPage})));
const CreateStoryPage = React.lazy(() => import('./pages/studio/CreateStoryPage').then(m => ({default: m.CreateStoryPage})));
const DocumentToStoryPage = React.lazy(() => import('./pages/studio/DocumentToStoryPage').then(m => ({default: m.DocumentToStoryPage})));
const StoryEditorPage = React.lazy(() => import('./pages/studio/StoryEditorPage').then(m => ({default: m.StoryEditorPage})));
const StoryboardStudioPage = React.lazy(() => import('./pages/studio/StoryboardStudioPage').then(m => ({default: m.StoryboardStudioPage})));
const ComicCreatorPage = React.lazy(() => import('./pages/studio/ComicCreatorPage').then(m => ({default: m.ComicCreatorPage})));
const StoryImageStudioPage = React.lazy(() => import('./pages/studio/StoryImageStudioPage').then(m => ({default: m.StoryImageStudioPage})));
const TextToAudioStudioPage = React.lazy(() => import('./pages/studio/TextToAudioStudioPage').then(m => ({default: m.TextToAudioStudioPage})));
const FreeAudioGeneratorPage = React.lazy(() => import('./pages/studio/FreeAudioGeneratorPage').then(m => ({default: m.FreeAudioGeneratorPage})));
const VideoStudioPage = React.lazy(() => import('./pages/studio/VideoStudioPage').then(m => ({default: m.VideoStudioPage})));
import {
  AccountProfilePage,
  ApiKeyVaultPage,
  HelpFeedbackPage,
  MyProjectsPage,
  SettingsPage,
  TemplatesPage,
} from './pages/studio/WorkspacePages';
const AdminPanelPage = React.lazy(() => import('./pages/studio/AdminPanelPage').then(m => ({default: m.AdminPanelPage})));

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#070B14] text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/signin" replace />;
  }
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, authReady } = useAuth();
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#070B14] text-sm text-slate-500">
        Checking permissions...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/signin" replace />;
  }
  if (!isAdmin) {
    return <Navigate to="/app" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <ProjectProvider>
              <BrowserRouter>
                <React.Suspense fallback={<div role="status" className="p-6">Opening studio…</div>}>
                <Routes>
                  {/* Public Routes (12 Pages) */}
                  <Route path="/" element={<HomePage />} />
                  <Route path="/features" element={<FeaturesPage />} />
                  <Route path="/how-it-works" element={<HowItWorksPage />} />
                  <Route path="/examples" element={<ExploreExamplesPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/help" element={<HelpCenterPage />} />
                  <Route path="/faq" element={<FaqPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/signin" element={<SignInPage />} />
                  <Route path="/signup" element={<SignUpPage />} />

                  {/* Authenticated Studio Routes (15 Pages + Admin) */}
                  <Route path="/app" element={<RequireAuth><DashboardPage /></RequireAuth>} />
                  <Route path="/app/create" element={<RequireAuth><CreateStoryPage /></RequireAuth>} />
                  <Route path="/app/document-to-story" element={<RequireAuth><DocumentToStoryPage /></RequireAuth>} />
                  <Route path="/app/editor" element={<RequireAuth><StoryEditorPage /></RequireAuth>} />
                  <Route path="/app/storyboard" element={<RequireAuth><StoryboardStudioPage /></RequireAuth>} />
                  <Route path="/app/comic" element={<RequireAuth><ComicCreatorPage /></RequireAuth>} />
                  <Route path="/app/images" element={<RequireAuth><StoryImageStudioPage /></RequireAuth>} />
                  <Route path="/app/audio" element={<RequireAuth><TextToAudioStudioPage /></RequireAuth>} />
                  <Route path="/app/free-audio" element={<RequireAuth><FreeAudioGeneratorPage /></RequireAuth>} />
                  <Route path="/app/video" element={<RequireAuth><VideoStudioPage /></RequireAuth>} />
                  <Route path="/app/projects" element={<RequireAuth><MyProjectsPage /></RequireAuth>} />
                  <Route path="/app/templates" element={<RequireAuth><TemplatesPage /></RequireAuth>} />
                  <Route path="/app/vault" element={<RequireAuth><ApiKeyVaultPage /></RequireAuth>} />
                  <Route path="/app/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
                  <Route path="/app/profile" element={<RequireAuth><AccountProfilePage /></RequireAuth>} />
                  <Route path="/app/help" element={<RequireAuth><HelpFeedbackPage /></RequireAuth>} />
                  <Route path="/app/admin" element={<RequireAdmin><AdminPanelPage /></RequireAdmin>} />

                  {/* Fallback */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
                </React.Suspense>
              </BrowserRouter>
            </ProjectProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
