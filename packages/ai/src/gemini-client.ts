import { ExternalServiceUnconfiguredError, NotImplementedError } from '@opportunity-agent/shared';
import type {
  AiProvider,
  GeminiClientConfig,
  TextGenerationRequest,
  TextGenerationResponse,
} from './types.js';

/**
 * Placeholder provider for Google Gemini API integration.
 * Actual Gemini SDK calls will be implemented in a subsequent milestone.
 */
export class GeminiAiProvider implements AiProvider {
  public readonly providerName = 'google-gemini';
  private readonly config: GeminiClientConfig;

  constructor(config: GeminiClientConfig) {
    this.config = config;
  }

  public isConfigured(): boolean {
    return Boolean(this.config.apiKey && this.config.model);
  }

  public generateText(_request: TextGenerationRequest): Promise<TextGenerationResponse> {
    if (!this.isConfigured()) {
      return Promise.reject(new ExternalServiceUnconfiguredError('Google Gemini API'));
    }

    return Promise.reject(new NotImplementedError('GeminiAiProvider.generateText'));
  }

  public generateStructuredJson<T>(_request: TextGenerationRequest): Promise<T> {
    if (!this.isConfigured()) {
      return Promise.reject(new ExternalServiceUnconfiguredError('Google Gemini API'));
    }

    return Promise.reject(new NotImplementedError('GeminiAiProvider.generateStructuredJson'));
  }
}
