import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { prisma } from '@/lib/prisma';

/**
 * DELETE /api/stories/:id
 * Delete a story and all associated data
 * Performs authorization check (user must own story)
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: storyId } = await params;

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

    // Get story and verify ownership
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
        { message: 'Not authorized to delete this story' },
        { status: 403 }
      );
    }

    // Delete story (cascades delete chapters, lorebook entries, etc)
    await prisma.story.delete({
      where: { id: storyId },
    });

    return NextResponse.json({
      success: true,
      message: 'Story deleted successfully',
    });
  } catch (error) {
    console.error('Story delete error:', error);
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : 'Failed to delete story',
      },
      { status: 500 }
    );
  }
}
