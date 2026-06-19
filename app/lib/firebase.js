import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  deleteUser,
  signOut,
  onAuthStateChanged,
  OAuthProvider,
  GoogleAuthProvider,
  signInWithPopup,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey:            process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain:        process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId:         process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket:     process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId:             process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const app  = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);
const db   = getFirestore(app);

// ── Email validation ─────────────────────────────────────────────────────────

/**
 * Student email format:  juand@students.national-u.edu.ph
 * Admin / staff format:  juand@national-u.edu.ph
 * Gmail format:          juand@gmail.com
 * Outlook format:        juand@outlook.com / juand@hotmail.com / juand@live.com
 *
 * All formats are accepted by the auth functions.
 */
const NU_STUDENT_EMAIL_REGEX = /^[a-zA-Z][a-zA-Z0-9._]*@students\.national-u\.edu\.ph$/;
const NU_ADMIN_EMAIL_REGEX   = /^[a-zA-Z][a-zA-Z0-9._]*@national-u\.edu\.ph$/;
const GMAIL_REGEX            = /^[a-zA-Z0-9._%+\-]+@gmail\.com$/;

/**
 * Returns true for NU student, NU admin/staff, and Gmail addresses.
 */
export function isValidNUEmail(email) {
  const normalised = email.trim().toLowerCase();
  return (
    NU_STUDENT_EMAIL_REGEX.test(normalised) ||
    NU_ADMIN_EMAIL_REGEX.test(normalised) ||
    GMAIL_REGEX.test(normalised)
  );
}

/**
 * Returns true only for student-format emails.
 */
export function isStudentEmail(email) {
  return NU_STUDENT_EMAIL_REGEX.test(email.trim().toLowerCase());
}

/**
 * Returns true only for admin/staff-format emails.
 */
export function isAdminEmail(email) {
  return NU_ADMIN_EMAIL_REGEX.test(email.trim().toLowerCase());
}

/**
 * Returns true only for Gmail addresses.
 */
export function isGmailEmail(email) {
  return GMAIL_REGEX.test(email.trim().toLowerCase());
}

// ── Password validation ──────────────────────────────────────────────────────
export function validatePassword(password) {
  if (password.length < 8)              return 'Password must be at least 8 characters.';
  if (!/[A-Z]/.test(password))          return 'Password must contain at least one uppercase letter.';
  if (!/[a-z]/.test(password))          return 'Password must contain at least one lowercase letter.';
  if (!/[^a-zA-Z0-9]/.test(password))  return 'Password must contain at least one special character.';
  return null;
}

// ── OTP helpers ──────────────────────────────────────────────────────────────
export function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function sendOTP(email, otp) {
  try {
    const res  = await fetch('/api/send-otp', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ email, otp }),
    });
    const data = await res.json();
    if (!res.ok || data.error) return { error: data.error || 'Failed to send OTP.' };
    return { sent: true };
  } catch (err) {
    console.error('[sendOTP]', err.message);
    return { error: 'Failed to send OTP. Please try again.' };
  }
}

// ── Session cookie helpers ───────────────────────────────────────────────────

/**
 * Writes the user's UID into the HttpOnly session cookie via the API route.
 */
async function setSessionCookie(uid) {
  try {
    await fetch('/api/auth/session', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ uid }),
    });
  } catch (err) {
    console.error('[setSessionCookie]', err.message);
  }
}

/**
 * Clears the HttpOnly session cookie via the API route.
 */
async function clearSessionCookie() {
  try {
    await fetch('/api/auth/session', { method: 'DELETE' });
  } catch (err) {
    console.error('[clearSessionCookie]', err.message);
  }
}

// ── Auth functions ───────────────────────────────────────────────────────────

export async function loginWithEmail(email, password) {
  const normalizedEmail = email.trim().toLowerCase();

  if (!isValidNUEmail(normalizedEmail)) {
    return {
      error: 'Only National University student emails or Gmail addresses are accepted (e.g. juand@students.national-u.edu.ph or juand@gmail.com).',
    };
  }

  try {
    const userCredential = await signInWithEmailAndPassword(auth, normalizedEmail, password);
    const user           = userCredential.user;

    await setSessionCookie(user.uid);

    const userDoc = await getDoc(doc(db, 'users', user.uid));

    if (!userDoc.exists()) {
      await signOut(auth);
      await clearSessionCookie();
      return {
        error:
          "No account found for this email. Don't have one yet? Please register first.",
      };
    }

    const data = userDoc.data();

    if (isAdminEmail(normalizedEmail)) {
      return { user, destination: '/super_admin' };
    }

    const hasCompletedOnboarding =
      Array.isArray(data.sdgInterests) && data.sdgInterests.length > 0;
    const destination = hasCompletedOnboarding ? '/feed_page' : '/interest_page';

    return { user, destination };
  } catch (err) {
    console.error('[loginWithEmail] Firebase error code:', err.code, err.message);
    return { error: mapAuthError(err.code) };
  }
}

