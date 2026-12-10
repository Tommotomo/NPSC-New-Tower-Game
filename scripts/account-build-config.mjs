import {accountConfig} from '../dist/game/account-config.js';
import {checkAccountConfig} from '../dist/game/account-config-check.js';
export function buildAccountConfig(env=process.env) {
  const override=env.SUPABASE_URL!==undefined || env.SUPABASE_PUBLISHABLE_KEY!==undefined;
  return checkAccountConfig(override ? {url:env.SUPABASE_URL,publishableKey:env.SUPABASE_PUBLISHABLE_KEY} : accountConfig);
}
