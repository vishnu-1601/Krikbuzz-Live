import { Router } from 'express';
import { z } from 'zod';
import { supabaseAdmin, supabasePublic } from '../db/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const signupSchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(40).optional(),
    username: z
      .string()
      .trim()
      .min(2, 'Username must be at least 2 characters')
      .max(40, 'Username must be at most 40 characters')
      .optional(),
  })
  .refine((data) => Boolean(data.name || data.username), {
    message: 'Name or username is required',
  });

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/signup', async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid signup payload' });
  }

  const { email, password } = parsed.data;
  const rawHandle = (parsed.data.username || parsed.data.name || '').trim();
  const username = rawHandle.replace(/\s+/g, '_');

  try {
    // Check username availability first
    const { data: existingUsername } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle();

    if (existingUsername) {
      return res.status(409).json({ error: 'Username is already taken' });
    }

    // Create auth user; role is ALWAYS server-enforced as 'fan'
    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: 'fan' },
    });

    if (createErr || !created?.user) {
      const status = createErr?.message?.toLowerCase().includes('already') ? 409 : 400;
      return res.status(status).json({ error: createErr?.message || 'Could not create user' });
    }

    const { error: profileErr } = await supabaseAdmin.from('profiles').insert({
      id: created.user.id,
      username,
      role: 'fan',
      total_points: 0,
    });

    if (profileErr) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id);
      return res.status(400).json({ error: 'Failed to create user profile' });
    }

    // Sign in to return an access token immediately
    const { data: sessionData, error: loginErr } = await supabasePublic.auth.signInWithPassword({
      email,
      password,
    });

    if (loginErr || !sessionData?.session) {
      return res.status(201).json({
        message: 'Account created. Please log in.',
      });
    }

    return res.status(201).json({
      token: sessionData.session.access_token,
      user: {
        id: created.user.id,
        email,
        name: parsed.data.name || username,
        username,
        role: 'fan',
        totalPoints: 0,
      },
    });
  } catch (err) {
    console.error('[auth] signup error:', err);
    return res.status(500).json({ error: 'Signup failed' });
  }
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid email and password are required' });
  }

  const { email, password } = parsed.data;

  try {
    const { data: sessionData, error: authErr } = await supabasePublic.auth.signInWithPassword({
      email,
      password,
    });

    if (authErr || !sessionData?.session || !sessionData?.user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const { data: profile, error: profileErr } = await supabaseAdmin
      .from('profiles')
      .select('id, username, role, total_points')
      .eq('id', sessionData.user.id)
      .single();

    if (profileErr || !profile) {
      return res.status(401).json({ error: 'Profile not found for account' });
    }

    return res.json({
      token: sessionData.session.access_token,
      user: {
        id: profile.id,
        email: sessionData.user.email,
        name: profile.username,
        username: profile.username,
        role: profile.role,
        totalPoints: profile.total_points,
      },
    });
  } catch (err) {
    console.error('[auth] login error:', err);
    return res.status(500).json({ error: 'Login failed' });
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
