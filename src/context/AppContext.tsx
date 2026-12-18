import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, makeSafeId, OperationType } from '../firebase';
import {
  AVATAR_PRESETS,
  DEFAULT_ENABLED_MODULES,
  V3_NEW_MODULES,
  V4_NEW_MODULES,
  V5_NEW_MODULES,
  V6_NEW_MODULES,
  defaultPermissionsForRole,
  type AccentColor,
  type CurrencyCode,
  type Family,
  type FamilyInvite,
  type FamilyMember,
  type FamilyRole,
  type ModuleKey,
  type PermissionLevel,
  type ThemeMode,
  type UserMembership,
  type UserPrivateInfo,
  type UserProfile,
} from '../types';

interface AppContextValue {
  authUser: User | null;
  authReady: boolean;
  isEmailVerified: boolean;
  userProfile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  memberships: UserMembership[];
  activeFamilyId: string | null;
  activeFamily: Family | null;
  currentMember: FamilyMember | null;
  members: FamilyMember[];
  theme: ThemeMode;
  accentColor: AccentColor;
  setTheme: (theme: ThemeMode) => Promise<void>;
  setAccentColor: (color: AccentColor) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  reloadAuthUser: () => Promise<boolean>;
  logout: () => Promise<void>;
  createFamily: (name: string, currency: CurrencyCode) => Promise<string>;
  lookupInvite: (code: string) => Promise<FamilyInvite | null>;
  joinFamilyWithInvite: (code: string) => Promise<string>;
  createInvite: (params: {
    assignedRole: Exclude<FamilyRole, 'primary_admin'>;
    customRoleName?: string;
    maxUses: number;
    expiresInDays: number;
    expiresInHours?: number;
  }) => Promise<string>;
  revokeInvite: (code: string) => Promise<void>;
  deleteInvite: (code: string) => Promise<void>;
  removeMember: (memberUid: string) => Promise<void>;
  updateMemberPermissions: (
    memberUid: string,
    updates: {
      role?: FamilyRole;
      customRoleName?: string;
      status?: 'active' | 'revoked';
      permissions?: Record<string, PermissionLevel>;
      displayName?: string;
      photoURL?: string;
    }
  ) => Promise<void>;
  updateSelfLocationPrivacy: (updates: {
    locationConsent?: boolean;
    locationAlertsEnabled?: boolean;
    markStoppedNow?: boolean;
  }) => Promise<void>;
  updateFamilySettings: (updates: Partial<Pick<Family, 'name' | 'currency' | 'enabledModules' | 'emergencyInstructions' | 'insuranceSummary' | 'documentsLocationNote'>>) => Promise<void>;
  updateUserProfileData: (updates: Partial<Pick<UserProfile, 'displayName' | 'photoURL'>>) => Promise<void>;
  updateUserPrivateData: (updates: Partial<Omit<UserPrivateInfo, 'uid'>>) => Promise<void>;
  switchFamily: (familyId: string) => Promise<void>;
  deleteFamily: (familyId: string) => Promise<void>;
  canRead: (mod: ModuleKey) => boolean;
  canWrite: (mod: ModuleKey) => boolean;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  isModuleEnabled: (mod: ModuleKey) => boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [activeFamilyId, setActiveFamilyId] = useState<string | null>(null);
  const [activeFamily, setActiveFamily] = useState<Family | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);

  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('nexohogar_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [accentColor, setAccentState] = useState<AccentColor>(() => {
    const saved = localStorage.getItem('nexohogar_accent') as AccentColor | null;
    return saved && ['emerald', 'indigo', 'amber', 'rose', 'slate'].includes(saved) ? saved : 'emerald';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('nexohogar_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-accent', accentColor);
    localStorage.setItem('nexohogar_accent', accentColor);
  }, [accentColor]);

  const syncVerifiedToken = async (user: User): Promise<boolean> => {
    if (!user.emailVerified) {
      setIsEmailVerified(false);
      return false;
    }
    let tokenResult = await user.getIdTokenResult();
    if (!tokenResult.claims.email_verified) {
      await user.getIdToken(true);
      tokenResult = await user.getIdTokenResult();
    }
    const verified = Boolean(tokenResult.claims.email_verified);
    setIsEmailVerified(verified);
    return verified;
  };

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setIsEmailVerified(false);
        setUserProfile(null);
        setPrivateInfo(null);
        setMemberships([]);
        setActiveFamilyId(null);
        setActiveFamily(null);
        setMembers([]);
        setAuthReady(true);
        return;
      }

      try {
        await syncVerifiedToken(user);
      } catch (err) {
        console.warn('Error al sincronizar token:', err);
        setIsEmailVerified(false);
      }

      try {
        const profileRef = doc(db, 'users', user.uid);
        const profileSnap = await getDoc(profileRef);
        if (!profileSnap.exists()) {
          const initialProfile: Record<string, unknown> = {
            uid: user.uid,
            displayName: (user.displayName || user.email?.split('@')[0] || 'Integrante').slice(0, 80),
            photoURL: user.photoURL || AVATAR_PRESETS[0],
            theme,
            accentColor,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(profileRef, initialProfile);
        }

        const privRef = doc(db, 'users', user.uid, 'private', 'info');
        const privSnap = await getDoc(privRef);
        if (!privSnap.exists()) {
          await setDoc(privRef, {
            uid: user.uid,
            email: (user.email || 'sin-correo@local').slice(0, 160),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.error('Error initializing user profile:', err);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = authUser?.uid ?? null;
  const emailVerified = isEmailVerified;

  // User profile & private info listeners
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setUserProfile(data);
          if (data.theme) setThemeState(data.theme);
          if (data.accentColor) setAccentState(data.accentColor);
          if (data.defaultFamilyId && !activeFamilyId) {
            setActiveFamilyId(data.defaultFamilyId);
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubPriv = onSnapshot(
      doc(db, 'users', uid, 'private', 'info'),
      (snap) => {
        if (snap.exists()) {
          setPrivateInfo(snap.data() as UserPrivateInfo);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/private/info`)
    );

    return () => {
      unsubProfile();
      unsubPriv();
    };
  }, [authReady, uid]);

  // Memberships listener (requires verified email)
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setMemberships([]);
      return;
    }
    const q = query(
      collection(db, 'users', uid, 'memberships'),
      where('uid', '==', uid),
      limit(15)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as UserMembership);
        setMemberships(list);
        if (list.length > 0) {
          setActiveFamilyId((prev) => {
            if (prev && list.some((m) => m.familyId === prev)) return prev;
            if (userProfile?.defaultFamilyId && list.some((m) => m.familyId === userProfile.defaultFamilyId)) {
              return userProfile.defaultFamilyId;
            }
            return list[0].familyId;
          });
        } else {
          setActiveFamilyId(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/memberships`)
    );
    return unsub;
  }, [authReady, uid, emailVerified, userProfile?.defaultFamilyId]);

  // Active family & members listeners
  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !activeFamilyId) {
      setActiveFamily(null);
      setMembers([]);
      return;
    }

    const unsubFam = onSnapshot(
      doc(db, 'families', activeFamilyId),
      (snap) => {
        if (snap.exists()) {
          setActiveFamily({ ...(snap.data() as Family), id: snap.id });
        } else {
          setActiveFamily(null);
        }
      },
      (err) => {
        console.warn('No se pudo leer familia activa:', err);
        setActiveFamily(null);
      }
    );

    const membersQ = query(
      collection(db, 'families', activeFamilyId, 'members'),
      where('familyId', '==', activeFamilyId),
      limit(30)
    );
    const unsubMembers = onSnapshot(
      membersQ,
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as FamilyMember));
      },
      (err) => {
        console.warn('No se pudieron listar integrantes:', err);
        setMembers([]);
      }
    );

    return () => {
      unsubFam();
      unsubMembers();
    };
  }, [authReady, uid, emailVerified, activeFamilyId]);

  const currentMember = members.find((m) => m.uid === uid && m.status === 'active') ?? null;
  const isPrimaryAdmin = currentMember?.role === 'primary_admin';
  const isAdmin = currentMember?.role === 'primary_admin' || currentMember?.role === 'secondary_admin';

  // Auto-enable V3 modules once for existing families when an admin opens the app
  useEffect(() => {
    if (!activeFamily || !isAdmin) return;
    const storageKey = `nh_v3_seeded_${activeFamily.id}`;
    if (localStorage.getItem(storageKey) === '1') return;
    const missing = V3_NEW_MODULES.filter((m) => !activeFamily.enabledModules.includes(m));
    if (missing.length === 0) {
      localStorage.setItem(storageKey, '1');
      return;
    }
    localStorage.setItem(storageKey, '1');
    const merged = Array.from(new Set([...activeFamily.enabledModules, ...missing]));
    updateDoc(doc(db, 'families', activeFamily.id), {
      enabledModules: merged,
      updatedAt: serverTimestamp(),
    }).catch(() => {
      localStorage.removeItem(storageKey);
    });
  }, [activeFamily?.id, isAdmin]);

  // Auto-enable V4 modules once for existing families when an admin opens the app
  useEffect(() => {
    if (!activeFamily || !isAdmin) return;
    const storageKey = `nh_v4_seeded_${activeFamily.id}`;
    if (localStorage.getItem(storageKey) === '1') return;
    const missing = V4_NEW_MODULES.filter((m) => !activeFamily.enabledModules.includes(m));
    if (missing.length === 0) {
      localStorage.setItem(storageKey, '1');
      return;
    }
    localStorage.setItem(storageKey, '1');
    const merged = Array.from(new Set([...activeFamily.enabledModules, ...missing]));
    updateDoc(doc(db, 'families', activeFamily.id), {
      enabledModules: merged,
      updatedAt: serverTimestamp(),
    }).catch(() => {
      localStorage.removeItem(storageKey);
    });
  }, [activeFamily?.id, isAdmin]);

  // Auto-enable V5 modules once for existing families when an admin opens the app
  useEffect(() => {
    if (!activeFamily || !isAdmin) return;
    const storageKey = `nh_v5_seeded_${activeFamily.id}`;
    if (localStorage.getItem(storageKey) === '1') return;
    const missing = V5_NEW_MODULES.filter((m) => !activeFamily.enabledModules.includes(m));
    if (missing.length === 0) {
      localStorage.setItem(storageKey, '1');
      return;
    }
    localStorage.setItem(storageKey, '1');
    const merged = Array.from(new Set([...activeFamily.enabledModules, ...missing]));
    updateDoc(doc(db, 'families', activeFamily.id), {
      enabledModules: merged,
      updatedAt: serverTimestamp(),
    }).catch(() => {
      localStorage.removeItem(storageKey);
    });
  }, [activeFamily?.id, isAdmin]);

  // Auto-enable V6 modules once for existing families when an admin opens the app
  useEffect(() => {
    if (!activeFamily || !isAdmin) return;
    const storageKey = `nh_v6_seeded_${activeFamily.id}`;
    if (localStorage.getItem(storageKey) === '1') return;
    const missing = V6_NEW_MODULES.filter((m) => !activeFamily.enabledModules.includes(m));
    if (missing.length === 0) {
      localStorage.setItem(storageKey, '1');
      return;
    }
    localStorage.setItem(storageKey, '1');
    const merged = Array.from(new Set([...activeFamily.enabledModules, ...missing]));
    updateDoc(doc(db, 'families', activeFamily.id), {
      enabledModules: merged,
      updatedAt: serverTimestamp(),
    }).catch(() => {
      localStorage.removeItem(storageKey);
    });
  }, [activeFamily?.id, isAdmin]);

  const canRead = (mod: ModuleKey): boolean => {
    if (mod === 'cycle') return true; // Strictly personal to authenticated user
    if (!currentMember) return false;
    if (isAdmin) return true;
    const perms = currentMember.permissions || {};
    if (!(mod in perms)) {
      if (
        (mod === 'board' ||
          mod === 'rewards' ||
          mod === 'chat' ||
          mod === 'routines' ||
          mod === 'family_library' ||
          mod === 'family_turns' ||
          mod === 'guest_guide' ||
          mod === 'expenses_split' ||
          mod === 'family_memories' ||
          mod === 'price_compare' ||
          mod === 'family_budgets' ||
          mod === 'family_subscriptions' ||
          mod === 'family_shifts' ||
          mod === 'family_packlists' ||
          mod === 'family_allowances' ||
          mod === 'family_meetings' ||
          mod === 'family_dreams') &&
        (currentMember.role === 'adult' || currentMember.role === 'child')
      ) {
        return true;
      }
      if ((mod === 'child_growth' || mod === 'procedures') && currentMember.role === 'adult') {
        return true;
      }
    }
    const lvl = perms[mod] ?? 'none';
    return lvl === 'view' || lvl === 'edit' || lvl === 'admin';
  };

  const canWrite = (mod: ModuleKey): boolean => {
    if (mod === 'cycle') return true;
    if (!currentMember) return false;
    if (isAdmin) return true;
    const perms = currentMember.permissions || {};
    if (!(mod in perms)) {
      if (
        (mod === 'board' ||
          mod === 'rewards' ||
          mod === 'chat' ||
          mod === 'routines' ||
          mod === 'family_library' ||
          mod === 'family_turns' ||
          mod === 'family_memories' ||
          mod === 'family_shifts' ||
          mod === 'family_packlists' ||
          mod === 'family_meetings' ||
          mod === 'family_dreams') &&
        (currentMember.role === 'adult' || currentMember.role === 'child')
      ) {
        return true;
      }
      if (
        (mod === 'expenses_split' ||
          mod === 'guest_guide' ||
          mod === 'child_growth' ||
          mod === 'price_compare' ||
          mod === 'procedures' ||
          mod === 'family_budgets' ||
          mod === 'family_subscriptions' ||
          mod === 'family_allowances') &&
        currentMember.role === 'adult'
      ) {
        return true;
      }
    }
    const lvl = perms[mod] ?? 'none';
    return lvl === 'edit' || lvl === 'admin';
  };

  const isModuleEnabled = (mod: ModuleKey): boolean => {
    if (!activeFamily) return true;
    if (
      mod === 'familia_gps' ||
      mod === 'dashboard' ||
      mod === 'chat' ||
      mod === 'notifications' ||
      mod === 'family_settings' ||
      mod === 'board' ||
      mod === 'rewards'
    ) {
      return true;
    }
    if (V3_NEW_MODULES.includes(mod) && localStorage.getItem(`nh_v3_seeded_${activeFamily.id}`) !== '1') {
      return true;
    }
    if (V4_NEW_MODULES.includes(mod) && localStorage.getItem(`nh_v4_seeded_${activeFamily.id}`) !== '1') {
      return true;
    }
    if (V5_NEW_MODULES.includes(mod) && localStorage.getItem(`nh_v5_seeded_${activeFamily.id}`) !== '1') {
      return true;
    }
    if (V6_NEW_MODULES.includes(mod) && localStorage.getItem(`nh_v6_seeded_${activeFamily.id}`) !== '1') {
      return true;
    }
    return activeFamily.enabledModules.includes(mod);
  };

  const setTheme = async (next: ThemeMode) => {
    setThemeState(next);
    if (uid) {
      try {
        await updateDoc(doc(db, 'users', uid), { theme: next, updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    }
  };

  const setAccentColor = async (next: AccentColor) => {
    setAccentState(next);
    if (uid) {
      try {
        await updateDoc(doc(db, 'users', uid), { accentColor: next, updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    }
  };

  const loginWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const loginWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, {
      displayName: name.trim().slice(0, 80),
      photoURL: AVATAR_PRESETS[0],
    });
    await sendEmailVerification(cred.user);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerification = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const reloadAuthUser = async () => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const refreshed = auth.currentUser;
    setAuthUser(refreshed);
    if (!refreshed?.emailVerified) {
      setIsEmailVerified(false);
      return false;
    }
    return syncVerifiedToken(refreshed);
  };

  const logout = async () => {
    setIsEmailVerified(false);
    await signOut(auth);
  };

  const createFamily = async (name: string, currency: CurrencyCode): Promise<string> => {
    if (!auth.currentUser) throw new Error('Debes iniciar sesión primero.');
    const user = auth.currentUser;
    const verified = await syncVerifiedToken(user);
    if (!verified) {
      throw new Error('Tu sesión aún no refleja la verificación de correo. Presiona "Ya verifiqué" o vuelve a iniciar sesión.');
    }

    const familyId = makeSafeId('fam');
    const cleanName = name.trim().slice(0, 100);
    if (!cleanName) throw new Error('Ingresa un nombre para el espacio familiar.');

    const profileRef = doc(db, 'users', user.uid);
    let profileSnap;
    try {
      profileSnap = await getDoc(profileRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'families', familyId), {
      id: familyId,
      name: cleanName,
      currency,
      ownerUid: user.uid,
      enabledModules: DEFAULT_ENABLED_MODULES,
      emergencyInstructions: '',
      insuranceSummary: '',
      documentsLocationNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'families', familyId, 'members', user.uid), {
      uid: user.uid,
      familyId,
      displayName: (userProfile?.displayName || user.displayName || 'Administrador').slice(0, 80),
      photoURL: userProfile?.photoURL || user.photoURL || AVATAR_PRESETS[0],
      role: 'primary_admin',
      status: 'active',
      permissions: defaultPermissionsForRole('primary_admin'),
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', user.uid, 'memberships', familyId), {
      uid: user.uid,
      familyId,
      familyName: cleanName,
      role: 'primary_admin',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (profileSnap.exists()) {
      batch.update(profileRef, {
        defaultFamilyId: familyId,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(profileRef, {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Integrante').slice(0, 80),
        photoURL: user.photoURL || AVATAR_PRESETS[0],
        defaultFamilyId: familyId,
        theme,
        accentColor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      setActiveFamilyId(familyId);
      return familyId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `families/${familyId}`);
    }
  };

  const lookupInvite = async (rawCode: string): Promise<FamilyInvite | null> => {
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 6) return null;
    try {
      const snap = await getDoc(doc(db, 'invites', code));
      if (!snap.exists()) return null;
      return snap.data() as FamilyInvite;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `invites/${code}`);
    }
  };

  const joinFamilyWithInvite = async (rawCode: string): Promise<string> => {
    if (!auth.currentUser) throw new Error('Debes iniciar sesión primero.');
    const user = auth.currentUser;
    const verified = await syncVerifiedToken(user);
    if (!verified) {
      throw new Error('Tu sesión aún no refleja la verificación de correo.');
    }
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const invRef = doc(db, 'invites', code);
    let invSnap;
    try {
      invSnap = await getDoc(invRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `invites/${code}`);
    }
    if (!invSnap.exists()) {
      throw new Error('El código de invitación no existe.');
    }
    const inv = invSnap.data() as FamilyInvite;
    if (inv.status !== 'active') {
      throw new Error('Este código de invitación ya fue revocado o agotado.');
    }
    if (inv.usedCount >= inv.maxUses) {
      throw new Error('Este código ya alcanzó el límite máximo de usos.');
    }
    const expDate = (inv.expiresAt as { toDate?: () => Date })?.toDate
      ? (inv.expiresAt as { toDate: () => Date }).toDate()
      : new Date(inv.expiresAt as string);
    if (expDate.getTime() <= Date.now()) {
      throw new Error('Este código de invitación ha vencido.');
    }

    if (memberships.some((m) => m.familyId === inv.familyId)) {
      throw new Error('Tu cuenta ya forma parte de este espacio familiar.');
    }

    const profileRef = doc(db, 'users', user.uid);
    let profileSnap;
    try {
      profileSnap = await getDoc(profileRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
    }

    const nextUsed = inv.usedCount + 1;
    const nextStatus = nextUsed >= inv.maxUses ? 'exhausted' : 'active';

    const batch = writeBatch(db);
    batch.set(doc(db, 'families', inv.familyId, 'members', user.uid), {
      uid: user.uid,
      familyId: inv.familyId,
      displayName: (userProfile?.displayName || user.displayName || 'Integrante').slice(0, 80),
      photoURL: userProfile?.photoURL || user.photoURL || AVATAR_PRESETS[1],
      role: inv.assignedRole,
      ...(inv.customRoleName ? { customRoleName: inv.customRoleName } : {}),
      inviteCode: code,
      status: 'active',
      permissions: defaultPermissionsForRole(inv.assignedRole),
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(invRef, {
      usedCount: nextUsed,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', user.uid, 'memberships', inv.familyId), {
      uid: user.uid,
      familyId: inv.familyId,
      familyName: inv.familyName,
      role: inv.assignedRole,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (profileSnap.exists()) {
      batch.update(profileRef, {
        defaultFamilyId: inv.familyId,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(profileRef, {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Integrante').slice(0, 80),
        photoURL: user.photoURL || AVATAR_PRESETS[0],
        defaultFamilyId: inv.familyId,
        theme,
        accentColor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      setActiveFamilyId(inv.familyId);
      return inv.familyId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `invites/${code}`);
    }
  };

  const createInvite = async (params: {
    assignedRole: Exclude<FamilyRole, 'primary_admin'>;
    customRoleName?: string;
    maxUses: number;
    expiresInDays: number;
    expiresInHours?: number;
  }): Promise<string> => {
    if (!auth.currentUser || !activeFamily) throw new Error('No hay familia activa.');
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 6; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const code = `FAM-${suffix}`;
    const durationMs = params.expiresInHours
      ? Math.max(1, params.expiresInHours) * 3600_000
      : Math.max(1, params.expiresInDays) * 86400_000;
    const expiresDate = new Date(Date.now() + durationMs);

    try {
      await setDoc(doc(db, 'invites', code), {
        code,
        familyId: activeFamily.id,
        familyName: activeFamily.name,
        assignedRole: params.assignedRole,
        ...(params.customRoleName ? { customRoleName: params.customRoleName.slice(0, 50) } : {}),
        maxUses: Math.min(50, Math.max(1, params.maxUses)),
        usedCount: 0,
        status: 'active',
        expiresAt: Timestamp.fromDate(expiresDate),
        createdByUid: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return code;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `invites/${code}`);
    }
  };

  const revokeInvite = async (code: string) => {
    try {
      await updateDoc(doc(db, 'invites', code), {
        status: 'revoked',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `invites/${code}`);
    }
  };

  const deleteInvite = async (code: string) => {
    try {
      await deleteDoc(doc(db, 'invites', code));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `invites/${code}`);
    }
  };

  const removeMember = async (memberUid: string) => {
    if (!activeFamilyId || memberUid === uid) return;
    try {
      await deleteDoc(doc(db, 'families', activeFamilyId, 'members', memberUid));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `families/${activeFamilyId}/members/${memberUid}`);
    }
  };

  const updateMemberPermissions = async (
    memberUid: string,
    updates: {
      role?: FamilyRole;
      customRoleName?: string;
      status?: 'active' | 'revoked';
      permissions?: Record<string, PermissionLevel>;
      displayName?: string;
      photoURL?: string;
    }
  ) => {
    if (!activeFamilyId) return;
    try {
      await updateDoc(doc(db, 'families', activeFamilyId, 'members', memberUid), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${activeFamilyId}/members/${memberUid}`);
    }
  };

  const updateSelfLocationPrivacy = async (updates: {
    locationConsent?: boolean;
    locationAlertsEnabled?: boolean;
    markStoppedNow?: boolean;
  }) => {
    if (!activeFamilyId || !uid) return;
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.locationConsent === 'boolean') {
      payload.locationConsent = updates.locationConsent;
    }
    if (typeof updates.locationAlertsEnabled === 'boolean') {
      payload.locationAlertsEnabled = updates.locationAlertsEnabled;
    }
    if (updates.markStoppedNow) {
      payload.locationStoppedAt = serverTimestamp();
    }
    try {
      await updateDoc(doc(db, 'families', activeFamilyId, 'members', uid), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${activeFamilyId}/members/${uid}`);
    }
  };

  const updateFamilySettings = async (
    updates: Partial<Pick<Family, 'name' | 'currency' | 'enabledModules' | 'emergencyInstructions' | 'insuranceSummary' | 'documentsLocationNote'>>
  ) => {
    if (!activeFamilyId) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'families', activeFamilyId), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      if (uid && updates.name && updates.name.trim()) {
        batch.update(doc(db, 'users', uid, 'memberships', activeFamilyId), {
          familyName: updates.name.trim().slice(0, 100),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${activeFamilyId}`);
    }
  };

  const updateUserProfileData = async (updates: Partial<Pick<UserProfile, 'displayName' | 'photoURL'>>) => {
    if (!uid) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      if (activeFamilyId && currentMember) {
        batch.update(doc(db, 'families', activeFamilyId, 'members', uid), {
          ...updates,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      if (auth.currentUser && updates.displayName) {
        await updateProfile(auth.currentUser, { displayName: updates.displayName.slice(0, 80) }).catch(() => undefined);
      }
      // Best-effort sync to other family memberships
      await Promise.allSettled(
        memberships
          .filter((m) => m.familyId !== activeFamilyId)
          .map((m) =>
            updateDoc(doc(db, 'families', m.familyId, 'members', uid), {
              ...updates,
              updatedAt: serverTimestamp(),
            })
          )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const updateUserPrivateData = async (updates: Partial<Omit<UserPrivateInfo, 'uid'>>) => {
    if (!uid) return;
    const privRef = doc(db, 'users', uid, 'private', 'info');
    try {
      const privSnap = await getDoc(privRef);
      if (privSnap.exists()) {
        await updateDoc(privRef, {
          ...updates,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(privRef, {
          uid,
          email: (authUser?.email || 'sin-correo@local').slice(0, 160),
          ...updates,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/private/info`);
    }
  };

  const switchFamily = async (familyId: string) => {
    setActiveFamilyId(familyId);
    if (uid) {
      try {
        await updateDoc(doc(db, 'users', uid), {
          defaultFamilyId: familyId,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    }
  };

  const deleteFamily = async (familyId: string) => {
    if (!uid) throw new Error('Sin sesión activa.');
    const famRef = doc(db, 'families', familyId);
    let famSnap;
    try {
      famSnap = await getDoc(famRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `families/${familyId}`);
    }
    if (!famSnap.exists()) {
      await deleteDoc(doc(db, 'users', uid, 'memberships', familyId)).catch(() => undefined);
      return;
    }
    const famData = famSnap.data() as Family;
    if (famData.ownerUid !== uid) {
      throw new Error('Solo el Administrador principal puede eliminar este espacio familiar.');
    }

    const attachmentIds = new Set<string>();
    const docRefsToDelete: DocumentReference<unknown, DocumentData>[] = [];

    const collectFromSnap = (snap: { docs: Array<{ data: () => unknown; ref: DocumentReference<unknown, DocumentData> }> }) => {
      snap.docs.forEach((d) => {
        const data = d.data() as Record<string, unknown>;
        for (const key of ['attachmentId', 'receiptAttachmentId', 'photoAttachmentId', 'manualAttachmentId', 'certificateAttachmentId', 'problemPhotoId', 'invoiceAttachmentId']) {
          const val = data[key];
          if (typeof val === 'string' && val.length > 0) {
            attachmentIds.add(val);
          }
        }
        if (Array.isArray(data.documentAttachmentIds)) {
          for (const extraId of data.documentAttachmentIds) {
            if (typeof extraId === 'string' && extraId.length > 0) {
              attachmentIds.add(extraId);
            }
          }
        }
        docRefsToDelete.push(d.ref);
      });
    };

    const standardSubs = [
      'finances',
      'accounts',
      'shoppingItems',
      'inventory',
      'tasks',
      'assets',
      'repairs',
      'vehicles',
      'vehicleLogs',
      'events',
      'meals',
      'pets',
      'petLogs',
      'documents',
      'bills',
      'utilityReadings',
      'projects',
      'education',
      'trips',
      'contacts',
      'loans',
      'timeline',
      'categories',
      'familyNotes',
      'familyPolls',
      'familyRewards',
      'gardenPlants',
      'gardenDesigns',
      'gardenDiagnostics',
      'gardenCrops',
      'gardenMaterials',
      'sharedExpenses',
      'familyRoutines',
      'growthRecords',
      'familyLibrary',
      'homeGuides',
      'familyTurns',
      'iptvLists',
      'iptvChannels',
      'priceRecords',
      'dealCoupons',
      'familyProcedures',
      'familyMemories',
      'locations',
      'safeZones',
      'familyBudgets',
      'familySubscriptions',
      'familyShifts',
      'familyPacklists',
      'familyAllowances',
      'familyMeetings',
      'familyDreams',
      'homeMaintPlans',
      'homeMaintExpenses',
      'homeHistoryLogs',
    ];

    for (const sub of standardSubs) {
      try {
        const snap = await getDocs(
          query(collection(db, 'families', familyId, sub), where('familyId', '==', familyId), limit(500))
        );
        collectFromSnap(snap);
      } catch (err) {
        console.warn(`Limpieza omitida en ${sub}:`, err);
      }
    }

    // Filtered subcollections matching list rules
    const filteredQueries = [
      query(collection(db, 'families', familyId, 'shoppingLists'), where('familyId', '==', familyId), where('scope', '==', 'shared'), limit(200)),
      query(collection(db, 'families', familyId, 'shoppingLists'), where('familyId', '==', familyId), where('createdByUid', '==', uid), limit(200)),
      query(collection(db, 'families', familyId, 'healthRecords'), where('familyId', '==', familyId), where('privacyLevel', '==', 'family'), limit(300)),
      query(collection(db, 'families', familyId, 'healthRecords'), where('familyId', '==', familyId), where('ownerUid', '==', uid), limit(300)),
      query(collection(db, 'families', familyId, 'notifications'), where('familyId', '==', familyId), where('targetUid', '==', 'all'), limit(300)),
      query(collection(db, 'families', familyId, 'notifications'), where('familyId', '==', familyId), where('targetUid', '==', uid), limit(300)),
      query(collection(db, 'families', familyId, 'chatMessages'), where('familyId', '==', familyId), where('channelId', '==', 'family'), limit(300)),
      query(collection(db, 'families', familyId, 'chatMessages'), where('familyId', '==', familyId), where('participants', 'array-contains', uid), limit(300)),
    ];

    const seenPaths = new Set<string>();
    docRefsToDelete.forEach((r) => seenPaths.add(r.path));

    for (const fq of filteredQueries) {
      try {
        const snap = await getDocs(fq);
        snap.docs.forEach((d) => {
          if (!seenPaths.has(d.ref.path)) {
            seenPaths.add(d.ref.path);
            const data = d.data() as Record<string, unknown>;
            for (const key of ['attachmentId', 'receiptAttachmentId', 'photoAttachmentId']) {
              const val = data[key];
              if (typeof val === 'string' && val.length > 0) attachmentIds.add(val);
            }
            docRefsToDelete.push(d.ref);
          }
        });
      } catch (err) {
        console.warn('Limpieza filtrada omitida:', err);
      }
    }

    // Invites for this family
    try {
      const invSnap = await getDocs(
        query(collection(db, 'invites'), where('familyId', '==', familyId), limit(100))
      );
      invSnap.docs.forEach((d) => docRefsToDelete.push(d.ref));
    } catch (err) {
      console.warn('Limpieza de invitaciones omitida:', err);
    }

    // Other members (owner member must remain until family doc is deleted)
    try {
      const memSnap = await getDocs(
        query(collection(db, 'families', familyId, 'members'), where('familyId', '==', familyId), limit(100))
      );
      memSnap.docs.forEach((d) => {
        if (d.id !== uid) {
          docRefsToDelete.push(d.ref);
        }
      });
    } catch (err) {
      console.warn('Limpieza de miembros omitida:', err);
    }

    // Delete collected attachments individually (list is disabled on attachments)
    await Promise.allSettled(
      Array.from(attachmentIds).map((attId) =>
        deleteDoc(doc(db, 'families', familyId, 'attachments', attId))
      )
    );

    // Commit subcollection deletions in batches of 400
    try {
      for (let i = 0; i < docRefsToDelete.length; i += 400) {
        const chunk = docRefsToDelete.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((ref) => batch.delete(ref));
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `families/${familyId}`);
    }

    try {
      // Delete family document while owner member still exists
      await deleteDoc(famRef);
      // Now owner member can self-delete because parent family no longer exists
      await deleteDoc(doc(db, 'families', familyId, 'members', uid));
      // Remove user's membership index and update defaultFamilyId
      await deleteDoc(doc(db, 'users', uid, 'memberships', familyId));

      const remaining = memberships.filter((m) => m.familyId !== familyId);
      const nextFamId = remaining[0]?.familyId || '';
      setActiveFamilyId(nextFamId || null);
      await updateDoc(doc(db, 'users', uid), {
        defaultFamilyId: nextFamId,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `families/${familyId}`);
    }
  };

  return (
    <AppContext.Provider
      value={{
        authUser,
        authReady,
        isEmailVerified,
        userProfile,
        privateInfo,
        memberships,
        activeFamilyId,
        activeFamily,
        currentMember,
        members,
        theme,
        accentColor,
        setTheme,
        setAccentColor,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        resetPassword,
        resendVerification,
        reloadAuthUser,
        logout,
        createFamily,
        lookupInvite,
        joinFamilyWithInvite,
        createInvite,
        revokeInvite,
        deleteInvite,
        removeMember,
        updateMemberPermissions,
        updateSelfLocationPrivacy,
        updateFamilySettings,
        updateUserProfileData,
        updateUserPrivateData,
        switchFamily,
        deleteFamily,
        canRead,
        canWrite,
        isAdmin,
        isPrimaryAdmin,
        isModuleEnabled,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
