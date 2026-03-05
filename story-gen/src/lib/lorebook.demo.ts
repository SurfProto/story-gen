/**
 * HEAVY LOREBOOK SYSTEM - END-TO-END DEMO GUIDE
 * 
 * This guide walks you through the complete Heavy Lorebook + Auto-Trigger system
 * to test the "zero memory drift" hypothesis on a 50k-word story.
 */

import { getSampleCard } from './tavernai-parser';

/**
 * STEP 1: Create Sample TavernAI Cards
 * 
 * These are 5 sample character cards ready for import (TavernAI format).
 * In production, users would export from Character.AI or TavernAI directly.
 */
export const DEMO_CARDS = [
  // Character 1: Alice (Protagonist)
  {
    name: 'Alice',
    description:
      'Alice is a 28-year-old mage from the frozen Kingdom of Aethoria. She has long silver hair and ice-blue eyes that glow faintly when she casts spells. Her staff is carved from a single aether crystal.',
    personality:
      'Cold, calculating, intelligent, sarcastic, secretly compassionate. Hides her feelings behind humor.',
    scenario: 'You meet Alice in the Crimson Tavern before the quest begins.',
    aliases: ['Alice the Frost', 'Lady Alice', 'The Mage'],
    character_book: {
      entries: [
        {
          name: 'Alice Background',
          keys: ['Alice', 'Aethoria', 'banished'],
          content:
            'Alice was banished from the Kingdom of Aethoria for refusing to use her frost magic for the crown\'s conquest. She now lives as a wanderer, seeking redemption.',
        },
        {
          name: 'Alice Motivations',
          keys: ['Alice', 'goal', 'quest'],
          content:
            'Alice pursues the quest to find the Heart of Aether, a legendary artifact that might restore the balance she disrupted through her past choices.',
        },
        {
          name: 'Magic System - Aether',
          keys: ['aether', 'magic', 'crystal', 'spell'],
          content:
            'Magic draws from aether crystals found in the frozen wastes. Overuse of magic causes "crystal sickness" - a slow crystallization of the mage\'s body. Alice is already showing signs.',
        },
      ],
    },
  },

  // Character 2: Marcus (Mentor/Rival)
  {
    name: 'Marcus',
    description:
      'Marcus is a 45-year-old warrior and former war hero of the Kingdom of Aethoria. He has dark brown skin, greying hair in tight knots, and a long scar across his left cheek. He wields a massive sword called Dawnbringer.',
    personality: 'Gruff, honorable, protective, haunted by past. Struggles with PTSD.',
    aliases: ['Marcus the Scarred', 'The General', 'Old Mark'],
    character_book: {
      entries: [
        {
          name: 'Marcus Conflict with Alice',
          keys: ['Marcus', 'Alice', 'conflict', 'past'],
          content:
            'Marcus was ordered to execute Alice for treason but let her escape. This secret shame drives his participation in the quest - he seeks to either redeem her or prove her innocence.',
        },
        {
          name: 'Marcus Sword',
          keys: ['Dawnbringer', 'sword', 'Marcus'],
          content:
            'Dawnbringer is a legendary sword that glows in the presence of dark magic. It was forged by the ancient Aethorians and bestows strength to the wielder.',
        },
      ],
    },
  },

  // Character 3: Lyra (Thief/Comic Relief)
  {
    name: 'Lyra',
    description:
      'Lyra is a 22-year-old half-elf thief with pointed ears, bronze skin, and short black hair dyed with gold streaks. She wears mismatched leather armor and carries dozens of hidden blades and lock picks.',
    personality: 'Chaotic good, witty, reckless, secretly insecure about her half-elf heritage.',
    aliases: ['Shadow Lyra', 'Lyra the Swift', 'That Thief'],
    character_book: {
      entries: [
        {
          name: 'Lyra Background',
          keys: ['Lyra', 'thief', 'orphan'],
          content:
            'Lyra grew up on the streets of Port Meridian after losing her parents. She joined the quest because Alice promised to help her find them.',
        },
      ],
    },
  },

  // Setting/World Rules as separate entry
  {
    name: 'Kingdom of Aethoria',
    description:
      'The dominant power on the continent. Capital: Crystalhold. Known for harsh winters, aether crystal resources, and strict magic regulations.',
    character_book: {
      entries: [
        {
          name: 'Aethoria Politics',
          keys: ['Aethoria', 'kingdom', 'politics', 'Crystalhold'],
          content:
            'The King of Aethoria recently declared martial law. Rumors suggest he\'s searching for rogue mages. Any magic use in cities is now forbidden without royal license.',
        },
        {
          name: 'Aethoria Geography',
          keys: ['Aethoria', 'north', 'mountains', 'Frozen Wastes'],
          content:
            'The northern Frozen Wastes are home to aether crystal deposits. The journey there is treacherous and few survive it. Local legends speak of an ancient city buried in ice.',
        },
      ],
    },
  },

  // Artifact/MacGuffin
  {
    name: 'Heart of Aether',
    description:
      'A legendary artifact said to contain the concentrated essence of aether magic. It\'s rumored to be hidden in the Frozen Wastes.',
    character_book: {
      entries: [
        {
          name: 'Heart of Aether - Power',
          keys: ['Heart', 'Aether', 'artifact'],
          content:
            'The Heart of Aether grants its wielder control over all aether magic, but at terrible cost - the wielder gradually loses their humanity and becomes crystallized.',
        },
      ],
    },
  },
];

