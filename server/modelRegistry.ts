export const PROVIDER_IDS = [
  'gemini',
  'groq',
  'openrouter',
  'nvidia',
  'cloudflare',
  'cohere',
  'mistral',
  'zai',
  'pollinations',
  'github',
  'huggingface',
] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];
export type TaskType = 'text' | 'ocr' | 'image' | 'tts';
export type QuotaWindowType = 'rpm' | 'rpd' | 'monthly' | 'neurons_daily' | 'tpm' | 'custom';

export interface VoiceOption {
  id: string;
  label: string;
  gender: 'Male' | 'Female' | 'Neutral';
  tone: string;
  languages: string[];
}

export interface LanguageOption {
  code: string;
  label: string;
}

export interface ProviderLimitSpec {
  windowType: QuotaWindowType;
  windowLabel: string;
  unit: string;
  defaultLimit: number | null;
  rpmLimit?: number | null;
  rpdLimit?: number | null;
  monthlyLimit?: number | null;
  tpmLimit?: number | null;
  dailyNeuronsLimit?: number | null;
  supportsLiveHeaders: boolean;
  summary: string;
}

export interface ModelCapability {
  id: string;
  provider: ProviderId;
  providerName: string;
  label: string;
  task: TaskType;
  description: string;
  freeTierAvailable: boolean;
  requiresUserKey: boolean;
  optionalKey?: boolean;
  billingNote: string;
  availability: 'available' | 'byok_required' | 'optional_key';
  contextLimit?: string;
  supportedLanguages: LanguageOption[];
  supportedVoices?: VoiceOption[];
  supportsMultiSpeaker?: boolean;
  supportedOutputFormats?: string[];
  supportedAspectRatios?: string[];
  supportedResolutions?: string[];
  lastVerified: string;
}

export interface ProviderMetadata {
  id: ProviderId;
  name: string;
  shortName: string;
  categoryLabels: string[];
  requiresAccountId: boolean;
  optionalKey?: boolean;
  keyPlaceholder: string;
  keyPortalUrl: string;
  docsUrl: string;
  freeTierSummary: string;
  billingNotice: string;
  limitSpec: ProviderLimitSpec;
}

const LAST_VERIFIED = '2026-12-21';

