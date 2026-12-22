// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.app.Activity;
import android.content.Context;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/**
 * Her fingerprint (or a face Android rates as strong) for the app lock.
 *  - Strong biometrics only: Android's "weak" class (most phone face unlock) can be fooled by a photo.
 *  - A key in the phone's secure hardware that only her finger can unlock proves the prompt really passed;
 *    Android destroys it if anyone adds a new fingerprint, so a stranger's finger added later opens nothing.
 *  - Never the phone's own PIN: the app's passcode is the backup. The page only learns yes or no.
 */
final class Biometric {
  interface Answer { void answer(boolean passed, String why); }

  private static final String KEY = "daily-us-bio";
  private static CancellationSignal asking = null, listening = null;

  private Biometric() {}

  /** Whether this phone has a strong fingerprint or face set up. */
  static boolean ready(Context c) {
    BiometricManager m = c.getSystemService(BiometricManager.class);
    if (m == null) return false;
    return (Build.VERSION.SDK_INT >= 30 ? m.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) : m.canAuthenticate()) == BiometricManager.BIOMETRIC_SUCCESS;
  }

  private static KeyStore store() throws Exception { KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null); return ks; }

  /** A fresh key, usable only right after her finger passes, gone if a fingerprint is added. */
  private static void makeKey() throws Exception {
    KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
    if (Build.VERSION.SDK_INT >= 30) b.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);
    KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
    g.init(b.build());
    g.generateKey();
  }

  static void forget() { try { store().deleteEntry(KEY); } catch (Exception e) { /* nothing kept */ } }

  /** The key, ready to use once she passes; null if it's gone (a fingerprint was added) or never made. */
  private static Cipher cipher() throws Exception {
    SecretKey k = (SecretKey) store().getKey(KEY, null);
    if (k == null) return null;
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    try { c.init(Cipher.ENCRYPT_MODE, k); } catch (KeyPermanentlyInvalidatedException e) { forget(); return null; }
    return c;
  }

  /**
   * The older way, with no box over the app (app 2.3): listens for her finger while the app's own lock screen shows.
   * The same key, so the same proof: only a finger that unlocks it opens the app, and a fingerprint added later
   * destroys it. Answers once: passed; "unsupported" (this phone won't do it without the box: she taps the
   * fingerprint key instead); "changed"; "lockout" (too many wrong fingers); "stopped" (the lock closed or the app went away).
   */
  @SuppressWarnings("deprecation") // FingerprintManager: Android's box is the new way; this one still works where the phone allows it
  static void listen(Context c, Answer done) {
    stopListening();
    android.hardware.fingerprint.FingerprintManager fm = c.getSystemService(android.hardware.fingerprint.FingerprintManager.class);
    Cipher ci;
    try {
      if (fm == null || !fm.isHardwareDetected() || !fm.hasEnrolledFingerprints() || !ready(c)) { done.answer(false, "unsupported"); return; }
      ci = cipher();
    } catch (Exception e) { done.answer(false, "unsupported"); return; }
    if (ci == null) { done.answer(false, "changed"); return; }
    final CancellationSignal mine = new CancellationSignal();
    listening = mine;
    final boolean[] answered = {false};
    Answer once = (passed, why) -> { if (answered[0]) return; answered[0] = true; if (listening == mine) listening = null; done.answer(passed, why); };
    try {
      fm.authenticate(new android.hardware.fingerprint.FingerprintManager.CryptoObject(ci), mine, 0,
          new android.hardware.fingerprint.FingerprintManager.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(android.hardware.fingerprint.FingerprintManager.AuthenticationResult r) {
              boolean real;
              try { real = r.getCryptoObject() != null && r.getCryptoObject().getCipher().doFinal(new byte[16]).length > 0; } // only if her finger unlocked the key
              catch (Exception e) { real = false; }
              once.answer(real, real ? "" : "error");
            }
            @Override public void onAuthenticationError(int code, CharSequence msg) {
              once.answer(false, code == android.hardware.fingerprint.FingerprintManager.FINGERPRINT_ERROR_CANCELED ? "stopped"
                  : code == android.hardware.fingerprint.FingerprintManager.FINGERPRINT_ERROR_LOCKOUT
                    || code == android.hardware.fingerprint.FingerprintManager.FINGERPRINT_ERROR_LOCKOUT_PERMANENT ? "lockout" : "unsupported");
            }
            // a finger that didn't match: it keeps listening; the phone locks it out after too many
          }, null);
    } catch (Exception e) { once.answer(false, "unsupported"); }
  }

  /** Stops listening (the lock opened another way, or the app went to the background). */
  static void stopListening() { CancellationSignal s = listening; listening = null; if (s != null) s.cancel(); }

  /** Shows Android's prompt over the app; one at a time. setUp: makes a new key first (turning it on in Settings). */
  static void ask(Activity a, boolean setUp, Answer done) {
    stopListening(); // one way at a time
    if (a == null || a.isFinishing() || asking != null || !ready(a)) { done.answer(false, "unavailable"); return; }
    Cipher c;
    try {
      if (setUp) { forget(); makeKey(); }
      c = cipher();
    } catch (Exception e) { done.answer(false, "unavailable"); return; }
    if (c == null) { done.answer(false, "changed"); return; } // a fingerprint was added since she turned it on
    BiometricPrompt.Builder b = new BiometricPrompt.Builder(a).setTitle(setUp ? "Turn on fingerprint unlock" : "Open Daily Us")
        .setNegativeButton("Use passcode", a.getMainExecutor(), (d, w) -> { asking = null; done.answer(false, "passcode"); });
    if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG); // strong only: no face a photo can fool
    asking = new CancellationSignal();
    b.build().authenticate(new BiometricPrompt.CryptoObject(c), asking, a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
      @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
        asking = null;
        boolean real;
        try { real = r.getCryptoObject() != null && r.getCryptoObject().getCipher().doFinal(new byte[16]).length > 0; } // only works if her finger unlocked the key
        catch (Exception e) { real = false; }
        done.answer(real, real ? "" : "error");
      }
      @Override public void onAuthenticationError(int code, CharSequence msg) { asking = null; done.answer(false, "error"); }
      // a finger that didn't match: Android says so and lets her try again; it locks itself after too many
    });
  }
}
