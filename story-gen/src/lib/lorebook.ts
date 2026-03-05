import { getOpenAIClient } from './ai-client';
import { prisma } from './prisma';

/**
 * Scored lorebook result with metadata
 */
export interface ScoredLorebookEntry {
  id: string;
  content: string;
  metadata: Record<string, any> | null;
  storyId: string | null;
  triggerKeys: string[];
  vectorDistance: number;
  keywordMatch: boolean;
  relevanceScore: number; // 0-1 combined score
}

/**
 * Search options for hybrid lorebook search
 */
export interface LorebookSearchOptions {
  query: string;
  keywords?: string[];
  topK?: number;
  scoreThreshold?: number; // 0.65 default
  storyId: string;
  profileId: string;
}

/**
 * Generate a 1536-dimensional embedding using OpenAI text-embedding-3-small
 * @param text The text to embed
 * @returns Embedding vector
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const openai = getOpenAIClient();
  const response = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: text,
  });
  return response.data[0].embedding;
}

/**
 * Extract named entities (simple: capitalized phrases, quoted names)
 * Used for keyword-based auto-trigger
 * @param text The text to extract entities from
 * @returns Array of entity strings
 */
export function extractEntities(text: string): string[] {
  const entities: string[] = [];

  // Match capitalized phrases (e.g., "Alice", "Bob Smith", "The Citadel")
  const capitalizedRegex = /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g;
  const capitalized = text.match(capitalizedRegex) || [];

  // Match quoted names (e.g., "Alice", 'Bob')
  const quotedRegex = /["']([^"']+)["']/g;
  let quoted;
  while ((quoted = quotedRegex.exec(text)) !== null) {
    entities.push(quoted[1]);
  }

  // Combine and deduplicate, filter short entities
  const allEntities = [...new Set([...capitalized, ...entities])];
  return allEntities.filter((e) => e.length > 2);
}

/**
 * Keyword search against triggerKeys array (case-insensitive)
 * @param text The text to search in
 * @param triggerKeys Array of keywords to match
 * @returns True if any triggerKey matches (substring or full word)
 */
export function matchKeywords(text: string, triggerKeys: string[]): boolean {
  if (!triggerKeys || triggerKeys.length === 0) {
    return false;
  }

  const lowerText = text.toLowerCase();
  return triggerKeys.some((key) => {
    const lowerKey = key.toLowerCase();
    // Match as full word or substring in entity context
    return (
      lowerText.includes(lowerKey) ||
      new RegExp(`\\b${lowerKey}\\b`, 'i').test(lowerText)
    );
  });
}

/**
 * Convert vector distance (0.0 = identical, 2.0 = opposite) to similarity score (0-1)
 * Using exponential decay: score = e^(-distance^2)
 * @param distance Vector distance from pgvector
 * @returns Similarity score 0-1
 */
export function vectorDistanceToScore(distance: number): number {
  // Clamp distance to [0, 2] range
  const clamped = Math.max(0, Math.min(2, distance));
  // Exponential: at distance 0 → score 1, at distance 1.0 → score 0.36, at distance 2.0 → score 0.018
  return Math.exp(-(clamped * clamped));
}

/**
 * Calculate combined relevance score from keyword + vector signals
 * @param keywordMatch Whether text matched any triggerKeys
 * @param vectorScore Vector similarity score (0-1)
 * @returns Combined relevance score (0-1)
 */
export function calculateRelevanceScore(
  keywordMatch: boolean,
  vectorScore: number
): number {
  if (keywordMatch) {
    // Keyword match = keyword bonus (0.5) + vector score (0.5)
    // Min score from keyword: 0.5
    return Math.max(0.5, Math.min(1, 0.5 + vectorScore * 0.5));
  }
  // No keyword match: purely vector-based
  return vectorScore;
}

/**
 * Determine adaptive K (how many entries to retrieve)
 * Based on number of unique characters mentioned in story
 * @param storyId Story being generated
 * @returns Adaptive K value (3-8)
 */
export async function getAdaptiveK(storyId: string): Promise<number> {
  try {
    const story = await prisma.story.findUnique({
      where: { id: storyId },
      include: { characters: true },
    });

    if (!story) return 3;

    const characterCount = story.characters.length;
    // K = 3 baseline + 1 for every 5 characters, capped at 8
    return Math.min(8, 3 + Math.ceil(characterCount / 5));
  } catch (error) {
    console.error('Failed to calculate adaptive K:', error);
    return 3; // Fallback
  }
}

/**
 * Hybrid search combining keyword + vector matching
 * Returns top K entries filtered by relevance threshold
 * @param options Search parameters
 * @returns Sorted array of scored entries
 */