/**
 * STEP 2: Import Cards into Story
 * 
 * In the UI, user would:
 * 1. Create a new story (premise + tags)
 * 2. Open LorebookSidebar
 * 3. Click "Import Cards"
 * 4. Upload cards.json file (the DEMO_CARDS above)
 * 5. System creates lorebook entries with auto-generated embeddings
 */
export const IMPORT_INSTRUCTIONS = `
1. Create Story:
   - Title: "The Quest for the Heart of Aether"
   - Premise: "Five adventurers journey into the frozen wastes to find the legendary Heart of Aether. Alice, a banished mage, seeks redemption. Marcus, her former rival, hides a terrible secret. Together they discover that the artifact's power comes with a devastating cost."
   - Tags: fantasy, adventure, magic, mystery

2. Generate Outline:
   - System uses Lorebook context to create outline respecting character motivations
   - Note the acts/chapters generated

3. Import Lorebook:
   - Click "Import Cards"
   - Use cards.json (DEMO_CARDS)
   - System creates ~13 lorebook entries:
     * Alice (character entry + 2 book entries)
     * Marcus (character entry + 2 book entries)
     * Lyra (character entry + 1 book entry)
     * Kingdom of Aethoria (character entry + 2 book entries)
     * Heart of Aether (character entry + 1 book entry)
`;

/**
 * STEP 3: Test Auto-Trigger in Chapter Generation
 * 
 * What happens internally when you generate Chapter 1:
 * 
 * 1. Frontend sends to /api/stories/generate-chapter:
 *    {
 *      "storyId": "...",
 *      "chapter": { title, summary, scenes },
 *      "previousChapters": [],
 *      "outline": { ... }
 *    }
 * 
 * 2. Backend:
 *    a. Builds context from chapter + recent prose
 *    b. Extracts entities: ["Alice", "Marcus", "Frozen Wastes", "quest"]
 *    c. Calls searchLorebookHybrid:
 *       - Keywords: ["Alice", "Marcus", ...]
 *       - Vector search: Chapter summary embedding
 *       - Score threshold: 0.65
 *       - Returns top ~3-5 entries by relevance
 *    d. Formats injected memory (with confidence icons)
 *    e. Includes in system prompt to Claude
 *    f. Claude generates prose WITH context
 * 
 * 3. Key observation:
 *    - Character names trigger via KEYWORD (fast, deterministic)
 *    - Thematic concepts trigger via VECTOR (semantic)
 *    - No manual paste needed!
 */
export const GENERATION_FLOW_TEST = `
TEST SEQUENCE (3 Chapters to Verify):

Chapter 1: "The Meeting in Crimson Tavern"
- Summary: "Alice and Marcus meet Lyra in a tavern. Tension from past conflict."
- Expected auto-injected: 
  ✓ Alice (character + background)
  ✓ Marcus (character + conflict with Alice)
  ✓ Lyra (character)
  ✓ Possibly: Aethoria (setting context)
- Verify: Does Claude reference Alice's ice-blue eyes or Marcus's scar based on card?
  If YES: Coherence achieved!

Chapter 2: "On the Road North"
- Summary: "Party begins journey to Frozen Wastes. Discussion of quest goals."
- Expected auto-injected:
  ✓ Heart of Aether (MacGuffin motivation)
  ✓ Aethoria Politics (kingdom context)
  ✓ Magic System - Aether (world-building)
- Verify: Does Claude respect the "crystal sickness" magic cost mentioned in card?
  If YES: Magic system coherence locked!

Chapter 3: "First Encounter in Ice"
- Summary: "Party encounters danger. Alice's power is needed."
- Expected auto-injected:
  ✓ Alice's Magic System entry
  ✓ Marcus's Dawnbringer (potential ally artifact)
  ✓ Frozen Wastes geography
- Verify: Does Claude explain Alice's frost magic using the aether system consistently?
  If YES: Technical consistency maintained!

COHERENCE METRICS:
After 3 chapters, manually check:
1. "Alice's eyes" mentioned: ✓ or ✗
2. "Marcus's scar" mentioned: ✓ or ✗
3. "Aether magic has limits/costs": ✓ or ✗
4. "Frozen Wastes described consistently": ✓ or ✗
5. "Character motivations from cards used": ✓ or ✗

If 4/5 = Good coherence. If 5/5 = Zero drift achieved!
`;

