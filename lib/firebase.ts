import type { Auth, User } from "firebase/auth";
import type { Firestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const requiredConfig = [
  firebaseConfig.apiKey,
  firebaseConfig.authDomain,
  firebaseConfig.projectId,
  firebaseConfig.appId,
];

export const isFirebaseConfigured = requiredConfig.every(Boolean);

type FirebaseServices = {
  auth: Auth;
  firestore: Firestore;
};

let servicesPromise: Promise<FirebaseServices> | undefined;

async function getFirebaseServices() {
  if (!isFirebaseConfigured) {
    throw new Error("firebase-not-configured");
  }

  if (servicesPromise) return servicesPromise;

  servicesPromise = Promise.all([
    import("firebase/app"),
    import("firebase/auth"),
    import("firebase/firestore"),
  ]).then(([appModule, authModule, firestoreModule]) => {
    const app = appModule.getApps().length
      ? appModule.getApp()
      : appModule.initializeApp(firebaseConfig);
    const auth = authModule.getAuth(app);
    const firestore = firestoreModule.initializeFirestore(app, {
      ignoreUndefinedProperties: true,
    });
    return { auth, firestore };
  });

  return servicesPromise;
}

export function observeAuth(
  onUser: (user: User | null) => void,
  onError: (error: Error) => void,
) {
  let unsubscribe = () => undefined;
  let disposed = false;

  void Promise.all([getFirebaseServices(), import("firebase/auth")])
    .then(async ([{ auth }, authModule]) => {
      await authModule.setPersistence(
        auth,
        authModule.browserLocalPersistence,
      );
      await authModule.getRedirectResult(auth);
      if (disposed) return;
      unsubscribe = authModule.onAuthStateChanged(auth, onUser, onError);
    })
    .catch(onError);

  return () => {
    disposed = true;
    unsubscribe();
  };
}

export async function signInWithGoogle() {
  const [{ auth }, authModule] = await Promise.all([
    getFirebaseServices(),
    import("firebase/auth"),
  ]);
  const provider = new authModule.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  await authModule.setPersistence(auth, authModule.browserLocalPersistence);

  const prefersRedirect =
    window.matchMedia("(max-width: 720px)").matches ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  if (prefersRedirect) {
    await authModule.signInWithRedirect(auth, provider);
    return;
  }

  await authModule.signInWithPopup(auth, provider);
}

export async function signOutFromGoogle() {
  const [{ auth }, authModule] = await Promise.all([
    getFirebaseServices(),
    import("firebase/auth"),
  ]);
  await authModule.signOut(auth);
}

export function observeLedger(
  userId: string,
  onData: (transactions: unknown[]) => void,
  onError: (error: Error & { code?: string }) => void,
) {
  let unsubscribe = () => undefined;
  let disposed = false;

  void Promise.all([getFirebaseServices(), import("firebase/firestore")])
    .then(([{ firestore }, firestoreModule]) => {
      if (disposed) return;
      const ledger = firestoreModule.collection(
        firestore,
        "users",
        userId,
        "transactions",
      );
      unsubscribe = firestoreModule.onSnapshot(
        ledger,
        (snapshot) => {
          onData(snapshot.docs.map((item) => item.data()));
        },
        onError,
      );
    })
    .catch(onError);

  return () => {
    disposed = true;
    unsubscribe();
  };
}

export async function saveLedgerTransaction(
  userId: string,
  transaction: { id: string } & Record<string, unknown>,
) {
  const [{ firestore }, firestoreModule] = await Promise.all([
    getFirebaseServices(),
    import("firebase/firestore"),
  ]);
  const transactionRef = firestoreModule.doc(
    firestore,
    "users",
    userId,
    "transactions",
    transaction.id,
  );
  await firestoreModule.setDoc(transactionRef, transaction);
}

export async function replaceLedger(
  userId: string,
  transactions: Array<{ id: string } & Record<string, unknown>>,
) {
  const [{ firestore }, firestoreModule] = await Promise.all([
    getFirebaseServices(),
    import("firebase/firestore"),
  ]);
  const ledger = firestoreModule.collection(
    firestore,
    "users",
    userId,
    "transactions",
  );
  const existing = await firestoreModule.getDocs(ledger);
  const batch = firestoreModule.writeBatch(firestore);

  existing.docs.forEach((item) => batch.delete(item.ref));
  transactions.forEach((transaction) => {
    batch.set(firestoreModule.doc(ledger, transaction.id), transaction);
  });

  await batch.commit();
}

export type FirebaseUser = User;
