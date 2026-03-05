import { NextRequest, NextResponse } from 'next/server';
import { getStoryLorebook } from '@/lib/lorebook';
import { createClient } from '@/lib/supabase';
import { prisma } from '@/lib/prisma';

/**
 * GET /api/lorebook
 * List all lorebook entries for a story
 *
 * Query params:
 * - storyId: string
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const storyId = searchParams.get('storyId');

    if (!storyId) {
      return NextResponse.json(
        { message: 'Missing storyId query parameter' },
        { status: 400 }
      );
    }

    // Authenticate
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

    // Verify story ownership
    const story = await prisma.story.findUnique({
      where: { id: storyId },
    });

    if (!story) {
      return NextResponse.json(
        { message: 'Story not found' },
        { status: 404 }
      );
    }

    if (story.profileId !== profile.id) {
      return NextResponse.json(
        { message: 'Not authorized to view this story' },
        { status: 403 }
      );
    }

    // Get lorebook entries
    const entries = await getStoryLorebook(storyId);

    return NextResponse.json({
      success: true,
      storyId,
      entries,
      count: entries.length,
    });
  } catch (error) {
    console.error('Lorebook list error:', error);
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : 'Failed to list entries',
      },
      { status: 500 }
    );
  }
}
