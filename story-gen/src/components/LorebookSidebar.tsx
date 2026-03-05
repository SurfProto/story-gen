'use client';

import React, { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Plus, Trash2, Edit2, Upload, Search, Tag } from 'lucide-react';

export interface LorebookEntry {
  id: string;
  content: string;
  triggerKeys: string[];
  metadata: Record<string, any> | null;
}

export interface LorebookSidebarProps {
  storyId: string;
  onImport?: (cards: any[]) => void;
  onEntryUpdated?: () => void;
}

/**
 * Heavy Lorebook Sidebar Manager
 * - View/edit/delete entries
 * - Import TavernAI cards
 * - Filter by tags
 * - Preview auto-trigger results
 */
export function LorebookSidebar({
  storyId,
  onImport,
  onEntryUpdated,
}: LorebookSidebarProps) {
  const [entries, setEntries] = useState<LorebookEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingKeys, setEditingKeys] = useState<string>('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);

  // Load lorebook entries on mount
  useEffect(() => {
    loadEntries();
  }, [storyId]);

  const loadEntries = async () => {
    try {
      setLoading(true);
      const response = await fetch(
        `/api/lorebook/list?storyId=${storyId}`
      );

      if (!response.ok) throw new Error('Failed to load entries');

      const data = await response.json();
      setEntries(data.entries || []);
    } catch (error) {
      console.error('Failed to load lorebook entries:', error);
    } finally {
      setLoading(false);
    }
  };

  // Extract all unique tags from entries
  const allTags = Array.from(
    new Set(
      entries.flatMap((e) =>
        e.metadata?.tags ? (Array.isArray(e.metadata.tags) ? e.metadata.tags : []) : []
      )
    )
  ).sort();

  // Filter entries by search + tags
  const filteredEntries = entries.filter((entry) => {
    const matchSearch =
      searchQuery === '' ||
      entry.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.triggerKeys.some((k) =>
        k.toLowerCase().includes(searchQuery.toLowerCase())
      );

    const matchTags =
      selectedTags.length === 0 ||
      (entry.metadata &&
        entry.metadata.tags &&
        Array.isArray(entry.metadata.tags) &&
        selectedTags.some((tag) => entry.metadata!.tags.includes(tag)));

    return matchSearch && matchTags;
  });

  const handleDeleteEntry = async (entryId: string) => {
    if (!confirm('Delete this lorebook entry?')) return;

    try {
      const response = await fetch(
        `/api/lorebook/${entryId}?storyId=${storyId}`,
        {
          method: 'DELETE',
        }
      );

      if (!response.ok) throw new Error('Failed to delete entry');

      setEntries((prev) => prev.filter((e) => e.id !== entryId));
      onEntryUpdated?.();
    } catch (error) {
      console.error('Delete failed:', error);
      alert('Failed to delete entry');
    }
  };

  const handleUpdateTriggers = async (entryId: string) => {
    try {
      const keys = editingKeys
        .split('\n')
        .map((k) => k.trim())
        .filter((k) => k);

      const response = await fetch(`/api/lorebook/${entryId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storyId,
          triggerKeys: keys,
        }),
      });

      if (!response.ok) throw new Error('Failed to update entry');

      // Update local state
      setEntries((prev) =>
        prev.map((e) =>
          e.id === entryId ? { ...e, triggerKeys: keys } : e
        )
      );

      setEditingId(null);
      onEntryUpdated?.();
    } catch (error) {
      console.error('Update failed:', error);
      alert('Failed to update entry');
    }
  };

  const handleImport = async () => {
    if (!importFile) {
      alert('Please select a file');
      return;
    }

    try {
      const text = await importFile.text();
      const cards = JSON.parse(text);

      const response = await fetch('/api/lorebook/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storyId,
          cards: Array.isArray(cards) ? cards : [cards],
        }),
      });

      if (!response.ok) throw new Error('Import failed');

      const result = await response.json();
      alert(
        `Imported ${result.imported} entries from ${result.totalCards} cards`
      );

      setShowImportModal(false);
      setImportFile(null);
      await loadEntries();
      onImport?.(cards);
    } catch (error) {
      console.error('Import error:', error);
      alert('Failed to import cards. Ensure valid JSON format.');
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Tag className="w-5 h-5" />
            Story Lorebook
          </CardTitle>
          <CardDescription>
            {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
            {filteredEntries.length < entries.length &&
              ` (${filteredEntries.length} shown)`}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Controls */}
          <div className="space-y-3">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search entries or trigger keys..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            {/* Tag Filter */}
            {allTags.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-gray-500 uppercase">
                  Filter by tags:
                </p>
                <div className="flex flex-wrap gap-2">
                  {allTags.map((tag) => (
                    <button
                      key={tag}
                      onClick={() =>
                        setSelectedTags((prev) =>
                          prev.includes(tag)
                            ? prev.filter((t) => t !== tag)
                            : [...prev, tag]
                        )
                      }
                      className={`px-3 py-1 rounded-full text-sm transition ${
                        selectedTags.includes(tag)
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Import & Add buttons */}
            <div className="flex gap-2">
              <Button
                onClick={() => setShowImportModal(true)}
                variant="outline"
                size="sm"
                className="gap-2"
              >
                <Upload className="w-4 h-4" />
                Import Cards
              </Button>
            </div>
          </div>

          {/* Import Modal */}
          {showImportModal && (
            <Card className="bg-blue-50 border-blue-200">
              <CardHeader>
                <CardTitle className="text-base">
                  Import TavernAI Cards
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-gray-700">
                  Select a JSON file with TavernAI character cards (array or single object).
                </p>
                <input
                  type="file"
                  accept=".json"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                  className="block w-full text-sm border border-gray-300 rounded px-3 py-2"
                />
                <div className="flex gap-2">
                  <Button
                    onClick={handleImport}
                    disabled={!importFile}
                    size="sm"
                  >
                    Import
                  </Button>
                  <Button
                    onClick={() => {
                      setShowImportModal(false);
                      setImportFile(null);
                    }}
                    variant="outline"
                    size="sm"
                  >
                    Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Entries List */}
          {loading ? (
            <p className="text-center text-gray-500 py-8">Loading...</p>
          ) : filteredEntries.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-gray-500 mb-4">
                {entries.length === 0
                  ? 'No lorebook entries yet. Import TavernAI cards to get started.'
                  : 'No entries match your filters.'}
              </p>
            </div>
          ) : (
            <Accordion type="single" collapsible className="space-y-2">
              {filteredEntries.map((entry) => (
                <AccordionItem
                  key={entry.id}
                  value={entry.id}
                  className="border rounded-lg px-4"
                >
                  <AccordionTrigger className="hover:text-blue-600">
                    <div className="flex-1 text-left">
                      <h4 className="font-medium text-sm line-clamp-1">
                        {entry.metadata?.characterName || 'Entry'} ·{' '}
                        <span className="text-xs text-gray-500">
                          {entry.triggerKeys.length} trigger{entry.triggerKeys.length !== 1 ? 's' : ''}
                        </span>
                      </h4>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="space-y-3 pt-2">
                    {/* Content Preview */}
                    <div className="bg-gray-50 rounded p-3 max-h-32 overflow-y-auto">
                      <p className="text-sm text-gray-700 whitespace-pre-wrap">
                        {entry.content.slice(0, 300)}
                        {entry.content.length > 300 ? '...' : ''}
                      </p>
                    </div>

                    {/* Trigger Keys */}
                    {editingId === entry.id ? (
                      <div className="space-y-2">
                        <label className="text-xs font-semibold text-gray-600">
                          Edit Trigger Keys (one per line):
                        </label>
                        <Textarea
                          value={editingKeys}
                          onChange={(e) => setEditingKeys(e.target.value)}
                          rows={3}
                          className="text-sm"
                        />
                        <div className="flex gap-2">
                          <Button
                            onClick={() => handleUpdateTriggers(entry.id)}
                            size="sm"
                            className="bg-green-600 hover:bg-green-700"
                          >
                            Save
                          </Button>
                          <Button
                            onClick={() => setEditingId(null)}
                            variant="outline"
                            size="sm"
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <label className="text-xs font-semibold text-gray-600">
                          Trigger Keys:
                        </label>
                        <div className="flex flex-wrap gap-1">
                          {entry.triggerKeys.map((key) => (
                            <span
                              key={key}
                              className="px-2 py-1 text-xs bg-purple-100 text-purple-800 rounded"
                            >
                              {key}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Tags */}
                    {entry.metadata?.tags && (
                      <div className="space-y-2">
                        <label className="text-xs font-semibold text-gray-600">
                          Tags:
                        </label>
                        <div className="flex flex-wrap gap-1">
                          {entry.metadata.tags.map((tag: string) => (
                            <span
                              key={tag}
                              className="px-2 py-1 text-xs bg-amber-100 text-amber-800 rounded"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Source */}
                    {entry.metadata?.source && (
                      <p className="text-xs text-gray-500">
                        Source: {entry.metadata.source}
                      </p>
                    )}

                    {/* Actions */}
                    <div className="flex gap-2 pt-2">
                      {editingId !== entry.id && (
                        <>
                          <Button
                            onClick={() => {
                              setEditingId(entry.id);
                              setEditingKeys(entry.triggerKeys.join('\n'));
                            }}
                            variant="outline"
                            size="sm"
                            className="gap-1"
                          >
                            <Edit2 className="w-3 h-3" />
                            Edit
                          </Button>
                          <Button
                            onClick={() => handleDeleteEntry(entry.id)}
                            variant="outline"
                            size="sm"
                            className="gap-1 text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </Button>
                        </>
                      )}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
        </CardContent>
      </Card>

      {/* Info Card */}
      <Card className="bg-blue-50 border-blue-200">
        <CardContent className="pt-4">
          <p className="text-sm text-blue-900">
            <strong>Auto-Trigger:</strong> These entries are automatically
            searched and injected during chapter generation based on keyword
            matching and semantic relevance.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
