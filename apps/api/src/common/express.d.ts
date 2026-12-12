// Augments Express's global Request type (merged by @types/express-serve-static-core).
declare global {
  namespace Express {
    interface Request {
      /** Correlation ID assigned by the request ID middleware. */
      requestId?: string;
      /** Set by AuthGuard after the access token, user and session family are verified. */
      auth?: {
        userId: string;
        role: 'USER' | 'MODERATOR' | 'ADMIN';
        familyId: string;
      };
    }
  }
}

export {};
