import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { prisma } from '@/lib/prisma';
import { generateOutline } from '@/lib/story-constructor';

/**
 * POST /api/stories/generate-outline
 * Generate hierarchical outline from premise + tags
 */
export async function POST(request: NextRequest) {
  try {
    const { premise, tags, title } = await request.json();

    // Validate input
    if (!premise || premise.length < 30) {
      return NextResponse.json(
        { message: 'Premise must be at least 30 characters' },
        { status: 400 }
      );
    }

    // Get authenticated user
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

    // Create a temporary story record to associate lorebook entries with
    // This allows us to search story-specific entries
    const tempStory = await prisma.story.create({
      data: {
        title: title || 'Untitled',
        premise,
        profileId: profile.id,
      },
    });

    // Generate outline
    const { outline, cost } = await generateOutline(
      premise,
      tags,
      tempStory.id,
      profile.id
    );

    return NextResponse.json({
      outline,
      cost: {
        inputTokens: cost.inputTokens,
        outputTokens: cost.outputTokens,
        costUsd: cost.costUsd,
      },
      tempStoryId: tempStory.id,
    });
  } catch (error) {
    console.error('Generate outline error:', error);
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : 'Failed to generate outline',
      },
      { status: 500 }
    );
  }
}
