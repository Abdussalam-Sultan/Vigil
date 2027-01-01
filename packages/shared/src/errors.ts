import { ERROR_CODES, type ErrorCode } from './constants.js';

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: unknown;
  public readonly isOperational: boolean;

  constructor(options: {
    code: ErrorCode;
    message: string;
    statusCode?: number;
    details?: unknown;
    isOperational?: boolean;
  }) {
    super(options.message);
    this.name = 'AppError';
    this.code = options.code;
    this.statusCode = options.statusCode ?? 500;
    this.details = options.details;
    this.isOperational = options.isOperational ?? true;
  }
}

export class NotImplementedError extends AppError {
  constructor(featureName: string) {
    super({
      code: ERROR_CODES.NOT_IMPLEMENTED,
      message: `${featureName} is scaffolded in this foundation milestone and not yet implemented.`,
      statusCode: 501,
    });
    this.name = 'NotImplementedError';
  }
}

export class ExternalServiceUnconfiguredError extends AppError {
  constructor(serviceName: string) {
    super({
      code: ERROR_CODES.EXTERNAL_SERVICE_UNCONFIGURED,
      message: `${serviceName} is not configured in the current environment.`,
      statusCode: 503,
    });
    this.name = 'ExternalServiceUnconfiguredError';
  }
}
