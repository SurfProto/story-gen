'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Plus, Trash2, Eye } from 'lucide-react';

interface StorySummary {
  id: string;
  title: string;
  premise: string;
  createdAt: string;
  chapterCount: number;
  tags: string[];
}

/**
 * Dashboard: List all stories for the authenticated user
 * Shows story cards with chapter count, created date, tags
 * Quick actions: View, Delete, Create New
 */
export default function DashboardPage() {
  const router = useRouter();
  const [stories, setStories] = useState<StorySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Load stories on mount
  useEffect(() => {
    loadStories();
  }, []);

  const loadStories = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/stories/list');

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to load stories');
      }

      const data = await response.json();
      setStories(data.stories || []);
      setError('');
    } catch (err) {
      console.error('Failed to load stories:', err);
      setError(
        err instanceof Error ? err.message : 'Failed to load stories'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (storyId: string) => {
    if (
      !confirm(
        'Are you sure you want to delete this story? This cannot be undone.'
      )
    ) {
      return;
    }

    try {
      setDeletingId(storyId);
      const response = await fetch(`/api/stories/${storyId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete story');
      }

      setStories((prev) => prev.filter((s) => s.id !== storyId));
    } catch (err) {
      console.error('Delete failed:', err);
      alert('Failed to delete story');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="container mx-auto py-8 px-4">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold mb-2">Story Dashboard</h1>
            <p className="text-gray-600">
              {stories.length} {stories.length === 1 ? 'story' : 'stories'} created
            </p>
          </div>
          <Link href="/app/stories/new">
            <Button size="lg" className="gap-2">
              <Plus className="w-5 h-5" />
              New Story
            </Button>
          </Link>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <Card className="mb-6 bg-red-50 border-red-200">
          <CardContent className="pt-4">
            <p className="text-red-800">{error}</p>
            <Button
              onClick={loadStories}
              variant="outline"
              size="sm"
              className="mt-2"
            >
              Try Again
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Loading state */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="text-center">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-gray-400" />
            <p className="text-gray-600">Loading stories...</p>
          </div>
        </div>
      ) : stories.length === 0 ? (
        /* Empty state */
        <Card>
          <CardContent className="pt-12 text-center py-12">
            <h3 className="text-lg font-semibold mb-2">No stories yet</h3>
            <p className="text-gray-600 mb-6">
              Click "New Story" to create your first story with the Heavy Lorebook system.
            </p>
            <Link href="/app/stories/new">
              <Button className="gap-2">
                <Plus className="w-4 h-4" />
                Create Your First Story
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        /* Stories grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {stories.map((story) => (
            <Card key={story.id} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <CardTitle className="line-clamp-2">{story.title}</CardTitle>
                <CardDescription className="text-xs text-gray-500">
                  {new Date(story.createdAt).toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Premise */}
                <p className="text-sm text-gray-700 line-clamp-3">
                  {story.premise}
                </p>

                {/* Stats */}
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="bg-blue-50 rounded p-2">
                    <p className="text-sm text-gray-600">Chapters</p>
                    <p className="font-semibold text-blue-600">
                      {story.chapterCount}
                    </p>
                  </div>
                  <div className="bg-purple-50 rounded p-2">
                    <p className="text-sm text-gray-600">Tags</p>
                    <p className="font-semibold text-purple-600">
                      {story.tags.length}
                    </p>
                  </div>
                </div>

                {/* Tags display */}
                {story.tags.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {story.tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-1 text-xs bg-gray-100 text-gray-700 rounded"
                      >
                        {tag}
                      </span>
                    ))}
                    {story.tags.length > 3 && (
                      <span className="px-2 py-1 text-xs bg-gray-100 text-gray-600 rounded">
                        +{story.tags.length - 3} more
                      </span>
                    )}
                  </div>
                )}

                {/* Actions */}
                <div className="flex gap-2 pt-2">
                  <Link href={`/app/stories/${story.id}`} className="flex-1">
                    <Button variant="outline" size="sm" className="w-full gap-2">
                      <Eye className="w-4 h-4" />
                      View
                    </Button>
                  </Link>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-red-600 hover:text-red-700"
                    disabled={deletingId === story.id}
                    onClick={() => handleDelete(story.id)}
                  >
                    {deletingId === story.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Trash2 className="w-4 h-4" />
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
