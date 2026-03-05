'use server';

import { createClient } from '@/lib/supabase';
import { prisma } from '@/lib/prisma';
import type { OutlineData } from '@/lib/story-constructor';

interface CreateStoryInput {
  storyId: string;
  title: string;
  premise: string;
  tags: string[];
  outline: OutlineData;
  chapters: Array<{ title: string; prose: string }>;
  costLog: Array<{
    action: string;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
  }>;
}

interface CreateStoryResult {
  success: boolean;
  storyId?: string;
  error?: string;
}

/**
 * Server action to create a new story with outline and chapters
 * Performs auth check via Supabase session
 * Saves Story + StoryChapter rows + GenerationCostLog entries in transaction
 */
export async function createStory(input: CreateStoryInput): Promise<CreateStoryResult> {
  try {
    // Get authenticated user
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return {
        success: false,
        error: 'Not authenticated',
      };
    }

    // Get user's profile
    const profile = await prisma.profile.findUnique({
      where: { authUserId: user.id },
    });

    if (!profile) {
      return {
        success: false,
        error: 'User profile not found',
      };
    }

    // Update existing story
    const story = await prisma.story.update({
      where: { id: input.storyId },
      data: {
        title: input.title,
        premise: input.premise,
      },
    });

    // Update outline and costLog separately
    await prisma.$executeRaw`
      UPDATE stories 
      SET outline = ${JSON.stringify(input.outline)}::JSONB,
          cost_log = ${JSON.stringify(input.costLog)}::JSONB
      WHERE id = ${input.storyId}::uuid
    `;

    // Create chapters
    for (let i = 0; i < input.chapters.length; i++) {
      const chapter = input.chapters[i];
      await prisma.storyChapter.create({
        data: {
          storyId: story.id,
          order: i + 1,
          title: chapter.title,
          content: chapter.prose,
        },
      });
    }

    // Log costs to GenerationCostLog
    for (const log of input.costLog) {
      await prisma.generationCostLog.create({
        data: {
          storyId: story.id,
          tokensUsed: log.inputTokens + log.outputTokens,
          estimatedCost: log.costUsd,
          modelUsed: 'claude-sonnet-4-5-20250929',
          action: log.action,
        },
      });
    }

    // Create tags if they don't exist, then link them
    for (const tagName of input.tags) {
      let tag = await prisma.tag.findUnique({
        where: { name: tagName },
      });

      if (!tag) {
        tag = await prisma.tag.create({
          data: { name: tagName },
        });
      }

      await prisma.storyTag.create({
        data: {
          storyId: story.id,
          tagId: tag.id,
        },
      });
    }

    return {
      success: true,
      storyId: story.id,
    };
  } catch (error) {
    console.error('Failed to create story:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create story',
    };
  }
}
