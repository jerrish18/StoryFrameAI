import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Clapperboard,
  FileText,
  Film,
  FolderKanban,
  Image as ImageIcon,
  KeyRound,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { PublicLayout } from '../../components/PublicLayout';
import { AdSlot } from '../../components/AdSlot';
import { EXPLORE_EXAMPLES } from '../../data/templatesAndExamples';
import { useAuth } from '../../context/AuthContext';

const PREVIEW_TABS = [
  {
    id: 'doc',
    label: 'Document Upload',
    title: 'Extract PDF, DOCX, TXT, or Image Text',
    detail:
      'Drop lecture notes, manuscripts, or scanned pages. Choose Faithful Adaptation to preserve facts or Creative Adaptation for narrative flair.',
    sampleLines: [
      'Source: Marine_Tidal_Engineering.pdf (14 pages extracted)',
      'Mode: Faithful Educational Adaptation · Audience: High School',
      'Output: 4 structured scenes + narration script + study summary',
    ],
  },
  {
    id: 'story',
    label: 'Story Generation',
    title: 'Structured Plot Arcs & Character Continuity',
    detail:
      'Generate beginning, main events, climax, ending, reusable character notes, and scene-by-scene narration prompts.',
    sampleLines: [
      'Title: The Floating Isles of Lantern Light',
      'Characters: Lyra (Cartographer) · Rowan (Beacon Keeper)',
      'Export Formats: TXT · PDF · DOCX · Version Snapshots',
    ],
  },
  {
    id: 'comic',
    label: 'Comic Frames',
    title: 'Multi-Page Layouts & Speech Bubbles',
    detail:
      'Arrange 2 to 6 panels per page across manga, cartoon, watercolor, or graphic novel styles with printable PDF and PNG output.',
    sampleLines: [
      'Page 1 · 4-Panel Grid · Style: Sci-Fi Graphic Novel',
      'Panel 2 Dialogue: "Control, are you seeing that pulse along Ring Four?"',
      'Export: High-DPI Printable PDF & PNG Pages',
    ],
  },
  {
    id: 'images',
    label: 'AI Images',
    title: 'Bring Your Own Image Models + Canvas Editor',
    detail:
      'Connect Hugging Face, Cloudflare Workers AI, or Gemini image keys in the Vault—or upload and crop, resize, rotate, and adjust artwork locally.',
    sampleLines: [
      'Active Registry: FLUX.1 Schnell · SDXL · Gemini Image (BYOK)',
      'Built-in Editor: Crop · Resize · Rotate · Flip · Brightness/Contrast',
      'Downloads: PNG · JPEG · WebP',
    ],
  },
  {
    id: 'audio',
    label: 'Audio Controls',
    title: 'Capability-Verified Text-to-Speech',
    detail:
      'Pick a TTS model first, choose from only its supported languages and voices, preview WAV audio, and download cleanly.',
    sampleLines: [
      'Model: Gemini 3.8 Flash TTS (Multi-Speaker Screenplay)',
      'Language: en-US · Voices: Kore (Female) & Puck (Male)',
      'Output: 24kHz RIFF WAV Audio with Safe Long-Text Chunking',
    ],
  },
  {
    id: 'video',
    label: 'Video Preview',
    title: 'Real Narrated Slideshow Video Composition',
    detail:
      'Combine scene images, transitions, text overlays, captions, TTS narration, and user-uploaded background music into 16:9, 9:16, or 1:1 video.',
    sampleLines: [
      'Timeline: 5 Scenes · 00:34 total duration · Fade transitions',
      'Audio Mix: Narration Track (100%) + Background Score (25%)',
      'Export: Browser Canvas + Web Audio Video Rendering',
    ],
  },
];

const HOME_FAQS = [
  {
    q: 'Is StoryFrame AI really free to use?',
    a: 'Yes. Core story writing, document extraction, storyboarding, comic layout, canvas editing, and video composition stay free with no mandatory subscription. Google AI Studio defaults work out of the box, and you can connect 10+ free-tier providers including Groq, OpenRouter, NVIDIA NIM, Cloudflare Workers AI, Cohere, Mistral AI, Z.AI, Pollinations.ai, GitHub Models, and Hugging Face with visible limit meters.',
  },
  {
    q: 'How does Bring Your Own Key (BYOK) work securely?',
    a: 'Keys entered in the API Key Vault are sent over HTTPS to our backend, encrypted in memory for your session, and never saved in raw form to the database or sent back to your browser. You pay your chosen AI provider directly for your own usage.',
  },
  {
    q: 'Does Document to Story invent facts from study guides or reports?',
    a: 'No when you pick Faithful Adaptation. That mode instructs the AI adapter to preserve names, dates, and factual meaning directly from your extracted PDF, DOCX, or image text.',
  },
];

