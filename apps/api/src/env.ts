export interface Env {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
  ALLOWED_ORIGIN: string;
  /** The public address of the directory, used in links we hand out. Defaults to the first ALLOWED_ORIGIN. */
  SITE_URL?: string;
  /** Resend key and sender, such as "Tele-Upchaar Directory <directory@teleupchaar.com>". */
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  /** "true" only in local development, where demo mode may run. */
  ALLOW_DEMO?: string;
}
