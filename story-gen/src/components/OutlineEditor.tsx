'use client';

import React from 'react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { OutlineData } from '@/lib/story-constructor';

interface OutlineEditorProps {
  outline: OutlineData;
  selectedChapterIndex?: number;
  onSelectChapter?: (actIndex: number, chapterIndex: number) => void;
}

/**
 * Read-only outline editor component
 * Displays hierarchical acts → chapters → scenes
 * Uses shadcn Accordion for collapsible tree structure
 */
export function OutlineEditor({
  outline,
  selectedChapterIndex,
  onSelectChapter,
}: OutlineEditorProps) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{outline.title}</CardTitle>
          <CardDescription>{outline.summary}</CardDescription>
        </CardHeader>
      </Card>

      <Accordion type="single" collapsible className="space-y-2">
        {outline.acts.map((act, actIndex) => (
          <AccordionItem key={`act-${actIndex}`} value={`act-${actIndex}`}>
            <AccordionTrigger className="text-lg font-semibold text-blue-600 hover:text-blue-700">
              Act {actIndex + 1}: {act.title}
            </AccordionTrigger>
            <AccordionContent>
              <Accordion type="single" collapsible className="space-y-2 pl-4">
                {act.chapters.map((chapter, chapterIndex) => (
                  <AccordionItem
                    key={`chapter-${actIndex}-${chapterIndex}`}
                    value={`chapter-${actIndex}-${chapterIndex}`}
                  >
                    <AccordionTrigger className="text-base font-medium text-purple-600 hover:text-purple-700">
                      Chapter {chapterIndex + 1}: {chapter.title}
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="space-y-3 pl-4">
                        <div>
                          <p className="text-sm text-gray-600">{chapter.summary}</p>
                        </div>

                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-gray-500 uppercase">Scenes:</p>
                          {chapter.scenes.map((scene, sceneIndex) => (
                            <Card key={`scene-${actIndex}-${chapterIndex}-${sceneIndex}`} className="border-l-2 border-amber-400">
                              <CardContent className="pt-4">
                                <div className="space-y-2">
                                  <h4 className="font-semibold text-amber-700">
                                    Scene {sceneIndex + 1}: {scene.title}
                                  </h4>
                                  <p className="text-sm text-gray-700">{scene.summary}</p>
                                  <div className="flex flex-wrap gap-1">
                                    {scene.keyElements.map((element, idx) => (
                                      <span
                                        key={idx}
                                        className="text-xs px-2 py-1 bg-amber-100 text-amber-800 rounded"
                                      >
                                        {element}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
