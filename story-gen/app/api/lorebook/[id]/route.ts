import { NextRequest, NextResponse } from 'next/server';
import {
  updateLorebookEntryTriggers,
  deleteLorebookEntry,
} from '@/lib/lorebook';
import { createClient } from '@/lib/supabase';
import { prisma } from '@/lib/prisma';

/**
 * PUT /api/lorebook/:id
 * Update lorebook entry trigger keys
 *
 * Body:
 * {
 *   storyId: string,
 *   triggerKeys: string[]
 * }
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: entryId } = await params;
    const { storyId, triggerKeys } = await request.json();

    if (!storyId || !entryId || !triggerKeys || !Array.isArray(triggerKeys)) {
      return NextResponse.json(
        { message: 'Missing storyId, entryId, or triggerKeys' },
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

    // Verify ownership: entry must belong to user's story
    const entry = await prisma.lorebookEntry.findUnique({
      where: { id: entryId },
      include: { story: true },
    });

    if (!entry) {
      return NextResponse.json(
        { message: 'Entry not found' },
        { status: 404 }
      );
    }

    if (entry.story.profileId !== profile.id || entry.storyId !== storyId) {
      return NextResponse.json(
        { message: 'Not authorized to modify this entry' },
        { status: 403 }
      );
    }

    // Update trigger keys
    const updated = await updateLorebookEntryTriggers(entryId, triggerKeys);

    return NextResponse.json({
      success: true,
      message: 'Trigger keys updated',
      entry: updated,
    });
  } catch (error) {
    console.error('Lorebook update error:', error);
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : 'Failed to update entry',
      },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/lorebook/:id
 * Delete a lorebook entry
 *
 * Query params:
 * - storyId: string (for authorization)
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: entryId } = await params;
    const { searchParams } = new URL(request.url);
    const storyId = searchParams.get('storyId');

    if (!storyId || !entryId) {
      return NextResponse.json(
        { message: 'Missing storyId or entryId' },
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

    // Verify ownership
    const entry = await prisma.lorebookEntry.findUnique({
      where: { id: entryId },
      include: { story: true },
    });

    if (!entry) {
      return NextResponse.json(
        { message: 'Entry not found' },
        { status: 404 }
      );
    }

    if (entry.story.profileId !== profile.id || entry.storyId !== storyId) {
      return NextResponse.json(
        { message: 'Not authorized to delete this entry' },
        { status: 403 }
      );
    }

    // Delete entry
    await deleteLorebookEntry(entryId);

    return NextResponse.json({
      success: true,
      message: 'Entry deleted',
    });
  } catch (error) {
    console.error('Lorebook delete error:', error);
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : 'Failed to delete entry',
      },
      { status: 500 }
    );
  }
}
