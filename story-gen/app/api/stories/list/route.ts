import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { prisma } from '@/lib/prisma';

/**
 * GET /api/stories/list
 * Get all stories for the authenticated user
 * Returns: { stories: StorySummary[] }
 */
export async function GET(request: NextRequest) {
  try {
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

    // Get all stories + chapter count
    const stories = await prisma.story.findMany({
      where: { profileId: profile.id },
      select: {
        id: true,
        title: true,
        premise: true,
        createdAt: true,
        tags: {
          select: {
            tag: {
              select: { name: true },
            },
          },
        },
        chapters: {
          select: { id: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Format response
    const formattedStories = stories.map((story) => ({
      id: story.id,
      title: story.title,
      premise: story.premise || '',
      createdAt: story.createdAt.toISOString(),
      chapterCount: story.chapters.length,
      tags: story.tags.map((t) => t.tag.name),
    }));

    return NextResponse.json({
      success: true,
      stories: formattedStories,
      count: formattedStories.length,
    });
  } catch (error) {
    console.error('Stories list error:', error);
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : 'Failed to list stories',
      },
      { status: 500 }
    );
  }
}