// ── Microsoft (Outlook) login — disabled in UI, kept for future re-enablement ─

export async function loginWithMicrosoft() {
  try {
    const provider = new OAuthProvider('microsoft.com');

    provider.addScope('profile');
    provider.addScope('email');
    provider.addScope('User.Read');

    provider.setCustomParameters({ prompt: 'select_account' });

    const result = await signInWithPopup(auth, provider);
    const user   = result.user;

    const email = (user.email ?? '').trim().toLowerCase();

    if (!isValidNUEmail(email)) {
      await signOut(auth);
      return {
        error:
          'Only National University Microsoft accounts are accepted. Please use your @students.national-u.edu.ph or @national-u.edu.ph Outlook account.',
      };
    }

    await setSessionCookie(user.uid);

    const userDocRef = doc(db, 'users', user.uid);
    const userDoc    = await getDoc(userDocRef);

    if (!userDoc.exists()) {
      const [firstName = '', ...rest] = (user.displayName ?? '').split(' ');
      const lastName = rest.join(' ');

      await setDoc(userDocRef, {
        uid:          user.uid,
        email,
        firstName:    firstName.trim(),
        lastName:     lastName.trim(),
        campus:       '',
        role:         'student',
        sdgInterests: [],
        points:       0,
        streaks:      0,
        theme:        'forest',
        provider:     'microsoft',
        createdAt:    serverTimestamp(),
      });

      return { user, destination: '/interest_page', isNew: true };
    }

    const data = userDoc.data();

    if (isAdminEmail(email)) {
      return { user, destination: '/super_admin' };
    }

    const hasCompletedOnboarding =
      Array.isArray(data.sdgInterests) && data.sdgInterests.length > 0;
    const destination = hasCompletedOnboarding ? '/feed_page' : '/interest_page';

    return { user, destination };
  } catch (err) {
    console.error('[loginWithMicrosoft] Firebase error code:', err.code, err.message);
    return { error: mapAuthError(err.code) };
  }
}

// ── Google login ─────────────────────────────────────────────────────────────
// LOGIN ONLY — does NOT create a new account if the user doesn't exist.
// If the Gmail is not found in Firestore, the popup auth is reversed and an
// error is returned so the user is directed to sign up first.

export async function loginWithGoogle() {
  try {
    const provider = new GoogleAuthProvider();

    provider.addScope('profile');
    provider.addScope('email');
    provider.setCustomParameters({ prompt: 'select_account' });

    const result = await signInWithPopup(auth, provider);
    const user   = result.user;

    const email = (user.email ?? '').trim().toLowerCase();

    // ── Step 1: Validate email domain ────────────────────────────────────
    if (!isValidNUEmail(email)) {
      await signOut(auth);
      return {
        error:
          'Only National University Google accounts or Gmail addresses are accepted. Please use your @students.national-u.edu.ph, @national-u.edu.ph, or @gmail.com account.',
      };
    }

    // ── Step 2: Check if a Firestore document exists for this user ───────
    const userDocRef = doc(db, 'users', user.uid);
    const userDoc    = await getDoc(userDocRef);

    if (!userDoc.exists()) {
      // No account found — sign the user back out and reject.
      // We do NOT create a document here; the user must go through sign-up.
      await signOut(auth);
      return {
        error: 'No existing account for this Email, please sign-up for one first.',
        noAccount: true, // flag so the modal can show the sign-up link
      };
    }

    // ── Step 3: Account exists — set session and redirect ────────────────
    await setSessionCookie(user.uid);

    const data = userDoc.data();

    if (isAdminEmail(email)) {
      return { user, destination: '/super_admin' };
    }

    const hasCompletedOnboarding =
      Array.isArray(data.sdgInterests) && data.sdgInterests.length > 0;
    const destination = hasCompletedOnboarding ? '/feed_page' : '/interest_page';

    return { user, destination };
  } catch (err) {
    console.error('[loginWithGoogle] Firebase error code:', err.code, err.message);
    return { error: mapAuthError(err.code) };
  }
}

