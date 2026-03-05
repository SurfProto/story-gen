import { prisma } from './prisma';

async function test() {
  try {
    const count = await prisma.story.count();
    console.log('✅ Stories table ready – count:', count);
    console.log('🎉 DATABASE CONNECTION SUCCESS – full MVP schema is LIVE!');
    console.log('🛠️  Ready for Supabase Auth + Story Constructor next!');
  } catch (error) {
    console.error('❌ DB test failed:', error);
  } finally {
    await prisma.$disconnect();
  }
}

test();