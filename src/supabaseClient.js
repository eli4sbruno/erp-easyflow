import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://fmcwqvaucehrurnachkz.supabase.co';
const supabaseKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_RclBtzNpo31qCF98eWl_iw_6JwcggKU';

export const supabase = createClient(supabaseUrl, supabaseKey);