export async function createAccount(
  email,
  password,
  { firstName, lastName, campus, role }
) {
  const normalizedEmail = email.trim().toLowerCase();

  if (!isValidNUEmail(normalizedEmail)) {
    return {
      error: 'Only National University student emails or Gmail addresses are accepted (e.g. juand@students.national-u.edu.ph or juand@gmail.com).',
    };
  }

  const passwordError = validatePassword(password);
  if (passwordError) return { error: passwordError };

  try {
    const userCredential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
    const user           = userCredential.user;

    await setDoc(doc(db, 'users', user.uid), {
      uid:       user.uid,
      email:     normalizedEmail,
      firstName: firstName.trim(),
      lastName:  lastName.trim(),
      campus,
      role,
      sdgInterests: [],
      points:  0,
      streaks: 0,
      theme: 'forest',
      createdAt: serverTimestamp(),
    });

    await setSessionCookie(user.uid);

    return { user };
  } catch (err) {
    console.error('[createAccount] Firebase error code:', err.code, err.message);
    return { error: mapAuthError(err.code) };
  }
}

/**
 * Save the top SDG interests from the assessment quiz back to Firestore,
 * then sets the one-time 'isNewUser' sessionStorage flag so feed_page shows
 * the Spark badge welcome modal on arrival.
 */
export async function saveSDGInterests(uid, sdgIds) {
  if (!uid || !Array.isArray(sdgIds)) return { error: 'Invalid arguments.' };
  try {
    await setDoc(
      doc(db, 'users', uid),
      { sdgInterests: sdgIds },
      { merge: true }
    );

    sessionStorage.setItem('isNewUser', 'true');

    return { success: true };
  } catch (err) {
    console.error('[saveSDGInterests]', err.code, err.message);
    return { error: 'Failed to save SDG interests.' };
  }
}

/**
 * Uploads a new profile picture to Cloudinary via the API route, then writes
 * the returned URL + publicId back to the user's Firestore document.
 */
export async function updateProfilePicture(uid, file) {
  if (!uid || !file) return { error: 'Invalid arguments.' };
  try {
    const form = new FormData();
    form.append('file',   file);
    form.append('type',   'profile');
    form.append('userId', uid);
    const res  = await fetch('/api/media/upload', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok || data.error) return { error: data.error ?? 'Upload failed.' };
    await updateDoc(doc(db, 'users', uid), {
      photoURL:      data.url,
      photoPublicId: data.publicId,
    });
    return { photoURL: data.url };
  } catch (err) {
    console.error('[updateProfilePicture]', err.message);
    return { error: 'Failed to update profile picture.' };
  }
}

export async function deleteAccount(user) {
  try {
    await clearSessionCookie();
    await deleteUser(user);
    return { success: true };
  } catch (err) {
    return { error: 'Failed to delete account.' };
  }
}

export async function logout() {
  try {
    await clearSessionCookie();
    await signOut(auth);
    return { success: true };
  } catch (err) {
    return { error: 'Failed to sign out. Please try again.' };
  }
}

export function onAuthChange(callback) {
  return onAuthStateChanged(auth, callback);
}

function mapAuthError(code) {
  switch (code) {
    // ── Login errors ──────────────────────────────────────────────────────
    case 'auth/user-not-found':
      return "No account found for this email. Don't have one yet? Please register first.";
    case 'auth/wrong-password':
      return 'Incorrect password. Please try again.';
    case 'auth/invalid-credential':
      return "No account found for this email, or the password is incorrect. Don't have one? Please register first.";
    case 'auth/invalid-email':
      return 'Invalid email format.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact support.';

    // ── Signup errors ─────────────────────────────────────────────────────
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try logging in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 8 characters.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled. Please contact support.';

    // ── Rate / network errors ─────────────────────────────────────────────
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your connection.';

    // ── Credential / session errors ───────────────────────────────────────
    case 'auth/requires-recent-login':
      return 'Please log out and log back in before making this change.';
    case 'auth/credential-already-in-use':
      return 'These credentials are already linked to another account.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing. Please try again.';
    case 'auth/cancelled-popup-request':
      return 'Only one sign-in popup can be open at a time.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups and try again.';

    // ── Internal / config errors ──────────────────────────────────────────
    case 'auth/internal-error':
      return 'An internal error occurred. Please try again.';
    case 'auth/app-deleted':
    case 'auth/app-not-authorized':
    case 'auth/argument-error':
    case 'auth/invalid-api-key':
    case 'auth/invalid-user-token':
    case 'auth/invalid-tenant-id':
      return 'A configuration error occurred. Please contact support.';

    case 'permission-denied':
      return 'Account was created but your profile could not be saved. Please contact support.';

    default:
      if (process.env.NODE_ENV === 'development') {
        return `Auth error: ${code}. (Check the browser console for details.)`;
      }
      return 'Something went wrong. Please try again.';
  }
}

export { auth, db };