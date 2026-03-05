import { prisma } from './prisma';
import { generateEmbedding } from './lorebook';
import * as zlib from 'zlib';
import * as util from 'util';

const inflate = util.promisify(zlib.inflate);

/**
 * TavernAI Character Card Structure (simplified)
 * Supports both Character.AI JSON and Tavern PNG formats
 */
export interface TavernAICard {
  name: string;
  description: string;
  personality?: string;
  scenario?: string;
  first_mes?: string;
  mes_example?: string;
  aliases?: string[];
  character_book?: {
    entries?: Array<{
      keys: string[];
      content: string;
      name?: string;
    }>;
  };
  // Legacy/alternative fields
  char_name?: string;
  char_persona?: string;
}

/**
 * Parsed lorebook entry from TavernAI card
 */
export interface ParsedLorebookEntry {
  content: string;
  triggerKeys: string[];
  metadata: {
    source: 'tavernai';
    characterName: string;
    aliases?: string[];
    tags?: string[];
  };
}

/**
 * Extract character description and aliases from TavernAI card
 * Creates a primary lorebook entry per character
 */
function extractCharacterEntry(card: TavernAICard): ParsedLorebookEntry {
  const name = card.name || card.char_name || 'Unknown';
  const description = card.description || card.char_persona || '';
  const aliases = card.aliases || [];

  // Build comprehensive character summary
  const content = [
    `CHARACTER: ${name}`,
    description,
    card.personality ? `Personality: ${card.personality}` : '',
    card.scenario ? `Scenario: ${card.scenario}` : '',
    card.first_mes ? `Characteristic opening: ${card.first_mes}` : '',
  ]
    .filter((s) => s)
    .join('\n');

  // Trigger keys: name + all aliases + location/keywords from description
  const triggerKeys = [name, ...aliases];

  // Extract location keywords (simple heuristic: capitalized location names)
  const locationMatches =
    description.match(/(?:city|town|kingdom|castle|realm|land) of ([A-Z]\w+)/gi) || [];
  triggerKeys.push(...locationMatches);

  return {
    content,
    triggerKeys: [...new Set(triggerKeys)], // Deduplicate
    metadata: {
      source: 'tavernai',
      characterName: name,
      aliases,
      tags: ['character'],
    },
  };
}

/**
 * Extract lorebook entries from character_book (custom world info)
 * These are additional context entries the card creator defined
 */
function extractCharacterBook(
  card: TavernAICard,
  characterName: string
): ParsedLorebookEntry[] {
  const entries: ParsedLorebookEntry[] = [];

  if (!card.character_book?.entries) {
    return entries;
  }

  for (const bookEntry of card.character_book.entries) {
    if (!bookEntry.content || !bookEntry.keys) {
      continue;
    }

    entries.push({
      content: bookEntry.content,
      triggerKeys: bookEntry.keys,
      metadata: {
        source: 'tavernai',
        characterName: bookEntry.name || characterName,
        tags: ['world-info', 'character-book'],
      },
    });
  }

  return entries;
}

/**
 * Parse a single TavernAI JSON card
 * Returns all lorebook entries extracted from the card
 */
function parseCardJSON(jsonData: TavernAICard): ParsedLorebookEntry[] {
  const entries: ParsedLorebookEntry[] = [];

  // Main character entry
  entries.push(extractCharacterEntry(jsonData));

  // Additional character book entries
  const characterName = jsonData.name || 'Unknown';
  entries.push(...extractCharacterBook(jsonData, characterName));

  return entries;
}

/**
 * Parse PNG card (TavernAI format)
 * PNG cards store base64-encoded, zlib-compressed JSON in the file
 * This is a simplified implementation; full PNG parsing would require image library
 * @param buffer PNG file buffer
 * @returns Parsed card or null if invalid
 */
function parsePNGCard(buffer: Buffer): TavernAICard | null {
  // TavernAI PNG cards have metadata in their EXIF/text chunks
  // This is a placeholder for actual PNG parsing
  // In production, use `sharp` or `png-metadata` library
  console.warn(
    'PNG card parsing requires additional setup. Implement with png-metadata lib.'
  );
  return null;
}

