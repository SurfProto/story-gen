import { getAnthropicClient } from './ai-client';
import {
  searchLorebookHybrid,
  formatLorebookForPrompt,
  extractEntities,
} from './lorebook';
import { prisma } from './prisma';

/**
 * Cost calculation from Claude usage
 */
export interface CostCalculation {
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

/**
 * Scene structure
 */
export interface Scene {
  title: string;
  summary: string;
  keyElements: string[];
}

/**
 * Chapter structure
 */
export interface Chapter {
  title: string;
  summary: string;
  scenes: Scene[];
}

/**
 * Act structure
 */
export interface Act {
  title: string;
  chapters: Chapter[];
}

/**
 * Full outline structure
 */
export interface OutlineData {
  title: string;
  summary: string;
  acts: Act[];
}

/**
 * Retry helper with exponential backoff (1.5s → 3s → 6s)
 * Handles 429 (rate limit) and 529 (overload) with graceful degradation
 */
export async function callClaudeWithRetry(
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  systemPrompt: string,
  maxRetries: number = 3
) {
  const anthropic = getAnthropicClient();
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      const response = await anthropic.messages.create({
        model: 'claude-sonnet-4-5-20250929',
        max_tokens: 4096,
        system: systemPrompt,
        messages,
      });

      return response;
    } catch (error: any) {
      const status = error.status;

      // 429: Rate limit — retry with backoff
      if (status === 429 && i < maxRetries - 1) {
        const waitMs = Math.pow(2, i) * 1500; // 1.5s, 3s, 6s
        console.log(`Rate limit hit. Retrying in ${waitMs / 1000}s...`);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }

      // 529: Anthropic overloaded
      if (status === 529) {
        throw new Error('Claude is overloaded. Please try again in 30 seconds.');
      }

      // Other errors: throw immediately
      throw error;
    }
  }

  throw new Error('Max retries exceeded');
}

/**
 * Calculate cost from Claude usage
 * Pricing: input $0.000003/token, output $0.000015/token
 */
export function calculateCost(usage: any): CostCalculation {
  const inputTokens = usage.input_tokens || 0;
  const outputTokens = usage.output_tokens || 0;
  const costUsd = inputTokens * 0.000003 + outputTokens * 0.000015;

  return {
    inputTokens,
    outputTokens,
    costUsd: Math.round(costUsd * 10000) / 10000, // Round to 4 decimals
  };
}

/**
 * Generate hierarchical outline: Acts → Chapters → Scenes
 */
export async function generateOutline(
  premise: string,
  tags: string[],
  storyId: string,
  profileId: string
): Promise<{ outline: OutlineData; cost: CostCalculation }> {
  // Search lorebook for context using new hybrid search
  const lorebookResults = await searchLorebookHybrid({
    query: premise + ' ' + tags.join(' '),
    keywords: extractEntities(premise),
    storyId,
    profileId,
    scoreThreshold: 0.65,
  });
  const lorebookContext = formatLorebookForPrompt(lorebookResults);

  const systemPrompt = `You are an expert story architect. Your task is to create a hierarchical outline for a story.

The outline must follow this structure:
- 2-5 Acts
- 3-5 Chapters per Act
- 2-4 Scenes per Chapter

Each scene must have:
- title: Catchy scene title
- summary: 1-2 sentence summary
- keyElements: Array of 2-3 key plot points or character moments

Return ONLY valid JSON, no markdown or explanation.`;

  const userPrompt = `Create an outline for this story:

Premise: ${premise}
Tags: ${tags.join(', ')}

${lorebookContext}

Return JSON with this shape:
{
  "title": "Story Title",
  "summary": "One paragraph summary",
  "acts": [
    {
      "title": "Act Title",
      "chapters": [
        {
          "title": "Chapter Title",
          "summary": "Chapter summary",
          "scenes": [
            {
              "title": "Scene Title",
              "summary": "Scene summary",
              "keyElements": ["element1", "element2"]
            }
          ]
        }
      ]
    }
  ]
}`;

  const response = await callClaudeWithRetry(
    [{ role: 'user', content: userPrompt }],
    systemPrompt
  );

  const cost = calculateCost(response.usage);
  const content = response.content[0];

  if (content.type !== 'text') {
    throw new Error('Unexpected response type from Claude');
  }

  // Parse JSON from response
  let outline: OutlineData;
  try {
    outline = JSON.parse(content.text);
  } catch (e) {
    console.error('Failed to parse outline JSON:', content.text);
    throw new Error('Failed to parse outline. Please try again.');
  }

  return { outline, cost };
}

