import { NextRequest, NextResponse } from 'next/server';
import {
  searchLorebookHybrid,
  formatLorebookForPrompt,
  extractEntities,
} from '@/lib/lorebook';
import { createClient } from '@/lib/supabase';
import { prisma } from '@/lib/prisma';

/**
 * POST /api/lorebook/search
 * Perform hybrid search with keyword + vector matching
 *
 * Body:
 * {
 *   storyId: string,
 *   query: string,
 *   threshold?: number (default 0.65)
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const { storyId, query, threshold } = await request.json();

    if (!storyId || !query) {
      return NextResponse.json(
        { message: 'Missing storyId or query' },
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

    // Perform hybrid search
    const keywords = extractEntities(query);
    const results = await searchLorebookHybrid({
      query,
      keywords,
      storyId,
      profileId: profile.id,
      scoreThreshold: threshold ?? 0.65,
    });

    const formatted = formatLorebookForPrompt(results);

    return NextResponse.json({
      success: true,
      results,
      count: results.length,
      formatted,
    });
  } catch (error) {
    console.error('Lorebook search error:', error);
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : 'Search failed',
      },
      { status: 500 }
    );
  }
}
