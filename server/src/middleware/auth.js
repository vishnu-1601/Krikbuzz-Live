import { supabaseAdmin } from '../db/supabaseClient.js';

/**
 * Verifies the Bearer JWT with Supabase Auth and loads the authoritative
 * profile & role from public.profiles (never trusting user_metadata).
 */
export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { data: userData, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !userData?.user) {
      return res.status(401).json({ error: 'Invalid or expired session token' });
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, username, role, total_points')
      .eq('id', userData.user.id)
      .single();

    if (profileError || !profile) {
      return res.status(401).json({ error: 'User profile not found' });
    }

    req.user = {
      id: profile.id,
      email: userData.user.email,
      username: profile.username,
      role: profile.role,
      totalPoints: profile.total_points,
    };

    return next();
  } catch (err) {
    console.error('[auth] requireAuth error:', err);
    return res.status(500).json({ error: 'Authentication check failed' });
  }
}

/**
 * Server-enforced admin role guard.
 */
export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin role required' });
  }
  return next();
}
