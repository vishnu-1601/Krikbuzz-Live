import 'dotenv/config';
import { supabaseAdmin } from '../db/supabaseClient.js';

const email = process.env.ADMIN_EMAIL || 'admin@krikbuzz.live';
const password = process.env.ADMIN_PASSWORD || 'ChangeMe123!';
const username = process.env.ADMIN_USERNAME || 'match_admin';

async function seedAdmin() {
  console.log(`[seedAdmin] Ensuring admin user ${email} (${username}) exists...`);

  const { data: listData, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
  if (listErr) {
    console.error('[seedAdmin] Failed to list users:', listErr.message);
    process.exit(1);
  }

  let user = listData.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());

  if (!user) {
    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: 'admin' },
    });
    if (createErr || !created?.user) {
      console.error('[seedAdmin] Failed to create admin user:', createErr?.message);
      process.exit(1);
    }
    user = created.user;
    console.log(`[seedAdmin] Created auth user ${user.id}`);
  } else {
    await supabaseAdmin.auth.admin.updateUserById(user.id, {
      app_metadata: { role: 'admin' },
    });
    console.log(`[seedAdmin] Found existing auth user ${user.id}`);
  }

  const { error: upsertErr } = await supabaseAdmin.from('profiles').upsert(
    {
      id: user.id,
      username,
      role: 'admin',
    },
    { onConflict: 'id' }
  );

  if (upsertErr) {
    console.error('[seedAdmin] Failed to upsert admin profile:', upsertErr.message);
    process.exit(1);
  }

  console.log('[seedAdmin] Admin profile ready with role="admin".');
}

seedAdmin();
