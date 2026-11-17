import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as changePassword } from '@/server/routes/account/password';

import { sent } from './testInngest';

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));

const updateUser = vi.fn();
// The Clerk session is `clerk:<user id>:<minutes since the email code>` ("never" when not confirmed).
vi.mock('./clerk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./clerk')>()),
  clerk: () => ({ users: { updateUser } }),
  requireClerkSession: async (request: Request) => {
    const [, userId, age] = (request.headers.get('x-clerk-session') ?? '').split(':');
    if (!userId) throw new (await import('./http')).ApiError(401, 'clerk_session_invalid', 'no');
    return { userId, sessionId: 'sess_this_phone', firstFactorAge: age === 'never' ? null : Number(age) };
  },
}));

const req = (session: string | null, password: unknown) =>
  new Request('http://test/api/account/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(session ? { 'X-Clerk-Session': session } : {}) },
    body: JSON.stringify({ password }),
  });

beforeEach(() => updateUser.mockReset());

describe('change password (POST /api/account/password)', () => {
  it('sets the new password without the current one, then signs out the other devices', async () => {
    const response = await changePassword(req('clerk:user_1:2', 'a-new-password'));
    expect(response.status).toBe(200);
    expect(updateUser).toHaveBeenCalledWith('user_1', { password: 'a-new-password' });
    const event = sent.at(-1)!;
    expect(event).toMatchObject({ name: 'flittry/password.changed', data: { clerkUserId: 'user_1', keepSessionId: 'sess_this_phone' } });
    // The password never goes to Inngest.
    expect(JSON.stringify(event)).not.toContain('a-new-password');
  });

  it('needs a Clerk session and an email code confirmed in the last 10 minutes', async () => {
    expect((await changePassword(req(null, 'a-new-password'))).status).toBe(401);
    expect((await changePassword(req('clerk:user_1:never', 'a-new-password'))).status).toBe(403);
    expect((await changePassword(req('clerk:user_1:11', 'a-new-password'))).status).toBe(403);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('refuses a password under 8 characters', async () => {
    expect((await changePassword(req('clerk:user_1:0', 'short'))).status).toBe(400);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("passes Clerk's refusal on (a leaked password)", async () => {
    updateUser.mockRejectedValueOnce({ status: 422, errors: [{ code: 'form_password_pwned', message: 'pwned' }] });
    const response = await changePassword(req('clerk:user_1:1', 'password123'));
    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toBe('form_password_pwned');
  });
});
