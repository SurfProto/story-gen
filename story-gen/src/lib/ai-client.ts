import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';

let anthropicClient: Anthropic | null = null;
let openaiClient: OpenAI | null = null;

/**
 * Get or create Anthropic client for Claude API calls
 * Model: claude-sonnet-4-5-20250929
 */
export function getAnthropicClient(): Anthropic {
  if (!anthropicClient) {
    anthropicClient = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });
  }
  return anthropicClient;
}

/**
 * Get or create OpenAI client for embeddings
 * Model: text-embedding-3-small (1536 dimensions)
 */
export function getOpenAIClient(): OpenAI {
  if (!openaiClient) {
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }
  return openaiClient;
}

// Export convenience exports for backward compatibility
export const anthropic = {
  messages: {
    create: async (params: any) => {
      const client = getAnthropicClient();
      return client.messages.create(params);
    },
  },
};

export const openai = {
  embeddings: {
    create: async (params: any) => {
      const client = getOpenAIClient();
      return client.embeddings.create(params);
    },
  },
};

