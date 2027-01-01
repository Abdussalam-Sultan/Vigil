import {
  AppError,
  ERROR_CODES,
  type ApiResponse,
  type Logger,
} from '@opportunity-agent/shared';
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (err, _req, res, _next) => {
    if (err instanceof ZodError) {
      const payload: ApiResponse<never> = {
        success: false,
        error: {
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Request validation failed.',
          details: err.flatten(),
        },
      };
      res.status(400).json(payload);
      return;
    }

    if (err instanceof AppError) {
      if (err.statusCode >= 500) {
        logger.error(err.message, { code: err.code, details: err.details });
      }
      const payload: ApiResponse<never> = {
        success: false,
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
      };
      res.status(err.statusCode).json(payload);
      return;
    }

    logger.error('Unhandled API error', {
      error: err instanceof Error ? err.message : String(err),
    });

    const payload: ApiResponse<never> = {
      success: false,
      error: {
        code: ERROR_CODES.INTERNAL_ERROR,
        message: 'An unexpected internal error occurred.',
      },
    };
    res.status(500).json(payload);
  };
}