export async function searchLorebookHybrid(
  options: LorebookSearchOptions
): Promise<ScoredLorebookEntry[]> {
  const {
    query,
    keywords = [],
    storyId,
    profileId,
    scoreThreshold = 0.65,
  } = options;

  try {
    // Extract entities from query if keywords not provided
    const searchKeywords = keywords.length > 0 ? keywords : extractEntities(query);

    // Generate embedding for vector search
    const embedding = await generateEmbedding(query);
    const embeddingString = `[${embedding.join(',')}]`;

    // Retrieve all entries (story-scoped first) with vector distances
    const rawResults = await prisma.$queryRaw<
      Array<{
        id: string;
        content: string;
        metadata: Record<string, any> | null;
        story_id: string | null;
        trigger_keys: string[];
        distance: number;
      }>
    >`
      SELECT 
        id, 
        content, 
        metadata, 
        story_id,
        trigger_keys,
        (embedding <-> ${embeddingString}::vector) as distance
      FROM lorebook_entries
      WHERE (story_id = ${storyId}::uuid)
      ORDER BY 
        distance ASC
      LIMIT 100
    `;

    // Score each result
    const scored: ScoredLorebookEntry[] = rawResults
      .map((r) => {
        const vectorScore = vectorDistanceToScore(r.distance);
        const keywordMatch = matchKeywords(
          query,
          r.trigger_keys || []
        );
        const relevanceScore = calculateRelevanceScore(
          keywordMatch,
          vectorScore
        );

        return {
          id: r.id,
          content: r.content,
          metadata: r.metadata,
          storyId: r.story_id,
          triggerKeys: r.trigger_keys || [],
          vectorDistance: r.distance,
          keywordMatch,
          relevanceScore,
        };
      })
      .filter((entry) => entry.relevanceScore >= scoreThreshold)
      .sort((a, b) => b.relevanceScore - a.relevanceScore);

    // Adaptive K: get more entries if story has many characters
    const adaptiveK = await getAdaptiveK(storyId);
    return scored.slice(0, adaptiveK);
  } catch (error) {
    console.error('Lorebook hybrid search failed:', error);
    return [];
  }
}

/**
 * Format scored lorebook results for Claude system prompt
 * Includes metadata tags and confidence indicators
 * @param results Scored entries from hybrid search
 * @returns Formatted string for injection into Claude context
 */
export function formatLorebookForPrompt(
  results: ScoredLorebookEntry[]
): string {
  if (results.length === 0) {
    return ''; // Empty if no results; don't add noise
  }

  const formatted = results
    .map((r, idx) => {
      const confidence =
        r.relevanceScore > 0.8
          ? '█'
          : r.relevanceScore > 0.7
            ? '▓'
            : '░';

      const tags =
        r.metadata?.tags && Array.isArray(r.metadata.tags)
          ? ` [${r.metadata.tags.join(', ')}]`
          : '';

      const source = r.metadata?.source ? ` (from ${r.metadata.source})` : '';

      return `${idx + 1}. ${confidence} ${r.content}${tags}${source}`;
    })
    .join('\n\n');

  return `STORY MEMORY AUTO-INJECTED (high confidence auto-trigger):\n${formatted}\n\nUse these entries for character/world consistency.`;
}

/**
 * Create or update a lorebook entry
 * @param storyId Story the entry belongs to
 * @param content The entry content
 * @param triggerKeys Array of keywords that trigger this entry
 * @param metadata Optional metadata (tags, source, etc)
 * @returns Created/updated entry
 */
export async function createLorebookEntry(
  storyId: string,
  content: string,
  triggerKeys: string[],
  metadata?: Record<string, any>
) {
  // Generate embedding for the content
  const embedding = await generateEmbedding(content);
  const embeddingString = `[${embedding.join(',')}]`;

  // Create entry first
  const entry = await prisma.lorebookEntry.create({
    data: {
      storyId,
      content,
      triggerKeys,
      metadata: metadata || {},
    },
  });

  // Update embedding via raw SQL (Unsupported type workaround)
  try {
    await prisma.$executeRaw`
      UPDATE lorebook_entries 
      SET embedding = ${embeddingString}::vector 
      WHERE id = ${entry.id}::uuid
    `;
  } catch (err) {
    console.error('Failed to set embedding:', err);
  }

  return entry;
}

/**
 * Update lorebook entry triggerKeys (user editing)
 * @param entryId Entry to update
 * @param newTriggerKeys Updated keyword array
 */
export async function updateLorebookEntryTriggers(
  entryId: string,
  newTriggerKeys: string[]
) {
  return prisma.lorebookEntry.update({
    where: { id: entryId },
    data: { triggerKeys: newTriggerKeys },
  });
}

/**
 * Get all lorebook entries for a story with metadata
 * @param storyId Story to fetch lorebook for
 * @returns Array of entries
 */
export async function getStoryLorebook(storyId: string) {
  return prisma.lorebookEntry.findMany({
    where: { storyId },
    select: {
      id: true,
      content: true,
      triggerKeys: true,
      metadata: true,
    },
  });
}

/**
 * Delete a lorebook entry
 * @param entryId Entry to delete
 */
export async function deleteLorebookEntry(entryId: string) {
  return prisma.lorebookEntry.delete({
    where: { id: entryId },
  });
}
