import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Sparkles } from 'lucide-react';
import { StudioLayout } from '../../components/StudioLayout';
import { VideoStepSwitcher } from '../../components/VideoStepSwitcher';
import { ModelSelectWithQuota } from '../../components/ModelSelectWithQuota';
import { useAuth } from '../../context/AuthContext';
import { useProjects } from '../../context/ProjectContext';
import { useToast } from '../../context/ToastContext';
import { makeModelKey, parseModelKey, useProviderData } from '../../hooks/useProviderData';
import { apiRequest } from '../../lib/apiClient';
import type { QuotaSnapshot, SceneItem } from '../../types/storyframe';

const GENRES = [
  'Adventure',
  'Fantasy',
  'Mystery',
  'Horror',
  'Romance',
  'Comedy',
  'Educational',
  'Historical',
  'Science fiction',
  "Children's story",
  'Documentary',
  'Inspirational',
];

export function CreateStoryPage() {
  const { profile } = useAuth();
  const { createAndSelectProject } = useProjects();
  const { notify } = useToast();
  const navigate = useNavigate();

  const {
    providers,
    models,
    vaultStatuses,
    usageSnapshots,
    updateVaultStatus,
    updateQuotaSnapshot,
  } = useProviderData();

  const [selectedModelKey, setSelectedModelKey] = useState(makeModelKey('gemini', 'gemini-helium'));
  const [idea, setIdea] = useState('');
  const [genre, setGenre] = useState('Adventure');
  const [language, setLanguage] = useState('English');
  const [audience, setAudience] = useState('General');
  const [profileSynced, setProfileSynced] = useState(false);
  const [tone, setTone] = useState('Vivid & Engaging');
  const [length, setLength] = useState<'Short' | 'Medium' | 'Long' | 'Custom'>('Medium');
  const [customWordCount, setCustomWordCount] = useState(800);
  const [mainCharacter, setMainCharacter] = useState('');
  const [setting, setSetting] = useState('');
  const [desiredEnding, setDesiredEnding] = useState('');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [sceneCount, setSceneCount] = useState(5);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (profile && !profileSynced) {
      if (profile.defaultLanguage) setLanguage(profile.defaultLanguage);
      if (profile.defaultAudience) setAudience(profile.defaultAudience);
      setProfileSynced(true);
    }
  }, [profile, profileSynced]);

  const textModels = models.filter((m) => m.task === 'text');
  const parsedSelection = parseModelKey(selectedModelKey);
  const activeModel =
    textModels.find((m) => m.provider === parsedSelection.provider && m.id === parsedSelection.modelId) ||
    textModels[0];
  const supportedLangs = activeModel?.supportedLanguages || [{ code: 'English', label: 'English' }];

  useEffect(() => {
    if (supportedLangs.length && !supportedLangs.some((l) => l.code === language)) {
      setLanguage(supportedLangs[0].code);
    }
  }, [selectedModelKey, supportedLangs, language]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idea.trim()) return;
    setGenerating(true);
    setErrorMsg('');
    try {
      const provider = activeModel?.provider || parsedSelection.provider;
      const modelId = activeModel?.id || parsedSelection.modelId;

      const result = await apiRequest<{
        title: string;
        summary: string;
        setting: string;
        characters: Array<{ name: string; role: string; visualDescription: string }>;
        beginning: string;
        mainEvents: string;
        climax: string;
        ending: string;
        storyBody: string;
        narrationScript: string;
        scenes: Array<Omit<SceneItem, 'id'>>;
        providerMeta: { provider: string; model: string; usedByok?: boolean };
        quota?: QuotaSnapshot;
      }>('/api/ai/story', {
        method: 'POST',
        body: {
          idea,
          style: genre,
          length,
          customWordCount: length === 'Custom' ? customWordCount : undefined,
          audience,
          language,
          tone,
          sceneCount,
          characterCount: 4,
          narrationStyle: 'Storyteller',
          mainCharacter,
          setting,
          desiredEnding,
          additionalInstructions,
          provider,
          model: modelId,
        },
      });

      updateQuotaSnapshot(result.quota);

      const scenesWithIds: SceneItem[] = (result.scenes || []).map((s, idx) => ({
        ...s,
        id: `sc_${Date.now()}_${idx + 1}`,
      }));

      await createAndSelectProject({
        title: result.title,
        type: 'story',
        summary: result.summary,
        style: genre,
        tone,
        audience,
        language,
        narrationStyle: 'Storyteller',
        beginning: result.beginning,
        mainEvents: result.mainEvents,
        climax: result.climax,
        ending: result.ending,
        storyBody: result.storyBody,
        characters: result.characters || [],
        scenes: scenesWithIds,
        providerMeta: result.providerMeta,
      });

      notify('Story generated and saved to your Video workspace.', 'success');
      navigate('/app/video/edit');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Story generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <StudioLayout title="Video — Story" domain="video">
      <div className="max-w-4xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Create Video Story</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Turn an idea into a complete script, character sheets, narration text, and storyboard scenes.
            </p>
          </div>
          <VideoStepSwitcher group="story" />
        </div>

        {errorMsg && (
          <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-sm text-rose-700 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={handleGenerate}
          className="rounded-2xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6 space-y-5"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Story Idea or Premise
            </label>
            <textarea
              required
              rows={4}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              placeholder="Example: A clockmaker's apprentice discovers a brass pocket watch that pauses rainstorms for sixty seconds..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
            />
          </div>

          <ModelSelectWithQuota
            label="AI Provider & Model"
            task="text"
            models={models}
            providers={providers}
            vaultStatuses={vaultStatuses}
            usageSnapshots={usageSnapshots}
            value={selectedModelKey}
            onChange={setSelectedModelKey}
            onConnected={(status, quota) => {
              updateVaultStatus(status);
              updateQuotaSnapshot(quota);
            }}
          />

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Genre / Style
              </label>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              >
                {GENRES.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              >
                {supportedLangs.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Story Length
              </label>
              <select
                value={length}
                onChange={(e) => setLength(e.target.value as 'Short' | 'Medium' | 'Long' | 'Custom')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              >
                <option value="Short">Short (~450 words)</option>
                <option value="Medium">Medium (~900 words)</option>
                <option value="Long">Long (~1,600 words)</option>
                <option value="Custom">Custom word count</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Target Audience
              </label>
              <input
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Tone
              </label>
              <input
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Number of Scenes ({sceneCount})
              </label>
              <input
                type="range"
                min={2}
                max={12}
                value={sceneCount}
                onChange={(e) => setSceneCount(Number(e.target.value))}
                className="w-full accent-indigo-600 mt-2"
              />
            </div>
          </div>

          {length === 'Custom' && (
            <div className="max-w-xs">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Custom Word Count
              </label>
              <input
                type="number"
                min={200}
                max={3000}
                value={customWordCount}
                onChange={(e) => setCustomWordCount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white font-mono-num"
              />
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Main Character (optional)
              </label>
              <input
                value={mainCharacter}
                onChange={(e) => setMainCharacter(e.target.value)}
                placeholder="Name, age, defining trait..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Setting (optional)
              </label>
              <input
                value={setting}
                onChange={(e) => setSetting(e.target.value)}
                placeholder="Time period, place, atmosphere..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Desired Ending (optional)
              </label>
              <input
                value={desiredEnding}
                onChange={(e) => setDesiredEnding(e.target.value)}
                placeholder="Hopeful, bittersweet, twist..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Additional Instructions (optional)
            </label>
            <input
              value={additionalInstructions}
              onChange={(e) => setAdditionalInstructions(e.target.value)}
              placeholder="Include dialogue cues, avoid violence, focus on visual imagery..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{generating ? 'Generating Story & Scenes...' : 'Generate Story'}</span>
          </button>
        </form>
      </div>
    </StudioLayout>
  );
}
