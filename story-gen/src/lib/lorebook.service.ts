import { getOpenAIClient } from './ai-client';
import { prisma } from './prisma';

export interface LorebookResult {
  id: string;
  content: string;
  metadata: Record<string, any> | null;
  story_id: string | null;
  distance: number;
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
 * Search lorebook entries using hybrid approach: story-specific first, then global user entries
 * Uses pgvector cosine similarity (<-> operator)
 * @param storyId The story ID to search within
 * @param profileId The user's profile ID for global entries
 * @param query The search query text
 * @returns Top 5 lorebook entries by similarity
 */
export async function searchLorebookHybrid(
  storyId: string,
  profileId: string,
  query: string
): Promise<LorebookResult[]> {
  try {
    // Generate embedding for query
    const embedding = await generateEmbedding(query);
    const embeddingString = `[${embedding.join(',')}]`;

    // Query using pgvector cosine similarity
    // Priority: story-specific entries first (ORDER BY story_id DESC puts story entries first)
    const results = await prisma.$queryRaw<LorebookResult[]>`
      SELECT 
        id, 
        content, 
        metadata, 
        story_id,
        (embedding <-> ${embeddingString}::vector) as distance
      FROM lorebook_entries
      WHERE (story_id = ${storyId}::uuid OR profile_id = ${profileId}::uuid)
      ORDER BY 
        CASE WHEN story_id = ${storyId}::uuid THEN 0 ELSE 1 END,
        distance ASC
      LIMIT 5
    `;

    return results;
  } catch (error) {
    console.error('Vector search failed:', error);
    // Gracefully degrade: return empty array, outline will generate without lorebook context
    return [];
  }
}

/**
 * Format lorebook results for Claude context
 * @param results Lorebook entries from search
 * @returns Formatted string for Claude prompt
 */
export function formatLorebookForPrompt(results: LorebookResult[]): string {
  if (results.length === 0) {
    return 'No lorebook entries found. Generate freely.';
  }

  const entries = results
    .map((r) => `- ${r.content}`)
    .join('\n');

  return `Available lorebook context:\n${entries}`;
}
