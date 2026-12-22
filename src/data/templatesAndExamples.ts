import type { ProjectType, SceneItem } from '../types/storyframe';

export interface StoryTemplate {
  id: string;
  category:
    | "Children's stories"
    | 'Education'
    | 'Adventure'
    | 'Fantasy'
    | 'Mystery'
    | 'Comic stories'
    | 'Marketing stories'
    | 'Business explainers'
    | 'Social media stories'
    | 'Documentary scripts';
  title: string;
  summary: string;
  type: ProjectType;
  style: string;
  tone: string;
  audience: string;
  storyBody: string;
  scenes: SceneItem[];
}

export const TEMPLATE_CATEGORIES = [
  'All',
  "Children's stories",
  'Education',
  'Adventure',
  'Fantasy',
  'Mystery',
  'Comic stories',
  'Marketing stories',
  'Business explainers',
  'Social media stories',
  'Documentary scripts',
] as const;

export const STARTER_TEMPLATES: StoryTemplate[] = [
  {
    id: 'tpl-kids-fox',
    category: "Children's stories",
    title: 'Pip the Fox and the Library Treehouse',
    summary: 'A curious young fox discovers a twilight treehouse filled with glowing illustrated books.',
    type: 'story',
    style: "Children's story",
    tone: 'Warm & Wonder-filled',
    audience: 'Ages 5–8',
    storyBody:
      'At the edge of Whispering Woods, where fireflies gathered like drifting lanterns, Pip the red fox slung his canvas satchel over one shoulder and climbed the spiral oak staircase. Above the branches stood a timber library smelling of cedar and rain. Inside, every book opened to a living map of the forest.',
    scenes: [
      {
        id: 'sc-1',
        sceneNumber: 1,
        title: 'The Spiral Staircase',
        description: 'Pip ascends the lantern-lit oak steps at dusk.',
        characters: ['Pip'],
        location: 'Ancient Oak Treehouse',
        cameraAngle: 'Low wide angle',
        visualComposition: 'Warm lantern light slicing across twilight blue mist',
        dialogue: '"Who left the reading lamp glowing?" Pip whispered.',
        narration: 'At the edge of Whispering Woods, Pip climbed toward a glowing doorway high in the canopy.',
        imagePrompt: 'Watercolor children book illustration of a red fox with a satchel climbing oak stairs to a lantern-lit treehouse library at twilight',
        durationSec: 6,
      },
      {
        id: 'sc-2',
        sceneNumber: 2,
        title: 'The Atlas of Quiet Things',
        description: 'Pip opens an oversized gilded book on a wooden reading table.',
        characters: ['Pip', 'Barnaby Owl'],
        location: 'Treehouse Reading Room',
        cameraAngle: 'Medium over-the-shoulder',
        visualComposition: 'Golden book pages illuminating Pip and stacked shelves',
        dialogue: '"Every reader leaves one new page behind," said Barnaby Owl.',
        narration: 'Inside the reading room, the owl caretaker handed Pip a brass bookmark.',
        imagePrompt: 'Watercolor illustration of a fox and wise owl examining an open illuminated storybook inside a cozy timber treehouse library',
        durationSec: 6,
      },
    ],
  },
  {
    id: 'tpl-edu-tidal',
    category: 'Education',
    title: 'How Coastal Tidal Turbines Power Island Towns',
    summary: 'An illustrated STEM explainer turning marine engineering notes into a clear 3-scene narrative.',
    type: 'document',
    style: 'Educational',
    tone: 'Clear & Informative',
    audience: 'High School Students',
    storyBody:
      'Twice every day, gravitational pull from the moon draws billions of liters of seawater through narrow coastal channels. Unlike wind, ocean tides follow predictable astronomical schedules years in advance. Submerged tidal turbines capture that steady kinetic current and route clean electricity through undersea cables to harbor substations.',
    scenes: [
      {
        id: 'sc-edu-1',
        sceneNumber: 1,
        title: 'Predictable Lunar Tides',
        description: 'Cross-section of coastal channel showing incoming tidal flow.',
        characters: ['Narrator'],
        location: 'Coastal Strait',
        cameraAngle: 'Isometric cutaway',
        visualComposition: 'Clean educational diagram showing water flow arrows and harbor',
        dialogue: '',
        narration: 'Gravitational cycles create reliable tidal currents twice daily without weather guesswork.',
        imagePrompt: 'Isometric editorial science illustration of coastal tidal currents passing underwater turbines near a rocky harbor',
        durationSec: 7,
      },
      {
        id: 'sc-edu-2',
        sceneNumber: 2,
        title: 'Substation Grid Balance',
        description: 'Undersea cable feeds coastal solar and tidal power into town grid.',
        characters: ['Narrator'],
        location: 'Harbor Substation',
        cameraAngle: 'Elevated wide shot',
        visualComposition: 'Solar panels on hillside paired with offshore turbines',
        dialogue: '',
        narration: 'Paired with coastal solar arrays, tidal power supplies steady baseline energy to island homes.',
        imagePrompt: 'Isometric educational textbook art showing coastal solar array and substation connected to underwater generators',
        durationSec: 7,
      },
    ],
  },
  {
    id: 'tpl-fantasy-isles',
    category: 'Fantasy',
    title: 'The Floating Isles of Lantern Light',
    summary: 'An apprentice cartographer sails between sky-bound stone islands to relight the storm beacons.',
    type: 'storyboard',
    style: 'Fantasy',
    tone: 'Atmospheric & Heroic',
    audience: 'Young Adult',
    storyBody:
      'High above the misty sea, twelve stone islands drifted along silent currents of wind. When the northern beacon flickered out, apprentice cartographer Lyra rigged her brass compass to a skiff and crossed the stone arches before midnight.',
    scenes: [
      {
        id: 'sc-fan-1',
        sceneNumber: 1,
        title: 'Archipelago at Twilight',
        description: 'Sweeping aerial view of glowing stone bridges linking floating islands.',
        characters: ['Lyra'],
        location: 'Lantern Archipelago',
        cameraAngle: 'Aerial establishing shot',
        visualComposition: 'Amber lanterns glowing against indigo clouds and mist',
        dialogue: '"If the northern spire goes dark, the courier boats lose the channel."',
        narration: 'High above the misty sea, twelve stone islands drifted along silent currents of wind.',
        imagePrompt: 'Painterly fantasy storybook art of floating stone islands linked by stone bridges with glowing amber lanterns at twilight',
        durationSec: 6,
      },
    ],
  },
  {
    id: 'tpl-comic-orbital',
    category: 'Comic stories',
    title: 'Sector 9: Orbital Watch',
    summary: 'A 4-panel sci-fi comic opening aboard an observation deck above a ringed gas giant.',
    type: 'comic',
    style: 'Science fiction',
    tone: 'Suspenseful',
    audience: 'Graphic Novel Readers',
    storyBody:
      'Commander Vance stood alone on the glass observation deck as ice rings drifted past the viewport. On the auxiliary telemetry console, a faint beacon pulsed from the far side of the outer ring—forty years after the relay was declared lost.',
    scenes: [
      {
        id: 'sc-com-1',
        sceneNumber: 1,
        title: 'Signal in the Rings',
        description: 'Vance stares across the orbital deck at a ringed blue planet.',
        characters: ['Commander Vance'],
        location: 'Orbital Observation Deck',
        cameraAngle: 'Wide dramatic rear shot',
        visualComposition: 'High-contrast ink linework with soft cyan glow',
        dialogue: '"Control, are you seeing that pulse along Ring Four?"',
        narration: 'Caption: Station Meridian — Day 412 of orbital watch.',
        imagePrompt: 'Graphic novel comic panel of lone astronaut on orbital deck overlooking ringed blue planet, clean ink lines and cyan lighting',
        durationSec: 5,
      },
    ],
  },
  {
    id: 'tpl-adventure-ridge',
    category: 'Adventure',
    title: 'Crossing the Obsidian Pass',
    summary: 'Two mountaineers race an approaching storm to reach an abandoned weather station.',
    type: 'story',
    style: 'Adventure',
    tone: 'Urgent & Vivid',
    audience: 'General',
    storyBody:
      'The barometer dropped six millibars in twenty minutes. Maya tightened her pack straps and pointed toward the ridge where the timber roof of Station Four caught the last slant of afternoon sun.',
    scenes: [],
  },
  {
    id: 'tpl-mystery-clock',
    category: 'Mystery',
    title: 'The Watchmaker’s Thirteenth Chime',
    summary: 'A quiet town square clock strikes thirteen times, revealing a hidden compartment in the guild ledger.',
    type: 'story',
    style: 'Mystery',
    tone: 'Intriguing & Noir',
    audience: 'Adult',
    storyBody:
      'Every resident of Briarwell knew the tower clock had stopped in 1954. Yet at 11:58 PM, heavy brass gears ground into motion behind the frosted glass dial.',
    scenes: [],
  },
  {
    id: 'tpl-mkt-launch',
    category: 'Marketing stories',
    title: 'Founder Story: Why We Built SolarPack',
    summary: 'A human-centered product launch narrative built around a field researcher’s real obstacle.',
    type: 'video',
    style: 'Inspirational',
    tone: 'Authentic & Clear',
    audience: 'Customers & Partners',
    storyBody:
      'When field biologists travel three days off-grid, dead batteries mean lost recordings. We designed a foldable weather-sealed solar pack that charges a laptop before sunset.',
    scenes: [],
  },
  {
    id: 'tpl-biz-onboarding',
    category: 'Business explainers',
    title: 'Quarterly Supply Chain Briefing',
    summary: 'Turn dense operational reports into a concise 4-scene executive walkthrough.',
    type: 'document',
    style: 'Educational',
    tone: 'Executive & Concise',
    audience: 'Operations Teams',
    storyBody:
      'Regional warehouse consolidation cut transit variance by 18% in Q3 while keeping buffer stock steady across coastal hubs.',
    scenes: [],
  },
  {
    id: 'tpl-social-vertical',
    category: 'Social media stories',
    title: '60-Second Architecture Micro-Story',
    summary: 'Vertical 9:16 visual story built for short-form narrated video reels.',
    type: 'video',
    style: 'Documentary',
    tone: 'Punchy & Visual',
    audience: 'Social Media',
    storyBody:
      'In 1898, engineers built a stone lighthouse on a cliff hammered by 40-foot winter swells. Every granite block was numbered on shore before ferrying at low tide.',
    scenes: [],
  },
  {
    id: 'tpl-doc-lighthouse',
    category: 'Documentary scripts',
    title: 'Keepers of the North Head Light',
    summary: 'A documentary script with measured narration cues and archival scene framing.',
    type: 'storyboard',
    style: 'Documentary',
    tone: 'Reflective & Grounded',
    audience: 'Documentary Viewers',
    storyBody:
      'Long before GPS beacons guided freighters through coastal fog, lighthouse keepers climbed 140 spiral iron steps each dusk to trim brass wicks and wind clockwork lenses.',
    scenes: [
      {
        id: 'sc-doc-1',
        sceneNumber: 1,
        title: 'Golden Hour Cliff Approach',
        description: 'Lone keeper walks the narrow stone path toward the cliffside lighthouse.',
        characters: ['Archivist Narrator'],
        location: 'North Head Cliffs',
        cameraAngle: 'Wide 35mm documentary shot',
        visualComposition: 'Sea mist rising against warm amber horizon',
        dialogue: '',
        narration: 'For nearly a century, a single beam over these basalt cliffs marked the difference between safe harbor and shoals.',
        imagePrompt: 'Cinematic documentary film frame of rugged coastal stone lighthouse at golden hour with ocean mist',
        durationSec: 8,
      },
    ],
  },
];

