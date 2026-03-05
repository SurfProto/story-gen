'use client';

import React, { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Loader2 } from 'lucide-react';
import { OutlineEditor } from '@/components/OutlineEditor';
import { LorebookSidebar } from '@/components/LorebookSidebar';
import type { OutlineData } from '@/lib/story-constructor';
import { createStory } from './actions';

// Zod validation schema
const formSchema = z.object({
  premise: z.string().min(30, 'Premise must be at least 30 characters').max(600, 'Max 600 characters'),
  tags: z.array(z.string()).min(1, 'Add at least one tag').max(12, 'Max 12 tags'),
  title: z.string().min(1, 'Story title required').max(100),
});

type FormValues = z.infer<typeof formSchema>;

interface StoryData {
  storyId: string;
  outline: OutlineData;
  chapters: Array<{ title: string; prose: string }>;
  costLog: Array<{
    action: string;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
  }>;
}

/**
 * 4-step story constructor wizard
 * Step 1: Form (premise + tags)
 * Step 2: Generate outline
 * Step 3: Generate prose
 * Step 4: Save to DB
 */
export default function StoryConstructorPage() {
  const [step, setStep] = useState(1);
  const [isPending, startTransition] = useTransition();
  const [storyData, setStoryData] = useState<StoryData | null>(null);
  const [totalCost, setTotalCost] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [progress, setProgress] = useState(0);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      premise: '',
      tags: [],
      title: '',
    },
  });

  const tagInput = form.watch('tags');
  const premiseLength = form.watch('premise').length;

  // Auto-suggest tags when premise is long enough
  React.useEffect(() => {
    if (premiseLength >= 80 && tagInput.length === 0) {
      // This would call suggestTags() in a real implementation
      // For MVP, we show a hint
      setStatusMessage('Tip: Add tags to help Claude understand your story genre');
    }
  }, [premiseLength, tagInput.length]);

  // Step 1: Submit form and generate outline
  const onSubmitForm = async (data: FormValues) => {
    setErrorMessage('');
    setStatusMessage('Generating outline...');
    setProgress(0);

    startTransition(async () => {
      try {
        setProgress(25);
        setStatusMessage('Pulling lorebook entries...');

        // Call API to generate outline
        const response = await fetch('/api/stories/generate-outline', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            premise: data.premise,
            tags: data.tags,
            title: data.title,
          }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.message || 'Failed to generate outline');
        }

        setProgress(75);
        const result = await response.json();
        setStatusMessage('Outline generated!');
        setProgress(100);
        setTotalCost(result.cost.costUsd);

        setStoryData({
          storyId: result.tempStoryId,
          outline: result.outline,
          chapters: [],
          costLog: [
            {
              action: 'outline',
              inputTokens: result.cost.inputTokens,
              outputTokens: result.cost.outputTokens,
              costUsd: result.cost.costUsd,
            },
          ],
        });

        setStep(2); // Go to lorebook step
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Unknown error');
        setStatusMessage('');
      }
    });
  };

  // Step 3: Generate prose for all chapters
  const generateProse = async () => {
    if (!storyData) return;

    setErrorMessage('');
    setProgress(0);
    const totalChapters = storyData.outline.acts.reduce(
      (sum, act) => sum + act.chapters.length,
      0
    );

    const chapters: StoryData['chapters'] = [];
    const costLog = [...storyData.costLog];

    for (let actIdx = 0; actIdx < storyData.outline.acts.length; actIdx++) {
      const act = storyData.outline.acts[actIdx];
      for (let chIdx = 0; chIdx < act.chapters.length; chIdx++) {
        const chapter = act.chapters[chIdx];
        const chapterNum = chapters.length + 1;

        try {
          setStatusMessage(`Writing chapter ${chapterNum}/${totalChapters}...`);
          setProgress(Math.round((chapterNum / totalChapters) * 100));

          const response = await fetch('/api/stories/generate-chapter', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              storyId: storyData.storyId,
              chapter,
              previousChapters: chapters,
              outline: storyData.outline,
            }),
          });

          if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to generate chapter');
          }

          const result = await response.json();
          chapters.push({
            title: chapter.title,
            prose: result.prose,
          });

          costLog.push({
            action: `chapter-${chapterNum}`,
            inputTokens: result.cost.inputTokens,
            outputTokens: result.cost.outputTokens,
            costUsd: result.cost.costUsd,
          });

          setTotalCost(
            costLog.reduce((sum, log) => sum + log.costUsd, 0)
          );

          // Update displayed story
          setStoryData((prev) =>
            prev
              ? { ...prev, chapters, costLog }
              : null
          );
        } catch (error) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Failed to generate chapter'
          );
          break;
        }
      }
    }

    if (chapters.length > 0) {
      setStatusMessage('Prose generation complete!');
      setProgress(100);
      setStep(4);
    }
  };

  // Step 4: Save to database
  const saveStory = async () => {
    if (!storyData) return;

    setErrorMessage('');
    setStatusMessage('Saving story...');

    startTransition(async () => {
      try {
        const result = await createStory({
          storyId: storyData.storyId,
          title: form.getValues('title'),
          premise: form.getValues('premise'),
          tags: form.getValues('tags'),
          outline: storyData.outline,
          chapters: storyData.chapters,
          costLog: storyData.costLog,
        });

        if (result.success) {
          setStatusMessage('Story saved successfully!');
          setProgress(100);
          // Redirect would happen here
          window.location.href = `/app/stories/${result.storyId}`;
        } else {
          setErrorMessage(result.error || 'Failed to save story');
        }
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Failed to save');
      }
    });
  };

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="grid grid-cols-3 gap-6">
        {/* Main content */}
        <div className="col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Story Constructor</CardTitle>
              <CardDescription>Step {step} of 4</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Progress bar */}
              <Progress value={progress} className="w-full" />

              {/* Step 1: Form */}
              {step === 1 && (
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmitForm)} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="title"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Story Title</FormLabel>
                          <FormControl>
                            <Input placeholder="Enter story title" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="premise"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            Premise ({premiseLength}/600)
                          </FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Enter your story premise (min 30 characters)"
                              {...field}
                              rows={4}
                            />
                          </FormControl>
                          <FormDescription>
                            Give Claude something juicy to work with
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="tags"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Tags ({field.value.length}/12)</FormLabel>
                          <FormControl>
                            <div className="space-y-2">
                              <Input
                                placeholder="Type a tag and press Enter"
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    const value = (e.target as HTMLInputElement).value
                                      .toLowerCase()
                                      .trim();
                                    if (
                                      value &&
                                      value.length >= 2 &&
                                      !field.value.includes(value)
                                    ) {
                                      field.onChange([...field.value, value]);
                                      (e.target as HTMLInputElement).value = '';
                                    }
                                  }
                                }}
                              />
                              <div className="flex flex-wrap gap-2">
                                {field.value.map((tag) => (
                                  <span
                                    key={tag}
                                    className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm cursor-pointer"
                                    onClick={() =>
                                      field.onChange(field.value.filter((t) => t !== tag))
                                    }
                                  >
                                    {tag} ✕
                                  </span>
                                ))}
                              </div>
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <Button
                      type="submit"
                      disabled={isPending || !form.formState.isValid}
                      className="w-full"
                    >
                      {isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          {statusMessage || 'Generating Outline...'}
                        </>
                      ) : (
                        'Generate Outline'
                      )}
                    </Button>
                  </form>
                </Form>
              )}

              {/* Step 2: Lorebook Management */}
              {step === 2 && storyData && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-lg font-semibold mb-4">Step 2: Set Up Lorebook</h3>
                    <p className="text-sm text-gray-700 mb-6">
                      Import TavernAI character cards to give Claude world knowledge. This will be automatically injected into every chapter to maintain coherence.
                    </p>
                  </div>

                  <LorebookSidebar
                    storyId={storyData.storyId}
                    onImport={() => setStatusMessage('Cards imported successfully!')}
                    onEntryUpdated={() => setStatusMessage('Lorebook updated!')}
                  />

                  <Button
                    onClick={() => setStep(3)}
                    className="w-full"
                  >
                    Continue to Prose Generation →
                  </Button>
                </div>
              )}

              {/* Step 3: Outline display + Prose generation */}
              {(step === 3 || step === 4) && storyData && (
                <div className="space-y-4">
                  <OutlineEditor outline={storyData.outline} />

                  {storyData.chapters.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle>Generated Prose</CardTitle>
                        <CardDescription>
                          {storyData.chapters.length} chapters generated
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="max-h-96 overflow-y-auto space-y-4">
                        {storyData.chapters.map((ch, idx) => (
                          <div key={idx} className="border-l-4 border-green-400 pl-4">
                            <h4 className="font-semibold text-green-700">
                              Chapter {idx + 1}: {ch.title}
                            </h4>
                            <p className="text-sm text-gray-700 mt-2">{ch.prose.slice(0, 300)}...</p>
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  )}

                  {step === 3 && (
                    <Button
                      onClick={generateProse}
                      disabled={isPending}
                      className="w-full"
                    >
                      {isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          {statusMessage || 'Generating Prose...'}
                        </>
                      ) : (
                        'Generate Full Prose'
                      )}
                    </Button>
                  )}

                  {step === 4 && (
                    <Button
                      onClick={saveStory}
                      disabled={isPending}
                      className="w-full bg-green-600 hover:bg-green-700"
                    >
                      {isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        'Save & View Story'
                      )}
                    </Button>
                  )}
                </div>
              )}

              {/* Error display */}
              {errorMessage && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-red-800">{errorMessage}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => setErrorMessage('')}
                  >
                    Dismiss
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Side pane: Live preview + cost */}
        <div>
          <Card className="sticky top-4">
            <CardHeader>
              <CardTitle className="text-lg">Live Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {storyData && (
                <>
                  <div>
                    <p className="text-sm text-gray-600">Title</p>
                    <p className="font-semibold">{form.getValues('title')}</p>
                  </div>

                  <div>
                    <p className="text-sm text-gray-600">Total Chapters</p>
                    <p className="font-semibold">
                      {storyData.chapters.length} / {storyData.outline.acts.reduce((sum, act) => sum + act.chapters.length, 0)}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm text-gray-600">Running Cost</p>
                    <p className="font-semibold text-blue-600">${totalCost.toFixed(4)}</p>
                  </div>

                  <div>
                    <p className="text-sm text-gray-600">Status</p>
                    <p className="text-sm">{statusMessage || 'Ready'}</p>
                  </div>
                </>
              )}

              {!storyData && (
                <div className="text-center py-4">
                  <p className="text-sm text-gray-500">Outline will appear here</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
