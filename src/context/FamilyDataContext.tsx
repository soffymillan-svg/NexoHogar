import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  FieldValue,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, makeSafeId, OperationType } from '../firebase';
import { mapModuleLabelToKey, sendFamilyPushNotification } from '../utils/pushNotifications';
import { useApp } from './AppContext';
import {
  todayISO,
  type AssistantChatSession,
  type AssistantChatTurn,
  type BarcodeProduct,
  type CalendarEvent,
  type ChildGrowthRecord,
  type CustomCategory,
  type CycleLog,
  type CycleSettings,
  type EducationItem,
  type FamilyChatMessage,
  type FamilyDocument,
  type FamilyIptvChannel,
  type FamilyIptvList,
  type FamilyLibraryItem,
  type FamilyLocation,
  type FamilyNote,
  type FamilyNotification,
  type FamilyPoll,
  type FamilyRewardItem,
  type FamilyRoutine,
  type FamilySafeZone,
  type FamilyTurnItem,
  type FinanceAccountItem,
  type FinanceTransaction,
  type GardenCrop,
  type GardenDesign,
  type GardenDiagnostic,
  type GardenMaterial,
  type GardenPlant,
  type HealthRecord,
  type HomeAsset,
  type HomeGuideItem,
  type HomeProject,
  type HouseholdTask,
  type InventoryItem,
  type MealEntry,
  type ModuleKey,
  type PetLog,
  type PetProfile,
  type ProviderContact,
  type RepairRecord,
  type ServiceBill,
  type SharedExpense,
  type ShoppingItem,
  type ShoppingList,
  type TimelineEntry,
  type ToolLoan,
  type TripOrCelebration,
  type UtilityReading,
  type DealCoupon,
  type FamilyAllowance,
  type FamilyBudget,
  type FamilyDream,
  type FamilyMeeting,
  type FamilyMemory,
  type FamilyPacklist,
  type FamilyProcedure,
  type FamilyShift,
  type FamilySubscription,
  type PriceRecord,
  type Vehicle,
  type VehicleLog,
  type HomeMaintenancePlan,
  type HomeMaintenanceExpense,
  type HomeHistoryLog,
} from '../types';

interface FamilyDataContextValue {
  transactions: FinanceTransaction[];
  financeAccounts: FinanceAccountItem[];
  shoppingLists: ShoppingList[];
  shoppingItems: ShoppingItem[];
  barcodeProducts: BarcodeProduct[];
  inventory: InventoryItem[];
  tasks: HouseholdTask[];
  assets: HomeAsset[];
  repairs: RepairRecord[];
  vehicles: Vehicle[];
  vehicleLogs: VehicleLog[];
  events: CalendarEvent[];
  meals: MealEntry[];
  healthRecords: HealthRecord[];
  cycleLogs: CycleLog[];
  cycleSettings: CycleSettings | null;
  pets: PetProfile[];
  petLogs: PetLog[];
  documents: FamilyDocument[];
  bills: ServiceBill[];
  utilityReadings: UtilityReading[];
  projects: HomeProject[];
  educationItems: EducationItem[];
  trips: TripOrCelebration[];
  contacts: ProviderContact[];
  loans: ToolLoan[];
  timeline: TimelineEntry[];
  notifications: FamilyNotification[];
  customCategories: CustomCategory[];
  assistantChats: AssistantChatSession[];
  familyNotes: FamilyNote[];
  familyPolls: FamilyPoll[];
  familyRewards: FamilyRewardItem[];
  chatMessages: FamilyChatMessage[];
  gardenPlants: GardenPlant[];
  gardenDesigns: GardenDesign[];
  gardenDiagnostics: GardenDiagnostic[];
  gardenCrops: GardenCrop[];
  gardenMaterials: GardenMaterial[];
  sharedExpenses: SharedExpense[];
  familyRoutines: FamilyRoutine[];
  growthRecords: ChildGrowthRecord[];
  familyLibrary: FamilyLibraryItem[];
  homeGuides: HomeGuideItem[];
  familyTurns: FamilyTurnItem[];
  iptvLists: FamilyIptvList[];
  iptvChannels: FamilyIptvChannel[];
  priceRecords: PriceRecord[];
  dealCoupons: DealCoupon[];
  familyProcedures: FamilyProcedure[];
  familyMemories: FamilyMemory[];
  familyLocations: FamilyLocation[];
  safeZones: FamilySafeZone[];
  familyBudgets: FamilyBudget[];
  familySubscriptions: FamilySubscription[];
  familyShifts: FamilyShift[];
  familyPacklists: FamilyPacklist[];
  familyAllowances: FamilyAllowance[];
  familyMeetings: FamilyMeeting[];
  familyDreams: FamilyDream[];
  homeMaintPlans: HomeMaintenancePlan[];
  homeMaintExpenses: HomeMaintenanceExpense[];
  homeHistoryLogs: HomeHistoryLog[];
  publishLiveLocation: (coords: {
    lat: number;
    lng: number;
    accuracy: number;
    heading?: number;
    speed?: number;
    platform: 'android' | 'ios' | 'web';
  }) => Promise<void>;
  stopLiveLocationSharing: () => Promise<void>;
  sendChatMessage: (params: {
    channelId: string;
    participants: string[];
    messageType: 'text' | 'image' | 'file' | 'audio';
    text: string;
    attachmentId?: string;
    attachmentName?: string;
    attachmentMimeType?: string;
    audioDurationSec?: number;
    replyTo?: { id: string; senderName: string; snippet: string };
    pushTargetUid?: string;
  }) => Promise<string>;
  toggleChatReaction: (msgId: string, emoji: string) => Promise<void>;
  editChatMessage: (msgId: string, newText: string) => Promise<void>;
  deleteChatMessage: (msgId: string, permanent?: boolean) => Promise<void>;
  togglePinChatMessage: (msgId: string) => Promise<void>;
  markChannelMessagesRead: (channelId: string) => Promise<void>;
  createFamilyDoc: (subcollection: string, data: Record<string, unknown>, idPrefix?: string, timelineMeta?: { title: string; module: string; amount?: number; isMilestone?: boolean }) => Promise<string>;
  updateFamilyDoc: (subcollection: string, docId: string, updates: Record<string, unknown>) => Promise<void>;
  upsertFamilyDoc: (subcollection: string, docId: string, createDefaults: Record<string, unknown>, updates: Record<string, unknown>) => Promise<void>;
  deleteFamilyDoc: (subcollection: string, docId: string) => Promise<void>;
  batchImportIptvChannels: (listId: string, channels: Omit<FamilyIptvChannel, 'id' | 'familyId' | 'listId' | 'createdByUid'>[]) => Promise<number>;
  deleteIptvListChannels: (listId: string) => Promise<void>;
  deleteIptvChannelsBatch: (channelIds: string[]) => Promise<number>;
  deleteAllIptvData: () => Promise<{ listsDeleted: number; channelsDeleted: number }>;
  uploadCloudAttachment: (fileName: string, mimeType: string, dataUrl: string) => Promise<string>;
  getCloudAttachmentUrl: (attachmentId: string) => Promise<string | null>;
  deleteCloudAttachment: (attachmentId: string) => Promise<void>;
  createCycleLog: (data: Omit<CycleLog, 'id' | 'uid'>) => Promise<void>;
  updateCycleLog: (logId: string, updates: Record<string, unknown>) => Promise<void>;
  deleteCycleLog: (logId: string) => Promise<void>;
  saveCycleSettings: (averageCycleDays: number, averagePeriodDays: number) => Promise<void>;
  saveAssistantChat: (chat: { id: string; familyId: string; title: string; updatedAtMs: number; turns: AssistantChatTurn[] }) => Promise<void>;
  deleteAssistantChat: (chatId: string) => Promise<void>;
  createTimelineEntry: (data: {
    title: string;
    module: string;
    date: string;
    amount?: number;
    description?: string;
    isMilestone: boolean;
    photoAttachmentId?: string;
  }) => Promise<string>;
}