/**
 * Bulk import lorebook entries from TavernAI cards
 * Supports multiple cards (array of JSON objects or file data)
 * @param storyId Story to import into
 * @param cards Array of TavernAI card objects
 * @returns Number of entries created
 */
export async function bulkImportCards(
  storyId: string,
  cards: TavernAICard[]
): Promise<number> {
  let totalEntries = 0;

  // Validate story exists
  const story = await prisma.story.findUnique({
    where: { id: storyId },
  });

  if (!story) {
    throw new Error(`Story ${storyId} not found`);
  }

  // Process each card
  for (const card of cards) {
    try {
      const entries = parseCardJSON(card);

      // Create database entries
      for (const entry of entries) {
        try {
          // Generate embedding for search
          const embedding = await generateEmbedding(entry.content);
          const embeddingString = `[${embedding.join(',')}]`;

          const createdEntry = await prisma.lorebookEntry.create({
            data: {
              storyId,
              content: entry.content,
              triggerKeys: entry.triggerKeys,
              metadata: entry.metadata,
            },
          });

          // Update embedding via raw SQL (Unsupported type workaround)
          try {
            await prisma.$executeRaw`
              UPDATE lorebook_entries 
              SET embedding = ${embeddingString}::vector 
              WHERE id = ${createdEntry.id}::uuid
            `;
          } catch (embeddingErr) {
            console.error('Failed to set embedding:', embeddingErr);
          }

          totalEntries++;
        } catch (err) {
          console.error(`Failed to create entry for ${card.name}:`, err);
        }
      }
    } catch (err) {
      console.error(`Failed to process card ${card.name}:`, err);
      continue;
    }
  }

  return totalEntries;
}

/**
 * Parse CSV-like bulk import format
 * Simple format: name,description,aliases,trigger_keys
 * @param csvContent CSV string
 * @returns Array of TavernAI cards
 */
export function parseCSVCards(csvContent: string): TavernAICard[] {
  const lines = csvContent.split('\n').filter((line) => line.trim());
  if (lines.length < 2) {
    return []; // Must have header + at least 1 data row
  }

  const cards: TavernAICard[] = [];
  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map((v) => v.trim());

    const card: TavernAICard = {
      name: values[header.indexOf('name')] || `Character ${i}`,
      description: values[header.indexOf('description')] || '',
      aliases: values[header.indexOf('aliases')]
        ?.split(';')
        .map((a) => a.trim())
        .filter((a) => a),
    };

    cards.push(card);
  }

  return cards;
}

/**
 * Validate a TavernAI card before import
 * Checks for required fields
 */
export function validateCard(card: TavernAICard): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!card.name && !card.char_name) {
    errors.push('Card must have a name field');
  }

  if (!card.description && !card.char_persona) {
    errors.push('Card must have a description field');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Get sample TavernAI card for testing/documentation
 */
export function getSampleCard(): TavernAICard {
  return {
    name: 'Alice the Mage',
    description:
      'Alice is a mysterious mage from the Kingdom of Aethoria. She has silver hair and ice-blue eyes. Known for her cold demeanor and powerful frost spells.',
    personality: 'Reserved, calculated, intelligent, sarcastic',
    scenario: 'You meet Alice in the tavern before the grand quest.',
    aliases: ['Alice', 'The Frost Mage', 'Lady Alice'],
    character_book: {
      entries: [
        {
          name: 'Alice background',
          keys: ['Alice', 'mage', 'Aethoria'],
          content:
            'Alice was banished from Aethoria after she refused to use her powers for the crown. She now seeks redemption.',
        },
        {
          name: 'Magic rules',
          keys: ['magic', 'spells', 'aether'],
          content:
            'Magic in this world comes from aether crystals. Overuse causes crystal sickness.',
        },
      ],
    },
  };
}