export interface ExploreExample {
  id: string;
  label: string;
  category: string;
  format: string;
  title: string;
  description: string;
  imageUrl: string;
  sampleExcerpt: string;
  templateId: string;
}

export const EXPLORE_EXAMPLES: ExploreExample[] = [
  {
    id: 'ex-fantasy',
    label: 'Example Project',
    category: 'Fantasy Story & Cover',
    format: 'Story + Audio',
    title: 'The Floating Isles of Lantern Light',
    description: 'Generated from a three-sentence prompt into a structured 5-scene fantasy tale with narration script.',
    imageUrl: '/src/assets/images/example_fantasy_novel_1797864815317.jpg',
    sampleExcerpt:
      'High above the misty sea, twelve stone islands drifted along silent currents of wind, linked by narrow bridges lit by amber glass lanterns.',
    templateId: 'tpl-fantasy-isles',
  },
  {
    id: 'ex-comic',
    label: 'Example Project',
    category: 'Sci-Fi Graphic Novel',
    format: '4-Panel Comic',
    title: 'Sector 9: Orbital Watch',
    description: 'Converted from a short story outline into multi-panel comic pages with speaker bubbles and captions.',
    imageUrl: '/src/assets/images/example_scifi_comic_1797864816525.jpg',
    sampleExcerpt:
      'Commander Vance stood alone on the glass observation deck as ice rings drifted past the viewport and an old relay began to blink.',
    templateId: 'tpl-comic-orbital',
  },
  {
    id: 'ex-edu',
    label: 'Example Project',
    category: 'STEM Document Adaptation',
    format: 'PDF to Storyboard',
    title: 'How Coastal Tidal Turbines Power Island Towns',
    description: 'Faithful educational adaptation preserving factual marine engineering details from a source PDF.',
    imageUrl: '/src/assets/images/example_edu_science_1797864817175.jpg',
    sampleExcerpt:
      'Submerged tidal turbines capture predictable lunar currents and route steady electricity to coastal harbor substations.',
    templateId: 'tpl-edu-tidal',
  },
  {
    id: 'ex-kids',
    label: 'Example Project',
    category: "Children's Picture Book",
    format: 'Illustrated Book',
    title: 'Pip the Fox and the Library Treehouse',
    description: 'Gentle bedtime story crafted with consistent character notes and printable illustrated pages.',
    imageUrl: '/src/assets/images/example_kids_story_1797864814398.jpg',
    sampleExcerpt:
      'Pip slung his canvas satchel over one shoulder and climbed the spiral oak staircase toward the glowing timber library.',
    templateId: 'tpl-kids-fox',
  },
  {
    id: 'ex-doc',
    label: 'Example Project',
    category: 'Documentary Video Script',
    format: '16:9 Narrated Video',
    title: 'Keepers of the North Head Light',
    description: 'Archival notes transformed into timed documentary scenes, voiceover script, and 16:9 video.',
    imageUrl: '/src/assets/images/example_doc_storyboard_1797864818298.jpg',
    sampleExcerpt:
      'Every granite block was numbered on shore before ferrying at low tide to build a beacon above forty-foot winter swells.',
    templateId: 'tpl-doc-lighthouse',
  },
];
