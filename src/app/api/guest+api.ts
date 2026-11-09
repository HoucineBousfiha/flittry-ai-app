import { createToken, hashToken } from '@/server/auth';
import { getDb } from '@/server/db';
import { route } from '@/server/http';
import { users } from '@/server/schema';

/** Creates a silent guest account. The token is returned once and only its hash is kept. */
export const POST = route('/api/guest', async () => {
  const token = createToken();
  const [user] = await getDb().insert(users).values({ tokenHash: hashToken(token) }).returning({ id: users.id });
  return Response.json({ token, userId: user.id }, { status: 201 });
});
