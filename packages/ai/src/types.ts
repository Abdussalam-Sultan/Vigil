export interface GeminiClientConfig {
  apiKey?: string;
  model: string;
}

export interface TextGenerationRequest {
  systemInstruction?: string;
  prompt: string;
  temperature?: number;
  maxOutputTokens?: number;
}

export interface TextGenerationResponse {
  text: string;
  model: string;
}

export interface AiProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  generateText(request: TextGenerationRequest): Promise<TextGenerationResponse>;
  generateStructuredJson<T>(request: TextGenerationRequest): Promise<T>;
}