/**
 * Build story memory from previously generated chapters
 * Used to inject consistency context into next chapter
 */
export function buildStoryMemory(
  previousChapters: Array<{ title: string; prose: string }>,
  outline: OutlineData
): string {
  if (previousChapters.length === 0) {
    return 'Beginning of story. No previous context.';
  }

  const chapterSummaries = previousChapters
    .map((ch, i) => `Chapter ${i + 1} (${ch.title}): ${ch.prose.slice(0, 200)}...`)
    .join('\n');

  return `Story so far:\n${chapterSummaries}\n\nRemember to maintain consistency with the outline and these previous chapters.`;
}

/**
 * Generate prose for a single chapter
 * Injects story memory for consistency
 */
export async function generateChapterProse(
  chapterData: Chapter,
  previousChapters: Array<{ title: string; prose: string }>,
  outline: OutlineData,
  lorebookContext: string
): Promise<{ prose: string; cost: CostCalculation }> {
  const storyMemory = buildStoryMemory(previousChapters, outline);

  const systemPrompt = `You are a talented fiction writer. Write the next chapter of a story, maintaining consistency with:
- The chapter outline provided
- Previous chapters and story memory
- Any lorebook constraints

Write approximately 1000-1500 words. Focus on vivid prose, character development, and advancing the plot as outlined.`;

  const userPrompt = `Write this chapter:

Chapter Title: ${chapterData.title}
Chapter Summary: ${chapterData.summary}

Scenes to cover:
${chapterData.scenes.map((s) => `- ${s.title}: ${s.summary} (key: ${s.keyElements.join(', ')})`).join('\n')}

Story Context:
${storyMemory}

Lorebook:
${lorebookContext}

Write the chapter now:`;

  const response = await callClaudeWithRetry(
    [{ role: 'user', content: userPrompt }],
    systemPrompt
  );

  const cost = calculateCost(response.usage);
  const content = response.content[0];

  if (content.type !== 'text') {
    throw new Error('Unexpected response type from Claude');
  }

  return { prose: content.text, cost };
}

/**
 * Final consistency check across entire story
 * Optional for MVP, but included for completeness
 */
export async function finalConsistencyCheck(
  outline: OutlineData,
  allProse: string,
  premise: string,
  lorebookContext: string
): Promise<{ feedback: string; cost: CostCalculation }> {
  const systemPrompt = `You are a story editor. Review the generated story for:
1. Consistency with outline
2. Character consistency
3. Plot coherence
4. Lorebook violations
5. Timeline issues

Return a brief JSON report:
{
  "issues": ["issue1", "issue2"],
  "overallQuality": "good|fair|poor",
  "suggestions": ["suggestion1"]
}`;

  const userPrompt = `Review this generated story:

Original Premise: ${premise}

Outline Summary:
${outline.summary}

Story Prose (first 1000 chars):
${allProse.slice(0, 1000)}...

Lorebook:
${lorebookContext}

Provide feedback as JSON.`;

  const response = await callClaudeWithRetry(
    [{ role: 'user', content: userPrompt }],
    systemPrompt
  );

  const cost = calculateCost(response.usage);
  const content = response.content[0];

  if (content.type !== 'text') {
    throw new Error('Unexpected response type from Claude');
  }

  return { feedback: content.text, cost };
}

/**
 * Auto-suggest 3 tags based on premise (quick Claude call)
 * Used for tag suggestions in UI
 */
export async function suggestTags(premise: string): Promise<string[]> {
  const systemPrompt = `You are a story genre expert. Return ONLY a JSON array of 3 genre/tags for the given premise. Example: ["romance", "fantasy", "mystery"]`;

  const userPrompt = `Suggest 3 tags for: ${premise}`;

  try {
    const response = await callClaudeWithRetry(
      [{ role: 'user', content: userPrompt }],
      systemPrompt
    );

    const content = response.content[0];
    if (content.type !== 'text') {
      return [];
    }

    const tags = JSON.parse(content.text);
    return Array.isArray(tags) ? tags.slice(0, 3) : [];
  } catch (e) {
    console.error('Tag suggestion failed:', e);
    return [];
  }
}
