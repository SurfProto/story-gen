import { NextRequest, NextResponse } from 'next/server';
import { bulkImportCards } from '@/lib/tavernai-parser';
import { createClient } from '@/lib/supabase';
import { prisma } from '@/lib/prisma';

/**
 * POST /api/lorebook/import
 * Bulk import TavernAI character cards into a story's lorebook
 *
 * Body:
 * {
 *   storyId: string,
 *   cards: TavernAICard[] (JSON card objects)
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const { storyId, cards } = await request.json();

    if (!storyId || !cards || !Array.isArray(cards)) {
      return NextResponse.json(
        { message: 'Missing storyId or cards array' },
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

    // Verify story ownership
    const story = await prisma.story.findUnique({
      where: { id: storyId },
      include: { profile: true },
    });

    if (!story) {
      return NextResponse.json(
        { message: 'Story not found' },
        { status: 404 }
      );
    }

    const profile = await prisma.profile.findUnique({
      where: { authUserId: user.id },
    });

    if (!profile || story.profileId !== profile.id) {
      return NextResponse.json(
        { message: 'Not authorized to modify this story' },
        { status: 403 }
      );
    }

    // Perform bulk import
    const importedCount = await bulkImportCards(storyId, cards);

    return NextResponse.json({
      success: true,
      message: `Imported ${importedCount} lorebook entries from ${cards.length} characters`,
      imported: importedCount,
      totalCards: cards.length,
    });
  } catch (error) {
    console.error('Lorebook import error:', error);
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : 'Failed to import cards',
      },
      { status: 500 }
    );
  }
}
