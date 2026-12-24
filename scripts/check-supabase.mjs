// Checks that the Supabase URL and anon key in .env.local work.
// Run: npm run check:supabase
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error("✗ חסרים NEXT_PUBLIC_SUPABASE_URL או NEXT_PUBLIC_SUPABASE_ANON_KEY ב-.env.local");
  process.exit(1);
}

try {
  const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key } });
  if (res.ok) {
    console.log(`✓ החיבור ל-Supabase עובד (${url})`);
  } else {
    console.error(`✗ Supabase החזיר שגיאה ${res.status}. כדאי לבדוק את המפתח.`);
    process.exit(1);
  }
} catch (err) {
  console.error(`✗ אין חיבור לכתובת ${url}: ${err.message}`);
  process.exit(1);
}
