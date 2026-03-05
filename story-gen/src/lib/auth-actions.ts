'use server';

import { createClient } from './supabase';
import { prisma } from './prisma';

export async function handleAuthCallback() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return;

  // Auto-create Profile if it doesn't exist
  const existing = await prisma.profile.findUnique({
    where: { authUserId: user.id },
  });

  if (!existing) {
    await prisma.profile.create({
      data: {
        authUserId: user.id,
        username: user.email?.split('@')[0] || null,
        displayName: user.user_metadata?.full_name || user.email?.split('@')[0],
      },
    });
  }
}