export const PROVIDERS: ProviderMetadata[] = [
  {
    id: 'gemini',
    name: 'Google AI Studio',
    shortName: 'Gemini',
    categoryLabels: ['Text & Story', 'Document OCR', 'Text-to-Speech', 'Image Generation (BYOK)'],
    requiresAccountId: false,
    keyPlaceholder: 'AIza...',
    keyPortalUrl: 'https://aistudio.google.com/apikey',
    docsUrl: 'https://ai.google.dev/',
    freeTierSummary:
      'Varies by model. Story generation, document OCR, and Text-to-Speech run out of the box via the platform server default; add your own key for higher personal quotas or image models.',
    billingNotice: 'BYOK Gemini keys follow your own Google AI Studio tier or billing account.',
    limitSpec: {
      windowType: 'rpd',
      windowLabel: 'Daily requests',
      unit: 'req',
      defaultLimit: null,
      supportsLiveHeaders: false,
      summary: 'Varies by model',
    },
  },
  {
    id: 'groq',
    name: 'Groq',
    shortName: 'Groq',
    categoryLabels: ['Text & Story'],
    requiresAccountId: false,
    keyPlaceholder: 'gsk_...',
    keyPortalUrl: 'https://console.groq.com/keys',
    docsUrl: 'https://console.groq.com/docs/rate-limits',
    freeTierSummary:
      'Free tier provides ultra-fast inference with roughly 30 requests/min and 1,000 requests/day per model (limits vary by model).',
    billingNotice: 'Usage beyond free-tier allowances is billed by Groq directly.',
    limitSpec: {
      windowType: 'rpd',
      windowLabel: 'Daily requests (30 RPM)',
      unit: 'req',
      defaultLimit: 1000,
      rpmLimit: 30,
      rpdLimit: 1000,
      supportsLiveHeaders: true,
      summary: '30 RPM, 1,000 RPD',
    },
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    categoryLabels: ['Text & Story'],
    requiresAccountId: false,
    keyPlaceholder: 'sk-or-v1-...',
    keyPortalUrl: 'https://openrouter.ai/keys',
    docsUrl: 'https://openrouter.ai/docs/api-reference/limits',
    freeTierSummary:
      'Free (:free) models allow 50 requests/day on standard accounts (higher after lifetime credits). Live rate-limit headers are read directly.',
    billingNotice: 'Only free (:free) models are listed here; paid models are billed by OpenRouter.',
    limitSpec: {
      windowType: 'rpd',
      windowLabel: 'Daily (:free) requests',
      unit: 'req',
      defaultLimit: 50,
      rpmLimit: 20,
      rpdLimit: 50,
      supportsLiveHeaders: true,
      summary: '50 RPD (:free models)',
    },
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    shortName: 'NVIDIA',
    categoryLabels: ['Text & Story'],
    requiresAccountId: false,
    keyPlaceholder: 'nvapi-...',
    keyPortalUrl: 'https://build.nvidia.com/',
    docsUrl: 'https://docs.api.nvidia.com/nim/',
    freeTierSummary:
      'Prototyping access via build.nvidia.com with dynamic limits around ~40 requests/min for open-weight models.',
    billingNotice: 'Intended for prototyping; production usage is billed by NVIDIA.',
    limitSpec: {
      windowType: 'rpm',
      windowLabel: 'Requests / minute',
      unit: 'req',
      defaultLimit: 40,
      rpmLimit: 40,
      supportsLiveHeaders: false,
      summary: '~40 RPM',
    },
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare Workers AI',
    shortName: 'Cloudflare',
    categoryLabels: ['Text & Story', 'Image Generation'],
    requiresAccountId: true,
    keyPlaceholder: 'Cloudflare API Token',
    keyPortalUrl: 'https://dash.cloudflare.com/profile/api-tokens',
    docsUrl: 'https://developers.cloudflare.com/workers-ai/',
    freeTierSummary:
      'Free allocation of 10,000 Neurons/day per account. Requires both your Cloudflare Account ID and a Workers AI API Token.',
    billingNotice: 'Usage above 10,000 daily Neurons is billed directly by Cloudflare.',
    limitSpec: {
      windowType: 'neurons_daily',
      windowLabel: 'Daily neurons (est.)',
      unit: 'neurons',
      defaultLimit: 10000,
      dailyNeuronsLimit: 10000,
      supportsLiveHeaders: false,
      summary: '10,000 neurons/day',
    },
  },
  {
    id: 'cohere',
    name: 'Cohere',
    shortName: 'Cohere',
    categoryLabels: ['Text & Story'],
    requiresAccountId: false,
    keyPlaceholder: 'Cohere Trial / API Key',
    keyPortalUrl: 'https://dashboard.cohere.com/api-keys',
    docsUrl: 'https://docs.cohere.com/docs/rate-limits',
    freeTierSummary:
      'Free trial keys include up to 1,000 API calls per month across Command A and Command R models for non-production use.',
    billingNotice: 'Production keys are billed by Cohere per token.',
    limitSpec: {
      windowType: 'monthly',
      windowLabel: 'Monthly requests',
      unit: 'req',
      defaultLimit: 1000,
      monthlyLimit: 1000,
      rpmLimit: 20,
      supportsLiveHeaders: false,
      summary: '1,000 req/month',
    },
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    shortName: 'Mistral',
    categoryLabels: ['Text & Story'],
    requiresAccountId: false,
    keyPlaceholder: 'Mistral API Key',
    keyPortalUrl: 'https://console.mistral.ai/api-keys/',
    docsUrl: 'https://docs.mistral.ai/deployment/ai-studio/tier/',
    freeTierSummary:
      'Free Experiment mode allows ~1 request/second and up to 500K tokens/min. Live token limit headers are captured when returned.',
    billingNotice: 'Paid tiers and higher throughput are billed by Mistral AI directly.',
    limitSpec: {
      windowType: 'tpm',
      windowLabel: 'Tokens / minute (1 req/s)',
      unit: 'tok',
      defaultLimit: 500000,
      rpmLimit: 60,
      tpmLimit: 500000,
      supportsLiveHeaders: true,
      summary: '1 req/s, 500K tok/min',
    },
  },
  {
    id: 'zai',
    name: 'Z.AI (GLM)',
    shortName: 'Z.AI',
    categoryLabels: ['Text & Story'],
    requiresAccountId: false,
    keyPlaceholder: 'Z.AI API Key',
    keyPortalUrl: 'https://z.ai/',
    docsUrl: 'https://docs.z.ai/',
    freeTierSummary:
      'Flash GLM models offer free-tier access estimated around ~1,000 requests/day subject to provider concurrency limits.',
    billingNotice: 'Flagship models or higher concurrency are billed by Z.AI directly.',
    limitSpec: {
      windowType: 'rpd',
      windowLabel: 'Daily requests',
      unit: 'req',
      defaultLimit: 1000,
      rpdLimit: 1000,
      supportsLiveHeaders: false,
      summary: '~1,000 req/day',
    },
  },
  {
    id: 'pollinations',
    name: 'Pollinations.ai',
    shortName: 'Pollinations',
    categoryLabels: ['Text & Story'],
    requiresAccountId: false,
    optionalKey: true,
    keyPlaceholder: 'sk_... (optional Quest Pollen key)',
    keyPortalUrl: 'https://enter.pollinations.ai/',
    docsUrl: 'https://pollinations.ai/',
    freeTierSummary:
      'Quest Pollen-based access. Works with an optional Pollinations key or falls back to low-volume anonymous access when available.',
    billingNotice: 'Additional Pollen credits are managed directly through Pollinations.ai.',
    limitSpec: {
      windowType: 'custom',
      windowLabel: 'Tracked requests (Pollen)',
      unit: 'req',
      defaultLimit: null,
      supportsLiveHeaders: false,
      summary: 'Quest Pollen-based',
    },
  },
  {
    id: 'github',
    name: 'GitHub Models',
    shortName: 'GitHub',
    categoryLabels: ['Text & Story'],
    requiresAccountId: false,
    keyPlaceholder: 'github_pat_... or ghp_...',
    keyPortalUrl: 'https://github.com/settings/tokens',
    docsUrl: 'https://docs.github.com/en/github-models/prototyping-with-ai-models',
    freeTierSummary:
      'Free prototyping tier gives 50–150 requests/day depending on the model (requires a GitHub PAT with models:read scope).',
    billingNotice: 'Higher production usage is billed through GitHub/Azure AI directly.',
    limitSpec: {
      windowType: 'rpd',
      windowLabel: 'Daily requests (model cap)',
      unit: 'req',
      defaultLimit: 150,
      rpdLimit: 150,
      supportsLiveHeaders: true,
      summary: '50–150 RPD',
    },
  },
  {
    id: 'huggingface',
    name: 'Hugging Face Inference',
    shortName: 'Hugging Face',
    categoryLabels: ['Text & Story', 'Image Generation', 'Text-to-Speech'],
    requiresAccountId: false,
    keyPlaceholder: 'hf_...',
    keyPortalUrl: 'https://huggingface.co/settings/tokens',
    docsUrl: 'https://huggingface.co/docs/api-inference',
    freeTierSummary:
      'Optional open-weight provider with free monthly inference credits for verified tokens (FLUX.1 Schnell image, MMS TTS, and Qwen text).',
    billingNotice: 'Usage beyond Hugging Face free monthly credits is billed by Hugging Face directly.',
    limitSpec: {
      windowType: 'monthly',
      windowLabel: 'Tracked monthly requests',
      unit: 'req',
      defaultLimit: null,
      supportsLiveHeaders: false,
      summary: 'Monthly free credits',
    },
  },
];

