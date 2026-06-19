/**
 * backfill_anonymous_entries.mjs
 *
 * One-time script to fix challengeEntries documents where user.firstName
 * and/or user.lastName are null/empty (displayed as "Anonymous" in the feed).
 *
 * For each broken entry it:
 *   1. Looks up /users/{uid} in Firestore to get the real name fields
 *   2. Patches only the user sub-object — nothing else is touched
 *
 * HOW TO RUN:
 *   1. Make sure you have Node 18+ installed
 *   2. Place this file in your project root
 *   3. Run:
 *        node backfill_anonymous_entries.mjs
 *
 *   The script uses your existing Firebase service-account key.
 *   If you don't have one yet:
 *     Firebase Console → Project Settings → Service accounts → Generate new private key
 *     Save the downloaded JSON as  service-account.json  in your project root.
 *
 * SAFE TO RE-RUN — it skips entries that already have valid names.
 */

import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore }        from 'firebase-admin/firestore';
import { readFileSync }        from 'fs';
import { resolve, dirname }    from 'path';
import { fileURLToPath }       from 'url';

// ── Config ────────────────────────────────────────────────────────────────────
const __dirname        = dirname(fileURLToPath(import.meta.url));
const SERVICE_ACCOUNT  = resolve(__dirname, 'service-account.json');
const DRY_RUN          = false;   // set true to preview changes without writing
// ─────────────────────────────────────────────────────────────────────────────

initializeApp({ credential: cert(JSON.parse(readFileSync(SERVICE_ACCOUNT, 'utf8'))) });
const db = getFirestore();

async function main() {
  console.log(`\n🔍  Scanning challengeEntries for anonymous records…`);
  console.log(DRY_RUN ? '⚠️   DRY RUN — no writes will be made\n' : '✏️   LIVE RUN — changes will be written\n');

  // Fetch all challengeEntries (admin SDK bypasses security rules)
  const entriesSnap = await db.collection('challengeEntries').get();
  console.log(`    Found ${entriesSnap.size} total entries\n`);

  const broken = [];

  for (const entryDoc of entriesSnap.docs) {
    const data = entryDoc.data();
    const u    = data.user ?? {};

    const firstNameMissing = !u.firstName || typeof u.firstName !== 'string' || u.firstName.trim() === '';
    const lastNameMissing  = !u.lastName  || typeof u.lastName  !== 'string' || u.lastName.trim()  === '';

    if (firstNameMissing || lastNameMissing) {
      broken.push({ entryDoc, uid: u.uid, existingUser: u });
    }
  }

  if (broken.length === 0) {
    console.log('✅  No anonymous entries found — nothing to fix!');
    return;
  }

  console.log(`⚠️   Found ${broken.length} anonymous entr${broken.length === 1 ? 'y' : 'ies'} to fix:\n`);

  // Cache user lookups so we don't hammer Firestore for the same uid twice
  const userCache = new Map();

  let fixed   = 0;
  let skipped = 0;
  let failed  = 0;

  for (const { entryDoc, uid, existingUser } of broken) {
    console.log(`  → Entry ${entryDoc.id}  (uid: ${uid ?? 'MISSING'})`);

    if (!uid) {
      console.log(`     ✗  Skipping — no uid stored on this entry\n`);
      skipped++;
      continue;
    }

    // ── Look up the user's Firestore profile ────────────────────────────────
    if (!userCache.has(uid)) {
      try {
        const userSnap = await db.collection('users').doc(uid).get();
        userCache.set(uid, userSnap.exists ? userSnap.data() : null);
      } catch (err) {
        console.log(`     ✗  Could not fetch /users/${uid}: ${err.message}\n`);
        userCache.set(uid, null);
      }
    }

    const profile = userCache.get(uid);

    if (!profile) {
      console.log(`     ✗  Skipping — no /users/${uid} document found\n`);
      skipped++;
      continue;
    }

    // ── Build the patched user object ───────────────────────────────────────
    const patchedUser = {
      ...existingUser,
      uid,
      firstName: profile.firstName?.trim() || existingUser.firstName?.trim() || '',
      lastName:  profile.lastName?.trim()  || existingUser.lastName?.trim()  || '',
      photoURL:  profile.photoURL          ?? existingUser.photoURL          ?? null,
      campus:    profile.campus            ?? existingUser.campus            ?? '',
    };

    const displayName = `${patchedUser.firstName} ${patchedUser.lastName}`.trim() || '(still empty)';
    console.log(`     Name resolved to: "${displayName}"`);

    if (!DRY_RUN) {
      try {
        await entryDoc.ref.update({ user: patchedUser });
        console.log(`     ✓  Patched\n`);
        fixed++;
      } catch (err) {
        console.log(`     ✗  Write failed: ${err.message}\n`);
        failed++;
      }
    } else {
      console.log(`     ○  [DRY RUN] Would patch\n`);
      fixed++;
    }
  }

  // ── Summary ────────────────────────────────────────────────────────────────
  console.log('─'.repeat(48));
  console.log(`  Fixed:   ${fixed}`);
  console.log(`  Skipped: ${skipped}  (no uid or no /users doc)`);
  console.log(`  Failed:  ${failed}  (Firestore write error)`);
  console.log('─'.repeat(48));

  if (!DRY_RUN && fixed > 0) {
    console.log('\n✅  Done! Reload your feed to see the updated names.');
  } else if (DRY_RUN) {
    console.log('\n💡  Re-run with DRY_RUN = false to apply the changes.');
  }
}

main().catch(err => {
  console.error('\n❌  Unexpected error:', err.message);
  process.exit(1);
});
