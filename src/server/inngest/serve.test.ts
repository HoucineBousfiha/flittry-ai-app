import { describe, expect, it } from 'vitest';

import { GET } from '@/server/routes/inngest';

import { functions } from './functions';

describe('Inngest endpoint', () => {
  it('serves every function', async () => {
    const response = await GET(new Request('http://localhost:8081/api/inngest', { headers: { host: 'localhost:8081' } }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.function_count ?? body.functionsFound).toBe(functions.length);
  });
});