const CORE_LANGUAGES: LanguageOption[] = [
  { code: 'English', label: 'English' },
  { code: 'Spanish', label: 'Spanish' },
  { code: 'French', label: 'French' },
  { code: 'German', label: 'German' },
  { code: 'Japanese', label: 'Japanese' },
  { code: 'Hindi', label: 'Hindi' },
  { code: 'Tamil', label: 'Tamil' },
  { code: 'Korean', label: 'Korean' },
  { code: 'Portuguese', label: 'Portuguese' },
  { code: 'Arabic', label: 'Arabic' },
  { code: 'Chinese', label: 'Chinese' },
];

const MULTILINGUAL_STANDARD: LanguageOption[] = [
  { code: 'English', label: 'English' },
  { code: 'Spanish', label: 'Spanish' },
  { code: 'French', label: 'French' },
  { code: 'German', label: 'German' },
  { code: 'Portuguese', label: 'Portuguese' },
  { code: 'Japanese', label: 'Japanese' },
  { code: 'Chinese', label: 'Chinese' },
  { code: 'Hindi', label: 'Hindi' },
];

const GEMINI_TTS_LANGUAGES: LanguageOption[] = [
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'es-ES', label: 'Spanish (Spain)' },
  { code: 'fr-FR', label: 'French (France)' },
  { code: 'de-DE', label: 'German (Germany)' },
  { code: 'ja-JP', label: 'Japanese (Japan)' },
  { code: 'hi-IN', label: 'Hindi (India)' },
  { code: 'pt-BR', label: 'Portuguese (Brazil)' },
  { code: 'ko-KR', label: 'Korean (Korea)' },
];

