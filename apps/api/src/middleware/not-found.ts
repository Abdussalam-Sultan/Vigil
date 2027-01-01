import { ERROR_CODES, type ApiResponse } from '@opportunity-agent/shared';
import type { RequestHandler } from 'express';

export const notFoundHandler: RequestHandler = (req, res) => {
  const payload: ApiResponse<never> = {
    success: false,
    error: {
      code: ERROR_CODES.NOT_FOUND,
      message: `Route ${req.method} ${req.originalUrl} was not found.`,
    },
  };
  res.status(404).json(payload);
};
