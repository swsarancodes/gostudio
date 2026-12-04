import { fail } from '@sveltejs/kit';
import { Admin } from '@gostudio/registry/wire';
import { cloud, problem } from '$lib/server/cloud';
import { requireAdmin } from '$lib/server/session';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  requireAdmin(event.locals);
  return { overview: await cloud(event, '/v1/admin/goagent/overview', { schema: Admin.GoAgentOverview.Res }) };
};

export const actions: Actions = {
  unblock: async (event) => {
    requireAdmin(event.locals);
    const userId = String((await event.request.formData()).get('userId') ?? '');
    try {
      await cloud(event, `/v1/admin/goagent/blocks/${encodeURIComponent(userId)}`, { method: 'DELETE', schema: Admin.GoAgentUnblock.Res });
    } catch (e) {
      const { status, message } = problem(e);
      return fail(status, { message });
    }
    return { message: null };
  },
};