const GEMINI_TTS_VOICES: VoiceOption[] = [
  { id: 'Kore', label: 'Kore', gender: 'Female', tone: 'Clear, balanced narrator', languages: GEMINI_TTS_LANGUAGES.map((l) => l.code) },
  { id: 'Puck', label: 'Puck', gender: 'Male', tone: 'Expressive, upbeat storyteller', languages: GEMINI_TTS_LANGUAGES.map((l) => l.code) },
  { id: 'Charon', label: 'Charon', gender: 'Male', tone: 'Deep, calm documentary', languages: GEMINI_TTS_LANGUAGES.map((l) => l.code) },
  { id: 'Fenrir', label: 'Fenrir', gender: 'Male', tone: 'Rich, dramatic character voice', languages: GEMINI_TTS_LANGUAGES.map((l) => l.code) },
  { id: 'Zephyr', label: 'Zephyr', gender: 'Female', tone: 'Warm, gentle storybook voice', languages: GEMINI_TTS_LANGUAGES.map((l) => l.code) },
];

export const MODEL_REGISTRY: ModelCapability[] = [
  // =====================================
  // 1. GOOGLE AI STUDIO (GEMINI & GEMMA)
  // =====================================
  {
    id: 'gemini-helium',
    provider: 'gemini',
    providerName: 'Google AI Studio',
    label: 'Gemini Helium (Server Default)',
    task: 'text',
    description: 'Verified server default for multimodal story planning, scripts, and scenes.',
    freeTierAvailable: true,
    requiresUserKey: false,
    billingNote: 'Included via server default tier (rate-limited) or your own Google AI Studio key.',
    availability: 'available',
    contextLimit: '1M tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'gemini-3.5-flash-lite',
    provider: 'gemini',
    providerName: 'Google AI Studio',
    label: 'Gemini 3.5 Flash Lite',
    task: 'text',
    description: 'Ultra-low-latency model for quick drafts, scene polishing, and refinements.',
    freeTierAvailable: true,
    requiresUserKey: false,
    billingNote: 'Included via server default tier (rate-limited) or your own Google AI Studio key.',
    availability: 'available',
    contextLimit: '1M tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'gemini-3.8-flash',
    provider: 'gemini',
    providerName: 'Google AI Studio',
    label: 'Gemini 3.8 Flash',
    task: 'text',
    description: 'Fast next-generation Flash story writer (uses your AI Studio key when configured).',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Requires your own verified Google AI Studio API key in API Key Vault.',
    availability: 'byok_required',
    contextLimit: '1M tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'gemma-4-31b-it',
    provider: 'gemini',
    providerName: 'Google AI Studio',
    label: 'Gemma 4 31B Instruct',
    task: 'text',
    description: 'Open-weights Gemma 4 model hosted via Google AI Studio free tier.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Requires your own verified Google AI Studio API key in API Key Vault.',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'gemma-4-26b-a4b-it',
    provider: 'gemini',
    providerName: 'Google AI Studio',
    label: 'Gemma 4 26B (MoE)',
    task: 'text',
    description: 'Efficient mixture-of-experts Gemma 4 model via Google AI Studio.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Requires your own verified Google AI Studio API key in API Key Vault.',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },

  // =====================================
  // 2. GROQ (30 RPM, 1,000 RPD)
  // =====================================
  {
    id: 'openai/gpt-oss-120b',
    provider: 'groq',
    providerName: 'Groq',
    label: 'GPT-OSS 120B',
    task: 'text',
    description: 'Flagship open-weight 120B reasoning storyteller with ultra-fast Groq inference.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Groq API key (free tier ~30 RPM, 1,000 RPD per model).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'openai/gpt-oss-20b',
    provider: 'groq',
    providerName: 'Groq',
    label: 'GPT-OSS 20B',
    task: 'text',
    description: 'Compact high-speed GPT-OSS model ideal for rapid drafts and scripts.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Groq API key (free tier ~30 RPM, 1,000 RPD per model).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'qwen/qwen3.8-27b',
    provider: 'groq',
    providerName: 'Groq',
    label: 'Qwen3.8 27B',
    task: 'text',
    description: 'Multilingual Qwen3.8 27B writer with strong narrative pacing on Groq.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Groq API key (free tier ~30 RPM, 1,000 RPD per model).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },

  // =====================================
  // 3. OPENROUTER (50 RPD :free models)
  // =====================================
  {
    id: 'openrouter/free',
    provider: 'openrouter',
    providerName: 'OpenRouter',
    label: 'OpenRouter Free Auto-Router',
    task: 'text',
    description: 'Automatically routes to an available zero-cost (:free) model with fallback.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your OpenRouter key (50 RPD across :free models).',
    availability: 'byok_required',
    contextLimit: '64K–128K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    provider: 'openrouter',
    providerName: 'OpenRouter',
    label: 'Nemotron 3 Ultra (:free)',
    task: 'text',
    description: 'High-capacity NVIDIA Nemotron model served on OpenRouter free tier.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your OpenRouter key (50 RPD across :free models).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl:free',
    provider: 'openrouter',
    providerName: 'OpenRouter',
    label: 'Nemotron 3.5 Super VL (:free)',
    task: 'text',
    description: 'Visual-language Nemotron model great for storyboard scene planning.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your OpenRouter key (50 RPD across :free models).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'deepseek/deepseek-v4:free',
    provider: 'openrouter',
    providerName: 'OpenRouter',
    label: 'DeepSeek V4 (:free)',
    task: 'text',
    description: 'Structured narrative and reasoning model on OpenRouter free tier.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your OpenRouter key (50 RPD across :free models).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },

  // =====================================
  // 4. NVIDIA NIM (~40 RPM)
  // =====================================
  {
    id: 'zai/glm-5-3-flash',
    provider: 'nvidia',
    providerName: 'NVIDIA NIM',
    label: 'GLM-5.3 Flash',
    task: 'text',
    description: 'Fast GLM-5.3 Flash storyteller hosted on NVIDIA NIM (~40 RPM prototyping).',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your NVIDIA NIM key (~40 RPM prototyping access).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl',
    provider: 'nvidia',
    providerName: 'NVIDIA NIM',
    label: 'Nemotron 3.5 Super VL',
    task: 'text',
    description: 'NVIDIA multimodal reasoning model for detailed visual scenes and scripts.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your NVIDIA NIM key (~40 RPM prototyping access).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
    provider: 'nvidia',
    providerName: 'NVIDIA NIM',
    label: 'Nemotron 3 Nano Omni 30B',
    task: 'text',
    description: 'Compact reasoning model for rapid scene breakdowns and plot outlines.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your NVIDIA NIM key (~40 RPM prototyping access).',
    availability: 'byok_required',
    contextLimit: '64K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },

  // =====================================
  // 5. CLOUDFLARE WORKERS AI (10K neurons/day)
  // =====================================
  {
    id: '@cf/openai/gpt-oss-120b',
    provider: 'cloudflare',
    providerName: 'Cloudflare Workers AI',
    label: 'GPT OSS 120B',
    task: 'text',
    description: 'Large open-weight GPT OSS model on Cloudflare edge GPUs.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Cloudflare Account ID & API token (10,000 free neurons/day).',
    availability: 'byok_required',
    contextLimit: '32K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: '@cf/qwen/qwen3.8-27b',
    provider: 'cloudflare',
    providerName: 'Cloudflare Workers AI',
    label: 'Qwen3.8 27B',
    task: 'text',
    description: 'Balanced multilingual storytelling model on Cloudflare Workers AI.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Cloudflare Account ID & API token (10,000 free neurons/day).',
    availability: 'byok_required',
    contextLimit: '32K tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    provider: 'cloudflare',
    providerName: 'Cloudflare Workers AI',
    label: 'Llama 3.3 70B Instruct',
    task: 'text',
    description: 'Fast FP8-quantized Llama 3.3 70B for rich stories and comic dialogues.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Cloudflare Account ID & API token (10,000 free neurons/day).',
    availability: 'byok_required',
    contextLimit: '24K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: '@cf/meta/llama-3.1-8b-instruct',
    provider: 'cloudflare',
    providerName: 'Cloudflare Workers AI',
    label: 'Llama 3.1 8B Instruct',
    task: 'text',
    description: 'Low-neuron fast text model ideal for conserving daily Cloudflare allowance.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Cloudflare Account ID & API token (10,000 free neurons/day).',
    availability: 'byok_required',
    contextLimit: '8K tokens',
    supportedLanguages: [
      { code: 'English', label: 'English' },
      { code: 'Spanish', label: 'Spanish' },
      { code: 'French', label: 'French' },
      { code: 'German', label: 'German' },
    ],
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: '@cf/google/gemma-4-26b-a4b-it',
    provider: 'cloudflare',
    providerName: 'Cloudflare Workers AI',
    label: 'Gemma 4 26B Instruct',
    task: 'text',
    description: 'Google Gemma 4 MoE model served serverless on Cloudflare Workers AI.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Cloudflare Account ID & API token (10,000 free neurons/day).',
    availability: 'byok_required',
    contextLimit: '32K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },

  // =====================================
  // 6. COHERE (1,000 req/month)
  // =====================================
  {
    id: 'command-a-03-2025',
    provider: 'cohere',
    providerName: 'Cohere',
    label: 'Command A',
    task: 'text',
    description: 'Cohere flagship instruction model for crisp long-form writing and document adaptation.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Cohere trial key (1,000 free req/month).',
    availability: 'byok_required',
    contextLimit: '256K tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'command-r-plus-08-2024',
    provider: 'cohere',
    providerName: 'Cohere',
    label: 'Command R+',
    task: 'text',
    description: 'Strong grounded storytelling and faithful document-to-story adaptation.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Cohere trial key (1,000 free req/month).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'command-r-08-2024',
    provider: 'cohere',
    providerName: 'Cohere',
    label: 'Command R',
    task: 'text',
    description: 'Balanced Cohere model for efficient drafts and section edits.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Cohere trial key (1,000 free req/month).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },

  // =====================================
  // 7. MISTRAL AI (1 req/s, 500K tok/min)
  // =====================================
  {
    id: 'mistral-large-latest',
    provider: 'mistral',
    providerName: 'Mistral AI',
    label: 'Mistral Large',
    task: 'text',
    description: 'High-quality creative prose and structured multi-scene planning via Mistral.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Mistral key (Experiment tier: ~1 req/s, 500K tok/min).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'mistral-small-latest',
    provider: 'mistral',
    providerName: 'Mistral AI',
    label: 'Mistral Small',
    task: 'text',
    description: 'Responsive Mistral model for rapid drafts, comic scripts, and editing.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Mistral key (Experiment tier: ~1 req/s, 500K tok/min).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'codestral-latest',
    provider: 'mistral',
    providerName: 'Mistral AI',
    label: 'Codestral',
    task: 'text',
    description: 'Precision structured JSON output specialist for strict scene schemas and technical docs.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Mistral key (Experiment tier: ~1 req/s, 500K tok/min).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: [
      { code: 'English', label: 'English' },
      { code: 'Spanish', label: 'Spanish' },
      { code: 'French', label: 'French' },
      { code: 'German', label: 'German' },
    ],
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },

  // =====================================
  // 8. Z.AI (GLM) (~1,000 req/day)
  // =====================================
  {
    id: 'glm-4.7-flash',
    provider: 'zai',
    providerName: 'Z.AI (GLM)',
    label: 'GLM-4.7-Flash',
    task: 'text',
    description: 'Fast free-tier GLM-4.7 Flash model ideal for stories, scripts, and summaries.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Z.AI API key (~1,000 free req/day).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'glm-4.5-flash',
    provider: 'zai',
    providerName: 'Z.AI (GLM)',
    label: 'GLM-4.5-Flash',
    task: 'text',
    description: 'Lightweight GLM-4.5 Flash model for high-volume drafts and rewrites.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Z.AI API key (~1,000 free req/day).',
    availability: 'byok_required',
    contextLimit: '128K tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },

  // =====================================
  // 9. POLLINATIONS.AI (Quest Pollen-based)
  // =====================================
  {
    id: 'glm-5.3-flash',
    provider: 'pollinations',
    providerName: 'Pollinations.ai',
    label: 'GLM 5.3 Flash',
    task: 'text',
    description: 'Fast GLM 5.3 Flash accessible via Pollinations Quest Pollen key or anonymous tier.',
    freeTierAvailable: true,
    requiresUserKey: false,
    optionalKey: true,
    billingNote: 'Works with an optional Pollinations sk_ key (Quest Pollen) or anonymous low-volume fallback.',
    availability: 'optional_key',
    contextLimit: '64K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'deepseek-v4-flash',
    provider: 'pollinations',
    providerName: 'Pollinations.ai',
    label: 'DeepSeek V4 Flash',
    task: 'text',
    description: 'Quick DeepSeek V4 Flash story writer through Pollinations.ai.',
    freeTierAvailable: true,
    requiresUserKey: false,
    optionalKey: true,
    billingNote: 'Works with an optional Pollinations sk_ key (Quest Pollen) or anonymous low-volume fallback.',
    availability: 'optional_key',
    contextLimit: '64K tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'openai/gpt-5.4-nano',
    provider: 'pollinations',
    providerName: 'Pollinations.ai',
    label: 'GPT-5.4 Nano',
    task: 'text',
    description: 'Ultra-compact storytelling model on Pollinations Quest Pollen tier.',
    freeTierAvailable: true,
    requiresUserKey: false,
    optionalKey: true,
    billingNote: 'Works with an optional Pollinations sk_ key (Quest Pollen) or anonymous low-volume fallback.',
    availability: 'optional_key',
    contextLimit: '64K tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },

  // =====================================
  // 10. GITHUB MODELS (50–150 RPD)
  // =====================================
  {
    id: 'openai/gpt-4o',
    provider: 'github',
    providerName: 'GitHub Models',
    label: 'GPT-4o',
    task: 'text',
    description: 'Versatile GPT-4o model for expressive stories and polished scripts via GitHub Models.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your GitHub PAT (free prototyping limit: ~50 RPD for GPT-4o).',
    availability: 'byok_required',
    contextLimit: '8K input tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'meta/Llama-3.3-70B-Instruct',
    provider: 'github',
    providerName: 'GitHub Models',
    label: 'Llama 3.3 70B Instruct',
    task: 'text',
    description: 'Open-weight Meta Llama 3.3 70B via GitHub Models free prototyping quota.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your GitHub PAT (free prototyping limit: ~150 RPD).',
    availability: 'byok_required',
    contextLimit: '8K input tokens',
    supportedLanguages: MULTILINGUAL_STANDARD,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'deepseek/DeepSeek-R1',
    provider: 'github',
    providerName: 'GitHub Models',
    label: 'DeepSeek-R1',
    task: 'text',
    description: 'Deep reasoning narrative planner via GitHub Models free tier.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your GitHub PAT (free prototyping limit: ~50 RPD).',
    availability: 'byok_required',
    contextLimit: '8K input tokens',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },

  // =====================================
  // 11. HUGGING FACE (EXISTING OPEN-WEIGHT)
  // =====================================
  {
    id: 'Qwen/Qwen2.5-72B-Instruct',
    provider: 'huggingface',
    providerName: 'Hugging Face Inference',
    label: 'Qwen 2.5 72B Instruct',
    task: 'text',
    description: 'Open-weight multilingual story and script model via Hugging Face.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Hugging Face token; subject to HF monthly Inference limits.',
    availability: 'byok_required',
    contextLimit: '32K tokens',
    supportedLanguages: [
      { code: 'English', label: 'English' },
      { code: 'Spanish', label: 'Spanish' },
      { code: 'French', label: 'French' },
      { code: 'German', label: 'German' },
      { code: 'Japanese', label: 'Japanese' },
      { code: 'Chinese', label: 'Chinese' },
    ],
    supportedOutputFormats: ['JSON', 'TXT'],
    lastVerified: LAST_VERIFIED,
  },

  // =====================================
  // OCR MODELS
  // =====================================
  {
    id: 'gemini-helium',
    provider: 'gemini',
    providerName: 'Google AI Studio',
    label: 'Gemini Helium Vision OCR',
    task: 'ocr',
    description: 'Extracts printed or handwritten text from uploaded PNG, JPEG, or WebP images.',
    freeTierAvailable: true,
    requiresUserKey: false,
    billingNote: 'Included via server default tier (rate-limited).',
    availability: 'available',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['TXT'],
    lastVerified: LAST_VERIFIED,
  },

  // =====================================
  // TEXT-TO-SPEECH MODELS
  // =====================================
  {
    id: 'gemini-3.8-flash-lite-tts',
    provider: 'gemini',
    providerName: 'Google AI Studio',
    label: 'Gemini 3.8 Flash Lite TTS',
    task: 'tts',
    description: 'Single-speaker high-efficiency narration with style annotations and WAV export.',
    freeTierAvailable: true,
    requiresUserKey: false,
    billingNote: 'Included via server default tier (rate-limited) or your own Gemini key.',
    availability: 'available',
    supportedLanguages: GEMINI_TTS_LANGUAGES,
    supportedVoices: GEMINI_TTS_VOICES,
    supportsMultiSpeaker: false,
    supportedOutputFormats: ['WAV'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'gemini-3.8-flash-tts',
    provider: 'gemini',
    providerName: 'Google AI Studio',
    label: 'Gemini 3.8 Flash TTS (Multi-Speaker)',
    task: 'tts',
    description: 'Supports dual-speaker dialogue, voice direction, and natural vocal cues.',
    freeTierAvailable: true,
    requiresUserKey: false,
    billingNote: 'Included via server default tier (rate-limited) or your own Gemini key.',
    availability: 'available',
    supportedLanguages: GEMINI_TTS_LANGUAGES,
    supportedVoices: GEMINI_TTS_VOICES,
    supportsMultiSpeaker: true,
    supportedOutputFormats: ['WAV'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'facebook/mms-tts-eng',
    provider: 'huggingface',
    providerName: 'Hugging Face Inference',
    label: 'Meta MMS TTS (English)',
    task: 'tts',
    description: 'Open-weight single-speaker English speech synthesis via Hugging Face.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Requires a verified Hugging Face token in API Key Vault.',
    availability: 'byok_required',
    supportedLanguages: [{ code: 'en-US', label: 'English (US)' }],
    supportedVoices: [
      { id: 'mms-eng-default', label: 'MMS English Standard', gender: 'Neutral', tone: 'Clear neutral reading voice', languages: ['en-US'] },
    ],
    supportsMultiSpeaker: false,
    supportedOutputFormats: ['WAV'],
    lastVerified: LAST_VERIFIED,
  },

  // =====================================
  // IMAGE GENERATION MODELS
  // =====================================
  {
    id: 'black-forest-labs/FLUX.1-schnell',
    provider: 'huggingface',
    providerName: 'Hugging Face Inference',
    label: 'FLUX.1 Schnell (Hugging Face)',
    task: 'image',
    description: 'Fast open-weight image generation via your Hugging Face Inference token.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Hugging Face token; subject to HF monthly Inference limits.',
    availability: 'byok_required',
    supportedLanguages: [{ code: 'English', label: 'English' }],
    supportedOutputFormats: ['PNG', 'JPEG', 'WebP'],
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4'],
    supportedResolutions: ['1024x1024', '1280x720', '720x1280'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: '@cf/black-forest-labs/flux-1-schnell',
    provider: 'cloudflare',
    providerName: 'Cloudflare Workers AI',
    label: 'FLUX.1 Schnell (Cloudflare)',
    task: 'image',
    description: 'Serverless FLUX.1 image synthesis on Cloudflare Workers AI.',
    freeTierAvailable: true,
    requiresUserKey: true,
    billingNote: 'Uses your Cloudflare Account ID & API token (10,000 free neurons/day).',
    availability: 'byok_required',
    supportedLanguages: [{ code: 'English', label: 'English' }],
    supportedOutputFormats: ['PNG', 'JPEG', 'WebP'],
    supportedAspectRatios: ['1:1', '16:9', '4:3', '3:4'],
    supportedResolutions: ['1024x1024'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'gemini-3.1-flash-lite-image',
    provider: 'gemini',
    providerName: 'Google AI Studio (BYOK Paid Key)',
    label: 'Gemini 3.1 Flash Lite Image',
    task: 'image',
    description: 'Fast scene illustration model using your own billing-enabled Gemini API key.',
    freeTierAvailable: false,
    requiresUserKey: true,
    billingNote: 'Requires your own billing-enabled Gemini key in API Key Vault.',
    availability: 'byok_required',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['PNG', 'JPEG', 'WebP'],
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4'],
    supportedResolutions: ['1K'],
    lastVerified: LAST_VERIFIED,
  },
  {
    id: 'gemini-nano-banana-3',
    provider: 'gemini',
    providerName: 'Google AI Studio (BYOK Paid Key)',
    label: 'Nano Banana 3 (High-Res Art)',
    task: 'image',
    description: 'Editorial high-resolution scene art (1K–4K) using your own billing-enabled Gemini key.',
    freeTierAvailable: false,
    requiresUserKey: true,
    billingNote: 'Requires your own billing-enabled Gemini key in API Key Vault.',
    availability: 'byok_required',
    supportedLanguages: CORE_LANGUAGES,
    supportedOutputFormats: ['PNG', 'JPEG', 'WebP'],
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4'],
    supportedResolutions: ['1K', '2K', '4K'],
    lastVerified: LAST_VERIFIED,
  },
];

export function findModel(modelId: string, task?: TaskType, provider?: ProviderId): ModelCapability | undefined {
  return MODEL_REGISTRY.find(
    (m) => m.id === modelId && (!task || m.task === task) && (!provider || m.provider === provider),
  );
}

export function findProvider(providerId: ProviderId): ProviderMetadata | undefined {
  return PROVIDERS.find((p) => p.id === providerId);
}