export function HomePage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState(PREVIEW_TABS[0].id);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const currentPreview = PREVIEW_TABS.find((t) => t.id === activeTab) || PREVIEW_TABS[0];

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-cyan-600 dark:text-cyan-400 tracking-wide">
              Free Creative Studio · Bring Your Own AI Keys Anytime
            </p>
            <h1 className="mt-3 text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-slate-900 dark:text-white [text-wrap:balance]">
              Turn Any Idea Into a Story.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Transform documents, text and imagination into illustrated stories, comics, narrated audio and videos.
            </p>
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400 max-w-xl">
              Create stories, comics, images, audio and videos in one place. Start for free. Bring your own AI API keys whenever you want.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to={user ? '/app' : '/signup'}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
              >
                <span>Start Creating Free</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/features"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg border border-slate-300 dark:border-[#242B3D] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1C2232] transition-colors whitespace-nowrap"
              >
                Explore Features
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full rounded-2xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] overflow-hidden flex flex-col">
              <div className="relative aspect-16/10 bg-slate-900 overflow-hidden">
                <img
                  src="/src/assets/images/hero_storyframe_studio_1797864816700.jpg"
                  alt="StoryFrame AI workspace combining storyboarding, sketching, and film frames"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F19]/85 via-[#0B0F19]/20 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-slate-200">
                  <span>Unified Story, Comic, Audio & Video Pipeline</span>
                  <span className="font-mono-num text-cyan-300">PDF · DOCX · TXT · OCR</span>
                </div>
              </div>

              {/* Interactive Product Preview Tabs */}
              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-[#242B3D] pb-3">
                  {PREVIEW_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        activeTab === tab.id
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1C2232]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="mt-4">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {currentPreview.title}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {currentPreview.detail}
                  </p>
                  <div className="mt-3 space-y-1.5 font-mono-num text-xs text-slate-700 dark:text-cyan-200/90 bg-slate-100 dark:bg-[#0B0F19] rounded-lg p-3 border border-slate-200 dark:border-[#242B3D]">
                    {currentPreview.sampleLines.map((line) => (
                      <div key={line} className="truncate">
                        {line}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* A. How It Works */}
      <section className="border-t border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#10141F] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              From raw idea or document to finished video in five steps
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Move smoothly across every stage without losing your characters, tone, or source facts.
            </p>
          </div>
          <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-5 gap-6">
            {[
              { num: '01', title: 'Upload or enter an idea', body: 'Import PDF, DOCX, TXT, or an image for OCR—or write a quick story prompt.' },
              { num: '02', title: 'Generate a story', body: 'Choose faithful adaptation or creative storytelling with scene breakdowns.' },
              { num: '03', title: 'Create scenes & art', body: 'Refine storyboard shots, comic panels, and scene illustrations.' },
              { num: '04', title: 'Add narration', body: 'Synthesize voiceover with verified model, language, and voice controls.' },
              { num: '05', title: 'Export and share', body: 'Download TXT, PDF, DOCX, PNG pages, WAV audio, or narrated video.' },
            ].map((step) => (
              <div
                key={step.num}
                className="rounded-xl border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#141925] p-5"
              >
                <div className="font-mono-num text-xs font-semibold text-indigo-600 dark:text-cyan-400">
                  {step.num}
                </div>
                <h3 className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* B. Features Bento Grid */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Eight integrated studios in one workspace
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Built for students, teachers, writers, comic artists, marketers, and everyday storytellers.
            </p>
          </div>
          <Link to="/features" className="text-sm font-semibold text-blue-600 dark:text-cyan-400 hover:underline whitespace-nowrap">
            View all capabilities
          </Link>
        </div>

        <div className="mt-10 grid md:grid-cols-3 gap-5">
          {[
            { icon: FileText, span: 'md:col-span-2', title: 'Document to Story Engine', desc: 'Parse PDF, DOCX, TXT, and text images. Toggle between Faithful Adaptation (no invented facts) and Creative Adaptation across 12 genres.' },
            { icon: Sparkles, span: '', title: 'AI Story Generator', desc: 'Draft titles, character profiles, plot arcs, scripts, and illustration prompts with section-level regeneration.' },
            { icon: Clapperboard, span: '', title: 'Storyboard Studio', desc: 'Reorder scenes, edit camera angles, track character continuity, and set per-scene durations.' },
            { icon: BookOpen, span: 'md:col-span-2', title: 'Comic Creator', desc: 'Build 2- to 6-panel comic pages in Manga, Watercolor, Anime-inspired, or Western styles with speech bubbles and printable PDF export.' },
            { icon: ImageIcon, span: '', title: 'Story Image Studio', desc: 'Generate art with BYOK providers or upload and crop, resize, rotate, flip, and tune images locally.' },
            { icon: Volume2, span: '', title: 'Text-to-Audio Studio', desc: 'Dynamic Model -> Language -> Voice selection with single- and dual-speaker WAV synthesis.' },
            { icon: Film, span: '', title: 'Video Studio', desc: 'Assemble scene images, captions, transitions, TTS narration, and custom background music into downloadable video.' },
            { icon: FolderKanban, span: 'md:col-span-2', title: 'Project Library & BYOK API Key Vault', desc: 'Cloud-synced projects with version history alongside encrypted BYOK support for 10+ free-tier AI providers (Groq, Google AI Studio, OpenRouter, NVIDIA NIM, Cloudflare, Cohere, Mistral, Z.AI, Pollinations, GitHub Models & Hugging Face) with live quota progress meters.' },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className={`${feat.span} rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6 flex flex-col justify-between`}
              >
                <div>
                  <Icon className="w-5 h-5 text-indigo-600 dark:text-cyan-400" />
                  <h3 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
                    {feat.title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {feat.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* C. Example Projects */}
      <section className="border-t border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#10141F] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                Explore Example Projects
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Sample demonstrations created to illustrate StoryFrame AI formats—not customer testimonials.
              </p>
            </div>
            <Link to="/examples" className="text-sm font-semibold text-blue-600 dark:text-cyan-400 hover:underline whitespace-nowrap">
              Browse all examples
            </Link>
          </div>

          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {EXPLORE_EXAMPLES.slice(0, 3).map((ex) => (
              <Link
                key={ex.id}
                to="/examples"
                className="group rounded-xl border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#141925] overflow-hidden flex flex-col"
              >
                <div className="aspect-4/3 bg-slate-900 overflow-hidden">
                  <img
                    src={ex.imageUrl}
                    alt={ex.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {ex.label} · {ex.category} · {ex.format}
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
                    {ex.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex-1">
                    {ex.description}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* D. Free and BYOK Explanation */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6">
        <div className="rounded-2xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6 sm:p-10 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-cyan-400">
              <KeyRound className="w-4 h-4" />
              <span>Free Core Platform + Bring Your Own Key</span>
            </div>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Zero mandatory subscriptions. Honest AI limits.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Story writing, document extraction, storyboarding, comic layout, and Text-to-Speech work immediately via supported server tiers (subject to fair rate limits). Whenever you want extra free-tier capacity or different models, connect Groq, OpenRouter, NVIDIA NIM, Cloudflare Workers AI, Cohere, Mistral AI, Z.AI, Pollinations.ai, GitHub Models, or Hugging Face with live header and app-tracked limit meters—you pay providers directly, with no platform markup.
            </p>
          </div>
          <div className="lg:col-span-5 space-y-3 text-sm text-slate-700 dark:text-slate-300">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-[#242B3D]">
              <div className="font-semibold text-slate-900 dark:text-white">What stays free</div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Every studio, editor, project save, and TXT / PDF / DOCX / PNG / WAV / Video export.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-[#242B3D]">
              <div className="font-semibold text-slate-900 dark:text-white">How we sustain the platform</div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Non-intrusive clearly labeled placements, disclosed affiliates, sponsorships, and optional school/business licensing.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* E. FAQ */}
      <section className="border-t border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#10141F] py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white text-center">
            Frequently Asked Questions
          </h2>
          <div className="mt-8 space-y-3">
            {HOME_FAQS.map((item, idx) => {
              const open = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-xl border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#141925]"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    <span>{item.q}</span>
                    <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
                  </button>
                  {open && (
                    <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-6 text-center">
            <Link to="/faq" className="text-sm font-medium text-blue-600 dark:text-cyan-400 hover:underline">
              Read full FAQ
            </Link>
          </div>
          <div className="mt-10">
            <AdSlot />
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
