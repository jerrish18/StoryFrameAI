import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ChevronDown, Search } from 'lucide-react';
import { PublicLayout } from '../../components/PublicLayout';
import { EXPLORE_EXAMPLES, STARTER_TEMPLATES } from '../../data/templatesAndExamples';
import { useAuth } from '../../context/AuthContext';
import { useProjects } from '../../context/ProjectContext';
import { useToast } from '../../context/ToastContext';
import { apiRequest } from '../../lib/apiClient';

export function FeaturesPage() {
  const features = [
    {
      title: 'Document to Story Engine',
      summary: 'Extract text from PDF, DOCX, TXT, or images containing text using PDF.js, Mammoth, and multimodal OCR.',
      bullets: [
        'Faithful Adaptation mode preserves source facts without inventing details',
        '12 narrative genres including Educational, Documentary, Children’s, and Mystery',
        'Outputs plot arc, characters, narration script, and scene prompts',
      ],
    },
    {
      title: 'AI Story Generator & Editor',
      summary: 'Turn short prompts into full multi-scene drafts with section-level regenerate, expand, shorten, and version snapshots.',
      bullets: [
        'Customizable audience, language, tone, character count, and desired ending',
        'Export cleanly to TXT, PDF, and DOCX',
      ],
    },
    {
      title: 'Storyboard Studio & Comic Creator',
      summary: 'Convert stories into visual shot cards or 2- to 6-panel comic pages with speech bubbles and captions.',
      bullets: [
        'Reorder scenes and panels, track character continuity, upload custom art',
        'Export comic pages as printable PDF or PNG images',
      ],
    },
    {
      title: 'Story Image, Text-to-Audio & Video Studios',
      summary: 'Bring your own image providers or edit artwork locally, generate capability-verified WAV speech, and render real narrated videos.',
      bullets: [
        'TTS cascades strictly from Model -> Supported Languages -> Supported Voices',
        'Video compositor mixes scene images, transitions, captions, voiceover, and background music',
      ],
    },
  ];

  return (
    <PublicLayout>
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
          Every studio you need, working together
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-300 max-w-2xl">
          Start from a document, an outline, or a single idea and move across writing, visual planning, illustration, audio, and video export.
        </p>
        <div className="mt-10 grid md:grid-cols-2 gap-6">
          {features.map((f) => (
            <div key={f.title} className="rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{f.title}</h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{f.summary}</p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700 dark:text-slate-200">
                {f.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}

export function HowItWorksPage() {
  const steps = [
    {
      num: '01',
      title: 'Upload a document or enter an idea',
      desc: 'Import PDFs, Word documents (.docx), text files, or photos of printed pages. Review and edit the extracted text before generating anything.',
    },
    {
      num: '02',
      title: 'Generate a structured story',
      desc: 'Pick Faithful or Creative adaptation, genre, length, target audience, language, and number of scenes. StoryFrame AI builds the story body, characters, and scene scripts.',
    },
    {
      num: '03',
      title: 'Design storyboard scenes & comic pages',
      desc: 'Adjust camera angles, reorder scenes, create multi-panel comic layouts with speech bubbles, and attach custom or AI-generated illustrations.',
    },
    {
      num: '04',
      title: 'Synthesize verified narration audio',
      desc: 'Select a TTS model first, pick from its supported languages and voices (single or multi-speaker), preview playback, and save WAV narration.',
    },
    {
      num: '05',
      title: 'Compose and export your project',
      desc: 'Mix images, overlays, captions, narration, and background music in the Video Studio, or download documents as TXT, PDF, DOCX, PNG, or WAV.',
    },
  ];

  return (
    <PublicLayout>
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-14">
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
          How StoryFrame AI Works
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
          One unified project format powers your written script, visual panels, audio track, and final video.
        </p>
        <div className="mt-10 space-y-5">
          {steps.map((s) => (
            <div key={s.num} className="rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6 flex gap-5">
              <div className="font-mono-num text-lg font-bold text-indigo-600 dark:text-cyan-400 shrink-0">
                {s.num}
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{s.title}</h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-10">
          <Link
            to="/signup"
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500"
          >
            <span>Start Creating Free</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </PublicLayout>
  );
}

export function ExploreExamplesPage() {
  const { user } = useAuth();
  const { createAndSelectProject } = useProjects();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState(EXPLORE_EXAMPLES[0].id);

  const activeExample = EXPLORE_EXAMPLES.find((e) => e.id === selectedId) || EXPLORE_EXAMPLES[0];

  const handleUseExample = async (templateId: string) => {
    if (!user) {
      navigate('/signup');
      return;
    }
    const tpl = STARTER_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    await createAndSelectProject({
      title: tpl.title,
      type: tpl.type,
      summary: tpl.summary,
      style: tpl.style,
      tone: tpl.tone,
      audience: tpl.audience,
      language: 'English',
      storyBody: tpl.storyBody,
      scenes: tpl.scenes,
      characters: [],
      comicPages: [],
    });
    notify('Sample project copied into your workspace.', 'success');
    navigate('/app/editor');
  };

  return (
    <PublicLayout>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="max-w-2xl">
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
            Explore Example Projects
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-300">
            All samples below are illustrative example projects built to demonstrate formats across stories, comics, education, and documentary scripts.
          </p>
        </div>

        <div className="mt-10 grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-5">
            {EXPLORE_EXAMPLES.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => setSelectedId(ex.id)}
                className={`text-left rounded-xl border overflow-hidden transition-colors bg-white dark:bg-[#141925] ${
                  selectedId === ex.id
                    ? 'border-indigo-500 ring-1 ring-indigo-500'
                    : 'border-slate-200 dark:border-[#242B3D] hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div className="aspect-4/3 bg-slate-900">
                  <img src={ex.imageUrl} alt={ex.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </div>
                <div className="p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {ex.label} · {ex.format}
                  </div>
                  <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">{ex.title}</h2>
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-5">
            <div className="sticky top-24 rounded-2xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6">
              <div className="text-xs font-medium text-cyan-600 dark:text-cyan-400">
                {activeExample.label} · {activeExample.category}
              </div>
              <h2 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {activeExample.title}
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{activeExample.description}</p>
              <div className="mt-5 p-4 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-[#242B3D] text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {activeExample.sampleExcerpt}
              </div>
              <button
                type="button"
                onClick={() => void handleUseExample(activeExample.templateId)}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500"
              >
                <span>{user ? 'Open Editable Copy in Studio' : 'Sign Up Free to Remix Example'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

export function AboutPage() {
  return (
    <PublicLayout>
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-14 space-y-8">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
            About StoryFrame AI
          </h1>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            StoryFrame AI was designed around a straightforward idea: everyone—from classroom teachers and students to independent authors and small teams—should be able to turn written documents and ideas into visual, narrated stories without hitting a mandatory paywall.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Keep the Core Platform Free</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              We never lock writing, storyboarding, comic layout, or exports behind paid tiers. Revenue comes from transparent, non-disruptive sponsorships, disclosed affiliates, and optional team or school licensing.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Education & Organization Licensing</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Schools, libraries, and creative agencies looking for custom branding, shared team templates, or private deployments can reach out via our Contact page.
            </p>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

export function HelpCenterPage() {
  const [queryText, setQueryText] = useState('');
  const articles = [
    {
      title: 'Converting PDFs, Word Documents, and Scanned Images',
      body: 'Upload PDFs (with selectable text), .docx files, .txt files, or PNG/JPEG/WebP images in Document to Story. Enable Faithful Adaptation to prevent the model from inventing facts.',
    },
    {
      title: 'Adding & Verifying Keys in the API Key Vault',
      body: 'Open API Key Vault (or click Connect Key from any studio model picker) to add keys for Groq, Google AI Studio, OpenRouter, NVIDIA NIM, Cloudflare Workers AI, Cohere, Mistral AI, Z.AI, Pollinations.ai, GitHub Models, or Hugging Face. Keys are encrypted server-side and never returned to the browser.',
    },
    {
      title: 'Choosing Text-to-Speech Languages & Voices',
      body: 'Select your TTS model first. StoryFrame AI dynamically filters available languages and voices based on verified model capabilities so you never hit an unsupported voice error.',
    },
    {
      title: 'Rendering & Downloading Narrated Videos',
      body: 'Ensure your storyboard scenes have durations and artwork or color frames. Add narration from Text-to-Audio or upload background music, then click Render & Export in Video Studio.',
    },
  ];
  const filtered = articles.filter(
    (a) =>
      a.title.toLowerCase().includes(queryText.toLowerCase()) ||
      a.body.toLowerCase().includes(queryText.toLowerCase()),
  );

  return (
    <PublicLayout>
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-14">
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">Help Center</h1>
        <div className="mt-6 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search guides (PDF, BYOK vault, TTS voices, video export)..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div className="mt-8 space-y-4">
          {filtered.map((a) => (
            <div key={a.title} className="rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{a.title}</h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{a.body}</p>
            </div>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}

export function FaqPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const faqs = [
    {
      q: 'What AI providers can I use in StoryFrame AI?',
      a: 'Google AI Studio (Gemini) works out of the box for story generation, OCR, and Text-to-Speech. You can also connect 10 additional free-tier providers: Groq, OpenRouter, NVIDIA NIM, Cloudflare Workers AI, Cohere, Mistral AI, Z.AI (GLM), Pollinations.ai, GitHub Models, and Hugging Face Inference.',
    },
    {
      q: 'Are free providers unlimited?',
      a: 'No. Every free endpoint has rate, request, token, or neuron limits. StoryFrame AI shows live remaining quotas from provider headers whenever available and tracks your app-side usage meters clearly for all other providers.',
    },
    {
      q: 'Where are my generated images, audio files, and drafts stored?',
      a: 'Project text, scenes, and settings sync to your private Cloud Firestore workspace. Large binary media (images, WAV audio, background music, and video) are stored locally in your browser IndexedDB for speed and zero storage fees.',
    },
    {
      q: 'Can I delete my projects and account permanently?',
      a: 'Yes. Account Profile includes a Delete Account action that removes your Firestore profile, private projects, and server-side encrypted vault keys.',
    },
  ];

  return (
    <PublicLayout>
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
          Frequently Asked Questions
        </h1>
        <div className="mt-8 space-y-3">
          {faqs.map((f, idx) => {
            const open = openIdx === idx;
            return (
              <div key={f.q} className="rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925]">
                <button
                  type="button"
                  onClick={() => setOpenIdx(open ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 text-sm font-semibold text-slate-900 dark:text-white"
                >
                  <span>{f.q}</span>
                  <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{f.a}</div>}
              </div>
            );
          })}
        </div>
      </section>
    </PublicLayout>
  );
}

export function PrivacyPage() {
  return (
    <PublicLayout>
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Privacy Policy</h1>
        <p>StoryFrame AI collects only the information needed to authenticate your account and store your creative projects.</p>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white pt-2">1. Account & Project Isolation</h2>
        <p>Your projects, stories, and scenes are stored in Firestore with strict owner-only access rules. Email addresses are isolated in a private subcollection readable only by you and authorized administrators.</p>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white pt-2">2. BYOK API Keys</h2>
        <p>API keys submitted to the API Key Vault are encrypted on our server using AES-256-GCM, are never saved in raw form to Firestore, are never returned to the browser, and are never shared across users or visible in the Admin Panel.</p>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white pt-2">3. Deletion Rights</h2>
        <p>You can delete any individual project or permanently delete your entire account and all associated data from Account Profile at any time.</p>
      </section>
    </PublicLayout>
  );
}

export function TermsPage() {
  return (
    <PublicLayout>
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Terms of Service</h1>
        <p>By using StoryFrame AI, you retain ownership of your original uploaded documents, stories, and exported media subject to the terms of the AI providers you choose to invoke.</p>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white pt-2">1. Acceptable Use & Safety</h2>
        <p>Do not upload malicious files, attempt to bypass rate limits, or generate illegal, abusive, or infringing content. Respect copyrighted works and living artists.</p>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white pt-2">2. Third-Party Providers (BYOK)</h2>
        <p>When using your own API keys for Groq, Google AI Studio, OpenRouter, NVIDIA NIM, Cloudflare Workers AI, Cohere, Mistral AI, Z.AI, Pollinations.ai, GitHub Models, or Hugging Face, you are responsible for complying with those providers’ acceptable use policies and billing terms.</p>
      </section>
    </PublicLayout>
  );
}

export function ContactPage() {
  const { notify } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('General Support');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentId, setSentId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<{ ok: boolean; id: string }>('/api/contact', {
        method: 'POST',
        requireAuthToken: false,
        body: { name, email, topic, message },
      });
      setSentId(res.id);
      setName('');
      setEmail('');
      setMessage('');
      notify('Message received. Thank you for reaching out.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send message.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <section className="max-w-2xl mx-auto px-4 sm:px-6 py-14">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Contact StoryFrame AI</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Questions about support, school deployments, agency licensing, or sponsorship partnerships? Send us a note.
        </p>

        {sentId ? (
          <div className="mt-8 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Message Sent</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Reference ID: <span className="font-mono-num">{sentId}</span>
            </p>
            <button
              type="button"
              onClick={() => setSentId(null)}
              className="mt-4 px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white"
            >
              Send another inquiry
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-8 space-y-4 rounded-2xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Name</label>
              <input
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Topic</label>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              >
                <option>General Support</option>
                <option>Education / School Licensing</option>
                <option>Business / Agency Licensing</option>
                <option>Sponsorship / Affiliate</option>
                <option>Privacy / Data Request</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Message</label>
              <textarea
                required
                minLength={10}
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {submitting ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        )}
      </section>
    </PublicLayout>
  );
}