function stripUndefinedDeep<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.filter((v) => v !== undefined).map((v) => stripUndefinedDeep(v)) as unknown as T;
  }
  if (val && typeof val === 'object') {
    const proto = Object.getPrototypeOf(val);
    if (proto !== Object.prototype && proto !== null) {
      return val;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return val;
}

function mergeById<T extends { id: string }>(primary: T[], secondary: T[]): T[] {
  const map = new Map<string, T>();
  primary.forEach((item) => map.set(item.id, item));
  secondary.forEach((item) => map.set(item.id, item));
  return Array.from(map.values());
}

const ATTACHMENT_KEYS = [
  'attachmentId',
  'receiptAttachmentId',
  'photoAttachmentId',
  'manualAttachmentId',
  'certificateAttachmentId',
  'problemPhotoId',
  'invoiceAttachmentId',
] as const;

const FamilyDataContext = createContext<FamilyDataContextValue | null>(null);

export const FamilyDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authUser, authReady, isEmailVerified, activeFamilyId, currentMember, canRead, isModuleEnabled, isAdmin } = useApp();

  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [financeAccounts, setFinanceAccounts] = useState<FinanceAccountItem[]>([]);
  const [sharedShoppingLists, setSharedShoppingLists] = useState<ShoppingList[]>([]);
  const [ownShoppingLists, setOwnShoppingLists] = useState<ShoppingList[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [barcodeProducts, setBarcodeProducts] = useState<BarcodeProduct[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [tasks, setTasks] = useState<HouseholdTask[]>([]);
  const [assets, setAssets] = useState<HomeAsset[]>([]);
  const [repairs, setRepairs] = useState<RepairRecord[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicleLogs, setVehicleLogs] = useState<VehicleLog[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [meals, setMeals] = useState<MealEntry[]>([]);
  const [sharedHealthRecords, setSharedHealthRecords] = useState<HealthRecord[]>([]);
  const [ownHealthRecords, setOwnHealthRecords] = useState<HealthRecord[]>([]);
  const [cycleLogs, setCycleLogs] = useState<CycleLog[]>([]);
  const [cycleSettings, setCycleSettings] = useState<CycleSettings | null>(null);
  const [pets, setPets] = useState<PetProfile[]>([]);
  const [petLogs, setPetLogs] = useState<PetLog[]>([]);
  const [publicDocuments, setPublicDocuments] = useState<FamilyDocument[]>([]);
  const [extraDocuments, setExtraDocuments] = useState<FamilyDocument[]>([]);
  const [bills, setBills] = useState<ServiceBill[]>([]);
  const [utilityReadings, setUtilityReadings] = useState<UtilityReading[]>([]);
  const [projects, setProjects] = useState<HomeProject[]>([]);
  const [educationItems, setEducationItems] = useState<EducationItem[]>([]);
  const [trips, setTrips] = useState<TripOrCelebration[]>([]);
  const [contacts, setContacts] = useState<ProviderContact[]>([]);
  const [loans, setLoans] = useState<ToolLoan[]>([]);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [allNotifications, setAllNotifications] = useState<FamilyNotification[]>([]);
  const [ownNotifications, setOwnNotifications] = useState<FamilyNotification[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([]);
  const [assistantChats, setAssistantChats] = useState<AssistantChatSession[]>([]);
  const [familyNotes, setFamilyNotes] = useState<FamilyNote[]>([]);
  const [familyPolls, setFamilyPolls] = useState<FamilyPoll[]>([]);
  const [familyRewards, setFamilyRewards] = useState<FamilyRewardItem[]>([]);
  const [groupChatMessages, setGroupChatMessages] = useState<FamilyChatMessage[]>([]);
  const [dmChatMessages, setDmChatMessages] = useState<FamilyChatMessage[]>([]);
  const [gardenPlants, setGardenPlants] = useState<GardenPlant[]>([]);
  const [gardenDesigns, setGardenDesigns] = useState<GardenDesign[]>([]);
  const [gardenDiagnostics, setGardenDiagnostics] = useState<GardenDiagnostic[]>([]);
  const [gardenCrops, setGardenCrops] = useState<GardenCrop[]>([]);
  const [gardenMaterials, setGardenMaterials] = useState<GardenMaterial[]>([]);
  const [sharedExpenses, setSharedExpenses] = useState<SharedExpense[]>([]);
  const [familyRoutines, setFamilyRoutines] = useState<FamilyRoutine[]>([]);
  const [growthRecords, setGrowthRecords] = useState<ChildGrowthRecord[]>([]);
  const [familyLibrary, setFamilyLibrary] = useState<FamilyLibraryItem[]>([]);
  const [homeGuides, setHomeGuides] = useState<HomeGuideItem[]>([]);
  const [familyTurns, setFamilyTurns] = useState<FamilyTurnItem[]>([]);
  const [iptvLists, setIptvLists] = useState<FamilyIptvList[]>([]);
  const [iptvChannels, setIptvChannels] = useState<FamilyIptvChannel[]>([]);
  const [priceRecords, setPriceRecords] = useState<PriceRecord[]>([]);
  const [dealCoupons, setDealCoupons] = useState<DealCoupon[]>([]);
  const [familyProcedures, setFamilyProcedures] = useState<FamilyProcedure[]>([]);
  const [familyMemories, setFamilyMemories] = useState<FamilyMemory[]>([]);
  const [familyLocations, setFamilyLocations] = useState<FamilyLocation[]>([]);
  const [safeZones, setSafeZones] = useState<FamilySafeZone[]>([]);
  const [familyBudgets, setFamilyBudgets] = useState<FamilyBudget[]>([]);
  const [familySubscriptions, setFamilySubscriptions] = useState<FamilySubscription[]>([]);
  const [familyShifts, setFamilyShifts] = useState<FamilyShift[]>([]);
  const [familyPacklists, setFamilyPacklists] = useState<FamilyPacklist[]>([]);
  const [familyAllowances, setFamilyAllowances] = useState<FamilyAllowance[]>([]);
  const [familyMeetings, setFamilyMeetings] = useState<FamilyMeeting[]>([]);
  const [familyDreams, setFamilyDreams] = useState<FamilyDream[]>([]);
  const [homeMaintPlans, setHomeMaintPlans] = useState<HomeMaintenancePlan[]>([]);
  const [homeMaintExpenses, setHomeMaintExpenses] = useState<HomeMaintenanceExpense[]>([]);
  const [homeHistoryLogs, setHomeHistoryLogs] = useState<HomeHistoryLog[]>([]);

  const shoppingLists = useMemo(
    () => mergeById(sharedShoppingLists, ownShoppingLists),
    [sharedShoppingLists, ownShoppingLists]
  );
  const healthRecords = useMemo(
    () => mergeById(sharedHealthRecords, ownHealthRecords),
    [sharedHealthRecords, ownHealthRecords]
  );
  const documents = useMemo(
    () => mergeById(publicDocuments, extraDocuments),
    [publicDocuments, extraDocuments]
  );
  const notifications = useMemo(
    () => mergeById(allNotifications, ownNotifications),
    [allNotifications, ownNotifications]
  );
  const chatMessages = useMemo(() => {
    const merged = mergeById(groupChatMessages, dmChatMessages);
    merged.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
    return merged;
  }, [groupChatMessages, dmChatMessages]);

  const uid = authUser?.uid ?? null;
  const emailVerified = isEmailVerified;
  const isMemberReady = Boolean(authReady && uid && emailVerified && activeFamilyId && currentMember);

  // Private Cycle & Cloud Assistant Chat Subscriptions (strictly owner-only)
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setCycleLogs([]);
      setCycleSettings(null);
      setAssistantChats([]);
      return;
    }
    const qLogs = query(
      collection(db, 'users', uid, 'cycleLogs'),
      where('uid', '==', uid),
      limit(100)
    );
    const unsubLogs = onSnapshot(
      qLogs,
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as CycleLog), id: d.id }));
        rows.sort((a, b) => b.startDate.localeCompare(a.startDate));
        setCycleLogs(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/cycleLogs`)
    );

    const unsubSet = onSnapshot(
      doc(db, 'users', uid, 'cycleSettings', 'default'),
      (snap) => {
        if (snap.exists()) {
          setCycleSettings(snap.data() as CycleSettings);
        } else {
          setCycleSettings({ uid, averageCycleDays: 28, averagePeriodDays: 5 });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/cycleSettings/default`)
    );

    const qChats = query(
      collection(db, 'users', uid, 'assistantChats'),
      where('uid', '==', uid),
      limit(40)
    );
    const unsubChats = onSnapshot(
      qChats,
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as AssistantChatSession), id: d.id }));
        rows.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
        setAssistantChats(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/assistantChats`)
    );

    return () => {
      unsubLogs();
      unsubSet();
      unsubChats();
    };
  }, [authReady, uid, emailVerified]);

  // Helper to subscribe to a family subcollection safely
  function useFamilySub<T extends { id: string }>(
    sub: string,
    allowed: boolean,
    setter: React.Dispatch<React.SetStateAction<T[]>>,
    extraFilter?: ReturnType<typeof where>,
    maxDocs = 250
  ) {
    useEffect(() => {
      if (!isMemberReady || !activeFamilyId || !allowed) {
        setter([]);
        return;
      }
      const basePath = `families/${activeFamilyId}/${sub}`;
      const constraints = [where('familyId', '==', activeFamilyId), limit(maxDocs)];
      if (extraFilter) constraints.unshift(extraFilter);
      const q = query(collection(db, 'families', activeFamilyId, sub), ...constraints);
      const unsub = onSnapshot(
        q,
        (snap) => {
          setter(snap.docs.map((d) => ({ ...(d.data() as T), id: d.id })));
        },
        (err) => {
          console.warn(`Lectura omitida en ${basePath}:`, err.message);
          setter([]);
        }
      );
      return unsub;
    }, [isMemberReady, activeFamilyId, allowed]);
  }

  const allow = (mod: ModuleKey) => isMemberReady && isModuleEnabled(mod) && canRead(mod);

  useFamilySub<FinanceTransaction>('finances', allow('finances'), setTransactions);
  useFamilySub<FinanceAccountItem>('accounts', allow('finances') || allow('savings'), setFinanceAccounts);
  useFamilySub<ShoppingList>('shoppingLists', allow('shopping'), setSharedShoppingLists, where('scope', '==', 'shared'));
  useFamilySub<ShoppingItem>('shoppingItems', allow('shopping'), setShoppingItems);
  useFamilySub<BarcodeProduct>('barcodeProducts', allow('shopping'), setBarcodeProducts);
  useFamilySub<InventoryItem>('inventory', allow('inventory'), setInventory);
  useFamilySub<HouseholdTask>('tasks', allow('chores') || allow('garden'), setTasks);
  useFamilySub<HomeAsset>('assets', allow('maintenance') || allow('warranties'), setAssets);
  useFamilySub<RepairRecord>('repairs', allow('maintenance'), setRepairs);
  useFamilySub<Vehicle>('vehicles', allow('vehicles'), setVehicles);
  useFamilySub<VehicleLog>('vehicleLogs', allow('vehicles'), setVehicleLogs);
  useFamilySub<CalendarEvent>('events', allow('calendar'), setEvents);
  useFamilySub<MealEntry>('meals', allow('meals'), setMeals);
  useFamilySub<HealthRecord>('healthRecords', allow('health'), setSharedHealthRecords, where('privacyLevel', '==', 'family'));
  useFamilySub<PetProfile>('pets', allow('pets'), setPets);
  useFamilySub<PetLog>('petLogs', allow('pets'), setPetLogs);
  useFamilySub<FamilyDocument>('documents', allow('documents'), setPublicDocuments, where('isRestrictedToAdmins', '==', false));
  useFamilySub<ServiceBill>('bills', allow('bills'), setBills);
  useFamilySub<UtilityReading>('utilityReadings', allow('utilities'), setUtilityReadings);
  useFamilySub<HomeProject>('projects', allow('projects'), setProjects);
  useFamilySub<EducationItem>('education', allow('education'), setEducationItems);
  useFamilySub<TripOrCelebration>('trips', allow('travel'), setTrips);
  useFamilySub<ProviderContact>('contacts', allow('contacts') || allow('emergency') || allow('maintenance'), setContacts);
  useFamilySub<ToolLoan>('loans', allow('loans'), setLoans);
  useFamilySub<TimelineEntry>('timeline', isMemberReady, setTimeline);
  useFamilySub<FamilyNotification>('notifications', isMemberReady, setAllNotifications, where('targetUid', '==', 'all'));
  useFamilySub<CustomCategory>('categories', isMemberReady, setCustomCategories);
  useFamilySub<FamilyNote>('familyNotes', allow('board'), setFamilyNotes);
  useFamilySub<FamilyPoll>('familyPolls', allow('board'), setFamilyPolls);
  useFamilySub<FamilyRewardItem>('familyRewards', allow('rewards'), setFamilyRewards);
  useFamilySub<FamilyChatMessage>('chatMessages', allow('chat'), setGroupChatMessages, where('channelId', '==', 'family'));
  useFamilySub<GardenPlant>('gardenPlants', allow('garden'), setGardenPlants);
  useFamilySub<GardenDesign>('gardenDesigns', allow('garden'), setGardenDesigns);
  useFamilySub<GardenDiagnostic>('gardenDiagnostics', allow('garden'), setGardenDiagnostics);
  useFamilySub<GardenCrop>('gardenCrops', allow('garden'), setGardenCrops);
  useFamilySub<GardenMaterial>('gardenMaterials', allow('garden'), setGardenMaterials);
  useFamilySub<SharedExpense>('sharedExpenses', allow('expenses_split'), setSharedExpenses);
  useFamilySub<FamilyRoutine>('familyRoutines', allow('routines'), setFamilyRoutines);
  useFamilySub<ChildGrowthRecord>('growthRecords', allow('child_growth'), setGrowthRecords);
  useFamilySub<FamilyLibraryItem>('familyLibrary', allow('family_library'), setFamilyLibrary);
  useFamilySub<HomeGuideItem>('homeGuides', allow('guest_guide'), setHomeGuides);
  useFamilySub<FamilyTurnItem>('familyTurns', allow('family_turns'), setFamilyTurns);
  useFamilySub<FamilyIptvList>('iptvLists', allow('family_library'), setIptvLists);
  useFamilySub<FamilyIptvChannel>('iptvChannels', allow('family_library'), setIptvChannels, undefined, 600);
  useFamilySub<PriceRecord>('priceRecords', allow('price_compare'), setPriceRecords);
  useFamilySub<DealCoupon>('dealCoupons', allow('price_compare'), setDealCoupons);
  useFamilySub<FamilyProcedure>('familyProcedures', allow('procedures'), setFamilyProcedures);
  useFamilySub<FamilyMemory>('familyMemories', allow('family_memories'), setFamilyMemories);
  useFamilySub<FamilyLocation>('locations', isMemberReady, setFamilyLocations, undefined, 30);
  useFamilySub<FamilySafeZone>('safeZones', isMemberReady, setSafeZones, undefined, 50);
  useFamilySub<FamilyBudget>('familyBudgets', allow('family_budgets'), setFamilyBudgets);
  useFamilySub<FamilySubscription>('familySubscriptions', allow('family_subscriptions'), setFamilySubscriptions);
  useFamilySub<FamilyShift>('familyShifts', allow('family_shifts'), setFamilyShifts);
  useFamilySub<FamilyPacklist>('familyPacklists', allow('family_packlists'), setFamilyPacklists);
  useFamilySub<FamilyAllowance>('familyAllowances', allow('family_allowances'), setFamilyAllowances);
  useFamilySub<FamilyMeeting>('familyMeetings', allow('family_meetings'), setFamilyMeetings);
  useFamilySub<FamilyDream>('familyDreams', allow('family_dreams'), setFamilyDreams);
  useFamilySub<HomeMaintenancePlan>('homeMaintPlans', allow('maintenance'), setHomeMaintPlans);
  useFamilySub<HomeMaintenanceExpense>('homeMaintExpenses', allow('maintenance'), setHomeMaintExpenses);
  useFamilySub<HomeHistoryLog>('homeHistoryLogs', allow('maintenance'), setHomeHistoryLogs);

  // Secondary real-time listeners for private/owner-scoped & admin-scoped documents
  useEffect(() => {
    const canViewHealth = allow('health');
    if (!isMemberReady || !activeFamilyId || !uid || !canViewHealth) {
      setOwnHealthRecords([]);
      return;
    }
    const q = query(
      collection(db, 'families', activeFamilyId, 'healthRecords'),
      where('familyId', '==', activeFamilyId),
      where('ownerUid', '==', uid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setOwnHealthRecords(snap.docs.map((d) => ({ ...(d.data() as HealthRecord), id: d.id })));
      },
      (err) => {
        console.warn('Health private listener:', err.message);
        setOwnHealthRecords([]);
      }
    );
    return unsub;
  }, [isMemberReady, activeFamilyId, uid, currentMember, isModuleEnabled('health')]);

  useEffect(() => {
    const canViewShopping = allow('shopping');
    if (!isMemberReady || !activeFamilyId || !uid || !canViewShopping) {
      setOwnShoppingLists([]);
      return;
    }
    const q = query(
      collection(db, 'families', activeFamilyId, 'shoppingLists'),
      where('familyId', '==', activeFamilyId),
      where('createdByUid', '==', uid),
      limit(80)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setOwnShoppingLists(snap.docs.map((d) => ({ ...(d.data() as ShoppingList), id: d.id })));
      },
      (err) => {
        console.warn('Shopping personal listener:', err.message);
        setOwnShoppingLists([]);
      }
    );
    return unsub;
  }, [isMemberReady, activeFamilyId, uid, currentMember, isModuleEnabled('shopping')]);

  useEffect(() => {
    const canViewDocs = allow('documents');
    if (!isMemberReady || !activeFamilyId || !uid || !canViewDocs) {
      setExtraDocuments([]);
      return;
    }
    const constraints = isAdmin
      ? [where('familyId', '==', activeFamilyId), limit(250)]
      : [where('familyId', '==', activeFamilyId), where('createdByUid', '==', uid), limit(120)];
    const q = query(collection(db, 'families', activeFamilyId, 'documents'), ...constraints);
    const unsub = onSnapshot(
      q,
      (snap) => {
        setExtraDocuments(snap.docs.map((d) => ({ ...(d.data() as FamilyDocument), id: d.id })));
      },
      (err) => {
        console.warn('Documents extra listener:', err.message);
        setExtraDocuments([]);
      }
    );
    return unsub;
  }, [isMemberReady, activeFamilyId, uid, isAdmin, currentMember, isModuleEnabled('documents')]);

  useEffect(() => {
    if (!isMemberReady || !activeFamilyId || !uid) {
      setOwnNotifications([]);
      return;
    }
    const q = query(
      collection(db, 'families', activeFamilyId, 'notifications'),
      where('familyId', '==', activeFamilyId),
      where('targetUid', '==', uid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setOwnNotifications(snap.docs.map((d) => ({ ...(d.data() as FamilyNotification), id: d.id })));
      },
      (err) => {
        console.warn('Personal notifications listener:', err.message);
        setOwnNotifications([]);
      }
    );
    return unsub;
  }, [isMemberReady, activeFamilyId, uid, currentMember]);

  useEffect(() => {
    const canViewChat = allow('chat');
    if (!isMemberReady || !activeFamilyId || !uid || !canViewChat) {
      setDmChatMessages([]);
      return;
    }
    const q = query(
      collection(db, 'families', activeFamilyId, 'chatMessages'),
      where('familyId', '==', activeFamilyId),
      where('participants', 'array-contains', uid),
      limit(250)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setDmChatMessages(snap.docs.map((d) => ({ ...(d.data() as FamilyChatMessage), id: d.id })));
      },
      (err) => {
        console.warn('DM chat listener:', err.message);
        setDmChatMessages([]);
      }
    );
    return unsub;
  }, [isMemberReady, activeFamilyId, uid, currentMember]);

  const createFamilyDoc = async (
    subcollection: string,
    data: Record<string, unknown>,
    idPrefix = 'rec',
    timelineMeta?: { title: string; module: string; amount?: number; isMilestone?: boolean }
  ): Promise<string> => {
    if (!activeFamilyId || !uid) throw new Error('No hay sesión o familia activa.');
    const docId = makeSafeId(idPrefix);
    const path = `families/${activeFamilyId}/${subcollection}/${docId}`;
    const cleanData = stripUndefinedDeep(data);
    try {
      await setDoc(doc(db, 'families', activeFamilyId, subcollection, docId), {
        ...cleanData,
        familyId: activeFamilyId,
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (timelineMeta) {
        const tlId = makeSafeId('tl');
        await setDoc(doc(db, 'families', activeFamilyId, 'timeline', tlId), {
          familyId: activeFamilyId,
          title: timelineMeta.title.slice(0, 140),
          module: timelineMeta.module.slice(0, 60),
          date: todayISO(),
          ...(typeof timelineMeta.amount === 'number' ? { amount: timelineMeta.amount } : {}),
          actorName: (currentMember?.displayName || 'Integrante').slice(0, 80),
          isMilestone: Boolean(timelineMeta.isMilestone),
          createdByUid: uid,
          createdAt: serverTimestamp(),
        });
      }

      if (subcollection === 'notifications') {
        const pushTitle = typeof cleanData.title === 'string' ? cleanData.title : 'NexoHogar';
        const pushMessage = typeof cleanData.message === 'string' ? cleanData.message : '';
        const pushTargetUid = typeof cleanData.targetUid === 'string' ? cleanData.targetUid : 'all';
        const pushModuleLabel = typeof cleanData.module === 'string' ? cleanData.module : undefined;
        const mappedMod = mapModuleLabelToKey(pushModuleLabel);
        if (pushTitle && pushMessage) {
          void sendFamilyPushNotification({
            familyId: activeFamilyId,
            title: pushTitle,
            message: pushMessage,
            targetUid: pushTargetUid,
            moduleKey: mappedMod,
            url: `/?module=${encodeURIComponent(mappedMod)}`,
            excludeSelfUid: false,
          });
        }
      }

      return docId;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const updateFamilyDoc = async (
    subcollection: string,
    docId: string,
    updates: Record<string, unknown>
  ) => {
    if (!activeFamilyId) throw new Error('No hay familia activa.');
    const path = `families/${activeFamilyId}/${subcollection}/${docId}`;
    const cleanUpdates = stripUndefinedDeep(updates);
    try {
      await updateDoc(doc(db, 'families', activeFamilyId, subcollection, docId), {
        ...cleanUpdates,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const upsertFamilyDoc = async (
    subcollection: string,
    docId: string,
    createDefaults: Record<string, unknown>,
    updates: Record<string, unknown>
  ) => {
    if (!activeFamilyId || !uid) throw new Error('No hay sesión o familia activa.');
    const ref = doc(db, 'families', activeFamilyId, subcollection, docId);
    const path = `families/${activeFamilyId}/${subcollection}/${docId}`;
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const cleanUpdates = stripUndefinedDeep(updates);
        await updateDoc(ref, {
          ...cleanUpdates,
          updatedAt: serverTimestamp(),
        });
      } else {
        const plainUpdates: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(stripUndefinedDeep(updates))) {
          if (!(v instanceof FieldValue)) {
            plainUpdates[k] = v;
          }
        }
        const cleanDefaults = stripUndefinedDeep(createDefaults);
        await setDoc(ref, {
          ...cleanDefaults,
          ...plainUpdates,
          familyId: activeFamilyId,
          createdByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const deleteCloudAttachment = async (attachmentId: string): Promise<void> => {
    if (!activeFamilyId || !attachmentId) return;
    try {
      await deleteDoc(doc(db, 'families', activeFamilyId, 'attachments', attachmentId));
    } catch {
      // Best-effort cleanup if attachment was uploaded by another member or already removed
    }
  };

  const deleteFamilyDoc = async (subcollection: string, docId: string) => {
    if (!activeFamilyId) throw new Error('No hay familia activa.');
    const targetRef = doc(db, 'families', activeFamilyId, subcollection, docId);
    const path = `families/${activeFamilyId}/${subcollection}/${docId}`;

    const attachmentIdsToDelete = new Set<string>();
    const existingSnap = await getDoc(targetRef).catch(() => null);
    if (existingSnap?.exists()) {
      const data = existingSnap.data() as Record<string, unknown>;
      for (const key of ATTACHMENT_KEYS) {
        const att = data[key];
        if (typeof att === 'string' && att.length > 0) {
          attachmentIdsToDelete.add(att);
        }
      }
      if (Array.isArray(data.documentAttachmentIds)) {
        for (const extraId of data.documentAttachmentIds) {
          if (typeof extraId === 'string' && extraId.length > 0) {
            attachmentIdsToDelete.add(extraId);
          }
        }
      }
    }

    try {
      await deleteDoc(targetRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }

    // Cascade permanent deletion to dependent child collections when removing a parent entity
    const childSubConfig: Record<string, { childSub: string; fkField: string }> = {
      shoppingLists: { childSub: 'shoppingItems', fkField: 'listId' },
      pets: { childSub: 'petLogs', fkField: 'petId' },
      vehicles: { childSub: 'vehicleLogs', fkField: 'vehicleId' },
      iptvLists: { childSub: 'iptvChannels', fkField: 'listId' },
    };
    const cascade = childSubConfig[subcollection];
    if (cascade) {
      try {
        const childSnap = await getDocs(
          query(
            collection(db, 'families', activeFamilyId, cascade.childSub),
            where('familyId', '==', activeFamilyId),
            where(cascade.fkField, '==', docId),
            limit(600)
          )
        );
        if (!childSnap.empty) {
          childSnap.docs.forEach((d) => {
            const cData = d.data() as Record<string, unknown>;
            for (const key of ATTACHMENT_KEYS) {
              const att = cData[key];
              if (typeof att === 'string' && att.length > 0) {
                attachmentIdsToDelete.add(att);
              }
            }
          });
          for (let i = 0; i < childSnap.docs.length; i += 350) {
            const batch = writeBatch(db);
            childSnap.docs.slice(i, i + 350).forEach((d) => batch.delete(d.ref));
            await batch.commit();
          }
        }
      } catch (err) {
        console.warn(`Limpieza en cascada omitida en ${cascade.childSub}:`, err);
      }
    }

    if (attachmentIdsToDelete.size > 0) {
      await Promise.allSettled(
        Array.from(attachmentIdsToDelete).map((attId) =>
          deleteDoc(doc(db, 'families', activeFamilyId, 'attachments', attId))
        )
      );
    }
  };

  const deleteIptvListChannels = async (listId: string) => {
    if (!activeFamilyId || !uid) throw new Error('No hay sesión o familia activa.');
    const path = `families/${activeFamilyId}/iptvChannels`;
    try {
      while (true) {
        const snap = await getDocs(
          query(
            collection(db, 'families', activeFamilyId, 'iptvChannels'),
            where('familyId', '==', activeFamilyId),
            where('listId', '==', listId),
            limit(350)
          )
        );
        if (snap.empty) break;
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        if (snap.docs.length < 350) break;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const deleteIptvChannelsBatch = async (channelIds: string[]): Promise<number> => {
    if (!activeFamilyId || !uid) throw new Error('No hay sesión o familia activa.');
    const uniqueIds = Array.from(new Set(channelIds.filter(Boolean)));
    if (uniqueIds.length === 0) return 0;
    const path = `families/${activeFamilyId}/iptvChannels`;
    try {
      for (let i = 0; i < uniqueIds.length; i += 350) {
        const chunk = uniqueIds.slice(i, i + 350);
        const batch = writeBatch(db);
        for (const chId of chunk) {
          batch.delete(doc(db, 'families', activeFamilyId, 'iptvChannels', chId));
        }
        await batch.commit();
      }
      return uniqueIds.length;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const deleteAllIptvData = async (): Promise<{ listsDeleted: number; channelsDeleted: number }> => {
    if (!activeFamilyId || !uid) throw new Error('No hay sesión o familia activa.');
    let channelsDeleted = 0;
    let listsDeleted = 0;
    const channelsPath = `families/${activeFamilyId}/iptvChannels`;
    try {
      while (true) {
        const snap = await getDocs(
          query(
            collection(db, 'families', activeFamilyId, 'iptvChannels'),
            where('familyId', '==', activeFamilyId),
            limit(350)
          )
        );
        if (snap.empty) break;
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        channelsDeleted += snap.docs.length;
        if (snap.docs.length < 350) break;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, channelsPath);
    }

    const listsPath = `families/${activeFamilyId}/iptvLists`;
    try {
      while (true) {
        const snap = await getDocs(
          query(
            collection(db, 'families', activeFamilyId, 'iptvLists'),
            where('familyId', '==', activeFamilyId),
            limit(350)
          )
        );
        if (snap.empty) break;
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        listsDeleted += snap.docs.length;
        if (snap.docs.length < 350) break;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, listsPath);
    }

    return { listsDeleted, channelsDeleted };
  };

  const batchImportIptvChannels = async (
    listId: string,
    channels: Omit<FamilyIptvChannel, 'id' | 'familyId' | 'listId' | 'createdByUid'>[]
  ): Promise<number> => {
    if (!activeFamilyId || !uid) throw new Error('No hay sesión o familia activa.');
    const capped = channels.slice(0, 500);
    const path = `families/${activeFamilyId}/iptvChannels`;
    try {
      for (let i = 0; i < capped.length; i += 250) {
        const chunk = capped.slice(i, i + 250);
        const batch = writeBatch(db);
        for (const ch of chunk) {
          const chId = makeSafeId('ch');
          const cleanCh = stripUndefinedDeep(ch);
          batch.set(doc(db, 'families', activeFamilyId, 'iptvChannels', chId), {
            ...cleanCh,
            listId,
            familyId: activeFamilyId,
            createdByUid: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      return capped.length;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const uploadCloudAttachment = async (fileName: string, mimeType: string, dataUrl: string): Promise<string> => {
    if (!activeFamilyId || !uid) throw new Error('No hay sesión activa.');
    const attId = makeSafeId('att');
    const path = `families/${activeFamilyId}/attachments/${attId}`;
    try {
      await setDoc(doc(db, 'families', activeFamilyId, 'attachments', attId), {
        familyId: activeFamilyId,
        fileName: fileName.slice(0, 160),
        mimeType: mimeType.slice(0, 80),
        dataUrl,
        createdByUid: uid,
        createdAt: serverTimestamp(),
      });
      return attId;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const getCloudAttachmentUrl = async (attachmentId: string): Promise<string | null> => {
    if (!activeFamilyId || !attachmentId) return null;
    try {
      const snap = await getDoc(doc(db, 'families', activeFamilyId, 'attachments', attachmentId));
      if (!snap.exists()) return null;
      return (snap.data() as { dataUrl?: string }).dataUrl ?? null;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `families/${activeFamilyId}/attachments/${attachmentId}`);
    }
  };

  const createCycleLog = async (data: Omit<CycleLog, 'id' | 'uid'>) => {
    if (!uid) throw new Error('Sin usuario autenticado.');
    const logId = makeSafeId('cyc');
    try {
      await setDoc(doc(db, 'users', uid, 'cycleLogs', logId), {
        ...data,
        uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/cycleLogs/${logId}`);
    }
  };

  const updateCycleLog = async (logId: string, updates: Record<string, unknown>) => {
    if (!uid) return;
    try {
      await updateDoc(doc(db, 'users', uid, 'cycleLogs', logId), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/cycleLogs/${logId}`);
    }
  };

  const deleteCycleLog = async (logId: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'users', uid, 'cycleLogs', logId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/cycleLogs/${logId}`);
    }
  };

  const saveCycleSettings = async (averageCycleDays: number, averagePeriodDays: number) => {
    if (!uid) return;
    try {
      const ref = doc(db, 'users', uid, 'cycleSettings', 'default');
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          averageCycleDays,
          averagePeriodDays,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          uid,
          averageCycleDays,
          averagePeriodDays,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/cycleSettings/default`);
    }
  };

  const saveAssistantChat = async (chat: {
    id: string;
    familyId: string;
    title: string;
    updatedAtMs: number;
    turns: AssistantChatTurn[];
  }) => {
    if (!uid || !emailVerified) return;
    const safeId = chat.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || makeSafeId('chat');
    const safeFamilyId = chat.familyId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    if (!safeFamilyId) return;
    const safeTitle = (chat.title || 'Nueva conversación').trim().slice(0, 120) || 'Nueva conversación';
    const safeTurns = chat.turns.slice(-100).map((t) =>
      stripUndefinedDeep({
        id: String(t.id || makeSafeId('trn')).slice(0, 80),
        role: t.role === 'user' ? 'user' : 'assistant',
        text: String(t.text || '').slice(0, 8000),
        ...(t.pendingAction ? { pendingAction: t.pendingAction } : {}),
        ...(t.executedLabel ? { executedLabel: String(t.executedLabel).slice(0, 240) } : {}),
        ...(t.isError ? { isError: true } : {}),
      })
    );
    const ref = doc(db, 'users', uid, 'assistantChats', safeId);
    const path = `users/${uid}/assistantChats/${safeId}`;
    try {
      const knownInState = assistantChats.some((c) => c.id === safeId);
      const exists = knownInState || (await getDoc(ref)).exists();
      if (exists) {
        await updateDoc(ref, {
          title: safeTitle,
          updatedAtMs: Math.max(0, Number(chat.updatedAtMs) || Date.now()),
          turns: safeTurns,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          uid,
          familyId: safeFamilyId,
          title: safeTitle,
          updatedAtMs: Math.max(0, Number(chat.updatedAtMs) || Date.now()),
          turns: safeTurns,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const deleteAssistantChat = async (chatId: string) => {
    if (!uid || !emailVerified) return;
    const safeId = chatId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    if (!safeId) return;
    try {
      await deleteDoc(doc(db, 'users', uid, 'assistantChats', safeId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/assistantChats/${safeId}`);
    }
  };

  const createTimelineEntry = async (data: {
    title: string;
    module: string;
    date: string;
    amount?: number;
    description?: string;
    isMilestone: boolean;
    photoAttachmentId?: string;
  }): Promise<string> => {
    if (!activeFamilyId || !uid) throw new Error('No hay sesión o familia activa.');
    const tlId = makeSafeId('tl');
    const path = `families/${activeFamilyId}/timeline/${tlId}`;
    try {
      await setDoc(doc(db, 'families', activeFamilyId, 'timeline', tlId), {
        familyId: activeFamilyId,
        title: data.title.slice(0, 140),
        module: data.module.slice(0, 60),
        date: data.date,
        ...(typeof data.amount === 'number' && data.amount >= 0 ? { amount: data.amount } : {}),
        ...(data.description ? { description: data.description.slice(0, 500) } : {}),
        ...(data.photoAttachmentId ? { photoAttachmentId: data.photoAttachmentId } : {}),
        actorName: (currentMember?.displayName || 'Integrante').slice(0, 80),
        isMilestone: data.isMilestone,
        createdByUid: uid,
        createdAt: serverTimestamp(),
      });
      return tlId;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const sendChatMessage: FamilyDataContextValue['sendChatMessage'] = async (params) => {
    if (!activeFamilyId || !uid || !currentMember) {
      throw new Error('No hay sesión o familia activa.');
    }
    const msgId = makeSafeId('msg');
    const cleanText = (params.text || '').trim().slice(0, 3000);
    if (!cleanText && !params.attachmentId) {
      throw new Error('Escribe un mensaje o adjunta un archivo.');
    }
    const senderName = (currentMember.displayName || 'Integrante').slice(0, 80);
    const senderPhotoUrl =
      typeof currentMember.photoURL === 'string' && currentMember.photoURL.length <= 65000
        ? currentMember.photoURL
        : undefined;

    const payload = stripUndefinedDeep({
      familyId: activeFamilyId,
      channelId: params.channelId.slice(0, 270),
      participants: params.participants.slice(0, 4),
      senderUid: uid,
      senderName,
      ...(senderPhotoUrl ? { senderPhotoUrl } : {}),
      messageType: params.messageType,
      text: cleanText,
      ...(params.attachmentId ? { attachmentId: params.attachmentId.slice(0, 128) } : {}),
      ...(params.attachmentName ? { attachmentName: params.attachmentName.slice(0, 160) } : {}),
      ...(params.attachmentMimeType ? { attachmentMimeType: params.attachmentMimeType.slice(0, 80) } : {}),
      ...(typeof params.audioDurationSec === 'number'
        ? { audioDurationSec: Math.min(600, Math.max(0, Math.round(params.audioDurationSec))) }
        : {}),
      ...(params.replyTo
        ? {
            replyToId: params.replyTo.id.slice(0, 128),
            replyToSenderName: params.replyTo.senderName.slice(0, 80),
            replyToSnippet: params.replyTo.snippet.slice(0, 200),
          }
        : {}),
      reactions: {},
      readBy: [uid],
      pinned: false,
      deleted: false,
      createdAtMs: Date.now(),
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await setDoc(doc(db, 'families', activeFamilyId, 'chatMessages', msgId), payload);
      const pushPreview =
        params.messageType === 'audio'
          ? `🎤 Nota de voz${params.audioDurationSec ? ` (${Math.round(params.audioDurationSec)}s)` : ''}`
          : params.messageType === 'image'
          ? cleanText || '📷 Imagen compartida'
          : params.messageType === 'file'
          ? cleanText || `📎 ${params.attachmentName || 'Archivo adjunto'}`
          : cleanText;
      void sendFamilyPushNotification({
        familyId: activeFamilyId,
        title: params.channelId === 'family' ? `${senderName} · Chat familiar` : `${senderName} · Mensaje directo`,
        message: pushPreview.slice(0, 220),
        targetUid: params.pushTargetUid || 'all',
        moduleKey: 'chat',
        url: '/?module=chat',
        excludeSelfUid: true,
      });
      return msgId;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `families/${activeFamilyId}/chatMessages/${msgId}`);
    }
  };

  const toggleChatReaction = async (msgId: string, emoji: string) => {
    if (!activeFamilyId || !uid) return;
    const msg = chatMessages.find((m) => m.id === msgId);
    if (!msg || msg.deleted) return;
    const currentReactions = { ...(msg.reactions || {}) };
    const prevUsers = Array.isArray(currentReactions[emoji]) ? [...currentReactions[emoji]] : [];
    const idx = prevUsers.indexOf(uid);
    if (idx >= 0) {
      prevUsers.splice(idx, 1);
    } else {
      prevUsers.push(uid);
    }
    if (prevUsers.length === 0) {
      delete currentReactions[emoji];
    } else {
      currentReactions[emoji] = prevUsers.slice(0, 35);
    }
    try {
      await updateDoc(doc(db, 'families', activeFamilyId, 'chatMessages', msgId), {
        reactions: currentReactions,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${activeFamilyId}/chatMessages/${msgId}`);
    }
  };

  const editChatMessage = async (msgId: string, newText: string) => {
    if (!activeFamilyId || !uid) return;
    const clean = newText.trim().slice(0, 3000);
    if (!clean) return;
    try {
      await updateDoc(doc(db, 'families', activeFamilyId, 'chatMessages', msgId), {
        text: clean,
        editedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${activeFamilyId}/chatMessages/${msgId}`);
    }
  };

  const deleteChatMessage = async (msgId: string, permanent = false) => {
    if (!activeFamilyId || !uid) return;
    const msg = chatMessages.find((m) => m.id === msgId);
    try {
      if (permanent || (msg && msg.deleted)) {
        await deleteFamilyDoc('chatMessages', msgId);
      } else {
        await updateDoc(doc(db, 'families', activeFamilyId, 'chatMessages', msgId), {
          text: '',
          deleted: true,
          pinned: false,
          editedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `families/${activeFamilyId}/chatMessages/${msgId}`);
    }
  };

  const togglePinChatMessage = async (msgId: string) => {
    if (!activeFamilyId || !uid || !currentMember) return;
    const msg = chatMessages.find((m) => m.id === msgId);
    if (!msg || msg.deleted) return;
    const nextPinned = !msg.pinned;
    try {
      await updateDoc(doc(db, 'families', activeFamilyId, 'chatMessages', msgId), {
        pinned: nextPinned,
        pinnedBy: nextPinned ? (currentMember.displayName || 'Integrante').slice(0, 80) : '',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${activeFamilyId}/chatMessages/${msgId}`);
    }
  };

  const markChannelMessagesRead = async (channelId: string) => {
    if (!activeFamilyId || !uid) return;
    const unread = chatMessages.filter(
      (m) => m.channelId === channelId && m.senderUid !== uid && !m.readBy?.includes(uid)
    );
    if (unread.length === 0) return;
    try {
      const slice = unread.slice(-40);
      const batch = writeBatch(db);
      slice.forEach((m) => {
        const nextReadBy = Array.from(new Set([...(m.readBy || []), uid])).slice(0, 35);
        batch.update(doc(db, 'families', activeFamilyId, 'chatMessages', m.id), {
          readBy: nextReadBy,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch {
      // Non-blocking read receipt sync
    }
  };

  const publishLiveLocation: FamilyDataContextValue['publishLiveLocation'] = async (coords) => {
    if (!activeFamilyId || !uid || !currentMember) {
      throw new Error('No hay sesión o familia activa.');
    }
    const locRef = doc(db, 'families', activeFamilyId, 'locations', uid);
    const path = `families/${activeFamilyId}/locations/${uid}`;

    const clampedLat = Math.max(-90, Math.min(90, Number(coords.lat)));
    const clampedLng = Math.max(-180, Math.min(180, Number(coords.lng)));
    const clampedAcc = Math.max(0, Math.min(100000, Math.round(Number(coords.accuracy) || 0)));
    const rawHeading = typeof coords.heading === 'number' && !Number.isNaN(coords.heading)
      ? Math.max(0, Math.min(360, coords.heading))
      : undefined;
    const rawSpeed = typeof coords.speed === 'number' && !Number.isNaN(coords.speed)
      ? Math.max(0, Math.min(500, coords.speed))
      : undefined;
    const safePhoto =
      typeof currentMember.photoURL === 'string' && currentMember.photoURL.length <= 65000
        ? currentMember.photoURL
        : undefined;

    const updateFields: Record<string, unknown> = stripUndefinedDeep({
      memberName: (currentMember.displayName || 'Integrante').slice(0, 80),
      ...(safePhoto ? { photoURL: safePhoto } : {}),
      lat: clampedLat,
      lng: clampedLng,
      accuracy: clampedAcc,
      ...(rawHeading !== undefined ? { heading: rawHeading } : {}),
      ...(rawSpeed !== undefined ? { speed: rawSpeed } : {}),
      platform: coords.platform,
      sharing: true,
    });

    try {
      const existingSnap = await getDoc(locRef);
      if (existingSnap.exists()) {
        await updateDoc(locRef, {
          ...updateFields,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(locRef, {
          ...updateFields,
          uid,
          familyId: activeFamilyId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const stopLiveLocationSharing = async () => {
    if (!activeFamilyId || !uid) return;
    const locRef = doc(db, 'families', activeFamilyId, 'locations', uid);
    try {
      await deleteDoc(locRef);
    } catch {
      // Best-effort removal if already deleted
    }
    try {
      await updateDoc(doc(db, 'families', activeFamilyId, 'members', uid), {
        locationStoppedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking if member already left family
    }
  };

  return (
    <FamilyDataContext.Provider
      value={{
        transactions,
        financeAccounts,
        shoppingLists,
        shoppingItems,
        barcodeProducts,
        inventory,
        tasks,
        assets,
        repairs,
        vehicles,
        vehicleLogs,
        events,
        meals,
        healthRecords,
        cycleLogs,
        cycleSettings,
        pets,
        petLogs,
        documents,
        bills,
        utilityReadings,
        projects,
        educationItems,
        trips,
        contacts,
        loans,
        timeline,
        notifications,
        customCategories,
        assistantChats,
        familyNotes,
        familyPolls,
        familyRewards,
        chatMessages,
        gardenPlants,
        gardenDesigns,
        gardenDiagnostics,
        gardenCrops,
        gardenMaterials,
        sharedExpenses,
        familyRoutines,
        growthRecords,
        familyLibrary,
        homeGuides,
        familyTurns,
        iptvLists,
        iptvChannels,
        priceRecords,
        dealCoupons,
        familyProcedures,
        familyMemories,
        familyLocations,
        safeZones,
        familyBudgets,
        familySubscriptions,
        familyShifts,
        familyPacklists,
        familyAllowances,
        familyMeetings,
        familyDreams,
        homeMaintPlans,
        homeMaintExpenses,
        homeHistoryLogs,
        publishLiveLocation,
        stopLiveLocationSharing,
        sendChatMessage,
        toggleChatReaction,
        editChatMessage,
        deleteChatMessage,
        togglePinChatMessage,
        markChannelMessagesRead,
        createFamilyDoc,
        updateFamilyDoc,
        upsertFamilyDoc,
        deleteFamilyDoc,
        batchImportIptvChannels,
        deleteIptvListChannels,
        deleteIptvChannelsBatch,
        deleteAllIptvData,
        uploadCloudAttachment,
        getCloudAttachmentUrl,
        deleteCloudAttachment,
        createCycleLog,
        updateCycleLog,
        deleteCycleLog,
        saveCycleSettings,
        saveAssistantChat,
        deleteAssistantChat,
        createTimelineEntry,
      }}
    >
      {children}
    </FamilyDataContext.Provider>
  );
};

export function useFamilyData() {
  const ctx = useContext(FamilyDataContext);
  if (!ctx) throw new Error('useFamilyData debe usarse dentro de FamilyDataProvider');
  return ctx;
}
