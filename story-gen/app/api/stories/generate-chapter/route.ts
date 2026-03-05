import { NextRequest, NextResponse } from 'next/server';
import { generateChapterProse } from '@/lib/story-constructor';
import {
  searchLorebookHybrid,
  formatLorebookForPrompt,
  extractEntities,
} from '@/lib/lorebook';
import { createClient } from '@/lib/supabase';
import { prisma } from '@/lib/prisma';
import type { Chapter, OutlineData } from '@/lib/story-constructor';

/**
 * POST /api/stories/generate-chapter
 * Generate prose for a single chapter with auto-triggered story memory injection
 * Request body: { storyId, chapter, previousChapters, outline }
 */
export async function POST(request: NextRequest) {
  try {
    const {
      storyId,
      chapter,
      previousChapters,
      outline,
    } = await request.json() as {
      storyId: string;
      chapter: Chapter;
      previousChapters: Array<{ title: string; prose: string }>;
      outline: OutlineData;
    };

    // Validate input
    if (!storyId || !chapter || !outline) {
      return NextResponse.json(
        { message: 'Missing storyId, chapter, or outline' },
        { status: 400 }
      );
    }

    // Get authenticated user for authorization
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { message: 'Not authenticated' },
        { status: 401 }
      );
    }

    // Get user's profile
    const profile = await prisma.profile.findUnique({
      where: { authUserId: user.id },
    });

    if (!profile) {
      return NextResponse.json(
        { message: 'User profile not found' },
        { status: 404 }
      );
    }

    // Auto-trigger: Build search context from chapter + recent prose
    const recentProse = previousChapters
      .slice(-2) // Last 2 chapters
      .map((ch) => ch.prose)
      .join('\n')
      .slice(-2000); // Last 2000 chars to keep input manageable

    const searchContext =
      `${outline.summary}\n${chapter.title}\n${chapter.summary}\n${recentProse}`;

    // Extract entities for keyword-first matching
    const entities = extractEntities(searchContext);

    // Hybrid search with auto-trigger
    const lorebookResults = await searchLorebookHybrid({
      query: searchContext,
      keywords: entities,
      storyId,
      profileId: profile.id,
      scoreThreshold: 0.65,
    });

    const lorebookContext = formatLorebookForPrompt(lorebookResults);

    // Generate chapter prose with auto-injected memory
    const { prose, cost } = await generateChapterProse(
      chapter,
      previousChapters,
      outline,
      lorebookContext
    );

    return NextResponse.json({
      prose,
      cost: {
        inputTokens: cost.inputTokens,
        outputTokens: cost.outputTokens,
        costUsd: cost.costUsd,
      },
      lorebookInjected: lorebookResults.length,
    });
  } catch (error) {
    console.error('Generate chapter error:', error);
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : 'Failed to generate chapter',
      },
      { status: 500 }
    );
  }
}
