import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'tracegh:isPublic';

/** Marks a route as not requiring authentication. CSRF still applies to mutations. */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);