/**
 * STEP 4: Scale Test (50k words)
 * 
 * Generate 40-50 chapters using the same story.
 * Heavy Lorebook should maintain coherence even at massive scale.
 */
export const SCALE_TEST = `
SCALE TEST: 50k-Word Story

Setup:
- Use the Aethoria story setup
- Configure: 50 chapters x ~1000 words = 50k total

Execution:
- Queue all 50 chapters for generation
- System auto-injects lorebook for each chapter
- Monitor costs in real-time

Critical Test Points:
1. Chapter 25: Does Alice still have her ice-blue eyes? (Vector + keyword match)
2. Chapter 37: Does Marcus still show PTSD from his scar? (Behavioral consistency)
3. Chapter 41: Can Claude explain new magic interactions using established aether rules? (Rule consistency)
4. Chapter 48-50: Do the party's motivations (from character_book) still drive decisions? (Narrative coherence)

Success Criteria:
✓ No hallucinations of Alice with different traits
✓ No contradictions in Marcus's character arc
✓ Magic system rules never violated
✓ Total cost < $15 USD (thanks to lorebook reducing context)
✓ Generation time < 2 hours for 50 chapters

After completing:
- Export story as PDF
- Share with non-AI reader - can they tell it was AI? Does coherence feel natural?
- That's the real test.
`;

/**
 * STEP 5: Failure Mode Testing
 * 
 * What happens when things break?
 */
export const FAILURE_MODES = `
TEST: User edits trigger keys to break matching

Scenario:
1. Alice entry has triggers: ["Alice", "Frost Mage", "ice-blue eyes"]
2. User edits triggers to: ["foobar"] (intentional sabotage)
3. Generate chapter 10

Result:
- Chapter mentions Alice frequently
- But keyword match fails (no "foobar" in context)
- Vector search might still find her (semantic "mage in ice"?)
- If vector alone fails too: Claude writes Alice without her card context
- Character drifts in that chapter

FIX:
1. User can re-import cards
2. Or system could validate/warn about dangerous edits
3. Or show "these chapters won't use this entry" warnings

LESSON:
User-editable triggers = power, but requires caution.
Production system should warn: "This edit will break existing chapters!"
`;

/**
 * STEP 6: Real-World Usage Flow
 */
export const REAL_WORLD_FLOW = `
USER JOURNEY (How they actually use it):

1. Week 1: Discovery
   - Import 10 favorite TavernAI cards (Alice, Marcus, side characters, world rules)
   - System creates lorebook (2-3 entries per card)
   - User sees total in sidebar: "23 entries"

2. Week 2: First Story
   - Create premise: "Adventure to save the world"
   - System generates outline (informed by lorebook)
   - User tweaks outline in UI
   - Imports lorebook again if needed
   - Generates Chapter 1

3. Core Writing Loop (Weeks 2-8):
   - Generate Chapter 2 → auto-inject works, sees character quoted from card
   - Feels like magic! No more "wait, what was the magic system again?"
   - Continues generating...
   - After 3 chapters, REALIZES: "I haven't had to manually paste the Bible once"
   - That's the aha moment

4. Month 2+: Mastery
   - Edit triggers for sometimes-relevant entries
   - Remove irrelevant entries
   - Add new entries from other cards mid-story
   - Generate with confidence knowing coherence is locked in

PAYOFF: 50k-word story where Claude has NEVER forgotten who anyone is.
Compare to: Monthly subscription to Sudowrite where you paste the Bible every chapter.
`;

export default {
  DEMO_CARDS,
  IMPORT_INSTRUCTIONS,
  GENERATION_FLOW_TEST,
  SCALE_TEST,
  FAILURE_MODES,
  REAL_WORLD_FLOW,
};
