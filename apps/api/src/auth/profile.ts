import type { UserProfileDto } from '@tracegh/types';
import type { PrismaService } from '../prisma/prisma.service.js';

/** Loads the caller's own profile. Never includes the password hash or OAuth subjects. */
export async function loadProfile(
  prisma: PrismaService,
  userId: string,
): Promise<UserProfileDto | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { oauthIdentities: { select: { provider: true } } },
  });
  if (!user) {
    return null;
  }
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    verifiedAt: user.verifiedAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    hasPassword: user.passwordHash !== null,
    linkedProviders: [...new Set(user.oauthIdentities.map((identity) => identity.provider))],
    preferences: {
      historyByDefault: user.historyByDefault,
      saveLookupsByDefault: user.saveLookupsByDefault,
      notifyReviews: user.notifyReviews,
      notifySharing: user.notifySharing,
    },
  };
}
